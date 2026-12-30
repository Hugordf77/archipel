// HERBE LOINTAINE (21/12/2026, demande de l'utilisateur : « de loin l'herbe n'est pas visible, mais je ne veux pas que ça
// consomme ») : là où s'arrêtent les brins du tapis (anneaux de HerbeSystem, 60 à 72 m), des touffes continuent jusqu'à
// PORTEE m. Une touffe vaut une poignée de brins (5 triangles, puis 3), de plus en plus espacée et large avec la distance :
// jamais plus fine qu'un pixel, et quelques dizaines de milliers de triangles pour toute une colline.
// Rien n'est semé ni gardé touffe par touffe : le shader les place par hachage dans des cellules de COTE m, sur les
// mêmes triangles que le relief à 4 m (texture des hauteurs et des couleurs d'une île ou section). Le relief est lu dans
// les maillages déjà chargés (IslandManager, lod1.geo) : un relief remplacé ou retouché par l'Atelier est relu tout seul.
import { sentierPres } from '../../world/chemins/sentiers.js';
import { herbeSousCouvert } from '../../world/sapins/couvert.js';
import * as THREE from 'three';
import { ORIGIN, U } from '../../core/globals.js';
import { eauSous, toucheEaux } from '../../world/edition/eaux.js';
import { COUCHE } from '../../world/edition/terrain.js';
import { palier } from './placement.js';
import { CUIT_LARGE, HERBE_COMMUN, herbeFragment } from './materiau.js';
import { Four } from './cuisson.js';

export const COTE = 16; // m, côté d'une cellule
export const PORTEE = 290; // m, plus aucune touffe au-delà
export const RELAIS = 140; // m, touffes simples (3 brins) au-delà
// touffes par cellule : près (jusqu'à 90 m), loin (à partir de 140 m) ; par qualité
export const TOUFFES = { low: [110, 34], medium: [230, 95], high: [300, 130] };
const MAX = 300;
const BRINS = [5, 3];
// cellules rangées par nombre de touffes utiles (voir PALIERS, placement.js) : part des touffes du niveau
export const PALIERS_LOIN = [1, 0.7, 0.45, 0.2];
const MARGE_LOIN = 2.5; // m : une touffe sort un peu de sa cellule, et le joueur bouge entre deux rangements
const MOVE = 1;
const TURN = (1.5 * Math.PI) / 180;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// touffes voulues par cellule à la distance d (même calcul dans le shader)
export function touffesA(d, [pres, loin]) {
  return (pres + (loin - pres) * smooth(90, RELAIS, d)) * (1 - smooth(200, PORTEE, d));
}

// patch de MAX touffes : pour chaque sommet, côté du brin (−1, 1, 0 à la pointe), hauteur (0, 1), rang touffe × 8 + brin
export function patchTouffes(niveau) {
  const B = BRINS[niveau];
  const pos = new Float32Array(MAX * B * 9);
  let q = 0;
  for (let i = 0; i < MAX; i++) {
    for (let b = 0; b < B; b++) {
      for (const [cote, t] of [[-1, 0], [1, 0], [0, 1]]) {
        pos[q++] = cote;
        pos[q++] = t;
        pos[q++] = i * 8 + b;
      }
    }
  }
  return new THREE.BufferAttribute(pos, 3);
}

// Cellules (origines absolues x, z à la suite) d'un carré [x0, x1[ × [z0, z1[ à dessiner autour du joueur (absolu),
// par niveau : [touffes fournies, touffes simples]. debut : distance où commencent les touffes
export function cellulesLoin(x0, z0, x1, z1, px, pz, debut, out, visible = null) {
  out[0].length = out[1].length = 0;
  const i0 = Math.floor(Math.max(x0, px - PORTEE) / COTE);
  const i1 = Math.ceil(Math.min(x1, px + PORTEE) / COTE);
  const j0 = Math.floor(Math.max(z0, pz - PORTEE) / COTE);
  const j1 = Math.ceil(Math.min(z1, pz + PORTEE) / COTE);
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const x = i * COTE;
      const z = j * COTE;
      const pres = Math.hypot(Math.max(x - px, 0, px - x - COTE), Math.max(z - pz, 0, pz - z - COTE));
      if (pres > PORTEE) continue;
      const loin = Math.hypot(Math.max(Math.abs(px - x), Math.abs(px - x - COTE)), Math.max(Math.abs(pz - z), Math.abs(pz - z - COTE)));
      if (loin < debut || (visible && !visible(x + COTE / 2, z + COTE / 2))) continue;
      out[pres >= RELAIS ? 1 : 0].push(x, z);
    }
  }
  return out;
}

// TOUFFE CALCULÉE UNE FOIS (22/12/2026, cadence), comme les brins proches (materiau.js, cuisson.js) : ses 9 à 15 sommets
// refaisaient tous le même calcul. CUISSON : un point par touffe, qui range le résultat ; CUIT : les sommets le relisent
export const CUIT_LOIN = 5;
const cuits = (f) => Array.from({ length: CUIT_LOIN }, (_, k) => f(k)).join('\n');
const vert = (niveau) => /* glsl */ `
${HERBE_COMMUN}
#if defined(CUISSON) || defined(CUIT)
attribute float aCase; // place de la première touffe de la cellule dans l'image de travail
#endif
#ifdef CUISSON
uniform float uCuitHaut;
${cuits((k) => `flat varying highp vec4 vC${k};`)}
#endif
#ifdef CUIT
${cuits((k) => `uniform highp sampler2D uCuit${k};`)}
#endif
uniform highp sampler2D uHautLoin; // hauteurs du relief à 4 m
uniform sampler2D uSolLoin; // sa couleur ; alpha : part d'herbe
uniform vec4 uGrille; // demi-côté (m), pas (m), nœuds par côté, demi-côté utile (m)
uniform vec2 uCentre; // centre absolu de l'île ou section
uniform vec2 uTouffes;
float touffesA(float d) {
  return mix(uTouffes.x, uTouffes.y, smoothstep(90.0, ${RELAIS.toFixed(1)}, d)) * (1.0 - smoothstep(200.0, ${PORTEE.toFixed(1)}, d));
}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float t = position.y;
  float i = floor(position.z / 8.0);
  float b = position.z - i * 8.0;
  // place : suite R2 décalée par cellule, puis bougée ; tout préfixe reste bien réparti
  vec2 cellule = aCell / ${COTE.toFixed(1)};
  #if defined(CUISSON) || defined(CUIT)
  int rang = int(aCase + i + 0.5);
  #endif
  #ifdef CUIT
  ivec2 ou = ivec2(rang % ${CUIT_LARGE}, rang / ${CUIT_LARGE});
  vec4 c0 = texelFetch(uCuit0, ou, 0);
  // touffe effacée : sa case est restée vide
  if (c0.w <= 0.0) return;
  vec4 c1 = texelFetch(uCuit1, ou, 0);
  vec4 c2 = texelFetch(uCuit2, ou, 0);
  vec4 c3 = texelFetch(uCuit3, ou, 0);
  vec4 c4 = texelFetch(uCuit4, ou, 0);
  vec4 base = vec4(c0.xyz, 1.0);
  float haut = c0.w;
  vec2 travers = c1.xy;
  float large = c1.z;
  float wave = c1.w;
  vec3 n0 = c2.xyz;
  vec3 pre = c3.xyz;
  int nb = int(b + 0.5);
  float ombre = nb < 4 ? c4[nb] : c2.w;
  float camD = distance(cameraPosition, base.xyz);
  vec2 vue = normalize(cameraPosition.xz - base.xz + 0.0001);
  #else
  vec2 jit = vec2(hash12(cellule * 1.37 + 11.0), hash12(cellule * 1.91 - 7.0));
  float r1 = hash12(cellule * 3.1 + i * 0.37);
  float r2 = hash12(cellule * 2.3 - i * 0.53);
  vec2 p = fract(vec2(0.5) + i * vec2(0.7548776662, 0.5698402910) + jit) + (vec2(r1, r2) - 0.5) * 0.07;
  vec2 wA = aCell + p * ${COTE.toFixed(1)};
  vec2 l = wA - uCentre;
  if (max(abs(l.x), abs(l.y)) >= uGrille.w) return;
  float d = distance((modelMatrix * vec4(l.x, 0.0, l.y, 1.0)).xz, uFocus.xz);
  // relais des brins du tapis, à leur rayon du moment (qualité)
  float fin = max(uRings.y, uRings.z);
  float k = clamp(touffesA(d) - i, 0.0, 1.0) * smoothstep(fin * 0.55, fin * 0.98, d);
  if (k < 0.02) return;
  vec2 g = (l + uGrille.x) / uGrille.y;
  vec4 sol = texture(uSolLoin, (g + 0.5) / uGrille.z);
  k *= smoothstep(0.35, 0.75, sol.a + (r1 - 0.5) * 0.3);
  if (k < 0.05) return;
  // hauteur sur les triangles du maillage (diagonale b–d, comme gridIndex)
  ivec2 c = ivec2(floor(g));
  vec2 f = g - vec2(c);
  float ha = texelFetch(uHautLoin, c, 0).r;
  float hb = texelFetch(uHautLoin, c + ivec2(1, 0), 0).r;
  float hd = texelFetch(uHautLoin, c + ivec2(0, 1), 0).r;
  float he = texelFetch(uHautLoin, c + ivec2(1, 1), 0).r;
  float gy = f.x + f.y <= 1.0 ? ha + (hb - ha) * f.x + (hd - ha) * f.y : he + (hd - he) * (1.0 - f.x) + (hb - he) * (1.0 - f.y);
  vec3 n0 = normalize(vec3(-((hb - ha) + (he - hd)) * 0.5, uGrille.y, -((hd - ha) + (he - hb)) * 0.5));
  k *= 1.0 - smoothstep(0.25, 0.75, solNu(wA, n0.y));
  if (k < 0.05) return;
  vec4 base = modelMatrix * vec4(l.x, gy, l.y, 1.0);
  float camD = distance(cameraPosition, base.xyz);
  // la touffe : brins en éventail, tournés vers l'œil ; hauteur ondulée comme le tapis, un peu forcée au loin
  float touffe = herbeTouffe(wA);
  float rase = herbeRase(wA);
  float loin = smoothstep(60.0, 260.0, d);
  float haut = 0.4 * mix(0.6, 1.2, touffe) * mix(1.0, 0.45, rase) * mix(1.0, 1.75, loin) * k;
  float large = mix(0.8, 1.9, loin) * mix(0.8, 1.2, r2);
  vec2 vue = normalize(cameraPosition.xz - base.xz + 0.0001);
  float a = (r1 - 0.5) * 1.6;
  vec2 travers = mat2(cos(a), sin(a), -sin(a), cos(a)) * vec2(-vue.y, vue.x);
  // vent : la pointe suit les mêmes ondes que le tapis
  float wave = herbeOnde(wA);
  // COULEUR : celle du sol dessous (même suite de calculs que le terrain, materials.js), pied dans l'ombre des
  // autres touffes et pointe claire : le pré garde sa teinte, il gagne son grain
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  vec3 plq = herbePlaque(wA);
  vec3 pre = herbeVarie(sol.rgb, plq);
  pre = herbeReel(mix(pre, uSolHerbe * clamp(dot(pre, LUM) / 0.72, 0.75, 1.2), 0.75 * uStyle));
  pre = hueRot(pre, (r2 - 0.55) * 0.22) * (0.88 + 0.3 * r1);
  pre = mix(pre, vec3(0.56, 0.54, 0.4) * (0.75 + 0.3 * r1), step(0.95 - 0.06 * plq.z, r2) * 0.4);
  pre = mix(pre * mix(0.88, 1.08, touffe), vec3(0.5, 0.53, 0.39) * 0.95, rase * 0.4);
  // masses d'herbe : mêmes teintes que le sol dessous, touffes plus hautes sur les bosses
  vec3 masses = herbeMasses(wA);
  float relais = smoothstep(35.0, 85.0, d) * uStyle;
  pre = mix(pre, herbeMassesTeinte(pre, masses), relais);
  haut *= mix(1.0, mix(0.65, 1.45, smoothstep(0.25, 0.75, masses.x * 0.42 + masses.y * 0.58)), relais);
  #endif
  #ifdef CUISSON
  float omb[5];
  for (int q = 0; q < 5; q++) {
    float hq = haut * mix(0.75, 1.2, hash12(vec2(i * 1.7 + float(q) * 5.3, cellule.x * 0.9 + cellule.y * 1.3)));
    omb[q] = q < ${BRINS[niveau]} ? shadow1(base.xyz + n0 * 0.05 + vec3(0.0, 0.5 * hq, 0.0)) : 1.0;
  }
  vC0 = vec4(base.xyz, haut);
  vC1 = vec4(travers, large, wave);
  vC2 = vec4(n0, omb[4]);
  vC3 = vec4(pre, 0.0);
  vC4 = vec4(omb[0], omb[1], omb[2], omb[3]);
  gl_Position = vec4((float(rang % ${CUIT_LARGE}) + 0.5) / ${CUIT_LARGE.toFixed(1)} * 2.0 - 1.0, (float(rang / ${CUIT_LARGE}) + 0.5) / uCuitHaut * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  #else
  // LE BRIN, dans sa touffe
  float rb = hash12(vec2(i * 1.7 + b * 5.3, cellule.x * 0.9 + cellule.y * 1.3));
  float hgt = haut * mix(0.75, 1.2, rb);
  float place = (b + 0.5) / ${BRINS[niveau].toFixed(1)} * 2.0 - 1.0;
  place += (rb - 0.5) * 0.35;
  float w = max(large * ${(0.72 / BRINS[niveau]).toFixed(3)}, camD * 0.0011);
  vec3 off = vec3(0.0);
  off.xz += travers * (place * large * 0.5 + position.x * w * 0.5);
  off.xz += vue * (fract(rb * 7.3) - 0.5) * large * 0.5;
  off.xz += t * (travers * place * 0.35 + normalize(uWindDir + 0.0001) * (0.18 + 0.5 * wave)) * hgt;
  off.y = t * hgt - 0.06;
  // sur une pente, le pied suit le sol
  off.y -= (1.0 - t) * dot(n0.xz, off.xz) / max(n0.y, 0.4);
  vec3 wp = base.xyz + off;
  #ifndef CUIT
  float ombre = shadow1(base.xyz + n0 * 0.05 + vec3(0.0, 0.5 * hgt, 0.0));
  #endif
  vAlbedo = pre * mix(vec3(0.6, 0.66, 0.58), vec3(1.34, 1.32, 1.18), t);
  vT = t;
  vBrin = vec3(position.x, 0.0, 0.0);
  vNormalW = n0;
  vLat = vec3(travers.x, 0.0, travers.y);
  vTang = normalize(vec3(uWindDir.x * 0.3, 1.0, uWindDir.y * 0.3));
  vShadow = ombre;
  vLantern = vec3(0.0);
  vWorldPos = wp;
  vec4 mv = viewMatrix * applyCurve(vec4(wp, 1.0));
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
  #endif
}
`;
const cuissonFrag = /* glsl */ `
${cuits((k) => `flat varying highp vec4 vC${k};\nlayout(location = ${k}) out highp vec4 oC${k};`)}
void main() {
  ${cuits((k) => `oC${k} = vC${k};`)}
}
`;

// Part d'herbe (0 à 255) de chaque sommet du relief à 4 m : sol vert (même critère que « herbeuse », materials.js), peu
// pentu, hors de l'eau douce, des lacs posés et des chemins
export function partHerbe(plan, geo, desc, { eaux = [], masque = null } = {}) {
  const { n, s, ext } = plan;
  const pos = geo.attributes.position.array;
  const nor = geo.attributes.normal.array;
  const col = geo.attributes.color.array;
  const out = new Uint8Array(n * n);
  for (let k = 0; k < n * n; k++) {
    if (pos[k * 3 + 1] < 1.1) continue;
    const vert = col[k * 3 + 1] - Math.max(col[k * 3], col[k * 3 + 2]);
    out[k] = 255 * smooth(0.005, 0.05, vert) * smooth(0.75, 0.9, nor[k * 3 + 1]);
  }
  for (const L of plan.lakes || []) for (const c of L.cells) out[c] = 0;
  for (const { pts } of plan.rivers || []) {
    for (let q = 0; q < pts.length - 4; q += 4) {
      const [ax, az, , , bx, bz] = pts.slice(q, q + 6);
      const r = Math.max(pts[q + 3], pts[q + 7]) * 0.5 + 1.5;
      const L2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1e-9;
      const borne = (v) => Math.max(0, Math.min(n - 1, v));
      const i1 = borne(Math.floor((Math.max(ax, bx) + r + ext) / s));
      const j1 = borne(Math.floor((Math.max(az, bz) + r + ext) / s));
      for (let j = borne(Math.ceil((Math.min(az, bz) - r + ext) / s)); j <= j1; j++) {
        for (let i = borne(Math.ceil((Math.min(ax, bx) - r + ext) / s)); i <= i1; i++) {
          const x = i * s - ext - ax;
          const z = j * s - ext - az;
          const u = Math.max(0, Math.min(1, (x * (bx - ax) + z * (bz - az)) / L2));
          if (Math.hypot(x - (bx - ax) * u, z - (bz - az) * u) < r) out[j * n + i] = 0;
        }
      }
    }
  }
  // sentiers de montagne : pas de touffes sur la terre battue
  for (let k = 0; k < n * n; k++) if (out[k] && sentierPres(desc.x - ext + (k % n) * s, desc.z - ext + Math.floor(k / n) * s)?.d < 3.4) out[k] = 0;
  for (let k = 0; k < n * n; k++) if (out[k]) out[k] *= herbeSousCouvert(desc.x - ext + (k % n) * s, desc.z - ext + Math.floor(k / n) * s);
  const mouille = eaux.length > 0 && toucheEaux(eaux, desc.x - ext, desc.z - ext, desc.x + ext, desc.z + ext);
  if (mouille || masque) {
    for (let k = 0; k < n * n; k++) {
      if (!out[k]) continue;
      const x = desc.x - ext + (k % n) * s;
      const z = desc.z - ext + Math.floor(k / n) * s;
      if ((mouille && eauSous(eaux, x, z, 0.8)) || masque?.(x, z)) out[k] = 0;
    }
  }
  return out;
}

export class HerbeLoin {
  // herbe : HerbeSystem (joueur, anneaux, qualité, masque des chemins) ; id : identifiant du terrain (pas de contour)
  constructor({ id, herbe }) {
    this.id = id;
    this.herbe = herbe;
    this.active = true;
    this.lots = new Map(); // relief à 4 m (géométrie) → ses touffes
    this.patch = [0, 1].map(patchTouffes);
    this.uTouffes = { value: new THREE.Vector2() };
    this.uCuits = {}; // images de travail des touffes (Four)
    this.four = new Four(this.uCuits, { images: CUIT_LOIN, rangs: MAX, pas: 8 });
    this.listes = [[], []];
    this.frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Sphere(new THREE.Vector3(), 16);
    this.lastCam = new THREE.Vector3(Infinity, 0, 0);
    this.lastQuat = new THREE.Quaternion();
    this.lastP = [Infinity, 0];
    this.stats = { cellules: 0, touffes: 0, triangles: 0, updateMs: 0, lectureMs: 0 };
  }

  creer(e) {
    const { n, s, ext, core } = e.plan;
    const tex = (data, format, type, filtre) => {
      const x = new THREE.DataTexture(data, n, n, format, type);
      x.magFilter = x.minFilter = filtre;
      x.generateMipmaps = false;
      return x;
    };
    const haut = tex(new Float32Array(n * n), THREE.RedFormat, THREE.FloatType, THREE.NearestFilter);
    const sol = tex(new Uint8Array(n * n * 4), THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    const utile = Math.min(core || ext, ext - s);
    const G = new THREE.Group();
    G.name = 'herbe-loin';
    const niveaux = [0, 1].flatMap((k) => {
      const mat = new THREE.ShaderMaterial({
        name: 'herbe-loin',
        glslVersion: THREE.GLSL3,
        uniforms: {
          ...U,
          ...this.herbe.shared,
          uId: { value: this.id },
          ...this.uCuits,
          uTouffes: this.uTouffes,
          uHautLoin: { value: haut },
          uSolLoin: { value: sol },
          uGrille: { value: new THREE.Vector4(ext, s, n, utile) },
          uCentre: { value: new THREE.Vector2(e.desc.x, e.desc.z) },
        },
        vertexShader: vert(k),
        fragmentShader: herbeFragment(true),
        side: THREE.DoubleSide,
      });
      // mêmes uniformes (par référence) pour les deux temps
      const cuisson = new THREE.ShaderMaterial({ name: 'herbe-loin-cuisson', glslVersion: THREE.GLSL3, defines: { CUISSON: '' }, vertexShader: vert(k), fragmentShader: cuissonFrag, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      const cuit = new THREE.ShaderMaterial({ name: 'herbe-loin', glslVersion: THREE.GLSL3, defines: { CUIT: '' }, vertexShader: vert(k), fragmentShader: mat.fragmentShader, side: THREE.DoubleSide });
      cuisson.uniforms = cuit.uniforms = mat.uniforms;
      return PALIERS_LOIN.map((part) => {
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', this.patch[k]);
        const cells = new THREE.InstancedBufferAttribute(new Float32Array(2 * (Math.ceil((2 * PORTEE) / COTE) + 2) ** 2), 2);
        cells.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aCell', cells);
        const cases = new THREE.InstancedBufferAttribute(new Float32Array(cells.count), 1);
        cases.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aCase', cases);
        geo.instanceCount = 0;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'herbe-loin';
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        G.add(mesh);
        return { mesh, geo, cells, cases, points: this.four.points(cells, cases, cuisson), mat, cuit, cuisson, k, part };
      });
    });
    e.lod1.group.add(G);
    return { e, lod1: e.lod1, plan: e.plan, geo: e.lod1.geo, group: G, niveaux, haut, sol, utile, vu: null };
  }

  // état du relief lu : positions, plan, chemins et eaux posées
  cle(lot) {
    return `${lot.geo.attributes.position.version}|${lot.geo.attributes.color.version}|${this.herbe.versionMasque || 0}`;
  }

  lire(lot) {
    const t0 = performance.now();
    const { geo, plan } = lot;
    const pos = geo.attributes.position.array;
    const col = geo.attributes.color.array;
    const H = lot.haut.image.data;
    const S = lot.sol.image.data;
    const { desc } = lot.e;
    const { masque, zone } = this.herbe;
    const part = partHerbe(plan, geo, desc, {
      eaux: COUCHE.eaux || [],
      masque: masque && (!zone || zone(desc.x - plan.ext, desc.z - plan.ext, desc.x + plan.ext, desc.z + plan.ext)) ? masque : null,
    });
    for (let k = 0; k < H.length; k++) {
      H[k] = pos[k * 3 + 1];
      for (let c = 0; c < 3; c++) S[k * 4 + c] = Math.round(Math.min(1, col[k * 3 + c]) * 255);
      S[k * 4 + 3] = part[k];
    }
    lot.haut.needsUpdate = lot.sol.needsUpdate = true;
    lot.vu = this.cle(lot);
    this.stats.lectureMs = performance.now() - t0;
  }

  retirer(lot) {
    lot.group.removeFromParent();
    for (const N of lot.niveaux) {
      this.four.retirer(N.points);
      N.geo.dispose();
      N.cuisson.dispose();
      N.cuit.dispose();
      N.mat.dispose();
    }
    lot.haut.dispose();
    lot.sol.dispose();
    this.lots.delete(lot.geo);
  }

  // Une fois par image, après les îles. entries : IslandManager.entries ; px, pz : joueur (absolu)
  update(entries, px, pz) {
    const cam = this.herbe.camera;
    if (!cam) return;
    const montre = this.active && this.herbe.enabled;
    let change = false;
    for (const lot of [...this.lots.values()]) {
      if (montre && lot.lod1 === lot.e.lod1 && lot.geo === lot.lod1.geo && lot.plan === lot.e.plan && entries.get(lot.e.desc.id) === lot.e) continue;
      this.retirer(lot);
      change = true;
    }
    if (!montre) return;
    // au plus un relief lu par image
    let lu = false;
    for (const e of entries.values()) {
      const geo = e.lod1?.geo;
      if (!geo || !e.plan || geo.attributes.position.count !== e.plan.n ** 2) continue;
      const r = e.plan.core || e.plan.ext;
      if (Math.max(Math.abs(px - e.desc.x), Math.abs(pz - e.desc.z)) > r + PORTEE) continue;
      let lot = this.lots.get(geo);
      if (lu || (lot && lot.vu === this.cle(lot))) continue;
      if (!lot) this.lots.set(geo, (lot = this.creer(e)));
      this.lire(lot);
      lu = change = true;
    }
    const tourne = cam.quaternion.angleTo(this.lastQuat) > TURN || cam.position.distanceTo(this.lastCam) > MOVE;
    if (!change && !tourne && Math.hypot(px - this.lastP[0], pz - this.lastP[1]) < MOVE && this.preset === this.herbe.presetName) return;
    this.preset = this.herbe.presetName;
    this.lastCam.copy(cam.position);
    this.lastQuat.copy(cam.quaternion);
    this.lastP = [px, pz];
    this.placer(cam, px, pz);
  }

  // juste avant la scène, comme HerbeSystem.cuire : chaque touffe calculée une fois
  cuire(renderer, camera) {
    const oui = this.four.possible(renderer);
    let touffes = false;
    for (const lot of this.lots.values()) {
      const vu = lot.lod1.group.visible && lot.group.visible;
      for (const N of lot.niveaux) {
        const mat = oui ? N.cuit : N.mat;
        if (N.mesh.material !== mat) N.mesh.material = mat;
        N.points.visible = oui && vu && N.mesh.visible;
        if (!N.points.visible) continue;
        N.points.matrixWorld.copy(N.mesh.matrixWorld);
        touffes = true;
      }
    }
    if (touffes) this.four.cuire(renderer, camera, this.stats.touffes);
  }

  placer(cam, px, pz) {
    const t0 = performance.now();
    const T = TOUFFES[this.preset];
    this.uTouffes.value.set(T[0], T[1]);
    const debut = Math.max(this.herbe.preset.rings[1], this.herbe.preset.rings[2]) * 0.55;
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const S = this.stats;
    S.cellules = S.touffes = S.triangles = 0;
    for (const lot of this.lots.values()) {
      const { x, z } = lot.e.desc;
      const { n, s, ext } = lot.plan;
      const u = lot.utile;
      const H = lot.haut.image.data;
      const P = lot.sol.image.data;
      const noeud = (v) => Math.max(0, Math.min(n - 1, Math.round((v + ext) / s)));
      const visible = (cx, cz) => {
        const i = noeud(cx - x);
        const j = noeud(cz - z);
        this._s.center.set(cx - ORIGIN.x, H[j * n + i] + 0.5, cz - ORIGIN.z);
        if (!this.frustum.intersectsSphere(this._s)) return false;
        // cellule sans aucune herbe (mer, roche, ville) : rien à dessiner
        const q = Math.ceil(COTE / 2 / s);
        for (let b = Math.max(0, j - q); b <= Math.min(n - 1, j + q); b++) {
          for (let a = Math.max(0, i - q); a <= Math.min(n - 1, i + q); a++) if (P[(b * n + a) * 4 + 3] > 50) return true;
        }
        return false;
      };
      cellulesLoin(x - u, z - u, x + u, z + u, px, pz, debut, this.listes, visible);
      const np = PALIERS_LOIN.length;
      const rangees = lot.niveaux.map(() => []);
      this.listes.forEach((l, k) => {
        for (let q = 0; q < l.length; q += 2) {
          const pres = Math.hypot(Math.max(l[q] - px, 0, px - l[q] - COTE), Math.max(l[q + 1] - pz, 0, pz - l[q + 1] - COTE));
          const p = palier(Math.ceil(touffesA(Math.max(0, pres - MARGE_LOIN), T)) + 1, T[k], PALIERS_LOIN);
          rangees[k * np + p].push(l[q], l[q + 1]);
        }
      });
      lot.niveaux.forEach((N, i) => {
        const l = rangees[i];
        const c = l.length / 2;
        const n = Math.ceil(T[N.k] * N.part);
        N.mesh.visible = c > 0;
        N.geo.instanceCount = c;
        if (!c) return;
        N.cells.array.set(l);
        N.cells.clearUpdateRanges();
        N.cells.addUpdateRange(0, l.length);
        N.cells.needsUpdate = true;
        N.geo.setDrawRange(0, n * BRINS[N.k] * 3);
        // S.touffes : places déjà prises dans l'image de travail
        for (let q = 0; q < c; q++) N.cases.array[q] = S.touffes + q * n;
        N.cases.clearUpdateRanges();
        N.cases.addUpdateRange(0, c);
        N.cases.needsUpdate = true;
        N.points.geometry.instanceCount = c;
        N.points.geometry.setDrawRange(0, n);
        S.cellules += c;
        S.touffes += c * n;
        S.triangles += c * n * BRINS[N.k];
      });
    }
    S.updateMs = performance.now() - t0;
  }
}
