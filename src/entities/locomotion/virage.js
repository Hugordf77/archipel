// Le corps dans le virage (22/12/2026) : ce qui se passe entre la commande et la pose. La tête part la première vers la
// nouvelle direction, les épaules suivent, le bassin en dernier (il tourne avec le corps du moteur) ; en courbe tenue, le
// regard vise plus loin dans la courbe. L'inclinaison du moteur est avancée de son propre retard, pour que le corps
// penche au début du virage et se redresse à sa sortie, pas après.
// Pur (ni THREE ni DOM). Convention du moteur : positif = virage à gauche = vers le x local +.

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const doux = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const VIRAGE = {
  vise: 0.75, // part de l'écart entre le cap et la direction demandée que la tête va chercher
  avance: 0.24, // s : le regard devance le cap de ce que le corps tournera dans ce temps
  teteMax: 1.0, // rad, tête et épaules comprises
  tete: 17, // rad/s : ressorts critiques, de la tête au bassin
  epaules: 11,
  bassin: 8,
  partEpaules: 0.42, // part du regard que prennent les épaules…
  partBassin: 0.12, // … et le bassin
  avancePenche: 0.075, // s : avance sur le ressort d'inclinaison du moteur
  serreDe: 3.5, // m/s² d'accélération latérale où la foulée commence à se resserrer…
  serreA: 14, // … et où elle l'est tout à fait
  foulee: 0.17, // part de foulée perdue au plus serré (la cadence monte d'autant)
};

// À quel point le virage est serré, de 0 à 1, d'après l'accélération latérale (m/s²)
export const serrage = (aLat) => doux(VIRAGE.serreDe, VIRAGE.serreA, Math.abs(aLat || 0));

// Part de la foulée gardée dans le virage : appuis plus courts et plus rapprochés
export const fouleeVirage = (aLat) => 1 - VIRAGE.foulee * serrage(aLat);

// ressort critique, solution exacte : mêmes valeurs à toute cadence d'image pour une cible constante
function ressort(o, cible, w, dt) {
  const x = o.x - cible;
  const a = o.v + w * x;
  const e = Math.exp(-w * dt);
  o.x = cible + (x + a * dt) * e;
  o.v = (o.v - w * a * dt) * e;
  return o.x;
}

export const creerVirage = () => ({
  t: { x: 0, v: 0 }, e: { x: 0, v: 0 }, b: { x: 0, v: 0 }, sens: 0,
  tete: 0, epaules: 0, bassin: 0, devers: 0, serre: 0,
});

// Une image. p : instantané du moteur (Player.loco) ; max : plafond d'inclinaison. Rend V, à passer à la pose :
//   tete, epaules, bassin (rad, chacun compté depuis le cap du corps), devers (inclinaison), serre (0 à 1)
export function pasVirage(V, p, dt, max = 0.6) {
  const C = VIRAGE;
  const sol = p.grounded !== false && !p.swim;
  let vise = p.inputAngle || 0;
  // demi-tour (±180°) : la tête reste du côté où elle est partie, elle ne traverse pas
  if (Math.abs(vise) > 2.6 && V.sens && Math.sign(vise) !== V.sens) vise += V.sens * Math.PI * 2;
  V.sens = Math.abs(vise) > 0.5 ? Math.sign(vise) : 0;
  const but = borne(vise * C.vise + (sol ? (p.omega || 0) * C.avance : 0), -C.teteMax, C.teteMax);
  V.tete = ressort(V.t, but, C.tete, dt);
  V.epaules = ressort(V.e, but * C.partEpaules, C.epaules, dt);
  V.bassin = ressort(V.b, but * C.partBassin, C.bassin, dt);
  V.devers = borne((p.bank || 0) + (p.bankVel || 0) * C.avancePenche, -max, max);
  V.serre = sol ? serrage(p.aLat) : 0;
  return V;
}
