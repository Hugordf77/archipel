// Bascules A/B du chantier « cheveux et vêtements vivants » (28/11/2026). Le personnage les lit à chaque
// image ; le pipeline les expose dans ses réglages (Pipeline.settings.cheveux et .tissus, accesseurs) et le
// banc de rendu les bascule (Pipeline.PASSES : coupé = 0, actif = null, la valeur par défaut).
//   cheveux : 0 coupé (mèches d'origine), 1 détail sur la frange seule (prototype), 2 toute la coupe
//   tissus  : 0 coupé (jupe et robe sur le pendule d'origine), 1 jupe et robe simulées (prototype)
//   meches  : 0 coupé (quatre groupes sur leurs os à ressort), 1 mèches simulées une à une (cheveuxVivants.js)
//   fils    : 0 coupé (les lames seules), 1 filaments de cheveux sur la coupe (filaments.js ; demande meches)
//   modele  : 0 version de secours (sculpte.gen.js, coupe dessinée), 1 modèle renforcé (persoModele.js) ; pris en compte au
//             prochain setAvatar
//   visage  : 0 coupé (peau et yeux d'avant le 23/12/2026), 1 peau, lèvres et yeux détaillés (render/shaders/peau.js)
export const DEFAUT_PERSO = { cheveux: 2, tissus: 1, meches: 1, fils: 1, modele: 1, visage: 1 };
export const PERSO = { ...DEFAUT_PERSO };

// null (ou rien) : la valeur par défaut
export function reglerPerso(cle, v) {
  PERSO[cle] = v === null || v === undefined ? DEFAUT_PERSO[cle] : Number(v);
}
