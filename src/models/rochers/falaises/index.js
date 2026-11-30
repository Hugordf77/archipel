// Banc de falaise (ROC-011) : morceau de paroi de grès stratifié, à poser contre une falaise et à instancier
// (world/relief/falaises.js le pose ; la génération des îles ne le place pas). Deux ou trois bancs
// horizontaux empilés, fronts décalés d'un banc à l'autre, banc du haut en léger surplomb ; des diaclases
// verticales fendent les bancs en blocs ; dessus du banc supérieur presque plat. Chaque bloc est l'enveloppe
// convexe d'une boîte aux arêtes biseautées (0,09 à 0,18 m), coins tirés au hasard et front bombé de
// quelques cassures ; le dos, caché dans la paroi, garde des coins vifs.
//
// Repère : x centré, y = 0 au pied, z = 0 au plan de la paroi ; +Z vers l'extérieur ; environ 1 m enfoncé
// dans la paroi (z de −1 à +2). Encombrement visé 5 × 3,5 × 3 m.
// Couleurs de sommets : grès neutre clair (#d8c6ae, ±4 % de valeur par banc) et dessus des bancs (faces
// au ciel) en vert pré (#8fae6a) ; la matière (grain, strates) vient du shader du terrain, pas du modèle.
//
// Pour le jeu : bancFalaiseGeo(v, { lod }) → BufferGeometry non indexée (position, normal, color, aTint) ;
// bancFalaiseBlocs(v, { lod }) → la même, bloc par bloc ; bancFalaise(p) → lieu { solid: Builder, … }.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { fiche, part } from '../../kit/fiches.js';

export const GRES = '#d8c6ae';
export const PRE = '#8fae6a';
// face au ciel au-delà de cette pente (composante verticale de la normale) : dessus de banc, en vert
export const SEUIL_DESSUS = 0.8;
// distance au-delà de laquelle le jeu prend la version simplifiée (m)
export const LOD_DISTANCE = 120;
// dos des blocs (enfoncé dans la paroi)
const DOS = -1;

// Variantes. Bancs du bas vers le haut : y0, y1 (m), front (z du front), x0, x1 (étendue du banc), teinte
// (facteur de valeur du grès), coupes (x des diaclases qui fendent ce banc).
export const BANCS_FALAISE = [
  {
    label: 'Trois bancs', graine: 11,
    bancs: [
      { y0: 0, y1: 1.2, front: 1.8, x0: -2.5, x1: 2.45, teinte: 1, coupes: [-0.6, 1.35] },
      { y0: 1.18, y1: 2.26, front: 1.48, x0: -2.4, x1: 2.5, teinte: 0.965, coupes: [-0.5, 1.45] },
      { y0: 2.24, y1: 3.5, front: 1.86, x0: -2.45, x1: 2.4, teinte: 1.035, coupes: [-0.7] },
    ],
  },
  {
    label: 'Bancs épais', graine: 23,
    bancs: [
      { y0: 0, y1: 1.36, front: 1.72, x0: -2.4, x1: 2.4, teinte: 0.97, coupes: [0.4, 1.7] },
      { y0: 1.34, y1: 2.34, front: 1.42, x0: -2.35, x1: 2.45, teinte: 1.03, coupes: [-1.55, 0.5] },
      { y0: 2.32, y1: 3.48, front: 1.78, x0: -2.4, x1: 2.3, teinte: 1, coupes: [-1.45, 0.35] },
    ],
  },
  {
    label: 'Banc supérieur rompu', graine: 37,
    bancs: [
      { y0: 0, y1: 1.1, front: 1.5, x0: -2.55, x1: 2.6, teinte: 1.03, coupes: [-0.9, 1.1] },
      { y0: 1.08, y1: 2.42, front: 1.72, x0: -2.5, x1: 2.55, teinte: 0.97, coupes: [-0.8] },
      { y0: 2.4, y1: 3.5, front: 1.95, x0: -2.45, x1: 0.95, teinte: 1, coupes: [-0.75] },
    ],
  },
];

const FENTE = 0.06; // largeur d'une diaclase (m), entre deux blocs voisins
const _n = new THREE.Vector3();
const _c = new THREE.Color();

// couleurs par face (non indexée : trois sommets par triangle) : dessus au ciel en vert, le reste en grès
function peindre(geo, teinte) {
  const pos = geo.attributes.position;
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const tint = new Float32Array(n);
  const gres = new THREE.Color(GRES).multiplyScalar(teinte);
  const pre = new THREE.Color(PRE);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    _n.subVectors(c, b).cross(a.sub(b)).normalize();
    const dessus = _n.y > SEUIL_DESSUS;
    _c.copy(dessus ? pre : gres);
    for (let k = i; k < i + 3; k++) {
      col[k * 3] = _c.r;
      col[k * 3 + 1] = _c.g;
      col[k * 3 + 2] = _c.b;
      // masque de teinte : la roche peut prendre une couleur d'instance, l'herbe garde la sienne
      tint[k] = dessus ? 0 : 1;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
  return geo;
}

// Un bloc : boîte [x0, x1] × [y0, y1] × [DOS, z1] dont les côtés suivent les diaclases (x0 et x1 : x au pied
// et x en tête, la fente n'est pas tout à fait verticale), arêtes du front biseautées, front un peu incliné et
// coins tirés au hasard (faces de cassure planes, pas de coussin) ; plat : dessus presque plat (banc
// supérieur) ; pied : posé au sol (dessous plat à y0)
function bloc(rng, { x0, x1, y0, y1, z1 }, { plat = false, pied = false } = {}) {
  const j = (s) => (rng() - 0.5) * 2 * s;
  const pts = [];
  // le front penche un peu, vers l'avant ou vers l'arrière, et vrille d'un bout à l'autre du bloc
  const penche = j(0.1);
  const vrille = j(0.08);
  for (const sx of [0, 1]) for (const sy of [0, 1]) {
    // coin du front : biseau propre à chaque coin (0,08 à 0,2 m), coin un peu déplacé
    const cx = (sx ? x1 : x0)[sy] + j(0.03);
    const cy = sy ? y1 + j(plat ? 0.02 : 0.04) : y0 + (pied ? 0 : j(0.02));
    const cz = z1 + (sy ? penche : -penche) + (sx ? vrille : -vrille) + j(0.04);
    const b = 0.08 + rng() * rng() * 0.12;
    const dx = sx ? -b : b;
    const dy = sy ? -b : b;
    const dz = b * (1 + j(0.25));
    // points des trois faces qui se rejoignent au coin : côté (x), dessus ou dessous (y), front (z)
    pts.push(new THREE.Vector3(cx, cy + dy, cz - dz), new THREE.Vector3(cx + dx, cy, cz - dz), new THREE.Vector3(cx + dx, cy + dy, cz));
    // coin du dos : vif (caché dans la paroi)
    pts.push(new THREE.Vector3(cx + j(0.04), cy, DOS));
  }
  // arêtes du front cassées : un point vers le milieu de chaque arête biseautée (dessus, dessous, côtés),
  // un peu en saillie du biseau, pour que l'arête ne file pas droit
  const u = 0.35 + rng() * 0.3;
  const xm = (x0[1] + (x1[1] - x0[1]) * u + x0[0] + (x1[0] - x0[0]) * u) / 2;
  const ym = y0 + (y1 - y0) * (0.35 + rng() * 0.3);
  const xa = x0[0] + (x0[1] - x0[0]) * ((ym - y0) / (y1 - y0));
  const xb = x1[0] + (x1[1] - x1[0]) * ((ym - y0) / (y1 - y0));
  const e = () => 0.04 + rng() * 0.025; // retrait du point vers l'arête vive
  const s = () => 0.005 + rng() * 0.015; // saillie
  let r = e();
  pts.push(new THREE.Vector3(xm, y1 - r + s() + (plat ? 0 : j(0.02)), z1 + penche - r + s()));
  r = e();
  if (!pied) pts.push(new THREE.Vector3(xm + j(0.3), y0 + r - s(), z1 - penche - r + s()));
  r = e();
  pts.push(new THREE.Vector3(xa + r - s(), ym, z1 - vrille - r + s()));
  r = e();
  pts.push(new THREE.Vector3(xb - r + s(), ym + j(0.2), z1 + vrille - r + s()));
  // une cassure : le front se brise en deux pans autour d'un point un peu en saillie, hors du centre
  const cu = rng() < 0.5 ? 0.22 + rng() * 0.18 : 0.6 + rng() * 0.18;
  const cv = 0.3 + rng() * 0.4;
  pts.push(new THREE.Vector3(xa + (xb - xa) * cu, y0 + (y1 - y0) * cv, z1 + (cv - 0.5) * 2 * penche + 0.02 + rng() * 0.03));
  return new ConvexGeometry(pts);
}

// Version simplifiée d'un banc : une boîte, seule l'arête du dessus du front biseautée (16 triangles)
function bancSimple({ x0, x1, y0, y1, front }) {
  const b = 0.15;
  const pts = [];
  for (const x of [x0, x1]) {
    pts.push(new THREE.Vector3(x, y0, DOS), new THREE.Vector3(x, y1, DOS), new THREE.Vector3(x, y0, front));
    pts.push(new THREE.Vector3(x, y1 - b, front), new THREE.Vector3(x, y1, front - b));
  }
  return new ConvexGeometry(pts);
}

// géométries des blocs d'une variante, du bas vers le haut ; lod : un bloc par banc
export function bancFalaiseBlocs(v = 0, { lod = false } = {}) {
  const def = BANCS_FALAISE[((v % BANCS_FALAISE.length) + BANCS_FALAISE.length) % BANCS_FALAISE.length];
  const rng = mulberry32(def.graine);
  const out = [];
  def.bancs.forEach((bc, i) => {
    const haut = i === def.bancs.length - 1;
    if (lod) {
      out.push(peindre(bancSimple(bc), bc.teinte));
      return;
    }
    // bords du banc et diaclases, au pied et en tête : [x au pied, x en tête] (fente un peu oblique)
    const bords = [bc.x0, ...bc.coupes, bc.x1].map((x, k, l) => {
      const t = k === 0 || k === l.length - 1 ? (rng() - 0.5) * 0.16 : (rng() - 0.5) * 0.3;
      return [x - t / 2, x + t / 2];
    });
    for (let k = 0; k < bords.length - 1; k++) {
      const x0 = bords[k].map((x) => x + (k > 0 ? FENTE / 2 : 0));
      const x1 = bords[k + 1].map((x) => x - (k < bords.length - 2 ? FENTE / 2 : 0));
      // chaque bloc avance ou recule un peu par rapport au front de son banc
      const z1 = bc.front + (rng() - 0.5) * 0.24;
      out.push(peindre(bloc(rng, { x0, x1, y0: bc.y0, y1: bc.y1, z1 }, { plat: haut, pied: i === 0 }), bc.teinte));
    }
  });
  return out;
}

// géométrie d'une variante d'un seul tenant (non indexée : position, normal, color, aTint)
export function bancFalaiseGeo(v = 0, opts = {}) {
  const g = mergeGeometries(bancFalaiseBlocs(v, opts), false);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// Lieu (catalogue, tests, assemblage seul) : p.v variante, p.lod version simplifiée ; un identifiant de
// contour par bloc (l'encre souligne diaclases et joints de banc). Décor purement visuel : sans obstacle.
export function bancFalaise(p = {}) {
  const b = new Builder();
  for (const g of bancFalaiseBlocs(p.v || 0, { lod: !!p.lod })) {
    const n = g.attributes.position.count;
    g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(n).fill(nextId()), 1));
    g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n), 1));
    b.addBuilt(g);
  }
  return { solid: b, obstacles: [], decks: [] };
}

// famille des falaises : d'autres pièces de paroi pourront s'y ajouter (ROC-012…)
export default [
  fiche('ROC-011', 'banc-falaise', 'Banc de falaise', part('banc_falaise'), {
    variants: BANCS_FALAISE.map((d, i) => ({ label: d.label, params: { v: i } })),
    params: { lod: 'bool' },
    budget: { triangles: 500, lod: 60 },
    usedIn: ['parois des montagnes (world/relief/falaises.js)'],
    tags: ['falaise', 'instancié', 'sans collision'],
  }),
];
