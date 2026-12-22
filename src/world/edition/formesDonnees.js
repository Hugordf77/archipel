// Formes de relief posées dans l'Atelier (docs/atelier-monde/PLAN.md, 3b) : leurs données et leurs bornes. Module
// sans dépendance (couche.js le lit, donc aussi le serveur de dev) ; le relief qu'elles donnent est dans formes.js.
//
// Une forme : { id, t, x, z, y, h, r, a, rot, graine, gardes }.
//   t       type (TYPES)                      x, z    centre (m, absolu)
//   y       sol sous le centre à la pose (m)  h       hauteur (profondeur d'une cuvette) (m)
//   r       demi-largeur (m)                  a       allonge : demi-longueur = r × a, le long de l'axe `rot`
//   graine  tirage du dessin                  gardes  disques [x, z, rayon] que la forme contourne (objets posés)
// Un objet n'est jamais modifié : on le remplace (formes.js garde ses calculs par objet).
export const TYPES = {
  mont: { nom: 'Montagne', h: 140, r: 300, a: 1 },
  chaine: { nom: 'Chaîne', h: 150, r: 240, a: 3 },
  colline: { nom: 'Colline', h: 25, r: 140, a: 1 },
  plateau: { nom: 'Plateau', h: 40, r: 180, a: 1.3, niveau: true },
  cuvette: { nom: 'Cuvette', h: 15, r: 120, a: 1 },
  volcan: { nom: 'Volcan', h: 200, r: 380, a: 1 },
  piton: { nom: 'Piton', h: 45, r: 50, a: 1, niveau: true },
  dunes: { nom: 'Dunes', h: 12, r: 250, a: 1.4 },
};
export const HAUTEUR = [2, 500];
export const RAYON_FORME = [20, 900];
export const ALLONGE = [1, 4];
// demi-longueur la plus grande (m)
export const LONG_MAX = 1800;
export const FORMES_MAX = 200;

const arrondi = (v, p) => Math.round(v * p) / p + 0; // + 0 : jamais de zéro négatif, que JSON perdrait
const borner = (v, [a, b]) => Math.max(a, Math.min(b, v));

// forme propre : bornes, arrondis (même valeur ici, dans le fichier et dans le Worker)
export function creerForme(f) {
  const T = TYPES[f.t];
  if (!T) throw new Error(`forme inconnue : ${f.t}`);
  const r = arrondi(borner(f.r ?? T.r, RAYON_FORME), 10);
  const tour = Math.PI * 2;
  const out = {
    id: String(f.id), t: f.t, x: arrondi(f.x, 10), z: arrondi(f.z, 10), y: arrondi(f.y ?? 0, 10), h: arrondi(borner(f.h ?? T.h, HAUTEUR), 10), r,
    a: arrondi(borner(f.a ?? T.a, [ALLONGE[0], Math.min(ALLONGE[1], Math.max(1, LONG_MAX / r))]), 100),
    rot: arrondi((((f.rot || 0) % tour) + tour) % tour, 1000), graine: (f.graine ?? 1) >>> 0,
    gardes: (f.gardes || []).map((g) => g.map((v) => arrondi(v, 10))),
  };
  for (const k of ['x', 'z', 'y', 'h', 'r', 'a', 'rot']) if (!Number.isFinite(out[k])) throw new Error(`forme ${out.id} : ${k} invalide`);
  for (const g of out.gardes) if (g.length !== 3 || !g.every(Number.isFinite)) throw new Error(`forme ${out.id} : garde invalide`);
  return out;
}

// boîte absolue d'une forme
export function boiteForme(f) {
  const c = Math.abs(Math.cos(f.rot));
  const s = Math.abs(Math.sin(f.rot));
  const l = f.r * f.a;
  const dx = Math.hypot(l * c, f.r * s);
  const dz = Math.hypot(l * s, f.r * c);
  return [f.x - dx, f.z - dz, f.x + dx, f.z + dz];
}

export function lireFormes(liste) {
  if (liste === undefined) return [];
  if (!Array.isArray(liste) || liste.length > FORMES_MAX) throw new Error('liste de formes invalide');
  const out = liste.map(creerForme);
  if (new Set(out.map((f) => f.id)).size !== out.length) throw new Error('formes : identifiant en double');
  return out;
}
