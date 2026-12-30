import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { AURORE_LIRE } from './nuitCeleste.js';
import { NOISE, CURVE, SHADOW, TOON, MRT_OUT } from '../../render/shaders/chunks.js';
import { waterLevelAt } from '../navigation.js';
import { VUE } from './portee.js';
import { N_ONDES, GLSL_VAGUES, houleEn, assiette, ecrireOndes } from './vagues.js';
import { GLSL_RIDES, rides } from './rides.js';
import { EAU } from './reglagesEau.js';
import { GLSL_OPTIQUE, OPTIQUE, reglerCamera } from './optiqueEau.js';
import { COURS_VARYINGS, COURS_VERT, GLSL_COURANT } from './coursEau.js';
import { COPIE, copierScene } from './copieScene.js';
import { NUAGES_VUS } from './nuages.js';
import { ANCIENNE_VERT, ANCIENNE_FRAG, ancienneHoule } from './eauAncienne.js';

// Refonte de l'eau (22/12/2026). Étape 2, transparence et reflets : optiqueEau.js. Étape 1, mouvement. Grandes vagues : vagues.js (même formule pour l'image et la physique) ;
// petites rides : rides.js (texture animée cuite par Blender). L'ancienne eau reste derrière Pipeline.settings.eau = 0.

// Paramètres partagés entre l'océan dessiné et les objets qui flottent. Amplitudes en m : l'écart type de la hauteur en vaut
// la moitié (calme : creux d'environ 35 cm ; tempête : 90 cm).
export const WATER_PHYSICS = Object.freeze({
  calmWaveAmplitude: 0.18,
  stormWaveAmplitude: 0.46,
  pondWaveAmplitude: 0.08,
  pondMaxWavelength: 7, // un plan d'eau court n'a pas de houle longue
  shoreFadeDepth: 2.5,
  rainRoughness: 0.34,
});
const ETANG_ANCIEN = 0.025;

let seaAmplitude = WATER_PHYSICS.calmWaveAmplitude;
let ocean = null;

// amplitude (m) à cette profondeur : la houle s'éteint vers la rive (même calcul dans waterVert)
function amplitudeEn(depth, windStrength, amplitude) {
  const shore = THREE.MathUtils.clamp(depth / WATER_PHYSICS.shoreFadeDepth, 0, 1);
  return amplitude * (0.25 + 0.75 * shore * shore * (3 - 2 * shore)) * (0.82 + windStrength * 0.28);
}

// Hauteur de la vague, la même que celle du shader. Les coordonnées fournies sont absolues (origine flottante).
export function waveHeightAt(
  x,
  z,
  depth = 16,
  time = U.uTime.value,
  windX = U.uWindDir.value.x,
  windZ = U.uWindDir.value.y,
  windStrength = U.uWindStrength.value,
  amplitude = seaAmplitude,
  etang = Infinity,
) {
  const h = EAU.nouvelle ? houleEn(x, z, time, windX, windZ, etang) : ancienneHoule(x, z, time, windX, windZ, windStrength);
  return h * amplitudeEn(depth, windStrength, amplitude);
}

export function waterSurfaceAt(x, z, depth = 16) {
  // lacs et rivières des îles générées : eau calme à leur propre niveau
  const fresh = waterLevelAt(x, z);
  if (fresh > 0.01) return fresh + waveHeightAt(x, z, depth, U.uTime.value, U.uWindDir.value.x, U.uWindDir.value.y, U.uWindStrength.value, EAU.nouvelle ? WATER_PHYSICS.pondWaveAmplitude : ETANG_ANCIEN, WATER_PHYSICS.pondMaxWavelength);
  return waveHeightAt(x, z, depth);
}

// Assiette d'une grande coque en mer (navires du fleuve) : hauteur (m), tangage (rotation.x) et roulis (rotation.z) d'un modèle
// dont la proue regarde +Z, cap autour de Y ; null avec l'ancienne eau
const _pose = {};
export function assietteEnMer(x, z, cap, demiL, demiB, out = _pose) {
  if (!EAU.nouvelle) return null;
  const a = amplitudeEn(16, U.uWindStrength.value, seaAmplitude);
  assiette(x, z, cap, demiL, demiB, U.uTime.value, U.uWindDir.value.x, U.uWindDir.value.y, out);
  out.y *= a;
  out.tangage = -out.proue * a;
  out.roulis = out.travers * a;
  return out;
}

// Pluie et vent renforcent progressivement la houle, avec une amplitude
// plafonnée pour garder un contrôle stable et une mer lisible.
export function setSeaConditions(windStrength = 1, rain = 0) {
  // la tempête passe par le vent, qui forcit peu à peu : la mer se lève sans saut
  const severity = Math.max(THREE.MathUtils.clamp((windStrength - 1) / 0.8, 0, 1), THREE.MathUtils.clamp(rain, 0, 1) * WATER_PHYSICS.rainRoughness);
  seaAmplitude = THREE.MathUtils.lerp(WATER_PHYSICS.calmWaveAmplitude, WATER_PHYSICS.stormWaveAmplitude, severity);
  if (ocean) ocean.material.uniforms.uWaveAmp.value = seaAmplitude;
  EAUX.uMerAmp.value = seaAmplitude;
  return seaAmplitude;
}

// Valeurs communes à toutes les eaux, remises à jour une fois par image, au premier plan d'eau dessiné
const EAUX = {
  uOndes: { value: Array.from({ length: N_ONDES }, () => new THREE.Vector4()) },
  uRides: { value: rides() },
  uForceRides: { value: 1 },
  uMoutons: { value: 0 },
  uRisee: { value: new THREE.Vector2() },
  uMerAmp: { value: seaAmplitude },
  ...OPTIQUE,
  ...COPIE,
};
const vu = { t: NaN, x: NaN, z: NaN };
export function majVagues() {
  const t = U.uTime.value;
  const o = U.uWorldOffset.value;
  if (vu.t === t && vu.x === o.x && vu.z === o.z) return;
  const w = U.uWindDir.value;
  ecrireOndes(EAUX.uOndes.value, t, w.x, w.y, o.x, o.z);
  // risées : plaques de vent qui courent sur l'eau à 3 m/s ; leur chemin est cumulé, il ne saute pas quand le vent tourne
  const dt = Math.min(0.1, Math.max(0, t - vu.t)) || 0;
  EAUX.uRisee.value.x += w.x * dt * 3;
  EAUX.uRisee.value.y += w.y * dt * 3;
  EAUX.uForceRides.value = THREE.MathUtils.mapLinear(seaAmplitude, WATER_PHYSICS.calmWaveAmplitude, WATER_PHYSICS.stormWaveAmplitude, 0.85, 1.7);
  EAUX.uMoutons.value = THREE.MathUtils.smoothstep(seaAmplitude, 0.24, WATER_PHYSICS.stormWaveAmplitude);
  vu.t = t;
  vu.x = o.x;
  vu.z = o.z;
}

// ---------------------------------------------------------------------------
// Shader d'eau : dégradé de profondeur, écume animée, reflets peints, vagues
// ---------------------------------------------------------------------------
// Relief sous l'eau : îles générées (fenêtre autour du joueur, recalculée par le Worker). Coordonnées locales.
const HEIGHT_FN = /* glsl */ `
uniform sampler2D uDepthTex;
uniform vec4 uDepthBounds;
float terrainH(vec2 p) {
  float h = -16.0;
  vec2 uv = (p - uDepthBounds.xy) / uDepthBounds.zw;
  // fondu vers le large au bord de la fenêtre : vue d'en haut, elle dessinait une ligne droite sur la mer (23/12/2026)
  vec2 b = min(uv, 1.0 - uv);
  float bord = min(b.x, b.y);
  if (bord > 0.0) h = mix(h, max(h, texture(uDepthTex, uv).r), smoothstep(0.0, 0.14, bord));
  return h;
}
`;

const waterVert = /* glsl */ `
${CURVE}
${HEIGHT_FN}
uniform float uTime;
uniform float uLevel;
uniform float uWaveAmp;
uniform float uWindStrength;
varying vec3 vWorldPos;
varying float vViewDist;
varying float vWave;
varying vec2 vPente;
varying vec3 vVue;
uniform float uEtang;
uniform vec2 uMaille; // écart des sommets (m) : au plus près, puis part de la distance au centre de la maille
${GLSL_VAGUES}
${COURS_VARYINGS}
${COURS_VERT}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
#ifdef RIVIERE
  vCours = vec4(uv.x * 2.0 - 1.0, aFlow.x, aFlow.y, aDemi);
  vSens = normalize(mat3(modelMatrix) * vec3(aSens.x, 0.0, aSens.y)).xz;
  vNiv = wp.y;
  vMer = smoothstep(0.45, 0.03, vNiv);
  // vaguelettes d'étang, puis la houle de la mer à l'embouchure : les deux surfaces se croisent sans clapoter
  float depth = vNiv - terrainH(wp.xz);
  float amp = mix(uWaveAmp * (1.0 - 0.7 * vCours.x * vCours.x), uMerAmp, vMer) * (0.25 + 0.75 * smoothstep(0.0, 2.5, depth)) * (0.82 + uWindStrength * 0.28);
  vec3 h = houle(wp.xz, uMaille.x, uEtang * exp(vMer * 4.0));
  wp.y = vNiv + h.x * amp;
#else
  float depth = uLevel - terrainH(wp.xz);
  float amp = uWaveAmp * (0.25 + 0.75 * smoothstep(0.0, 2.5, depth)) * (0.82 + uWindStrength * 0.28);
  vec3 h = houle(wp.xz, max(uMaille.x, length(position.xz) * uMaille.y), uEtang);
  wp.y = uLevel + h.x * amp;
#endif
  vWave = h.x;
  vPente = h.yz * amp;
  vWorldPos = wp.xyz;
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  vVue = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const waterFrag = /* glsl */ `
${NOISE}
${SHADOW}
${TOON}
${MRT_OUT}
${CURVE}
${HEIGHT_FN}
uniform float uTime;
uniform float uLevel;
uniform vec2 uFlow;
uniform float uFoamAmt;
uniform vec3 uWaterShallow;
uniform vec3 uWaterDeep;
uniform vec3 uSandColor;
// uSkyHorizon et uSkyTop : déclarés par TOON
uniform vec3 uMoonDir;
uniform float uRain;
${AURORE_LIRE}
varying vec3 vWorldPos;
varying float vViewDist;
varying float vWave;
varying vec2 vPente;
varying vec3 vVue;
uniform float uForceRides;
uniform float uMoutons;
uniform vec2 uRisee;
${GLSL_RIDES}
${GLSL_OPTIQUE}
${COURS_VARYINGS}
${GLSL_COURANT}
uniform float uEtang;

// rides à la taille du pixel : passé quelques dizaines de mètres, le même relief sert en plus grand et plus lent ; la mer
// lointaine garde son grain et ses éclats. etale : pente perdue (m/m), rendue à la rugosité
vec2 ridesA(vec2 q, float t, float pixel, out float etale) {
  float L = log2(max(pixel / 0.045, 1.0));
  float i = floor(L);
  float e = exp2(i);
  vec2 a = nappeRides(q / e, 5.0, 0.6, t / sqrt(e));
  vec2 b = nappeRides(q / (e * 2.0), 5.0, 0.6, t / sqrt(e * 2.0));
  etale = min(L * 0.018, 0.1);
  return (mix(a, b, L - i) * 0.8 + nappeRides(q + 17.3, 11.85 * e, 0.05, t * 0.65 / sqrt(e)) * 0.75) / (1.0 + 0.16 * L);
}

float ripples(vec2 p, float t) {
  // petits cercles de pluie
  vec2 cell = floor(p * 3.1);
  vec2 f = fract(p * 3.1) - 0.5;
  float h = hash12(cell);
  float ph = fract(t * 0.9 + h);
  vec2 o = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5;
  float d = length(f - o * 0.5);
  float ring = smoothstep(0.05, 0.0, abs(d - ph * 0.45)) * (1.0 - ph);
  return ring * step(0.35, h);
}

void main() {
  float t = uTime;
#ifdef RIVIERE
  // profondeur : relief sous le ruban, ou celle d'un lit de cette largeur là où la carte ne le connaît pas (îles du ciel)
  float prof = profCours(vCours.w) * 1.8 + 12.0 * vMer;
  float depth = min(vNiv - terrainH(vWorldPos.xz), prof);
  float turb = smoothstep(0.012, 0.11, vCours.z) * (1.0 - vMer);
  float chute = smoothstep(0.4, 0.95, vCours.z);
#else
  float depth = uLevel - terrainH(vWorldPos.xz);
#endif
  // position absolue pour les motifs (continue quand l'origine se recentre)
  vec2 p = vWorldPos.xz + uWorldOffset.xz;
  vec2 fp = p - uFlow * t;

  // au large (passé 700 à 1 500 m), les rides font moins d'un pixel : seule leur rugosité compte
  float finE = 1.0 - smoothstep(700.0, 1500.0, vViewDist);
  vec3 V = normalize(cameraPosition - vWorldPos);
  // taille d'un pixel sur l'eau (m), plus longue en vue rasante
  float pixel = vViewDist * 2.0 * uFondCam.w / uFondTaille.y / sqrt(max(V.y, 0.03));
  // normale : pente exacte des grandes vagues (vagues.js, celle que suivent les bateaux ; elle vient des sommets, refaite à
  // chaque pixel elle coûtait 2,2 ms par image), puis rides de Blender, plus fortes sous les risées
  vec3 N = vec3(0.0, 1.0, 0.0);
  float rug = 0.17 * uForceRides;
  if (finE > 0.0) {
    float risee = bruitE(p - uRisee, 210.0, pixel);
    float force = uForceRides * mix(0.45, 1.3, smoothstep(0.15, 0.85, risee));
    float etale;
#ifdef RIVIERE
    vec2 pente = vPente + pentesCourant(p, t, pixel, turb, etale);
    if (vMer > 0.0) {
      float em;
      pente = mix(pente, vPente + ridesA(fp, t, pixel, em) * force, vMer);
      etale = mix(etale, em * force, vMer);
    }
    force = 1.0;
#else
    vec2 pente = vPente + ridesA(fp, t, pixel, etale) * force;
#endif
    N = normalize(vec3(-pente.x * finE, 1.0, -pente.y * finE));
    rug = mix(rug, 0.035 + etale * force, finE);
  }
  float NV = max(dot(N, V), 0.02);

  // FOND vu à travers la surface. Rt : rayon dévié ; ep : hauteur d'eau au-dessus de ce qu'il touche
  vec3 Rt = refract(-V, N, 0.75);
#ifdef RIVIERE
  float lac = 1.0 - vMer; // eau douce, qui devient la mer à l'embouchure
#else
  float lac = uEtang < 1e5 ? 1.0 : 0.0;
#endif
  float ep = max(depth, 0.0);
  float contact = ep;
  float pres = uFond * (1.0 - smoothstep(140.0, 240.0, vViewDist));
  // sol marin : le rayon dévié rejoint le relief de la carte des hauteurs (deux essais suffisent, le fond est doux)
  float bas = 1.0 / max(-Rt.y, 0.35);
  vec2 q = vWorldPos.xz + Rt.xz * bas * ep;
  float hq = terrainH(q);
  q = vWorldPos.xz + Rt.xz * bas * max(vWorldPos.y - hq, 0.0);
  hq = terrainH(q);
  ep = max(vWorldPos.y - hq, 0.0);
#ifdef RIVIERE
  ep = min(ep, prof);
  hq = vWorldPos.y - ep;
#endif
  vec3 fond = vec3(0.0);
  float dessine = lac > 0.5 ? 1.0 - pres : max(1.0 - pres, smoothstep(-0.7, -1.3, hq));
  vec4 vuF = vec4(0.0);
  if (pres > 0.0) {
    vuF = lireFond(vVue, mat3(viewMatrix) * Rt, Rt.y, vViewDist, lac > 0.5 ? 0.0 : ep, contact);
    // coque, jambes, rocher : bien plus haut que le sol marin, donc c'est l'image qui compte
    dessine = min(dessine, max(1.0 - pres, smoothstep(-0.8, -0.35, vuF.a - ep)));
    // rien de dessiné sous l'eau (bord de la maille du relief) : le sol marin comble le trou
    dessine = max(dessine, smoothstep(0.35, 1.0, vuF.a - ep));
  }
  // SOLEIL DANS L'EAU : dévié lui aussi, il arrive au fond en taches mouvantes ; ni sous l'averse, ni à l'ombre
  vec3 Ls = vec3(uSunDir.xz * 0.75, 0.0).xzy;
  Ls.y = sqrt(1.0 - dot(Ls.xz, Ls.xz));
  float epF = mix(vuF.a, ep, dessine);
  float presS = 1.0 - smoothstep(50.0, 105.0, vViewDist);
  float force = smoothstep(0.03, 0.35, uSunDir.y) * (1.0 - 0.95 * uRain) * mix(1.0, 0.35, uNight);
  float ombre = 1.0;
  float tache = 1.0;
  if (epF < 12.0 && vViewDist < 220.0) {
    if (uShadowOn > 0.5) ombre = mix(ombreFond(vec3(q.x, vWorldPos.y - epF, q.y)), 1.0, smoothstep(150.0, 220.0, vViewDist));
    if (presS * force > 0.01) tache = mix(1.0, lumiereFond(q + uWorldOffset.xz - uFlow * t, epF, Ls, t, pixel, grainEcran()), presS * force);
  }
  if (dessine > 0.0 && ep < 16.0) {
#ifdef RIVIERE
    fond = litRiviere(q + uWorldOffset.xz, ep, pixel, tache * ombre);
    if (vMer > 0.0) fond = mix(fond, solMarin(q + uWorldOffset.xz, ep, pixel, 1.0 - smoothstep(110.0, 280.0, vViewDist), tache * ombre), vMer);
#else
    fond = solMarin(q + uWorldOffset.xz, ep, pixel, 1.0 - smoothstep(110.0, 280.0, vViewDist), tache * ombre);
#endif
  }
  // fond déjà éclairé dans l'image : seule la part du soleil y devient mouvante
  fond = mix(vuF.rgb * mix(1.0, tache, 0.72 * ombre), fond, dessine);
  ep = epF;
  // sable mouillé : plus sombre que la plage sèche
  fond *= mix(1.0, 0.64, smoothstep(0.0, 0.3, ep) * (1.0 - dessine));
  // absorption le long du trajet : du fond à l'œil, et de la surface au fond pour la lumière
  float trajet = ep * (1.0 / max(-Rt.y, 0.4) + 0.55);
  #ifdef RIVIERE
  // torrent limpide, fleuve plus vert et plus chargé
  vec3 douce = mix(vec3(0.33, 0.115, 0.15), vec3(0.46, 0.18, 0.27), smoothstep(4.0, 22.0, vCours.w));
#else
  vec3 douce = vec3(0.40, 0.155, 0.22);
#endif
  vec3 absorbe = mix(vec3(0.38, 0.082, 0.042), douce, lac);
  vec3 passe = exp(-absorbe * trajet);
  // lumière rendue par l'eau elle-même : bleu profond au large, turquoise près des côtes
  float jourE = mix(1.0, 0.75, uRain);
  vec3 teinte = mix(lum(mix(uWaterDeep, uWaterShallow, 0.45 * exp(-max(depth, 0.0) * 0.22))) * vec3(0.16, 0.26, 0.30),
                    mix(lum(uWaterDeep), lum(vec3(0.24, 0.42, 0.36)), 0.55) * 0.42, lac);
  // rayons : visibles vers le soleil et à l'opposé, là où l'eau renvoie le plus de lumière
  float rayon = 0.0;
  if (uRayons > 0.5 && vViewDist < 75.0 && force > 0.01 && ep > 0.4) {
    // surface presque lisse : brisés par chaque ride, les rayons ne seraient que des nappes floues
    vec3 Rr = refract(-V, normalize(vec3(N.x * 0.2, 1.0, N.z * 0.2)), 0.75);
    float c = dot(Rr, Ls);
    rayon = rayonsSoleil(fp, Rr, ep, Ls, t, pixel, grainEcran()) * (1.0 - smoothstep(30.0, 75.0, vViewDist)) * force * ombre * (0.7 + 1.3 * c * c)
      * mix(1.0, 0.6, lac);
  }
  vec3 col = fond * passe + teinte * jourE * (1.0 - exp(-mix(0.17, 0.26, lac) * trajet)) * max(1.0 + rayon * 1.3, 0.3);
  col += versLin(uSunColor) * vec3(0.10, 0.34, 0.32) * max(rayon, 0.0) * (1.0 - exp(-0.3 * ep)) * 0.4;
  // crêtes à contre-jour : le soleil les traverse et les allume
  float contre = pow(max(dot(-V, uSunDir), 0.0), 3.0) * smoothstep(0.0, 0.5, uSunDir.y + 0.35);
  col += lum(uWaterShallow) * versLin(uSunColor) * contre * smoothstep(0.1, 1.1, vWave) * smoothstep(1.0, 5.0, depth) * 0.22 * (1.0 - uNight) * (1.0 - uRain);

  // REFLETS : Fresnel moyen d'une surface rugueuse, le décor à l'écran sinon le ciel
  float fres = 0.02 + 0.98 * pow(1.0 - NV, 5.0 * exp(-2.69 * rug)) / (1.0 + 22.7 * pow(rug, 1.5));
  vec3 R = reflect(-V, normalize(vec3(N.x * 0.7, N.y, N.z * 0.7)));
  // une facette tournée vers le bas renvoie une autre facette, donc à peu près le ciel ; rugosité : ciel plus haut
  R = normalize(vec3(R.x, abs(R.y) + rug * 0.55, R.z));
  vec3 ciel = cielReflet(R, 0.035 + rug * 0.3, smoothstep(0.024, 0.05, fres));
  if (uFond * uReflets > 0.5 && fres > 0.09 && vViewDist < 900.0) {
    vec4 decor = decorReflet(vVue, mat3(viewMatrix) * R, R.y, vViewDist);
    ciel = mix(ciel, decor.rgb, decor.a * (1.0 - smoothstep(600.0, 900.0, vViewDist)));
  }
  col = mix(col, ciel, fres);

  // ÉCLAT de l'astre : pentes capables de le renvoyer, resserrées de près, étalées au loin
  float r2 = 2.0 * (rug * rug + 0.0007);
  vec3 H = normalize(V + uSunDir);
  float pH = max(dot(N, H), 0.05);
  float tan2 = (1.0 - pH * pH) / (pH * pH);
  float D = exp(-tan2 / r2) / (3.1416 * r2 * pH * pH * pH * pH);
  float FH = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  col += versLin(uSunColor) * min(D * FH / (4.0 * max(NV, 0.12)), 9.0) * smoothstep(-0.02, 0.06, uSunDir.y) * (1.0 - uNight) * (1.0 - 0.92 * uRain) * 1.6;
  float moonGlint = pow(max(dot(R, uMoonDir), 0.0), 60.0) * mix(0.3, 1.0, finE);
  col += vec3(0.5, 0.68, 1.0) * moonGlint * 0.4 * uNight;

  // ÉCUME : une quantité (0 à 1) seuille la dentelle cuite par Blender, qui se défait en s'amincissant
  float foam = 0.0;
#ifdef RIVIERE
#define EAU_BLANCHE (turb > 0.01)
#else
#define EAU_BLANCHE false
#endif
  if (vViewDist < 1500.0 && (uMoutons > 0.01 || depth < 2.6 || contact < 0.2 || EAU_BLANCHE)) {
    float bruit = bruitE(p + t * 0.15, 19.0, pixel);
    // moutons sur les plus hautes crêtes, quand le vent forcit seulement
    float q = smoothstep(0.35, 1.35, vWave * 0.75 + (bruit - 0.5) * 0.9) * smoothstep(2.5, 6.0, depth) * uMoutons * 0.78;
    if (depth < 2.6) {
      // vagues du bord : des fronts avancent vers la plage, blancs devant, en filets derrière ; le bord va et vient
      float va = depth + 0.05 * sin(t * 0.7 + bruit * 9.0);
      float front = fract(va * 0.75 + t * 0.13 + bruit * 1.4);
      float rive = smoothstep(2.0, 0.25, va);
      q = max(q, (smoothstep(0.0, 0.05, front) * exp(-front * 3.2) * rive * 0.95 + smoothstep(0.2, 0.02, va) * 0.74) * uFoamAmt);
    }
#ifdef RIVIERE
    // pas de vagues de plage sur les berges, mais l'eau blanche du courant
    q = max(q * vMer * 0.6, ecumeCourant(p, t, pixel, turb, chute, mix(1.0, contact, pres)) * (1.0 - vMer));
#endif
    // liseré autour des coques, des pieux et des rochers
    if (pres > 0.0) q = max(q, smoothstep(0.16, 0.0, contact) * 0.6 * pres * uFoamAmt * smoothstep(0.15, 0.6, depth));
    if (q > 0.01) {
#ifdef RIVIERE
      vec2 ea;
      vec2 eb;
      float ew;
      phases(p, t, 0.0, ea, eb, ew);
      float dent = mix(texture(uEcume, ea / 2.6).r, texture(uEcume, eb / 2.6).r, ew);
      // dentelle plus fine par-dessus : des filets, plus de grosses plaques (23/12/2026)
      float menu = smoothstep(0.02, 0.006, pixel);
      if (menu > 0.0) dent = mix(dent, mix(texture(uEcume, ea.yx / 0.93 + 0.21).r, texture(uEcume, eb.yx / 0.93 + 0.21).r, ew), 0.62 * menu);
#else
      float d1 = texture(uEcume, fp / 2.6 + vec2(0.012, -0.009) * t).r;
      float d2 = texture(uEcume, fp.yx / 4.3 - vec2(0.008, 0.011) * t + 0.37).r;
      float dent = mix(d1, d2, 0.42);
      // bord de plage : bulles plus fines
      float menu = smoothstep(1.4, 0.3, depth) * smoothstep(0.02, 0.006, pixel);
      if (menu > 0.0) dent = mix(dent, texture(uEcume, fp / 0.87 + vec2(-0.02, 0.016) * t).r, 0.5 * menu);
#endif
      foam = smoothstep(1.02 - q, 1.22 - q * 0.75, dent + 0.06) * min(1.0, 0.35 + q);
    }
  }
  vec3 foamCol = mix(vec3(0.95, 0.97, 0.97), uSunColor, 0.18) * mix(1.0, 0.7, uNight);
  vec3 foamLin = lum(foamCol) * 0.8;
#ifdef RIVIERE
  // chute : voiles d'eau étirés qui tombent, au lieu de la dentelle
  if (chute * (1.0 - vMer) > 0.0) {
    vec2 voile = voiles(vWorldPos.y, t, pixel);
    foam = mix(foam, 0.38 + 0.6 * smoothstep(0.3, 0.62, voile.x), chute * (1.0 - vMer));
    foamLin *= mix(1.0, 0.62 + 0.5 * voile.y, chute);
  }
#endif
  col = mix(col, foamLin, foam * 0.94);

  // pluie
  if (uRain > 0.01) {
    col = mix(col, foamLin, ripples(p, t) * uRain * 0.28 * smoothstep(45.0, 12.0, vViewDist));
  }

  if (uStyle > 0.5) gLineaire = 1.0;
  else col = affiche(col);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, vec3(0.0, 1.0, 0.0), 0.0, 0.0);
  // éclats du soleil sur l'eau (réaliste, HDR : le halo les fait briller) : des facettes tirées au sort, qui
  // s'allument un instant quand leur pente renvoie le soleil vers l'œil ; seulement dans le chemin de lumière
  // CHEMIN DE LUNE (17/12/2026, demande de l'utilisateur : « les reflets de la lune plus explicites le soir ») : une
  // colonne de lumière de l'œil à l'horizon, sous la lune ; étroite au loin, elle s'élargit et se brise vers l'œil
  float luneVue = smoothstep(0.25, 0.75, uNight) * (1.0 - uRain);
  float lune = 0.0;
  if (luneVue > 0.0) {
    vec2 vers = -normalize(V.xz + 1e-5);
    vec2 axeL = normalize(uMoonDir.xz);
    float ecart = atan(vers.x * axeL.y - vers.y * axeL.x, dot(vers, axeL));
    float rideL = finE > 0.0 ? (vnoise(fp * vec2(0.5, 1.5) + vec2(t * 0.25, t * 0.18)) - 0.5) * finE : 0.0;
    float large = 0.05 + 0.13 * clamp(V.y * 1.6, 0.0, 1.0);
    ecart += rideL * large * 2.2;
    lune = exp(-ecart * ecart / (large * large)) + 0.22 * exp(-ecart * ecart / (large * large * 9.0));
    // regard qui plonge : l'eau ne renvoie plus la lune, trop basse
    lune *= smoothstep(0.85, 0.12, V.y) * luneVue;
    // vaguelettes : lames claires couchées en travers du regard, serrées au loin
    float lames = 0.5;
    if (finE > 0.0) {
      vec2 qL = vec2(dot(fp, vec2(-axeL.y, axeL.x)) * 0.55, dot(fp, axeL) * 1.9);
      lames = mix(0.5, smoothstep(0.42, 0.72, vnoise(qL + vec2(t * 0.2, -t * 0.55)) * 0.6 + vnoise(qL * 2.3 + vec2(-t * 0.3, t * 0.8)) * 0.4), finE);
    }
    vec3 argent = vec3(0.66, 0.8, 1.0) * lune * (0.1 + 0.75 * lames) * (1.0 - foam * 0.6);
    outColor.rgb += uStyle > 0.5 ? argent * 0.85 : argent * 0.5;
  }
  // facettes qui scintillent : soleil le jour ; la nuit, la lune, et quelques étoiles qui se mirent
  float chemin = uStyle > 0.5 ? min(lune, 1.0) * 0.8 : 0.0;
  // aurore boréale dans l'eau : le ciel renvoyé par des pentes douces, étiré vers l'œil par les vagues
  if (uAurore > 0.004) {
    float ride = finE > 0.0 ? (vnoise(fp * vec2(0.9, 2.6) + vec2(t * 0.3, -t * 0.2)) - 0.5) * finE : 0.0;
    vec3 Rm = normalize(vec3(R.x + ride * 0.16, max(R.y, 0.0) + 0.1 + ride * 0.22, R.z));
    vec3 aur = lireAurore(Rm) * 1.5;
    float miroir = 0.24 + 1.0 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
    aur *= uAurore * miroir * (1.0 - foam * 0.7) * (1.0 + ride * 0.9) * exp(-vViewDist / 2600.0);
    outColor.rgb += uStyle > 0.5 ? aur : sqrt(aur) * 0.4;
  }
  if (chemin > 0.01) {
    // facettes plus grandes au loin : jamais plus petites que le pixel
    float pas = exp2(floor(log2(max(vViewDist, 10.0) / 10.0))) * 0.3;
    vec2 q = fp / pas;
    vec2 c = floor(q);
    float h = hash12(c);
    float vie = fract(h * 13.7 + t * (0.35 + 0.5 * fract(h * 7.1)));
    vec2 o = fract(q) - 0.5 - (vec2(fract(h * 31.3), fract(h * 57.1)) - 0.5) * 0.5;
    float point = smoothstep(0.24, 0.05, length(o)) * smoothstep(0.0, 0.25, vie) * smoothstep(0.5, 0.25, vie);
    float allume = step(1.0 - 0.5 * chemin, fract(h * 91.7));
    outColor.rgb += mix(versLin(uSunColor) * 7.0, vec3(0.75, 0.88, 1.15) * mix(1.5, 4.5, min(lune, 1.0)), uNight) * point * allume * (1.0 - foam) * exp(-vViewDist / 900.0);
  }
}
`;

// matériaux d'eau vivants : la bascule du réglage « eau » change leurs shaders sur place
const materiaux = new Set();
function habiller(m) {
  const n = EAU.nouvelle;
  const vieux = m.userData.ancien || [ANCIENNE_VERT, ANCIENNE_FRAG];
  m.vertexShader = n ? waterVert : vieux[0];
  m.fragmentShader = n ? waterFrag : vieux[1];
  if (m.userData.etang) m.uniforms.uWaveAmp.value = n ? WATER_PHYSICS.pondWaveAmplitude : ETANG_ANCIEN;
  m.needsUpdate = true;
}
EAU.change = () => materiaux.forEach(habiller);

// cours : eau courante (coursEau.js), avec les shaders de l'ancienne rivière [vert, frag]
// etang : lac ou bassin (petites vagues courtes) ; maille : [écart des sommets de près (m), part de la distance au centre]
export function waterMaterial({ level = 0, waveAmp = 0.1, flow = [0, 0], foam = 1, etang = false, maille = [4, 0], cours = null } = {}) {
  const m = new THREE.ShaderMaterial({
    name: 'water',
    glslVersion: THREE.GLSL3,
    uniforms: {
      ...U,
      ...EAUX,
      uLevel: { value: level },
      uWaveAmp: { value: waveAmp },
      uFlow: { value: new THREE.Vector2(flow[0], flow[1]) },
      uFoamAmt: { value: foam },
      uEtang: { value: etang ? WATER_PHYSICS.pondMaxWavelength : 1e6 },
      uMaille: { value: new THREE.Vector2(maille[0], maille[1]) },
    },
  });
  m.userData.etang = etang;
  if (cours) {
    m.name = 'riviere';
    m.defines = { RIVIERE: 1 };
    m.side = THREE.DoubleSide;
    m.userData.ancien = cours;
  }
  materiaux.add(m);
  m.addEventListener('dispose', () => materiaux.delete(m));
  habiller(m);
  return m;
}

// avant chaque plan d'eau : vagues de l'instant, copie de la scène (une fois par image), caméra et nuages du moment
const REFLETS = { low: 0, medium: 8, high: 17 };
const RAYONS = { low: 0, medium: 5, high: 9 };
function avantEau(renderer, scene, camera) {
  majVagues();
  if (!EAU.nouvelle) return;
  const u = NUAGES_VUS.u;
  if (u) for (const k of ['uNuB', 'uNuDepB', 'uNuPos', 'uNuForce']) EAUX[k].value = u[k].value;
  if (!EAUX.uNuB.value) EAUX.uNuForce.value = 0;
  reglerCamera(camera);
  EAUX.uReflets.value = REFLETS[EAU.qualite] ?? REFLETS.medium;
  EAUX.uRayons.value = RAYONS[EAU.qualite] ?? RAYONS.medium;
  EAUX.uFond.value = EAU.qualite !== 'low' && copierScene(renderer) ? 1 : 0;
  if (!EAUX.uFond.value) renderer.getDrawingBufferSize(EAUX.uFondTaille.value);
}

// plan d'eau : maille dont le matériau vient de waterMaterial
export function planEau(geo, mat) {
  const mesh = new THREE.Mesh(geo, mat);
  // après tous les objets opaques : l'eau lit ce qui est déjà dessiné sous elle et autour
  mesh.renderOrder = 40;
  mesh.onBeforeRender = avantEau;
  return mesh;
}

// Océan : disque radial qui suit le joueur, dense au centre, lâche vers l'horizon
export function buildOcean() {
  // anneaux de plus en plus larges, sans saut : les vagues trop courtes pour la maille s'effacent peu à peu (uMaille)
  const PAS = 0.9;
  const PART = 0.025;
  const radii = [0];
  for (let r = 0; r < VUE.mer; ) {
    r += Math.max(PAS, r * PART);
    radii.push(r);
  }
  const seg = 288;
  const verts = [];
  const idx = [];
  verts.push(0, 0, 0);
  for (let i = 1; i < radii.length; i++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      verts.push(Math.cos(a) * radii[i], 0, Math.sin(a) * radii[i]);
    }
  }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let i = 1; i < radii.length - 1; i++) {
    const a0 = 1 + (i - 1) * seg;
    const a1 = 1 + i * seg;
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      idx.push(a0 + s, a0 + s1, a1 + s);
      idx.push(a0 + s1, a1 + s1, a1 + s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(verts.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  const mesh = planEau(geo, waterMaterial({ waveAmp: seaAmplitude, maille: [PAS, PART] }));
  mesh.name = 'ocean';
  mesh.frustumCulled = false;
  ocean = mesh;
  return mesh;
}
