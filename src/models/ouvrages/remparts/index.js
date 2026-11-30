// Remparts de ville (STR-038 courtine, STR-039 tour, STR-040 porte), posables en mode Création et aimantés à
// la grille de 1 m, réglables en taille et en hauteur : grand appareil de pierre de taille ou de moellons en
// vraie géométrie (blocs chanfreinés, appareils.js du kit de murs, motifs agrandis), chemin de ronde, parapet
// crénelé (merlons tous les mètres : raccords sans joint entre deux pans), mâchicoulis sur consoles,
// cordon, archères, tour ronde ou carrée en terrasse crénelée ou sous toit en poivrière, porte en plein
// cintre à claveaux. Paramètres : v matériau (1 pierre de taille, 2 moellons), l longueur de la courtine
// (1 ou 2 m), h hauteur, e épaisseur (courtine, porte), d diamètre (tour), f forme (0 ronde, 1 carrée),
// toit (0 terrasse, 1 poivrière ; pas « t » : c'est le type du lieu), c couronnement (0 parapet plein, 1 créneaux, 2 créneaux sur
// mâchicoulis), couleurs cb (pierres), cj (joints), cc (toit), lod 1 : version allégée.
import { Builder } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { hash, decaler, decouper } from '../murs/polygones.js';
import physique, { HAUTEURS, PARAPET, MACHICOULIS, PORTE, FONDATION, longueur } from './physique.js';
import { Maille, face, bloc, boite, rect, plan, teinte, matPerso, moyenne, adoucir, nuances, MATERIAUX, PIED } from '../murs/appareils.js';

const DALLE = '#ddd2c2';
const ARCHERE = '#7d6f86';
const BOIS = '#a8744f';
const ARDOISE = '#8fa3c4';
const EPI = '#d8b06a';

const fract = (x) => x - Math.floor(x);
const matV = (p) => (+p.v === 2 ? 2 : 1);
const choisi = (val, def) => (Number.isFinite(+val) && +val > 0 ? +val : def);
const hauteur = (p, t) => choisi(p.h, t === 'tour' ? 10 : 8);
const epaisseur = (p) => choisi(p.e, 1.6);
const diametre = (p) => choisi(p.d, 4);
const couronne = (p) => (Number.isFinite(+p.c) && +p.c >= 0 ? Math.min(2, +p.c | 0) : 1);

// grand appareil : motif du matériau agrandi (pierre de taille : blocs de 1 m × 50 cm, période 2 m ;
// moellons : assises d'environ 62 cm), saillie et chanfrein élargis
function grand(M, v) {
  const K = v === 2 ? 2.4 : 2;
  return {
    r: M.r * (v === 2 ? 1.3 : 1.6),
    ch: M.ch * 1.8,
    motif: (x0, y0, x1, y1, h) => M.motif(M, x0 / K, y0 / K, x1 / K, y1 / K, { L: 100, h: h / K, ouv: null, face: 0 })
      .map((b) => ({ ...b, poly: b.poly.map(([x, y]) => [x * K, y * K]), r: b.r ? b.r * 1.6 : undefined, ch: b.ch ? b.ch * 1.8 : undefined })),
  };
}

// appareil d'une face sur des rectangles (âme des joints, blocs découpés) ; lod : un plan de teinte moyenne
function appareil(m, F, M, A, rects, h, id, lod) {
  for (const [x0, y0, x1, y1] of rects) {
    const clip = rect(x0, y0, x1, y1);
    if (lod) {
      plan(m, F, clip, A.r, moyenne(M.pierres), id);
      continue;
    }
    plan(m, F, clip, 0, teinte(M.joint, 0.5, 0), id);
    for (const b of A.motif(x0, y0, x1, y1, h)) bloc(m, F, b.poly, clip, 0, b.r ?? A.r, b.ch ?? A.ch, b.col, id);
  }
}

// pavé orienté (12 triangles) : centre, direction horizontale (ux, uz), demi-longueur, demi-hauteur,
// demi-épaisseur
function pave(m, [cx, cy, cz], [ux, uz], a, b, c, col, id) {
  const wx = -uz;
  const wz = ux;
  const P = (i, j, k) => [cx + ux * a * i + wx * c * k, cy + b * j, cz + uz * a * i + wz * c * k];
  m.poly([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], col, id, [wx, 0, wz]);
  m.poly([P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], col, id, [-wx, 0, -wz]);
  m.poly([P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1)], col, id, [ux, 0, uz]);
  m.poly([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], col, id, [-ux, 0, -uz]);
  m.poly([P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], col, id, [0, 1, 0]);
  m.poly([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], col, id, [0, -1, 0]);
}

// ---------------------------------------------------------------------------------------------------------
// Sommet d'un pan droit [x0, x1] (courtine, porte) : chemin de ronde, allège, merlons tous les mètres (ou
// parapet plein), garde-corps côté ville, cordon, consoles des mâchicoulis

function sommet(m, x0, x1, e, h, c, M, ids, lod) {
  const pierre = (k) => teinte(M.pierres[((k % M.pierres.length) + M.pierres.length) % M.pierres.length], 0.5, 0.04);
  const sail = c === 2 ? MACHICOULIS : 0;
  const zo = e / 2 + sail;
  const zi = zo - PARAPET.ep;
  const zp = (zo + zi) / 2;
  m.poly([[x0, h, -e / 2], [x1, h, -e / 2], [x1, h, zi], [x0, h, zi]], teinte(DALLE), ids.sommet, [0, 1, 0]);
  const haut = c === 0 ? PARAPET.allege + PARAPET.merlon * 0.6 : PARAPET.allege;
  for (let k = Math.floor(x0 + 1e-6); k < x1 - 1e-6; k++) {
    const a = Math.max(x0, k);
    const b = Math.min(x1, k + 1);
    pave(m, [(a + b) / 2, h + haut / 2, zp], [1, 0], (b - a) / 2 - 0.003, haut / 2, PARAPET.ep / 2, pierre(k), ids.sommet);
    // merlon centré sur le mètre (le créneau est à cheval sur le raccord)
    if (c > 0 && k + 0.5 - PARAPET.largeur / 2 >= x0 - 1e-6 && k + 0.5 + PARAPET.largeur / 2 <= x1 + 1e-6) {
      boite(m, [k + 0.5, h + PARAPET.allege + PARAPET.merlon / 2, zp], [PARAPET.largeur / 2, PARAPET.merlon / 2, PARAPET.ep / 2], lod ? 0 : 0.03, pierre(k + 1), ids.sommet);
    }
    if (lod) continue;
    // garde-corps bas côté ville
    pave(m, [(a + b) / 2, h + 0.17, -e / 2 + 0.12], [1, 0], (b - a) / 2 - 0.003, 0.17, 0.12, pierre(k + 2), ids.sommet);
    // consoles des mâchicoulis, deux par mètre, à deux ressauts
    if (sail) {
      for (const x of [k + 0.25, k + 0.75]) {
        if (x < x0 || x > x1) continue;
        pave(m, [x, h - 0.12, e / 2 + sail / 2], [1, 0], 0.11, 0.12, sail / 2, pierre(k + 3), ids.sommet);
        pave(m, [x, h - 0.36, e / 2 + sail / 4], [1, 0], 0.1, 0.12, sail / 4, pierre(k + 4), ids.sommet);
      }
    }
  }
  if (lod) return;
  // cordon sous le parapet (côté ville ; côté champ, si pas de mâchicoulis)
  for (const s of sail ? [-1] : [-1, 1]) pave(m, [(x0 + x1) / 2, h - 0.45, s * (e / 2 + 0.03)], [1, 0], (x1 - x0) / 2, 0.07, 0.05, pierre(5), ids.sommet);
}

// fondation (sous le sol) et bouts d'un pan droit [x0, x1]
function socle(m, x0, x1, e, h, M, id) {
  const z = e / 2;
  const y0 = -FONDATION;
  const pied = teinte(PIED);
  m.poly([[x0, y0, z], [x1, y0, z], [x1, 0, z], [x0, 0, z]], pied, id, [0, 0, 1]);
  m.poly([[x0, y0, -z], [x1, y0, -z], [x1, 0, -z], [x0, 0, -z]], pied, id, [0, 0, -1]);
  const j = teinte(M.joint);
  joue(m, x0, e, y0, h, -1, j, id);
  joue(m, x1, e, y0, h, 1, j, id);
}

// face verticale en travers du mur (bout, piédroit de la porte), à l'abscisse x, tournée vers d (±X) : trois
// bandes, celle de 0,3 à 1,5 m découpée tous les 30 cm (la mesure d'emprise lit les sommets entre 5 cm et
// 1,8 m de haut)
function joue(m, x, e, y0, y1, d, col, id) {
  const z = e / 2;
  const n = Math.max(1, Math.ceil(e / 0.3));
  const a = Math.min(Math.max(0.3, y0), y1);
  const b = Math.min(1.5, y1);
  if (a > y0) m.poly([[x, y0, -z], [x, y0, z], [x, a, z], [x, a, -z]], col, id, [d, 0, 0]);
  for (let k = 0; k < n && b > a; k++) {
    const za = -z + (e * k) / n;
    const zb = -z + (e * (k + 1)) / n;
    m.poly([[x, a, za], [x, a, zb], [x, b, zb], [x, b, za]], col, id, [d, 0, 0]);
  }
  if (y1 > b) m.poly([[x, b, -z], [x, b, z], [x, y1, z], [x, y1, -z]], col, id, [d, 0, 0]);
}

// ---------------------------------------------------------------------------------------------------------
// Courtine (STR-038) et porte (STR-040)

function courtineGeo(p, { L, porte = false }) {
  const v = matV(p);
  const M = matPerso(p, MATERIAUX[v]);
  const A = grand(M, v);
  const e = epaisseur(p);
  const h = hauteur(p, porte ? 'porte' : 'courtine');
  const c = couronne(p);
  const lod = !!p.lod;
  const ids = { mur: nextId(), sommet: nextId(), porte: nextId() };
  const m = new Maille();
  const w = e / 2 - A.r;
  const faces = [face([0, 0, w], [1, 0, 0], [0, 1, 0], [0, 0, 1]), face([0, 0, -w], [1, 0, 0], [0, 1, 0], [0, 0, -1])];
  const P = PORTE;
  const cle = P.naissance + P.rayon + 0.6;
  const rects = porte
    ? [[0, 0, P.x0 - 0.5, h], [P.x1 + 0.5, 0, L, h], [P.x0 - 0.5, 0, P.x0, P.naissance], [P.x1, 0, P.x1 + 0.5, P.naissance], [P.x0 - 0.5, cle, P.x1 + 0.5, h]]
    : [[0, 0, L, h]];
  for (const F of faces) appareil(m, F, M, A, rects, h, ids.mur, lod);
  socle(m, 0, L, e, h, M, ids.mur);
  if (porte) passage(m, faces, M, A, e, cle, ids, lod);
  sommet(m, 0, L, e, h, c, M, ids, lod);
  const b = new Builder();
  b.addBuilt(m.geo());
  return b;
}

// porte : claveaux en éventail jusqu'au rectangle de l'arc (extrados en escalier), intrados voûté,
// embrasures, seuil pavé, vantaux de bois ouverts contre les piédroits
function passage(m, faces, M, A, e, cle, ids, lod) {
  const P = PORTE;
  const cx = (P.x0 + P.x1) / 2;
  const cy = P.naissance;
  const Z = rect(P.x0 - 0.5, cy, P.x1 + 0.5, cle);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI - (i * Math.PI) / n;
    const a1 = Math.PI - ((i + 1) * Math.PI) / n;
    const coin = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    let poly = decouper([coin(a0, P.rayon), coin(a1, P.rayon), coin(a1, 10), coin(a0, 10)], Z);
    if (poly.length < 3) continue;
    poly = decaler(poly, 0.008) || poly;
    const col = teinte(M.pierres[i % M.pierres.length], hash(i, 1, 391), 0.05);
    for (const F of faces) {
      if (lod) plan(m, F, poly, A.r, col, ids.porte);
      else bloc(m, F, poly, rect(-10, -10, 10, 10), 0, A.r * 1.15, A.ch, col, ids.porte);
    }
  }
  const z = e / 2;
  const em = teinte(M.joint, 0.4, 0.1);
  // embrasures des piédroits, intrados en demi-cylindre
  joue(m, P.x0, e, 0, cy, 1, em, ids.porte);
  joue(m, P.x1, e, 0, cy, -1, em, ids.porte);
  for (let i = 0; i < 12; i++) {
    const a0 = Math.PI - (i * Math.PI) / 12;
    const a1 = Math.PI - ((i + 1) * Math.PI) / 12;
    const p0 = [cx + Math.cos(a0) * P.rayon, cy + Math.sin(a0) * P.rayon];
    const p1 = [cx + Math.cos(a1) * P.rayon, cy + Math.sin(a1) * P.rayon];
    const am = (a0 + a1) / 2;
    m.poly([[p0[0], p0[1], -z], [p1[0], p1[1], -z], [p1[0], p1[1], z], [p0[0], p0[1], z]], em, ids.porte, [-Math.cos(am), -Math.sin(am), 0]);
  }
  // seuil pavé
  m.poly([[P.x0, 0.02, -z], [P.x1, 0.02, -z], [P.x1, 0.02, z], [P.x0, 0.02, z]], teinte(DALLE, 0.4, 0.1), ids.porte, [0, 1, 0]);
  if (lod) return;
  // vantaux ouverts, rabattus contre les piédroits côté ville
  for (const [x, s] of [[P.x0 + 0.05, 1], [P.x1 - 0.05, -1]]) {
    boite(m, [x, 1.25, -z + 0.7], [0.04, 1.25, 0.6], 0.01, teinte(BOIS, 0.4 + s * 0.1, 0.05), ids.porte);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Tour (STR-039) : prisme à N pans (ronde : 10 ; carrée : 4), assises de 80 cm, blocs décalés d'une assise à
// l'autre, couronnement (allège, merlons, mâchicoulis) ou toit en poivrière, archères

function tourGeo(p) {
  const v = matV(p);
  const M = matPerso(p, MATERIAUX[v]);
  const A = grand(M, v);
  const R = diametre(p) / 2;
  const h = hauteur(p, 'tour');
  const carree = +p.f === 1;
  const toit = +p.toit === 1;
  const c = couronne(p);
  const lod = !!p.lod;
  const ids = { mur: nextId(), sommet: nextId(), toit: nextId() };
  const m = new Maille();
  const N = carree ? 4 : 10;
  const a0 = carree ? Math.PI / 4 : 0;
  // sommets du polygone d'apothème ap
  const coins = (ap) => Array.from({ length: N }, (_, k) => {
    const a = a0 + (2 * Math.PI * k) / N;
    const rv = ap / Math.cos(Math.PI / N);
    return [Math.cos(a) * rv, Math.sin(a) * rv];
  });
  const ame = coins(R - A.r);
  const ext = coins(R);
  const hc = 0.8;
  const joint = teinte(M.joint, 0.5, 0);
  const pied = teinte(PIED);
  for (let k = 0; k < N; k++) {
    const P0 = ame[k];
    const P1 = ame[(k + 1) % N];
    const w = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
    const u = [(P1[0] - P0[0]) / w, (P1[1] - P0[1]) / w];
    const am = a0 + (2 * Math.PI * (k + 0.5)) / N;
    const nrm = [Math.cos(am), 0, Math.sin(am)];
    const F = face([P0[0], 0, P0[1]], [u[0], 0, u[1]], [0, 1, 0], nrm);
    const clip = rect(0, 0, w, h);
    const E0 = ext[k];
    const E1 = ext[(k + 1) % N];
    m.poly([[E0[0], -FONDATION, E0[1]], [E1[0], -FONDATION, E1[1]], [E1[0], 0, E1[1]], [E0[0], 0, E0[1]]], pied, ids.mur, nrm);
    if (lod) {
      plan(m, F, clip, A.r, moyenne(M.pierres), ids.mur);
      continue;
    }
    plan(m, F, clip, 0, joint, ids.mur);
    const nb = carree ? Math.max(2, Math.round(w / 1.8)) : 1;
    for (let r = 0; r * hc < h - 1e-6; r++) {
      const ya = r * hc;
      const yb = Math.min(h, (r + 1) * hc);
      const coupes = r & 1 ? [0, ...Array.from({ length: nb }, (_, j) => ((j + 0.5) * w) / nb), w] : Array.from({ length: nb + 1 }, (_, j) => (j * w) / nb);
      for (let j = 0; j < coupes.length - 1; j++) {
        const t = hash(r, k * 7 + j, 393);
        const col = teinte(M.pierres[Math.floor(t * M.pierres.length) % M.pierres.length], fract(t * 31.7), 0.06);
        bloc(m, F, rect(coupes[j] + 0.008, ya + 0.008, coupes[j + 1] - 0.008, yb - 0.008), clip, 0, A.r, A.ch, col, ids.mur);
      }
    }
    // archères : un pan sur trois, à mi-hauteur et aux deux tiers
    if (k % 3 === 0) {
      const mx = (E0[0] + E1[0]) / 2 + nrm[0] * (A.r * 0.5);
      const mz = (E0[1] + E1[1]) / 2 + nrm[2] * (A.r * 0.5);
      for (const y of [h * 0.38, h * 0.68]) pave(m, [mx, y, mz], u, 0.06, 0.38, A.r * 0.6, teinte(ARCHERE), ids.mur);
    }
  }
  // sommet : terrasse, allège (ou mur sous le toit), merlons, consoles, toit
  const sail = c === 2 && !toit ? MACHICOULIS : 0;
  const haut = coins(R + sail);
  m.poly(coins(R - 0.02).map(([x, z]) => [x, h, z]), teinte(DALLE), ids.sommet, [0, 1, 0]);
  const allege = toit ? 1.0 : c === 0 ? PARAPET.allege + 0.5 : PARAPET.allege;
  for (let k = 0; k < N; k++) {
    const P0 = haut[k];
    const P1 = haut[(k + 1) % N];
    const w = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
    const u = [(P1[0] - P0[0]) / w, (P1[1] - P0[1]) / w];
    const am = a0 + (2 * Math.PI * (k + 0.5)) / N;
    const ap = R + sail - PARAPET.ep / 2;
    const cxp = Math.cos(am) * ap;
    const czp = Math.sin(am) * ap;
    const col = teinte(M.pierres[k % M.pierres.length], 0.5, 0.04);
    pave(m, [cxp, h + allege / 2, czp], u, w / 2 + 0.02, allege / 2, PARAPET.ep / 2, col, ids.sommet);
    if (!toit && c > 0) {
      const nm = carree ? Math.max(1, Math.round(w)) : 1;
      for (let j = 0; j < nm; j++) {
        const t = (j + 0.5) / nm - 0.5;
        pave(m, [cxp + u[0] * t * w, h + allege + PARAPET.merlon / 2, czp + u[1] * t * w], u, Math.min(PARAPET.largeur / 2, w / (2 * nm) - 0.12), PARAPET.merlon / 2, PARAPET.ep / 2, col, ids.sommet);
      }
    }
    if (sail && !lod) {
      for (const t of [-0.25, 0.25]) {
        const x = Math.cos(am) * (R + sail / 2) + u[0] * t * w;
        const z = Math.sin(am) * (R + sail / 2) + u[1] * t * w;
        pave(m, [x, h - 0.15, z], u, 0.12, 0.15, sail / 2 + 0.02, col, ids.sommet);
      }
    }
  }
  if (toit) {
    // poivrière : cône à N pans, débord de 35 cm, épi
    const cc = adoucir(p.cc);
    const tuiles = cc ? nuances(cc, 3, 0.03) : [ARDOISE, '#8499bb', '#98abca'];
    const base = coins(R + 0.35);
    const yb = h + allege;
    const pointe = yb + (R + 0.35) * 1.7;
    for (let k = 0; k < N; k++) {
      const P0 = base[k];
      const P1 = base[(k + 1) % N];
      const am = a0 + (2 * Math.PI * (k + 0.5)) / N;
      m.poly([[P0[0], yb, P0[1]], [P1[0], yb, P1[1]], [0, pointe, 0]], teinte(tuiles[k % tuiles.length], 0.5, 0.03), ids.toit, [Math.cos(am), 0.6, Math.sin(am)]);
    }
    m.poly(base.map(([x, z]) => [x, yb, z]), teinte(tuiles[0], 0.3, 0.1), ids.toit, [0, -1, 0]);
    if (!lod) {
      const pts = coins(0.07);
      for (let k = 0; k < N; k++) {
        const P0 = pts[k];
        const P1 = pts[(k + 1) % N];
        m.poly([[P0[0], pointe - 0.05, P0[1]], [P1[0], pointe - 0.05, P1[1]], [0, pointe + 0.55, 0]], teinte(EPI), ids.toit, [P0[0] + P1[0], 0.3, P0[1] + P1[1]]);
      }
    }
  }
  const b = new Builder();
  b.addBuilt(m.geo());
  return b;
}

// ---------------------------------------------------------------------------------------------------------
// Constructeurs des lieux (lieux.js) : (p) → { solid, obstacles }

export function rempartCourtine(p) {
  return { solid: courtineGeo(p, { L: longueur(p) }), obstacles: lire(physique.courtine.obstacles, p) };
}
export function rempartPorte(p) {
  return { solid: courtineGeo(p, { L: PORTE.l, porte: true }), obstacles: lire(physique.porte.obstacles, p) };
}
export function rempartTour(p) {
  return { solid: tourGeo(p), obstacles: lire(physique.tour.obstacles, p) };
}

// ---------------------------------------------------------------------------------------------------------
// Fiches du catalogue

const TAGS = ['ville', 'rempart', 'grille'];
const LEGER = { label: 'Allégée (au loin)', params: { lod: 1 } };

export default [
  fiche('STR-038', 'rempart-courtine', 'Courtine de rempart', part('rempart_courtine', { v: 1, l: 2, h: 8, e: 1.6, c: 1, lod: 0 }), {
    variants: [
      { label: 'Pierre de taille, créneaux', params: { v: 1 } }, { label: 'Moellons, créneaux', params: { v: 2 } },
      { label: 'Mâchicoulis', params: { c: 2 } }, { label: 'Parapet plein, 4 m', params: { c: 0, h: 4, e: 1.2 } },
      { label: 'Moellons, 12 m, mâchicoulis', params: { v: 2, h: 12, e: 2.4, c: 2 } }, { label: 'Pierre de taille, 12 m', params: { v: 1, h: 12, e: 2.4, c: 2 } },
      { label: 'Pan de 1 m', params: { l: 1 } }, LEGER,
    ],
    tags: TAGS,
  }),
  fiche('STR-039', 'rempart-tour', 'Tour de rempart', part('rempart_tour', { v: 1, d: 4, h: 10, f: 0, toit: 0, c: 1, lod: 0 }), {
    variants: [
      { label: 'Ronde, terrasse crénelée', params: { f: 0, toit: 0 } }, { label: 'Ronde, poivrière', params: { f: 0, toit: 1 } },
      { label: 'Carrée, mâchicoulis', params: { f: 1, c: 2 } }, { label: 'Moellons, 6 m de diamètre, 12 m', params: { v: 2, d: 6, h: 12, c: 2 } },
      { label: 'Pierre de taille, carrée, 6 m, 12 m', params: { v: 1, f: 1, d: 6, h: 12, c: 2 } }, LEGER,
    ],
    tags: TAGS,
  }),
  fiche('STR-040', 'rempart-porte', 'Porte de rempart', part('rempart_porte', { v: 1, h: 8, e: 1.6, c: 1, lod: 0 }), {
    variants: [
      { label: 'Pierre de taille', params: { v: 1 } }, { label: 'Moellons', params: { v: 2 } },
      { label: 'Moellons, 10 m, mâchicoulis', params: { v: 2, h: 10, e: 2.4, c: 2 } }, { label: 'Pierre de taille, 10 m', params: { v: 1, h: 10, e: 2.4, c: 2 } }, LEGER,
    ],
    tags: TAGS,
  }),
];

export const COULEURS = [DALLE, ARCHERE, BOIS, ARDOISE, EPI];
