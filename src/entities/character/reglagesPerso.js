// Bascules A/B du chantier « cheveux et vêtements vivants » (28/11/2026). Le personnage les lit à chaque
// image ; le pipeline les expose dans ses réglages (Pipeline.settings.cheveux et .tissus, accesseurs) et le
// banc de rendu les bascule (Pipeline.PASSES : coupé = 0, actif = null, la valeur par défaut).
//   cheveux : 0 coupé (mèches d'origine), 1 détail sur la frange seule (prototype), 2 toute la coupe
//   tissus  : 0 coupé (jupe et robe sur le pendule d'origine), 1 jupe et robe simulées (prototype)
export const DEFAUT_PERSO = { cheveux: 1, tissus: 1 };
export const PERSO = { ...DEFAUT_PERSO };

// null (ou rien) : la valeur par défaut
export function reglerPerso(cle, v) {
  PERSO[cle] = v === null || v === undefined ? DEFAUT_PERSO[cle] : Number(v);
}
