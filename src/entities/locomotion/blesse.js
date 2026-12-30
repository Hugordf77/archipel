// Le corps du joueur quand un coup l'atteint, et tant qu'il a mal (pur : ni Three.js ni DOM).
// Le choc : le buste part dans le sens du coup, la tête suit en retard et fouette, puis il se plie sur ses côtes. La douleur (p.mal,
// 0 à 1 ; gameplay/Vie.js) : voûté, une main sur les côtes, le souffle court, un pas sur deux qui traîne.
// p : chocT (s depuis le coup), chocAv et chocLat (sens du coup dans son repère : + vers l'avant, + vers sa gauche), chocF (0 à 1).

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const doux = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// départ d'un bloc, puis un aller et retour qui s'amortit
const fouet = (t, monte, tombe, w) => (t <= 0 ? 0 : t < monte ? doux(0, monte, t) : Math.exp(-(t - monte) * tombe) * Math.cos((t - monte) * w));

export const CHOC_DUREE = 1.3; // s : au-delà, le corps n'en garde rien
const Q = { corps: 0, tete: 0, plie: 0 };

export function choc(p, out = Q) {
  const t = p.chocT ?? 9;
  const f = t < CHOC_DUREE ? p.chocF || 0 : 0;
  out.corps = f * fouet(t, 0.07, 6, 8);
  out.tete = f * fouet(t - 0.035, 0.09, 5, 9);
  // la douleur le plie, un peu après
  out.plie = f > 0 ? (0.55 + 0.45 * f) * doux(0.12, 0.3, t) * (1 - doux(0.5, CHOC_DUREE, t)) : 0;
  return out;
}

/** Épée en main, en garde : V est la pose de combat (combatPose.js), en repères de cible. */
export function blesserGarde(V, p, T) {
  const c = choc(p);
  const m = p.mal || 0;
  const plie = Math.max(c.plie, 0.62 * m);
  const av = p.chocAv || 0;
  const lat = p.chocLat || 0;
  const souffle = Math.sin((p.now || 0) * 4.6) * m;
  V.corps[0] += 0.26 * av * c.corps + 0.05 * plie;
  V.corps[1] -= 0.24 * lat * c.corps;
  V.buste[0] += 0.7 * lat * c.corps;
  V.buste[1] += 0.5 * av * c.corps + 0.52 * plie + 0.03 * souffle;
  V.bassin[1] += 0.05 * Math.abs(c.corps) + 0.11 * plie;
  const hoche = 0.85 * av * c.tete + 0.1 * plie - 0.03 * souffle;
  T.headX += hoche * 0.65;
  T.neckX += hoche * 0.35;
  T.headY -= 0.45 * lat * c.tete;
  // la main libre s'envole, puis se serre sur les côtes
  const envol = Math.max(0, c.corps);
  V.libre[0] -= 40 * envol;
  V.libre[1] += 46 * envol;
  const k = Math.min(1, 1.25 * plie);
  V.libre[0] += (COTES[0] - V.libre[0]) * k;
  V.libre[1] += (COTES[1] - V.libre[1]) * k;
  V.libre[2] += (COTES[2] - V.libre[2]) * k;
  // l'épée pèse
  V.main[1] -= 16 * plie + 14 * envol;
  V.lame[1] -= 22 * plie;
}
export const COTES = [24, -58, 0.5]; // main gauche sur les côtes : azimut, élévation (degrés), allonge

/** Debout, en marche ou en course : T, valeurs d'articulations. */
export function blesserSol(T, p) {
  const c = choc(p);
  const m = p.mal || 0;
  if (!m && !c.corps && !c.plie) return;
  const v = Math.hypot(p.v || 0, p.vLat || 0);
  const k = Math.max(c.plie, m) * (1 - 0.65 * doux(3, 7, v)); // lancé, il serre les dents
  const av = p.chocAv || 0;
  const lat = p.chocLat || 0;
  const now = p.now || 0;
  const souffle = Math.sin(now * 4.6) * m;
  T.torsoX += 0.45 * av * c.corps + 0.4 * k + 0.04 * souffle;
  T.torsoY += 0.4 * lat * c.corps - 0.1 * k;
  T.torsoZ -= 0.26 * lat * c.corps + 0.11 * k;
  T.headX += 0.6 * av * c.tete + 0.1 * k - 0.03 * souffle;
  T.headY -= 0.4 * lat * c.tete;
  T.headZ -= 0.08 * k;
  // il boite : le pas du côté blessé est plus court, et le corps tombe dessus
  const pas = Math.sin(p.phase || 0) * clamp(v / 1.2, 0, 1) * k;
  T.bodyRoll += 0.07 * pas;
  T.thighL *= 1 - 0.32 * k * clamp(v / 1.2, 0, 1);
  // main gauche sur les côtes ; le bras droit pend
  T.armLX += (MAIN_COTES.armLX - T.armLX) * k;
  T.armLZ += (MAIN_COTES.armLZ - T.armLZ) * k;
  T.foreL += (MAIN_COTES.foreL - T.foreL) * k;
  T.armRX *= 1 - 0.45 * k;
}
export const MAIN_COTES = { armLX: 0.3, armLZ: 0.16, foreL: -1.75 };
