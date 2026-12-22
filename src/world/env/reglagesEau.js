// Réglage de l'eau pendant sa refonte (22/12/2026) : 1 = nouvelle eau, 0 = ancienne (eauAncienne.js). Lu et changé par
// Pipeline.settings.eau (bascule A/B « eau ») ; à part de water.js pour que le pipeline n'importe pas le monde.
// qualite : celle du pipeline ; 'low' : ni copie de la scène ni reflets du décor.
export const EAU = { nouvelle: true, change: null, qualite: 'medium' };

export function reglerEau(v) {
  const n = v === null || v === undefined || +v > 0;
  if (n === EAU.nouvelle) return;
  EAU.nouvelle = n;
  EAU.change?.();
}
