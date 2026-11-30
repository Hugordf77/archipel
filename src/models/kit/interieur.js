// Intérieur visitable d'un bâtiment : géométrie de la salle du rez-de-chaussée (données de salle et
// physique : kit/salle.js), perçage de la porte dans le volume du mur, vantail mobile.
//
// Habillage (vraie géométrie, aux couleurs du bâtiment) : plancher de lames décalées, murs enduits percés
// des baies, embrasures qui montrent l'épaisseur du mur (porte et fenêtres), plinthe et cimaise, poteaux
// d'angle, tablettes de fenêtre, plafond à solives sur une poutre maîtresse.
//
// Les repères des faces personnalisées (gameplay/faces.js : rang du maillage, triangle) restent valides :
// l'intérieur et le vantail vont dans des maillages à part, placés après ceux du bâtiment ; dans le
// maillage du bâtiment, ce qui disparaît est replié en triangles nuls (replier) et le pan de mur percé
// garde ses triangles d'origine en tête, le reste allant en fin de maillage (percer).
import * as THREE from 'three';
import { Builder } from '../../render/builder.js';
import { nextId } from '../../core/globals.js';
import { tris, prisme, rect } from '../batiments/navire-coque/forme.js';

const T0 = { tint: 0 };
export const COULEURS = {
  enduit: '#efdcb8',
  bois: '#a96b40',
  boisF: '#8f5836',
  plancher: ['#c9935f', '#bf8857', '#d29c68', '#c48d5a'],
  plafond: '#ead5ae',
  seuil: '#9a6a48',
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// repère d'un mur : (u le long du mur, v hauteur, d le long de la normale) → (x, y, z)
const P3 = (cote, u, v, d) => (cote === 'S' || cote === 'N' ? V(u, v, d) : V(d, v, u));
const NORMALE = { S: V(0, 0, -1), N: V(0, 0, 1), E: V(-1, 0, 0), O: V(1, 0, 0) }; // vers l'intérieur
const AXE_U = { S: V(1, 0, 0), N: V(1, 0, 0), E: V(0, 0, 1), O: V(0, 0, 1) };
const faceInt = (S, cote) => ({ S: S.z1, N: S.z0, E: S.x1, O: S.x0 })[cote];
const etendue = (S, cote) => (cote === 'S' || cote === 'N' ? [S.x0, S.x1] : [S.z0, S.z1]);

// contour d'une baie [[u, v]…] dans le sens trigonométrique (u croissant en bas) ; arc : demi-cercle
export function contourBaie(b, seg = 8) {
  const r = b.w / 2;
  const pts = [[b.u - r, b.v0], [b.u + r, b.v0]];
  if (b.arc) for (let i = 0; i <= seg; i++) pts.push([b.u + r * Math.cos((i / seg) * Math.PI), b.v1 + r * Math.sin((i / seg) * Math.PI)]);
  else pts.push([b.u + r, b.v1], [b.u - r, b.v1]);
  return pts;
}

// triangles [[A, B, C]…] (Vector2 u, v) d'un rectangle [u0, u1] × [v0, v1] percé des baies (encoche si la
// baie part du bas)
function panPerce(u0, u1, v0, v1, baies) {
  const bas = [[u0, v0]];
  const trous = [];
  for (const b of [...baies].sort((p, q) => p.u - q.u)) {
    const c = contourBaie(b);
    if (b.v0 <= v0 + 0.01) {
      // encoche : on remonte le jambage gauche, on suit l'arc ou le linteau, on redescend le droit
      const haut = c.slice(2).reverse(); // de gauche à droite
      bas.push([b.u - b.w / 2, v0], ...haut, [b.u + b.w / 2, v0]);
    } else trous.push(c.map(([u, v]) => new THREE.Vector2(u, v)));
  }
  const contour = [...bas, [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => new THREE.Vector2(u, v));
  const tout = [...contour, ...trous.flat()];
  return THREE.ShapeUtils.triangulateShape(contour, trous).map((f) => f.map((i) => tout[i]));
}

// pièce prismatique dans le repère d'un mur : centre (u, v, d), tailles (lu, lv, ld)
function boiteMur(b, col, cote, u, v, d, lu, lv, ld, id) {
  const [wx, wz] = cote === 'S' || cote === 'N' ? [lu, ld] : [ld, lu];
  const c = P3(cote, u, v, d);
  b.add(prisme(rect(wx, wz), lv), col, { p: [c.x, c.y, c.z], id, ...T0 });
}
// intervalles de [a, b] hors des baies qui coupent la hauteur v
function libres(a, b, baies, v) {
  let out = [[a, b]];
  for (const q of baies) {
    const haut = q.v1 + (q.arc ? q.w / 2 : 0);
    if (v < q.v0 - 0.02 || v > haut + 0.02) continue;
    const [c0, c1] = [q.u - q.w / 2 - 0.04, q.u + q.w / 2 + 0.04];
    out = out.flatMap(([x0, x1]) => [[x0, Math.min(x1, c0)], [Math.max(x0, c1), x1]]).filter(([x0, x1]) => x1 - x0 > 0.05);
  }
  return out;
}

// --- la salle ------------------------------------------------------------------------------------------
// S : données de salle (kit/salle.js) ; c : couleurs (COULEURS par défaut) ; rnd : aléa du bâtiment
export function salle(S, c = {}, rnd = Math.random) {
  const C = { ...COULEURS, ...c };
  const b = new Builder();
  const ID = { mur: b.defaultId, bois: nextId(), boisF: nextId(), lames: [nextId(), nextId()], plafond: nextId(), seuil: nextId() };
  const { x0, x1, z0, z1, y0, y1 } = S;
  const haut = V(0, 1, 0);

  // plancher : lames de 0,3 m le long de X, joints décalés d'un rang à l'autre, contours alternés
  const nr = Math.max(1, Math.round((z1 - z0) / 0.3));
  for (let i = 0; i < nr; i++) {
    const za = z0 + ((z1 - z0) * i) / nr;
    const zb = z0 + ((z1 - z0) * (i + 1)) / nr;
    const joint = x0 + (x1 - x0) * (0.25 + ((i * 0.37) % 0.5));
    [[x0, joint], [joint, x1]].forEach(([xa, xb], j) => {
      b.add(tris([[V(xa, y0, za), V(xb, y0, za), V(xb, y0, zb), haut], [V(xa, y0, za), V(xb, y0, zb), V(xa, y0, zb), haut]]), C.plancher[Math.floor(rnd() * C.plancher.length)], { id: ID.lames[(i + j) % 2], ...T0 });
    });
  }

  // murs enduits percés des baies, embrasures, plinthe, cimaise, tablettes et linteaux
  for (const cote of ['S', 'N', 'E', 'O']) {
    const [u0, u1] = etendue(S, cote);
    const di = faceInt(S, cote);
    const de = S.ext[cote];
    const s = Math.sign(de - di); // vers le dehors, le long de la normale du mur
    const baies = S.baies.filter((q) => q.cote === cote);
    const n = NORMALE[cote];
    b.add(tris(panPerce(u0, u1, y0, y1, baies).map(([A, B, D]) => [P3(cote, A.x, A.y, di), P3(cote, B.x, B.y, di), P3(cote, D.x, D.y, di), n])), C.enduit, { id: ID.mur, ...T0 });
    const au = AXE_U[cote];
    for (const q of baies) {
      // embrasure : jambages, linteau ou arc, appui ; du nu intérieur au nu extérieur du mur
      const ua = q.u - q.w / 2;
      const ub = q.u + q.w / 2;
      const E = [];
      const quad = (pa, pb, nn) => {
        const [A0, A1, B1, B0] = [P3(cote, pa[0], pa[1], di), P3(cote, pa[0], pa[1], de), P3(cote, pb[0], pb[1], de), P3(cote, pb[0], pb[1], di)];
        E.push([A0, A1, B1, nn], [A0, B1, B0, nn]);
      };
      quad([ua, q.v0], [ua, q.v1], au.clone());
      quad([ub, q.v0], [ub, q.v1], au.clone().negate());
      if (q.arc) {
        const pts = contourBaie(q).slice(2);
        for (let i = 0; i + 1 < pts.length; i++) {
          const [pa, pb] = [pts[i], pts[i + 1]];
          quad(pa, pb, au.clone().multiplyScalar(q.u - (pa[0] + pb[0]) / 2).add(V(0, q.v1 - (pa[1] + pb[1]) / 2, 0)));
        }
      } else quad([ua, q.v1], [ub, q.v1], V(0, -1, 0));
      if (!q.porte) quad([ua, q.v0], [ub, q.v0], V(0, 1, 0));
      b.add(tris(E), C.enduit, { id: ID.mur, ...T0 });
      // vitre vue du dedans (q.vitre : sa couleur), juste devant la vitre du bâtiment
      if (q.vitre) {
        const d = de - s * 0.008;
        const [A, B, D, F] = [P3(cote, ua, q.v0, d), P3(cote, ub, q.v0, d), P3(cote, ub, q.v1, d), P3(cote, ua, q.v1, d)];
        b.add(tris([[A, B, D, n], [A, D, F, n]]), q.vitre, { id: ID.seuil, ...T0 });
      }
      if (q.porte) {
        // seuil de bois dans l'épaisseur du mur
        boiteMur(b, C.seuil, cote, q.u, y0 + 0.012, (di + de) / 2, q.w, 0.024, Math.abs(de - di), ID.seuil);
      } else {
        // tablette sous la fenêtre, linteau de bois au-dessus
        boiteMur(b, C.bois, cote, q.u, q.v0 - 0.025, di - s * 0.05, q.w + 0.16, 0.05, 0.12, ID.bois);
        if (!q.arc) boiteMur(b, C.boisF, cote, q.u, q.v1 + 0.06, di - s * 0.025, q.w + 0.2, 0.1, 0.05, ID.boisF);
      }
    }
    // plinthe et cimaise, coupées par les baies
    for (const [va, h, ep, col, id] of [[y0 + 0.06, 0.12, 0.03, C.boisF, ID.boisF], [y0 + 0.95, 0.06, 0.035, C.bois, ID.bois]]) {
      for (const [a, z] of libres(u0 + 0.09, u1 - 0.09, baies, va)) boiteMur(b, col, cote, (a + z) / 2, va, di - s * (ep / 2), z - a, h, ep, id);
    }
  }

  // poteaux d'angle
  for (const x of [x0, x1]) for (const z of [z0, z1]) b.add(prisme(rect(0.18, 0.18), y1 - y0), C.boisF, { p: [x, (y0 + y1) / 2, z], id: ID.boisF, ...T0 });

  // plafond : enduit, solives le long du petit côté, poutre maîtresse le long du grand
  const bas = V(0, -1, 0);
  b.add(tris([[V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), bas], [V(x0, y1, z0), V(x1, y1, z1), V(x0, y1, z1), bas]]), C.plafond, { id: ID.plafond, ...T0 });
  const long = x1 - x0 >= z1 - z0;
  const [a0, a1, c0, c1] = long ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  const ns = Math.max(2, Math.round((a1 - a0) / 0.85));
  for (let i = 1; i < ns; i++) {
    const a = a0 + ((a1 - a0) * i) / ns;
    const [w, d] = long ? [0.12, c1 - c0] : [c1 - c0, 0.12];
    b.add(prisme(rect(w, d), 0.14), C.bois, { p: long ? [a, y1 - 0.07, (c0 + c1) / 2] : [(c0 + c1) / 2, y1 - 0.07, a], id: ID.bois, ...T0 });
  }
  const [w, d] = long ? [a1 - a0, 0.22] : [0.22, a1 - a0];
  b.add(prisme(rect(w, d), 0.2), C.boisF, { p: long ? [(a0 + a1) / 2, y1 - 0.24, (c0 + c1) / 2] : [(c0 + c1) / 2, y1 - 0.24, (a0 + a1) / 2], id: ID.boisF, ...T0 });
  return b;
}

// --- dans le maillage du bâtiment ----------------------------------------------------------------------
// replie les pièces [i0, i1) d'un Builder en triangles nuls (le nombre et l'ordre des triangles restent)
export function replier(builder, i0, i1 = builder.parts.length) {
  for (let k = i0; k < i1; k++) {
    const P = builder.parts[k].attributes.position;
    for (let i = 1; i < P.count; i++) P.setXYZ(i, P.getX(0), P.getY(0), P.getZ(0));
  }
}

// perce les baies de porte du côté cote de S dans la pièce k du Builder (un volume dont une face plane est
// sur le nu extérieur du mur) : les triangles de cette face sont remplacés par le pan percé ; les premiers
// prennent leur place, le reste est ajouté en fin de Builder (à appeler après toutes les autres pièces).
// Rend le nombre de triangles du pan percé.
export function percer(builder, k, S, cote) {
  const g = builder.parts[k];
  const P = g.attributes.position;
  const de = S.ext[cote];
  const sortant = NORMALE[cote].clone().negate();
  const dOf = (i) => (cote === 'S' || cote === 'N' ? P.getZ(i) : P.getX(i));
  const uOf = (i) => (cote === 'S' || cote === 'N' ? P.getX(i) : P.getZ(i));
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const D = new THREE.Vector3();
  const places = [];
  let [umin, umax, vmin, vmax] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let t = 0; t < P.count / 3; t++) {
    if (![0, 1, 2].every((j) => Math.abs(dOf(t * 3 + j) - de) < 2e-3)) continue;
    A.fromBufferAttribute(P, t * 3);
    B.fromBufferAttribute(P, t * 3 + 1).sub(A);
    D.fromBufferAttribute(P, t * 3 + 2).sub(A);
    if (B.cross(D).dot(sortant) <= 0) continue;
    places.push(t);
    for (let j = 0; j < 3; j++) {
      umin = Math.min(umin, uOf(t * 3 + j));
      umax = Math.max(umax, uOf(t * 3 + j));
      vmin = Math.min(vmin, P.getY(t * 3 + j));
      vmax = Math.max(vmax, P.getY(t * 3 + j));
    }
  }
  if (!places.length) throw new Error(`percer : aucune face sur le nu ${cote} (${de})`);
  const baies = S.baies.filter((q) => q.porte && q.cote === cote);
  const neuf = tris(panPerce(umin, umax, vmin, vmax, baies).map(([a, b, d]) => [P3(cote, a.x, a.y, de), P3(cote, b.x, b.y, de), P3(cote, d.x, d.y, de), sortant]));
  const NP = neuf.attributes.position;
  const NN = neuf.attributes.normal;
  const n = NP.count / 3;
  if (n < places.length) throw new Error('percer : moins de triangles que la face d’origine');
  for (let i = 0; i < places.length; i++) {
    for (let j = 0; j < 3; j++) {
      P.setXYZ(places[i] * 3 + j, NP.getX(i * 3 + j), NP.getY(i * 3 + j), NP.getZ(i * 3 + j));
      g.attributes.normal.setXYZ(places[i] * 3 + j, NN.getX(i * 3 + j), NN.getY(i * 3 + j), NN.getZ(i * 3 + j));
    }
  }
  // le reste, en fin de Builder, avec les attributs de la face d'origine
  const m = (n - places.length) * 3;
  if (!m) return n;
  const t0 = places[0] * 3;
  const reste = new THREE.BufferGeometry();
  reste.setAttribute('position', new THREE.BufferAttribute(NP.array.slice(places.length * 9), 3));
  reste.setAttribute('normal', new THREE.BufferAttribute(NN.array.slice(places.length * 9), 3));
  for (const [nom, k2] of [['color', 3], ['aId', 1], ['aTint', 1], ['aSway', 1]]) {
    const src = g.attributes[nom];
    const arr = new Float32Array(m * k2);
    for (let i = 0; i < m; i++) for (let j = 0; j < k2; j++) arr[i * k2 + j] = src.array[t0 * k2 + j];
    reste.setAttribute(nom, new THREE.BufferAttribute(arr, k2));
  }
  builder.parts.push(reste);
  return n;
}

// vantail mobile : géométrie d'un Builder dessinée en place (repère du modèle), ramenée autour du gond
export function vantail(builder, gond) {
  const geo = builder.build();
  geo.translate(-gond[0], -gond[1], -gond[2]);
  return geo;
}

// --- vitres : pièce simulée derrière le verre --------------------------------------------------------
// Marque (aTint −1) les triangles d'un verre du bâtiment (couleur de sommet d'une des couleurs données)
// assez grands (aire ≥ aire, m² : les lanternes restent des lanternes), verticaux et tournés vers le
// dehors (normale qui s'éloigne de l'axe du bâtiment : le dos d'une vitre, vu de l'intérieur visitable,
// reste du verre). Le shader des lieux (MAT.struct, MAT.structGlow : vitres, render/shaders/materials.js)
// y dessine une pièce. À appeler une fois toutes les vitres posées ; le nombre et l'ordre des triangles ne
// changent pas (repères des faces gardés).
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
export function marquerVitres(builders, couleurs, { aire = 0.04 } = {}) {
  const cs = couleurs.map((c) => new THREE.Color(c));
  let n = 0;
  for (const bld of builders) {
    for (const g of bld.parts) {
      const P = g.attributes.position;
      const C = g.attributes.color;
      const T = g.attributes.aTint;
      if (!C || !T) continue;
      for (let i = 0; i + 2 < P.count; i += 3) {
        if (!cs.some((c) => Math.abs(C.getX(i) - c.r) + Math.abs(C.getY(i) - c.g) + Math.abs(C.getZ(i) - c.b) < 0.02)) continue;
        _a.fromBufferAttribute(P, i);
        _b.fromBufferAttribute(P, i + 1).sub(_a);
        _c.fromBufferAttribute(P, i + 2).sub(_a);
        const nn = _b.cross(_c);
        const l = nn.length();
        if (l / 2 < aire) continue;
        nn.divideScalar(l);
        if (Math.abs(nn.y) > 0.3) continue;
        const cx = _a.x + (_c.x + P.getX(i + 1) - _a.x) / 3;
        const cz = _a.z + (_c.z + P.getZ(i + 1) - _a.z) / 3;
        if (nn.x * cx + nn.z * cz <= 0) continue;
        for (let j = 0; j < 3; j++) T.setX(i + j, -1);
        n++;
      }
    }
  }
  return n;
}
