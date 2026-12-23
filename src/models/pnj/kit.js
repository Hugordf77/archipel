// Identifiants de contour d'un PNJ (DA § 5) : cinq valeurs distinctes de 1 à 250 (/255) tirées de la graine
// (comme nextId ; jamais celles du joueur, 251 à 255) : corps (vêtement du buste), membres (peau), tête
// (crâne et visage, soudés), cheveux, garnitures (cols, revers, semelles, rubans)
export function idsPnj(graine) {
  const v = (k) => ((((graine >>> 0) % 250) + k * 53) % 250 + 1) / 255;
  return { body: v(0), limb: v(1), head: v(2), hair: v(3), trim: v(4) };
}
