// HABILLAGE DES BOURGS (06/12/2026) : un moteur qui habille les bâtiments posés en mode Création (poses du
// catalogue BAT-*, gameplay/poses.js) et les rues pavées (chemins, world/chemins/Chemins.js), sans toucher
// aux modèles (leurs empreintes ne changent pas) :
//   - lierre qui grimpe aux murs (kit/lierre.js), quelques fleurs grimpantes dedans ;
//   - jardinières fleuries sous les fenêtres, pots de fleurs au pied des murs ;
//   - cordes tendues d'un bâtiment à celui d'en face, au-dessus de la rue, garnies de fanions médiévaux
//     (triangles ou queues d'aronde, teintes de garance, guède, ocre, écru…) qui flottent au vent ;
//   - rigoles d'eau au milieu des ruelles (bordures de pierre, eau qui coule vers le bas de la pente) et
//     grille d'égout en fonte au point bas.
//
// Relevé des façades (releverFacades) : chaque modèle de bâtiment est relevé une fois, de ses quatre côtés,
// par une carte de profondeur logicielle de RES m (les triangles du modèle projetés sur le plan du côté, le
// plus en avant gagne) : plan du mur (profondeur la plus fréquente en bas), étendue, hauteur jusqu'à la
// corniche, ouvertures (vitres marquées par kit/interieur.js marquerVitres, aTint < 0 ; renfoncements :
// portes, arcades), et celles que le modèle déclare (geometry.userData.ouvertures : { cote, u0, u1, v0, v1 }, portes à
// fleur de mur que la profondeur ne montre pas). Le décor se pose ensuite sur ce relevé, tourné et placé comme chaque pose.
//
// Coût : décor fusionné par carreau de CARREAU m (une géométrie « structure », une « fanions » et une « eau »
// au plus), bâti en étapes sous HABILLAGE.budgetMs par image, du plus proche au plus loin, montré à moins de
// HABILLAGE.rayon m et jeté au-delà de rayon + 60 m ; ne projette pas d'ombre.
import * as THREE from 'three';
import { MATIERES } from '../../render/builder.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { MAT } from '../../models/kit/materials.js';
import { lierre } from '../../models/kit/lierre.js';
import { nextId } from '../../core/globals.js';
import { mulberry32, hashString } from '../../core/random.js';
import { groundAt } from '../navigation.js';
import { rigoleMaterial } from '../env/rivers.js';

export const HABILLAGE = {
  // distance d'affichage (m) ; budget de construction par image (ms)
  rayon: 120,
  budgetMs: 2.5,
  // part des bâtiments qui portent du lierre, des fenêtres qui ont une jardinière
  lierre: 0.6,
  jardinieres: 0.6,
  // cordes à fanions : écart entre deux façades (m), cordes au plus
  ecartCorde: [3, 16],
  cordes: 70,
  // rigoles : rues de STYLES_RUE, demi-largeur de rue (en cases de 1 m) où la rigole passe
  demiRue: [2, 5],
};
const RES = 0.25;
const CARREAU = 32;
const STYLES_RUE = new Set(['arc', 'schiste', 'paves', 'opus', 'dalles', 'galets', 'taille', 'mosaique']);
// teintes médiévales (garance, ocre jaune, guède, écru, vert de vessie, pourpre, rouille, noir de vigne)
export const FANIONS = ['#9e2a2b', '#d9a63e', '#2f4f7f', '#e8dcc0', '#3e6b48', '#6b3f6e', '#b5532a', '#2b2b2e'];
const FLEURS = ['#c8323a', '#e0708a', '#f2eee6', '#8a5cb0', '#e8c040', '#e07a30', '#d84f6a', '#f4d2dc'];
const FEUILLAGE = ['#3f6a2e', '#4a7635', '#355d29', '#56803c'];

// --- relevé des façades ------------------------------------------------------------------------------------

// triangles d'un objet dans son propre repère : positions (9 flottants par triangle) et vitre (aTint < 0) ;
// générateur : une étape toutes les PAS_TRIS triangles
const PAS_TRIS = 6000;
export function* trianglesPas(obj) {
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert();
  const meshes = [];
  let total = 0;
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    meshes.push(o);
    total += Math.floor((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3);
  });
  const P = new Float32Array(total * 9);
  const vitre = new Uint8Array(total);
  const m = new THREE.Matrix4();
  const e = m.elements;
  let t = 0;
  let pas = 0;
  for (const o of meshes) {
    m.multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry;
    const pos = g.attributes.position.array;
    const tint = g.attributes.aTint?.array;
    const idx = g.index?.array;
    const n = idx ? idx.length : pos.length / 3;
    for (let i = 0; i + 2 < n; i += 3, t++) {
      let verre = 0;
      for (let k = 0; k < 3; k++) {
        const jv = idx ? idx[i + k] : i + k;
        const x = pos[jv * 3];
        const y = pos[jv * 3 + 1];
        const z = pos[jv * 3 + 2];
        const q = t * 9 + k * 3;
        P[q] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[q + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[q + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (tint && tint[jv] < 0) verre = 1;
      }
      vitre[t] = verre;
      if (++pas >= PAS_TRIS) {
        pas = 0;
        yield;
      }
    }
  }
  return { P, vitre };
}
const fini = (it) => {
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
};
export const trianglesDe = (obj) => fini(trianglesPas(obj));

// carte de profondeur d'un côté (normale sortante n = [nx, nz], horizontale) : u le long du mur (t = haut × n,
// vers la droite vu de dehors), v la hauteur depuis y = 0 du modèle, e la profondeur (vers dehors)
// genre : 0 vide, 1 mur (face tournée vers dehors), 2 vitre, 3 dessus (toit, appui), 4 autre
function* carteCote(tris, n) {
  const { P, vitre } = tris;
  const [nx, nz] = n;
  const tx = nz;
  const tz = -nx;
  let u0 = Infinity;
  let u1 = -Infinity;
  let h = 0;
  for (let i = 0; i < P.length; i += 3) {
    const u = P[i] * tx + P[i + 2] * tz;
    if (u < u0) u0 = u;
    if (u > u1) u1 = u;
    if (P[i + 1] > h) h = P[i + 1];
  }
  const W = Math.max(1, Math.ceil((u1 - u0) / RES));
  const H = Math.max(1, Math.ceil(h / RES));
  const prof = new Float32Array(W * H).fill(-Infinity);
  const genre = new Uint8Array(W * H);
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  const c = [0, 0, 0];
  const proj = (i, o) => {
    o[0] = (P[i] * tx + P[i + 2] * tz - u0) / RES;
    o[1] = P[i + 1] / RES;
    o[2] = P[i] * nx + P[i + 2] * nz;
  };
  for (let t = 0, nt = vitre.length; t < nt; t++) {
    if (t % PAS_TRIS === PAS_TRIS - 1) yield;
    const i = t * 9;
    proj(i, a);
    proj(i + 3, b);
    proj(i + 6, c);
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-6) continue;
    // normale du triangle (repère du modèle)
    const e1x = P[i + 3] - P[i];
    const e1y = P[i + 4] - P[i + 1];
    const e1z = P[i + 5] - P[i + 2];
    const e2x = P[i + 6] - P[i];
    const e2y = P[i + 7] - P[i + 1];
    const e2z = P[i + 8] - P[i + 2];
    let gx = e1y * e2z - e1z * e2y;
    let gy = e1z * e2x - e1x * e2z;
    let gz = e1x * e2y - e1y * e2x;
    const gl = Math.hypot(gx, gy, gz) || 1;
    gx /= gl;
    gy /= gl;
    gz /= gl;
    const face = Math.abs(gx * nx + gz * nz);
    const g = vitre[t] ? 2 : face > 0.6 ? 1 : gy > 0.45 ? 3 : 4;
    const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const i1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const j1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let j = j0; j <= j1; j++) {
      const y = j + 0.5;
      for (let k = i0; k <= i1; k++) {
        const x = k + 0.5;
        const w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det;
        const w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det;
        if (w1 < -1e-4 || w2 < -1e-4 || w1 + w2 > 1 + 1e-4) continue;
        const e = a[2] + w1 * (b[2] - a[2]) + w2 * (c[2] - a[2]);
        const q = j * W + k;
        // le plus en avant gagne ; une vitre gagne aussi contre le mur à quelques centimètres devant
        if (e > prof[q] + 1e-4 || (g === 2 && e > prof[q] - 0.03)) {
          prof[q] = e;
          genre[q] = g;
        }
      }
    }
  }
  return { n, t: [tx, tz], u0, W, H, prof, genre };
}

// lecture d'une carte : plan du mur, étendue, hauteur du mur, ouvertures
function lireCote(c) {
  const { W, H, prof, genre } = c;
  // plan du mur : profondeur la plus fréquente des cases de mur, de 0,4 m au faîte (les piles, plinthes et
  // avant-corps du rez ne l'emportent pas sur le mur de toute la hauteur)
  const hist = new Map();
  const ja = Math.round(0.4 / RES);
  const jb = H;
  let murs = 0;
  for (let j = ja; j < jb; j++) {
    for (let k = 0; k < W; k++) {
      const q = j * W + k;
      if (genre[q] !== 1) continue;
      const cle = Math.round(prof[q] / 0.05);
      hist.set(cle, (hist.get(cle) || 0) + 1);
      murs++;
    }
  }
  if (murs < 12) return null;
  let best = 0;
  let e0 = 0;
  for (const [cle, nb] of hist) {
    if (nb > best) {
      best = nb;
      e0 = cle * 0.05;
    }
  }
  // affiné sur les cases proches du pic
  let s = 0;
  let ns = 0;
  for (let j = ja; j < jb; j++) {
    for (let k = 0; k < W; k++) {
      const q = j * W + k;
      if (genre[q] === 1 && Math.abs(prof[q] - e0) < 0.06) {
        s += prof[q];
        ns++;
      }
    }
  }
  e0 = s / ns;
  const estMur = (q) => genre[q] === 1 && Math.abs(prof[q] - e0) < 0.15;
  // ouverture : vitre, ou renfoncement (porte, arcade) qui n'est pas un dessus
  const estOuv = (q) => genre[q] === 2 || (genre[q] !== 0 && genre[q] !== 3 && prof[q] < e0 - 0.1 && prof[q] > e0 - 3);
  // plein : le mur, ou ce qui avance devant lui (piles, plinthe, avant-corps, encadrements)
  const estPlein = (q) => estMur(q) || estOuv(q) || ((genre[q] === 1 || genre[q] === 4) && prof[q] > e0 && prof[q] < e0 + 1.2);
  // étendue : colonnes de mur (ou d'ouvertures) entre 0,5 et 2,5 m, plus longue suite
  const jc = Math.min(H, Math.round(2.5 / RES));
  const jd = Math.round(0.5 / RES);
  let k0 = -1;
  let k1 = -1;
  let deb = -1;
  for (let k = 0; k <= W; k++) {
    let nb = 0;
    if (k < W) for (let j = jd; j < jc; j++) if (estPlein(j * W + k)) nb++;
    const ok = k < W && nb >= (jc - jd) * 0.5;
    if (ok && deb < 0) deb = k;
    if (!ok && deb >= 0) {
      if (k - deb > k1 - k0) {
        k0 = deb;
        k1 = k;
      }
      deb = -1;
    }
  }
  if (k1 - k0 < Math.round(1.2 / RES)) return null;
  // hauteur du mur : rangées où mur et ouvertures couvrent au moins 40 % de l'étendue (deux rangées de
  // tolérance : cordons, appuis)
  let hj = jd;
  let trou = 0;
  for (let j = jd; j < H; j++) {
    let nb = 0;
    for (let k = k0; k < k1; k++) if (estPlein(j * W + k)) nb++;
    if (nb >= (k1 - k0) * 0.4) {
      hj = j + 1;
      trou = 0;
    } else if (++trou > 2) break;
  }
  // ouvertures : composantes connexes (4 voisins) dans l'étendue, sous la corniche
  const vu = new Uint8Array(W * H);
  const ouvertures = [];
  const pile = [];
  for (let j = 0; j < hj; j++) {
    for (let k = k0; k < k1; k++) {
      const q = j * W + k;
      if (vu[q] || !estOuv(q)) continue;
      let a0 = k;
      let a1 = k;
      let b0 = j;
      let b1 = j;
      let nb = 0;
      let verre = 0;
      pile.push(q);
      vu[q] = 1;
      while (pile.length) {
        const r = pile.pop();
        const rk = r % W;
        const rj = (r - rk) / W;
        nb++;
        if (genre[r] === 2) verre++;
        if (rk < a0) a0 = rk;
        if (rk > a1) a1 = rk;
        if (rj < b0) b0 = rj;
        if (rj > b1) b1 = rj;
        for (const [dk, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const sk = rk + dk;
          const sj = rj + dj;
          if (sk < k0 || sk >= k1 || sj < 0 || sj >= hj) continue;
          const z = sj * W + sk;
          if (!vu[z] && estOuv(z)) {
            vu[z] = 1;
            pile.push(z);
          }
        }
      }
      if (nb < 3) continue;
      // appui : profondeur la plus avancée juste sous l'ouverture (rebord de fenêtre)
      let appui = e0;
      if (b0 > 0) for (let sk = a0; sk <= a1; sk++) appui = Math.max(appui, Math.min(e0 + 0.35, prof[(b0 - 1) * W + sk]));
      ouvertures.push({
        u0: c.u0 + a0 * RES, u1: c.u0 + (a1 + 1) * RES, v0: b0 * RES, v1: (b1 + 1) * RES,
        vitre: verre > nb * 0.3, appui,
      });
    }
  }
  return { n: c.n, t: c.t, e0, u0: c.u0 + k0 * RES, u1: c.u0 + k1 * RES, h: hj * RES, ouvertures };
}

// relevé complet d'un modèle (générateur : une étape par côté) ; rend [côtés] (null : pas de mur lisible)
export function* releverFacades(obj) {
  const tris = yield* trianglesPas(obj);
  yield;
  const cotes = [];
  for (const n of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const carte = yield* carteCote(tris, n);
    yield;
    cotes.push(lireCote(carte));
    yield;
  }
  obj.traverse?.((o) => {
    for (const { cote, ...q } of o.geometry?.userData?.ouvertures || []) {
      const c = cotes[cote];
      if (c && q.u1 > c.u0 && q.u0 < c.u1) c.ouvertures.push({ ...q, vitre: false, appui: c.e0 });
    }
  });
  return cotes;
}
export const releverFacadesSync = (obj) => fini(releverFacades(obj));

// --- côtés posés dans le monde -----------------------------------------------------------------------------

// côté d'un modèle posé (x, y, z, rot) : repère absolu du mur (pied au milieu de l'étendue, sur le plan)
export function coteDansLeMonde(cote, pose) {
  const cs = Math.cos(pose.rot || 0);
  const sn = Math.sin(pose.rot || 0);
  const tourne = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
  const [nx, nz] = tourne(cote.n[0], cote.n[1]);
  const [tx, tz] = tourne(cote.t[0], cote.t[1]);
  const um = (cote.u0 + cote.u1) / 2;
  const [ox, oz] = tourne(cote.t[0] * um + cote.n[0] * cote.e0, cote.t[1] * um + cote.n[1] * cote.e0);
  return {
    n: [nx, nz], t: [tx, tz], o: [pose.x + ox, pose.y, pose.z + oz], largeur: cote.u1 - cote.u0, h: cote.h,
    // ouvertures dans le repère du mur (u depuis le milieu de l'étendue, v depuis le pied)
    ouvertures: cote.ouvertures.map((o) => ({ ...o, u0: o.u0 - um, u1: o.u1 - um, avance: o.appui - cote.e0 })),
  };
}
const surMur = (m, u, v, d = 0) => [m.o[0] + m.t[0] * u + m.n[0] * d, m.o[1] + v, m.o[2] + m.t[1] * u + m.n[1] * d];
const ouvertEn = (m, u, v, marge = 0) => m.ouvertures.some((o) => u > o.u0 - marge && u < o.u1 + marge && v > o.v0 - marge && v < o.v1 + marge);

// --- géométries du décor -----------------------------------------------------------------------------------

const GEO = {};
const geo = (k, f) => (GEO[k] ||= f());
const fleurGeo = () => geo('fleur', () => new THREE.OctahedronGeometry(1, 0));
const feuilleGeo = () => geo('feuille', () => new THREE.OctahedronGeometry(1, 0));
const boiteGeo = () => geo('boite', () => new THREE.BoxGeometry(1, 1, 1));
const potGeo = () => geo('pot', () => new THREE.CylinderGeometry(0.5, 0.36, 1, 7, 1));

// touffe fleurie (jardinière, pot) autour de c, sur une bande de largeur l tournée de yaw
function touffe(b, rnd, c, yaw, l, { fleurs = 10, feuilles = 7, hauteur = 0.14, couleurs, retombe = 0 }) {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const pose = (du, dv, dd) => [c[0] + cs * du + sn * dd, c[1] + dv, c[2] - sn * du + cs * dd];
  for (let i = 0; i < feuilles; i++) {
    const s = 0.05 + rnd() * 0.04;
    b.add(feuilleGeo(), FEUILLAGE[Math.floor(rnd() * FEUILLAGE.length)], {
      p: pose((rnd() - 0.5) * l, rnd() * hauteur * 0.6, (rnd() - 0.5) * 0.14), r: [rnd() * 3, rnd() * 3, 0], s: [s, s * 0.45, s * 1.3], sway: 0.6,
    });
  }
  for (let i = 0; i < retombe; i++) {
    // tiges qui retombent devant (géraniums lierres)
    const du = (rnd() - 0.5) * l;
    const lg = 0.18 + rnd() * 0.25;
    b.add(feuilleGeo(), FEUILLAGE[Math.floor(rnd() * FEUILLAGE.length)], { p: pose(du, -lg * 0.45, 0.1), s: [0.035, lg * 0.5, 0.03], r: [0.15, yaw, 0], sway: 0.8 });
    b.add(fleurGeo(), couleurs[0], { p: pose(du, -lg * 0.9, 0.11), s: 0.03, sway: 0.9 });
  }
  for (let i = 0; i < fleurs; i++) {
    const s = 0.028 + rnd() * 0.022;
    const col = rnd() < 0.75 ? couleurs[0] : couleurs[1];
    b.add(fleurGeo(), col, { p: pose((rnd() - 0.5) * l, hauteur * (0.45 + rnd() * 0.6), (rnd() - 0.5) * 0.12), s: [s, s * 0.8, s], sway: 0.8 });
  }
}

// lierre (et parfois une grimpante en fleur) sur un pan de mur au pied libre
function poserLierre(b, m, rnd, seed) {
  if (m.h < 2.2 || m.largeur < 1.6) return 0;
  const l = Math.min(m.largeur - 0.4, 1.6 + rnd() * 2.4);
  for (let essai = 0; essai < 8; essai++) {
    const uc = (rnd() - 0.5) * (m.largeur - l);
    let libres = 0;
    for (let k = 0; k <= 6; k++) if (!ouvertEn(m, uc - l / 2 + (l * k) / 6, 0.1, 0.05)) libres++;
    if (libres < 4) continue;
    const mur = {
      o: surMur(m, uc, 0), n: [m.n[0], 0, m.n[1]], largeur: l, hauteur: Math.min(m.h - 0.2, 2.2 + rnd() * 2.6),
      eviter: m.ouvertures.map((o) => [o.u0 - uc, o.v0, o.u1 - uc, o.v1]),
    };
    // un pan couvert plutôt qu'un grand mur clairsemé : environ 22 feuilles par m², peu de tiges, feuilles
    // un peu plus grandes (8 triangles par feuille, 4 par nœud de tige : environ 2 000 triangles pour 2,5 × 3 m)
    const nb = lierre(b, mur, { seed, feuilles: Math.round(l * mur.hauteur * 22), tiges: Math.max(2, Math.round(l * 0.7)), taille: 1.25, automne: 0.04 });
    // fleurs grimpantes (rosier, clématite) mêlées au lierre, une fois sur trois
    if (rnd() < 0.35) {
      const couleurs = [FLEURS[Math.floor(rnd() * FLEURS.length)], '#f2eee6'];
      for (let i = 0; i < 12; i++) {
        const u = uc + (rnd() - 0.5) * l * 0.8;
        const v = 0.3 + rnd() * mur.hauteur * 0.7;
        if (ouvertEn(m, u, v, 0.1)) continue;
        b.add(fleurGeo(), rnd() < 0.8 ? couleurs[0] : couleurs[1], { p: surMur(m, u, v, 0.06), s: 0.035 + rnd() * 0.015, sway: 0.4 });
      }
    }
    return nb;
  }
  return 0;
}

// jardinières sous les fenêtres (à l'étage surtout), pots au pied du mur
function poserFleurs(b, m, rnd) {
  const yaw = Math.atan2(m.n[0], m.n[1]);
  let nb = 0;
  for (const o of m.ouvertures) {
    const w = o.u1 - o.u0;
    if (!o.vitre || o.v0 < 0.7 || w < 0.4 || w > 2.6 || rnd() > HABILLAGE.jardinieres) continue;
    const lg = w + 0.12;
    const d = Math.max(0, o.avance) + 0.12;
    const c = surMur(m, (o.u0 + o.u1) / 2, o.v0 - 0.1, d);
    b.add(boiteGeo(), rnd() < 0.5 ? '#6e4c30' : '#7d5a3a', { p: c, r: [0, yaw, 0], s: [lg, 0.17, 0.2], mat: 'bois' });
    b.add(boiteGeo(), '#3b2a1e', { p: [c[0], c[1] + 0.08, c[2]], r: [0, yaw, 0], s: [lg - 0.04, 0.02, 0.16] });
    const couleurs = [FLEURS[Math.floor(rnd() * FLEURS.length)], FLEURS[Math.floor(rnd() * FLEURS.length)]];
    touffe(b, rnd, [c[0], c[1] + 0.09, c[2]], yaw, lg - 0.06, { fleurs: Math.round(lg * 7), feuilles: Math.round(lg * 4), couleurs, retombe: rnd() < 0.5 ? Math.round(lg * 2) : 0 });
    nb++;
  }
  // pots au pied du mur, hors des portes
  const pots = Math.floor(rnd() * 3);
  for (let i = 0; i < pots; i++) {
    const u = (rnd() - 0.5) * (m.largeur - 0.8);
    if (ouvertEn(m, u, 0.2, 0.35)) continue;
    const p = surMur(m, u, 0, 0.32);
    p[1] = groundAt(p[0], p[2]).y + 0.08;
    const h = 0.26 + rnd() * 0.14;
    b.add(potGeo(), rnd() < 0.7 ? '#b5613a' : '#9c8a74', { p: [p[0], p[1] + h / 2, p[2]], s: [0.34, h, 0.34], mat: 'brique' });
    const couleurs = [FLEURS[Math.floor(rnd() * FLEURS.length)], '#f2eee6'];
    touffe(b, rnd, [p[0], p[1] + h, p[2]], yaw, 0.26, { fleurs: 5, feuilles: 4, hauteur: 0.22, couleurs });
    nb++;
  }
  return nb;
}

// --- cordes à fanions ---------------------------------------------------------------------------------------

// cordes entre façades qui se font face au-dessus d'une rue : [{ a: [x, y, z], b: [x, y, z], seed }]
// bats : [{ id, cotes: [côté dans le monde | null] }] ; libre(x, z) : le point n'est dans aucun bâtiment
export function tracerCordes(bats, { libre = () => true, max = HABILLAGE.cordes } = {}) {
  const cotes = [];
  for (const bat of bats) {
    for (const m of bat.cotes) {
      if (!m || m.h < 3.4 || m.largeur < 1.5) continue;
      cotes.push({ bat, m, y: m.o[1] + Math.min(m.h - 0.5, 6.5), pris: 0 });
    }
  }
  const paires = [];
  for (let i = 0; i < cotes.length; i++) {
    const A = cotes[i];
    for (let j = i + 1; j < cotes.length; j++) {
      const B = cotes[j];
      if (A.bat === B.bat) continue;
      const ma = A.m;
      const mb = B.m;
      if (ma.n[0] * mb.n[0] + ma.n[1] * mb.n[1] > -0.85) continue;
      const dx = mb.o[0] - ma.o[0];
      const dz = mb.o[2] - ma.o[2];
      const ecart = dx * ma.n[0] + dz * ma.n[1];
      if (ecart < HABILLAGE.ecartCorde[0] || ecart > HABILLAGE.ecartCorde[1]) continue;
      if (Math.abs(A.y - B.y) > 2.5) continue;
      // recouvrement des deux murs, le long du mur A
      const ub = dx * ma.t[0] + dz * ma.t[1];
      const lo = Math.max(-ma.largeur / 2, ub - mb.largeur / 2) + 0.4;
      const hi = Math.min(ma.largeur / 2, ub + mb.largeur / 2) - 0.4;
      if (hi - lo < 1) continue;
      paires.push({ A, B, ecart, lo, hi });
    }
  }
  paires.sort((p, q) => p.ecart - q.ecart);
  const cordes = [];
  for (const p of paires) {
    if (cordes.length >= max) break;
    if (p.A.pris >= 2 || p.B.pris >= 2) continue;
    const rnd = mulberry32(hashString(`${p.A.bat.id}|${p.B.bat.id}|${p.A.pris}`));
    const ma = p.A.m;
    const mb = p.B.m;
    // droite en travers de la rue, ou en biais (zigzag) quand les murs se recouvrent largement
    const zig = p.hi - p.lo > 4 && rnd() < 0.6;
    const mid = (p.lo + p.hi) / 2;
    const ua = zig ? mid - (p.hi - p.lo) * 0.3 * (p.A.pris ? -1 : 1) : mid + (rnd() - 0.5) * (p.hi - p.lo) * 0.4;
    const uf = zig ? mid + (p.hi - p.lo) * 0.3 * (p.A.pris ? -1 : 1) : ua;
    const a = surMur(ma, ua, p.A.y - ma.o[1], 0.05);
    // point de B en face de uf (repère de B)
    const wx = ma.o[0] + ma.t[0] * uf;
    const wz = ma.o[2] + ma.t[1] * uf;
    const vb = (wx - mb.o[0]) * mb.t[0] + (wz - mb.o[2]) * mb.t[1];
    const b = surMur(mb, vb, p.B.y - mb.o[1], 0.05);
    // la corde passe au-dessus du vide, pas à travers un bâtiment
    let ok = true;
    for (let k = 2; k < 7 && ok; k++) {
      const s = k / 8;
      if (!libre(a[0] + (b[0] - a[0]) * s, a[2] + (b[2] - a[2]) * s)) ok = false;
    }
    if (!ok) continue;
    cordes.push({ a, b, seed: hashString(`${p.A.bat.id}:${p.B.bat.id}:${cordes.length}`) });
    p.A.pris++;
    p.B.pris++;
  }
  return cordes;
}

// sommets d'une corde et de ses fanions (positions relatives à ox, oz), aSway par sommet : les pointes flottent
export function poserCorde(F, corde, ox = 0, oz = 0) {
  const { a, b } = corde;
  const rnd = mulberry32(corde.seed);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const fleche = 0.06 * L + 0.15;
  const pt = (s) => [a[0] + (b[0] - a[0]) * s - ox, a[1] + (b[1] - a[1]) * s - fleche * 4 * s * (1 - s), a[2] + (b[2] - a[2]) * s - oz];
  const sw = (s) => 0.25 + 0.75 * Math.sin(Math.PI * s);
  const hl = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const hx = (b[0] - a[0]) / hl;
  const hz = (b[2] - a[2]) / hl;
  // normale horizontale des fanions
  const nx = -hz;
  const nz = hx;
  const brun = new THREE.Color('#6b5a42');
  const tri = (p, q, r, col, sp, sq, sr) => {
    F.pos.push(...p, ...q, ...r);
    for (let k = 0; k < 3; k++) {
      F.nor.push(nx, 0.15, nz);
      F.col.push(col.r, col.g, col.b);
    }
    F.sway.push(sp, sq, sr);
  };
  // corde : deux rubans minces en croix par tronçon de 35 cm
  const n = Math.max(4, Math.ceil(L / 0.35));
  const r = 0.011;
  for (let i = 0; i < n; i++) {
    const s0 = i / n;
    const s1 = (i + 1) / n;
    const p0 = pt(s0);
    const p1 = pt(s1);
    const up0 = [p0[0], p0[1] + r, p0[2]];
    const dn0 = [p0[0], p0[1] - r, p0[2]];
    const up1 = [p1[0], p1[1] + r, p1[2]];
    const dn1 = [p1[0], p1[1] - r, p1[2]];
    tri(dn0, dn1, up1, brun, sw(s0), sw(s1), sw(s1));
    tri(dn0, up1, up0, brun, sw(s0), sw(s1), sw(s0));
    const l0 = [p0[0] - nx * r, p0[1], p0[2] - nz * r];
    const r0 = [p0[0] + nx * r, p0[1], p0[2] + nz * r];
    const l1 = [p1[0] - nx * r, p1[1], p1[2] - nz * r];
    const r1 = [p1[0] + nx * r, p1[1], p1[2] + nz * r];
    tri(l0, r1, l1, brun, sw(s0), sw(s1), sw(s1));
    tri(l0, r0, r1, brun, sw(s0), sw(s0), sw(s1));
  }
  // fanions : triangles (deux cordes sur trois) ou queues d'aronde, deux ou trois teintes en alternance
  const style = rnd() < 0.66 ? 'triangle' : 'aronde';
  const teintes = [];
  const nbT = 2 + Math.floor(rnd() * 2);
  while (teintes.length < nbT) {
    const c = FANIONS[Math.floor(rnd() * FANIONS.length)];
    if (!teintes.includes(c)) teintes.push(c);
  }
  const cols = teintes.map((c) => new THREE.Color(c));
  const pas = style === 'triangle' ? 0.4 : 0.48;
  const nbF = Math.max(0, Math.floor((L - 0.8) / pas));
  const larg = style === 'triangle' ? 0.3 : 0.34;
  const haut = style === 'triangle' ? 0.38 : 0.36;
  for (let i = 0; i < nbF; i++) {
    const sc = (0.4 + (i + 0.5) * pas) / L;
    const s0 = sc - larg / 2 / L;
    const s1 = sc + larg / 2 / L;
    const p0 = pt(s0);
    const p1 = pt(s1);
    p0[1] -= 0.012;
    p1[1] -= 0.012;
    const col = cols[i % cols.length];
    const w0 = sw(s0);
    const w1 = sw(s1);
    const pc = pt(sc);
    const hh = haut * (0.9 + rnd() * 0.15);
    if (style === 'triangle') {
      tri(p0, [pc[0], pc[1] - hh, pc[2]], p1, col, w0, w0 + 0.9, w1);
    } else {
      // carré à queue d'aronde : deux pointes en bas, encoche au milieu
      const g0 = [p0[0], p0[1] - hh, p0[2]];
      const g1 = [p1[0], p1[1] - hh, p1[2]];
      const enc = [pc[0], pc[1] - hh * 0.62, pc[2]];
      tri(p0, g0, enc, col, w0, w0 + 0.9, w0 + 0.6);
      tri(p0, enc, p1, col, w0, w0 + 0.6, w1);
      tri(p1, enc, g1, col, w1, w0 + 0.6, w1 + 0.9);
    }
  }
  return nbF;
}

// crochet de fer au mur, à chaque bout de corde
function poserCrochets(b, corde) {
  for (const p of [corde.a, corde.b]) b.add(boiteGeo(), '#2c2a28', { p: [p[0], p[1] + 0.02, p[2]], s: [0.05, 0.09, 0.05], mat: 'fer' });
}

// --- rigoles ------------------------------------------------------------------------------------------------

// lignes médianes des rues : cases (Set "i,j", cases de 1 m) → polylignes [[x, z], …] (coordonnées absolues)
export function* tracerRigolesPas(cases, { demi = HABILLAGE.demiRue, min = 8 } = {}) {
  let ops = 0;
  const souffle = () => ++ops % 3000 === 0;
  const dist = new Map();
  const file = [];
  for (const k of cases) {
    if (souffle()) yield;
    const [i, j] = k.split(',').map(Number);
    if (!cases.has(`${i + 1},${j}`) || !cases.has(`${i - 1},${j}`) || !cases.has(`${i},${j + 1}`) || !cases.has(`${i},${j - 1}`)) {
      dist.set(k, 1);
      file.push(k);
    }
  }
  for (let f = 0; f < file.length; f++) {
    if (souffle()) yield;
    const k = file[f];
    const d = dist.get(k);
    const [i, j] = k.split(',').map(Number);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = `${i + di},${j + dj}`;
      if (cases.has(q) && !dist.has(q)) {
        dist.set(q, d + 1);
        file.push(q);
      }
    }
  }
  const D = (i, j) => dist.get(`${i},${j}`) || 0;
  // crête : maximum local sur l'un des deux axes, dans une rue (pas une place)
  const crete = new Set();
  for (const [k, d] of dist) {
    if (souffle()) yield;
    if (d < demi[0] || d > demi[1]) continue;
    const [i, j] = k.split(',').map(Number);
    // maximum sur un axe, strict d'un côté au moins (une rue de largeur paire a deux cases de crête)
    const axeX = d >= D(i - 1, j) && d >= D(i + 1, j) && (d > D(i - 1, j) || d > D(i + 1, j));
    const axeZ = d >= D(i, j - 1) && d >= D(i, j + 1) && (d > D(i, j - 1) || d > D(i, j + 1));
    if (axeX || axeZ) crete.add(k);
  }
  // chaînes : on marche de voisin en voisin (8 voisins) en gardant le cap ; les voisins de côté sont
  // consommés (une seule rigole par rue)
  const pris = new Set();
  const voisins = (i, j) => {
    const out = [];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if ((di || dj) && crete.has(`${i + di},${j + dj}`) && !pris.has(`${i + di},${j + dj}`)) out.push([i + di, j + dj]);
    return out;
  };
  const departs = [...crete].map((k) => k.split(',').map(Number));
  const degre = new Map(departs.map(([i, j]) => [`${i},${j}`, voisins(i, j).length]));
  departs.sort((p, q) => degre.get(`${p[0]},${p[1]}`) - degre.get(`${q[0]},${q[1]}`) || p[0] - q[0] || p[1] - q[1]);
  const chaines = [];
  for (const [si, sj] of departs) {
    if (souffle()) yield;
    if (pris.has(`${si},${sj}`)) continue;
    const ch = [[si, sj]];
    pris.add(`${si},${sj}`);
    let cap = null;
    for (;;) {
      const [ci, cj] = ch[ch.length - 1];
      const vs = voisins(ci, cj);
      if (!vs.length) break;
      vs.sort((p, q) => {
        const sp = cap ? (p[0] - ci) * cap[0] + (p[1] - cj) * cap[1] : 0;
        const sq = cap ? (q[0] - ci) * cap[0] + (q[1] - cj) * cap[1] : 0;
        return sq - sp || D(...q) - D(...p);
      });
      const [ni, nj] = vs[0];
      if (cap && (ni - ci) * cap[0] + (nj - cj) * cap[1] <= 0) break;
      cap = [ni - ci, nj - cj];
      ch.push([ni, nj]);
      for (const v of vs) pris.add(`${v[0]},${v[1]}`);
    }
    // bouts rognés : la rigole ne monte pas dans les coins de la rue
    if (ch.length - 4 >= min) chaines.push(ch.slice(2, -2));
  }
  // centres des cases, lissés (Chaikin, deux passes)
  return chaines.map((ch) => {
    let p = ch.map(([i, j]) => [i + 0.5, j + 0.5]);
    for (let it = 0; it < 2; it++) {
      const q = [p[0]];
      for (let k = 0; k < p.length - 1; k++) {
        q.push([p[k][0] * 0.75 + p[k + 1][0] * 0.25, p[k][1] * 0.75 + p[k + 1][1] * 0.25]);
        q.push([p[k][0] * 0.25 + p[k + 1][0] * 0.75, p[k][1] * 0.25 + p[k + 1][1] * 0.75]);
      }
      q.push(p[p.length - 1]);
      p = q;
    }
    return p;
  });
}

export const tracerRigoles = (cases, opts) => fini(tracerRigolesPas(cases, opts));

// rigole (ligne orientée vers l'aval) : caniveau de pierre balayé le long de la ligne (bordures, faces
// intérieures, fond), ruban d'eau (E, absolu), grille d'égout au bout aval (grille)
// profil en travers (décalage, hauteur au-dessus du dessus des pavés), de la bordure gauche à la droite
const PROFIL = [[-0.27, -0.02], [-0.27, 0.06], [-0.15, 0.06], [-0.15, -0.01], [0.15, -0.01], [0.15, 0.06], [0.27, 0.06], [0.27, -0.02]];
function poserRigole(b, E, ligne, grille = true) {
  // ligne rééchantillonnée tous les 0,7 m environ
  const p = [];
  let acc = 0;
  for (let k = 0; k < ligne.length; k++) {
    if (k > 0) acc += Math.hypot(ligne[k][0] - ligne[k - 1][0], ligne[k][1] - ligne[k - 1][1]);
    if (k === 0 || k === ligne.length - 1 || acc >= 0.7) {
      const [x, z] = ligne[k];
      p.push([x, groundAt(x, z).y, z]);
      acc = 0;
    }
  }
  const n = p.length;
  if (n < 2) return;
  // dessus des pavés : groundAt + 0,07 (chemins/autotile.js DY.pierre)
  const base = 0.075;
  // repère en travers de chaque point
  const tr = p.map((q, i) => {
    const a = p[Math.max(0, i - 1)];
    const c = p[Math.min(n - 1, i + 1)];
    const l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
    return [(c[0] - a[0]) / l, (c[2] - a[2]) / l, Math.max(0, (a[1] - c[1]) / Math.max(0.3, l))];
  });
  const pt = (i, k) => {
    const [tx, tz] = tr[i];
    const [d, h] = PROFIL[k];
    return [p[i][0] - tz * d, p[i][1] + base + h, p[i][2] + tx * d];
  };
  const rnd = mulberry32(Math.round(p[0][0] * 31 + p[0][2] * 17));
  for (let i = 0; i < n - 1; i++) {
    const bord = ['#a9a196', '#9d958a', '#b3aa9c'][Math.floor(rnd() * 3)];
    for (let k = 0; k < PROFIL.length - 1; k++) {
      // normale du bord du profil (dans le plan en travers), tournée dans le monde
      const dd = PROFIL[k + 1][0] - PROFIL[k][0];
      const dh = PROFIL[k + 1][1] - PROFIL[k][1];
      const ll = Math.hypot(dd, dh) || 1;
      const nd = dh / ll;
      const nh = -dd / ll;
      const [tx, tz] = tr[i];
      const nor = [-tz * nd, nh, tx * nd];
      b.quad(pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1), nor, k === 3 ? '#6f6a62' : bord, 'pierre');
    }
  }
  // eau
  let dist = 0;
  const v0 = E.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const [tx, tz, pente] = tr[i];
    if (i > 0) dist += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]);
    const y = p[i][1] + base + 0.025;
    for (const s of [-1, 1]) {
      E.pos.push(p[i][0] - tz * 0.15 * s, y, p[i][2] + tx * 0.15 * s);
      E.uv.push(s < 0 ? 0 : 1, 0);
      E.flow.push(dist, pente);
    }
    if (i < n - 1) {
      const v = v0 + i * 2;
      E.idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  if (!grille) return;
  // grille d'égout au point bas : cadre de fonte, trou sombre, barreaux
  const f = p[n - 1];
  const g = p[n - 2];
  const yaw = Math.atan2(f[0] - g[0], f[2] - g[2]);
  const y = f[1] + base + 0.02;
  b.add(boiteGeo(), '#2b2927', { p: [f[0], y, f[2]], r: [0, yaw, 0], s: [0.56, 0.04, 0.56], mat: 'fer' });
  b.add(boiteGeo(), '#0d0c0b', { p: [f[0], y + 0.005, f[2]], r: [0, yaw, 0], s: [0.46, 0.04, 0.46] });
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  for (let k = -2; k <= 2; k++) {
    b.add(boiteGeo(), '#34312d', { p: [f[0] + cs * k * 0.085, y + 0.025, f[2] - sn * k * 0.085], r: [0, yaw, 0], s: [0.03, 0.02, 0.46], mat: 'fer' });
  }
}

// --- accumulateur de sommets --------------------------------------------------------------------------------

// même add() que render/builder.js Builder (p, r, s, tint, sway, mat, mousse en nombre), mais les sommets sont
// écrits tout de suite dans des tableaux : pas de milliers de petites géométries à fusionner (le lierre pose
// une pièce par feuille)
const NON_INDEXEES = new WeakMap();
const _m4 = new THREE.Matrix4();
const _n3 = new THREE.Matrix3();
const _q4 = new THREE.Quaternion();
const _e4 = new THREE.Euler();
const _v4 = new THREE.Vector3();
const _s4 = new THREE.Vector3();
const _c4 = new THREE.Color();
export class Cumul {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.tint = [];
    this.sway = [];
    this.mat = [];
    this.id = nextId();
  }

  get vide() {
    return this.pos.length === 0;
  }

  add(geo, color, opts = {}) {
    const { p = [0, 0, 0], r = [0, 0, 0], s = 1, tint = 1, sway = 0, mat = null, mousse = 0 } = opts;
    let src = NON_INDEXEES.get(geo);
    if (!src) {
      src = geo.index ? geo.toNonIndexed() : geo;
      if (!src.attributes.normal) src.computeVertexNormals();
      NON_INDEXEES.set(geo, src);
    }
    const sc = Array.isArray(s) ? s : [s, s, s];
    _e4.set(r[0], r[1], r[2]);
    _q4.setFromEuler(_e4);
    _m4.compose(_v4.set(p[0], p[1], p[2]), _q4, _s4.set(sc[0], sc[1], sc[2]));
    _n3.getNormalMatrix(_m4);
    const e = _m4.elements;
    const ne = _n3.elements;
    const P = src.attributes.position.array;
    const N = src.attributes.normal.array;
    _c4.set(color);
    const code = mat ? MATIERES[mat] + 0.9 * Math.min(1, Math.max(0, typeof mousse === 'number' ? mousse : 0)) : 0;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i];
      const y = P[i + 1];
      const z = P[i + 2];
      this.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = N[i];
      const b = N[i + 1];
      const c = N[i + 2];
      let nx = ne[0] * a + ne[3] * b + ne[6] * c;
      let ny = ne[1] * a + ne[4] * b + ne[7] * c;
      let nz = ne[2] * a + ne[5] * b + ne[8] * c;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      this.nor.push(nx, ny, nz);
      this.col.push(_c4.r, _c4.g, _c4.b);
      this.tint.push(tint);
      this.sway.push(sway);
      this.mat.push(code);
    }
    // une géométrie faite pour un seul appel (tige de lierre) n'est pas gardée
    if (src !== geo && !Object.values(GEO).includes(geo)) NON_INDEXEES.delete(geo);
    return this;
  }

  // quadrilatère a, b, c, d (sens trigonométrique vu de la normale), deux triangles
  quad(a, b, c, d, nor, color, mat = null) {
    _c4.set(color);
    const code = mat ? MATIERES[mat] : 0;
    for (const q of [a, b, c, a, c, d]) {
      this.pos.push(q[0], q[1], q[2]);
      this.nor.push(nor[0], nor[1], nor[2]);
      this.col.push(_c4.r, _c4.g, _c4.b);
      this.tint.push(1);
      this.sway.push(0);
      this.mat.push(code);
    }
  }

  // géométrie, positions relatives à (ox, oz)
  geometrie(ox = 0, oz = 0) {
    const n = this.pos.length / 3;
    const pos = new Float32Array(this.pos);
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] -= ox;
      pos[i + 2] -= oz;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n).fill(this.id), 1));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// --- moteur -------------------------------------------------------------------------------------------------

export class Habillage {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'habillage';
    game.scene?.add(this.group);
    this.releves = new Map(); // modèle → côtés (repère du modèle)
    this.carreaux = new Map(); // "cx,cz" → { items, meshes }
    this.signature = '';
    this.plan = null; // générateur du plan (relevés puis répartition)
    this.chantier = null;
    this.actif = true;
    this.tRevue = 0;
    this._mats = null;
  }

  materiaux() {
    if (!this._mats) {
      this._mats = {
        struct: toonMaterial({ ...MAT.struct, vitres: false }),
        fanions: toonMaterial({ vertexColors: true, aId: true, rim: 0.6, wind: 0.32, sway: true, side: THREE.DoubleSide }),
        eau: rigoleMaterial(),
      };
    }
    return this._mats;
  }

  // bâtiments posés (catalogue BAT-*) : { id, pose, vue }
  batiments() {
    const P = this.game.poses;
    if (!P?.vues) return [];
    const out = [];
    for (const p of P.poses) {
      if (!p.modele?.startsWith('BAT-')) continue;
      const v = P.vues.get(p.id);
      if (v?.obj) out.push({ id: p.id, pose: p, vue: v });
    }
    return out;
  }

  // cases de rue des chemins (styles pavés, cases de 1 m)
  casesRue() {
    const cases = new Set();
    const C = this.game.chemins;
    if (!C?.calques) return cases;
    for (const c of C.calques.values()) {
      if (c.taille !== 1 || !STYLES_RUE.has(c.style)) continue;
      for (const k of c.cases.keys()) cases.add(k);
    }
    return cases;
  }

  // plan : relève les modèles qui manquent, pose le décor de chaque bâtiment, trace cordes et rigoles,
  // répartit le tout en carreaux (générateur : quelques millisecondes par étape)
  *planifier() {
    const bats = this.batiments();
    for (const b of bats) {
      const id = b.pose.modele;
      if (this.releves.has(id)) continue;
      const it = releverFacades(b.vue.obj);
      let r = it.next();
      while (!r.done) {
        yield;
        r = it.next();
      }
      this.releves.set(id, r.value);
    }
    const items = [];
    const placer = (x, z, item) => items.push({ ...item, cx: Math.floor(x / CARREAU), cz: Math.floor(z / CARREAU) });
    const posees = [];
    for (const b of bats) {
      const cotes = (this.releves.get(b.pose.modele) || []).map((c) => (c ? coteDansLeMonde(c, b.pose) : null));
      posees.push({ id: b.id, cotes, box: b.vue.box });
      placer(b.pose.x, b.pose.z, { genre: 'bat', id: b.id, cotes });
    }
    yield;
    // cordes : au-dessus du vide (dans aucun bâtiment, les deux qu'elle relie compris)
    // (boîtes réduites d'un mètre : avant-toits et balcons débordent au-dessus de la rue)
    const libre = (x, z) => !posees.some(({ box }) => box && x > box.min.x + 1 && x < box.max.x - 1 && z > box.min.z + 1 && z < box.max.z - 1);
    for (const c of tracerCordes(posees, { libre })) placer((c.a[0] + c.b[0]) / 2, (c.a[2] + c.b[2]) / 2, { genre: 'corde', corde: c });
    yield;
    const lignes = yield* tracerRigolesPas(this.casesRue());
    for (let l of lignes) {
      // l'eau descend : la ligne part du bout le plus haut
      const [xa, za] = l[0];
      const [xb, zb] = l[l.length - 1];
      if (groundAt(xa, za).y < groundAt(xb, zb).y) l = [...l].reverse();
      // une longue rigole se coupe en morceaux de 40 points (qui se recouvrent d'un point), chacun dans son carreau
      for (let k = 0; k < l.length - 1; k += 40) {
        const m = l.slice(k, Math.min(l.length, k + 41));
        if (m.length >= 2) placer(m[0][0], m[0][1], { genre: 'rigole', ligne: m, fin: k + 41 >= l.length });
      }
    }
    this.repartir(items);
  }

  repartir(items) {
    for (const c of this.carreaux.values()) this.jeter(c);
    this.carreaux.clear();
    this.chantier = null;
    for (const it of items) {
      const k = `${it.cx},${it.cz}`;
      let c = this.carreaux.get(k);
      if (!c) this.carreaux.set(k, (c = { k, cx: it.cx, cz: it.cz, items: [], meshes: null }));
      c.items.push(it);
    }
  }

  // construction d'un carreau (générateur : une étape par côté de bâtiment, corde ou rigole)
  *batir(c) {
    const ox = (c.cx + 0.5) * CARREAU;
    const oz = (c.cz + 0.5) * CARREAU;
    const b = new Cumul();
    const F = { pos: [], nor: [], col: [], sway: [] };
    const E = { pos: [], uv: [], flow: [], idx: [] };
    for (const it of c.items) {
      if (it.genre === 'bat') {
        const rnd = mulberry32(hashString(it.id));
        const avecLierre = rnd() < HABILLAGE.lierre;
        const ordre = it.cotes.map((m, i) => i).sort((p, q) => mulberry32(hashString(`${it.id}${p}`))() - mulberry32(hashString(`${it.id}${q}`))());
        let lierres = 0;
        for (const i of ordre) {
          const m = it.cotes[i];
          if (!m) continue;
          if (avecLierre && lierres < 2 && (lierres === 0 || rnd() < 0.25)) {
            if (poserLierre(b, m, rnd, hashString(`${it.id}:${i}`))) lierres++;
          }
          poserFleurs(b, m, rnd);
          yield;
        }
      } else if (it.genre === 'corde') {
        poserCorde(F, it.corde, ox, oz);
        poserCrochets(b, it.corde);
        yield;
      } else if (it.genre === 'rigole') {
        poserRigole(b, E, it.ligne, it.fin);
        yield;
      }
    }
    const meshes = [];
    if (!b.vide) {
      const m = new THREE.Mesh(b.geometrie(ox, oz), this.materiaux().struct);
      m.name = 'habillage';
      meshes.push(m);
    }
    yield;
    if (F.pos.length) {
      const g = new THREE.BufferGeometry();
      const n = F.pos.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(F.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(F.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(F.col, 3));
      g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n).fill(nextId()), 1));
      g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
      g.setAttribute('aSway', new THREE.Float32BufferAttribute(F.sway, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.materiaux().fanions);
      m.name = 'fanions';
      meshes.push(m);
    }
    if (E.pos.length) {
      const g = new THREE.BufferGeometry();
      for (let q = 0; q < E.pos.length; q += 3) {
        E.pos[q] -= ox;
        E.pos[q + 2] -= oz;
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(E.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(E.uv, 2));
      g.setAttribute('aFlow', new THREE.Float32BufferAttribute(E.flow, 2));
      g.setIndex(E.idx);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.materiaux().eau);
      m.name = 'rigoles';
      m.renderOrder = 2;
      meshes.push(m);
    }
    for (const m of meshes) {
      m.position.set(ox, 0, oz);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
    }
    return meshes;
  }

  jeter(c) {
    if (this.chantier?.c === c) this.chantier = null;
    if (!c.meshes) return;
    for (const m of c.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    c.meshes = null;
  }

  // bâtiments et rues : le décor se refait quand ils changent (mode Création)
  signatureMonde() {
    const bats = this.batiments();
    let s = bats.length;
    for (const b of bats) s = (s * 31 + Math.round(b.pose.x * 10) * 7 + Math.round(b.pose.z * 10) * 13 + Math.round((b.pose.rot || 0) * 100)) % 1e9;
    let rues = 0;
    for (const c of this.game.chemins?.calques?.values() || []) rues += c.cases.size;
    return `${bats.length}|${s}|${rues}`;
  }

  // tout de suite (tests, outils) : plan et carreaux à moins de rayon m de focus
  construireTout(focus) {
    this.signature = this.signatureMonde();
    const it = this.planifier();
    while (!it.next().done);
    for (const c of this.carreaux.values()) {
      if (focus && Math.hypot((c.cx + 0.5) * CARREAU - focus.x, (c.cz + 0.5) * CARREAU - focus.z) > HABILLAGE.rayon + CARREAU) continue;
      const g = this.batir(c);
      let r = g.next();
      while (!r.done) r = g.next();
      c.meshes = r.value;
      for (const m of r.value) this.group.add(m);
    }
  }

  update(dt, focus) {
    if (!focus) return;
    this.group.visible = this.actif;
    if (!this.actif) return;
    const t0 = performance.now();
    const budget = HABILLAGE.budgetMs;
    this.tRevue -= dt;
    if (this.tRevue <= 0) {
      this.tRevue = 1;
      const sig = this.signatureMonde();
      if (sig !== this.signature && !this.game.creation?.actif) {
        this.signature = sig;
        this.plan = this.planifier();
      }
    }
    if (this.plan) {
      while (performance.now() - t0 < budget) {
        if (this.plan.next().done) {
          this.plan = null;
          break;
        }
      }
      return;
    }
    if (!this.chantier) {
      // carreaux : montrés ou cachés selon la distance, jetés loin ; le plus proche manquant se bâtit
      let best = null;
      let bd = Infinity;
      const voir = HABILLAGE.rayon + CARREAU * 0.7;
      for (const c of this.carreaux.values()) {
        const d = Math.hypot((c.cx + 0.5) * CARREAU - focus.x, (c.cz + 0.5) * CARREAU - focus.z);
        if (c.meshes) {
          if (d > voir + 60) this.jeter(c);
          else for (const m of c.meshes) m.visible = d < voir;
        } else if (d < voir && d < bd) {
          bd = d;
          best = c;
        }
      }
      if (best) this.chantier = { c: best, it: this.batir(best) };
    }
    const ch = this.chantier;
    if (!ch) return;
    while (performance.now() - t0 < budget) {
      const r = ch.it.next();
      if (r.done) {
        ch.c.meshes = r.value;
        for (const m of r.value) this.group.add(m);
        this.chantier = null;
        break;
      }
    }
  }
}
