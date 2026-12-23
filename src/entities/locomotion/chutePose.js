// Pose de la scène d'appel de l'oiseau et de la chute libre (pur : écrit dans T, les articulations de Character.js).
// Corps à plat ventre sur l'air, bras et jambes écartés que le vent pousse vers le haut ; piqué tête la première ;
// deux doigts entre les lèvres pour siffler (bras et main : sifflet.js).
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// sifflet (rad) : le buste avance l'épaule droite, la tête garde le cap et se penche vers la main
const SIFFLET = { buste: -0.34, cou: 0.16, tete: 0.3, penche: 0.06 };
const lisse = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** scene : { phase, u } de appelOiseau.js, ou null (chute libre pilotée). Rend l'expression du visage. */
export function chutePose(T, { t = 0, vy = -30, bank = 0, pique = false, scene = null } = {}) {
  const phase = scene?.phase ?? 'libre';
  const u = scene?.u ?? 0;
  if (phase === 'elan') {
    // accroupi, bras jetés en arrière, regard vers le ciel
    const k = lisse(u * 2.2);
    T.bodyY = -0.34 * k;
    T.lean = 0.12 * k;
    T.torsoX = 0.55 * k;
    T.thighL = T.thighR = -1.25 * k;
    T.shinL = T.shinR = 1.9 * k;
    T.footL = T.footR = -0.7 * k;
    T.armLX = T.armRX = 1.05 * k;
    T.armLZ = -0.35;
    T.armRZ = 0.35;
    T.headX = -0.75 * k;
    return 'determine';
  }
  if (phase === 'bond') {
    // corps tendu comme une flèche, un poing vers le ciel ; au sommet il s'ouvre et bascule en avant
    const o = lisse((u - 0.62) / 0.38);
    T.lean = lerp(-0.06, 0.75, o);
    T.torsoX = lerp(-0.16, -0.2, o);
    T.armRX = lerp(-2.95, -0.2, o);
    T.armRZ = lerp(0.6, 1.5, o);
    T.armLX = lerp(0.35, 0.1, o);
    T.armLZ = lerp(-0.55, -1.5, o);
    T.foreL = T.foreR = -0.12;
    T.thighL = lerp(0.12, 0.25, o);
    T.thighR = lerp(-0.75, 0.2, o);
    T.shinL = lerp(0.25, 0.6, o);
    T.shinR = lerp(1.35, 0.6, o);
    T.footL = T.footR = 0.6;
    T.ecart = 0.35 * o;
    T.headX = lerp(-0.45, -0.5, o);
    T.bodyRoll = 0.35 * Math.sin(o * Math.PI);
    return 'joie';
  }
  // battement du vent, chaque membre à son rythme
  const f = clamp(-vy / 25, 0.35, 1.4);
  const b = (w, ph) => Math.sin(t * w + ph) * f;
  if (pique) {
    T.lean = 2.25;
    T.torsoX = 0.05;
    T.bodyRoll = bank * 0.8;
    T.armLX = T.armRX = 0.4 + 0.02 * b(31, 0);
    T.armLZ = -0.22;
    T.armRZ = 0.22;
    T.foreL = T.foreR = -0.08;
    T.thighL = 0.06 + 0.02 * b(27, 1);
    T.thighR = 0.06 + 0.02 * b(29, 2);
    T.shinL = T.shinR = 0.12;
    T.footL = T.footR = 0.75;
    T.headX = -0.55;
    return 'determine';
  }
  T.lean = 1.42 + 0.035 * b(2.3, 0);
  T.torsoX = -0.24;
  T.bodyRoll = bank * 0.75 + 0.07 * b(1.7, 1);
  T.armLX = 0.38 + 0.05 * b(23, 0.4);
  T.armRX = 0.38 + 0.05 * b(25, 1.9);
  T.armLZ = -1.72 + 0.04 * b(19, 0);
  T.armRZ = 1.72 + 0.04 * b(17, 2);
  T.foreL = -0.5 + 0.07 * b(27, 2.2);
  T.foreR = -0.5 + 0.07 * b(29, 0.7);
  T.thighL = 0.34 + 0.05 * b(15, 0.3);
  T.thighR = 0.34 + 0.05 * b(16, 1.6);
  T.shinL = 0.75 + 0.1 * b(21, 1);
  T.shinR = 0.75 + 0.1 * b(22, 2.6);
  T.footL = T.footR = 0.55;
  T.ecart = 0.46;
  T.headX = -0.72;
  T.neckX = -0.22;
  T.headZ = -bank * 0.35;
  let expr = vy < -18 ? 'joie' : 'content';
  if (phase === 'plonge') {
    // il se redresse et présente ses pieds à l'oiseau
    const k = lisse((u - 0.35) / 0.65);
    T.lean = lerp(1.3, 0.22, k);
    T.thighL = lerp(0.34, -0.7, k);
    T.thighR = lerp(0.34, -0.5, k);
    T.shinL = lerp(0.75, 0.9, k);
    T.shinR = lerp(0.75, 0.75, k);
    T.footL = T.footR = lerp(0.55, -0.1, k);
    T.ecart = lerp(0.46, 0.2, k);
    T.headX = lerp(-0.7, 0.25, k);
    T.neckX = lerp(-0.22, 0, k);
    expr = 'joie';
  }
  return sifflePose(T, scene) || expr;
}

/** Geste du sifflet (0 à 1) : bras (monte à la bouche), doigts (index et majeur s'ouvrent), entre (glissent entre les lèvres). */
export function gesteSifflet(scene, out = {}) {
  const m = scene?.main ?? 0;
  out.bras = lisse(m / 0.85);
  out.doigts = lisse((m - 0.28) / 0.42);
  out.entre = lisse((m - 0.66) / 0.34);
  return out;
}

// Le corps accompagne le sifflet : l'épaule et la tête vont à la rencontre de la main, la poitrine se remplit, puis
// pousse l'air. Ajouté à la pose en cours ; rend l'expression, ou null.
const _g = {};
function sifflePose(T, scene) {
  const k = gesteSifflet(scene, _g).bras;
  if (k <= 0) return null;
  const m = (cle, v) => { T[cle] = lerp(T[cle] ?? 0, v, k); };
  const souffle = scene.sifflet ? Math.min(1, scene.depuis / 0.1) : 0;
  m('lean', T.lean > 1 ? 1.12 : T.lean);
  m('torsoX', lerp(-0.3, -0.1, souffle));
  m('torsoY', SIFFLET.buste);
  m('headX', -0.46 + 0.06 * souffle);
  m('neckX', -0.12);
  m('neckY', SIFFLET.cou);
  m('headY', SIFFLET.tete);
  m('headZ', SIFFLET.penche);
  // chemin de la main : devant la poitrine, coude dehors
  m('armRX', -1.35);
  m('armRZ', 0.75);
  m('foreR', -1.7);
  if (scene.sifflet && scene.depuis > scene.tenue && scene.main < 0.75) return null;
  return scene.main > 0.45 ? 'siffle' : 'inspire';
}

/** Choc sur le dos de l'oiseau : genoux pliés à fond, mains au cou ; k de 1 (contact) à 0. */
export function chocPose(T, k) {
  if (k <= 0) return;
  const m = (cle, v) => { T[cle] = lerp(T[cle], v, k); };
  m('bodyY', -0.42);
  m('torsoX', 0.75);
  m('thighL', -1.5);
  m('thighR', -1.35);
  m('shinL', 1.95);
  m('shinR', 1.8);
  m('footL', -0.5);
  m('footR', -0.5);
  m('armLX', -1.15);
  m('armRX', -1.15);
  m('armLZ', -0.25);
  m('armRZ', 0.25);
  m('headX', -0.6);
}
