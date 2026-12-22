// NAPPES DE FLEURS BLANCHES (17/12/2026, demande de l'utilisateur : « des fleurs blanches épaisses étalées sur plein de
// zones du jeu »). Des fleurs charnues, au ras du pré, en champs serrés de 30 à 200 m posés partout où l'herbe pousse.
//
//  - Où : fleursNappe(x, z), un bruit du monde (shaders/chunks.js, HERBE ; miroir JavaScript ci-dessous), multiplié par la
//    carte d'herbe de la tuile : ni chemin, ni roche, ni eau, ni maison, et rien à stocker ni à sauvegarder.
//  - De près (72 m, mêmes anneaux et mêmes cellules que l'herbe, HerbeSystem) : de vraies fleurs en relief, trois niveaux
//    de détail. Même sol, même vent, mêmes pas qui couchent, même fauche à l'épée que les brins.
//  - Plus loin, jusqu'à 750 m : d'autres vraies fleurs, plus grosses et plus espacées (fleursLoin.js).
//  - Au-delà, et sous les fleurs lointaines : le terrain blanchit aux mêmes places (materials.js, branche TERRAIN).
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { HERBE_COMMUN, herbeFragment } from './materiau.js';
export { nappe, cellulesFleuries } from './nappes.js';

// fleurs par cellule de 2 m dans une nappe pleine, par anneau (près, milieu, loin)
export const FLEURS_PRESETS = {
  high: [104, 46, 18],
  medium: [80, 36, 14],
  low: [44, 18, 0],
};
const MAX = 104;
export const FLEUR_RAYON = 0.092; // m, rayon moyen d'une fleur de près

// Une fleur, rayon 1, cœur à l'origine, face vers +y. Sommet : x, y, z ; partie : 0 à 1 le long du pétale, 2 cœur,
// −2 pied de la tige, −1 haut de la tige (x : côté)
export function fleur(niveau) {
  const p = [];
  const tri = (...s) => p.push(...s);
  const petale = (a, r0, r1, large, haut, creux, plis) => {
    const at = (r, w, y, t) => [Math.cos(a) * r - Math.sin(a) * w, y, Math.sin(a) * r + Math.cos(a) * w, t];
    const b = at(r0, 0, haut * 0.3, 0);
    const g = at(r1 * 0.62, large, haut + creux, 0.6);
    const d = at(r1 * 0.62, -large, haut + creux, 0.6);
    const bout = at(r1, 0, haut * 0.7, 1);
    if (!plis) {
      tri(b, g, bout, b, bout, d);
      return;
    }
    // pétale charnu : bombé au milieu, bout rond à deux coins, bord retombant
    const c = at(r1 * 0.6, 0, haut + creux + 0.16, 0.55);
    const bg = at(r1 * 0.93, large * 0.62, haut * 0.75 + creux * 0.5, 0.95);
    const bd = at(r1 * 0.93, -large * 0.62, haut * 0.75 + creux * 0.5, 0.95);
    tri(b, g, c, b, c, d, g, bg, c, c, bg, bout, c, bout, bd, c, bd, d);
  };
  if (niveau === 0) {
    for (let k = 0; k < 6; k++) petale((k / 6) * Math.PI * 2, 0.08, 1, 0.43, 0.14, 0.0, true);
    for (let k = 0; k < 5; k++) petale((k / 5) * Math.PI * 2 + 0.4, 0.05, 0.64, 0.3, 0.42, 0.1, false);
  } else if (niveau === 1) {
    for (let k = 0; k < 6; k++) petale((k / 6) * Math.PI * 2, 0.0, 1, 0.5, 0.25, 0.0, false);
  } else {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const b = ((k + 1) / 5) * Math.PI * 2;
      tri([0, 0.35, 0, 0.5], [Math.cos(b), 0.1, Math.sin(b), 1], [Math.cos(a), 0.1, Math.sin(a), 1]);
    }
  }
  if (niveau < 2) {
    const n = niveau === 0 ? 6 : 4;
    const r = niveau === 0 ? 0.24 : 0.28;
    const y = niveau === 0 ? 0.5 : 0.32;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const b = ((k + 1) / n) * Math.PI * 2;
      tri([0, y + 0.2, 0, 2], [Math.cos(b) * r, y, Math.sin(b) * r, 2], [Math.cos(a) * r, y, Math.sin(a) * r, 2]);
    }
    tri([-1, 0, 0, -2], [1, 0, 0, -2], [0, 1, 0, -1]);
  }
  return p;
}

// MAX fleurs à la suite (drawRange : les n premières) ; normales à plat, tournées vers le haut
export function fleursGeometrie(niveau) {
  const s = fleur(niveau);
  const n = s.length;
  const pos = new Float32Array(MAX * n * 3);
  const nor = new Float32Array(MAX * n * 3);
  const info = new Float32Array(MAX * n * 2);
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  for (let q = 0; q < n; q += 3) {
    A.fromArray(s[q]);
    B.fromArray(s[q + 1]).sub(A);
    C.fromArray(s[q + 2]).sub(A);
    B.cross(C).normalize();
    if (B.y < 0) B.negate();
    for (let f = 0; f < MAX; f++) {
      for (let v = 0; v < 3; v++) {
        const k = f * n + q + v;
        pos.set(s[q + v].slice(0, 3), k * 3);
        nor.set([B.x, B.y, B.z], k * 3);
        info[k * 2] = f;
        info[k * 2 + 1] = s[q + v][3];
      }
    }
  }
  return { sommets: n, position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aInfo: new THREE.BufferAttribute(info, 2) };
}

const fleursVert = /* glsl */ `
${HERBE_COMMUN}
attribute vec2 aInfo;
void main() {
  float i = aInfo.x;
  float partie = aInfo.y;
  // place : suite R2 décalée par cellule, comme les brins (tout préfixe reste bien réparti)
  vec2 cellId = floor(aCell * 0.5 + 0.5);
  vec2 jit = vec2(hash12(cellId * 1.53 + 41.0), hash12(cellId * 1.27 - 23.0));
  vec2 p = fract(vec2(0.5) + i * vec2(0.7548776662, 0.5698402910) + jit) - 0.5;
  p += (vec2(hash12(cellId * 2.9 + i * 0.41), hash12(cellId * 2.1 - i * 0.59)) - 0.5) * 0.16;
  vec2 local = clamp(aCell + 1.0 + p * 2.0, uTile, uTile + 64.0);
  vec2 lt = local - uTile;
  vec4 champ = texture(uChamp, (lt + 0.5) / 65.0);
  vec2 wxz = (modelMatrix * vec4(local.x, 0.0, local.y, 1.0)).xz;
  float n = bladesAt(ringDist(wxz));
  float dens = uFleurs * n * smoothstep(0.2, 0.55, champ.r);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (dens - i < 0.02) return;
  float keep = clamp(dens * fleursNappe(wxz + uWorldOffset.xz) - i, 0.0, 1.0);
  if (keep < 0.02) return;
  vec3 n0;
  float gy = groundH(lt, n0);
  vec4 base = modelMatrix * vec4(local.x, gy, local.y, 1.0);
  vec3 wA = base.xyz + uWorldOffset;
  keep *= 1.0 - smoothstep(0.25, 0.75, solNu(wA.xz, n0.y));
  float cut = texture(uCoupe, lt / 64.0 * (128.0 / 129.0) + 0.5 / 129.0).r;
  keep *= 1.0 - smoothstep(0.1, 0.5, cut);
  if (keep < 0.02) return;
  float r1 = hash12(cellId * 0.83 + i * 0.6180339);
  float r2 = hash12(cellId * 1.19 - i * 0.4142135 + 5.0);
  float r3 = hash12(cellId * 2.71 + i * 0.7320508 + 1.0);
  // taille : moins de fleurs au loin, donc plus larges (la nappe garde sa couverture)
  float large = min(pow(uCounts.x / max(n, 1.0), 0.45), 2.6);
  float R = ${FLEUR_RAYON.toFixed(4)} * (0.75 + 0.75 * r2 * r2 + 0.1 * r1) * large * keep;
  float pres = smoothstep(1.2, 4.5, distance(cameraPosition.xz, base.xz));
  // caméra au ras du pré : les fleurs collées à l'objectif se font petites, elles bouchaient la vue
  R *= mix(0.3, 1.0, smoothstep(1.0, 3.6, distance(cameraPosition, base.xyz + vec3(0.0, 0.4, 0.0))));
  // juste au-dessus des pointes de l'herbe
  float H = (champ.g * 1.2 * (0.8 + 0.4 * r1) + 0.1) * mix(0.55, 1.0, keep) * mix(0.6, 1.0, pres);
  vec2 wd = normalize(uWindDir + vec2(0.0001));
  float a = atan(wd.y, wd.x) + (r3 - 0.5) * 4.0;
  vec3 dir = vec3(cos(a), 0.0, sin(a));
  vec3 tete = dir * H * 0.22 + vec3(0.0, H, 0.0);
  // la fleur regarde le ciel, un peu de côté
  vec3 hn = normalize(vec3(0.0, 1.0, 0.0) + dir * (0.2 + 0.55 * r1) + n0 * 0.3);
  vec3 tx = normalize(cross(hn, vec3(sin(r2 * 6.28), 0.0, cos(r2 * 6.28))));
  vec3 tz = cross(tx, hn);
  vec3 off;
  vec3 nor;
  float haut = 1.0;
  if (partie < -0.5) {
    haut = partie < -1.5 ? 0.0 : 1.0;
    off = tete * haut + vec3(dir.z, 0.0, -dir.x) * position.x * 0.008 * large;
    nor = n0;
  } else {
    off = tete + (tx * position.x + hn * position.y + tz * position.z) * R;
    // pétales doux : la facette ne compte que pour un tiers, le reste suit le bombé de la fleur
    vec3 bombe = vec3(position.x * 0.55, 1.0, position.z * 0.55);
    vec3 nl = normalize(mix(bombe, normal, 0.34));
    nor = normalize(tx * nl.x + hn * nl.y + tz * nl.z);
  }
  vec3 wp = base.xyz + off;
  // vent et pas : comme les brins (materiau.js), la fleur entière se déplace avec sa tige
  wp += windOffset(base.xyz, 0.5 * H * haut, r1 * 6.0);
  float wave = herbeOnde(wA.xz);
  wp.xz += wd * wave * H * 0.3 * haut;
  vec2 pushV = vec2(0.0);
  float push = 0.0;
  for (int k = 0; k < 8; k++) {
    vec4 P = uPushers[k];
    if (P.z <= 0.0) continue;
    vec2 dp = base.xz - P.xy;
    float pk = smoothstep(P.z, 0.0, length(dp)) * P.w;
    pushV += normalize(dp + 0.0001) * pk;
    push = max(push, pk);
  }
  float pl = length(pushV);
  if (pl > 1.0) pushV /= pl;
  wp.xz += pushV * H * 0.8 * haut;
  wp.y -= push * H * 0.6 * haut;
  // couleur : blanc crème, gorge vert tendre, quelques fleurs à peine rosées ; cœur jaune d'or
  vec3 blanc = mix(vec3(0.93, 0.925, 0.89), vec3(0.94, 0.88, 0.89), smoothstep(0.8, 1.0, r3));
  if (partie > 1.5) vAlbedo = vec3(0.93, 0.68, 0.16);
  else if (partie > -0.5) vAlbedo = mix(vec3(0.70, 0.76, 0.50), blanc, smoothstep(0.0, 0.45, partie)) * mix(0.84, 1.0, clamp(position.y * 2.2, 0.0, 1.0));
  else vAlbedo = herbeReel(mix(uPied, uMilieu, haut));
  vT = 0.0;
  vNormalW = normalize(mix(n0, nor, 0.65));
  vShadow = shadow1(base.xyz + vec3(0.0, H, 0.0) + n0 * 0.05);
  vLantern = lanternLight(vec3(1.0), base.xyz, n0);
  vWorldPos = wp;
  vec4 mv = viewMatrix * applyCurve(vec4(wp, 1.0));
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

// mêmes uniformes que le matériau des brins de la tuile (textures comprises, par référence) ; seul le nombre de
// fleurs par anneau diffère
export function fleursMaterial(herbe, uCounts) {
  return new THREE.ShaderMaterial({
    name: 'fleurs-blanches',
    glslVersion: THREE.GLSL3,
    uniforms: { ...herbe.uniforms, uFleurs: U.uFleurs, uCounts },
    vertexShader: fleursVert,
    fragmentShader: herbeFragment(false),
    side: THREE.DoubleSide,
  });
}
