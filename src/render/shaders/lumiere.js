// LUMIÈRE « façon Unreal Engine 5 » (17/12/2026, demande de l'utilisateur), en rendu réaliste. Trois effets, rendus au
// quart de la résolution (ou calculés dans la composition) pour rester presque gratuits :
//   VOLUME_FRAG     faisceaux dans l'air (brouillard volumétrique) : chaque rayon de la caméra traverse une brume basse
//                   et lit les cartes d'ombre de l'astre à chaque pas ; l'air brille au soleil et reste sombre derrière
//                   un arbre ou un mur, même quand le soleil est hors de l'écran (les rayons d'ASTRE_FRAG, eux, sont un
//                   flou d'écran vers le disque). Sortie : r = lumière reçue, g = profondeur ; lissée par
//                   OCCLUSION_FLOU_FRAG (shaders/contact.js).
//                   Et, jusqu'à 1,8 km (21/12/2026), les rayons qui percent entre les nuages : le motif de leurs
//                   ombres au sol (SHADOW, uNuageSol), donc chaque rayon tombe sur une tache de soleil.
//   REBOND_FRAG     lumière renvoyée par les surfaces voisines (l'idée de Lumen, limitée à ce que voit l'écran) : le pré
//                   verdit le bas des murs, un mur au soleil réchauffe l'ombre d'en face. Sortie : couleur, a = profondeur.
//   LUMIERE_LIRE    composition : lecture des deux, plus les ÉCLATS du soleil (étoile de diffraction, reflets dans
//                   l'objectif) ; cachés dès que le soleil l'est (part visible du disque lue dans la passe « astre »).
import { NOISE, SHADOW } from './chunks.js';
import { PROFONDEUR } from './contact.js';

// portée (m) des faisceaux (la carte d'ombre large va à 170 m) et de la lumière renvoyée
export const VOLUME_LOIN = 150;
export const REBOND_LOIN = 90;
// rayons entre les nuages : portée (m), pas, force
const RAYONS = { loin: 1800, pas: 14, force: 0.5 };

const POSITION = /* glsl */ `
uniform vec2 uTan; // tangentes des demi-angles de vue
vec3 posVue(vec2 uv) {
  float z = zVue(uv);
  return vec3((uv * 2.0 - 1.0) * uTan * z, -z);
}
// bruit à gradient entrelacé : un décalage par pixel, retiré ensuite par le flou
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
`;

export const VOLUME_FRAG = /* glsl */ `
${PROFONDEUR}
${POSITION}
${SHADOW}
uniform mat4 uVueInv;   // vue → scène
uniform vec3 uSunDir;
uniform float uSolRef;  // hauteur du sol sous le joueur
// bois de sapins (world/sapins/airBois.js) : hauteur du sol et couvert ; brume et renfort des rayons
uniform sampler2D uBoisSol;
uniform vec4 uBoisBoite;
uniform vec3 uBoisAir;
uniform vec3 uWorldOffset;
uniform float uTime;
varying vec2 vUv;
float ombreAir(vec3 p) {
  vec3 c = (uShadowMatrix * vec4(p, 1.0)).xyz;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.49 && c.z < 1.0) return texture(uShadowMap, vec3(c.xy, c.z - 0.001));
  c = (uShadowMatrix2 * vec4(p, 1.0)).xyz;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) > 0.49 || c.z > 1.0) return 1.0;
  return texture(uShadowMap2, vec3(c.xy, c.z - 0.0007));
}
// trouée des nuages au-dessus d'un point de l'air (1 : plein soleil) ; les deux grandes échelles d'ombreNuage
float trouee(vec3 p) {
  vec2 q = p.xz + uNuageSol.xy - uNuagePente * p.y;
  float n = nuBruit(q / 230.0 + 3.7) * 0.64 + nuBruit(q / 88.0 - 9.1) * 0.26 + 0.05;
  return 1.0 - smoothstep(uNuageSol.z - 0.03, uNuageSol.z + 0.08, n);
}
void main() {
  vec3 P = posVue(vUv);
  float z = -P.z;
  float l = length(P);
  vec3 o = uVueInv[3].xyz;
  vec3 d = mat3(uVueInv) * (P / l);
  float fin = min(l, ${VOLUME_LOIN.toFixed(1)});
  float g = grain();
  float s = 0.0;
  float plein = 0.0;
  float avant = 0.0;
  float brume = 0.0;
  float rais = 0.0;
  float dore = 0.0;
  vec3 oB = vec3((o.xz + uWorldOffset.xz - uBoisBoite.xy) * uBoisBoite.zw, o.y + uWorldOffset.y);
  vec3 dB = vec3(d.xz * uBoisBoite.zw, d.y);
  for (int i = 0; i < N_VOL; i++) {
    // pas de plus en plus longs : le détail des faisceaux est près de la caméra
    float k = (float(i) + 1.0) / float(N_VOL);
    float t1 = fin * k * k;
    vec3 p = o + d * mix(avant, t1, g);
    float densite = exp(-max(p.y - uSolRef - 4.0, 0.0) / 22.0);
    float q = (t1 - avant) * densite * exp(-avant * 0.006);
    float jour = ombreAir(p);
    if (uBoisAir.y > 0.0) {
      // sous les sapins : air plus chargé, où les rayons se découpent, et brume couchée au sol, par bancs lents
      vec3 b = oB + dB * mix(avant, t1, g);
      if (min(b.x, b.y) > 0.0 && max(b.x, b.y) < 1.0) {
        vec2 sol = textureLod(uBoisSol, b.xy, 0.0).rg;
        float h = max(b.z - sol.r, 0.0);
        // rayons et or du soleil s'éteignent passé 20 m : sur une longue vue ils s'ajoutaient et effaçaient la montagne
        // et rien dans les premiers mètres : le joueur prenait un voile orange
        float proche = exp(-max(mix(avant, t1, g) - 20.0, 0.0) / 30.0) * smoothstep(5.0, 14.0, mix(avant, t1, g));
        rais += q * jour * sol.g * exp(-h / 14.0) * proche;
        float banc = 0.62 + 0.38 * sin(b.x * 17.0 + uTime * 0.05 + 2.0 * sin(b.y * 13.0 - uTime * 0.037));
        // les premiers mètres restent nets : le joueur et ce qu'il touche ne sont pas voilés
        // nappe au sol, et un voile fin jusqu'aux premières branches : les troncs s'étagent
        float k = (t1 - avant) * uBoisAir.x * sol.g * (exp(-h / 2.4) * banc + 0.16 * exp(-h / 9.0)) * smoothstep(3.5, 13.0, mix(avant, t1, g));
        brume += k;
        dore += k * jour * proche;
      }
    }
    plein += q;
    s += q * jour;
    avant = t1;
  }
  // l'air renvoie surtout la lumière vers l'avant : fort face à l'astre, faible dos à lui
  float c = max(dot(d, uSunDir), 0.0);
  float phase = 0.1 + 0.3 * c * c + 0.9 * pow(c, 10.0);
  // sans la brume uniforme, déjà posée par applyFog : les faisceaux se détachent, le paysage n'est pas voilé de blanc
  // (négatif dans l'air à l'ombre, qui s'assombrit un peu)
  float air = clamp((s - 0.86 * plein) / 60.0 * phase, -0.2, 4.0);
  // la brume a la couleur du ciel (composition, uBrumeCol) ; le soleil n'y ajoute qu'un peu d'or
  // soleil bas : les faisceaux sont déjà plus forts et très orangés, le bois en prend moins et garde ses verts
  float bas = mix(0.45, 1.0, smoothstep(0.2, 0.6, uSunDir.y));
  float or = rais / 60.0 * (0.8 + 1.6 * c * c) * phase + (1.0 - exp(-dore * 0.05)) * (0.05 + 0.25 * c * c);
  air += bas * 0.38 * (1.0 - exp(-or / 0.38)); // plafonné : des rayons, jamais un voile
  if (uNuageSol.w > 0.0) {
    float loin = min(l, ${RAYONS.loin.toFixed(1)});
    float pas = loin / ${RAYONS.pas.toFixed(1)};
    float r = 0.0;
    for (int i = 0; i < ${RAYONS.pas}; i++) {
      float t = (float(i) + g) * pas;
      vec3 p = o + d * t;
      // rien tout près (l'air du joueur a ses propres faisceaux), l'air s'éclaircit en montant
      r += (trouee(p) - 0.7) * smoothstep(20.0, 160.0, t) * exp(-t / 1300.0 - max(p.y - uSolRef, 0.0) / 420.0);
    }
    float vers = 0.04 + 0.5 * c * c + 1.1 * pow(c, 6.0);
    // la composition atténue les faisceaux sur le ciel (× 0,35) : ceux-ci y vivent
    air += clamp(r * pas / 300.0, -0.1, 1.2) * vers * ${RAYONS.force.toFixed(2)} * (l > ${RAYONS.loin.toFixed(1)} ? 1.9 : 1.0) * (uNuageSol.w / 0.55);
  }
  gl_FragColor = vec4(air, z, N_VOL > 1 ? 0.42 * (1.0 - exp(-brume * 0.085)) : 0.0, 1.0); // un seul pas : faisceaux coupés
}
`;

export const REBOND_FRAG = /* glsl */ `
${PROFONDEUR}
${POSITION}
uniform sampler2D tScene;
uniform sampler2D tNormal;
uniform float uRayonR; // rayon (m)
varying vec2 vUv;
vec3 normale(vec2 uv) {
  vec3 n;
  n.xy = texture2D(tNormal, uv).xy * 2.0 - 1.0;
  n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
  return n;
}
void main() {
  vec3 P = posVue(vUv);
  float z = -P.z;
  if (z > ${REBOND_LOIN.toFixed(1)}) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, z);
    return;
  }
  vec3 N = normale(vUv);
  float a0 = 6.2831853 * grain();
  vec2 ru = min(vec2(uRayonR) / (2.0 * uTan * z), vec2(0.2 * uTan.y / uTan.x, 0.2));
  vec3 s = vec3(0.0);
  for (int i = 0; i < N_REB; i++) {
    float a = a0 + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * ru * ((float(i) + 0.5) / float(N_REB));
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    vec3 v = posVue(uv) - P;
    float vv = dot(v, v);
    vec3 dir = v / sqrt(vv + 1e-4);
    // reçu selon l'angle d'arrivée, émis par la face tournée vers le point, éteint au bord du rayon
    float w = max(dot(dir, N) - 0.03, 0.0) * (0.15 + 0.85 * max(dot(normale(uv), -dir), 0.0)) * max(0.0, 1.0 - vv / (uRayonR * uRayonR));
    s += min(texture2D(tScene, uv).rgb, vec3(3.0)) * w;
  }
  s *= 1.0 - smoothstep(${(REBOND_LOIN * 0.6).toFixed(1)}, ${REBOND_LOIN.toFixed(1)}, z);
  gl_FragColor = vec4(s / float(N_REB), z);
}
`;

// flou séparable de la lumière renvoyée, arrêté aux changements de profondeur (alpha)
export const REBOND_FLOU_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tSrc, vUv);
  vec3 s = c.rgb * 0.24;
  float p = 0.24;
  float tol = 1.0 / (0.15 + c.a * 0.04);
  for (int i = 1; i <= 4; i++) {
    float w0 = i == 1 ? 0.2 : i == 2 ? 0.13 : i == 3 ? 0.07 : 0.03;
    for (int k = -1; k <= 1; k += 2) {
      vec4 q = texture2D(tSrc, vUv + uDir * float(i * k));
      float w = w0 * max(0.0, 1.0 - abs(q.a - c.a) * tol);
      s += q.rgb * w;
      p += w;
    }
  }
  gl_FragColor = vec4(s / p, c.a);
}
`;

// à inclure après OCCLUSION_LIRE (zVue) ; tAstre et uSoleil sont ceux de la composition
export const LUMIERE_LIRE = /* glsl */ `
uniform sampler2D tVolume;
uniform sampler2D tRebond;
uniform vec2 uQuart;     // texel du quart de résolution
uniform vec3 uVolumeCol; // couleur et force des faisceaux (0 : coupés)
uniform vec3 uBrumeCol;  // couleur de la brume du bois de sapins (lumière du ciel)
uniform float uRebond;   // force de la lumière renvoyée (0 : coupée)
uniform float uEclats;   // force des éclats (0 : coupés, soleil hors de vue)
uniform float uTourne;   // rotation lente de l'étoile quand la caméra tourne (rad)
// les quatre texels voisins, pesés par leur profondeur : rien ne déborde d'un objet proche sur le fond
void lireLumiere(vec2 uv, out float volume, out vec3 rebond, out float brume) {
  volume = 0.0;
  brume = 0.0;
  rebond = vec3(0.0);
  float z = zVue(uv);
  vec2 p = uv / uQuart - 0.5;
  vec2 b = floor(p);
  vec2 f = p - b;
  float tol = 1.0 / (0.1 + z * 0.04);
  float w = 0.0;
  for (int j = 0; j < 2; j++) {
    for (int i = 0; i < 2; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 q = (b + o + 0.5) * uQuart;
      vec2 m = mix(1.0 - f, f, o);
      vec3 v = texture2D(tVolume, q).rgb;
      float d = (v.g - z) * tol;
      float k = (m.x * m.y + 0.001) / (0.05 + d * d);
      volume += v.r * k;
      brume += v.b * k;
      if (uRebond > 0.0) rebond += texture2D(tRebond, q).rgb * k;
      w += k;
    }
  }
  volume /= w;
  brume /= w;
  rebond /= w;
}
// part visible du disque : cinq lectures autour de lui ; une feuille qui passe devant fait scintiller l'étoile
float soleilVisible(vec2 s, float aspect) {
  if (s.x < -0.02 || s.y < -0.02 || s.x > 1.02 || s.y > 1.02) return 0.0;
  vec2 e = vec2(0.009 / aspect, 0.009);
  float v = texture2D(tAstre, s).g * 2.0;
  v += texture2D(tAstre, s + vec2(e.x, 0.0)).g + texture2D(tAstre, s - vec2(e.x, 0.0)).g;
  v += texture2D(tAstre, s + vec2(0.0, e.y)).g + texture2D(tAstre, s - vec2(0.0, e.y)).g;
  return v / 6.0;
}
// tache d'un reflet dans l'objectif : disque doux, plus clair au bord
float reflet(vec2 q, float r) {
  float d = length(q) / r;
  return smoothstep(1.0, 0.82, d) * (0.35 + 0.65 * d * d);
}
// vis : part visible du soleil (soleilVisible)
vec3 eclatsSoleil(vec2 uv, vec2 s, float aspect, float vis) {
  if (vis < 0.01) return vec3(0.0);
  vec2 q = (uv - s) * vec2(aspect, 1.0);
  float r = length(q);
  float a = atan(q.y, q.x) + uTourne;
  // étoile : huit grandes aiguilles et seize petites, de longueurs inégales, effilées vers la pointe
  float longues = pow(abs(cos(a * 4.0)), 90.0) * (0.65 + 0.35 * cos(a * 2.0 + 0.6));
  float courtes = pow(abs(cos(a * 8.0 + 0.4)), 60.0) * (0.5 + 0.5 * cos(a * 3.0 + 1.7));
  float etoile = longues * exp(-r * 5.5) + courtes * exp(-r * 13.0) * 0.6;
  // une étoile partiellement cachée est la plus vive : le soleil « perce »
  float perce = mix(1.9, 1.0, smoothstep(0.3, 0.95, vis));
  vec3 c = vec3(1.0, 0.93, 0.82) * etoile * 9.0 * perce;
  c += vec3(1.0, 0.95, 0.88) * exp(-r * r * 900.0) * 5.0;
  // anneau irisé très léger autour du soleil
  vec3 an = exp(-pow((vec3(r) - vec3(0.262, 0.25, 0.238)) * 45.0, vec3(2.0)));
  c += an * 0.05;
  // reflets dans l'objectif, alignés sur le centre de l'image
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 axe = (s - 0.5) * vec2(aspect, 1.0);
  c += vec3(0.35, 0.75, 0.5) * reflet(p + axe * 0.35, 0.028) * 0.10;
  c += vec3(0.9, 0.55, 0.3) * reflet(p + axe * 0.62, 0.05) * 0.055;
  c += vec3(0.35, 0.5, 0.95) * reflet(p + axe * 1.05, 0.085) * 0.045;
  c += vec3(0.8, 0.4, 0.7) * reflet(p - axe * 0.45, 0.018) * 0.10;
  return c * vis;
}
`;
