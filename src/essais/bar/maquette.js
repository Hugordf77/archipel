// La structure du bar : une géométrie par matière, et à part ce qui ne porte pas d'ombre (murs, toit). Sans matières : toute blanche.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { COTES, inclines, pignons, SOL } from './plan.js';
import { deplier, LAMBRIS } from './matieres.js';

const pave = (b) => new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0).translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);

// prisme : contour [[z, y], …] tendu de x0 à x1
function prisme(contour, x0, x1) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(contour.map(([z, y]) => new THREE.Vector2(z, y))), { depth: x1 - x0, bevelEnabled: false });
  // extrusion le long de z, forme dans (x, y) → x du monde le long de l'extrusion, z du monde pour l'abscisse de la forme
  return g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
}

const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const long = (b) => [[b.x1 - b.x0, X], [b.y1 - b.y0, Y], [b.z1 - b.z0, Z]].sort((p, q) => q[0] - p[0])[0][1];
// matière et sens du fil de chaque pièce ; les murs sont traités à part (lambris en bas, enduit en haut)
const HABITS = {
  sol: ['plancher', X], coin: ['plancher', X], mezzanine: ['plancher', X], escalier: ['plancher', X], perron: ['plancher', X],
  plafond: ['lambris', X], toit: ['lambris', Z],
};
const S = COTES.salle;
// face d'un mur extérieur tournée vers la salle
const dedans = (x, z, nx, nz) => (Math.abs(nx) > 0.5 ? Math.abs(x) <= S.x1 + 1e-3 && Math.sign(nx) === -Math.sign(x) : Math.abs(nz) > 0.5 && Math.abs(z) <= S.z1 + 1e-3 && Math.sign(nz) === -Math.sign(z));

// triangles d'une géométrie sans index répartis selon garde(x, y, z, nx, nz) → nom de matière
function trier(g, choisir) {
  const { position: P, normal: N } = g.attributes;
  const parts = {};
  for (let i = 0; i < P.count; i += 3) {
    const nom = choisir((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3, N.getX(i), N.getZ(i));
    const q = (parts[nom] ??= { p: [], n: [] });
    for (let k = i; k < i + 3; k++) {
      q.p.push(P.getX(k), P.getY(k), P.getZ(k));
      q.n.push(N.getX(k), N.getY(k), N.getZ(k));
    }
  }
  return Object.entries(parts).map(([nom, { p, n }]) => [nom, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))]);
}

export function croisillons() {
  const { mur: ep, fenetres } = COTES;
  const l = [];
  for (const f of Object.values(fenetres)) {
    const enX = f.mur === 'nord' || f.mur === 'sud'; // le long du mur
    const nu = { nord: S.z0 - ep / 2, sud: S.z1 + ep / 2, ouest: S.x0 - ep / 2, est: S.x1 + ep / 2 }[f.mur];
    const [a0, y0] = [f.a - f.l / 2, SOL + f.allege];
    const [n, m] = [f.l, f.h].map((d) => Math.max(2, Math.floor(d / 0.42 + 0.5)));
    const barre = (u0, u1, y, y1) => l.push(enX ? { x0: u0, x1: u1, y0: y, y1, z0: nu - 0.025, z1: nu + 0.025 } : { x0: nu - 0.025, x1: nu + 0.025, y0: y, y1, z0: u0, z1: u1 });
    for (let k = 0; k <= n; k++) {
      const e = k % n ? 0.017 : 0.045;
      const u = a0 + (f.l * k) / n;
      barre(Math.max(a0, u - e), Math.min(a0 + f.l, u + e), y0, y0 + f.h);
    }
    for (let k = 0; k <= m; k++) {
      const e = k % m ? 0.017 : 0.045;
      const y = y0 + (f.h * k) / m;
      barre(a0, a0 + f.l, Math.max(y0, y - e), Math.min(y0 + f.h, y + e));
    }
  }
  return l;
}

// matiere : le matériau blanc ; bois : celles de matieres.js, ou null
export function construireMaquette(volumes, matiere, bois = null) {
  const groupe = new THREE.Group();
  groupe.name = 'bar';
  const lots = {};
  let graine = 0;
  const ranger = (g, ombre, nom, fil) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    if (bois) deplier(n, nom, fil, nom === 'poutre' ? graine++ : 0);
    (lots[`${bois ? nom : 'blanc'}-${ombre === false ? 'clair' : 'ombre'}`] ??= []).push(n);
  };
  const h = SOL + LAMBRIS;
  for (const b of volumes) {
    if (b.invisible) continue;
    if (bois && (b.piece === 'mur' || b.piece === 'cloison')) {
      // coupé au haut du lambris ; dehors, l'enduit descend jusqu'en bas
      const coupes = b.y0 < h - 1e-6 && b.y1 > h + 1e-6 ? [{ ...b, y1: h }, { ...b, y0: h }] : [b];
      for (const c of coupes) {
        const bas = c.y1 <= h + 1e-6;
        for (const [nom, g] of trier(pave(c).toNonIndexed(), (x, y, z, nx, nz) => (bas && (b.piece === 'cloison' || dedans(x, z, nx, nz)) ? 'lambris' : 'enduit'))) ranger(g, b.ombre, nom, Y);
      }
    } else ranger(pave(b), b.ombre, ...(HABITS[b.piece] ?? ['poutre', long(b)]));
  }
  // croisillons des fenêtres, avec les matières seulement : ils découpent les taches de soleil et les reflets
  if (bois) for (const c of croisillons()) ranger(pave(c), undefined, 'poutre', long(c));
  for (const i of inclines()) {
    const [[ya, za], [yb, zb]] = [i.a, i.b];
    const pente = new THREE.Vector3(0, yb - ya, zb - za);
    const fil = pente.length() > i.x1 - i.x0 ? pente.normalize() : X;
    ranger(prisme([[za, ya], [zb, yb], [zb, yb + i.e], [za, ya + i.e]], i.x0, i.x1), i.ombre, i.piece === 'toit' ? 'lambris' : 'poutre', i.piece === 'toit' ? pente.normalize() : fil);
  }
  for (const p of pignons()) ranger(prisme([[p.zb0, p.y0], [p.zb1, p.y0], [p.zb1, p.yb], [p.zm, p.ym], [p.zb0, p.yb]], p.x0, p.x1), false, 'enduit', Y);
  for (const [cle, l] of Object.entries(lots)) {
    const [nom, ombre] = cle.split('-');
    const m = new THREE.Mesh(mergeGeometries(l), bois?.[nom] ?? matiere);
    m.name = `bar-${cle}`;
    if (ombre === 'ombre') m.layers.enable(LAYER_SHADOW);
    m.matrixAutoUpdate = false;
    groupe.add(m);
  }
  return groupe;
}
