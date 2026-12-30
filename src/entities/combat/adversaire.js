// Le joueur vu par un ennemi, et ce qu'un coup arrêté lui fait : partagé par le jeu (app/Game.js) et le simulateur de duels
// (tests/aides/duel.js), pour que l'un et l'autre jouent les mêmes règles.
const ETATS = {
  GUARD: 'garde', DODGE: 'esquive', FLIP: 'esquive', ROLL: 'esquive', PASSE: 'esquive', APPUI: 'air', EXPLOIT: 'esquive', SLASH: 'frappe', LEAP: 'frappe', SLAM: 'frappe',
  JUMP: 'air', FALL: 'air', TOUCHE: 'libre', TRIP: 'terre', FALLEN: 'terre', GETUP: 'terre', PRIS: 'terre',
};
// état du moteur (locomotion/motor.js) → ce qui se voit de loin
export const etatVisible = (etat) => ETATS[etat] || 'libre';
export const A_TERRE = new Set(['TRIP', 'FALLEN', 'GETUP', 'PRIS']);

// Ce coup le jette-t-il à terre ? Seulement un coup lourd, un coup reçu en l'air, ou un second avant d'avoir repris son aplomb :
// les autres le blessent, le plient et le font reculer (locomotion/motor.js, toucherMotor)
const APLOMB = 1.2; // s
export const renverse = (m, e) => !!e.lourd || e.degats >= 4 || !m.grounded || m.hop > 0.12 || m.chocT < APLOMB;
export const forceDuCoup = (e) => Math.min(1, Math.max(0, (e.degats - 1) / 2));

const RECUL = 9; // m/s : le bouclier arrête le fer, pas son poids ; le corps glisse de plus d'un mètre
export function repousser(m, dirX, dirZ, v = RECUL) {
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  m.v = (dirX * s + dirZ * c) * v;
  m.vLat = (dirX * c - dirZ * s) * v;
}
