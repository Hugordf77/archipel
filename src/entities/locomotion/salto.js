// Salto avant quand on saute, ou qu'on court, dans le vide (falaise, rempart, toit) : calcul pur, ni THREE ni DOM.
// Ce n'est pas un état du moteur : les états restent JUMP et FALL, donc réception, eau, prises et attaque en l'air ne
// changent pas. Le moteur appelle pasSalto à chaque pas fixe ; la pose lit m.saltoU (tour : 0 → 1, puis au-delà) et
// m.saltoSol (0 loin du sol → 1 juste avant de le toucher).
//
// Le vide se lit sur la trajectoire prévue : on avance le vol à l'avance jusqu'au sol ou à l'eau. Il faut assez de
// hauteur sous les pieds (saltoVide) et assez de temps pour finir le tour. Sur le plat, une marche ou une pente que le
// saut survole de près, rien ne se déclenche.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const PAS = 1 / 30;
const HORIZON = 2.5; // s : au-delà, le tour a toute la place
const SUIVI = 0.1; // s entre deux prévisions

/** Gravité du vol ordinaire (saut, chute), comme `vertical` de motor.js. */
export const graviteVol = (vy, T) => T.gravity * (Math.abs(vy) < T.apexBand ? T.apexHang : vy < 0 ? T.fallGravity : 1);

/** Vol prévu depuis maintenant : temps (s, HORIZON au plus) avant le sol ou l'eau, et plus grand vide sous les pieds (m). */
export function volPrevu(m, env, out = {}) {
  const T = m.T;
  const niveau = env.niveau || env.ground;
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  let { x, y, z, vy } = m;
  const vx = fx * m.v + fz * m.vLat;
  const vz = fz * m.v - fx * m.vLat;
  let t = 0;
  let vide = 0;
  while (t < HORIZON) {
    vy = Math.max(-T.terminal, vy - graviteVol(vy, T) * PAS);
    x += vx * PAS;
    y += vy * PAS;
    z += vz * PAS;
    t += PAS;
    const h = y - niveau(x, z);
    if (h <= 0 && vy <= 0) break;
    if (h > vide) vide = h;
  }
  out.temps = t;
  out.vide = vide;
  return out;
}

export const saltoZero = () => ({ enVol: false, saltoPret: false, saltoU: 0, saltoVit: 0, saltoCible: 0, saltoSol: 0, saltoReste: 0, saltoSonde: 0 });

/** Plus de salto (sol, eau, prise, vol de l'oiseau, téléportation). */
export function finSalto(m) {
  m.enVol = m.saltoPret = false;
  m.saltoU = m.saltoVit = m.saltoCible = m.saltoSol = m.saltoReste = m.saltoSonde = 0;
}

const V = {};

/** Un pas fixe. Rend true au pas où le salto part. */
export function pasSalto(m, I, env, h) {
  const T = m.T;
  if (m.grounded || (m.state !== 'JUMP' && m.state !== 'FALL')) {
    if (m.enVol) finSalto(m);
    return false;
  }
  if (!m.enVol) {
    m.enVol = true;
    // quitter le bord en courant compte comme un saut ; en marchant, on tombe comme avant
    m.saltoPret = m.v >= T.saltoElan;
    m.saltoSonde = T.saltoAttente;
  }
  if (m.state === 'JUMP' && m.saltoU === 0) m.saltoPret = true;
  if (m.trunkJump || I.carry) m.saltoPret = false;

  const parti = m.saltoU > 0;
  if (!parti && (!m.saltoPret || m.airTime > T.saltoTard)) return false;
  m.saltoReste = Math.max(0, m.saltoReste - h);
  m.saltoSonde -= h;
  if (m.saltoSonde <= 1e-9) {
    m.saltoSonde = SUIVI;
    volPrevu(m, env, V);
    m.saltoReste = V.temps;
    const place = V.temps - T.saltoMarge;
    if (!parti) {
      if (V.vide < T.saltoVide || place < T.saltoVite) return false;
      m.saltoVit = m.saltoCible = 1 / clamp(place, T.saltoVite, T.saltoLent);
      m.saltoU = m.saltoVit * h;
      return true;
    }
    // le sol se rapproche plus vite que prévu (saut relâché, virage en l'air) : le tour se presse un peu
    if (m.saltoU < 1) m.saltoCible = clamp((1 - m.saltoU) / Math.max(place, 0.02), 1 / T.saltoLent, 1 / T.saltoVite);
  }
  if (!parti) return false;
  m.saltoVit += (m.saltoCible - m.saltoVit) * (1 - Math.exp(-14 * h));
  m.saltoU += m.saltoVit * h;
  const pres = m.saltoU >= 1 && m.saltoReste < T.saltoPrepa ? 1 : 0;
  m.saltoSol += (pres - m.saltoSol) * (1 - Math.exp(-11 * h));
  return false;
}

/** Angle du tour (rad, vers l'avant) : lancé doucement, rapide groupé, freiné à l'ouverture. */
export function angleSalto(u) {
  // (le temps de lancer les bras, puis de finir l'ouverture)
  const x = clamp((u - 0.07) / 0.9, 0, 1);
  // vitesse nulle aux deux bouts, plus vive un peu avant le milieu
  const w = x * (1 + 0.22 * (1 - x));
  return u >= 1 ? 0 : TAU * w * w * (3 - 2 * w);
}

const lisse = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Pose, par-dessus celle du saut (déjà dans T). p : { saltoU, saltoSol, airTime } ; X.spin et X.lift : tour et pivot.
 * Impulsion bras au ciel, tour groupé sans raideur (une main au genou, l'autre bras qui traîne), ouverture bras écartés,
 * puis chute détendue, et les jambes se préparent au sol.
 */
export function saltoPose(p, T, X) {
  const u = p.saltoU;
  const sol = p.saltoSol || 0;
  const t = p.airTime || 0;
  X.spin = angleSalto(u);
  X.lift = 0.62;
  const entre = lisse(0, 0.25, u);
  const groupe = lisse(0.14, 0.42, u) * (1 - lisse(0.6, 0.96, u));
  const ouvert = lisse(0.6, 0.98, u);
  const envol = 1 - lisse(0.14, 0.4, u);
  const v = (cle, a, g, o, s) => {
    const x = a * envol + g * groupe + o * ouvert + (T[cle] || 0) * Math.max(0, 1 - envol - groupe - ouvert);
    T[cle] += (x + (s - x) * sol - T[cle]) * entre;
  };
  // balancement lent de la chute, chaque membre à son rythme
  const b = (w, ph) => Math.sin(t * w + ph) * ouvert * (1 - sol);
  //            envol  groupé  ouvert                     avant le sol
  v('sy', 1.05, 0.97, 1.02, 1);
  v('sx', 0.98, 1.01, 0.99, 1);
  v('lean', -0.06, 0, 0.2 + 0.05 * b(1.9, 0), 0.06);
  v('torsoX', -0.3, 0.42, -0.26, 0.12);
  v('torsoY', 0, 0.22, -0.1 + 0.05 * b(1.6, 1), 0);
  v('bodyRoll', 0, 0.16, 0.06 * b(1.4, 0.5), 0);
  v('headX', -0.22, 0.34, 0.12, 0.22);
  v('neckX', -0.08, 0.18, 0, 0.05);
  v('thighL', 0.3, -2, -1.05 + 0.07 * b(2.3, 0), -0.5);
  v('thighR', -0.75, -1.62, 0.32 + 0.07 * b(2.1, 1.7), -0.32);
  v('shinL', 0.5, 2.1, 1.3 + 0.08 * b(2.6, 1), 0.62);
  v('shinR', 1.15, 1.75, 0.75 + 0.08 * b(2.4, 2.4), 0.5);
  v('footL', 0.5, 0.35, 0.4, -0.1);
  v('footR', 0.4, 0.45, 0.45, -0.1);
  v('armLX', -2.9, -1.15, -0.25 + 0.1 * b(2.2, 0.4), -0.5);
  v('armRX', -2.75, -0.45, -0.1 + 0.1 * b(2, 1.9), -0.4);
  v('armLZ', -0.4, -0.12, -1.4 + 0.09 * b(1.8, 0), -0.95);
  v('armRZ', 0.4, 1.05, 1.5 + 0.09 * b(1.7, 2), 0.95);
  v('foreL', -0.2, -1.25, -0.3, -0.4);
  v('foreR', -0.2, -0.55, -0.35, -0.4);
  X.expr = u < 0.6 ? 'joie' : u < 1.5 ? 'joieOuverte' : 'joie';
}
