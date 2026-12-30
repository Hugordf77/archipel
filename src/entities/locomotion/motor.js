// Moteur de locomotion du personnage : physique pure et déterministe (ni THREE ni DOM).
// Modèle « cap + vitesse » : le corps a un cap θ qui tourne par un ressort amorti borné
// (inertie de rotation), une vitesse le long du cap et une petite glisse latérale.
// Par-dessus : dérapage et demi-tour, roulade et enchaînement, saut, chute, pentes.
// Pas fixe de 1/120 s avec accumulateur : même trajectoire quelle que soit la cadence d'image.
// À chaque pas : accélérations mesurées (aLat, aLong), inclinaison physique (bank), ellipse
// d'adhérence (gripUse) et main au sol (handDown), tous décidés au pas fixe.
//
// Convention de signes (monde, m, m/s, m/s², rad) :
// - avant = (sin θ, cos θ) ; latéral + = (cos θ, −sin θ), c'est-à-dire le x local + du personnage
//   (le modèle regarde vers son z local +) ; vitesse = avant · v + latéral · vLat.
// - ω > 0 (cap croissant) fait tourner la vitesse vers le latéral + : l'intérieur du virage est de
//   ce côté. aLat, bankTarget et bank ont alors le signe de ω (positifs), comme bankAngle de pose.js.
// - handSide : +1 = main du côté latéral + (intérieur quand bank > 0 ; os HAND_R du gabarit, à
//   x local + dans models/personnage), −1 = l'autre main, 0 hors contact.
// - aLong > 0 en accélération, < 0 au freinage.
//
// Troncs (CLIMB, CLIMB_TOP) : env.trunks(x, z, y) donne les troncs grimpables proches, polylignes monde
// { pts: [[x, y, z, r]…], sommetY, encombrement? } (troncMonde de world/navigation.js, même objet d'un pas
// à l'autre tant que l'arbre existe) ; géométrie dans locomotion/trunk.js. Sur le tronc, climbS (abscisse
// de la racine le long de l'axe depuis le pied, m) et climbTheta (azimut monde du corps autour de l'axe) :
// racine en A(s) + (r(s) + trunkGap) · n(θ), au sommet en haut de l'axe ; cap θ + π. Commande au stick
// brut I.stick = { x, y } (indépendant de la caméra ; absent : nul) : y monte ou descend, x tourne
// (x > 0 : θ croît, vers la droite de l'écran caméra derrière). Le tronc quitté (trunkExit) doit être
// ignoré par env.sweep tant que le corps n'est pas sorti de son encombrement.
//
// Épée et esquives (réglages : fin de tuning.js ; poses : combatPose.js) : SLASH (coups au sol, m.coup 1 à 4,
// m.coupId change à chaque départ), LEAP puis SLAM (saut vertical), GUARD (garde : cap gardé, on se déplace
// dans toutes les directions), DODGE (côté : m.cote, + vers le x local +) et FLIP (salto arrière).
// I.vise (rad) : cap vers l'ennemi verrouillé ; I.viseCoup : il est assez près pour que les coups partent vers lui.
// I.proie : lui { x, z, cap, d, libre (on peut passer dessous ou prendre appui sur lui) }, pour les bottes ; null sans prise.
// I.technique : appui du bouton de technique ; ce qu'il donne dépend des coups frappés juste avant (« Suites »).
// I.attack : appui d'attaque ; I.guard : garde tenue ; I.armed === false : coups refusés (porter, décor…).
// Les bonds d'esquive suivent le terrain : m.y reste au sol, m.hop est la hauteur au-dessus (rendu : y + hop) ;
// un sol qui se dérobe rend le corps à la chute, hauteur et vitesse gardées. m.invincible : fenêtre d'esquive.
// m.gel : arrêt sur image (s) pendant lequel rien n'avance (freezeMotor ; m.gelActif = false le coupe).
import { tuningFor, SURFACES } from './tuning.js';
import { trunkFrame, trunkClosest, trunkSAtY, trunkLength } from './trunk.js';
import { saltoZero, finSalto, pasSalto } from './salto.js';
import { COTE, DOS, figureDe, volCote } from './figures.js';
import { EXPLOITS, placeExploit } from './exploits.js';

export const H = 1 / 120;
const TAU = Math.PI * 2;

// états au sol « libres » : même physique, l'étiquette ne sert qu'à l'animation et aux sons
export const LOCO = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT']);
const AIR = new Set(['JUMP', 'FALL', 'TRIP']);
// le corps se penche dans la courbe (ailleurs, consigne nulle : roulade, air, dérapage, chute…)
const BANKING = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'LAND', 'ROLL_RECOVER', 'SLIDE']);
// l'adhérence porte le corps : au-delà de l'ellipse, la vitesse s'érode et la glisse augmente
const GRIP = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'LAND', 'ROLL_RECOVER']);
// rotation sur place : la direction de la vitesse tourne sans effort latéral
const ON_THE_SPOT = new Set(['TURN', 'PIVOT']);
// la main ne se pose qu'au sprint
const HAND_STATES = new Set(['SPRINT']);
// esquives, coups : états où un geste engagé mène le corps
export const COUPS = new Set(['SLASH', 'LEAP', 'SLAM']);
export const ESQUIVES = new Set(['DODGE', 'FLIP', 'PASSE', 'APPUI', 'EXPLOIT']);
// un coup au sol peut partir de là (LAND et SLASH : sous conditions, voir canSlash)
const SLASH_FROM = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'GUARD', 'TURN', 'PIVOT', 'SKID', 'ROLL_RECOVER']);
const GUARD_FROM = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'TURN', 'ROLL_RECOVER']);
// sur un tronc
export const CLIMBING = new Set(['CLIMB', 'CLIMB_TOP']);
// accroché à un bâtiment (section « Murs », en fin de fichier)
export const MURS = new Set(['WALL_CLIMB', 'LEDGE', 'MANTLE']);

export const wrapAngle = (a) => {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = (t) => t * t * (3 - 2 * t);

// résultat de balayage réutilisé (aucune allocation par pas)
const OUT = { x: 0, z: 0, hit: false, frac: 1, trip: false };

export function createMotor(profile = 'realiste') {
  const T = tuningFor(profile);
  return {
    T,
    x: 0, y: 0, z: 0,
    heading: 0, omega: 0,
    v: 0, vLat: 0, vy: 0,
    // état précédent (interpolation de rendu)
    px: 0, py: 0, pz: 0, pHeading: 0,
    state: 'IDLE', prev: 'IDLE', t: 0,
    grounded: true, coyote: 0, airTime: 0,
    jumpBuf: 0, jumpCutDone: false, jumpLong: false,
    rollBuf: 0, rollQueued: false, chain: 0, sinceRoll: 10, carry: false,
    stopOnly: false, landHeavy: false, from: 0, to: 0,
    sens: 1, // côté par lequel se fait le demi-tour (± 1, signe du cap), choisi au début du dérapage
    projete: 0, // en plein vol après un coup reçu (état TRIP) : 1, puis +1 à chaque rebond
    sonne: false, // retombé d'un envol : a du mal à se relever (FALLEN, GETUP)
    projAlea: 0, // 0 à 1 : tirage de cet envol (trajectoire, rebonds, culbute)
    boostT: 0, hadInput: false, inputAngle: 0, slopeAlong: 0, slopeAngle: 0,
    sprintTime: 0, dist: 0, lastImpact: 0, pacePhase: 0,
    // accélérations mesurées (filtrées), inclinaison, adhérence, main au sol
    aLat: 0, aLong: 0,
    bank: 0, bankVel: 0, bankTarget: 0,
    gripUse: 0, gripOver: 0, surfGrip: 1, aPush: T.accel0,
    handDown: false, handSide: 0, handX: 0, handY: 0, handZ: 0, handRise: 0,
    handHoldT: 0, handT: 0, handCool: 0,
    // élan : vitesses des derniers pas (fenêtre handSpeedWindow), pointe d'inclinaison en cours
    speedHist: new Float64Array(Math.max(1, Math.round(T.handSpeedWindow / H))), speedIdx: 0, bankPeak: 0, bankPeakSide: 1, bankPeakT: 0, bankLean: 0,
    // tronc : tronc grimpé (ou null), abscisse, azimut, vitesses le long de l'axe (+ en montée) et autour
    // (dθ/dt), distances cumulées (montée + descente + arc ; arc latéral signé, + vers le x local +),
    // tangente et rayon en s, glissade, temps au sommet, dernier saut depuis un tronc ('back' | 'top')
    trunk: null, climbS: 0, climbTheta: 0, climbSpeed: 0, climbTurn: 0, climbDist: 0, climbArc: 0,
    climbTX: 0, climbTY: 1, climbTZ: 0, trunkR: 0, sliding: false, slideHold: 0, topT: 0, trunkJump: null,
    // vitesse monde du corps sur le tronc (pas fixe) et décalage de raccord amorti (position, vitesse, cap)
    cvx: 0, cvy: 0, cvz: 0,
    snapX: 0, snapY: 0, snapZ: 0, snapVX: 0, snapVY: 0, snapVZ: 0, snapH: 0, snapVH: 0,
    // tronc quitté (ignoré par le balayage jusqu'à en être sorti) ; pas de nouvelle accroche à noGrab
    // pendant noGrabT, ni en l'air si noGrabAir (lâcher : jusqu'au sol)
    trunkExit: null, trunkExitT: 0, noGrab: null, noGrabT: 0, noGrabAir: false,
    // mur : pan grimpé (ou null), abscisse le long du pan, hauteur de la racine contre le mur, passage du mur
    // (0) au bord du toit (1), avancée du hissage (0 à 1) et son sens, temps au bord ; pan qu'on quitte
    mur: null, murU: 0, murY: 0, murK: 0, murT: 0, murSens: 1, bordT: 0, murExit: null, murExitT: 0,
    // épée et esquives (voir l'en-tête) : coup en cours, numéro de départ, appui gardé, reste de suite,
    // élan de course gardé, trajet prévu et parcouru du geste, temps avant l'impact du saut vertical
    coup: 0, coupId: 0, pas: 0, attBuf: 0, techBuf: 0, techApres: false, plonge: false, comboT: 0, elanV: 0, prevu: 0, fait: 0, tti: 0, leapOn: false, sursaut: false, gardeSaut: false, y0: 0,
    figure: 0, figCote: COTE.length - 1, figDos: DOS.length - 1, recu: 9, recuCote: 0, recuEtat: 'FLIP', chocT: 9, chocAv: 0, chocLat: 0, chocF: 0, duree: 0, cap0: 0, passeT: 9, // recu : s depuis la dernière réception ; esquives : la figure en cours, la dernière de côté, la dernière en arrière
    X: null, ordres: [], // exploit en cours (exploits.js) : sa trajectoire, et ce qu'il annonce à gameplay/moments.js
    cote: 0, hop: 0, pHop: 0, hopV: 0, invincible: false, gel: 0, gelActif: true,
    // salto avant dans le vide (salto.js) : en vol, permis, tour (0 → 1, puis au-delà), vitesse et vitesse visée (1/s),
    // jambes prêtes au sol (0 → 1), temps prévu avant le sol, temps avant la prochaine prévision
    ...saltoZero(),
    acc: 0,
    events: [],
  };
}

export function setProfile(m, profile) {
  m.T = tuningFor(profile);
}

// Recale le moteur (téléportation, sortie de bateau, de vol, de siège…)
export function resetMotor(m, x, y, z, heading = m.heading) {
  m.x = m.px = x;
  m.y = m.py = y;
  m.z = m.pz = z;
  m.heading = m.pHeading = heading;
  m.omega = m.v = m.vLat = m.vy = 0;
  m.pacePhase = 0;
  m.grounded = true;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = m.boostT = 0;
  m.rollQueued = m.carry = false;
  m.projete = 0;
  m.sonne = false;
  m.aLat = m.aLong = m.bank = m.bankVel = m.bankTarget = m.gripUse = m.gripOver = 0;
  m.aPush = m.T.accel0; // poussée disponible à l'arrêt
  m.handDown = false;
  m.handSide = 0;
  m.handX = x;
  m.handY = y;
  m.handZ = z;
  m.handRise = 0;
  m.handHoldT = m.handT = m.handCool = 0;
  m.speedHist.fill(0);
  m.speedIdx = 0;
  m.bankPeak = 0;
  m.bankPeakSide = 1;
  m.bankPeakT = m.bankLean = 0;
  clearClimb(m);
  m.trunkJump = null;
  m.trunkExit = m.noGrab = null;
  m.murExit = null;
  m.trunkExitT = m.noGrabT = m.murExitT = 0;
  m.noGrabAir = false;
  m.techApres = m.plonge = false;
  m.coup = m.attBuf = m.techBuf = m.comboT = m.elanV = m.prevu = m.fait = m.tti = m.cote = 0;
  m.hop = m.pHop = m.hopV = m.gel = 0;
  m.leapOn = m.sursaut = m.gardeSaut = m.invincible = false;
  finSalto(m);
  m.acc = 0;
  setState(m, 'IDLE');
}

function setState(m, s) {
  if (m.state === s) return;
  m.prev = m.state;
  m.state = s;
  m.t = 0;
}

function emit(m, type, data) {
  const e = { type, x: m.x, y: m.y, z: m.z, heading: m.heading, v: m.v };
  if (data) Object.assign(e, data);
  m.events.push(e);
}

// Vitesse visée par l'intention (allures) ; I.speed > 0 l'impose (déplacement vers un point)
export function gaitSpeed(I, T) {
  if (I.mag <= 0.05) return 0;
  if (I.speed > 0) return I.speed;
  if (I.swim) return I.sprint ? T.swimSprint : T.swim * Math.min(1, 0.4 + I.mag);
  if (I.sprint) return T.sprint;
  if (I.walk) return T.walkMin + (T.walkMax - T.walkMin) * Math.min(1, I.mag);
  if (I.mag < T.walkThreshold) return T.walkMin + (T.walkMax - T.walkMin) * (I.mag / T.walkThreshold);
  return T.run;
}

// Peut-on monter de dy (m) sur un pas de longueur dist ? Oui si la pente reste raisonnable,
// ou s'il s'agit d'une petite marche : le sol continue à plat au-delà (aheadDy ≈ 0).
// Les descentes sont toujours permises : au-delà de snapDown, on tombe.
export function climbable(dy, dist, aheadDy, T) {
  if (dy <= 0.08) return true;
  if (dy / Math.max(dist, 1e-3) <= 1.45) return true;
  return dy <= T.stepUp && Math.abs(aheadDy) < 0.15;
}

// Intention pour rejoindre un point (clic pour aller) : course au-delà de 8 m, freinage
// d'arrivée sur v²/(2·décélération), jamais de dérapage. Renvoie la distance restante.
export function arriveIntent(m, tx, tz, stopDist, far, out) {
  const T = m.T;
  const dx = tx - m.x;
  const dz = tz - m.z;
  const d = Math.hypot(dx, dz);
  out.noSkid = true;
  out.walk = out.sprint = out.jump = out.jumpHeld = out.roll = out.swim = false;
  if (d < stopDist || d < 1e-6) {
    out.mag = 0;
    out.dirX = out.dirZ = 0;
    out.speed = 0;
    return d;
  }
  out.dirX = dx / d;
  out.dirZ = dz / d;
  out.mag = 1;
  const brake = Math.sqrt(2 * T.slowDown * 0.8 * Math.max(0, d - stopDist * 0.5));
  out.speed = Math.max(0.35, Math.min(far ? T.run : T.walkMax, brake));
  return d;
}

function slopeFactor(sinAlong, T) {
  if (sinAlong > 0) return clamp(1 - T.uphillLoss * sinAlong, T.uphillMin, 1);
  return Math.min(T.downhillCap, 1 - T.downhillGain * sinAlong);
}

// Un pas de simulation pour une image : l'intention est constante sur l'image,
// les appuis fugitifs (saut, roulade) sont mémorisés dans des tampons.
export function stepMotor(m, I, env, dt) {
  const T = m.T;
  if (I.jump) m.jumpBuf = T.jumpBuffer;
  if (I.roll) m.rollBuf = T.rollBuffer;
  // technique appuyée après un coup encore en attente : elle passera après lui (carré, carré, triangle, même tapés vite)
  if (I.technique && I.proie) {
    // en pleine esquive, elle attend qu'il retombe
    m.techBuf = ESQUIVES.has(m.state) ? T.techTampon : T.coupTampon;
    m.techApres = m.attBuf > 0;
  }
  if (I.attack) m.attBuf = T.coupTampon;
  m.acc += Math.min(Math.max(dt, 0), 0.1);
  // marge d'arrondi : 4 pas pour une image à 30 Hz, jamais 3 puis 5
  while (m.acc >= H - 1e-7) {
    m.acc -= H;
    substep(m, I, env, H);
  }
}

// Position et cap interpolés entre les deux derniers pas (rendu fluide à toute cadence)
export function interpolate(m, out) {
  const a = clamp(m.acc / H, 0, 1);
  out.x = m.px + (m.x - m.px) * a;
  out.y = m.py + (m.y - m.py) * a;
  out.hop = m.pHop + (m.hop - m.pHop) * a;
  out.z = m.pz + (m.z - m.pz) * a;
  out.heading = m.pHeading + wrapAngle(m.heading - m.pHeading) * a;
  return out;
}

// Arrêt sur image : le corps et son geste se figent (les appuis continuent d'être gardés)
export function freezeMotor(m, t = m.T.gelImpact) {
  if (m.gelActif) m.gel = Math.max(m.gel, t);
}

function substep(m, I, env, h) {
  if (m.gel > 1e-9) {
    m.gel -= h;
    m.px = m.x;
    m.py = m.y;
    m.pz = m.z;
    m.pHop = m.hop;
    m.pHeading = m.heading;
    return;
  }
  // vitesse monde et état au début du pas : base des accélérations mesurées
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  const vx0 = fx * m.v + fz * m.vLat;
  const vz0 = fz * m.v - fx * m.vLat;
  const from = m.state;
  if (m.recu < 9) m.recu += h;
  stateStep(m, I, env, h);
  if (m.trunkExit) exitStep(m, env, h);
  if (m.murExit) sortieMurStep(m, env, h);
  if (pasSalto(m, I, env, h)) emit(m, 'salto');
  const surf = SURFACES[env.surface] || SURFACES.grass;
  measureAccel(m, I, h, surf, vx0, vz0, from);
  bankStep(m, I, h);
  handStep(m, I, env, h);
}

function stateStep(m, I, env, h) {
  const T = m.T;
  m.px = m.x;
  m.py = m.y;
  m.pz = m.z;
  m.pHeading = m.heading;
  m.pHop = m.hop;
  m.t += h;
  m.sinceRoll += h;
  // pendant un coup, les appuis attendent le moment où ils peuvent servir
  if (m.jumpBuf > 0 && !(m.state === 'SLASH' && !slashFree(m))) m.jumpBuf -= h;
  if (m.rollBuf > 0 && !(m.state === 'SLASH' && !slashFree(m))) m.rollBuf -= h;
  if (m.attBuf > 0 && !((m.state === 'SLASH' || m.state === 'SLAM') && !slashOpen(m)) && !(I.proie && ESQUIVES.has(m.state) && !botteOuverte(m))) m.attBuf -= h;
  if (m.techBuf > 0 && !(m.state === 'SLASH' && (m.techApres || !slashFree(m)))) m.techBuf -= h;
  if (m.passeT < 9) m.passeT += h;
  if (m.chocT < 9) m.chocT += h;
  if (m.comboT > 0) m.comboT -= h;
  m.invincible = false;
  if (m.coyote > 0) m.coyote -= h;
  if (m.boostT > 0) m.boostT -= h;
  if (m.noGrabT > 0) m.noGrabT -= h;
  const surf = SURFACES[env.surface] || SURFACES.grass;
  // adhérence du sol sous les pieds (rotation, glisse) ; dans l'eau profonde, celle de la nage
  m.surfGrip = I.swim ? 1 : surf.grip;
  const has = I.mag > 0.05;
  const target = has ? Math.atan2(I.dirX, I.dirZ) : m.heading;
  const dTheta = has ? wrapAngle(target - m.heading) : 0;
  m.inputAngle = dTheta;
  // pente sous le personnage (gradient du sol) : sinus le long du cap, positif en montée
  const gx = env.slopeX || 0;
  const gz = env.slopeZ || 0;
  const along = gx * Math.sin(m.heading) + gz * Math.cos(m.heading);
  m.slopeAlong = along / Math.sqrt(1 + along * along);
  m.slopeAngle = Math.atan(Math.hypot(gx, gz));
  m.sprintTime = m.state === 'SPRINT' ? m.sprintTime + h : Math.max(0, m.sprintTime - h * 2);

  if (I.swim) {
    // jamais à la nage : on lâche le tronc
    if (m.trunk) leaveTrunk(m, 'interdit');
    if (m.mur) leaveMur(m, 'interdit');
    swimStep(m, I, env, h, has, dTheta);
    m.hadInput = has;
    return;
  }
  if (m.state === 'SWIM') setState(m, 'IDLE');

  if (m.state === 'PRIS') m.jumpBuf = m.rollBuf = m.attBuf = m.techBuf = 0; // aucun bouton ne le libère
  // garde : prise et quittée au sol, hors d'un geste
  if (I.guard && m.grounded && GUARD_FROM.has(m.state)) setState(m, 'GUARD');
  else if (!I.guard && m.state === 'GUARD') setLoco(m, has);
  // épée, puis appuis mémorisés : saut (contre un tronc, il accroche directement ; en garde, il esquive), roulade
  if (m.techBuf > 0 && !m.techApres && I.armed !== false && tryTechnique(m, I)) {
    // la technique est partie
  } else if (m.attBuf > 0 && I.armed !== false && tryAttack(m, I)) {
    // le coup est parti
  } else if (m.jumpBuf > 0 && I.guard && m.grounded && (tryDodge(m, I, has) || tryAppui(m, I, has))) {
    // l'esquive est partie
  } else if (m.jumpBuf > 0 && (m.grounded || m.coyote > 0) && canJump(m)) {
    if (!(m.grounded && (tryGrab(m, I, env, true) || tryMur(m, I, env, true)))) startJump(m);
  } else if (m.rollBuf > 0 && m.grounded && !tryDescente(m, I, env)) tryRoll(m, I, has, dTheta);

  switch (m.state) {
    case 'SKID':
      skidStep(m, I, env, h, surf, has, dTheta, target);
      break;
    case 'PIVOT':
      pivotStep(m, I, env, h, has, target);
      break;
    case 'TURN':
      turnStep(m, I, env, h, has, target);
      break;
    case 'ROLL':
      rollStep(m, I, env, h, has, dTheta);
      break;
    case 'BONK':
      bonkStep(m, env, h);
      break;
    case 'JUMP':
    case 'FALL':
      airStep(m, I, env, h, surf, has, dTheta);
      // en l'air (saut ou chute), le corps qui passe près d'un tronc s'y accroche
      if ((m.state === 'JUMP' || m.state === 'FALL') && !m.grounded && !tryGrab(m, I, env, false)) tryMur(m, I, env, false);
      break;
    case 'WALL_CLIMB':
    case 'LEDGE':
    case 'MANTLE':
      murStep(m, I, env, h);
      break;
    case 'CLIMB':
    case 'CLIMB_TOP':
      climbStep(m, I, env, h);
      break;
    case 'SLIDE':
      slideStep(m, I, env, h, has, target);
      break;
    case 'SLASH':
      slashStep(m, I, env, h, has, dTheta);
      break;
    case 'LEAP':
      leapStep(m, I, env, h, has, dTheta);
      break;
    case 'SLAM':
      m.v = m.vLat = m.omega = 0;
      vertical(m, env, h);
      if (m.state === 'SLAM' && (m.t >= T.sautRetour - 1e-9 || (has && m.t >= T.sautRetour * 0.75))) endMove(m, I, has);
      break;
    case 'GUARD':
      guardStep(m, I, env, h, surf, has);
      break;
    case 'DODGE':
      dodgeStep(m, I, env, h, has);
      break;
    case 'FLIP':
      flipStep(m, I, env, h, has);
      break;
    case 'PASSE':
      passeStep(m, I, env, h, has);
      break;
    case 'EXPLOIT':
      exploitStep(m, I, env, h, has);
      break;
    case 'APPUI':
      appuiStep(m, I, env, h, has);
      break;
    case 'PRIS':
      m.invincible = true;
      if (m.t > 4) setState(m, 'FALL'); // oublié en l'air : il retombe
      break;
    case 'TOUCHE':
      toucheStep(m, I, env, h, has);
      break;
    case 'TRIP':
      tripStep(m, env, h);
      break;
    case 'FALLEN':
      fallenStep(m, I, env, h, has);
      break;
    case 'GETUP':
      m.v = Math.max(0, m.v - 12 * h);
      move(m, env, h, T.radius);
      vertical(m, env, h);
      if (m.state !== 'GETUP') break;
      if (m.sonne) {
        // efforts et rechute, entendus et vus (feedback.js)
        for (const [t, type] of [[0.1, 'peine'], [T.peineRetombe, 'retombe'], [1.5, 'peine'], [2.45, 'peine']]) if (m.t >= t && m.t - h < t) emit(m, type);
      }
      if (m.t >= (m.sonne ? T.peineTime : T.getupTime)) {
        m.sonne = false;
        setLoco(m, has);
      }
      break;
    case 'LAND':
      if (m.landHeavy) {
        m.v *= Math.exp(-12 * h);
        move(m, env, h, T.radius);
        vertical(m, env, h);
        if (m.t >= T.landHeavyTime) setLoco(m, has);
      } else {
        locoStep(m, I, env, h, surf, has, dTheta, target, 1);
        if (m.state === 'LAND' && m.t >= T.landTime) setLoco(m, has);
      }
      break;
    case 'ROLL_RECOVER':
      locoStep(m, I, env, h, surf, has, dTheta, target, 0.5);
      if (m.state === 'ROLL_RECOVER' && m.t >= T.rollRecoverTime) setLoco(m, has);
      break;
    default:
      locoStep(m, I, env, h, surf, has, dTheta, target, 1);
  }
  m.hadInput = has;
}

// ---------------------------------------------------------------------------
// Accélérations mesurées : variation de la vitesse monde pendant le pas, décomposée le long de
// la vitesse moyenne (aLong) et en travers (aLat = vitesse × dérivée de sa direction, pour une
// rotation pure). Les à-coups imposés par un changement d'état (relance après demi-tour, départ
// de roulade, rebond, trébuchement) n'alimentent pas les filtres ; la rotation sur place non plus.
function measureAccel(m, I, h, surf, vx0, vz0, from) {
  const T = m.T;
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  const vx1 = fx * m.v + fz * m.vLat;
  const vz1 = fz * m.v - fx * m.vLat;
  const jolt = from !== m.state && !(LOCO.has(from) && LOCO.has(m.state));
  if (!jolt) {
    let tx = vx0 + vx1;
    let tz = vz0 + vz1;
    let tl = Math.hypot(tx, tz);
    if (tl < 1e-6) {
      tx = fx;
      tz = fz;
      tl = 1;
    }
    tx /= tl;
    tz /= tl;
    const ax = (vx1 - vx0) / h;
    const az = (vz1 - vz0) / h;
    // latéral de la vitesse moyenne : (tz, −tx), même convention que celui du cap
    const lat = ON_THE_SPOT.has(m.state) ? 0 : ax * tz - az * tx;
    const lon = ax * tx + az * tz;
    const k = 1 - Math.exp(-T.accelFilter * h);
    m.aLat += (lat - m.aLat) * k;
    m.aLong += (lon - m.aLong) * k;
    // poussée disponible à cette vitesse sur ce sol, filtrée comme aLong : en ligne droite,
    // l'accélération du moteur reste ainsi dans l'ellipse
    const push = T.accel0 * Math.exp(-Math.hypot(vx1, vz1) / T.accelFade) * surf.accel * (m.boostT > 0 ? T.relaunchBoost : 1);
    m.aPush += (push - m.aPush) * k;
  }
  // ellipse d'adhérence (au sol, à pied) : gLat = grip(v) · SURFACES.grip ; gLong = gLat, ou la
  // poussée disponible si elle est plus forte (au démarrage)
  let gLong = 1;
  if (m.grounded && !I.swim) {
    const gLat = gripAt(Math.hypot(vx1, vz1), T) * m.surfGrip;
    gLong = Math.max(gLat, m.aPush);
    m.gripUse = Math.hypot(m.aLat / gLat, m.aLong / gLong);
  } else m.gripUse = 0;
  // excès dû au virage seulement : accélérer ou freiner en ligne droite ne s'érode pas
  m.gripOver = m.grounded && !I.swim && GRIP.has(m.state) ? Math.max(0, m.gripUse - Math.max(1, Math.abs(m.aLong) / gLong)) : 0;
}

// Inclinaison : ressort amorti critique vers bankGain · atan(aLat / g), bornée à bankMax
function bankStep(m, I, h) {
  const T = m.T;
  const banking = m.grounded && !I.swim && BANKING.has(m.state);
  const target = banking ? clamp(T.bankGain * Math.atan(m.aLat / T.bankGravity), -T.bankMax, T.bankMax) : 0;
  m.bankTarget = target;
  const w = T.bankFreq;
  m.bankVel += (w * w * (target - m.bank) - 2 * w * m.bankVel) * h;
  m.bank += m.bankVel * h;
  if (m.bank > T.bankMax) {
    m.bank = T.bankMax;
    if (m.bankVel > 0) m.bankVel = 0;
  } else if (m.bank < -T.bankMax) {
    m.bank = -T.bankMax;
    if (m.bankVel < 0) m.bankVel = 0;
  }
}

// Épaule intérieure pour une inclinaison beta (rad) vers son côté, corps pivotant aux pieds :
// écart latéral depuis le plan médian des pieds et hauteur au-dessus des pieds (m).
export function shoulderAt(beta, T, out) {
  const c = Math.cos(beta);
  const s = Math.sin(beta);
  out.lateral = T.handShoulderX * c + T.handShoulderY * s;
  out.height = T.handShoulderY * c - T.handShoulderX * s;
  return out;
}
const SH = { lateral: 0, height: 0 };

// Main au sol, un effleurement rare : la sonde lit le sol sous l'épaule intérieure. L'inclinaison
// « relief compris » dépasse un seuil quand l'épaule descend, au-dessus de ce sol, à la hauteur
// qu'elle a sur le plat à cet angle (un sol plus haut côté intérieur fait toucher plus tôt).
// Contact : au sol, en SPRINT, hors de l'eau, au-delà de handTouchAngle pendant handHold, avec un
// élan (vitesse maximale des handSpeedWindow dernières secondes : le virage fait plonger la vitesse
// instantanée) d'au moins course + handSpeed · (sprint − course), pendant que |bank| monte, ou reste
// à moins de handPeakSlack de sa pointe en cours et l'a quittée depuis au plus handPeakLate, et
// handCooldown écoulé depuis le dernier relevé.
// Relevé : sous handLiftAngle, ou après handMaxTime de contact.
function handStep(m, I, env, h) {
  const T = m.T;
  const side = m.handDown ? m.handSide : m.bank >= 0 ? 1 : -1;
  const beta = m.bank * side; // < 0 : le corps penche du côté opposé à la main
  shoulderAt(Math.max(0, beta), T, SH);
  const lateral = SH.lateral;
  const height = T.handShoulderY * Math.cos(beta) - T.handShoulderX * Math.sin(beta);
  m.handX = m.x + Math.cos(m.heading) * side * lateral;
  m.handZ = m.z - Math.sin(m.heading) * side * lateral;
  const onFoot = m.grounded && !I.swim;
  // en l'air ou à la nage, la sonde ne lit pas le sol
  m.handY = onFoot ? env.ground(m.handX, m.handZ) : m.y;
  m.handRise = m.handY - m.y;
  const can = onFoot && env.surface !== 'shallow' && HAND_STATES.has(m.state);
  const rise = Math.min(m.handRise, T.handRiseMax);
  if (m.handCool > 0) m.handCool -= h;
  // élan : vitesse maximale sur la fenêtre glissante (un échantillon par pas fixe)
  const hist = m.speedHist;
  hist[m.speedIdx] = speedOf(m);
  m.speedIdx = (m.speedIdx + 1) % hist.length;
  let momentum = 0;
  for (let i = 0; i < hist.length; i++) if (hist[i] > momentum) momentum = hist[i];
  // pointe d'inclinaison de la courbe en cours (remise à zéro au changement de côté ou redressé),
  // et temps depuis que |bank| a cessé de monter (ou de rester à sa borne)
  const lean = Math.abs(m.bank);
  if (lean < 0.05 || m.bank * m.bankPeakSide <= 0) {
    m.bankPeak = lean;
    m.bankPeakSide = m.bank >= 0 ? 1 : -1;
  } else if (lean > m.bankPeak) m.bankPeak = lean;
  m.bankPeakT = lean > m.bankLean || lean >= T.bankMax - 1e-9 ? 0 : m.bankPeakT + h;
  m.bankLean = lean;
  if (!m.handDown) {
    const leaning = can && m.handCool <= 0 && beta > 0 && height <= shoulderAt(T.handTouchAngle, T, SH).height + rise;
    m.handHoldT = leaning ? m.handHoldT + h : 0;
    const nearPeak = lean >= m.bankPeak - T.handPeakSlack && m.bankPeakT <= T.handPeakLate + 1e-9;
    if (m.handHoldT >= T.handHold - 1e-9 && nearPeak && momentum >= T.run + T.handSpeed * (T.sprint - T.run)) {
      m.handDown = true;
      m.handSide = side;
      m.handT = 0;
      handEvent(m, env, 'handTouch', side);
    }
  } else {
    m.handT += h;
    if (!can || m.handT >= T.handMaxTime - 1e-9 || height > shoulderAt(T.handLiftAngle, T, SH).height + rise) {
      handEvent(m, env, 'handLift', m.handSide);
      m.handDown = false;
      m.handSide = 0;
      m.handHoldT = 0;
      m.handCool = T.handCooldown;
    }
  }
}

// vitesse monde (cap + glisse)
function speedOf(m) {
  return Math.hypot(m.v, m.vLat);
}

function handEvent(m, env, type, side) {
  // x, y, z : point de contact de la main (et non le corps) ; t : durée du contact au relevé
  emit(m, type, { x: m.handX, y: m.handY, z: m.handZ, side, v: speedOf(m), surface: env.surface || 'grass', bank: m.bank, t: type === 'handLift' ? m.handT : 0 });
}

// ---------------------------------------------------------------------------
// Rotation : ressort amorti vers le cap visé, accélération et vitesse angulaires bornées.
// C'est l'inertie de rotation : à pleine vitesse le corps s'engage dans la courbe,
// dépasse un peu l'angle visé puis se stabilise ; le rayon de virage croît avec la vitesse.
// Adhérence latérale (m/s²) à la vitesse v, sur herbe : gripRun jusqu'à la course, puis vers gripSprint
export function gripAt(v, T) {
  const s = Math.abs(v);
  return s <= T.run ? T.gripRun : lerp(T.gripRun, T.gripSprint, clamp((s - T.run) / (T.sprint - T.run), 0, 1));
}

// gripScale : adhérence de la surface (SURFACES.grip) ; le rayon minimal vaut v² / (grip · gripScale)
export function turnParams(v, T, out, gripScale = 1) {
  const s = clamp((Math.abs(v) - T.walkMax) / (T.sprint - T.walkMax), 0, 1);
  out.wn = lerp(T.turnFreqWalk, T.turnFreqSprint, s);
  out.zeta = lerp(T.turnDampWalk, T.turnDampSprint, s);
  out.amax = lerp(T.turnAccelStill, T.turnAccelSprint, clamp(Math.abs(v) / T.sprint, 0, 1));
  const grip = gripAt(v, T) * gripScale;
  out.wmax = Math.abs(v) < 0.3 ? T.turnRateStill : Math.min(T.turnRateWalk, grip / Math.abs(v));
  return out;
}
const TP = { wn: 0, zeta: 0, amax: 0, wmax: 0 };

function steer(m, dTheta, h, rateScale = 1, wmaxOverride = 0) {
  const T = m.T;
  turnParams(m.v, T, TP, m.grounded ? m.surfGrip : 1);
  const wmax = (wmaxOverride || TP.wmax) * rateScale;
  const acc = clamp(TP.wn * TP.wn * dTheta - 2 * TP.zeta * TP.wn * m.omega, -TP.amax, TP.amax);
  m.omega = clamp(m.omega + acc * h, -wmax, wmax);
  rotate(m, m.omega * h);
}

// Le cap tourne de d ; au-delà de la course, la vitesse ne suit qu'une partie de la
// rotation (glisse) : ce retard devient une vitesse latérale qui s'efface avec l'adhérence.
// Au sol, cette part croît quand l'adhérence de la surface baisse (÷ SURFACES.grip) et avec
// l'excès d'ellipse du pas précédent.
function rotate(m, d) {
  const T = m.T;
  m.heading = wrapAngle(m.heading + d);
  let slip = T.slipMax * clamp((Math.abs(m.v) - T.run * 0.8) / (T.sprint - T.run * 0.8), 0, 1);
  if (m.grounded) {
    slip /= m.surfGrip;
    if (m.gripOver > 0 && GRIP.has(m.state)) slip += m.gripOver * T.gripSlide;
    slip = Math.min(0.9, slip);
  }
  const lag = d * slip;
  if (lag !== 0) {
    const c = Math.cos(lag);
    const s = Math.sin(lag);
    const v = m.v;
    const l = m.vLat;
    m.v = v * c + l * s;
    m.vLat = -v * s + l * c;
  }
}

// Vitesse le long du cap : accélération dégressive, freinage, survitesse qui s'étiole
function longitudinal(m, V, has, h, surf, aScale) {
  const T = m.T;
  const v = m.v;
  if (v < V) {
    const boost = m.boostT > 0 ? T.relaunchBoost : 1;
    const a = T.accel0 * Math.exp(-Math.max(0, v) / T.accelFade) * surf.accel * aScale * boost;
    m.v = Math.min(V, v + a * h);
  } else if (v > V) {
    const d = !has ? T.friction : m.carry ? T.overspeedDecay : T.slowDown;
    m.v = Math.max(V, v - d * h);
    if (m.v <= V + 1e-3) m.carry = false;
  }
}

function move(m, env, h, radius) {
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  // latéral + = (cos θ, −sin θ) : x local + du personnage (voir la convention en tête)
  const vx = fx * m.v + fz * m.vLat;
  const vz = fz * m.v - fx * m.vLat;
  const T = m.T;
  m.vLat *= Math.exp(-T.slipGrip * (m.grounded ? m.surfGrip : 1) * h);
  const dx = vx * h;
  const dz = vz * h;
  if (dx === 0 && dz === 0) {
    OUT.hit = false;
    OUT.frac = 1;
    OUT.trip = false;
    return OUT;
  }
  OUT.trip = false;
  env.sweep(m, dx, dz, radius, OUT);
  m.dist += Math.hypot(OUT.x - m.x, OUT.z - m.z);
  m.x = OUT.x;
  m.z = OUT.z;
  if (OUT.hit) {
    // contre un mur : on glisse le long, en perdant une partie de l'élan
    m.v *= 0.6 + 0.4 * OUT.frac;
    m.vLat *= 0.5;
  }
  return OUT;
}

// Sol et air : collé au sol jusqu'à snapDown, au-delà on tombe vraiment
function vertical(m, env, h) {
  const T = m.T;
  const gy = env.ground(m.x, m.z);
  if (m.grounded) {
    if (gy < m.y - T.snapDown) {
      m.grounded = false;
      m.coyote = T.coyoteTime;
      m.vy = 0;
      m.airTime = 0;
      if (!AIR.has(m.state)) setState(m, 'FALL');
    } else m.y = gy;
    return;
  }
  let g = T.gravity;
  if (m.state === 'TRIP' && m.projete) g = T.projGravite;
  else if (Math.abs(m.vy) < T.apexBand) g *= T.apexHang;
  else if (m.vy < 0) g *= T.fallGravity;
  m.vy = Math.max(-T.terminal, m.vy - g * h);
  m.y += m.vy * h;
  m.airTime += h;
  if (m.y <= gy && m.vy <= 0) land(m, gy, -m.vy);
}

function land(m, gy, impact) {
  const T = m.T;
  m.y = gy;
  m.vy = 0;
  m.grounded = true;
  m.lastImpact = impact;
  // de retour au sol : le tronc lâché redevient saisissable, le saut depuis un tronc est fini
  m.noGrabAir = false;
  m.trunkJump = null;
  m.sursaut = false;
  const airTime = m.airTime;
  m.airTime = 0;
  if (m.state === 'TRIP' && m.projete > 0 && m.projete <= T.projRebonds && impact > 6) {
    // le corps rebondit, chaque fois d'un autre côté
    m.grounded = false;
    m.vy = impact * T.projRebond;
    m.v *= 0.68;
    m.heading = wrapAngle(m.heading + 1.1 * Math.sin(m.projAlea * 97 + m.projete * 2.4));
    m.projete++;
    emit(m, 'rebond', { impact });
    return;
  }
  if (m.state === 'TRIP') {
    m.sonne = m.projete > 0;
    m.projete = 0;
    // à plat ventre, on glisse encore un peu
    setState(m, 'FALLEN');
    emit(m, 'faceplant', { impact: impact + m.v });
    return;
  }
  emit(m, 'land', { impact, airTime });
  if (m.state === 'LEAP') {
    // la lame frappe le sol : impact marqué, arrêt net des pieds, puis retour
    m.v = m.vLat = m.omega = 0;
    m.landHeavy = false;
    m.tti = 0;
    setState(m, 'SLAM');
    emit(m, 'slam', { impact });
    freezeMotor(m);
    return;
  }
  if (impact > T.landHeavy) {
    if (m.v > 2) {
      startRoll(m, null, false, 0, 'land');
      return;
    }
    m.landHeavy = true;
  } else m.landHeavy = false;
  setState(m, 'LAND');
}

// Petite variation d'effort au train de course : une onde lente, plus quelques
// relances courtes. L'horloge avance au pas fixe et s'arrête hors course soutenue.
function runningPaceVariation(m, I, T, baseSpeed, h) {
  if (!m.grounded || !LOCO.has(m.state) || I.walk || I.speed > 0 || I.mag < T.walkThreshold) return 0;
  // Ne pas perturber l'accélération initiale ni les transitions marche/course/sprint.
  if (m.v < baseSpeed * 0.985) return 0;
  m.pacePhase += h * T.paceWaveRate;
  const phase = m.pacePhase;
  const wave = 0.7 * Math.sin(phase) + 0.3 * Math.sin(phase * 2.37 + 0.8);
  const burst = Math.pow(Math.max(0, Math.sin(phase * 0.65 - 0.45)), 4);
  const amplitude = I.sprint ? T.sprintPaceAmplitude : T.runPaceAmplitude;
  return amplitude * wave + T.paceSurgeAmplitude * (burst - 0.18);
}

function setLoco(m, has) {
  const T = m.T;
  let s;
  if (!has && m.v < 0.2) s = 'IDLE';
  else if (m.v <= T.walkMax + 0.4) s = 'WALK';
  else if (m.v <= T.run + 0.8) s = 'RUN';
  else s = 'SPRINT';
  if (s === 'IDLE' && m.v > 0.2) s = 'WALK';
  setState(m, s);
}

// ---------------------------------------------------------------------------
// États
function locoStep(m, I, env, h, surf, has, dTheta, target, aScale) {
  const T = m.T;
  const free = LOCO.has(m.state);
  if (free || m.state === 'LAND' || m.state === 'ROLL_RECOVER') {
    // demi-tour à pleine allure : dérapage
    if (has && !I.noSkid && m.v > T.skidMinSpeed && Math.abs(dTheta) > T.skidAngle) {
      m.sens = Math.sign(dTheta) || 1;
      startSkid(m, false);
      return;
    }
    // stick relâché à pleine allure : court dérapage d'arrêt
    if (!has && m.hadInput && !I.noSkid && m.v > T.stopSkidSpeed) {
      startSkid(m, true);
      return;
    }
    // demi-tour à petite allure : sur place, en petits pas
    if (free && has && m.v < T.turnInPlaceSpeed && Math.abs(dTheta) > T.turnInPlaceAngle) {
      m.from = m.heading;
      m.to = target;
      setState(m, 'TURN');
      emit(m, 'turn');
      return;
    }
    // pente trop raide : on glisse (sauf en poussant vers le haut)
    // (env.glisse : montagne hors sentier, on glisse plus tôt et même en poussant vers le haut)
    if (m.grounded && m.slopeAngle > (env.glisse || T.slideAngle)) {
      const up = !env.glisse && has && I.dirX * (env.slopeX || 0) + I.dirZ * (env.slopeZ || 0) > 0.3;
      if (!up) {
        setState(m, 'SLIDE');
        emit(m, 'slide');
        return;
      }
    }
  }
  steer(m, dTheta, h);
  let V = gaitSpeed(I, T) * surf.speed * slopeFactor(m.slopeAlong, T);
  V *= 1 + runningPaceVariation(m, I, T, V, h);
  // virage franc : on ralentit un peu pour tourner (jamais plus de 40 %)
  if (has) V *= 0.6 + 0.4 * Math.max(0, Math.cos(dTheta));
  // courbe tenue en course : un peu moins vite, selon la force qui tire vers l'extérieur ; au sprint, rien de plus :
  // l'adhérence freine déjà (gripScrub)
  if (has && m.grounded && !I.sprint) V *= 1 - T.turnLoss * clamp((Math.abs(m.aLat) - 4) / 10, 0, 1);
  longitudinal(m, V, has, h, surf, aScale);
  // ellipse d'adhérence dépassée (pas précédent) : la vitesse s'érode selon l'excès
  if (m.gripOver > 0 && m.grounded) m.v = Math.max(0, m.v - T.gripScrub * m.gripOver * gripAt(m.v, T) * m.surfGrip * h);
  const speed = m.v;
  const r = move(m, env, h, T.radius);
  // obstacle bas percuté de face, trop vite : on trébuche
  if (r.trip && speed > T.tripSpeed && m.grounded && (free || m.state === 'LAND')) {
    startTrip(m, speed);
    return;
  }
  vertical(m, env, h);
  // (vertical a pu passer en chute : on ne réétiquette que les états libres)
  if (LOCO.has(m.state)) setLoco(m, has);
}

function startSkid(m, stopOnly) {
  m.stopOnly = stopOnly;
  m.omega = 0;
  m.carry = false;
  setState(m, 'SKID');
  emit(m, 'skidStart', { stopOnly });
}

function skidStep(m, I, env, h, surf, has, dTheta, target) {
  const T = m.T;
  m.omega = 0;
  m.v = Math.max(0, m.v - T.skidDecel * surf.skid * h);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state !== 'SKID') return;
  const maxT = m.stopOnly ? T.stopSkidTime : T.skidMaxTime;
  if (m.t >= maxT || m.v < T.skidEndSpeed) {
    emit(m, 'skidEnd');
    if (!m.stopOnly && has && Math.abs(dTheta) > T.pivotAngle) {
      m.from = m.heading;
      m.to = target;
      setState(m, 'PIVOT');
      emit(m, 'pivot');
    } else setLoco(m, has);
  }
}

// Angle signé qui reste à tourner jusqu'à la direction visée, du côté du demi-tour
export function resteCap(m) {
  if (m.state !== 'SKID' && m.state !== 'PIVOT') return 0;
  const d = m.state === 'PIVOT' ? wrapAngle(m.to - m.heading) : m.inputAngle;
  return d * m.sens < 0 && Math.abs(d) > 2.4 ? d + m.sens * Math.PI * 2 : d;
}

function pivotStep(m, I, env, h, has, target) {
  const T = m.T;
  if (has) m.to = target;
  const k = smooth01(clamp(m.t / T.pivotTime, 0, 1));
  // toujours du côté où le corps s'est mis en travers, même si la direction demandée passe de l'autre côté de 180°
  let d = wrapAngle(m.to - m.from);
  if (d * m.sens < 0 && Math.abs(d) > 2.4) d += m.sens * Math.PI * 2;
  else if (d) m.sens = Math.sign(d);
  m.heading = wrapAngle(m.from + d * k);
  m.v *= Math.exp(-18 * h);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state === 'PIVOT' && m.t >= T.pivotTime) {
    m.heading = m.to;
    m.omega = 0;
    m.vLat = 0;
    // relance : petite poussée dans la nouvelle direction
    m.v = has ? T.relaunchSpeed : 0;
    m.boostT = T.relaunchTime;
    setLoco(m, has);
  }
}

function turnStep(m, I, env, h, has, target) {
  const T = m.T;
  if (has) m.to = target;
  const k = smooth01(clamp(m.t / T.turnInPlaceTime, 0, 1));
  m.heading = wrapAngle(m.from + wrapAngle(m.to - m.from) * k);
  m.omega = 0;
  m.v *= Math.exp(-10 * h);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state === 'TURN' && m.t >= T.turnInPlaceTime) {
    m.heading = m.to;
    setLoco(m, has);
  }
}

function canJump(m) {
  if (m.state === 'BONK' || m.state === 'TOUCHE' || m.state === 'PRIS' || m.state === 'JUMP' || m.state === 'TRIP' || m.state === 'FALLEN' || m.state === 'GETUP') return false;
  if (m.state === 'LAND' && m.landHeavy) return false;
  if (m.state === 'FALL') return m.coyote > 0;
  // un geste engagé ne se coupe pas, sauf le retour d'un coup
  if (m.state === 'SLASH') return slashFree(m);
  if (m.state === 'LEAP' || m.state === 'SLAM' || ESQUIVES.has(m.state)) return false;
  return true;
}

function startJump(m) {
  const T = m.T;
  const long = m.state === 'SPRINT' || m.state === 'ROLL' || m.v > T.run + 1;
  m.vy = long ? T.longJumpSpeed : T.jumpSpeed;
  if (long) m.v += T.longJumpBoost;
  m.jumpLong = long;
  m.grounded = false;
  m.coyote = 0;
  m.jumpBuf = 0;
  m.jumpCutDone = false;
  m.airTime = 0;
  // saut parti de la garde : une attaque juste après donne le saut vertical complet
  m.gardeSaut = m.state === 'GUARD';
  m.y0 = m.y;
  m.coup = 0;
  setState(m, 'JUMP');
  emit(m, 'jump', { long });
}

function airStep(m, I, env, h, surf, has, dTheta) {
  const T = m.T;
  steer(m, dTheta, h, T.airTurn);
  if (has) {
    const V = gaitSpeed(I, T) * (0.35 + 0.65 * Math.max(0, Math.cos(dTheta)));
    // en l'air on garde son élan : on accélère un peu, on ne freine pas
    if (m.v < V) longitudinal(m, V, has, h, surf, T.airAccel);
  } else if (m.v > 0) m.v = Math.max(0, m.v - T.airDrag * h);
  // saut relâché tôt : plus court
  if (m.state === 'JUMP' && !I.jumpHeld && m.vy > 0 && !m.jumpCutDone) {
    m.vy *= T.jumpCut;
    m.jumpCutDone = true;
  }
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state === 'JUMP' && m.vy <= 0) setState(m, 'FALL');
}

// ---------------------------------------------------------------------------
// Roulade
function tryRoll(m, I, has, dTheta) {
  const T = m.T;
  if (tryPasse(m, I, has)) return;
  switch (m.state) {
    case 'ROLL':
      if (m.t >= T.rollWindow[0]) startRoll(m, I, has, dTheta, 'chain');
      else {
        // trop tôt : mémorisé, part à la fin sans bonus
        m.rollQueued = true;
        m.rollBuf = 0;
      }
      return;
    case 'BONK':
    case 'SLIDE':
    case 'JUMP':
    case 'FALL':
    case 'TRIP':
    case 'FALLEN':
    case 'GETUP':
    case 'LEAP':
    case 'SLAM':
    case 'DODGE':
    case 'FLIP':
    case 'PASSE':
    case 'APPUI':
    case 'EXPLOIT':
      return;
    case 'SLASH':
      // la roulade coupe le retour d'un coup, jamais sa frappe
      if (slashFree(m)) startRoll(m, I, has, dTheta, 'fresh');
      return;
    case 'LAND':
      if (m.landHeavy) return;
      startRoll(m, I, has, dTheta, 'fresh');
      return;
    case 'SKID':
      startRoll(m, I, has, dTheta, 'skid');
      return;
    default:
      startRoll(m, I, has, dTheta, 'fresh');
  }
}

function startRoll(m, I, has, dTheta, mode) {
  const T = m.T;
  let v = Math.max(0, m.v);
  if (has && I) {
    // la roulade part dans la direction du stick ; à contresens, elle repart de zéro
    if (Math.abs(dTheta) > (100 * Math.PI) / 180) v = 0;
    m.heading = Math.atan2(I.dirX, I.dirZ);
  }
  if (mode === 'skid') v = 0;
  if (mode === 'chain') v += T.rollChainBonus;
  else if (mode === 'queued' || mode === 'land' || m.sinceRoll < T.rollRest) v = Math.max(v, T.rollBase);
  else v = Math.max(v, T.rollBase) + T.rollBonus;
  m.v = Math.min(T.rollCap, v);
  m.vLat = 0;
  m.omega = 0;
  m.carry = true;
  m.chain = mode === 'chain' ? m.chain + 1 : 0;
  m.rollBuf = 0;
  m.rollQueued = false;
  // un nouvel état même si l'on roulait déjà
  m.prev = m.state;
  m.state = 'ROLL';
  m.t = 0;
  emit(m, 'roll', { mode, chain: m.chain });
}

function rollStep(m, I, env, h, has, dTheta) {
  const T = m.T;
  steer(m, has ? dTheta : 0, h, 1, T.rollTurnRate);
  m.v = Math.max(0, m.v - T.rollFriction * h);
  // en descente, la boule prend de la vitesse
  if (m.slopeAlong < 0) m.v = Math.min(T.rollCap, m.v - m.slopeAlong * T.gravity * T.rollSlopeGain * h);
  const r = move(m, env, h, T.rollRadius);
  if (r.hit && r.frac < 0.4 && m.v > T.bonkSpeed * 0.6) {
    bonk(m);
    return;
  }
  vertical(m, env, h);
  if (m.state !== 'ROLL') return;
  if (m.t >= T.rollTime) {
    if (m.rollQueued) startRoll(m, I, has, dTheta, 'queued');
    else {
      m.sinceRoll = 0;
      setState(m, 'ROLL_RECOVER');
    }
  }
}

function bonk(m) {
  const T = m.T;
  // vitesse avant le choc (le balayage l'a déjà réduite)
  m.v = -T.bonkRebound * Math.max(T.bonkSpeed, m.v / (0.6 + 0.4 * OUT.frac));
  m.vLat = 0;
  m.omega = 0;
  m.carry = false;
  m.rollQueued = false;
  setState(m, 'BONK');
  emit(m, 'bonk');
}

function bonkStep(m, env, h) {
  const T = m.T;
  m.omega = 0;
  m.v = m.v < 0 ? Math.min(0, m.v + 10 * h) : Math.max(0, m.v - 10 * h);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state === 'BONK' && m.t >= T.bonkTime) setLoco(m, false);
}

// ---------------------------------------------------------------------------
// Trébucher : un obstacle bas percuté trop vite fait basculer par-dessus, puis on
// atterrit à plat ventre, on glisse un peu, et l'on se relève (plus vite si on insiste).
function startTrip(m, speed) {
  const T = m.T;
  m.projete = 0;
  m.sonne = false;
  m.v = speed * 0.85;
  m.vLat = 0;
  m.omega = 0;
  m.vy = T.tripHop;
  m.grounded = false;
  m.coyote = 0;
  m.jumpBuf = 0;
  m.rollBuf = 0;
  m.carry = false;
  m.airTime = 0;
  setState(m, 'TRIP');
  emit(m, 'trip', { v: speed });
}

// Coup reçu qui envoie le corps en l'air vers (dirX, dirZ), à v m/s au sol et vy m/s vers le haut : aucun contrôle,
// chahuté par le vent (alea, 0 à 1, choisit comment), quelques rebonds, puis à plat ventre (mêmes états que trébucher)
export function projeterMotor(m, dirX, dirZ, v, vy, alea = 0) {
  clearClimb(m);
  m.heading = m.pHeading = Math.atan2(dirX, dirZ);
  m.v = v;
  m.vLat = m.omega = 0;
  m.vy = vy;
  m.y += m.hop;
  m.hop = m.pHop = m.hopV = 0;
  m.grounded = false;
  m.coyote = m.jumpBuf = m.rollBuf = m.attBuf = m.airTime = 0;
  m.rollQueued = m.carry = m.leapOn = m.sursaut = m.gardeSaut = m.invincible = m.handDown = false;
  m.projete = 1;
  m.projAlea = alea;
  m.prev = m.state;
  m.state = 'TRIP';
  m.t = 0;
  emit(m, 'projete', { v });
}

// Coup reçu qui le laisse debout : il recule dans le sens (dirX, dirZ), le corps plié (blesse.js) ; force de 0 à 1. En l'air, rien ne
// le retient : c'est projeterMotor
export function toucherMotor(m, dirX, dirZ, force) {
  const T = m.T;
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  const v = T.toucheRecul[0] + (T.toucheRecul[1] - T.toucheRecul[0]) * force;
  m.chocAv = dirX * s + dirZ * c;
  m.chocLat = dirX * c - dirZ * s;
  m.chocF = 0.55 + 0.45 * force;
  m.chocT = 0;
  m.v = m.chocAv * v;
  m.vLat = m.chocLat * v;
  m.omega = m.hop = m.pHop = m.hopV = 0;
  m.jumpBuf = m.rollBuf = m.attBuf = m.techBuf = m.comboT = 0;
  m.leapOn = m.sursaut = m.gardeSaut = m.handDown = false;
  m.recu = 9; // plus de posture d'arrivée : le coup l'a défaite
  m.prev = m.state;
  m.state = 'TOUCHE';
  m.t = 0;
  m.invincible = true;
  emit(m, 'touche', { force });
}

// Attrapé : le corps n'est plus à lui, celui qui le tient le place (gameplay/moments.js) et le rend par projeterMotor
export function attraperMotor(m) {
  clearClimb(m);
  m.v = m.vLat = m.vy = m.omega = m.hop = m.pHop = m.hopV = 0;
  m.jumpBuf = m.rollBuf = m.attBuf = m.techBuf = m.comboT = 0;
  m.leapOn = m.sursaut = m.gardeSaut = m.handDown = false;
  m.recu = 9;
  setState(m, 'PRIS');
  m.invincible = true;
}

function toucheStep(m, I, env, h, has) {
  const T = m.T;
  m.invincible = true;
  viser(m, I, h, T.gardeVise * 0.5);
  const k = Math.exp(-T.toucheFrein * h);
  m.v *= k;
  m.vLat *= k;
  const lat = m.vLat;
  const r = move(m, env, h, T.radius);
  if (!r.hit) m.vLat = lat;
  vertical(m, env, h);
  if (m.state === 'TOUCHE' && m.t >= T.toucheTemps - 1e-9) endMove(m, I, has);
}

function tripStep(m, env, h) {
  const T = m.T;
  m.v = Math.max(0, m.v - (m.projete ? T.projDrag : T.tripDrag) * h);
  if (m.projete) {
    // rafales : d'un côté puis de l'autre, vers le haut puis vers le bas, d'autant plus fort qu'on va vite
    const k = Math.min(1, m.v / 18);
    const a = m.projAlea * TAU;
    m.heading = wrapAngle(m.heading + T.projVire * k * Math.sin(m.t * 5.1 + a) * h);
    m.vy += T.projRafale * k * Math.sin(m.t * 7.7 + a * 3) * h;
  }
  const v = m.v;
  const x = m.x;
  const z = m.z;
  const r = move(m, env, h, T.radius);
  if (m.projete && r.hit && v > 4) {
    // arbre, rocher, mur : il ricoche dessus comme une balle. Le glissement donne le sens de la paroi, dont le cap est
    // le miroir ; bloqué net, il repart en arrière
    const glisse = Math.hypot(m.x - x, m.z - z);
    const biais = glisse > 1e-6 ? wrapAngle(Math.atan2(m.x - x, m.z - z) - m.heading) : Math.PI / 2;
    const choc = Math.abs(Math.sin(biais));
    m.heading = wrapAngle(m.heading + 2 * biais + 0.4 * choc * Math.sin(m.projAlea * 53 + m.t * 9));
    m.v = v * (1 - 0.45 * choc);
    if (choc > 0.35) {
      m.vy = Math.max(m.vy, 5);
      emit(m, 'rebond', { impact: v * choc });
    }
  }
  vertical(m, env, h);
}

function fallenStep(m, I, env, h, has) {
  const T = m.T;
  m.omega = 0;
  m.v = Math.max(0, m.v - T.fallenFriction * h);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state !== 'FALLEN') return;
  const hurry = !m.sonne && m.t > T.fallenEarly && (m.jumpBuf > 0 || m.rollBuf > 0);
  if (m.t >= (m.sonne ? T.sonneTime : T.fallenTime) || hurry) {
    m.jumpBuf = m.rollBuf = 0;
    setState(m, 'GETUP');
    emit(m, 'getup');
  }
}

// ---------------------------------------------------------------------------
// Glissade sur une pente trop raide : le corps part vers le bas, un peu dirigeable
function slideStep(m, I, env, h, has, target) {
  const T = m.T;
  const gx = env.slopeX || 0;
  const gz = env.slopeZ || 0;
  const down = Math.atan2(-gx, -gz);
  let want = down;
  if (has) want = down + clamp(wrapAngle(target - down), -0.6, 0.6) * T.slideControl * 2;
  steer(m, wrapAngle(want - m.heading), h);
  m.v = clamp(m.v + (T.gravity * Math.sin(m.slopeAngle) * T.slideGain - T.slideFriction) * h, 0, T.slideCap);
  move(m, env, h, T.radius);
  vertical(m, env, h);
  if (m.state === 'SLIDE' && m.slopeAngle < (env.glisse ? env.glisse - 0.12 : T.slideExitAngle)) {
    m.carry = true;
    setLoco(m, has);
  }
}

// Nage : la hauteur est donnée par le jeu (surface de l'eau)
function swimStep(m, I, env, h, has, dTheta) {
  const T = m.T;
  if (m.state !== 'SWIM') {
    setState(m, 'SWIM');
    m.grounded = true;
    m.vy = 0;
    m.vLat = 0;
    m.trunkExit = null;
    m.trunkJump = null;
    m.noGrabAir = false;
    m.coup = 0;
    m.sursaut = false;
    m.hop = m.pHop = m.hopV = 0;
  }
  m.jumpBuf = 0;
  m.rollBuf = 0;
  m.attBuf = 0;
  steer(m, dTheta, h);
  const V = has ? gaitSpeed(I, T) * (0.35 + 0.65 * Math.max(0, Math.cos(dTheta))) : 0;
  if (m.v < V) m.v = Math.min(V, m.v + T.swimAccel * h);
  else m.v = Math.max(V, m.v - T.swimDrag * h);
  move(m, env, h, T.radius);
}

// ---------------------------------------------------------------------------
// Épée : coups au sol enchaînés, saut vertical
// coup au sol n (1 à 4) : durées de tuning.js
export const coupN = (T, n) => (n > 5 ? T.bottes[n - 6] : T.coups[n - 1]);
export const coupDe = (m) => coupN(m.T, m.coup);
// ce que pèse un coup, de 1 à 5 : la remontée comme l'ample, l'estoc comme l'inverse
export const poidsDe = (n) => (n === 6 ? 4 : n === 7 ? 3 : n);
const suivant = (n, T) => (n > 5 ? 2 : (n % T.coups.length) + 1);
// retour d'un coup : frappe finie, une esquive, une roulade ou un saut peuvent le couper
function slashFree(m) {
  const C = coupDe(m);
  return m.t >= C.elan + C.frappe - 1e-9;
}
// le coup suivant peut partir (après le dépassement)
function slashOpen(m) {
  if (m.state === 'SLAM') return m.t >= m.T.sautOuvre - 1e-9;
  const C = coupDe(m);
  return m.t >= C.elan + C.frappe + C.ouvre - 1e-9;
}

// part du pas (0 à 1) faite au temps t du coup : lisse, finie avec la frappe
export function slashAdvance(t, C, T) {
  const a = C.elan * T.coupDepart;
  return smooth01(clamp((t - a) / (C.elan + C.frappe - a), 0, 1));
}

function tryAttack(m, I) {
  const T = m.T;
  const s = m.state;
  if (m.grounded) {
    // garde, saut et attaque ensemble : saut vertical (aussi quand le saut suit de peu l'attaque)
    if (I.guard && m.jumpBuf > 0 && !backOrSide(m, I) && (SLASH_FROM.has(s) || (s === 'LAND' && !m.landHeavy))) return startLeap(m, true);
    if (s === 'SLASH' || s === 'SLAM') {
      if (!slashOpen(m)) return false;
      return startSlash(m, I, s === 'SLASH' ? suivant(m.coup, T) : 1);
    }
    if (ESQUIVES.has(s)) {
      if (!I.proie || !botteOuverte(m)) return false;
      if (s === 'APPUI') return plonger(m, I);
      return I.proie.d < T.botteLoin && startSlash(m, I, s === 'PASSE' ? 6 : 7);
    }
    if (SLASH_FROM.has(s) || (s === 'LAND' && !m.landHeavy)) return startSlash(m, I, m.comboT > 0 ? suivant(m.coup, T) : 1);
    return false;
  }
  if (s === 'JUMP' || s === 'FALL') return startLeap(m, m.gardeSaut && s === 'JUMP' && m.t <= T.sautFenetre);
  return false;
}

// stick vers le côté ou l'arrière du cap : en garde, le saut esquive
function backOrSide(m, I) {
  return I.mag > 0.05 && Math.abs(m.inputAngle) > Math.PI / 4;
}

function startSlash(m, I, n) {
  const T = m.T;
  // l'élan de course passe dans le premier pas, celui d'un coup précédent est fini
  m.elanV = m.state === 'SLASH' ? 0 : clamp(m.v * Math.cos(m.inputAngle * 0.5), 0, T.coupElanMax);
  m.v = m.vLat = m.omega = 0;
  m.carry = false;
  m.coup = n;
  m.coupId++;
  m.attBuf = 0;
  m.techApres = false;
  m.comboT = 0;
  m.fait = 0;
  // une botte va chercher l'ennemi où il est
  m.pas = n > 5 && I.proie ? clamp(I.proie.d - T.botteAllonge, ...T.bottePas) : coupN(T, n).pas;
  m.prevu = m.pas + m.elanV / T.coupElanFrein;
  m.prev = m.state;
  m.state = 'SLASH';
  m.t = 0;
  emit(m, 'slash', { coup: poidsDe(n), botte: n > 5 ? n : 0 });
  return true;
}

function slashStep(m, I, env, h, has, dTheta) {
  const T = m.T;
  const C = coupDe(m);
  // saut juste après l'attaque, en garde : les deux comptent ensemble
  if (I.guard && m.jumpBuf > 0 && m.t <= T.sautFenetre && !backOrSide(m, I)) {
    startLeap(m, true);
    leapStep(m, I, env, h, has, dTheta);
    return;
  }
  if (m.t <= C.elan) {
    // ennemi verrouillé à portée : le coup part vers lui, sauf si le stick demande nettement ailleurs
    if (I.viseCoup && I.vise !== undefined && (!has || Math.abs(wrapAngle(I.vise - m.heading - dTheta)) < T.coupVerrou)) viser(m, I, h, T.coupVisee);
    else if (has && !I.guard) m.heading = wrapAngle(m.heading + clamp(dTheta, -T.coupVisee * h, T.coupVisee * h));
  }
  if (m.t >= C.elan && m.t - h < C.elan) emit(m, 'swing', { coup: poidsDe(m.coup) });
  const step = m.pas * (slashAdvance(m.t, C, T) - slashAdvance(m.t - h, C, T));
  const k = Math.exp(-T.coupElanFrein * h);
  m.v = step / h + (m.elanV * (1 - k)) / (T.coupElanFrein * h);
  m.elanV *= k;
  m.vLat = 0;
  // au bord d'un vide, on frappe sur place
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  if (m.v > 0 && env.ground(m.x + fx * T.coupBord, m.z + fz * T.coupBord) < m.y - T.snapDown) m.v = m.elanV = 0;
  const plan = m.v * h;
  advance(m, env, h, plan);
  vertical(m, env, h);
  if (m.state !== 'SLASH') return;
  const back = m.t - C.elan - C.frappe;
  if (back >= C.retour - 1e-9 || (has && back >= C.retour * T.coupSortie)) {
    // l'enchaînement reste ouvert un instant
    m.comboT = T.coupSuite;
    endMove(m, I, has);
  }
}

// avance le geste de plan (m) ; contre un mur, le reste prévu (m.prevu − m.fait, où se posent les pieds) fond
function advance(m, env, h, plan) {
  const r = move(m, env, h, m.T.radius);
  m.fait += Math.abs(plan);
  if (r.hit) m.prevu = m.fait + Math.max(0, m.prevu - m.fait) * r.frac;
  return r;
}

// fin d'un geste : garde si elle est tenue, sinon allure libre
function endMove(m, I, has) {
  m.v = Math.max(0, m.v);
  m.vLat = 0;
  if (I.guard) setState(m, 'GUARD');
  else setLoco(m, has);
}

// gravités du bond : 2 h / t² en montée et en descente
const leapUp = (T) => (2 * T.sautHauteur) / (T.sautMontee * T.sautMontee);
const leapDown = (T) => (2 * T.sautHauteur) / (T.sautDescente * T.sautDescente);

// full : depuis la garde, hauteur et distance réglées ; sinon l'envol en cours, avec un sursaut
function startLeap(m, full) {
  const T = m.T;
  const ground = m.grounded;
  if (!full && m.sursaut) return false;
  m.coup = 0;
  m.coupId++;
  m.attBuf = m.jumpBuf = m.comboT = 0;
  m.omega = m.vLat = 0;
  m.coyote = 0;
  m.carry = false;
  m.leapOn = !ground;
  m.plonge = false;
  m.sursaut = true;
  m.tti = 1;
  if (full) {
    m.v = T.sautDistance / (T.sautMontee + T.sautDescente);
    // parti d'un saut de garde à peine commencé : même sommet
    if (!ground) m.vy = Math.sqrt(2 * leapUp(T) * Math.max(0.1, T.sautHauteur - (m.y - m.y0)));
  } else {
    m.vy = Math.max(m.vy, T.sautSursaut);
    m.v = Math.max(m.v, T.sautAvance);
  }
  setState(m, 'LEAP');
  emit(m, 'leap', { full });
  return true;
}

function leapStep(m, I, env, h, has, dTheta) {
  const T = m.T;
  if (!m.leapOn) {
    // appel au sol, genoux fléchis
    const v = m.v;
    m.v = 0;
    vertical(m, env, h);
    if (m.state !== 'LEAP') return;
    m.v = v;
    if (m.grounded && m.t < T.sautAppel - 1e-9) return;
    m.leapOn = true;
    m.grounded = false;
    m.airTime = 0;
    m.vy = leapUp(T) * T.sautMontee;
    emit(m, 'leapOff');
  }
  if (I.viseCoup && I.vise !== undefined && m.t < T.sautMontee) viser(m, I, h, 6);
  else if (has && !I.guard && m.t < T.sautMontee) m.heading = wrapAngle(m.heading + clamp(dTheta, -4 * h, 4 * h));
  // la lame retombe d'un appui sur lui : il revient sur sa proie au lieu de tomber à côté
  if (m.plonge && I.proie?.libre && m.vy <= 0) {
    const reste = Math.max(0.08, leapTime(m, env.ground(m.x, m.z)));
    const v = clamp((I.proie.d - T.plongeAllonge) / reste, -T.appuiRecul, T.plongeVitesse);
    m.v += clamp(v - m.v, -T.plongeElan * h, T.plongeElan * h);
  }
  if (m.v > T.sautVitesse) m.v = Math.max(T.sautVitesse, m.v - 14 * h);
  move(m, env, h, T.radius);
  // trapèzes : la hauteur ne dépend pas du pas
  const g = m.vy > 0 ? leapUp(T) : leapDown(T);
  const vy = Math.max(-T.terminal, m.vy - g * h);
  m.y += (m.vy + vy) * 0.5 * h;
  m.vy = vy;
  m.airTime += h;
  const gy = env.ground(m.x, m.z);
  if (m.y <= gy && m.vy <= 0) {
    land(m, gy, -m.vy);
    return;
  }
  // temps restant avant le sol (pente devant comprise) : la lame s'abat pour y arriver avec les pieds
  let t = leapTime(m, gy);
  t = leapTime(m, env.ground(m.x + Math.sin(m.heading) * m.v * t, m.z + Math.cos(m.heading) * m.v * t));
  const before = m.tti;
  m.tti = Math.min(t, before);
  if (before > T.sautFrappe && m.tti <= T.sautFrappe) emit(m, 'swing', { coup: 5 });
}

function leapTime(m, gy) {
  const T = m.T;
  const g2 = leapDown(T);
  if (m.vy > 0) {
    const g1 = leapUp(T);
    const top = m.y + (m.vy * m.vy) / (2 * g1);
    return m.vy / g1 + Math.sqrt(Math.max(0, (2 * (top - gy)) / g2));
  }
  return (m.vy + Math.sqrt(m.vy * m.vy + 2 * g2 * Math.max(0, m.y - gy))) / g2;
}

// ---------------------------------------------------------------------------
// Garde et esquives
function guardStep(m, I, env, h, surf, has) {
  const T = m.T;
  if (m.slopeAngle > (env.glisse || T.slideAngle) && !(!env.glisse && has && I.dirX * (env.slopeX || 0) + I.dirZ * (env.slopeZ || 0) > 0.3)) {
    setState(m, 'SLIDE');
    emit(m, 'slide');
    return;
  }
  m.omega = 0;
  viser(m, I, h, T.gardeVise);
  const V = has ? T.gardeVitesse * Math.min(1, 0.3 + 0.7 * I.mag) * surf.speed : 0;
  const dv = V * Math.cos(m.inputAngle) - m.v;
  const dl = V * Math.sin(m.inputAngle) - m.vLat;
  const d = Math.hypot(dv, dl);
  const k = d > 1e-9 ? Math.min(1, (T.gardeAccel * surf.accel * h) / d) : 0;
  m.v += dv * k;
  m.vLat += dl * k;
  // pas de glisse en garde : la vitesse de côté est voulue
  const lat = m.vLat;
  const r = move(m, env, h, T.radius);
  if (!r.hit) m.vLat = lat;
  vertical(m, env, h);
}

// Verrouillé sur un ennemi (I.vise : cap vers lui, gameplay/Verrou.js) : le corps lui fait face, d'autant plus vite qu'il en est loin
function viser(m, I, h, vite) {
  if (I.vise === undefined || I.vise === null) return;
  const e = wrapAngle(I.vise - m.heading);
  m.heading = wrapAngle(m.heading + clamp(e * (1 - Math.exp(-16 * h)), -vite * h, vite * h));
}

// Saut en garde : de côté, esquive ; vers l'arrière, salto ; sinon, saut ordinaire
function tryDodge(m, I, has) {
  const s = m.state;
  if (!(s === 'GUARD' || GUARD_FROM.has(s) || (s === 'LAND' && !m.landHeavy) || (s === 'SLASH' && slashFree(m)) || (s === 'TOUCHE' && m.t >= m.T.toucheLibre))) return false;
  if (!has || !backOrSide(m, I)) return false;
  const back = Math.abs(m.inputAngle) > (3 * Math.PI) / 4;
  // de côté, sous un gros coup : le salto que ce coup appelle (I.menace : 1 large, 2 tombant ; buffle/gestes.js, menaceDe)
  esquiver(m, back, back ? 0 : Math.sign(m.inputAngle), !back && I.menace ? COTE.length - 1 + I.menace : -1);
  return true;
}
function esquiver(m, back, cote, figure = -1) {
  const T = m.T;
  m.cote = cote;
  // jamais deux fois la même : chaque direction déroule les siennes (figures.js)
  if (back) m.figure = m.figDos = (m.figDos + 1) % DOS.length;
  else if (figure >= COTE.length) m.figure = figure;
  else m.figure = m.figCote = figure < 0 ? (m.figCote + 1) % COTE.length : figure;
  const saut = !back && m.figure >= COTE.length;
  // l'élan : ce qu'il courait déjà par là, et ce qui reste de la figure d'avant
  const par = back ? -m.v : m.cote * m.vLat;
  const elan = 1 + T.esquiveElan * clamp(par / 6, 0, 1) + (m.recu < T.esquiveSuite ? T.esquiveLiee : 0);
  m.recu = 9;
  m.jumpBuf = m.attBuf = m.comboT = 0;
  m.coup = 0;
  m.coupId++;
  m.v = m.vLat = m.omega = 0;
  m.carry = false;
  m.fait = 0;
  m.prevu = (back ? T.saltoDistance : saut ? T.esquiveSalto.distance : T.esquiveDistance) * elan;
  m.prev = m.state;
  m.state = back ? 'FLIP' : 'DODGE';
  m.t = 0;
  emit(m, back ? 'flip' : 'dodge', { side: m.cote, salto: saut });
}

// Part du trajet (0 à 1) d'une esquive de durée total, au temps t : rien avant depart, puis un élan bref et une
// vitesse qui s'éteint jusqu'au bout (peu de chemin reste à faire une fois les pieds au sol)
const ELAN = 0.15;
const AIRE = ELAN / 2 - (ELAN * ELAN) / 3 + ((1 - ELAN) * (1 - ELAN)) / 2;
export function dodgeAdvance(t, total, depart = 0) {
  const u = clamp((t - depart) / (total - depart), 0, 1);
  if (u < ELAN) return (u * u * (0.5 - u / 3)) / ELAN / AIRE;
  return 1 - ((1 - u) * (1 - u)) / 2 / AIRE;
}

// hauteur du bond au-dessus du terrain : parabole entre vol[0] et vol[1]
export function hopAt(t, vol, height) {
  const u = clamp((t - vol[0]) / (vol[1] - vol[0]), 0, 1);
  return 4 * height * u * (1 - u);
}

// bond au-dessus du terrain ; rend false quand le sol se dérobe (le corps part en chute, hauteur gardée)
function hopStep(m, env, h, vol, height, hop = hopAt(m.t, vol, height)) {
  const T = m.T;
  m.hopV = (hop - m.hop) / h;
  m.hop = hop;
  if (m.t >= vol[1] && m.t - h < vol[1]) {
    emit(m, 'dodgeLand', { salto: m.state === 'FLIP' || m.state === 'APPUI' || (m.state === 'EXPLOIT' && m.figure === 0) || (m.state === 'DODGE' && m.figure >= COTE.length), side: m.cote, ras: m.state === 'PASSE' });
    m.recu = 0;
    m.recuCote = m.cote;
    m.recuEtat = m.state;
  }
  const mi = (vol[0] + vol[1]) / 2;
  const F = figureDe(m.state, m.figure);
  if (m.t >= mi && m.t - h < mi && F.main_sol) emit(m, 'mainSol');
  // au ras du sol, la jambe soulève la poussière tout du long
  if (F.ras && m.t < vol[1] && Math.floor(m.t / 0.045) !== Math.floor((m.t - h) / 0.045)) emit(m, 'balaye', { side: m.cote, u: (m.t - vol[0]) / (vol[1] - vol[0]) });
  const gy = env.ground(m.x, m.z);
  if (gy >= m.y - T.snapDown) {
    m.y = gy;
    return true;
  }
  m.grounded = false;
  m.y += m.hop;
  m.py += m.pHop;
  m.vy = m.hopV;
  m.hop = m.pHop = 0;
  m.airTime = 0;
  m.coyote = 0;
  return false;
}

// Passé le sommet, direction toujours tenue : la figure ne meurt pas sur place, sa vitesse descend jusqu'à celle de la garde et
// s'y raccorde. Rend la vitesse plancher (m/s), 0 si la direction est lâchée.
function suite(m, I, has, vol, vers) {
  if (!has || m.t < (vol[0] + vol[1]) / 2) return 0;
  const T = m.T;
  return Math.max(0, Math.cos(m.inputAngle - vers)) * T.gardeVitesse * Math.min(1, 0.3 + 0.7 * I.mag);
}

function dodgeStep(m, I, env, h, has) {
  const T = m.T;
  viser(m, I, h, T.esquiveVise); // il tourne autour de l'ennemi sans le quitter des yeux
  const F = figureDe('DODGE', m.figure);
  const S = F.saut ? T.esquiveSalto : null;
  const duree = S ? S.temps : T.esquiveTemps;
  const depart = S ? S.depart : T.esquiveDepart;
  const inv = S ? S.inv : T.esquiveInv;
  const vol = volCote(T, m.figure);
  const pas = m.prevu * (dodgeAdvance(m.t, duree, depart) - dodgeAdvance(m.t - h, duree, depart));
  const step = Math.max(pas, suite(m, I, has, vol, (m.cote * Math.PI) / 2) * h);
  m.v = 0;
  m.vLat = (m.cote * step) / h;
  m.invincible = m.t >= inv[0] && m.t <= inv[1];
  const lat = m.vLat;
  const r = advance(m, env, h, step);
  if (!r.hit) m.vLat = lat;
  if (!hopStep(m, env, h, vol, F.haut)) {
    setState(m, 'FALL');
    return;
  }
  if (m.t >= duree - 1e-9) {
    const garde = has ? m.vLat : 0;
    endMove(m, I, has);
    m.vLat = garde;
  }
}

function flipStep(m, I, env, h, has) {
  const T = m.T;
  viser(m, I, h, T.esquiveVise);
  const pas = m.prevu * (dodgeAdvance(m.t, T.saltoTemps, T.saltoDepart) - dodgeAdvance(m.t - h, T.saltoTemps, T.saltoDepart));
  const step = Math.max(pas, m.grounded ? suite(m, I, has, T.saltoVol, Math.PI) * h : 0);
  m.vLat = 0;
  m.v = -step / h;
  m.invincible = m.t >= T.saltoInv[0] && m.t <= T.saltoInv[1];
  advance(m, env, h, step);
  if (m.grounded) hopStep(m, env, h, T.saltoVol, figureDe('FLIP', m.figure).haut);
  else {
    // le sol s'est dérobé : le tour se finit en l'air
    vertical(m, env, h);
    if (m.state !== 'FLIP') return;
  }
  if (m.t < T.saltoTemps - 1e-9) return;
  if (m.grounded) {
    const garde = has && I.guard ? m.v : 0;
    endMove(m, I, has);
    m.v = garde;
  } else setState(m, 'FALL');
}

// ---------------------------------------------------------------------------
// Bottes : ce que l'ennemi verrouillé permet, avec les mêmes boutons. Roulade vers lui : glissade entre ses jambes ; saut en garde vers
// lui : appui sur son poitrail ; attaque pendant une figure : le coup qui en naît, dès qu'elle le permet.
const partDe = (m) => m.t / m.duree;
function botteOuverte(m) {
  const T = m.T;
  if (m.state === 'EXPLOIT') return false; // il va au bout
  if (m.state === 'PASSE') return partDe(m) >= T.passeOuvre;
  if (m.state === 'APPUI') return m.t >= T.appuiChoc + T.appuiPlonge;
  return m.t >= (m.state === 'FLIP' ? T.saltoVol : volCote(T, m.figure))[1] + 0.02;
}
// un geste de combat ou de course peut-il laisser place à une botte ?
const botteDe = (m) => m.state === 'GUARD' || GUARD_FROM.has(m.state) || (m.state === 'LAND' && !m.landHeavy) || (m.state === 'SLASH' && slashFree(m));
const versLui = (I, has) => has && Math.abs(wrapAngle(Math.atan2(I.dirX, I.dirZ) - I.vise)) < 0.75;

function debutBotte(m, etat, prevu, duree) {
  m.jumpBuf = m.rollBuf = m.attBuf = m.techBuf = m.comboT = 0;
  m.plonge = false;
  m.coup = 0;
  m.coupId++;
  m.v = m.vLat = m.omega = 0;
  m.carry = false;
  m.fait = m.figure = 0;
  m.cote = 1;
  m.recu = 9;
  m.prevu = prevu;
  m.duree = duree;
  m.prev = m.state;
  m.state = etat;
  m.t = 0;
}

const tryPasse = (m, I, has) => versLui(I, has) && botteDe(m) && passer(m, I);
function passer(m, I) {
  const T = m.T;
  const p = I.proie;
  if (!p?.libre || !m.grounded || m.passeT < T.passeRepos || p.d < T.passePres || p.d > T.passeLoin) return false;
  // ses jambes s'ouvrent devant et derrière lui, pas de côté
  if (Math.abs(Math.sin(I.vise - p.cap)) > Math.sin(T.passeAxe)) return false;
  const long = p.d + T.passeAu;
  debutBotte(m, 'PASSE', long, clamp(long / T.passeVitesse, ...T.passeTemps));
  m.cap0 = I.vise;
  m.passeT = 0;
  emit(m, 'passe');
  return true;
}
// trajet fait : lancé, puis le sol le freine
const glisse = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 1.35);

function passeStep(m, I, env, h, has) {
  const T = m.T;
  const p = I.proie;
  const u = partDe(m);
  // la ligne suit ses jambes tant qu'il est devant
  if (p && p.d > 0.8 && u < 0.45) m.cap0 += clamp(wrapAngle(I.vise - m.cap0), -3 * h, 3 * h);
  // passé dessous, il se retourne vers lui en glissant encore
  const [a, b] = T.passePivot;
  m.heading = wrapAngle(m.cap0 + m.cote * Math.PI * smooth01(clamp((u - a) / (b - a), 0, 1)));
  const step = m.prevu * (glisse(u) - glisse((m.t - h) / m.duree));
  const e = m.cap0 - m.heading;
  const lat = (step / h) * Math.sin(e);
  m.v = (step / h) * Math.cos(e);
  m.vLat = lat;
  m.invincible = m.t > 0.03 && u < T.passeInv;
  if (!advance(m, env, h, step).hit) m.vLat = lat;
  if (u < 0.9 && Math.floor(m.t / 0.03) !== Math.floor((m.t - h) / 0.03)) emit(m, 'glisse', { cap: m.cap0, u });
  if (!hopStep(m, env, h, [0.05 * m.duree, 0.9 * m.duree], 0)) {
    setState(m, 'FALL');
    return;
  }
  if (m.t >= m.duree - 1e-9) endMove(m, I, has);
}

const tryAppui = (m, I, has) => versLui(I, has) && botteDe(m) && appuyer(m, I);
function appuyer(m, I) {
  const T = m.T;
  const p = I.proie;
  if (!p?.libre || !m.grounded || p.d < T.appuiPres || p.d > T.appuiLoin) return false;
  // collé à lui, il recule d'un rien pour lever le pied
  debutBotte(m, 'APPUI', p.d - T.appuiCorps, T.appuiChoc + volAppui(T));
  emit(m, 'elan');
  return true;
}
// s de l'appui au sol
export const volAppui = (T) => (T.appuiMonte + Math.sqrt(T.appuiMonte * T.appuiMonte + 2 * T.appuiPoids * T.appuiHaut)) / T.appuiPoids;
export function hautAppui(t, T) {
  const s = t - T.appuiChoc;
  if (s < 0) return T.appuiHaut * smooth01(clamp((t - 0.06) / (T.appuiChoc - 0.06), 0, 1));
  return Math.max(0, T.appuiHaut + T.appuiMonte * s - (T.appuiPoids * s * s) / 2);
}

function appuiStep(m, I, env, h, has) {
  const T = m.T;
  viser(m, I, h, T.coupVisee);
  const avant = m.t - h < T.appuiChoc;
  m.invincible = m.t >= T.appuiInv[0] && m.t <= T.appuiInv[1];
  if (avant && m.t >= T.appuiChoc) {
    // il s'est dérobé : rien sous le pied, simple saut
    if (!I.proie || I.proie.d > T.appuiCorps + 0.7) {
      m.hopV = 2.5;
      quitterSol(m, 'FALL');
      return;
    }
    emit(m, 'appui');
    m.fait = 0;
    m.prevu = T.appuiRecul * volAppui(T);
  }
  let step;
  if (m.t < T.appuiChoc) step = m.prevu * (smooth01(clamp(m.t / T.appuiChoc, 0, 1)) - smooth01(clamp((m.t - h) / T.appuiChoc, 0, 1)));
  else step = m.t < m.duree ? -T.appuiRecul * h : 0;
  m.v = step / h;
  m.vLat = 0;
  advance(m, env, h, step);
  if (!hopStep(m, env, h, [0.05, m.duree], 0, hautAppui(m.t, T))) return setState(m, 'FALL');
  if (m.plonge && botteOuverte(m) && m.t < m.duree - 0.15) return void plonger(m, I);
  if (m.t >= m.duree + 0.04) endMove(m, I, has);
}

// Exploits (exploits.js) : le corps suit sa trajectoire, rien ne l'atteint, aucun bouton ne le coupe
export function exploit(m, n, X) {
  debutBotte(m, 'EXPLOIT', 0, EXPLOITS[n].duree);
  m.figure = n;
  m.X = X;
  X.xs = m.x;
  X.zs = m.z;
  X.fait = 0;
  m.ordres.push(EXPLOITS[n].nom);
  return true;
}
const _E = { x: 0, z: 0, h: 0, cap: 0 };
function exploitStep(m, I, env, h, has) {
  const n = m.figure;
  const E = placeExploit(n, m.t, m.X, _E);
  m.invincible = true;
  for (const L = EXPLOITS[n].ordres; m.X.fait < L.length && m.t >= L[m.X.fait][0]; ) {
    const o = L[m.X.fait++][1];
    m.ordres.push(o);
    if (o === 'epaule') emit(m, 'appui');
  }
  m.heading = wrapAngle(m.heading + clamp(wrapAngle(E.cap - m.heading), -14 * h, 14 * h));
  const dx = E.x - m.x;
  const dz = E.z - m.z;
  const l = Math.hypot(dx, dz);
  const v = Math.min(l / h, 11);
  const e = l > 1e-5 ? Math.atan2(dx, dz) - m.heading : 0;
  m.v = v * Math.cos(e);
  m.vLat = v * Math.sin(e);
  advance(m, env, h, v * h);
  const vol = figureDe('EXPLOIT', n).vol;
  if (!hopStep(m, env, h, [0.02, vol[1]], 0, E.h)) return setState(m, 'FALL');
  if (m.t < m.duree - 1e-9) return;
  m.v = 0;
  endMove(m, I, has);
}

// Suites : les coups tapés avant la technique choisissent ce qu'elle donne. Aucun : l'estoc qui comble l'écart ; un : le balayage qui
// tourne autour de lui ; deux : la glissade entre ses jambes ; trois ou quatre : l'appui sur son torse, et la lame retombe d'elle-même.
// Ce que l'instant interdit (de côté, il charge…) devient le balayage. Un coup tapé dans la foulée attend son tour.
function tryTechnique(m, I) {
  const p = I.proie;
  if (!p || !m.grounded || !botteDe(m)) return false;
  // sa hache passe à portée de main, ou reste plantée devant lui
  if (p.hache) return exploit(m, 1, p.hache);
  if (p.pont) return exploit(m, 0, p.pont);
  const rang = m.state === 'SLASH' || m.comboT > 0 ? (m.coup > 5 ? 1 : m.coup) : 0;
  const suite = m.attBuf;
  if (!rang) startSlash(m, I, 7);
  else if (rang === 2 && passer(m, I));
  else if (rang > 2 && appuyer(m, I)) m.plonge = true;
  else {
    const a = m.inputAngle; // le stick choisit le côté ; sinon, il alterne
    esquiver(m, false, I.mag > 0.05 && Math.abs(Math.sin(a)) > 0.5 ? Math.sign(a) : -m.cote || 1, 1);
  }
  m.techBuf = 0;
  m.attBuf = suite;
  return true;
}
// le bond devient un vrai vol, hauteur et vitesse gardées
function quitterSol(m, etat) {
  m.grounded = false;
  m.y += m.hop;
  m.py += m.pHop;
  m.vy = m.hopV;
  m.hop = m.pHop = m.hopV = 0;
  m.airTime = m.coyote = 0;
  setState(m, etat);
}
// du haut de son tour, il abat la lame à deux mains (LEAP, puis SLAM)
function plonger(m, I) {
  m.attBuf = m.jumpBuf = m.comboT = 0;
  m.coupId++;
  m.leapOn = m.sursaut = true;
  m.tti = 1;
  quitterSol(m, 'LEAP');
  m.vy = Math.min(m.vy, 0);
  m.v = -m.T.appuiRecul;
  m.plonge = true;
  m.t = 0.14; // les bras sont déjà en route
  emit(m, 'leap', { full: false });
  return true;
}

// ---------------------------------------------------------------------------
// Troncs : s'accrocher, grimper (CLIMB), sommet (CLIMB_TOP), repartir.
// Sur le tronc, la racine visée est en A(s) + (r(s) + trunkGap) · n(θ) (au sommet : haut de l'axe, le
// point le plus haut de pts) et le cap vaut θ + π. Les raccords (accroche, arrivée au sommet, retour du
// sommet) partent de la position et de la vitesse du corps et passent par un décalage amorti critique
// (trunkSnapFreq) : la position ne saute jamais, la vitesse non plus (sauf l'impact de l'accroche, dont
// le corps garde trunkGrabCarry).
const TF = { s: 0, x: 0, y: 0, z: 0, r: 0, tx: 0, ty: 1, tz: 0, nx: 0, ny: 0, nz: 1 };
const TC = { s: 0, d: 0, r: 0, x: 0, y: 0, z: 0 };
const BASE = { x: 0, y: 0, z: 0 };
const LIM = { low: 0, max: 0, top: 0 };

const approach = (v, target, d) => (v < target ? Math.min(target, v + d) : Math.max(target, v - d));

// commande d'un axe du stick : 0 dans la zone morte, ±1 au-delà de trunkDead + trunkSpan
export function stickAxis(v, T) {
  const a = Math.abs(v || 0);
  if (a <= T.trunkDead) return 0;
  return Math.sign(v) * Math.min(1, (a - T.trunkDead) / T.trunkSpan);
}

// bornes de la racine sur un tronc (abscisses) : au plus bas à l'accroche (trunkLowH au-dessus du pied),
// au plus haut quand les mains (trunkHands plus haut) atteignent sommetY ; top : haut de l'axe
export function trunkLimits(tr, T, out = LIM) {
  const pts = tr.pts;
  out.top = trunkLength(pts);
  out.low = Math.min(trunkSAtY(pts, pts[0][1] + T.trunkLowH), out.top);
  out.max = trunkSAtY(pts, tr.sommetY) - T.trunkHands;
  return out;
}

function clearClimb(m) {
  m.trunk = m.mur = null;
  m.murK = m.murT = m.bordT = 0;
  m.climbS = m.climbTheta = m.climbSpeed = m.climbTurn = 0;
  m.climbTX = m.climbTZ = 0;
  m.climbTY = 1;
  m.trunkR = 0;
  m.sliding = false;
  m.slideHold = m.topT = 0;
  m.cvx = m.cvy = m.cvz = 0;
  m.snapX = m.snapY = m.snapZ = m.snapVX = m.snapVY = m.snapVZ = m.snapH = m.snapVH = 0;
}

// le tronc grimpé existe-t-il encore (obstacle présent) ?
function trunkListed(m, env) {
  const list = env.trunks ? env.trunks(m.x, m.z, m.y) : null;
  if (list) for (let i = 0; i < list.length; i++) if (list[i] === m.trunk) return true;
  return false;
}

// S'accrocher au tronc le plus proche à portée : jamais en portant ni à la nage ; en l'air, racine entre
// trunkGrabMinH et sommetY au-dessus du pied ; centre du corps (racine + trunkProbeY) à moins de
// r + radius + trunkGrabReach de l'axe ; sans entrée, ou stick tourné vers le tronc (à moins de 75°).
function tryGrab(m, I, env, fromGround) {
  const T = m.T;
  if (I.carry || I.swim || !env.trunks) return false;
  const list = env.trunks(m.x, m.z, m.y);
  if (!list || !list.length) return false;
  const has = I.mag > 0.05;
  const py = m.y + T.trunkProbeY;
  let best = null;
  let bestEdge = Infinity;
  let bestS = 0;
  for (let i = 0; i < list.length; i++) {
    const tr = list[i];
    if (tr === m.noGrab && (m.noGrabT > 0 || m.noGrabAir)) continue;
    if (!fromGround && (m.y - tr.pts[0][1] < T.trunkGrabMinH - 1e-9 || m.y > tr.sommetY)) continue;
    const L = trunkLimits(tr, T);
    if (L.max < L.low) continue; // trop court pour y tenir
    trunkClosest(tr.pts, m.x, py, m.z, TC);
    const edge = TC.d - TC.r - T.radius;
    if (edge > T.trunkGrabReach + 1e-9 || edge >= bestEdge) continue;
    if (has) {
      const ux = TC.x - m.x;
      const uz = TC.z - m.z;
      const ul = Math.hypot(ux, uz);
      if (ul > 1e-6 && (I.dirX * ux + I.dirZ * uz) / ul < T.trunkGrabCos) continue;
    }
    best = tr;
    bestEdge = edge;
    bestS = TC.s - T.trunkProbeY;
  }
  if (!best) return false;
  grab(m, best, bestS);
  return true;
}

// racine visée (BASE) sur le tronc grimpé, et repère en s (tangente, rayon) gardé pour l'animation
function climbBase(m, top, L) {
  const T = m.T;
  trunkFrame(m.trunk.pts, top ? L.top : m.climbS, m.climbTheta, TF);
  m.climbTX = TF.tx;
  m.climbTY = TF.ty;
  m.climbTZ = TF.tz;
  m.trunkR = TF.r;
  if (top) {
    BASE.x = TF.x;
    BASE.y = TF.y;
    BASE.z = TF.z;
  } else {
    const D = TF.r + T.trunkGap;
    BASE.x = TF.x + D * TF.nx;
    BASE.y = TF.y + D * TF.ny;
    BASE.z = TF.z + D * TF.nz;
  }
  return BASE;
}

// le décalage de raccord repart de la position courante vers la nouvelle racine visée b, à la vitesse
// (vx, vy, vz) du corps
function rebase(m, b, vx, vy, vz) {
  m.snapX = m.x - b.x;
  m.snapY = m.y - b.y;
  m.snapZ = m.z - b.z;
  m.snapVX = vx;
  m.snapVY = vy;
  m.snapVZ = vz;
}

// ressort amorti critique du décalage (position et cap), au pas fixe
function snapStep(m, h) {
  const w = m.T.trunkSnapFreq;
  const k = w * w;
  const c = 2 * w;
  m.snapVX += (-k * m.snapX - c * m.snapVX) * h;
  m.snapVY += (-k * m.snapY - c * m.snapVY) * h;
  m.snapVZ += (-k * m.snapZ - c * m.snapVZ) * h;
  m.snapVH += (-k * m.snapH - c * m.snapVH) * h;
  m.snapX += m.snapVX * h;
  m.snapY += m.snapVY * h;
  m.snapZ += m.snapVZ * h;
  m.snapH += m.snapVH * h;
  const left = Math.abs(m.snapX) + Math.abs(m.snapY) + Math.abs(m.snapZ) + Math.abs(m.snapH);
  const vel = Math.abs(m.snapVX) + Math.abs(m.snapVY) + Math.abs(m.snapVZ) + Math.abs(m.snapVH);
  if (left < 1e-6 && vel < 1e-5) m.snapX = m.snapY = m.snapZ = m.snapH = m.snapVX = m.snapVY = m.snapVZ = m.snapVH = 0;
}

function grab(m, tr, s) {
  const T = m.T;
  const L = trunkLimits(tr, T);
  // vitesse réelle du corps à l'arrivée (déplacement de ce pas, obstacle compris ; nulle au sol, l'accroche
  // passant avant le mouvement) : l'impact, dont il garde trunkGrabCarry
  const vx = (m.x - m.px) / H;
  const vz = (m.z - m.pz) / H;
  const vy = m.grounded ? 0 : m.vy;
  const impact = Math.hypot(vx, vy, vz);
  const fromGround = m.grounded;
  clearClimb(m);
  m.trunk = tr;
  m.climbS = clamp(s, L.low, L.max);
  trunkFrame(tr.pts, m.climbS, 0, TF);
  const dx = m.x - TF.x;
  const dz = m.z - TF.z;
  m.climbTheta = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : wrapAngle(m.heading + Math.PI);
  const k = T.trunkGrabCarry;
  rebase(m, climbBase(m, false, L), vx * k, vy * k, vz * k);
  m.snapH = wrapAngle(m.heading - (m.climbTheta + Math.PI));
  m.snapVH = m.omega;
  m.cvx = vx * k;
  m.cvy = vy * k;
  m.cvz = vz * k;
  m.v = m.vLat = m.vy = m.omega = 0;
  m.grounded = false;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = 0;
  m.jumpCutDone = true;
  m.carry = false;
  m.trunkJump = null;
  m.trunkExit = m.noGrab = null;
  m.noGrabT = 0;
  m.noGrabAir = false;
  setState(m, 'CLIMB');
  emit(m, 'grab', { impact, kind: tr.kind, fromGround });
}

function climbStep(m, I, env, h) {
  const T = m.T;
  // tronc disparu (île déchargée, arbre coupé) : chute propre ; jamais en portant
  if (!trunkListed(m, env)) return leaveTrunk(m, 'disparu');
  if (I.carry) return leaveTrunk(m, 'interdit');
  // saut : dos au tronc (ou du sommet) ; roulade : lâcher prise
  if (m.jumpBuf > 0) return trunkJump(m, I, m.state === 'CLIMB_TOP' ? 'top' : 'back');
  if (m.rollBuf > 0) return leaveTrunk(m, 'lacher');
  const st = I.stick;
  const sx = st ? st.x || 0 : 0;
  const sy = st ? st.y || 0 : 0;
  const ax = stickAxis(sx, T);
  const ay = stickAxis(sy, T);
  const L = trunkLimits(m.trunk, T);
  const x0 = m.x;
  const y0 = m.y;
  const z0 = m.z;
  // autour du tronc (stick droit : θ croît, vers la droite de l'écran caméra derrière)
  m.climbTurn = approach(m.climbTurn, ax * T.trunkTurn, T.trunkTurnAccel * h);
  const dTh = m.climbTurn * h;
  m.climbTheta = wrapAngle(m.climbTheta + dTh);
  let top = m.state === 'CLIMB_TOP';
  if (top && ay < 0) {
    // stick bas au sommet : on redescend, depuis la racine où les mains tiennent le haut
    setState(m, 'CLIMB');
    top = false;
    m.climbS = L.max;
    m.climbSpeed = 0;
    rebase(m, climbBase(m, false, L), m.cvx, m.cvy, m.cvz);
  }
  const s0 = m.climbS;
  if (top) {
    m.topT += h;
    m.climbSpeed = 0;
  } else {
    // glissade : stick bas franc tenu trunkSlideHold ; elle cesse dès que le stick n'est plus franc
    m.slideHold = sy <= -T.trunkSlideStick ? m.slideHold + h : 0;
    if (!m.sliding && m.slideHold > T.trunkSlideHold - 1e-9) {
      m.sliding = true;
      emit(m, 'slideStart', { v: -m.climbSpeed });
    } else if (m.sliding && m.slideHold === 0) {
      m.sliding = false;
      emit(m, 'slideStop', { v: -m.climbSpeed });
    }
    // vitesse le long de l'axe : montée, descente ou glissade ; sans entrée, arrêt amorti puis immobile
    const v = m.climbSpeed;
    let target;
    let acc;
    if (m.sliding) {
      target = -T.trunkSlideSpeed;
      acc = v > target ? T.trunkSlideAccel : T.trunkBrake;
    } else {
      target = ay > 0 ? ay * T.trunkUp : ay * T.trunkDown;
      acc = target * v >= 0 && Math.abs(target) > Math.abs(v) ? T.trunkAccel : T.trunkBrake;
    }
    m.climbSpeed = approach(v, target, acc * h);
    m.climbS = clamp(s0 + m.climbSpeed * h, 0, L.max);
  }
  // position : racine visée + décalage amorti ; cap face au tronc
  snapStep(m, h);
  const b = climbBase(m, top, L);
  m.x = b.x + m.snapX;
  m.y = b.y + m.snapY;
  m.z = b.z + m.snapZ;
  m.heading = wrapAngle(m.climbTheta + Math.PI + m.snapH);
  m.cvx = (m.x - x0) / h;
  m.cvy = (m.y - y0) / h;
  m.cvz = (m.z - z0) / h;
  m.vy = m.cvy;
  // distances au pas fixe : le long de l'axe et en arc ; arc latéral + vers le x local + (soit −dθ)
  const D = m.trunkR + T.trunkGap;
  m.climbDist += Math.abs(m.climbS - s0) + Math.abs(dTh) * D;
  m.climbArc -= dTh * D;
  if (!top && m.climbS >= L.max - 1e-9 && m.climbSpeed > 0) {
    // les mains atteignent sommetY : poirier au haut de l'axe
    if (m.sliding) emit(m, 'slideStop', { v: -m.climbSpeed });
    m.sliding = false;
    m.slideHold = 0;
    m.climbSpeed = 0;
    m.topT = 0;
    setState(m, 'CLIMB_TOP');
    rebase(m, climbBase(m, true, L), m.cvx, m.cvy, m.cvz);
    emit(m, 'climbTop');
    return;
  }
  // pieds au sol en descendant (ou bas de l'axe) : on quitte le tronc
  if (!top && m.climbSpeed < 0 && (m.climbS <= 0 || m.y - env.ground(m.x, m.z) <= T.trunkDropH)) leaveTrunk(m, 'pied');
}

// Quitter le tronc vers le bas (lâcher, pieds au sol, tronc disparu, interdit) : chute (FALL) avec la
// vitesse du corps (glissade comprise), en s'écartant du tronc de trunkPushOff ; ce tronc est ignoré par
// le balayage jusqu'à être sorti de son encombrement, et ne se saisit plus avant d'avoir touché le sol.
function leaveTrunk(m, cause) {
  const T = m.T;
  const tr = m.trunk;
  if (m.sliding) emit(m, 'slideStop', { v: -m.climbSpeed });
  emit(m, 'climbRelease', { cause, kind: tr.kind });
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  const vx = m.cvx;
  const vy = m.cvy;
  const vz = m.cvz;
  clearClimb(m);
  // cap face au tronc : s'en écarter, c'est reculer
  m.v = fx * vx + fz * vz - (cause === 'disparu' ? 0 : T.trunkPushOff);
  m.vLat = fz * vx - fx * vz;
  m.vy = vy;
  m.omega = 0;
  m.grounded = false;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = 0;
  m.jumpCutDone = true;
  m.carry = false;
  if (cause !== 'disparu') {
    m.trunkExit = tr;
    m.trunkExitT = 0;
    m.noGrab = tr;
    m.noGrabT = T.regrabDelay;
    m.noGrabAir = true;
  }
  setState(m, 'FALL');
}

// Sauter du tronc : 'back' dos au tronc, orientable de ±trunkJumpSpread au stick x ; 'top' du sommet, plus
// haut, vers le stick (direction monde de l'intention), sinon droit devant (cap θ + π, le tronc dans le dos)
function trunkJump(m, I, kind) {
  const T = m.T;
  const tr = m.trunk;
  let dir;
  if (kind === 'back') dir = m.climbTheta + stickAxis(I.stick ? I.stick.x : 0, T) * T.trunkJumpSpread;
  else dir = I.mag > 0.05 ? Math.atan2(I.dirX, I.dirZ) : m.climbTheta + Math.PI;
  if (m.sliding) emit(m, 'slideStop', { v: -m.climbSpeed });
  clearClimb(m);
  m.heading = wrapAngle(dir);
  m.omega = 0;
  m.v = T.trunkJumpH;
  m.vLat = 0;
  m.vy = T.jumpSpeed * (kind === 'top' ? T.trunkTopJump : 1);
  m.grounded = false;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = 0;
  m.jumpCutDone = false;
  m.jumpLong = false;
  m.carry = false;
  m.trunkJump = kind;
  m.trunkExit = tr;
  m.trunkExitT = 0;
  m.noGrab = tr;
  m.noGrabT = T.regrabDelay;
  m.noGrabAir = false;
  setState(m, 'JUMP');
  emit(m, 'climbJump', { kind });
}

// Sortie de l'encombrement du tronc quitté : en l'air, il reste ignoré ; au sol, on s'en écarte au moins
// à trunkPushOff (en plus du mouvement propre) jusqu'à en être sorti, trunkExitTime au plus.
function exitStep(m, env, h) {
  const T = m.T;
  const tr = m.trunkExit;
  if (m.trunk || m.mur || m.state === 'SWIM') {
    m.trunkExit = null;
    return;
  }
  if (!m.grounded) return;
  const foot = tr.pts[0];
  const clear = (tr.encombrement ?? foot[3] + 0.2) + T.radius;
  let ux = m.x - foot[0];
  let uz = m.z - foot[2];
  const d = Math.hypot(ux, uz);
  if (d >= clear - 1e-6 || m.trunkExitT >= T.trunkExitTime) {
    m.trunkExit = null;
    return;
  }
  m.trunkExitT += h;
  if (d > 1e-6) {
    ux /= d;
    uz /= d;
  } else {
    ux = -Math.sin(m.heading);
    uz = -Math.cos(m.heading);
  }
  const moved = (m.x - m.px) * ux + (m.z - m.pz) * uz;
  const step = Math.min(clear - d, T.trunkPushOff * h - moved);
  if (step <= 1e-9) return;
  OUT.trip = false;
  env.sweep(m, ux * step, uz * step, T.radius, OUT);
  m.x = OUT.x;
  m.z = OUT.z;
}

// ---------------------------------------------------------------------------
// Murs : escalader un bâtiment (WALL_CLIMB), se suspendre au bord du toit (LEDGE), se hisser (MANTLE).
// env.murs(x, z) donne les pans proches (navigation.js, mursProches) : segment a → b au nu du mur, normale n
// vers le dehors, bas, dessus du bord du toit en a et b, débord, pente du toit vers l'intérieur. Racine à
// l'abscisse murU du pan, écartée du nu : wallGap contre le mur, débord + ledgeGap au bord (murK de 0 à 1 :
// d'abord s'écarter, puis monter, pour contourner le débord) ; le hissage (murT de 0 à 1) monte dehors, puis
// passe au-dessus du bord. Redescendre du toit (roulade face au vide) rejoue le hissage à l'envers. Raccords :
// même décalage amorti que les troncs. Les obstacles du bâtiment quitté (murExit) sont ignorés par env.sweep
// jusqu'à en être sorti.
const doux = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const longueurMur = (p) => Math.hypot(p.bx - p.ax, p.bz - p.az);
const ecartMur = (p, x, z) => (x - p.ax) * p.nx + (z - p.az) * p.nz;
const abscisseMur = (p, L, x, z) => ((x - p.ax) * (p.bx - p.ax) + (z - p.az) * (p.bz - p.az)) / L;
// dessus du bord du toit à l'abscisse u ; racine au plus haut contre le mur, la tête sous le débord
export const bordMur = (p, u) => p.ya + ((p.yb - p.ya) * u) / longueurMur(p);
const hautMur = (p, u, T) => bordMur(p, u) - T.wallHead - (p.sous || 0);

// racine visée (BASE) sur le pan
function murBase(m) {
  const T = m.T;
  const p = m.mur;
  const L = longueurMur(p);
  const bord = bordMur(p, m.murU);
  const dehors = p.debord + T.ledgeGap;
  const yBord = bord - T.ledgeHands;
  let ecart;
  if (m.state === 'MANTLE') {
    const passe = doux((m.murT - 0.6) / 0.4);
    ecart = dehors - (dehors - p.debord + T.mantleIn) * passe;
    BASE.y = yBord + (bord + 0.06 * (1 - passe) - yBord) * doux(m.murT / 0.6);
    if (ecart < p.debord) BASE.y = Math.max(BASE.y, bord + p.pente * (p.debord - ecart));
  } else {
    ecart = T.wallGap + (dehors - T.wallGap) * doux(m.murK / 0.6);
    BASE.y = m.murY + (yBord - m.murY) * doux((m.murK - 0.5) / 0.5);
  }
  BASE.x = p.ax + ((p.bx - p.ax) * m.murU) / L + p.nx * ecart;
  BASE.z = p.az + ((p.bz - p.az) * m.murU) / L + p.nz * ecart;
  return BASE;
}

// prise d'un pan (accroche ou descente du toit) : le corps garde une part de sa vitesse d'arrivée
function prendreMur(m, p, u, y, state) {
  const k = m.T.trunkGrabCarry;
  const vx = (m.x - m.px) / H;
  const vz = (m.z - m.pz) / H;
  const vy = m.grounded ? 0 : m.vy;
  const fromGround = m.grounded;
  clearClimb(m);
  m.mur = p;
  m.murU = u;
  m.murY = m.climbS = y;
  m.climbTheta = Math.atan2(p.nx, p.nz);
  if (state === 'MANTLE') {
    m.murT = m.murK = 1;
    m.murSens = -1;
  }
  setState(m, state);
  rebase(m, murBase(m), vx * k, vy * k, vz * k);
  m.snapH = wrapAngle(m.heading - (m.climbTheta + Math.PI));
  m.snapVH = m.omega;
  m.v = m.vLat = m.vy = m.omega = 0;
  m.grounded = false;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = 0;
  m.jumpCutDone = true;
  m.carry = false;
  m.trunkJump = null;
  m.trunkExit = m.murExit = m.noGrab = null;
  m.noGrabT = 0;
  m.noGrabAir = false;
  emit(m, 'grab', { impact: Math.hypot(vx, vy, vz), kind: 'mur', fromGround });
}

// S'accrocher au pan le plus proche : dehors, face au mur (à moins de 60°), sans entrée ou stick vers lui,
// le bord du corps à moins de wallReach du nu (p.portee en l'air, par-dessus une clôture)
function tryMur(m, I, env, fromGround) {
  const T = m.T;
  if (I.carry || I.swim || !env.murs) return false;
  const list = env.murs(m.x, m.z);
  if (!list || !list.length) return false;
  let best = null;
  let bestE = Infinity;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p === m.noGrab && (m.noGrabT > 0 || m.noGrabAir)) continue;
    const e = ecartMur(p, m.x, m.z);
    if (e < 0.05 || e >= bestE || e - T.radius > (fromGround ? T.wallReach : p.portee || T.wallReach)) continue;
    if (-(Math.sin(m.heading) * p.nx + Math.cos(m.heading) * p.nz) < T.wallCos) continue;
    if (I.mag > 0.05 && -(I.dirX * p.nx + I.dirZ * p.nz) < T.wallCos) continue;
    const L = longueurMur(p);
    const u = abscisseMur(p, L, m.x, m.z);
    if (u < -T.wallSideReach || u > L + T.wallSideReach) continue;
    const top = hautMur(p, clamp(u, 0, L), T);
    if (m.y > top + 0.6 || m.y < p.bas - 1 || (!fromGround && m.y - env.ground(m.x, m.z) < T.trunkGrabMinH)) continue;
    best = p;
    bestE = e;
  }
  if (!best) return false;
  const L = longueurMur(best);
  const u = clamp(abscisseMur(best, L, m.x, m.z), 0, L);
  const low = env.ground(m.x, m.z) + T.trunkLowH;
  prendreMur(m, best, u, Math.min(Math.max(m.y, low), hautMur(best, u, T)), 'WALL_CLIMB');
  return true;
}

// Sur le toit, roulade face au vide tout près du bord : se retourner et se suspendre au bord
function tryDescente(m, I, env) {
  const T = m.T;
  if (!env.murs || I.carry || !(LOCO.has(m.state) || m.state === 'TURN' || m.state === 'PIVOT' || m.state === 'SKID')) return false;
  const list = env.murs(m.x, m.z);
  for (let i = 0; list && i < list.length; i++) {
    const p = list[i];
    const dedans = p.debord - ecartMur(p, m.x, m.z);
    if (dedans < -0.1 || dedans > T.descenteIn) continue;
    if (Math.sin(m.heading) * p.nx + Math.cos(m.heading) * p.nz < T.wallCos) continue;
    const L = longueurMur(p);
    const u = abscisseMur(p, L, m.x, m.z);
    if (u < -T.wallSideReach || u > L + T.wallSideReach) continue;
    const c = clamp(u, 0, L);
    if (Math.abs(m.y - bordMur(p, c) - p.pente * dedans) > 0.5) continue;
    prendreMur(m, p, c, hautMur(p, c, T), 'MANTLE');
    return true;
  }
  return false;
}

function murStep(m, I, env, h) {
  const T = m.T;
  const p = m.mur;
  const list = env.murs ? env.murs(m.x, m.z) : null;
  if (!list || !list.includes(p)) return leaveMur(m, 'disparu');
  if (I.carry) return leaveMur(m, 'interdit');
  if (m.state !== 'MANTLE') {
    if (m.jumpBuf > 0) return murJump(m, I);
    if (m.rollBuf > 0) return leaveMur(m, 'lacher');
  }
  const ax = stickAxis(I.stick ? I.stick.x : 0, T);
  const ay = stickAxis(I.stick ? I.stick.y : 0, T);
  const L = longueurMur(p);
  const x0 = m.x;
  const y0 = m.y;
  const z0 = m.z;
  const u0 = m.murU;
  const s0 = m.murY;
  // de côté : contre le mur ou suspendu, jamais pendant un passage ; droite de l'écran, face au mur
  const pose = (m.state === 'WALL_CLIMB' && m.murK === 0) || (m.state === 'LEDGE' && m.murK === 1);
  const droite = (p.nz * (p.bx - p.ax) - p.nx * (p.bz - p.az)) / L;
  const vLat = approach(m.climbTurn * T.trunkGap, pose ? ax * (m.state === 'LEDGE' ? T.ledgeSide : T.wallSide) : 0, T.trunkAccel * h);
  m.murU = clamp(u0 + vLat * droite * h, 0, L);
  const du = (m.murU - u0) * droite;
  m.climbTurn = m.murU === u0 ? 0 : vLat / T.trunkGap;
  m.climbArc -= du;
  if (m.state === 'WALL_CLIMB') {
    const top = hautMur(p, m.murU, T);
    if (m.murK > 0) {
      // retour du bord : contre le mur avant de descendre
      m.murK = Math.max(0, m.murK - h / T.ledgeTime);
      m.murY = top;
      m.climbSpeed = 0;
    } else {
      const v = m.climbSpeed;
      const target = ay > 0 ? ay * T.wallUp : ay * T.wallDown;
      m.climbSpeed = approach(v, target, (target * v >= 0 && Math.abs(target) > Math.abs(v) ? T.trunkAccel : T.trunkBrake) * h);
      m.murY = Math.min(m.murY + m.climbSpeed * h, top);
      if (m.murY >= top - 1e-9 && ay > 0) {
        m.climbSpeed = 0;
        m.bordT = 0;
        setState(m, 'LEDGE');
        emit(m, 'ledge');
      }
    }
  } else if (m.state === 'LEDGE') {
    m.climbSpeed = 0;
    m.murK = Math.min(1, m.murK + h / T.ledgeTime);
    m.murY = hautMur(p, m.murU, T);
    if (m.murK === 1) {
      m.bordT += h;
      if (ay < 0) setState(m, 'WALL_CLIMB');
      else if (ay > 0 && m.bordT >= T.ledgeHold) {
        m.murT = 0;
        m.murSens = 1;
        setState(m, 'MANTLE');
        emit(m, 'hisse');
      }
    }
  } else {
    m.murT = clamp(m.murT + (m.murSens * h) / T.mantleTime, 0, 1);
    if (m.murSens < 0 && m.murT === 0) {
      m.bordT = 0;
      setState(m, 'LEDGE');
      emit(m, 'ledge');
    }
  }
  snapStep(m, h);
  const b = murBase(m);
  m.x = b.x + m.snapX;
  m.y = b.y + m.snapY;
  m.z = b.z + m.snapZ;
  m.heading = wrapAngle(m.climbTheta + Math.PI + m.snapH);
  m.climbS = m.murY;
  m.cvx = (m.x - x0) / h;
  m.cvy = (m.y - y0) / h;
  m.cvz = (m.z - z0) / h;
  m.vy = m.cvy;
  m.climbDist += Math.abs(du) + Math.abs(m.murY - s0);
  if (m.state === 'MANTLE' && m.murSens > 0 && m.murT === 1) {
    // debout sur le toit
    clearClimb(m);
    m.grounded = true;
    m.v = m.vLat = m.vy = m.omega = m.jumpBuf = m.rollBuf = 0;
    setState(m, 'IDLE');
    emit(m, 'toit');
    return;
  }
  // pieds au sol en descendant
  if (m.state === 'WALL_CLIMB' && m.climbSpeed < 0 && (m.murY <= p.bas - 1 || m.y - env.ground(m.x, m.z) <= T.trunkDropH)) leaveMur(m, 'pied');
}

// commun aux départs : en l'air, les obstacles du bâtiment ignorés jusqu'à en être sorti
function quitterMur(m, state, air) {
  const p = m.mur;
  clearClimb(m);
  m.omega = 0;
  m.grounded = false;
  m.coyote = m.airTime = m.jumpBuf = m.rollBuf = 0;
  m.carry = false;
  m.murExit = p;
  m.murExitT = 0;
  m.noGrab = p;
  m.noGrabT = m.T.regrabDelay;
  m.noGrabAir = air;
  setState(m, state);
}

// Lâcher (roulade, pieds au sol, bâtiment retiré, interdit) : chute en s'écartant du mur
function leaveMur(m, cause) {
  emit(m, 'climbRelease', { cause, kind: 'mur' });
  const vy = Math.min(0, m.cvy);
  quitterMur(m, 'FALL', true);
  m.v = cause === 'disparu' ? 0 : -m.T.trunkPushOff;
  m.vLat = 0;
  m.vy = vy;
  m.jumpCutDone = true;
}

// Sauter dos au mur, orientable au stick (comme depuis un tronc)
function murJump(m, I) {
  const T = m.T;
  const dir = m.climbTheta + stickAxis(I.stick ? I.stick.x : 0, T) * T.trunkJumpSpread;
  quitterMur(m, 'JUMP', false);
  m.heading = wrapAngle(dir);
  m.v = T.trunkJumpH;
  m.vLat = 0;
  m.vy = T.jumpSpeed;
  m.jumpCutDone = m.jumpLong = false;
  m.trunkJump = 'back';
  emit(m, 'climbJump', { kind: 'back', mur: true });
}

// sortie de l'encombrement du mur quitté : au moins à trunkPushOff, jusqu'à wallClear du nu
function sortieMurStep(m, env, h) {
  const T = m.T;
  const p = m.murExit;
  const e = ecartMur(p, m.x, m.z);
  m.murExitT += h;
  if (m.mur || m.trunk || m.state === 'SWIM' || e >= T.wallClear || m.murExitT >= T.trunkExitTime) {
    m.murExit = null;
    return;
  }
  const step = Math.min(T.wallClear - e, T.trunkPushOff * h - (m.x - m.px) * p.nx - (m.z - m.pz) * p.nz);
  if (step <= 1e-9) return;
  OUT.trip = false;
  env.sweep(m, p.nx * step, p.nz * step, T.radius, OUT);
  m.x = OUT.x;
  m.z = OUT.z;
}
