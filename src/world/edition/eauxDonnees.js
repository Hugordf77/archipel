// Eaux douces posées dans l'Atelier (docs/atelier-monde/PLAN.md, 3e) : lacs, ruisseaux, rivières et fleuves. Leurs
// données et leurs bornes. Module sans dépendance (couche.js le lit, donc aussi le serveur de dev) ; le lit, les
// berges et le niveau qu'elles donnent sont dans eaux.js.
//
// Un lac : { id, t: 'lac', x, z, y, r, a, rot, p, graine }.
//   x, z    centre (m, absolu)              y       niveau de l'eau (m)
//   r       demi-largeur (m)                a       allonge : demi-longueur = r × a, le long de l'axe `rot`
//   p       profondeur (m)                  graine  dessin de la rive
// Un cours d'eau : { id, t: 'cours', l, l0, p, plein, pts: [[x, z, y]] }.
//   l       largeur (m) en aval             p       profondeur (m) au milieu
//   plein   même largeur dès l'amont (il sort d'un lac) ; sinon il naît étroit et s'élargit
//   l0      largeur (m) à la source : cours naturel (scripts/monde/rivieres.mjs), aux rives inégales, qui s'élargit avec ce
//           qu'il reçoit et s'évase à l'embouchure ; absent : largeur régulière
//   roche   lac ou cours perché dans la roche : ni digue en pente ni vallon autour, la falaise reste franche
//   gues    [[x, z]] : là où un sentier traverse, l'eau n'arrive qu'aux genoux (cours naturel seulement)
//   pts     de l'amont à l'aval, y : niveau de l'eau, jamais montant ; sous 0 à l'embouchure (la mer le recouvre)
// Un objet n'est jamais modifié : on le remplace (eaux.js garde ses calculs par objet).
export const MODELES_EAU = {
  etang: { nom: 'Étang', t: 'lac', r: 18, a: 1.2, p: 2 },
  lac: { nom: 'Lac', t: 'lac', r: 90, a: 1.4, p: 8 },
  ruisseau: { nom: 'Ruisseau', t: 'cours', l: 4 },
  riviere: { nom: 'Rivière', t: 'cours', l: 14 },
  fleuve: { nom: 'Fleuve', t: 'cours', l: 60 },
};
export const RAYON_LAC = [6, 1200];
export const ALLONGE_LAC = [1, 4];
export const LARGEUR = [2, 250];
export const PROFONDEUR = [0.4, 40];
export const LONG_LAC_MAX = 2400;
export const EAUX_MAX = 300;
export const POINTS_MAX = 420;
// au-delà de cette distance (m) de la rive, une eau ne change plus le sol
export const PORTEE = 120;
// embouchure d'un cours naturel : autant de fois sa largeur courante, au plus
export const EVASE = 2.4;
// niveau le plus bas d'un lac (m) : au-dessus de la mer
export const NIVEAU_MIN = 0.4;

const arrondi = (v, p) => Math.round(v * p) / p + 0; // + 0 : jamais de zéro négatif, que JSON perdrait
const borner = (v, [a, b]) => Math.max(a, Math.min(b, v));

// profondeur naturelle d'un cours d'eau large de l mètres
export const profondeurDe = (l) => arrondi(l <= 12 ? 0.35 + l * 0.09 : 1.43 + (l - 12) * 0.045, 100);
export const nomEau = (e) => (e.t === 'lac' ? (e.r < 30 ? 'Étang' : 'Lac') : e.l < 8 ? 'Ruisseau' : e.l < 30 ? 'Rivière' : 'Fleuve');

// eau propre : bornes, arrondis (même valeur ici, dans le fichier et dans le Worker)
export function creerEau(e) {
  const nombres = (o, cles) => {
    for (const k of cles) if (!Number.isFinite(o[k])) throw new Error(`eau ${o.id} : ${k} invalide`);
    return o;
  };
  if (e.t === 'lac') {
    const r = arrondi(borner(e.r ?? 90, RAYON_LAC), 10);
    const tour = Math.PI * 2;
    return nombres({
      id: String(e.id), t: 'lac', x: arrondi(e.x, 10), z: arrondi(e.z, 10), y: arrondi(Math.max(NIVEAU_MIN, e.y ?? 0), 100), r,
      a: arrondi(borner(e.a ?? 1, [1, Math.min(ALLONGE_LAC[1], Math.max(1, LONG_LAC_MAX / r))]), 100),
      rot: arrondi((((e.rot || 0) % tour) + tour) % tour, 1000), p: arrondi(borner(e.p ?? 6, PROFONDEUR), 100), graine: (e.graine ?? 1) >>> 0, ...(e.roche ? { roche: true } : {}),
    }, ['x', 'z', 'y', 'r', 'a', 'rot', 'p']);
  }
  if (e.t !== 'cours') throw new Error(`eau inconnue : ${e.t}`);
  if (!Array.isArray(e.pts) || e.pts.length < 2 || e.pts.length > POINTS_MAX) throw new Error(`eau ${e.id} : tracé invalide`);
  const l = arrondi(borner(e.l, LARGEUR), 10);
  let bas = Infinity;
  const pts = e.pts.map((q) => {
    if (!Array.isArray(q) || q.length !== 3 || !q.every(Number.isFinite)) throw new Error(`eau ${e.id} : point invalide`);
    bas = Math.min(bas, arrondi(q[2], 100));
    return [arrondi(q[0], 10), arrondi(q[1], 10), bas];
  });
  return nombres({ id: String(e.id), t: 'cours', l, p: arrondi(borner(e.p ?? profondeurDe(l), PROFONDEUR), 100), plein: !!e.plein, ...(e.roche ? { roche: true } : {}), ...(e.l0 ? { l0: arrondi(borner(e.l0, [1, l]), 10), ...(e.gues?.length ? { gues: e.gues.map(([x, z]) => [arrondi(x, 1), arrondi(z, 1)]) } : {}) } : {}), pts }, ['l', 'p']);
}

// boîte absolue du sol qu'une eau peut changer (berges et talus compris)
export function boiteEau(e) {
  if (e.t === 'lac') {
    const c = Math.abs(Math.cos(e.rot));
    const s = Math.abs(Math.sin(e.rot));
    const R = e.r * 1.4;
    const dx = Math.hypot(R * e.a * c, R * s) + PORTEE;
    const dz = Math.hypot(R * e.a * s, R * c) + PORTEE;
    return [e.x - dx, e.z - dz, e.x + dx, e.z + dz];
  }
  const m = (e.l / 2) * (e.l0 ? EVASE : 1) + PORTEE;
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of e.pts) b = [Math.min(b[0], x - m), Math.min(b[1], z - m), Math.max(b[2], x + m), Math.max(b[3], z + m)];
  return b;
}

export function lireEaux(liste) {
  if (liste === undefined) return [];
  if (!Array.isArray(liste) || liste.length > EAUX_MAX) throw new Error('liste d’eaux invalide');
  const out = liste.map(creerEau);
  if (new Set(out.map((e) => e.id)).size !== out.length) throw new Error('eaux : identifiant en double');
  return out;
}
