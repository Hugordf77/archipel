// TERRE DES SENTIERS (22/12/2026) : matière procédurale cuite dans Blender (scripts/modeles/terre), posée sur le terrain le
// long des sentiers de montagne (world/chemins/sentiers.js). Incluse par la branche TERRAIN du shader toon (materials.js).
//
//  - où : une carte de distance au bord du sentier (1 m par point, lue en filtrage linéaire). Le bord est calculé au pixel :
//    ni escalier ni pointillé, de près comme de loin, quel que soit le niveau de détail du relief ;
//  - deux lectures de la même image, l'une tournée, mêlées par grandes plaques : aucune répétition visible ;
//  - bord rongé par l'herbe, les pierres percent d'abord ; milieu tassé et poussiéreux ; neige foulée en altitude.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { SENTIERS } from '../../world/chemins/sentiers.js';

export const PORTEE_SDF = 4; // m de part et d'autre du bord, codés sur 8 bits
const PAS_SDF = 1;
// image cuite (scripts/modeles/terre/blender/terre.py) : côté du carreau et hauteur du canal bleu (m), hauteur moyenne (0 à 1)
const COTE = 2.4;
const TERRE_CREUX = 0.05;
const NIVEAU = 0.34;

// carte de distance signée au bord (négative dedans) : { data, w, h, x0, z0 } ; 0 = loin, 255 = au milieu
export function carteSentiers(sentiers = SENTIERS) {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { pts } of sentiers) for (let k = 0; k < pts.length; k += 3) {
    x0 = Math.min(x0, pts[k]);
    x1 = Math.max(x1, pts[k]);
    z0 = Math.min(z0, pts[k + 1]);
    z1 = Math.max(z1, pts[k + 1]);
  }
  x0 = Math.floor(x0) - 8;
  z0 = Math.floor(z0) - 8;
  const w = Math.ceil((x1 + 8 - x0) / PAS_SDF);
  const h = Math.ceil((z1 + 8 - z0) / PAS_SDF);
  const data = new Uint8Array(w * h);
  for (const { pts, l } of sentiers) for (let k = 0; k + 5 < pts.length; k += 3) {
    const [ax, az, , bx, bz] = pts.slice(k, k + 5);
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1e-9;
    const r = l / 2 + PORTEE_SDF;
    const i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + r - x0) / PAS_SDF));
    const j1 = Math.min(h - 1, Math.ceil((Math.max(az, bz) + r - z0) / PAS_SDF));
    for (let j = Math.max(0, Math.floor((Math.min(az, bz) - r - z0) / PAS_SDF)); j <= j1; j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / PAS_SDF)); i <= i1; i++) {
      const x = x0 + (i + 0.5) * PAS_SDF - ax;
      const z = z0 + (j + 0.5) * PAS_SDF - az;
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2));
      const d = Math.hypot(x - dx * t, z - dz * t) - l / 2;
      const v = Math.round(255 * (0.5 - (0.5 * d) / PORTEE_SDF));
      if (v > data[j * w + i]) data[j * w + i] = Math.min(255, v);
    }
  }
  return { data, w, h, x0, z0 };
}

const carte = carteSentiers();
const sdf = new THREE.DataTexture(carte.data, carte.w, carte.h, THREE.RedFormat, THREE.UnsignedByteType);
sdf.minFilter = sdf.magFilter = THREE.LinearFilter;
sdf.unpackAlignment = 1;
sdf.needsUpdate = true;

// neutre d'un pixel en attendant l'image (et dans les tests)
function image(nom, neutre) {
  const t = new THREE.DataTexture(new Uint8Array(neutre), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  const u = { value: t };
  if (typeof document === 'undefined' || typeof Image === 'undefined') return u;
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  new THREE.TextureLoader().load(`${base}textures/matieres/${nom}.jpg`, (x) => {
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.colorSpace = THREE.NoColorSpace;
    x.anisotropy = 8;
    u.value = x;
  });
  return u;
}

export const TERRE_U = {
  uSentiers: { value: sdf },
  // x0, z0, 1 / largeur, 1 / hauteur de la carte (m absolus)
  uSentiersBoite: { value: new THREE.Vector4(carte.x0, carte.z0, 1 / (carte.w * PAS_SDF), 1 / (carte.h * PAS_SDF)) },
  uTerreCouleur: image('terre-couleur', [122, 95, 69, 255]),
  uTerreRelief: image('terre-relief', [128, 128, 87, 255]),
};
// réglages : valeur (puissance), saturation, part d'éclat rasant gardée
TERRE_U.uTerreTon = { value: new THREE.Vector3(0.52, 0.66, 0.3) };
TERRE_U.uTerreProf = { value: 1 }; // profondeur des grains (0 : relief d'ombrage seul)
Object.assign(U, TERRE_U);

export const TERRE = /* glsl */ `
uniform sampler2D uSentiers;
uniform vec4 uSentiersBoite;
uniform sampler2D uTerreCouleur;
uniform sampler2D uTerreRelief;
uniform vec3 uTerreTon;
uniform float uTerreProf;
float terreW = 0.0; // part de terre au pixel (rugosité)
float terreMouille = 0.0;
float terreOmbre = 1.0; // ombre que les grains et les pierres se portent (soleil seul)
const mat2 TERRE_R = mat2(0.788, 0.616, -0.616, 0.788);
// hauteur (0 à 1) des deux lectures mêlées ; q en carreaux
float terreHaut(vec2 q, float m, float lod) {
  float h = m < 1.0 ? textureLod(uTerreRelief, q, lod).b * (1.0 - m) : 0.0;
  return m > 0.0 ? h + textureLod(uTerreRelief, TERRE_R * q * 0.83 + 0.37, lod).b * m : h;
}
// neige : part de neige au pixel, avant le sentier ; V : vers la caméra
void terreSentier(inout vec3 albedo, inout vec3 N, vec3 V, vec3 wA, float dist, float neige) {
  terreW = 0.0;
  vec2 q = (wA.xz - uSentiersBoite.xy) * uSentiersBoite.zw;
  // dérivées prises avant tout retour : elles n'ont de sens que calculées partout
  vec2 px = dFdx(wA.xz);
  vec2 py = dFdy(wA.xz);
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= 1.0 || q.y >= 1.0) return;
  float v = textureLod(uSentiers, q, 0.0).r;
  if (v < 0.2) return;
  float d = (0.5 - v) * ${(2 * PORTEE_SDF).toFixed(1)}; // m au-delà du bord
  // taille d'un pixel au sol : loin, le bord s'élargit au lieu de scintiller
  float pas = max(length(px), length(py));
  // bord : ondulation du passage, rongé par les touffes
  float fin = 1.0 - smoothstep(40.0, 110.0, dist);
  d += (vnoise(wA.xz * 0.55 + 3.1) - 0.5) * 0.9;
  if (fin > 0.0) d += ((vnoise(wA.xz * 2.9) - 0.5) * 0.55 + (vnoise(wA.xz * 9.0) - 0.5) * 0.22) * fin;
  d -= min(pas * 0.6, 0.9);
  // lisière : ombre au pied de l'herbe
  if (d > 0.45 + pas) {
    albedo *= 1.0 - 0.22 * smoothstep(1.1, 0.0, d) * (1.0 - neige);
    return;
  }
  vec2 p = wA.xz / ${COTE.toFixed(1)};
  vec2 dx = px / ${COTE.toFixed(1)};
  vec2 dy = py / ${COTE.toFixed(1)};
  // plaque de l'une ou de l'autre lecture
  float m = smoothstep(0.44, 0.56, vnoise(wA.xz / 3.1 + 5.3));
  // PROFONDEUR (22/12/2026, demande : « plus de profondeur sur les grains ») : de près, le rayon du regard descend dans
  // la hauteur de la terre jusqu'à la toucher ; grains et pierres se cachent les uns les autres et glissent quand la caméra bouge
  float proche = (1.0 - smoothstep(13.0, 24.0, dist)) * uTerreProf;
  float lod = max(log2(pas * ${(2048 / COTE).toFixed(1)}), 0.0);
  terreOmbre = 1.0;
  if (proche > 0.0) {
    float prof = ${((TERRE_CREUX * 1.3) / COTE).toFixed(5)} * proche;
    float Vn = max(dot(V, N), 0.0);
    vec2 descente = -(V - N * Vn).xz / max(Vn, 0.22) * prof;
    // de très près, plus de pas ; au-delà de 6 m ils feraient moins d'un pixel
    float n = floor(mix(24.0, 10.0, Vn) * mix(1.6, 0.8, smoothstep(1.5, 7.0, dist)));
    float k = 1.0 / n;
    vec2 s = p - descente * ${(1 - NIVEAU).toFixed(2)}; // la hauteur moyenne reste au niveau du sol réel
    float niveau = 1.0;
    float h = terreHaut(s, m, lod);
    float avant = niveau - h;
    for (int i = 0; i < 38; i++) {
      if (h >= niveau || float(i) >= n) break;
      avant = niveau - h;
      niveau -= k;
      s += descente * k;
      h = terreHaut(s, m, lod);
    }
    // point exact entre les deux derniers pas : trois partages en deux, puis une droite (sans eux, des marches)
    float recul = 0.0;
    float largeur = 1.0;
    float apres = h - niveau;
    for (int i = 0; i < 3; i++) {
      largeur *= 0.5;
      float essai = recul + largeur;
      float e = terreHaut(s - descente * k * essai, m, lod) - (niveau + k * essai);
      if (e > 0.0) {
        recul = essai;
        apres = e;
      } else avant = -e;
    }
    p = s - descente * k * (recul + largeur * clamp(apres / max(apres + avant, 1e-4), 0.0, 1.0));
    // ombre des grains : de ce point, vers le soleil
    float NL = dot(N, uSunDir);
    if (NL > 0.03) {
      vec2 versS = (uSunDir - N * NL).xz / max(NL, 0.2) * prof;
      float h0 = terreHaut(p, m, lod);
      float occ = 0.0;
      for (int i = 1; i <= 7; i++) {
        float t = float(i) * float(i) * 0.0102; // pas serrés au départ : l'ombre des plus petits grains
        occ = max(occ, (terreHaut(p + versS * t, m, lod) - h0 - t) * (1.0 - t));
      }
      terreOmbre = 1.0 - 0.9 * proche * smoothstep(0.015, 0.10, occ);
    }
  }
  vec2 p2 = TERRE_R * p * 0.83 + 0.37;
  vec2 dx2 = TERRE_R * dx * 0.83;
  vec2 dy2 = TERRE_R * dy * 0.83;
  vec3 r1 = vec3(0.5, 0.5, ${NIVEAU.toFixed(2)});
  vec3 r2 = r1;
  vec3 c1 = vec3(0.0);
  vec3 c2 = vec3(0.0);
  if (m < 1.0) {
    r1 = textureGrad(uTerreRelief, p, dx, dy).rgb;
    c1 = textureGrad(uTerreCouleur, p, dx, dy).rgb;
  }
  if (m > 0.0) {
    r2 = textureGrad(uTerreRelief, p2, dx2, dy2).rgb;
    c2 = textureGrad(uTerreCouleur, p2, dx2, dy2).rgb;
  }
  float haut = mix(r1.b, r2.b, m) - ${NIVEAU.toFixed(2)};
  // pierres et bosses percent l'herbe les premières
  d -= haut * 0.6 * fin;
  float flou = max(0.05, pas * 0.8);
  float w = 1.0 - smoothstep(-flou, flou, d);
  albedo *= 1.0 - 0.22 * (1.0 - w) * smoothstep(1.1, 0.0, d) * (1.0 - neige);
  terreOmbre = mix(1.0, terreOmbre, w);
  if (w < 0.004) return;
  vec3 c = mix(c1, c2, m);
  // l'étalonnage du jeu densifie et sature plus que l'atelier Blender : terre éclaircie, teinte retenue
  c = pow(c, vec3(uTerreTon.x));
  c = max(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uTerreTon.y), vec3(0.01));
  // creux entre les grains : le ciel y entre moins
  c *= mix(1.0, smoothstep(-0.30, 0.10, haut) * 0.55 + 0.55, fin);
  // grain fin : la même matière relue six fois plus petite, à moins de 8 m
  vec2 gFin = vec2(0.0);
  float tresPres = 1.0 - smoothstep(3.5, 8.0, dist);
  if (tresPres > 0.0) {
    vec3 f = textureGrad(uTerreRelief, p * 6.1 + 0.21, dx * 6.1, dy * 6.1).rgb;
    gFin = (f.rg * 2.0 - 1.0) * 0.55 * tresPres;
    c *= 1.0 + (f.b - ${NIVEAU.toFixed(2)}) * 1.3 * tresPres;
  }
  // le milieu, plus foulé : clair et poussiéreux ; les bords gardent la terre sombre
  float milieu = smoothstep(-0.15, -1.0, d);
  float large = vnoise(wA.xz / 7.0 + 1.9);
  c *= mix(0.86, 1.10, milieu * (0.55 + 0.45 * large));
  c = mix(c, dot(c, vec3(0.299, 0.587, 0.114)) * vec3(1.22, 0.98, 0.70), 0.10 + 0.2 * large);
  // creux restés humides
  float mouille = smoothstep(0.58, 0.8, vnoise(wA.xz / 4.3 + 9.4) - haut * 1.3) * (1.0 - milieu * 0.5);
  c *= 1.0 - 0.34 * mouille;
  // altitude : neige foulée, tassée dans les creux, terre et pierres à découvert sur les bosses et au milieu
  float reste = neige * smoothstep(0.72, 0.30, large * 0.35 + milieu * 0.30 + haut * 1.2 + 0.10);
  c = mix(c, vec3(0.84, 0.86, 0.90), reste * 0.9);
  vec2 g = (r1.rg * 2.0 - 1.0) * (1.0 - m);
  g += ((r2.rg * 2.0 - 1.0) * TERRE_R) * m;
  g += gFin;
  g *= ${(1.1 / 0.55).toFixed(3)} * (1.0 - 0.6 * reste) * (1.0 - smoothstep(60.0, 160.0, dist));
  // v de l'image suit z : la pente se retranche telle quelle ; ornière légère (le milieu plus bas que les bords)
  vec3 Nb = normalize(N - vec3(g.x, 0.0, g.y) * N.y);
  albedo = mix(albedo, c, w);
  N = normalize(mix(N, Nb, w));
  terreW = w;
  terreMouille = mouille * (1.0 - reste);
}
`;
