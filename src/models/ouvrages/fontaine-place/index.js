// Fontaine de la place (STR-029) : bassin octogonal de pierre sur une marche, margelle moulurée, huit
// panneaux à rosette de pierre rose sur les faces, quatre pommes de pin aux angles ; au centre, un pied
// tourné à quatre mascarons dont les becs de laiton crachent un filet d'eau dans le bassin ; grande vasque
// au bord festonné qui déborde en six filets (un par feston) ; fût à bague, petite coupe festonnée qui
// déborde de même dans la grande, épi en bouton et jet d'eau.
// Eau animée (fiche : catalogue et poses du mode Création) : l'écume descend le long des seize filets
// (couleurs des sommets), des rides s'élargissent sur les trois plans d'eau et s'y fondent, le jet pulse,
// des gouttes en jaillissent et retombent dans la coupe. L'élément de lieu seul (îles générées, mesures de
// physique) garde une eau immobile et une couronne de gouttes qui tourne (anim du contrat des lieux).
// Eau peinte en bleu clair, écume blanche ; aucun noir. Repère : pied à l'origine, face vers +Z ; cotes
// dans physique.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { materiaux } from '../../kit/assemble.js';
import physique, { BASSIN, VASQUE, COUPE, EPI } from './physique.js';

// --- palette : douce et chaude, aucun noir ------------------------------------------------------------
const PIERRE = '#e3d8c6';
const PIERRE_F = '#c4b49b';
const PIERRE_ROSE = '#e7c3b3';
const LAITON = '#d8b06a';
const EAU = '#8fd3e8';
const EAU_C = '#bfe9f4';
const ECUME = '#f0fbff';

// profil tourné à facettes franches (normales par face) : le bassin octogonal
function plat(pts, s) {
  const g = G.lathe(pts, s).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
// bord festonné : au-dessus de y0, le rayon ondule en n lobes (amplitude amp), lobes vers φ = 2πk/n
// (φ = atan2(x, z), comme les profils tournés de Three)
function festonner(geo, y0, n, amp) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (y <= y0) continue;
    const w = Math.min(1, (y - y0) / 0.06);
    const f = 1 + amp * w * Math.cos(n * Math.atan2(x, z));
    p.setXYZ(i, x * f, y, z * f);
  }
  geo.computeVertexNormals();
  return geo;
}
// filet d'eau : tube le long d'une courbe de Bézier (points [x, y, z]), n troncons, section à 4 pans
const RADIAL = 4;
const filet = (a, c, b, r, n = 5) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...c), new THREE.Vector3(...b)), n, r, RADIAL, false);
// rosette : petit profil tourné bombé vers +Z
const rosette = (r) => G.lathe([[0, r * 0.7], [r * 0.6, r * 0.55], [r, 0.0]], 6).rotateX(Math.PI / 2);
const dir = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
const RF = VASQUE.r + 0.17; // les filets de la grande vasque tombent à ce rayon dans le bassin

// les seize filets [départ, contrôle, arrivée, rayon] : quatre becs, six festons de la vasque, six de la coupe
function filets() {
  const { eau } = BASSIN;
  const [V, C] = [VASQUE, COUPE];
  const out = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    out.push([dir(a, 0.4, 0.86), dir(a, 0.75, 0.9), dir(a, 0.98, eau + 0.01), 0.025]);
  }
  for (let k = 0; k < V.festons; k++) {
    const a = (k * 2 * Math.PI) / V.festons;
    out.push([dir(a, V.r + 0.02, V.bord), dir(a, RF + 0.02, V.bord - 0.15), dir(a, RF, eau + 0.01), 0.032]);
  }
  for (let k = 0; k < C.festons; k++) {
    const a = (k * 2 * Math.PI) / C.festons;
    out.push([dir(a, C.r + 0.02, C.bord), dir(a, C.r + 0.14, C.bord - 0.08), dir(a, C.r + 0.16, V.bord - 0.02), 0.026]);
  }
  return out;
}
// jet : profil tourné depuis son pied (posé à JET_Y)
const JET_Y = EPI.haut - 0.03;
const jet = () => G.lathe([[0.03, 0], [0.05, 0.13], [0.09, EPI.jet - 0.1 - JET_Y], [0.06, EPI.jet - 0.03 - JET_Y], [0, EPI.jet - JET_Y]], 10);

export function fontainePlace(p = {}) {
  const b = new Builder();
  const { R, ri, haut, eau, marche, hm } = BASSIN;
  const OCT = { r: [0, Math.PI / 8, 0] }; // faces de l'octogone vers ±X, ±Z et les diagonales
  // plans d'eau : identifiant de contour donné par la fiche (eau animée), partagé avec les rides
  const ID_EAU = p.idEau ? { id: p.idEau } : {};

  // --- marche et bassin octogonal ------------------------------------------------------------------
  b.add(plat([[R - 0.1, hm], [marche - 0.06, hm], [marche, hm - 0.05], [marche + 0.02, 0]], 8), PIERRE_F, OCT);
  b.add(plat([[R + 0.04, hm - 0.02], [R, hm + 0.06], [R, haut - 0.18], [R + 0.05, haut - 0.14], [R + 0.08, haut - 0.08], [R + 0.06, haut - 0.02], [R - 0.1, haut], [ri + 0.03, haut - 0.02], [ri, haut - 0.07], [ri, eau - 0.1]], 8), PIERRE, OCT);
  // panneaux en relief et rosettes, un par face
  const apo = R * Math.cos(Math.PI / 8);
  const yp = (hm + haut - 0.16) / 2 + 0.03;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    b.add(new THREE.BoxGeometry(0.66, 0.26, 0.05), PIERRE_ROSE, { p: dir(a, apo, yp), r: [0, a, 0] });
    b.add(rosette(0.08), PIERRE_F, { p: dir(a, apo + 0.025, yp), r: [0, a, 0] });
  }
  // pommes de pin à quatre angles de la margelle
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 2;
    b.add(G.lathe([[0, haut - 0.01], [0.09, haut - 0.01], [0.11, haut + 0.06], [0.08, haut + 0.17], [0.03, haut + 0.24], [0, haut + 0.27]], 6), PIERRE_ROSE, { p: dir(a, R - 0.06, 0) });
  }
  // plan d'eau du bassin
  b.add(new THREE.CylinderGeometry(ri + 0.01, ri + 0.01, 0.03, 8), EAU, { p: [0, eau, 0], ...OCT, ...ID_EAU });

  // --- pied central à quatre mascarons et becs ------------------------------------------------------
  b.add(G.lathe([[0.5, eau - 0.1], [0.5, eau + 0.06], [0.42, eau + 0.1], [0.3, eau + 0.16], [0.26, 0.86], [0.29, 0.94], [0.22, 1.04], [0.17, 1.14], [0.21, VASQUE.bas + 0.02], [0.0, VASQUE.bas + 0.04]], 12), PIERRE);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    b.add(rosette(0.11), PIERRE_ROSE, { p: dir(a, 0.25, 0.88), r: [0, a, 0], s: [1, 1.15, 1.4] });
    b.add(G.cyl(0.03, 0.04, 0.12, 8), LAITON, { p: dir(a, 0.36, 0.86), r: [Math.PI / 2, 0, -a] }); // axe Y couché vers le dehors
  }

  // --- grande vasque festonnée et son eau ----------------------------------------------------------
  const V = VASQUE;
  const vasque = G.lathe([[0.16, V.bas - 0.02], [0.32, V.bas + 0.03], [0.62, V.bas + 0.13], [0.86, V.bord - 0.08], [V.r, V.bord - 0.02], [V.r - 0.02, V.bord + 0.02], [V.r - 0.08, V.bord - 0.01]], 24);
  b.add(festonner(vasque, V.bord - 0.12, V.festons, 0.04), PIERRE);
  b.add(new THREE.CircleGeometry(V.r - 0.07, 24).rotateX(-Math.PI / 2), EAU, { p: [0, V.bord - 0.025, 0], ...ID_EAU });

  // --- fût à bague, petite coupe festonnée et son eau, épi en bouton --------------------------------
  const C = COUPE;
  b.add(G.lathe([[0.17, V.bord - 0.08], [0.15, V.bord + 0.06], [0.1, V.bord + 0.16], [0.12, V.bord + 0.24], [0.16, V.bord + 0.29], [0.12, V.bord + 0.34], [0.09, C.bas - 0.06], [0.12, C.bas], [0.0, C.bas + 0.02]], 12), PIERRE);
  b.add(G.torus(0.15, 0.03, 3, 12), PIERRE_ROSE, { p: [0, V.bord + 0.29, 0], r: [Math.PI / 2, 0, 0] });
  const coupe = G.lathe([[0.1, C.bas], [0.22, C.bas + 0.06], [0.4, C.bord - 0.07], [C.r, C.bord - 0.01], [C.r - 0.02, C.bord + 0.02], [C.r - 0.06, C.bord - 0.01]], 18);
  b.add(festonner(coupe, C.bord - 0.09, C.festons, 0.05), PIERRE);
  b.add(new THREE.CircleGeometry(C.r - 0.05, 18).rotateX(-Math.PI / 2), EAU, { p: [0, C.bord - 0.02, 0], ...ID_EAU });
  b.add(G.lathe([[0.11, C.bord - 0.06], [0.12, C.bord + 0.05], [0.1, C.bord + 0.15], [0.06, EPI.haut - 0.06], [0.0, EPI.haut]], 12), PIERRE_ROSE);

  // eau animée : construite à part par la fiche (eauAnimee) ; sinon eau immobile dans le maillage
  if (p.eauAnimee) return { solid: b, obstacles: lire(physique.obstacles) };
  for (const [a, c, e, r] of filets()) b.add(filet(a, c, e, r), EAU_C);
  b.add(G.torus(RF, 0.035, 3, 14), ECUME, { p: [0, eau + 0.02, 0], r: [Math.PI / 2, 0, 0] });
  b.add(jet(), EAU_C, { p: [0, JET_Y, 0] });
  // couronne de gouttes qui retombe du jet, et tourne lentement
  const gouttes = new Builder();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const t = (k % 2) * 0.5;
    gouttes.add(G.sphere(0.035, 6, 4), ECUME, { p: dir(a, 0.18 + t * 0.12, -t * 0.2), s: [1, 1.5, 1] });
  }
  return {
    solid: b,
    anim: [{ builder: gouttes, pivot: [0, EPI.jet - 0.12, 0], axis: 'y', speed: 0.8 }],
    obstacles: lire(physique.obstacles),
  };
}

// --- eau animée -------------------------------------------------------------------------------------
// attributs d'un maillage peint comme ceux du Builder (couleur, contour aId, teinte, balancement nul)
function peindre(g, couleur, id) {
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const c = new THREE.Color(couleur);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n).fill(id), 1));
  g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n).fill(0), 1));
  return g;
}
const fract = (x) => x - Math.floor(x);
// écume qui descend les filets : vitesse (longueurs de filet par seconde), longueur de la bouffée
const FLUX = { vitesse: 0.9, bouffee: 0.32, troncons: 8 };
// rides : plan d'eau (y), rayons de départ et d'arrivée, période (s), nombre de rides décalées
const RIDES = [
  [BASSIN.eau + 0.015, 0.56, 1.16, 3.2, 3],
  [VASQUE.bord - 0.025, 0.24, 0.82, 2.6, 2],
  [COUPE.bord - 0.02, 0.15, 0.42, 2.0, 1],
];
// gouttes du jet : nombre, montée et chute (parabole du haut du jet au plan d'eau de la coupe)
const GOUTTES = { n: 8, periode: 1.1, haut: EPI.jet - 0.05, monte: 0.35, portee: 0.38 };

export function eauAnimee(idEau = nextId()) {
  const M = materiaux().struct;
  const groupe = new THREE.Group();
  const cEau = new THREE.Color(EAU_C);
  const cEcume = new THREE.Color(ECUME);
  const tmp = new THREE.Color();

  // filets : un maillage, une abscisse u (0 en haut, 1 en bas) et une phase par sommet
  const { troncons: N } = FLUX;
  const geos = [];
  const u = [];
  const ph = [];
  filets().forEach(([a, c, e, r], k) => {
    geos.push(filet(a, c, e, r, N));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= RADIAL; j++) {
      u.push(i / N);
      ph.push(fract(k * 0.618));
    }
  });
  const gf = peindre(mergeGeometries(geos), EAU_C, nextId());
  const colF = gf.attributes.color;
  groupe.add(new THREE.Mesh(gf, M));

  // rides : anneaux plats posés sur l'eau, qui s'élargissent, pâlissent et s'enfoncent sous la surface ;
  // même identifiant de contour que les plans d'eau : pas de trait d'encre autour d'elles
  const idR = idEau;
  const rides = [];
  for (const [y, r0, r1, per, n] of RIDES) {
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(peindre(new THREE.RingGeometry(0.9, 1, 28, 1).rotateX(-Math.PI / 2), ECUME, idR), M);
      groupe.add(m);
      rides.push({ m, y, r0, r1, per, d: k / n });
    }
  }

  // jet qui pulse
  const mj = new THREE.Mesh(peindre(jet(), EAU_C, nextId()), M);
  mj.position.y = JET_Y;
  groupe.add(mj);

  // gouttes qui jaillissent du jet et retombent dans la coupe
  const gg = peindre(G.sphere(0.03, 6, 4), ECUME, nextId());
  const gouttes = [];
  for (let k = 0; k < GOUTTES.n; k++) {
    const m = new THREE.Mesh(gg, M);
    m.scale.set(1, 1.4, 1);
    groupe.add(m);
    gouttes.push({ m, a: (k * 2 * Math.PI) / GOUTTES.n + 0.3, d: fract(k * 0.382) });
  }

  const chute = GOUTTES.haut - (COUPE.bord - 0.02); // dénivelé du haut du jet à l'eau de la coupe
  function anim(dt, t) {
    // écume : une bouffée claire descend chaque filet, en douceur (demi-sinus)
    const col = colF.array;
    for (let v = 0; v < u.length; v++) {
      const s = fract(u[v] - t * FLUX.vitesse + ph[v]);
      const w = s < FLUX.bouffee ? Math.sin((s / FLUX.bouffee) * Math.PI) * 0.85 : 0;
      tmp.copy(cEau).lerp(cEcume, w).toArray(col, v * 3);
    }
    colF.needsUpdate = true;
    // rides
    for (const r of rides) {
      const s = fract(t / r.per + r.d);
      const rr = r.r0 + (r.r1 - r.r0) * s;
      r.m.scale.set(rr, 1, rr);
      r.m.position.y = r.y + 0.008 - (s > 0.75 ? ((s - 0.75) / 0.25) * 0.016 : 0);
      tmp.copy(cEcume).lerp(cEau, s * 0.9);
      const c = r.m.geometry.attributes.color;
      for (let i = 0; i < c.count; i++) tmp.toArray(c.array, i * 3);
      c.needsUpdate = true;
    }
    // jet
    const p = Math.sin(t * 5.3) * 0.1 + Math.sin(t * 11.7) * 0.04;
    mj.scale.set(1 - p * 0.5, 1 + p, 1 - p * 0.5);
    // gouttes : parabole y = haut + monte·s − (monte + chute)·s², rayon croissant
    for (const g of gouttes) {
      const s = fract(t / GOUTTES.periode + g.d);
      const r = 0.05 + GOUTTES.portee * s;
      g.m.position.set(Math.sin(g.a) * r, GOUTTES.haut + GOUTTES.monte * s - (GOUTTES.monte + chute) * s * s, Math.cos(g.a) * r);
    }
  }
  anim(0, 0);
  return { groupe, anim };
}

// fiche : la pierre et les plans d'eau de l'élément de lieu, plus l'eau animée
const base = part('fontaine_place');
function avecEau(q = {}) {
  const idEau = nextId();
  const r = base.build({ ...q, eauAnimee: true, idEau });
  const e = eauAnimee(idEau);
  r.object3d.add(e.groupe);
  return { object3d: r.object3d, anim: e.anim };
}

export default fiche('STR-029', 'fontaine-place', 'Fontaine de la place', { ...base, build: avecEau }, {
  // budget accordé par l'utilisateur le 29/11/2026 pour l'eau animée (pas de version allégée : ≤ 4 000)
  budget: { triangles: 4000 },
  tags: ['village', 'animé'],
});
