import { pasPermis, horsSentier, GLISSE } from '../world/chemins/sentiers.js';
import * as THREE from 'three';
import { groundAt, obstacleAt, waterDepth, pushOut, troncsProches, mursProches, toitDevant, setGroundRef } from '../world/navigation.js';
import { U, ORIGIN } from '../core/globals.js';
import { waterSurfaceAt } from '../world/env/water.js';
import { resteCap, createMotor, stepMotor, resetMotor, interpolate, climbable, arriveIntent, setProfile, COUPS, ESQUIVES, H, bordMur, attraperMotor, projeterMotor, toucherMotor } from './locomotion/motor.js';
import { strideLength, advanceGaitPhase, phaseRelance } from './locomotion/pose.js';
import { fouleeVirage } from './locomotion/virage.js';
import { NAGE } from '../models/personnage/gabarit.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
// glissement le long d'un obstacle : directions déviées essayées tour à tour
const SLIDE_ANGLES = [0.5, -0.5, 1.0, -1.0, 1.35, -1.35];
// États au sol où l'on marche (les pas, la poussière et les sons de pas en découlent)
const STEPPING = new Set(['WALK', 'RUN', 'SPRINT', 'LAND', 'ROLL_RECOVER', 'IDLE', 'GUARD']);

// minmod : pente d'un vrai versant ; au bord d'une falaise, l'un des côtés est plat → 0
const minmod = (a, b) => (a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b);
// troncs grimpables cherchés autour du personnage : pied à moins de 4 m (stipe penché de 1,8 m au plus,
// plus la portée d'accroche)
const TRUNK_SEARCH = 4;
const MUR_SEARCH = 2; // m : pans de mur grimpables autour du joueur
const TOIT_CORPS = 1.4; // m au-dessus des pieds : un toit plus bas arrête le corps
// Seuils de l'animation en fractions de la course réglée (T.run) : 3,6 et 3,3 m/s à 5,4 m/s
const RUN_POSE_FRACTION = 3.6 / 5.4; // pose « run » au-delà
const WALK_REF_FRACTION = 3.3 / 5.4; // référence des poses existantes et de l'intensité des pas
// Seuils de la nage comptés depuis la ligne d'eau NAGE (racine sous la surface à la nage, gabarit.js) :
// réglés sur le chibi (0,6 / 0,45 / 0,4 m quand NAGE valait 0,66), ils gardent pour tout gabarit le même
// écart entre la racine et le fond (chibi : 5 mm de plus qu'avant, comme sa ligne d'eau, 0,665 m). Héros :
// 0,86 / 0,71 / 0,66 m (restés à 0,6 et 0,45, la racine descendrait de 0,32 m sous le fond à l'entrée et
// de 0,47 m à la sortie, contre 0,06 et 0,21 m).
const SWIM_IN = NAGE - 0.06; // profondeur où l'on se met à nager (eau à la poitrine)
const SWIM_OUT = NAGE - 0.21; // … où l'on cesse de nager ; jusque-là, on patauge (surface 'shallow')
const SWIM_AIR = NAGE - 0.26; // en l'air, on nage une fois les pieds à tant sous la surface

// Contrôleur du personnage : la physique vit dans le moteur de locomotion
// (locomotion/motor.js) ; ici on lui fournit le sol, l'eau et les collisions,
// on gère le clic pour aller, les sièges, les actions, et on transmet tout à l'animation.
export class Player {
  constructor(character) {
    this.character = character;
    this.pos = new THREE.Vector3(0, 1, 4.5);
    this.vel = new THREE.Vector3();
    this.facing = Math.PI; // regarde vers +z (la caméra) au départ
    this.previousFacing = this.facing;
    this.mode = 'free'; // free | goto | seated | action | boat | air
    this.swimming = false;
    this.target = null;
    this.seat = null;
    this.action = null;
    this.locked = false; // vrai pendant une session de focus
    this.stepPhase = 0; // phase visuelle conservée sur deux demi-cycles
    this.stepEventPhase = 0; // phase distincte des appuis sonores et des événements
    this.actualSpeed = 0;
    this.targetSpeed = 0;
    this.onStep = null;
    this.stuck = 0;
    this.radius = 0.3;
    // moteur de locomotion et ce qu'il a produit pendant l'image
    this.motor = createMotor();
    this.events = [];
    // stick : axes bruts { x, y } indépendants de la caméra (sur un tronc) ; carry : porte un objet
    this.intent = { dirX: 0, dirZ: 0, mag: 0, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, noSkid: false, swim: false, speed: 0, stick: null, carry: false, attack: false, guard: false, armed: true };
    // épée : appui d'attaque pas encore lu par le moteur ; temps (s) avant de la ranger
    this._attaque = false;
    this.epeeT = 0;
    // Instantané pour l'animation. Convention (voir locomotion/motor.js) : latéral + = (cos θ, −sin θ),
    // x local + du personnage ; aLat, bank, bankTarget > 0 dans un virage à omega > 0 (intérieur de ce
    // côté) ; handSide +1 = main de ce côté (os HAND_R du gabarit), −1 = l'autre, 0 hors contact ;
    // aLong (= accF) > 0 en accélération. Unités : m, m/s², rad, coordonnées monde.
    this.loco = {
      state: 'IDLE', t: 0, v: 0, vLat: 0, vy: 0, omega: 0, heading: 0, inputAngle: 0, grounded: true, phase: 0, stride: 0.5, sprintTime: 0, slopeAlong: 0, chain: 0, airTime: 0, impact: 0, rollT: 0, landHeavy: false, stopOnly: false, jumpLong: false, swim: false, surface: 'grass',
      accF: 0, // = aLong (compatibilité de pose.js et Character.js)
      aLat: 0, aLong: 0, bank: 0, bankVel: 0, bankTarget: 0, gripUse: 0,
      sens: 1, resteCap: 0, // demi-tour (dérapage, pivot) : côté (± 1, signe du cap), angle qui reste à tourner
      handDown: false, handSide: 0, handX: 0, handY: 0, handZ: 0, handRise: 0,
      // Tronc (états CLIMB, CLIMB_TOP ; géométrie dans locomotion/trunk.js) : racine en
      // A(climbS) + (trunkR + trunkGap) · n(climbTheta), cap climbTheta + π. climbTangent : tangente
      // unitaire monde en climbS ; climbSpeed : m/s le long de l'axe (+ en montée) ; climbTurn : dθ/dt ;
      // climbDist : distance cumulée sur le tronc (montée, descente, arc) ; climbArc : abscisse latérale
      // continue (θ déroulé × (r + trunkGap), + vers le x local +) ; trunk : tronc grimpé (troncMonde) ;
      // topT : temps au sommet ; trunkJump : 'back' | 'top' depuis le saut d'un tronc jusqu'à la réception.
      climbS: 0, climbTheta: 0, climbTangent: [0, 1, 0], trunkR: 0, climbSpeed: 0, onTop: false, sliding: false,
      // Mur (WALL_CLIMB, LEDGE, MANTLE) : mur = pan grimpé ; murD : racine → nu du mur ou bout des tuiles ; murH :
      // racine → dessus du bord ; murPente : pente du bord vers le x local + ; murT : avancée du hissage ; toit : posé sur un toit
      mur: null, murD: 0, murH: 0, murPente: 0, murT: 0, toit: false,
      climbTurn: 0, climbDist: 0, climbArc: 0, trunk: null, topT: 0, trunkJump: null, interp: 1,
      saltoU: 0, saltoSol: 0, // salto dans le vide : tour (0 aucun, 1 bouclé, continue ensuite), jambes prêtes au sol
      // Épée et esquives (locomotion/combatPose.js) : coup 1 à 4 ; coupId change à chaque geste ; tti : s avant
      // l'impact du saut vertical ; hop : hauteur du bond au-dessus du sol (comprise dans pos.y) ; cote ±1 ;
      // reste : m encore à parcourir dans le geste ; gel : arrêt sur image ; epee : tenue en main ;
      // invincible : fenêtre d'esquive (pour les futurs ennemis) ; sol(x, z) : hauteur du sol depuis les pieds.
      coup: 0, coupId: 0, tti: 0, leapOn: false, hop: 0, cote: 0, reste: 0, gel: false, epee: false, invincible: false, tuning: null,
      sol: (x, z) => groundAt(x, z, this.motor.y).y - (this.pos.y - this.loco.hop),
    };
    this.env = {
      surface: 'grass',
      slopeX: 0,
      slopeZ: 0,
      // plus haute surface atteignable depuis les pieds : dans une maison, son plancher ; sur le toit, le toit
      ground: (x, z) => groundAt(x, z, this.motor.y).y,
      // là où finit une chute : le sol, ou l'eau si elle est assez profonde pour nager
      niveau: (x, z) => {
        const s = groundAt(x, z, this.motor.y);
        const d = s.deck ? 0 : waterDepth(x, z);
        return d > SWIM_IN ? s.y + d : s.y;
      },
      sweep: (m, dx, dz, r, out) => this.sweep(m, dx, dz, r, out),
      // troncs grimpables proches (même objet d'une image à l'autre tant que l'arbre existe)
      trunks: (x, z) => troncsProches(x, z, TRUNK_SEARCH, this._trunks),
      // pans de mur grimpables proches (bâtiments posés)
      murs: (x, z) => mursProches(x, z, MUR_SEARCH, this._murs),
    };
    this._trunks = [];
    this._murs = [];
    // dernier sol ordinaire foulé, à sauvegarder depuis un mur ou un toit ; perche : pas redescendu depuis
    this.solBas = null;
    this.perche = false;
    this._view = { x: 0, y: 0, z: 0, heading: 0 };
    this._climbView = { x: 0, y: 0, z: 0 };
    this._lastDist = 0;
    this._resync = true;
  }

  // référence des poses existantes (3,3 m/s pour une course à 5,4 m/s)
  get walkSpeed() {
    return this.motor.T.run * WALK_REF_FRACTION;
  }

  // vrai pendant la fenêtre d'une esquive : aucun coup ne doit toucher le joueur
  get invincible() {
    return (this.mode === 'free' || this.mode === 'goto') && this.motor.invincible;
  }

  // Bouton de technique (△, B) : seulement face à un ennemi verrouillé ; ce qu'il donne dépend des coups d'avant (motor.js, « Suites »)
  technique() {
    if (this.locked || (this.mode !== 'free' && this.mode !== 'goto')) return false;
    this._technique = true;
    return true;
  }

  // Appui d'attaque : lu par le moteur à la prochaine image, qui choisit le coup (et garde l'appui au besoin)
  attaquer() {
    if (this.locked || (this.mode !== 'free' && this.mode !== 'goto')) return false;
    this._attaque = true;
    return true;
  }

  // Un coup l'envoie en l'air vers (dirX, dirZ) : v au sol, vy vers le haut (m/s). Faux s'il ne peut pas être touché
  projeter(dirX, dirZ, v, vy, alea = Math.random()) {
    if (!this.atteignable()) return false;
    projeterMotor(this.motor, dirX, dirZ, v, vy, alea);
    // déjà en l'air pour ce qui lit l'instantané dans la même image (vie)
    this.loco.grounded = false;
    this.loco.state = 'TRIP';
    return true;
  }

  // Un coup le blesse sans le jeter à terre : il recule vers (dirX, dirZ), plié ; force de 0 à 1. Faux s'il ne peut pas être touché
  toucher(dirX, dirZ, force) {
    if (!this.atteignable()) return false;
    toucherMotor(this.motor, dirX, dirZ, force);
    return true;
  }

  // Attrapé par un ennemi, qui le place à chaque image (gameplay/moments.js). Faux s'il ne peut pas l'être
  attraper() {
    if (!this.atteignable()) return false;
    attraperMotor(this.motor);
    return true;
  }

  // peut-il recevoir un coup ? Oui : le moteur est prêt à le jouer
  atteignable() {
    if (this.invincible || this.locked || this.swimming) return false;
    if (this.mode === 'seated') this.stand();
    if (this.mode === 'goto') {
      this.mode = 'free';
      this.target = null;
    }
    if (this.mode !== 'free') return false;
    const m = this.motor;
    if (this._resync) {
      resetMotor(m, this.pos.x, this.pos.y, this.pos.z, this.facing);
      this._resync = false;
      this._lastDist = m.dist;
    }
    return true;
  }

  setProfile(profile) {
    setProfile(this.motor, profile);
  }

  // sur un tronc (CLIMB ou CLIMB_TOP) ou un bâtiment (WALL_CLIMB, LEDGE, MANTLE)
  get climbing() {
    return !!(this.motor.trunk || this.motor.mur);
  }

  // Position à sauvegarder { x, z } : la position courante, ou sur un tronc le pied de l'arbre, repoussé
  // hors de son obstacle du côté du corps ; jamais dans un obstacle (le tronc qu'on vient de quitter compris).
  savePosition(out = { x: 0, z: 0 }) {
    const m = this.motor;
    const tr = m.trunk;
    if (tr) {
      const foot = tr.pts[0];
      const d = (tr.encombrement ?? foot[3] + 0.2) + this.radius + 0.05;
      out.x = foot[0] + Math.sin(m.climbTheta) * d;
      out.z = foot[2] + Math.cos(m.climbTheta) * d;
    } else if (this.perche && this.solBas) {
      // sur un mur, un toit, ou en train d'en tomber : là où l'on a quitté le sol
      out.x = this.solBas.x;
      out.z = this.solBas.z;
    } else {
      out.x = this.pos.x;
      out.z = this.pos.z;
    }
    pushOut(out, this.radius);
    return out;
  }

  place(x, z, facing = this.facing) {
    this.pos.set(x, groundAt(x, z).y, z);
    this.facing = facing;
    this.previousFacing = facing;
    this._resync = true;
    this.sync();
  }

  goTo(x, z, onArrive = null, stopDist = 0.25) {
    if (this.locked) return;
    if (this.mode === 'seated') this.stand();
    this.mode = 'goto';
    this.target = { x, z, onArrive, stopDist, far: Math.hypot(x - this.pos.x, z - this.pos.z) > 8 };
    this.stuck = 0;
  }

  sitAt(seat) {
    // seat : { x, z, y, facing, pose }
    this.mode = 'seated';
    this.seat = seat;
    this.target = null;
    this.vel.set(0, 0, 0);
    this.character.setPose(seat.pose || 'sit');
  }

  stand() {
    if (this.mode !== 'seated') return;
    const s = this.seat;
    this.mode = 'free';
    this.seat = null;
    // se relève un peu devant le siège
    if (s && s.exit) {
      this.pos.x = s.exit.x;
      this.pos.z = s.exit.z;
      this.pos.y = groundAt(s.exit.x, s.exit.z).y;
    }
    this._resync = true;
    this.character.setPose('idle');
    this.character.bounce(0.8);
  }

  // écran-titre : assis contre un arbre, les pieds en { x, z } (locomotion/adosse.js), puis debout au même endroit
  adosser({ x, z, cap }) {
    this.place(x, z, cap);
    this.sitAt({ x, y: this.pos.y, z, facing: cap, pose: 'adosse' });
    this.sync();
  }

  relever() {
    if (this.mode !== 'seated') return;
    this.mode = 'free';
    this.seat = null;
    this._resync = true;
    this.character.setPose('idle');
  }

  playAction(pose, duration, onEnd) {
    this.mode = 'action';
    this.action = { pose, t: 0, duration, onEnd };
    this.vel.set(0, 0, 0);
    this.motor.v = this.motor.vLat = 0;
    this.character.setPose(pose);
  }

  faceTowards(x, z) {
    this.facing = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.motor.heading = this.motor.pHeading = this.facing;
    this.motor.omega = 0;
  }

  // ---------------------------------------------------------------------------
  // Collisions pour le moteur : obstacles, eau profonde (on nage), marches et parois.
  // Les descentes sont toujours permises : au-delà d'un rebord, le moteur fait tomber.
  sweep(m, dx, dz, r, out) {
    const len = Math.hypot(dx, dz);
    const fromY = this.swimming ? groundAt(m.x, m.z).y : m.y;
    out.hit = false;
    out.frac = 1;
    out.trip = false;
    if (this.free(m, m.x + dx, m.z + dz, len, r, dx / len, dz / len, fromY)) {
      out.x = m.x + dx;
      out.z = m.z + dz;
      return out;
    }
    out.hit = true;
    // obstacle bas (buisson, rocher, souche…) percuté de face : le moteur peut faire trébucher
    const o = this._block;
    if (o && o.low) {
      const ox = o.x - m.x;
      const oz = o.z - m.z;
      const d = Math.hypot(ox, oz) || 1;
      out.trip = (dx * ox + dz * oz) / (len * d) > 0.55;
    }
    for (const a of SLIDE_ANGLES) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rx = (dx * c - dz * s) * c;
      const rz = (dx * s + dz * c) * c;
      const l = len * c;
      if (this.free(m, m.x + rx, m.z + rz, l, r, rx / l, rz / l, fromY)) {
        out.x = m.x + rx;
        out.z = m.z + rz;
        out.frac = c * c;
        return out;
      }
    }
    out.x = m.x;
    out.z = m.z;
    out.frac = 0;
    return out;
  }

  free(m, x, z, dist, r, ux, uz, fromY) {
    // le tronc qu'on vient de quitter ne retient pas (on sort de son obstacle)
    const o = obstacleAt(x, z, r * 0.9, m.trunkExit?.obstacle || m.murExit?.mur || null, m.y);
    // en basculant par-dessus un obstacle bas, on ne s'y cogne pas
    if (o && !(o.low && m.state === 'TRIP')) {
      this._block = o;
      return false;
    }
    this._block = null;
    const g = groundAt(x, z, m.y);
    if (!g.deck && waterDepth(x, z) > 0.32) return true; // eau profonde : on nage
    const T = m.T;
    // un toit trop haut pour y monter, plus bas que la tête : il arrête (sauf déjà dessous)
    if (toitDevant(x, z, m.y, TOIT_CORPS) && !toitDevant(m.x, m.z, m.y, TOIT_CORPS)) return false;
    // en l'air : on passe au-dessus de tout ce qui est plus bas que les pieds
    if (!m.grounded && !this.swimming) return g.y <= m.y + T.stepUp * 0.5;
    const dy = g.y - fromY;
    // montagne : on suit les sentiers (world/chemins/sentiers.js)
    if (!g.deck && !pasPermis(m.x, m.z, x, z, dy, dist, ux, uz, (a, b) => groundAt(a, b).y)) return false;
    if (dy <= 0.08) return true;
    if (g.deck) return dy < T.stepUp;
    const ahead = groundAt(x + ux * 0.3, z + uz * 0.3).y - g.y;
    return climbable(dy, dist, ahead, T);
  }

  // Compatibilité avec l'ancien contrôle (sièges, interactions)
  canGo(x, z, dist) {
    return this.free(this.motor, x, z, dist, this.radius, 0, 0, this.pos.y);
  }

  // ---------------------------------------------------------------------------
  update(dt, intent = null, legacyRun = false) {
    // Les longues images après un onglet inactif ne doivent pas téléporter le joueur.
    dt = Math.min(Math.max(dt || 0, 0), 0.05);
    // sol à la hauteur du joueur (dessus d'une île céleste, ou relief d'en bas)
    setGroundRef(this.pos.y);
    if (intent && intent.isVector3) intent = { move: intent, sprint: legacyRun };
    const c = this.character;
    let speed01 = 0;

    if (this.mode === 'boat') {
      // la position suit le siège du bateau (voir Sailing)
      c.update(dt, 0);
      this.sync();
      return;
    }

    if (this.mode === 'seated') {
      const s = this.seat;
      this.pos.x += (s.x - this.pos.x) * damp(10, dt);
      this.pos.z += (s.z - this.pos.z) * damp(10, dt);
      this.pos.y += (s.y - this.pos.y) * damp(10, dt);
      this.facing = lerpAngle(this.facing, s.facing, damp(8, dt));
      if (!this.locked && intent?.move && intent.move.lengthSq() > 0.01) this.stand();
    } else if (this.mode === 'action') {
      const a = this.action;
      a.t += dt;
      if (a.t >= a.duration) {
        this.mode = 'free';
        this.action = null;
        this._resync = true;
        c.setPose('idle');
        a.onEnd?.();
      }
    } else if (this.mode === 'free' || this.mode === 'goto') {
      speed01 = this.updateMotor(dt, intent);
    }

    const L = this.loco;
    const moving = this.mode === 'free' || this.mode === 'goto';
    const turnRate = moving ? THREE.MathUtils.clamp(this.motor.omega, -5, 5) : THREE.MathUtils.clamp(angleDelta(this.previousFacing, this.facing) / Math.max(dt, 1e-4), -5, 5);
    this.previousFacing = this.facing;
    c.update(dt, speed01, { turnRate, vel: this.vel, facing: this.facing, pos: this.pos, loco: moving ? L : null });
    this.sync();
  }

  updateMotor(dt, intent) {
    const m = this.motor;
    const c = this.character;
    // sur un tronc, pos suit exactement le moteur : s'il a bougé sans lui (vol, bateau, siège), on recale
    const cv = this._climbView;
    const moved = (m.trunk || m.mur) && (this.pos.x !== cv.x || this.pos.y !== cv.y || this.pos.z !== cv.z);
    // le jeu a déplacé le personnage (téléportation, sortie de bateau, de vol, de siège) : on recale
    if (this._resync || moved || Math.hypot(this.pos.x - m.x, this.pos.z - m.z) > 0.75) {
      const gy = groundAt(this.pos.x, this.pos.z, this.pos.y).y;
      resetMotor(m, this.pos.x, this.swimming ? this.pos.y : gy, this.pos.z, this.facing);
      this._resync = false;
      this._lastDist = m.dist;
    }
    const I = this.intent;
    const move = intent?.move;
    const hasMove = !!move && move.lengthSq() > 0.0025 && !this.locked;
    // sur un tronc, le clic pour aller est ignoré
    if (this.mode === 'goto' && (hasMove || intent?.jump || intent?.roll || intent?.guard || this._attaque || this._technique || m.trunk || m.mur)) {
      this.mode = 'free';
      this.target = null;
    }
    if (this.mode === 'goto' && this.target) {
      const t = this.target;
      const d = arriveIntent(m, t.x, t.z, t.stopDist, t.far, I);
      if (d < t.stopDist) {
        this.mode = 'free';
        this.target = null;
        t.onArrive?.();
      } else if (m.v < 0.3 && m.t > 0.3) {
        // on n'y arrive pas : si la cible est proche, on déclenche quand même
        this.stuck += dt;
        if (this.stuck > 0.6) {
          this.mode = 'free';
          this.target = null;
          if (d < 2.2) t.onArrive?.();
        }
      } else this.stuck = 0;
    } else {
      I.noSkid = false;
      I.speed = 0;
      if (hasMove) {
        const l = Math.hypot(move.x, move.z);
        I.dirX = move.x / l;
        I.dirZ = move.z / l;
        I.mag = Math.min(1, l);
      } else {
        I.dirX = I.dirZ = 0;
        I.mag = 0;
      }
      I.sprint = !!intent?.sprint;
      I.walk = !!intent?.walk;
    }
    I.jump = !this.locked && !!intent?.jump;
    I.jumpHeld = !!intent?.jumpHeld;
    I.roll = !this.locked && !!intent?.roll;
    I.stick = !this.locked && intent?.stick ? intent.stick : null;
    I.carry = !!intent?.carry;
    I.attack = this._attaque;
    I.technique = !!this._technique;
    this._attaque = this._technique = false;
    I.armed = !this.locked && intent?.armed !== false;
    I.guard = I.armed && !!intent?.guard;
    I.vise = this.locked ? undefined : intent?.vise;
    I.viseCoup = !!intent?.viseCoup;
    I.proie = this.locked ? null : intent?.proie || null;
    I.menace = intent?.menace || 0;

    // eau : on nage dès qu'elle monte à la poitrine ; en l'air, seulement en l'atteignant
    const g = groundAt(m.x, m.z, m.y);
    const depth = waterDepth(m.x, m.z);
    let swim = !g.deck && depth > (this.swimming ? SWIM_OUT : SWIM_IN);
    if (swim && (!m.grounded || m.hop > 0) && m.y + m.hop > g.y + depth - SWIM_AIR) swim = false;
    if (swim && !this.swimming && (!m.grounded || m.hop > 0)) m.events.push({ type: 'splash', x: m.x, y: g.y + depth, z: m.z, v: Math.hypot(m.v, m.vy) });
    this.swimming = swim;
    I.swim = swim;

    // environnement de l'image : surface et pente sous les pieds
    const E = this.env;
    E.surface = g.deck ? g.surface : depth > 0.05 && depth <= SWIM_OUT ? 'shallow' : g.surface === 'sand' ? 'sand' : 'grass';
    if (g.toit && m.grounded) {
      // toit : sa pente freine la montée, sans jamais faire glisser (45° au plus pour le moteur)
      const k = 1 / Math.max(1, Math.hypot(g.gx, g.gz));
      E.slopeX = g.gx * k;
      E.slopeZ = g.gz * k;
    } else if (g.deck || swim) {
      E.slopeX = E.slopeZ = 0;
    } else {
      const s = 0.3;
      E.slopeX = minmod((g.y - groundAt(m.x - s, m.z).y) / s, (groundAt(m.x + s, m.z).y - g.y) / s);
      E.slopeZ = minmod((g.y - groundAt(m.x, m.z - s).y) / s, (groundAt(m.x, m.z + s).y - g.y) / s);
    }

    E.glisse = !g.deck && !g.toit && !swim && horsSentier(m.x, m.z) ? GLISSE : 0;

    // posé dans un obstacle (téléportation, objet apparu) : on en sort avant d'avancer
    // (sur un tronc, jamais ; en le quittant, son obstacle ne repousse pas : le moteur en sort)
    const ox = m.x;
    const oz = m.z;
    // pendant un geste à l'épée ou une esquive, au même rayon que le balayage (free) : la marge de plus,
    // rendue à chaque image, ferait dépendre l'arrivée contre un mur de la cadence d'affichage
    const enGeste = COUPS.has(m.state) || ESQUIVES.has(m.state) || m.state === 'GUARD';
    if (!m.trunk && !m.mur) pushOut(m, enGeste ? this.radius * 0.9 : this.radius, m.trunkExit?.obstacle || m.murExit?.mur || null, m.y);
    if (m.x !== ox || m.z !== oz) {
      m.px += m.x - ox;
      m.pz += m.z - oz;
    }

    stepMotor(m, I, E, dt);

    // rendu : position et cap interpolés entre deux pas du moteur
    const view = interpolate(m, this._view);
    this.pos.x = view.x;
    this.pos.z = view.z;
    this.facing = view.heading;
    if (swim) {
      const d2 = waterDepth(this.pos.x, this.pos.z);
      const gy = waterSurfaceAt(this.pos.x, this.pos.z, Math.max(0, d2)) - NAGE + Math.sin(U.uTime.value * 1.65) * 0.015;
      this.pos.y += (gy - this.pos.y) * damp(6, dt);
      m.y = this.pos.y;
    } else if (!m.grounded) {
      this.pos.y = view.y;
      this._hop = 0;
    } else {
      // au sol : léger lissage des bosses et des marches, jamais de flottement
      // (le bond d'une esquive s'ajoute par-dessus)
      const base = this.pos.y - (this._hop || 0);
      const dy = view.y - base;
      this._hop = view.hop;
      this.pos.y = (Math.abs(dy) > 0.6 ? view.y : base + dy * damp(24, dt)) + view.hop;
    }
    if (swim) this._hop = 0;

    // vitesse monde (caméra, faune) et dynamique pour l'animation
    const climbing = this.climbing;
    const toit = m.grounded && !!groundAt(m.x, m.z, m.y).toit;
    if (m.mur || toit) this.perche = true;
    else if (m.grounded || swim) {
      this.perche = false;
      this.solBas = { x: m.x, z: m.z };
    }
    const fx = Math.sin(m.heading);
    const fz = Math.cos(m.heading);
    if (climbing) this.vel.set(m.cvx, m.cvy, m.cvz);
    else this.vel.set(fx * m.v + fz * m.vLat, m.grounded ? 0 : m.vy, fz * m.v - fx * m.vLat);
    this.actualSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.targetSpeed = I.mag > 0.05 ? m.v : 0;

    // pas : la phase avance avec la distance parcourue, comme des pieds posés au sol
    const L = this.loco;
    const dDist = m.dist - this._lastDist;
    this._lastDist = m.dist;
    const speed = this.actualSpeed;
    const stride = m.state === 'GUARD' ? m.T.gardePas : strideLength(speed) * fouleeVirage(m.aLat);
    // sortie de demi-tour : la foulée reprend sur la poussée de la jambe d'appui
    if (m.state !== this._etatPrec) {
      if (this._etatPrec === 'PIVOT' && STEPPING.has(m.state)) this.stepPhase = phaseRelance(m.sens);
      this._etatPrec = m.state;
    }
    if (m.grounded && !swim && STEPPING.has(m.state) && speed > 0.12) {
      const phaseAdvance = (Math.PI * dDist) / stride;
      this.stepPhase = advanceGaitPhase(this.stepPhase, dDist, stride);
      this.stepEventPhase += phaseAdvance;
      while (this.stepEventPhase >= Math.PI) {
        this.stepEventPhase -= Math.PI;
        const intensity = Math.min(1.4, speed / this.walkSpeed);
        this._side = -(this._side || 1);
        this.onStep?.(groundAt(this.pos.x, this.pos.z, m.y).surface, intensity, this._side * 0.25);
        this.events.push({ type: 'step', x: this.pos.x, y: this.pos.y, z: this.pos.z, heading: m.heading, v: speed, surface: E.surface, side: this._side });
      }
    } else if (swim && speed > 0.12) {
      const phaseAdvance = dt * (3.8 + speed * 2.5);
      this.stepPhase = (this.stepPhase + phaseAdvance) % (Math.PI * 2);
      this.stepEventPhase += phaseAdvance;
      while (this.stepEventPhase >= Math.PI) {
        this.stepEventPhase -= Math.PI;
        this.onStep?.('water', speed / 1.8);
      }
    }

    // instantané pour l'animation : accélérations, inclinaison et main au sol viennent du pas fixe
    L.aLat = m.aLat;
    L.aLong = m.aLong;
    L.accF = m.aLong;
    L.bank = m.bank;
    L.bankTarget = m.bankTarget;
    L.bankVel = m.bankVel;
    L.sens = m.sens;
    L.resteCap = resteCap(m);
    L.gripUse = m.gripUse;
    L.handDown = m.handDown;
    L.handSide = m.handSide;
    // point visé par la main intérieure, recalé sur la position rendue, et sol dessous
    L.handX = m.handX + (this.pos.x - m.x);
    L.handZ = m.handZ + (this.pos.z - m.z);
    L.handY = m.grounded && !swim ? groundAt(L.handX, L.handZ, m.y).y : this.pos.y;
    L.handRise = L.handY - this.pos.y;
    L.state = swim ? 'SWIM' : m.state;
    L.t = m.t;
    L.v = m.v;
    L.vLat = m.vLat;
    L.vy = m.vy;
    L.omega = m.omega;
    L.heading = m.heading;
    L.inputAngle = I.mag > 0.05 ? m.inputAngle : 0;
    L.grounded = m.grounded;
    L.phase = this.stepPhase;
    L.stride = stride;
    L.sprintTime = m.sprintTime;
    L.slopeAlong = m.slopeAlong;
    L.chain = m.chain;
    L.airTime = m.airTime;
    L.projete = m.state === 'TRIP' ? m.projete : 0;
    L.projAlea = m.projAlea;
    L.sonne = m.sonne;
    L.impact = m.lastImpact;
    L.rollT = m.state === 'ROLL' ? Math.min(1, m.t / m.T.rollTime) : 0;
    L.landHeavy = m.landHeavy;
    L.stopOnly = m.stopOnly;
    L.jumpLong = m.jumpLong;
    L.swim = swim;
    L.surface = E.surface;
    L.climbS = m.climbS;
    L.climbTheta = m.climbTheta;
    L.climbTangent[0] = m.climbTX;
    L.climbTangent[1] = m.climbTY;
    L.climbTangent[2] = m.climbTZ;
    L.trunkR = m.trunkR;
    L.climbSpeed = m.climbSpeed;
    L.onTop = m.state === 'CLIMB_TOP';
    L.sliding = m.sliding;
    L.climbTurn = m.climbTurn;
    L.climbDist = m.climbDist;
    L.climbArc = m.climbArc;
    L.trunk = m.trunk;
    L.toit = toit;
    L.mur = m.mur;
    if (m.mur) {
      const p = m.mur;
      const ecart = (this.pos.x - p.ax) * p.nx + (this.pos.z - p.az) * p.nz;
      L.murD = m.state === 'WALL_CLIMB' ? ecart : ecart - p.debord;
      L.murH = bordMur(p, m.murU) - this.pos.y;
      // x local + face au mur : (−nz, nx)
      L.murPente = ((p.yb - p.ya) * (-p.nz * (p.bx - p.ax) + p.nx * (p.bz - p.az))) / ((p.bx - p.ax) ** 2 + (p.bz - p.az) ** 2);
      L.murT = m.murT;
    }
    L.topT = m.topT;
    L.trunkJump = m.trunkJump;
    // part du pas en cours que montre le rendu (pos, facing interpolés) : les valeurs du moteur
    // ci-dessus sont celles de la fin du pas, en avance de (1 − interp) pas sur l'image
    L.interp = Math.min(1, Math.max(0, m.acc / H));
    const tard = m.gel > 1e-9 ? 0 : (1 - L.interp) * H;
    const combat = COUPS.has(m.state) || ESQUIVES.has(m.state);
    if (combat) L.t = Math.max(0, m.t - tard);
    // salto dans le vide (salto.js), à l'instant montré
    L.saltoU = m.saltoU > 0 ? Math.max(1e-6, m.saltoU - m.saltoVit * tard) : 0;
    L.saltoSol = m.saltoSol;
    L.coup = m.coup;
    L.coupId = m.coupId;
    L.tti = m.tti + (m.leapOn ? tard : 0);
    L.leapOn = m.leapOn;
    L.hop = this._hop || 0;
    L.cote = m.cote;
    L.figure = m.figure;
    L.course = m.state === 'EXPLOIT' && m.figure === 0 ? m.X : null; // la hampe sous ses pieds
    L.recu = m.recu;
    L.chocT = m.chocT < 9 ? Math.max(0, m.chocT - tard) : 9;
    L.chocAv = m.chocAv;
    L.chocLat = m.chocLat;
    L.chocF = m.chocF;
    L.recuCote = m.recuCote;
    L.recuEtat = m.recuEtat;
    L.duree = m.duree;
    // ce qu'il reste à parcourir depuis la position rendue
    L.reste = combat ? Math.max(0, m.prevu - m.fait) + Math.hypot(m.x - this.pos.x, m.z - this.pos.z) : 0;
    L.gel = m.gel > 1e-9;
    L.invincible = m.invincible;
    L.tuning = m.T;
    // l'épée reste en main pendant l'enchaînement et la garde, puis retourne dans le dos
    if (combat ? m.state !== 'DODGE' && m.state !== 'FLIP' : m.state === 'GUARD' || m.state === 'TOUCHE' || m.state === 'PRIS') this.epeeT = m.T.epeeDelai;
    else if (m.state === 'SPRINT' || climbing || swim) this.epeeT = 0;
    else if (!combat) this.epeeT = Math.max(0, this.epeeT - dt);
    L.epee = this.epeeT > 0;
    cv.x = this.pos.x;
    cv.y = this.pos.y;
    cv.z = this.pos.z;

    // événements du moteur vers le jeu (sons, poussière, vibrations, caméra)
    for (const e of m.events) this.events.push(e);
    m.events.length = 0;

    // poses existantes (l'animation dédiée lit this.loco)
    const runPose = m.T.run * RUN_POSE_FRACTION;
    if (swim) {
      if (c.pose !== 'swim') c.setPose('swim');
    } else if (climbing) {
      // sur un tronc, l'animation dédiée lit this.loco
      if (c.pose !== 'idle' && c.pose !== 'pickup' && c.pose !== 'celebrate' && !c.busy) c.setPose('idle');
      return 0;
    } else if (combat || (c.pose !== 'pickup' && c.pose !== 'celebrate' && !c.busy)) {
      const pose = speed > runPose ? 'run' : speed > 0.15 ? 'walk' : 'idle';
      if (c.pose !== pose) c.setPose(pose);
    }
    return Math.min(1, speed / (swim ? 1.8 : this.walkSpeed)) * (speed > runPose ? 1.15 : 1);
  }

  sync() {
    const r = this.character.root;
    r.position.copy(this.pos);
    r.rotation.y = this.facing;
    U.uPlayerPos.value.set(this.pos.x - ORIGIN.x, this.pos.y, this.pos.z - ORIGIN.z);
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
