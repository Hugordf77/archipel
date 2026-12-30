// Lacs et cours d'eau de l'Atelier (données : eauxDonnees.js). Module pur : Worker, fil principal, tests.
//
// Ils s'appliquent au sol en dernier, après les formes, le pinceau et les lieux aplanis : l'eau garde toujours son
// lit et ses berges, même si l'on retouche le relief ensuite. Pour chaque point, `e` est la distance à la rive
// (négative dans l'eau) et `lvl` le niveau de l'eau à cet endroit :
//   - dans l'eau, le sol descend au moins jusqu'au lit ;
//   - dehors, il ne dépasse pas le talus (pente douce près de l'eau, puis de plus en plus raide : une vallée, une
//     gorge) et ne passe pas sous la berge (une digue en pente douce, là où le terrain est plus bas que l'eau).
// Les berges se posent avant les lits : une rivière qui sort d'un lac perce la digue du lac.
import { makeNoise, fbm } from '../../core/noise.js';
import { boiteEau, PORTEE, POINTS_MAX, EVASE } from './eauxDonnees.js';

// versant : une pente douce près de l'eau (herbe), raide seulement loin d'elle ou au fond d'une gorge
// f : raideur de la rive d'un cours naturel (1 ailleurs) ; elle ne compte que près de l'eau
const talus = (e, f = 1) => 0.05 + 0.3 * e * (f + (1 - f) * Math.min(1, e / 60)) + 0.005 * e * e + 200 * (e / PORTEE) ** 6;
const BERGE = 4; // m : largeur de la berge avant la pente de la digue
const berge = (e, f) => (e < BERGE ? Math.min(0.2, talus(e, f)) : 0.2 - 0.5 * (e - BERGE));
const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------
// Rive d'un lac : rayon (m) selon la direction, dans le repère du lac non allongé. Étoilée : un seul rayon par angle.
const ANGLES = 360;
const TOUR = Math.PI * 2;
function rive(L) {
  const n = makeNoise(Math.imul(L.graine, 2654435761) ^ 0x1ac5);
  const R = new Float32Array(ANGLES + 1);
  for (let k = 0; k < ANGLES; k++) {
    const c = Math.cos((k / ANGLES) * TOUR);
    const s = Math.sin((k / ANGLES) * TOUR);
    R[k] = L.r * Math.max(0.55, Math.min(1.38, 1 + 0.42 * fbm(n, c * 1.1 + 5, s * 1.1, 1) + 0.07 * fbm(n, c * 3 - 3, s * 3 + 9, 2)));
  }
  // rive ronde : le bruit, lu sur un cercle, ferait des pointes
  for (let t = 0; t < 14; t++) {
    const a = R.slice(0, ANGLES);
    for (let k = 0; k < ANGLES; k++) R[k] = (a[(k + ANGLES - 4) % ANGLES] + 2 * a[k] + a[(k + 4) % ANGLES]) / 4;
  }
  R[ANGLES] = R[0];
  return R;
}

// Cours d'eau : tracé adouci (Chaikin, une passe), segments rangés par mailles. loin : tout ce que le talus peut
// atteindre ; pres : l'eau et sa berge
const LOIN = 32;
function preparerCours(e) {
  let P = e.pts;
  if (P.length > 2) {
    const Q = [P[0]];
    for (let k = 0; k < P.length - 1; k++) for (const t of [0.25, 0.75]) Q.push([0, 1, 2].map((c) => P[k][c] * (1 - t) + P[k + 1][c] * t));
    Q.push(P.at(-1));
    P = Q;
  }
  const n = P.length;
  const cumul = new Float64Array(n);
  for (let k = 1; k < n; k++) cumul[k] = cumul[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  const long = cumul[n - 1] || 1;
  // demi-largeur : étroit à la source, sa pleine largeur aux deux tiers du cours
  const demi = Float64Array.from(P, (_, k) => (e.l / 2) * (e.plein ? 1 : 0.45 + 0.55 * doux(0, 0.65, cumul[k] / long)));
  const nature = e.l0 ? naturel(e, P, cumul, demi) : null;
  const pas = Math.max(16, e.l / 2);
  const p = { P, demi, nature, cumul, long, n, pas, loin: new Map(), pres: new Map() };
  const ranger = (index, maille, k, m) => {
    const [a, b] = [P[k], P[k + 1]];
    const i0 = Math.floor((Math.min(a[0], b[0]) - m) / maille);
    const i1 = Math.floor((Math.max(a[0], b[0]) + m) / maille);
    const j0 = Math.floor((Math.min(a[1], b[1]) - m) / maille);
    const j1 = Math.floor((Math.max(a[1], b[1]) + m) / maille);
    // maille trop loin du segment : inutile
    const demiDiag = maille * 0.7072;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1e-9;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const cx = (i + 0.5) * maille - a[0];
        const cz = (j + 0.5) * maille - a[1];
        const t = Math.max(0, Math.min(1, (cx * dx + cz * dz) / l2));
        if (Math.hypot(cx - dx * t, cz - dz * t) > m + demiDiag) continue;
        const cle = i * 65536 + j;
        const l = index.get(cle);
        if (l) l.push(k);
        else index.set(cle, [k]);
      }
    }
  };
  for (let k = 0; k < n - 1; k++) {
    const h = Math.max(demi[k], demi[k + 1]);
    ranger(p.loin, LOIN, k, h + PORTEE);
    ranger(p.pres, pas, k, h + BERGE + 2);
  }
  return p;
}

// Cours naturel : largeur qui grandit avec le débit, inégale d'un endroit à l'autre, évasée à la mer (demi, modifié) ;
// courbe : virage en chaque point (−1 à 1, positif vers la gauche) ; creux : seuils et mouilles (part de la profondeur)
function naturel(e, P, cumul, demi) {
  const n = P.length;
  const long = cumul[n - 1] || 1;
  const nz = makeNoise([...e.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 0x811c9dc5) >>> 0);
  const courbe = new Float32Array(n);
  const creux = new Float32Array(n);
  let cote = n - 1;
  while (cote > 0 && P[cote][2] < 0.06) cote--;
  const mer = P[n - 1][2] < 0;
  for (let k = 0; k < n; k++) {
    const s = cumul[k];
    const l = e.plein ? e.l0 + (e.l - e.l0) * (s / long) : e.l0 + (e.l - e.l0) * (s / long) ** 0.7;
    const v = 1 + 0.55 * fbm(nz, s / (e.l * 5), 3.7, 2) + 0.3 * fbm(nz, s / (e.l * 1.3), 9.1, 2);
    demi[k] = (l / 2) * Math.max(0.6, Math.min(1.5, v)) * (mer ? 1 + (EVASE / 1.5 - 1) * doux(-4.5 * e.l, 1.2 * e.l, s - cumul[cote]) : 1);
    creux[k] = Math.max(0.35, 0.72 + 0.75 * fbm(nz, s / (e.l * 4), 21.3, 2));
    for (const [x, z] of e.gues || []) {
      const g = 1 - doux(e.l * 0.4 + 4, e.l * 1.2 + 14, Math.hypot(P[k][0] - x, P[k][1] - z));
      if (g > 0) creux[k] += (Math.min(creux[k], 0.42 / e.p) - creux[k]) * g;
    }
    // virage lu sur trois largeurs : le petit tremblé du tracé ne compte pas
    let a = k;
    let b = k;
    while (a > 0 && s - cumul[a] < e.l * 1.5) a--;
    while (b < n - 1 && cumul[b] - s < e.l * 1.5) b++;
    const [ux, uz, vx, vz] = [P[k][0] - P[a][0], P[k][1] - P[a][1], P[b][0] - P[k][0], P[b][1] - P[k][1]];
    const q = Math.hypot(ux, uz) * Math.hypot(vx, vz);
    courbe[k] = q > 1e-6 ? Math.max(-1, Math.min(1, ((ux * vz - uz * vx) / q) * 1.6)) : 0;
  }
  return { courbe, creux };
}

// calculs gardés par objet eau (jamais modifié)
const prets = new WeakMap();
function preparer(e) {
  let p = prets.get(e);
  if (!p) {
    p = e.t === 'lac' ? { R: rive(e), cos: Math.cos(e.rot), sin: Math.sin(e.rot) } : preparerCours(e);
    p.b = boiteEau(e);
    prets.set(e, p);
  }
  return p;
}

// Mesure d'une eau en un point : S.e (distance à la rive), S.lvl (niveau), S.lit (sol du fond), S.f (raideur de
// la rive), S.w (part du versant : un cours naturel ne taille que sa vallée, le relief d'origine reprend ensuite) ; faux
// si trop loin
const S = { e: 0, lvl: 0, lit: 0, f: 1, w: 1 };
function mesurer(q, p, x, z, pres) {
  S.f = 1;
  S.w = 1;
  if (q.t === 'lac') {
    const dx = x - q.x;
    const dz = z - q.z;
    const u = (dx * p.cos + dz * p.sin) / q.a;
    const v = dz * p.cos - dx * p.sin;
    const rho = Math.hypot(u, v);
    let a = (Math.atan2(v, u) / TOUR) * ANGLES;
    if (a < 0) a += ANGLES;
    const k = Math.min(ANGLES - 1, Math.floor(a));
    const R = p.R[k] + (p.R[k + 1] - p.R[k]) * (a - k);
    // distance le long de la pente de rho : le lac est étiré dans un sens
    S.e = rho < 1e-6 ? -R : ((rho - R) * rho) / Math.hypot(u / q.a, v);
    if (S.e >= (pres ? BERGE + 2 : PORTEE)) return false;
    S.lvl = q.y;
    if (S.e < 0) {
      const t = Math.min(1, -S.e / Math.min(R * 0.7, 6 + q.p * 4));
      S.lit = q.y - q.p * t * (2 - t);
    }
    return true;
  }
  const l = pres ? p.pres.get(Math.floor(x / p.pas) * 65536 + Math.floor(z / p.pas)) : p.loin.get(Math.floor(x / LOIN) * 65536 + Math.floor(z / LOIN));
  if (!l) return false;
  let best = Infinity;
  let bk = 0;
  let bt = 0;
  const { P, demi } = p;
  for (let i = 0; i < l.length; i++) {
    const k = l[i];
    const a = P[k];
    const b = P[k + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const ex = x - a[0];
    const ez = z - a[1];
    let t = (ex * dx + ez * dz) / (dx * dx + dz * dz || 1e-9);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const rx = ex - dx * t;
    const rz = ez - dz * t;
    const d = Math.sqrt(rx * rx + rz * rz) - (demi[k] + (demi[k + 1] - demi[k]) * t);
    if (d < best) {
      best = d;
      bk = k;
      bt = t;
    }
  }
  if (best >= (pres ? BERGE + 2 : PORTEE)) return false;
  S.e = best;
  S.lvl = P[bk][2] + (P[bk + 1][2] - P[bk][2]) * bt;
  const { nature } = p;
  if (nature) {
    // dehors du virage (1) : rive rongée, raide, eau profonde ; dedans (−1) : grève en pente douce
    const [a, b] = [P[bk], P[bk + 1]];
    const cote = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]));
    const v = -cote * (nature.courbe[bk] + (nature.courbe[bk + 1] - nature.courbe[bk]) * bt);
    S.f = v > 0 ? 0.6 + 1.5 * v : 0.6 + 0.42 * v;
    const larg = q.l * 0.5;
    S.w = 1 - doux(6 + larg * 0.7, 26 + larg * 2.4, best);
    if (best < 0) {
      const h = demi[bk] + (demi[bk + 1] - demi[bk]) * bt;
      const c = Math.min(1, 1 + best / h);
      const m = nature.creux[bk] + (nature.creux[bk + 1] - nature.creux[bk]) * bt;
      S.lit = S.lvl - q.p * Math.max(0.12, m) * Math.min(1, 0.3 + (1.4 * h) / q.l) * (1 - c ** (v > 0 ? 2 + 2.5 * v : 2 + 0.7 * v)) * (1 + 0.75 * v * c);
    }
    return true;
  }
  if (best < 0) {
    const h = demi[bk] + (demi[bk + 1] - demi[bk]) * bt;
    const c = 1 + best / h; // 0 au milieu, 1 à la rive
    // source étroite : moins profonde, en proportion
    S.lit = S.lvl - q.p * Math.min(1, 0.3 + (1.4 * h) / q.l) * (1 - c * c);
  }
  return true;
}

// sol h (m) en un point absolu, une fois l'eau posée. pres : seulement l'eau et sa berge (relief au mètre, sur une
// grille de 4 m qui porte déjà les talus). digue : baisse (m) des berges relevées ; Infinity : aucune
// part : part du versant et de la digue permise ici (masque du plan : 0 au bord des rivières et lacs d'origine, qui
// gardent leurs berges) ; le lit, lui, est toujours creusé.
// marge : relief au pas large (vu de loin) ; ses sommets passent sous l'eau jusqu'à `marge` mètres de la rive, sinon
// ses grands triangles couvriraient une rivière plus étroite qu'eux
export function solEaux(eaux, x, z, h, { pres = false, digue = 0, marge = 0, part = 1 } = {}) {
  let lit = Infinity;
  let haut = Infinity;
  let bas = -Infinity;
  for (const q of eaux) {
    const p = prets.get(q) || preparer(q);
    const { b } = p;
    if (x <= b[0] || x >= b[2] || z <= b[1] || z >= b[3] || !mesurer(q, p, x, z, pres)) continue;
    // eau perchée dans la roche (lac suspendu, grande chute) : la paroi tient l'eau ; ni digue ni vallon au-delà de la rive
    if (q.roche && S.e > 0) S.w *= 1 - doux(5, 16, S.e);
    if (S.e < 0) lit = Math.min(lit, S.lit);
    else if (S.e < marge) lit = Math.min(lit, S.lvl - 0.4);
    else {
      const t = S.lvl + talus(S.e, S.f);
      if (S.w > 0) haut = Math.min(haut, S.w === 1 ? t : h + (Math.min(h, t) - h) * S.w);
      // près du niveau de la mer, la digue s'efface : l'embouchure reste ouverte
      // cours naturel : pas de digue en mer, son embouchure reste un chenal
      // et là où ce plan est sous la mer (fond de l'île voisine), rien à retenir : la terre est dans un autre plan
      const t2 = q.l0 ? doux(-3, -0.5, h) : doux(-9, -4, h);
      if (digue !== Infinity && t2 > 0 && !(q.l0 && S.lvl < 0.1) && !(q.roche && S.e > BERGE + 2)) {
        const d = S.lvl + berge(S.e, S.f) - 3 * (1 - doux(0.05, 0.5, S.lvl)) - digue;
        bas = Math.max(bas, t2 < 1 ? h + (d - h) * t2 : d);
      }
    }
  }
  let y = h < bas ? bas : h;
  if (y > haut) y = haut;
  if (part !== 1) y = h + (y - h) * part;
  return y > lit ? lit : y;
}

// eau douce au-dessus d'un point : niveau (m), 0 s'il n'y en a pas (la mer). Au bord, l'eau la plus haute gagne
export function niveauEaux(eaux, x, z) {
  let n = 0;
  for (const q of eaux) {
    const p = prets.get(q) || preparer(q);
    const { b } = p;
    if (x <= b[0] || x >= b[2] || z <= b[1] || z >= b[3] || !mesurer(q, p, x, z, true)) continue;
    if (S.e < 0 && S.lvl > n) n = S.lvl;
  }
  return n;
}

// relief à 4 m tel qu'il est dessiné : h, abaissé sous l'eau à `marge` mètres de la rive au plus (voir solEaux)
export function coupeEaux(eaux, x, z, h, marge) {
  for (const q of eaux) {
    const p = prets.get(q) || preparer(q);
    const { b } = p;
    if (x <= b[0] || x >= b[2] || z <= b[1] || z >= b[3] || !mesurer(q, p, x, z, true)) continue;
    if (S.e < marge && S.lvl - 0.4 < h) h = S.lvl - 0.4;
  }
  return h;
}

// une de ces eaux peut-elle changer le sol ici ?
export const procheEaux = (eaux, x, z) => eaux.some((q) => {
  const p = prets.get(q) || preparer(q);
  const { b } = p;
  return x > b[0] && x < b[2] && z > b[1] && z < b[3] && mesurer(q, p, x, z, false);
});

// case d'eau d'un plan (gen/hydro.js) : 0 sec, 1 lac, 2 cours d'eau
export function natureEaux(eaux, x, z) {
  let n = 0;
  for (const q of eaux) {
    const p = prets.get(q) || preparer(q);
    const { b } = p;
    if (x <= b[0] || x >= b[2] || z <= b[1] || z >= b[3] || !mesurer(q, p, x, z, true)) continue;
    if (S.e >= 0 || S.lvl <= 0) continue;
    if (q.t === 'lac') return 1;
    n = 2;
  }
  return n;
}

export const toucheEaux = (eaux, x0, z0, x1, z1) => eaux.some((e) => {
  const { b } = prets.get(e) || preparer(e);
  return b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0;
});

// eau sous un point (la plus petite), à `marge` mètres près ; null
export function eauSous(eaux, x, z, marge = 0) {
  let out = null;
  let taille = Infinity;
  for (const q of eaux) {
    const p = prets.get(q) || preparer(q);
    if (!mesurer(q, p, x, z, marge < BERGE) || S.e > marge) continue;
    const t = q.t === 'lac' ? q.r * 2 : q.l;
    if (t < taille) {
      taille = t;
      out = q;
    }
  }
  return out;
}

// contour absolu d'un lac, à `marge` mètres de sa rive : [[x, z]]
export function contourLac(L, points = 120, marge = 0) {
  const p = prets.get(L) || preparer(L);
  const out = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * TOUR;
    const f = (i / points) * ANGLES;
    const k = Math.min(ANGLES - 1, Math.floor(f));
    // marge en mètres, comme la distance à la rive (mesurer) : la même tout autour d'un lac allongé
    const R = p.R[k] + (p.R[k + 1] - p.R[k]) * (f - k) + marge * Math.hypot(Math.cos(a) / L.a, Math.sin(a));
    const u = Math.cos(a) * R * L.a;
    const v = Math.sin(a) * R;
    out.push([L.x + u * p.cos - v * p.sin, L.z + u * p.sin + v * p.cos]);
  }
  return out;
}

// tracé adouci d'un cours d'eau : { P: [[x, z, niveau]], demi, cumul, long }
export const traceCours = (e) => prets.get(e) || preparer(e);

// ---------------------------------------------------------------------------
// Niveau naturel d'un lac : assez bas pour que l'eau tienne sur presque toute sa rive (une digue ferme le reste)
export function niveauLac(L, sol) {
  const h = contourLac(L, 72, 2).map(([x, z]) => sol(x, z)).sort((a, b) => a - b);
  return h[Math.floor(h.length * 0.2)] - 0.35;
}

// Cours d'eau à partir d'un trait dessiné ([[x, z]], dans un sens ou dans l'autre).
//   l : largeur ; sol(x, z) : relief sans ce cours d'eau ; eau(x, z) : niveau de l'eau douce déjà là, 0 sinon
// Il coule vers le bas : le trait est retourné s'il le faut. Le niveau ne remonte jamais : une bosse sur le trajet
// est creusée. Renvoie { pts, plein, debut, fin ('mer', 'eau' ou null), gorge (m creusés au plus) } ou { refus }.
export function tracer(trait, { l, sol, eau = () => 0 }) {
  const propre = trait.filter((q, k) => !k || Math.hypot(q[0] - trait[k - 1][0], q[1] - trait[k - 1][1]) > 0.5);
  let long = 0;
  for (let k = 1; k < propre.length; k++) long += Math.hypot(propre[k][0] - propre[k - 1][0], propre[k][1] - propre[k - 1][1]);
  if (propre.length < 2 || long < Math.max(16, l)) return { refus: 'court' };
  // points réguliers, main qui tremble lissée ; un fleuve ne tourne pas plus serré que sa largeur
  const pas = Math.max(5, Math.min(20, l * 0.5), long / (POINTS_MAX - 20));
  let P = [];
  let reste = 0;
  for (let k = 1; k < propre.length; k++) {
    const [a, b] = [propre[k - 1], propre[k]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = reste; s < d; s += pas) P.push([a[0] + ((b[0] - a[0]) * s) / d, a[1] + ((b[1] - a[1]) * s) / d]);
    reste = (((reste - d) % pas) + pas) % pas;
  }
  P.push(propre.at(-1).slice());
  const tours = Math.min(200, 4 + Math.ceil((l / pas) ** 2 * 1.5));
  for (let t = 0; t < tours; t++) P = P.map((q, k) => (!k || k === P.length - 1 ? q : [0, 1].map((c) => q[c] * 0.5 + (P[k - 1][c] + P[k + 1][c]) * 0.25)));
  // surface : eau déjà là, ou sol ; mer : sous l'eau salée
  const surface = (x, z) => Math.max(eau(x, z), sol(x, z));
  const enMer = (q) => eau(q[0], q[1]) <= 0 && sol(q[0], q[1]) < -0.3;
  const moyenne = (liste) => liste.reduce((s, q) => s + Math.max(0, surface(q[0], q[1])), 0) / liste.length;
  if (P.every(enMer)) return { refus: 'mer' };
  const bout = Math.max(1, Math.round(P.length * 0.08));
  const mer0 = enMer(P[0]);
  const mer1 = enMer(P.at(-1));
  if ((mer0 && !mer1) || (mer0 === mer1 && moyenne(P.slice(-bout)) > moyenne(P.slice(0, bout)) + 0.3)) P.reverse();
  // ce qui précède la terre est en mer : retiré ; après la côte, le lit s'éteint au large
  while (P.length > 2 && enMer(P[0])) P.shift();
  const cote = P.findIndex((q, k) => enMer(q) && P.slice(k, k + Math.ceil(30 / pas)).every(enMer));
  if (cote >= 0) P = P.slice(0, Math.min(P.length, cote + Math.ceil(Math.max(40, l * 1.5) / pas) + 1));
  if (P.length < 2) return { refus: 'court' };
  return niveler(P, { l, sol, eau });
}

// Niveaux d'un tracé orienté de l'amont à l'aval ([[x, z, …]]) : à la pose, puis chaque fois que le relief, la
// largeur, le tracé ou une eau reliée change. Même résultat que tracer.
export function niveler(P, { l, sol, eau = () => 0 }) {
  let long = 0;
  for (let k = 1; k < P.length; k++) long += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  const pas = long / (P.length - 1) || 1;
  const surface = (x, z) => Math.max(eau(x, z), sol(x, z));
  const enMer = (q) => eau(q[0], q[1]) <= 0 && sol(q[0], q[1]) < -0.3;
  const cote = P.findIndex((q, k) => enMer(q) && P.slice(k, k + Math.ceil(30 / pas)).every(enMer));
  const source = eau(P[0][0], P[0][1]);
  const arrivee = cote >= 0 ? 0 : eau(P.at(-1)[0], P.at(-1)[1]);
  const fin = cote >= 0 ? 'mer' : arrivee > 0 ? 'eau' : null;
  // dans une autre eau, la surface passe un peu dessous (deux surfaces au même niveau scintilleraient)
  let entree = P.length;
  if (arrivee > 0) while (entree > 0 && eau(P[entree - 1][0], P[entree - 1][1]) > 0) entree--;
  const plancher = Math.max(0.04, arrivee - 0.3);
  let niveau = Infinity;
  let gorge = 0;
  const pts = P.map(([x, z], k) => {
    if (cote >= 0 && k >= cote) return [x, z, Math.max(-0.8, 0.04 - ((k - cote) * pas) / 45)];
    const a = P[Math.max(0, k - 1)];
    const b = P[Math.min(P.length - 1, k + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / d;
    const nz = (b[0] - a[0]) / d;
    let g = Infinity;
    let haut = -Infinity;
    for (const u of [-0.55, -0.28, 0, 0.28, 0.55]) {
      const h = surface(x + nx * u * l, z + nz * u * l);
      g = Math.min(g, h);
      haut = Math.max(haut, h);
    }
    const n = eau(x, z);
    niveau = Math.max(plancher, Math.min(niveau - 0.002 * pas, n > 0 ? n - 0.1 - (k > entree ? Math.min(0.2, (k - entree) * pas * 0.02) : 0) : g - 0.25));
    gorge = Math.max(gorge, haut - niveau);
    return [x, z, niveau];
  });
  return { pts, plein: source > 0, debut: source > 0 ? 'eau' : null, fin, gorge };
}

// Déforme un tracé : le point saisi suit la souris, ses voisins de moins en moins (portee, m)
export function tirer(pts, k, dx, dz, portee) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return pts.map(([x, z], i) => {
    const w = 1 - doux(0, portee, Math.abs(s[i] - s[k]));
    return [x + dx * w, z + dz * w];
  });
}
