// La lumière de la taverne. Blender a lancé des rayons de chaque feu et de chaque fenêtre contre la vraie salle, avec deux rebonds
// (scripts/modeles/taverne/blender/salle.py) ; lueurs.bin en garde, tous les 40 cm, la force et la direction. Trois champs séparés
// (lanternes et bougies, cheminée, ciel des fenêtres) : chacun garde sa couleur et vacille à son rythme dans le jeu. Rien n'est peint
// dans les images des matières. Le soleil et son ombre restent ceux du jeu.
import * as THREE from 'three';
import { MAISON, PLAN, PORTE, S, SOL } from './plan.js';

const G = PLAN.lueurs;
const [NX, NY, NZ] = G.noeuds;
const f = (x) => Number(x).toFixed(4);

export const L = {
  uLueurs: { value: null },
  // réglages : couleurs déjà multipliées par leur force (lumière linéaire)
  uLampes: { value: new THREE.Color(1.0, 0.49, 0.26).multiplyScalar(6.7) },
  uFeu: { value: new THREE.Color(1.0, 0.40, 0.14).multiplyScalar(3.7) },
  uCiel: { value: new THREE.Color(0.68, 0.72, 1.0).multiplyScalar(19) },
  uFond: { value: new THREE.Color(0.255, 0.180, 0.235) }, // ce que la salle se renvoie sans fin
  uReflet: { value: 1.0 },
  uLanternes: { value: 0.35 }, // lanternes de la maison
  uTaverne: { value: new THREE.Vector3() }, // place de la maison dans la scène : zéro dans la page d'essai (world/env/taverne.js la suit)
  uPorteT: { value: 0 }, // porte enfoncée : la salle éclaire le perron
};

export async function chargerLueurs(base = import.meta.env.BASE_URL) {
  const r = await fetch(`${base}modeles/taverne/lueurs.bin`);
  const b = await r.arrayBuffer();
  if (b.byteLength !== NX * NY * NZ * 3 * 8) throw new Error('lueurs.bin ne correspond pas à salle.json : relancer taverne.sh salle jeu');
  const t = new THREE.Data3DTexture(new Uint16Array(b), NX, NY, NZ * 3);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  L.uLueurs.value = t;
  return t;
}

// dehors : la lumière du jeu, plus celle des lanternes de la maison et de la porte ouverte
const DEHORS = MAISON.poses.lanterne.map(([x, y, z, , k]) => `vec3(${[x, y - 0.31 * k, z].map(f).join(', ')})`);

const FONCTIONS = /* glsl */ `
uniform float uPorteT, uLanternes;
#ifndef TAVERNE_LIEU
#define TAVERNE_LIEU
uniform vec3 uTaverne;
#endif
const vec3 RUE_T[${DEHORS.length}] = vec3[${DEHORS.length}](${DEHORS.join(', ')});
uniform highp sampler3D uLueurs;
uniform vec3 uLampes, uFeu, uCiel, uFond;
uniform float uReflet;
vec4 lueurT(vec3 q, float k) {
  q.z = clamp(q.z, 0.5, ${f(NZ - 0.5)});
  return texture(uLueurs, vec3(q.xy, q.z + k * ${f(NZ)}) / vec3(${f(NX)}, ${f(NY)}, ${f(NZ * 3)}));
}
// c : direction x force, force. La part sans direction éclaire toutes les faces, le reste suit l'angle
float recueT(vec4 c, vec3 N) { return max(0.24 * c.w + 0.76 * dot(c.xyz, N), 0.03 * c.w); }
float eclatT(vec4 c, vec3 N, vec3 V, float a2) {
  float l = length(c.xyz);
  if (l < 1e-4) return 0.0;
  vec3 H = normalize(c.xyz / l + V);
  float nh = max(dot(N, H), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  return min(l * a2 / (3.1416 * d * d) * max(dot(N, c.xyz) / l, 0.0), 1.6);
}
vec3 rueT(vec3 col, vec3 a, vec3 N, float metal, vec3 wp) {
  vec3 R0 = vec3(0.0);
  for (int i = 0; i < ${DEHORS.length}; i++) {
    vec3 d = RUE_T[i] - wp;
    float dd = dot(d, d);
    if (dd > 49.0) continue;
    R0 += vec3(6.7, 4.1, 1.7) * (0.25 + 0.75 * max(dot(N, d / sqrt(dd)), 0.0)) * uLanternes / (dd + 0.45) * smoothstep(49.0, 6.0, dd);
  }
  vec3 d = vec3(${f(PORTE.x)}, ${f(SOL + 1.5)}, ${f(S.z1 - 0.3)}) - wp;
  float dd = dot(d, d);
  R0 += uLampes * uPorteT * (0.2 + 0.8 * max(dot(N, d / sqrt(dd)), 0.0)) * 2.2 / (dd + 1.2) * smoothstep(0.1, 0.8, -d.z / sqrt(dd));
  return col + a * (1.0 - metal) * R0 / (1.0 + 0.42 * dot(R0, vec3(0.2126, 0.7152, 0.0722)));
}
vec3 maison(vec3 col, vec3 albedoAff, vec3 N, vec3 wp, float metal) { return rueT(col, albedoReel(versLin(albedoAff)), N, metal, wp); }
vec3 taverne(vec3 col, vec3 albedoAff, vec3 N, vec3 Ng, vec3 V, vec3 wp, float rough, float metal, float spec) {
  vec3 a = albedoReel(versLin(albedoAff));
  // hors des murs ? (le renfoncement de l'escalier est plus large que la salle)
  vec2 pR = wp.xz + Ng.xz * 0.3;
  float rue = smoothstep(0.05, 0.45, max(max((pR.y < ${f(S.zr)} ? ${f(S.xr)} : ${f(S.x0)}) - pR.x, pR.x - ${f(S.x1)}), max(${f(S.z0)} - pR.y, pR.y - ${f(S.z1)})));
  vec3 dehors = col;
  if (rue > 0.0) {
    dehors = rueT(col, a, N, metal, wp);
    if (rue >= 1.0) return dehors;
  }
  vec3 q = (wp + Ng * 0.16 - vec3(${G.origine.map(f).join(', ')})) / ${f(G.pas)} + 0.5;
  vec4 c0 = lueurT(q, 0.0), c1 = lueurT(q, 1.0), c2 = lueurT(q, 2.0);
  vec3 E = uLampes * recueT(c0, N) + uFeu * recueT(c1, N) + uCiel * recueT(c2, N) + uFond;
  E /= 1.0 + 0.42 * dot(E, vec3(0.2126, 0.7152, 0.0722)); // l'oeil s'habitue : ni brulure pres des feux, ni noir au loin
  a = mix(a, a * vec3(0.80, 0.92, 1.10), metal); // acier bleui
  col *= 1.0 - gAmbiant; // le ciel du dehors n'entre que par les fenêtres
  vec3 plus = a * (1.0 - metal) * E;
  // reflets : dalles et bois cirés, fer ; de loin le relief plus fin qu'un point de l'image est lissé
  vec3 Nr = normalize(mix(Ng, N, 0.6 * exp(-vViewDist * 0.10)));
  float r = clamp(rough * mix(1.0, 0.66, smoothstep(0.85, 0.97, Ng.y)), 0.22, 1.0);
  float a2 = r * r * r * r;
  vec3 F0 = mix(vec3(0.04), a, metal);
  float fr = pow(1.0 - clamp(dot(Nr, V), 0.0, 1.0), 5.0);
  vec3 F = F0 + (max(vec3(1.0 - r), F0) - F0) * fr;
  vec3 R = uLampes * eclatT(c0, Nr, V, a2) + uFeu * eclatT(c1, Nr, V, a2) + uCiel * eclatT(c2, Nr, V, a2);
  R += E * mix(0.35, 0.9, metal); // la salle elle-même, floue
  plus += R * F * spec * uReflet;
  col += plus;
  const vec3 LS = vec3(0.2126, 0.7152, 0.0722);
  gAmbiant = clamp(dot(plus, LS) / max(dot(col, LS), 1e-4), 0.0, 1.0) * 0.85; // les ombres de contact du jeu s'y posent
  return mix(col, dehors, rue);
}
`;
export const REPERE = '  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);';
const POSE_RUE = '  if (uStyle > 0.5) col = maison(col, albedo, N, vWorldPos - uTaverne, matMetal);\n';
const POSE = '  if (uStyle > 0.5) col = taverne(col, albedo, N, normalize(gl_FrontFacing ? vNormalW : -vNormalW), V, vWorldPos - uTaverne, clamp(matRough >= 0.0 ? matRough : uRough, 0.05, 1.0), matMetal, matSpec);\n';

// lignes ajoutées avant la brume, déclarations avant main
export function avantBrume(m, code, declare = '') {
  const i = m.fragmentShader.lastIndexOf('void main() {');
  if (i < 0 || m.fragmentShader.split(REPERE).length !== 2) throw new Error('taverne : repère de la brume introuvable dans le matériau du jeu');
  m.fragmentShader = `${m.fragmentShader.slice(0, i)}${declare}\n${m.fragmentShader.slice(i)}`.replace(REPERE, () => code + REPERE);
  m.needsUpdate = true;
  return m;
}

// tous les matériaux du jeu présents dans la page, une fois chacun (joueur compris)
export function brancherLueurs(racine) {
  let n = 0;
  racine.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m?.isShaderMaterial || m.userData.lueurs || m.fragmentShader.split(REPERE).length !== 2) continue;
      m.userData.lueurs = true;
      // les ajouts propres à une matière (cire, verre) restent après la lumière de la salle
      const i = m.fragmentShader.lastIndexOf('void main() {');
      const marque = m.userData.apres ?? REPERE;
      m.fragmentShader = `${m.fragmentShader.slice(0, i)}${FONCTIONS}${m.fragmentShader.slice(i)}`.replace(marque, () => (m.userData.rue ? POSE_RUE : POSE) + marque);
      m.fragmentShader = m.fragmentShader.replaceAll('salleP(vWorldPos,', 'salleP(vWorldPos - uTaverne,'); // reflets des pintes (../bar/pinte.js)
      Object.assign(m.uniforms, L);
      m.needsUpdate = true;
      n++;
    }
  });
  return n;
}

// force de base, puis vacillement : les bougies ensemble à peine, l'âtre franchement
const base = { lampes: L.uLampes.value.clone(), feu: L.uFeu.value.clone() };
export function regler(nom, r, g, b, k = 1) {
  if (nom === 'lampes' || nom === 'feu') base[nom].setRGB(r, g, b).multiplyScalar(k);
  else L[`u${nom[0].toUpperCase()}${nom.slice(1)}`].value.setRGB(r, g, b).multiplyScalar(k);
}
export const souffle = (t) => 1 + 0.07 * Math.sin(t * 7.9) + 0.05 * Math.sin(t * 13.3 + 1.7) + 0.06 * Math.sin(t * 3.1 + 0.6);
export function vaciller(t) {
  L.uLampes.value.copy(base.lampes).multiplyScalar(1 + 0.018 * Math.sin(t * 6.1) + 0.014 * Math.sin(t * 10.7 + 2));
  L.uFeu.value.copy(base.feu).multiplyScalar(souffle(t));
}
