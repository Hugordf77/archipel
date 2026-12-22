// Faces des modèles posés (mode Création) : sélection et personnalisation de chaque face d'un bâtiment.
//
// Une face est une région de triangles voisins du maillage d'un modèle (même identifiant de contour aId,
// même couleur, orientation proche) ; trois étendues : 0 la face (orientation à moins de 50° de celle du
// triangle visé), 1 la pièce entière (toute la surface de même couleur d'un seul tenant), 2 toute la couleur
// (tous les triangles de cette couleur dans le maillage). Une face se repère par { o, t, m } : rang du
// maillage dans le modèle, triangle visé, étendue ; le maillage d'un même réglage étant toujours le même,
// le repère est stable d'un chargement à l'autre.
//
// Personnalisation (paramètre faces d'une pose : [{ o, t, m, c?, v?, cb?, cj? }]) :
//   c        nouvelle couleur de la face ;
//   v ≥ 0    habillage en relief d'un matériau du kit de murs (0 brique, 1 pierre de taille, 2 moellons,
//            3 colombages, 4 planches, 5 pisé) : la face devient le mortier (cj, sinon le joint du matériau)
//            et porte des blocs chanfreinés (couleur cb, sinon celles du matériau), découpés par ses triangles,
//            sauf là où une autre pièce est posée devant (fenêtres, poutres, encadrements). Murs seulement
//            (faces à moins de 45° de la verticale) ; ailleurs, la couleur seule.
// La version allégée (au loin) garde les couleurs et laisse le relief.
import * as THREE from 'three';
import { Maille, face, bloc, rect, teinte, matPerso, adoucir } from '../models/ouvrages/murs/appareils.js';
import { decouper } from '../models/ouvrages/murs/polygones.js';

export const ETENDUES = ['Face', 'Pièce entière', 'Toute la couleur'];
const COS_SEED = Math.cos((50 * Math.PI) / 180);
const COS_VOISIN = Math.cos((40 * Math.PI) / 180);
const TOL_COULEUR = 0.06;

// maillages personnalisables d'un modèle, dans l'ordre de parcours (le rang o d'une face)
export function maillages(obj) {
  const out = [];
  obj.traverse((m) => {
    if (m.isMesh && !m.userData.faces && m.geometry?.attributes?.color && m.geometry.attributes.aId) out.push(m);
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Topologie d'un maillage (non indexé) : normales, couleurs et voisins des triangles, mémorisés par géométrie

const TOPO = new WeakMap();
function topologie(geo) {
  let T = TOPO.get(geo);
  if (T) return T;
  const P = geo.attributes.position.array;
  const C = geo.attributes.color.array;
  const I = geo.attributes.aId.array;
  const n = Math.floor(P.length / 9);
  const normales = new Float32Array(n * 3);
  const couleurs = new Float32Array(n * 3);
  const ids = new Float32Array(n);
  const aires = new Float32Array(n);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cle = (k) => `${Math.round(P[k * 3] * 500)},${Math.round(P[k * 3 + 1] * 500)},${Math.round(P[k * 3 + 2] * 500)}`;
  const aretes = new Map();
  for (let t = 0; t < n; t++) {
    a.fromArray(P, t * 9);
    b.fromArray(P, t * 9 + 3);
    c.fromArray(P, t * 9 + 6);
    b.sub(a);
    c.sub(a);
    b.cross(c);
    const l = b.length();
    aires[t] = l / 2;
    if (l > 1e-10) b.divideScalar(l);
    normales.set([b.x, b.y, b.z], t * 3);
    for (let i = 0; i < 3; i++) couleurs[t * 3 + i] = (C[t * 9 + i] + C[t * 9 + 3 + i] + C[t * 9 + 6 + i]) / 3;
    ids[t] = I[t * 3];
    const v = [cle(t * 3), cle(t * 3 + 1), cle(t * 3 + 2)];
    for (let e = 0; e < 3; e++) {
      const k = v[e] < v[(e + 1) % 3] ? `${v[e]}|${v[(e + 1) % 3]}` : `${v[(e + 1) % 3]}|${v[e]}`;
      let l2 = aretes.get(k);
      if (!l2) aretes.set(k, (l2 = []));
      l2.push(t);
    }
  }
  const voisins = Array.from({ length: n }, () => []);
  for (const l2 of aretes.values()) {
    for (const t of l2) for (const u of l2) if (t !== u) voisins[t].push(u);
  }
  T = { n, normales, couleurs, ids, aires, voisins };
  TOPO.set(geo, T);
  return T;
}

const dot3 = (A, i, B, j) => A[i * 3] * B[j * 3] + A[i * 3 + 1] * B[j * 3 + 1] + A[i * 3 + 2] * B[j * 3 + 2];
const ecart = (C, i, j) => Math.abs(C[i * 3] - C[j * 3]) + Math.abs(C[i * 3 + 1] - C[j * 3 + 1]) + Math.abs(C[i * 3 + 2] - C[j * 3 + 2]);

// triangles d'une face (Set), depuis le triangle t, étendue m
export function region(geo, t, m = 0) {
  const T = topologie(geo);
  const out = new Set();
  if (!(t >= 0 && t < T.n)) return out;
  if (m === 2) {
    for (let u = 0; u < T.n; u++) if (T.aires[u] > 0 && ecart(T.couleurs, u, t) < TOL_COULEUR) out.add(u);
    return out;
  }
  const file = [t];
  out.add(t);
  while (file.length) {
    const k = file.pop();
    for (const u of T.voisins[k]) {
      if (out.has(u) || T.ids[u] !== T.ids[t] || T.aires[u] <= 0) continue;
      if (ecart(T.couleurs, u, t) > TOL_COULEUR) continue;
      // la face s'arrête aux arêtes vives ; la pièce entière passe les angles d'une boîte
      if (dot3(T.normales, u, T.normales, k) < (m === 0 ? COS_VOISIN : -0.7)) continue;
      if (m === 0 && dot3(T.normales, u, T.normales, t) < COS_SEED) continue;
      out.add(u);
      file.push(u);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Application des faces personnalisées à un modèle construit (géométries clonées : celle d'origine n'est
// pas touchée) ; leger : couleurs seulement. Les faces sont lues sur le maillage d'origine, dans l'ordre :
// une face réglée après une autre la recouvre.

export function appliquerFaces(obj, faces, { leger = false } = {}) {
  if (!faces?.length) return obj;
  const ms = maillages(obj);
  const clones = new Map();
  // tous les triangles du modèle (pièces posées devant une face), lus avant tout habillage
  const occ = faces.some((f) => f.v >= 0) && !leger ? trianglesModele(obj) : null;
  for (const f of faces) {
    const mesh = ms[f.o | 0];
    if (!mesh) continue;
    if (!clones.has(mesh)) {
      const g = mesh.geometry.clone();
      g.userData = { ...mesh.geometry.userData }; // clone() partage l'objet userData de l'original
      TOPO.set(g, topologie(mesh.geometry));
      mesh.geometry = g;
      clones.set(mesh, g);
    }
    const geo = mesh.geometry;
    const tris = region(geo, f.t | 0, f.m | 0);
    if (!tris.size) continue;
    const M = f.v >= 0 ? matPerso({ v: f.v, cb: f.cb, cj: f.cj }) : null;
    const col = M ? adoucir(f.cj) || M.joint : adoucir(f.c);
    if (col) peindre(geo, tris, col);
    let vue = col ? teinte(col, 0.5, 0) : null;
    if (M && !leger) {
      const blocs = habiller(geo, tris, M, occ, mesh);
      if (blocs) {
        // vue de loin : aux quatre cinquièmes la couleur moyenne des blocs posés, le reste en joints
        const m = couleurMoyenne(blocs);
        vue = vue.map((x, i) => x * 0.2 + m[i] * 0.8);
        const b = new THREE.Mesh(blocs, mesh.material);
        b.userData.faces = true;
        b.castShadow = mesh.castShadow;
        b.receiveShadow = mesh.receiveShadow;
        mesh.add(b);
      }
    }
    // teinte vue de loin, pour la variante allégée (reporterFaces)
    if (vue) {
      const loin = (geo.userData.loin ||= new Map());
      for (const t of tris) loin.set(t, vue);
      // étendue « toute la couleur » : la même couleur d'origine, où qu'elle soit sur la variante allégée
      if ((f.m | 0) === 2) {
        const T = topologie(geo);
        (geo.userData.loinCouleurs ||= []).push({ de: [...T.couleurs.slice((f.t | 0) * 3, (f.t | 0) * 3 + 3)], vers: vue });
      }
    }
  }
  for (const g of clones.values()) g.attributes.color.needsUpdate = true;
  return obj;
}

// couleur moyenne d'un maillage non indexé, pesée par l'aire de ses triangles
function couleurMoyenne(geo) {
  const P = geo.attributes.position.array;
  const C = geo.attributes.color.array;
  const m = [0, 0, 0];
  let total = 0;
  for (let i = 0; i + 8 < P.length; i += 9) {
    const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2];
    const vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const aire = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    total += aire;
    for (let k = 0; k < 3; k++) m[k] += ((C[i + k] + C[i + 3 + k] + C[i + 6 + k]) / 3) * aire;
  }
  return total > 0 ? m.map((x) => x / total) : m;
}

function peindre(geo, tris, hex) {
  const C = geo.attributes.color.array;
  const c = teinte(hex, 0.5, 0);
  for (const t of tris) for (let v = 0; v < 3; v++) C.set(c, (t * 3 + v) * 3);
}

// Couleurs des faces personnalisées reportées sur la variante allégée d'un bâtiment (06/12/2026) : les repères
// (o, t) ne valent que pour la version fine, et sans ce report un manoir recoloré restait en version fine
// (140 000 triangles) à toute distance. Chaque triangle de la version fine donne un point par PAS_REPORT m
// environ (couleur d'origine ou repeinte, normale) ; chaque triangle allégé prend l'avis des points les plus
// proches de même orientation, en trois endroits, et se repeint si la majorité l'est. fin : modèle fin déjà
// passé par appliquerFaces ; leger : variante allégée, même repère
const PAS_REPORT = 0.35;
const CASE_REPORT = 0.5;
export function reporterFaces(fin, leger) {
  const grille = new Map();
  const cle = (x, y, z) => (Math.floor(x / CASE_REPORT) + 512) * 1048576 + (Math.floor(y / CASE_REPORT) + 512) * 1024 + Math.floor(z / CASE_REPORT) + 512;
  let repeints = 0;
  const couleurs = [];
  for (const mesh of maillages(fin)) {
    const loin = mesh.geometry.userData.loin;
    couleurs.push(...(mesh.geometry.userData.loinCouleurs || []));
    const P = mesh.geometry.attributes.position.array;
    const N = P.length / 9;
    for (let t = 0; t < N; t++) {
      const i = t * 9;
      const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2];
      const vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-8) continue;
      nx /= l; ny /= l; nz /= l;
      const c = loin?.get(t) || null;
      if (c) repeints++;
      const e = { n: [nx, ny, nz], c };
      const k = Math.min(24, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / PAS_REPORT)));
      for (let a = 0; a < k; a++) {
        for (let b = 0; b < k - a; b++) {
          const s = (a + 1 / 3) / k;
          const q = (b + 1 / 3) / k;
          const x = P[i] + ux * s + vx * q, y = P[i + 1] + uy * s + vy * q, z = P[i + 2] + uz * s + vz * q;
          const h = cle(x, y, z);
          let liste = grille.get(h);
          if (!liste) grille.set(h, (liste = []));
          liste.push(x, y, z, e);
        }
      }
    }
  }
  if (!repeints) return leger;
  const avis = (x, y, z, nx, ny, nz) => {
    let best = null;
    let bd = 0.36;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const liste = grille.get(cle(x + a * CASE_REPORT, y + b * CASE_REPORT, z + c * CASE_REPORT));
      if (!liste) continue;
      for (let j = 0; j < liste.length; j += 4) {
        const d = (liste[j] - x) ** 2 + (liste[j + 1] - y) ** 2 + (liste[j + 2] - z) ** 2;
        if (d >= bd) continue;
        const e = liste[j + 3];
        if (e.n[0] * nx + e.n[1] * ny + e.n[2] * nz < 0.7) continue;
        bd = d;
        best = e;
      }
    }
    return best?.c || null;
  };
  for (const mesh of maillages(leger)) {
    const g = (mesh.geometry = mesh.geometry.clone());
    const P = g.attributes.position.array;
    const C = g.attributes.color.array;
    for (let t = 0; t < P.length / 9; t++) {
      const i = t * 9;
      const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2];
      const vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-8) continue;
      nx /= l; ny /= l; nz /= l;
      let oui = 0;
      let col = null;
      for (const [s, q] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6]]) {
        const c = avis(P[i] + ux * s + vx * q, P[i + 1] + uy * s + vy * q, P[i + 2] + uz * s + vz * q, nx, ny, nz);
        if (c) {
          oui++;
          col = c;
        }
      }
      if (oui < 2) {
        col = null;
        for (const r of couleurs) if (Math.abs(C[i] - r.de[0]) + Math.abs(C[i + 1] - r.de[1]) + Math.abs(C[i + 2] - r.de[2]) < TOL_COULEUR) col = r.vers;
      }
      if (col) for (let v = 0; v < 3; v++) C.set(col, i + v * 3);
    }
    g.attributes.color.needsUpdate = true;
  }
  return leger;
}

// Triangles de tout le modèle (tous ses maillages, verres et pièces animées compris), dans son repère :
// { P: [9 nombres], n: [3], mesh, t } — les pièces posées devant une face peuvent être dans un autre maillage
// (fenêtres éclairées : maillage lumineux)
function trianglesModele(obj) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const out = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  obj.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.faces || !mesh.geometry?.attributes?.position) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const P = g.attributes.position.array;
    const M = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    for (let t = 0; t < P.length / 9; t++) {
      a.fromArray(P, t * 9).applyMatrix4(M);
      b.fromArray(P, t * 9 + 3).applyMatrix4(M);
      c.fromArray(P, t * 9 + 6).applyMatrix4(M);
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const l = n.length();
      if (l < 1e-8) continue;
      n.divideScalar(l);
      out.push({ P: [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], n: [n.x, n.y, n.z], mesh, t });
    }
  });
  return out;
}

// Pièces posées devant un plan (normale n, distance d ; repère u, v) : triangles tournés du même côté, à
// moins de 35 cm devant (3 cm derrière tolérés), projetés dans le plan. Rassemblées en groupes presque
// pleins dans leur boîte (fenêtre, porte, poutre droite) : rectangles de découpe ; le reste (poutres en
// biais) : triangles qui écartent les blocs qu'ils couvrent.
function piecesDevant(occ, exclus, n, d, u, v) {
  const tris = [];
  const q = new THREE.Vector3();
  const { x: nx, y: ny, z: nz } = n;
  for (let i = 0; i < occ.length; i++) {
    const o = occ[i];
    const { P, n: m } = o;
    if (m[0] * nx + m[1] * ny + m[2] * nz < 0.3) continue;
    const h0 = P[0] * nx + P[1] * ny + P[2] * nz - d;
    if (h0 < -0.03 || h0 > 0.35) continue;
    const h1 = P[3] * nx + P[4] * ny + P[5] * nz - d;
    if (h1 < -0.03 || h1 > 0.35) continue;
    const h2 = P[6] * nx + P[7] * ny + P[8] * nz - d;
    if (h2 < -0.03 || h2 > 0.35 || exclus(o)) continue;
    tris.push([0, 3, 6].map((k) => [q.fromArray(P, k).dot(u), q.dot(v)]));
  }
  // groupes : pièces dont les boîtes se touchent, fusionnées tant que le groupe reste presque plein dans
  // sa boîte (≥ 70 %) : le verre et le cadre d'une fenêtre, les deux triangles d'une poutre droite se
  // rassemblent ; une fenêtre ne s'unit pas au poteau voisin, une poutre en biais reste en triangles
  const PLEIN = 0.7;
  // Boîtes et aires à plat (x0, y0, x1, y1), et date du dernier changement de chaque groupe : une paire déjà comparée ne l'est
  // plus tant qu'aucun des deux n'a changé. Même résultat que comparer toutes les paires à chaque passe, sans les 50 s de
  // blocage au démarrage sous WebKit (appli macOS, Safari).
  const N = tris.length;
  const B = new Float64Array(N * 4);
  const aire = new Float64Array(N);
  const morceaux = tris.map((pts) => [pts]);
  const vivant = new Uint8Array(N).fill(1);
  const change = new Float64Array(N); // date du dernier changement
  const vu = new Float64Array(N).fill(-1); // date du dernier parcours
  for (let g = 0; g < N; g++) {
    const [p, q2, r] = tris[g];
    B[g * 4] = Math.min(p[0], q2[0], r[0]);
    B[g * 4 + 1] = Math.min(p[1], q2[1], r[1]);
    B[g * 4 + 2] = Math.max(p[0], q2[0], r[0]);
    B[g * 4 + 3] = Math.max(p[1], q2[1], r[1]);
    aire[g] = Math.abs((q2[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q2[1] - p[1])) / 2;
  }
  // paquets de 32 groupes voisins dans la liste : boîte commune et dernier changement, pour sauter tout un paquet
  const NP = Math.ceil(N / 32);
  const BP = new Float64Array(NP * 4);
  const changeP = new Float64Array(NP);
  for (let p = 0; p < NP; p++) BP.set([Infinity, Infinity, -Infinity, -Infinity], p * 4);
  const paquet = (g) => {
    const p = (g >> 5) * 4;
    BP[p] = Math.min(BP[p], B[g * 4]);
    BP[p + 1] = Math.min(BP[p + 1], B[g * 4 + 1]);
    BP[p + 2] = Math.max(BP[p + 2], B[g * 4 + 2]);
    BP[p + 3] = Math.max(BP[p + 3], B[g * 4 + 3]);
  };
  for (let g = 0; g < N; g++) paquet(g);
  const plein = (x0, y0, x1, y1, a) => {
    const boite = (x1 - x0) * (y1 - y0);
    return boite > 1e-5 && a / boite >= PLEIN;
  };
  let date = 0;
  for (let encore = true; encore;) {
    encore = false;
    for (let g = 0; g < N; g++) {
      if (!vivant[g]) continue;
      const avant = vu[g];
      vu[g] = ++date;
      const i = g * 4;
      for (let h = 0; h < N; h++) {
        if ((h & 31) === 0) {
          const p = h >> 5;
          const k = p * 4;
          if ((change[g] <= avant && changeP[p] <= avant) || B[i] > BP[k + 2] + 0.005 || BP[k] > B[i + 2] + 0.005 || B[i + 1] > BP[k + 3] + 0.005 || BP[k + 1] > B[i + 3] + 0.005) {
            h += 31;
            continue;
          }
        }
        if (h === g || !vivant[h] || (change[g] <= avant && change[h] <= avant)) continue;
        const k = h * 4;
        if (!(B[i] <= B[k + 2] + 0.005 && B[k] <= B[i + 2] + 0.005 && B[i + 1] <= B[k + 3] + 0.005 && B[k + 1] <= B[i + 3] + 0.005)) continue;
        const x0 = Math.min(B[k], B[i]);
        const y0 = Math.min(B[k + 1], B[i + 1]);
        const x1 = Math.max(B[k + 2], B[i + 2]);
        const y1 = Math.max(B[k + 3], B[i + 3]);
        if (!plein(x0, y0, x1, y1, aire[g] + aire[h])) continue;
        B[i] = x0;
        B[i + 1] = y0;
        B[i + 2] = x1;
        B[i + 3] = y1;
        aire[g] += aire[h];
        for (const t of morceaux[h]) morceaux[g].push(t);
        vivant[h] = 0;
        change[g] = ++date;
        changeP[g >> 5] = date;
        paquet(g);
        encore = true;
      }
    }
  }
  const rects = [];
  const libres = [];
  for (let g = 0; g < N; g++) {
    if (!vivant[g]) continue;
    const b = [B[g * 4], B[g * 4 + 1], B[g * 4 + 2], B[g * 4 + 3]];
    if (plein(...b, aire[g])) rects.push(b);
    else for (const t of morceaux[g]) libres.push(t);
  }
  return { rects, libres };
}

// rectangle soustrait à une liste de zones convexes : chaque zone qu'il touche se partage en (au plus)
// quatre bandes, à gauche, à droite, dessous et dessus, avec 1 cm de jeu autour de la pièce
function sansRect(zones, [x0, y0, x1, y1]) {
  const G = 1e3;
  const j = 0.01;
  const a = x0 - j;
  const b = y0 - j;
  const c = x1 + j;
  const e = y1 + j;
  const out = [];
  for (const z of zones) {
    const xs = z.map((p) => p[0]);
    const ys = z.map((p) => p[1]);
    if (Math.max(...xs) <= a || Math.min(...xs) >= c || Math.max(...ys) <= b || Math.min(...ys) >= e) {
      out.push(z);
      continue;
    }
    for (const r of [rect(-G, -G, a, G), rect(c, -G, G, G), rect(a, -G, c, b), rect(a, e, c, G)]) {
      const p = decouper(z, r);
      if (p.length >= 3) out.push(p);
    }
  }
  return out;
}

// triangle soustrait à une liste de zones convexes : le dehors du triangle, en trois morceaux convexes
// (dehors du 1er côté ; dedans du 1er et dehors du 2e ; dedans des deux premiers et dehors du 3e)
function sansTri(zones, tri) {
  const G = 1e3;
  const [a, b, c] = tri;
  const sens = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) || 1;
  // demi-plan du côté p → q : dehors (vers l'extérieur du triangle) ou dedans
  const demi = (p, q, dehors) => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    // normale vers l'extérieur du triangle
    const s = (dehors ? -1 : 1) * sens;
    const nx = -uy * s;
    const ny = ux * s;
    return [[p[0] - ux * G, p[1] - uy * G], [q[0] + ux * G, q[1] + uy * G], [q[0] + ux * G + nx * G, q[1] + uy * G + ny * G], [p[0] - ux * G + nx * G, p[1] - uy * G + ny * G]];
  };
  const cotes = [[a, b], [b, c], [c, a]];
  const out = [];
  for (const z of zones) {
    for (let k = 0; k < 3; k++) {
      let p = decouper(z, demi(cotes[k][0], cotes[k][1], true));
      for (let i = 0; i < k && p.length >= 3; i++) p = decouper(p, demi(cotes[i][0], cotes[i][1], false));
      if (p.length >= 3) out.push(p);
    }
  }
  return out;
}

// Habillage en relief des triangles muraux d'une face : repère du plan de chaque triangle (u horizontal,
// v dans le plan, vers le haut), blocs du motif du matériau en coordonnées du plan (les triangles d'un même
// plan partagent le motif : raccords sans joint), découpés par le triangle privé des pièces posées devant
// (bord net le long d'une fenêtre, d'une porte ou d'une poutre, sans chanfrein : le bloc vient buter contre
// la pièce)
function habiller(geo, tris, M, occ, self) {
  const T = topologie(geo);
  const P = geo.attributes.position.array;
  const m = new Maille();
  const id = geo.attributes.aId.array[[...tris][0] * 3];
  const haut = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const q = new THREE.Vector3();
  const exclus = (o) => o.mesh === self && tris.has(o.t);
  const plans = new Map();
  let fait = false;
  for (const t of tris) {
    n.fromArray(T.normales, t * 3);
    if (Math.abs(n.y) > 0.7 || T.aires[t] < 1e-5) continue;
    u.crossVectors(haut, n).normalize();
    v.crossVectors(n, u);
    const d = q.fromArray(P, t * 9).dot(n);
    // pièces devant : une fois par plan
    const cle = `${Math.round(n.x * 200)},${Math.round(n.y * 200)},${Math.round(n.z * 200)},${Math.round(d * 100)}`;
    let dev = plans.get(cle);
    if (!dev) plans.set(cle, (dev = piecesDevant(occ, exclus, n, d, u, v)));
    const F = face([n.x * d, n.y * d, n.z * d], [u.x, u.y, u.z], [v.x, v.y, v.z], [n.x, n.y, n.z]);
    const tri = [0, 1, 2].map((k) => {
      q.fromArray(P, t * 9 + k * 3);
      return [q.dot(u), q.dot(v)];
    });
    const xs = tri.map((p) => p[0]);
    const ys = tri.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    // zones du triangle hors des fenêtres et portes posées devant
    let zones = [tri];
    for (const r of dev.rects) if (r[2] > x0 && r[0] < x1 && r[3] > y0 && r[1] < y1) zones = sansRect(zones, r);
    const libres = dev.libres.filter((pts) => {
      const bx = pts.map((p) => p[0]);
      const by = pts.map((p) => p[1]);
      return !(Math.max(...bx) < x0 || Math.min(...bx) > x1 || Math.max(...by) < y0 || Math.min(...by) > y1);
    });
    const ctx = { L: 100, h: Math.max(y1, 2.5), ouv: null, face: 0 };
    for (const b of M.motif(M, x0, y0, x1, y1, ctx)) {
      // poutres en biais posées devant : découpe exacte le long de la poutre (au-delà de six triangles sur
      // un même bloc, le bloc est simplement écarté s'il est couvert)
      let zb = zones;
      if (libres.length) {
        const bx = b.poly.map((p) => p[0]);
        const by = b.poly.map((p) => p[1]);
        const bb = [Math.min(...bx), Math.min(...by), Math.max(...bx), Math.max(...by)];
        const sur = libres.filter((pts) => {
          const tx = pts.map((p) => p[0]);
          const ty = pts.map((p) => p[1]);
          return !(Math.max(...tx) < bb[0] || Math.min(...tx) > bb[2] || Math.max(...ty) < bb[1] || Math.min(...ty) > bb[3]);
        });
        if (sur.length > 6) {
          if (cache(b.poly, sur)) continue;
        } else for (const tr of sur) zb = sansTri(zb, tr);
      }
      // à peine devant la face (pas de scintillement)
      for (const z of zb) bloc(m, F, b.poly, z, 0.002, b.r ?? M.r, b.ch ?? M.ch, b.col, id);
      fait = true;
    }
  }
  return fait ? m.geo() : null;
}

// un bloc est caché si son centre ou l'un de ses coins tombe dans une pièce posée devant
function cache(poly, devant) {
  let cx = 0;
  let cy = 0;
  for (const p of poly) {
    cx += p[0] / poly.length;
    cy += p[1] / poly.length;
  }
  const pts = [[cx, cy], ...poly];
  for (const tri of devant) for (const p of pts) if (dansTriangle(p, tri)) return true;
  return false;
}
function dansTriangle(p, [a, b, c]) {
  const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = s(p, a, b);
  const d2 = s(p, b, c);
  const d3 = s(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

// ---------------------------------------------------------------------------------------------------------
// Outils du mode Création : face visée, liste des faces, surbrillance

// face visée sur un modèle (Raycaster de la scène) : { o, t, mesh, point } ou null
export function faceVisee(rc, obj) {
  const ms = maillages(obj);
  const h = rc.intersectObjects(ms, false).find((x) => x.faceIndex != null);
  if (!h) return null;
  return { o: ms.indexOf(h.object), t: h.faceIndex, mesh: h.object, point: h.point };
}

// liste des faces avec l'entrée e à sa place (même repère o, t) ; e sans réglage : retirée
export function avecFace(faces, e) {
  const out = (faces || []).filter((f) => !(f.o === e.o && f.t === e.t));
  if (e.c || e.v >= 0) out.push(e);
  return out;
}

// sommets (scène, avant courbure) des triangles d'une face, décalés de 2 cm le long de leur normale
export function sommetsFace(mesh, tris, max = 6000) {
  const T = topologie(mesh.geometry);
  const P = mesh.geometry.attributes.position.array;
  mesh.updateMatrixWorld(true);
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3();
  const nv = new THREE.Vector3();
  const out = [];
  let k = 0;
  for (const t of tris) {
    if (k++ > max) break;
    nv.fromArray(T.normales, t * 3).applyMatrix3(nm).normalize().multiplyScalar(0.02);
    for (let i = 0; i < 3; i++) {
      v.fromArray(P, t * 9 + i * 3).applyMatrix4(mesh.matrixWorld).add(nv);
      out.push(v.x, v.y, v.z);
    }
  }
  return out;
}
