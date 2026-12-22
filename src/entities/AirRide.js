import * as THREE from 'three';
import { Aigle } from './aigle/Aigle.js';
import { creerRythme, pasRythme, portance } from './aigle/poseAigle.js';
import { SELLE } from './aigle/cavalier.js';
import { ELAN, VRILLE, angleVrille, creerElan, pasElan, redresseSeul } from './aigle/elan.js';
import { TraineesAiles } from './aigle/trainees.js';
import { groundAt, waterDepth, setGroundRef } from '../world/navigation.js';
import { cielAt } from '../world/ciel/relief.js';
import { worldLimit } from '../world/archipel.js';
import { B } from '../models/personnage/commun.js';
import { APPEL, SOUS_LES_PIEDS, abreger, creerAppel, pasAppel, pasRessort, placeOiseau, planCamera } from './appelOiseau.js';
import { TraitsVent } from './traitsVent.js';
import { resetMotor } from './locomotion/motor.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smoothstep = THREE.MathUtils.smoothstep;
// surface sous un point : sol, ou eau quand il y en a
const DEBOUT = 1.27 + SELLE.y; // m : la selle au-dessus du sol quand l'aigle est posé sur ses pattes
const _selle = new THREE.Vector3();
const surfaceAt = (x, z) => groundAt(x, z).y + waterDepth(x, z);

// Grande monture de voyage, construite une seule fois et animée par frame.
export class AirRide {
  constructor(game) {
    this.game = game;
    this.riding = false;
    this.velocity = new THREE.Vector3();
    this.wish = new THREE.Vector3();
    this.heading = 0;
    this.time = 0;
    this.savedCamera = null;
    this.aigle = new Aigle();
    this.bird = this.aigle.objet;
    this.bird.visible = false;
    // lacet, puis tangage, puis roulis : l'oiseau pique et penche dans son propre repère, quel que soit son cap
    this.bird.rotation.order = 'YXZ';
    game.scene.add(this.bird);

    // --- Appel de l'oiseau (appelOiseau.js) ---
    this.appel = null;     // scène en cours (lue par Character.js)
    this.impact = 0;       // choc encaissé par le personnage : 1 au contact, puis 0
    this.vent = 0;         // force du vent (0 à 1) : son (feedback.js) et traits
    this.ressort = { y: 0, v: 0 }; // creux de l'oiseau sous le poids
    this.reprise = 0;      // s restantes de retour de la caméra après le choc
    this.cap = 0;          // cap du choc : « devant » pour les commandes pendant la reprise
    this.appels = 0;
    this._az0 = Math.PI;
    this._plan = { point: new THREE.Vector3(), vel: new THREE.Vector3(), sol: surfaceAt };
    this._off = {};
    this._os = new THREE.Vector3();
    this._velCorps = new THREE.Vector3();
    this._devant = new THREE.Vector2();
    this.traits = new TraitsVent();
    game.scene.add(this.traits.mesh);
    this.trainees = new TraineesAiles(); // filets blancs au bout des ailes
    game.scene.add(this.trainees.mesh);
    this._bouts = [new THREE.Vector3(), new THREE.Vector3()];
    this._pret = false;    // shaders de l'oiseau et des traits préparés (preparer)

    // --- État physique de vol exposé (lu par Character.js et CameraRig) ---
    this.pitchAngle = 0;   // rad : positif = nez relevé (montée), négatif = piqué
    this.bankAngle  = 0;   // rad : positif = incliné droite
    this.bodyYaw    = 0;   // rad : lacet lent du corps, dérapé par rapport au heading
    this.speed      = 0;   // m/s : vitesse horizontale instantanée

    // --- Valeurs lissées pour le rendu (évite les à-coups) ---
    this._birdPitchSmooth = 0;
    this._birdBankSmooth  = 0;

    // --- Phase d'atterrissage et chute libre ---
    // 'appel' | 'flying' | 'freefall' | 'landing' | 'idle'
    this.flightPhase = 'idle';
    this._landingTimer = 0;
    this.depart = null;       // l'oiseau s'en va seul : { t, vx, vy, vz }
    this.rythme = creerRythme(); // battements et planés (aigle/poseAigle.js)
    this._leve = 0;           // ailes encore levées après le choc
    this._repli = 0;
    this._regard = 0;
    this._porte = 0;
    this._eventail = 0;
    this.champ = 0;           // champ de vision en plus, degrés (feedback.js)
    this._razPique();
    // ce que le cavalier ressent (aigle/cavalier.js)
    this.assise = { phase: 0, force: 0, tangage: 0, roulis: 0, allure: 0, regard: 0 };
  }

  // piqué (aigle/elan.js) : tout remettre à plat
  _razPique() {
    this.elan = creerElan(); // vitesse gagnée
    this.plonge = 0;         // 0 à 1 : bec vers le sol
    this.fronde = 0;         // 1 au redressement, puis 0
    this._chute = 0;         // part de la chute que la caméra accompagne
    this._ras = 0;           // m parcourus au ras du sol depuis la dernière gerbe
    if (this.flightPhase !== 'landing') this.vrille = null; // { t, sens } ; un tour commencé se finit
    this._vrillePrete = true;
  }

  get calme() {
    return this.game.state?.settings?.motion?.shake === false;
  }

  // G : appeler l'oiseau. Au sol, bond géant puis chute ; déjà en l'air, la chute seule ; pendant la scène, l'abréger
  summon() {
    const { player } = this.game;
    if (this.riding) {
      if (this.appel) return abreger(this.appel);
      if (this.flightPhase === 'freefall') return this.catchBird();
      return this.requestLanding();
    }
    if (!this.disponible(`L\u2019oiseau viendra quand tu seras libre.`)) return;
    this.partir(false);
    if (this.appels++ < 2) {
      this.game.ui.toast(this.game.pad?.recent ? '↑ encore : l\u2019oiseau vient tout de suite' : 'G encore : l\u2019oiseau vient tout de suite', { icon: 'bird', duration: 2600 });
    }
    player.sync();
  }

  disponible(message) {
    const { player, ui, sailing, rig } = this.game;
    if (player.locked || player.mode === 'action' || player.mode === 'seated' || player.climbing || sailing.aboard) {
      ui.toast(message, { icon: 'bird' });
      return false;
    }
    if (rig.salle) {
      ui.toast('Il te faut le ciel au-dessus de la tête : sors d\u2019abord.', { icon: 'bird' });
      return false;
    }
    return true;
  }

  // Quitte le sol : le vol prend la main sur le joueur et la caméra ; libre : bond seul, la chute revient au joueur
  partir(libre) {
    const { player, rig } = this.game;
    const p = player.pos;
    this.riding = true;
    this.time = 0;
    this.heading = player.facing;
    this.bodyYaw = player.facing;
    this.pitchAngle = 0;
    this.bankAngle = 0;
    this._birdPitchSmooth = 0;
    this._birdBankSmooth = 0;
    const L = player.loco;
    const auSol = player.swimming || !L || L.grounded !== false;
    this.velocity.set(player.vel.x * 0.35, 0, player.vel.z * 0.35);
    player.mode = 'air';
    player.target = null;
    player.swimming = false;
    this.savedCamera = {
      distance:   rig.distance,
      pitch:      rig.pitch,
      limits:     { ...rig.limits },
      followRate: rig.followRate,
      groundFn:   rig.groundFn,
    };
    rig.groundFn = null;
    rig.limits.maxDist = 72;
    rig.followRate = 3.4;
    setGroundRef(p.y);
    const hauteur = Math.max(0, p.y - surfaceAt(p.x, p.z));
    const ile = cielAt(p.x, p.z);
    const vy = L?.vy || 0;
    this.lancerScene({
      hauteur, vy, auSol, libre,
      tombe: !auSol && !libre && hauteur > 45,
      ciel: ile && ile.bottom > p.y + 2 ? ile.bottom - p.y : Infinity,
    });
  }

  lancerScene(etat) {
    const { rig, character } = this.game;
    this.appel = creerAppel(etat);
    this._razPique();
    this.flightPhase = 'appel';
    this.impact = 0;
    this.reprise = 0;
    this.depart = null;
    this._az0 = rig.cur.yaw - this.heading;
    this.bird.visible = false;
    character.setPose('freefall');
  }

  // Sauter en chute libre depuis l'oiseau (ou bond géant depuis le sol)
  freeFall() {
    const { ui } = this.game;
    if (this.appel) return abreger(this.appel);
    if (!this.riding) {
      if (this.disponible(`Impossible de sauter pour le moment.`)) this.partir(true);
      return;
    }
    if (this.flightPhase === 'freefall') return;

    // Élan vers l'avant et saut vers le haut hors de la monture
    this.velocity.x += Math.sin(this.heading) * 7;
    this.velocity.z += Math.cos(this.heading) * 7;
    this.velocity.y = Math.max(3, this.velocity.y + 4.5);
    this.finReprise();
    this.commencerChute();
    this.game.pad?.hapticDive?.();
    const padMsg = this.game.pad?.isPlayStation
      ? "Chute libre ! Stick gauche pour planer · R2/L3 pour piquer · □ ou ↑ pour rappeler l'aigle"
      : "Chute libre ! Stick gauche pour planer · L3 pour piquer · ↑ pour rappeler l'aigle";
    ui.toast(this.game.pad?.recent
      ? padMsg
      : "Chute libre ! ZQSD pour planer · Maj pour piquer · G pour rappeler l'aigle", { icon: 'bird', duration: 5200 });
  }

  commencerChute() {
    this.flightPhase = 'freefall';
    this.impact = 0;
    this._razPique();
    if (this.bird.visible) this.laisserPartir(this.velocity.x, 9, this.velocity.z);
    this.game.character.setPose('freefall');
  }

  // Rappeler l'aigle en chute libre : il siffle, l'oiseau surgit et le rattrape
  catchBird() {
    if (!this.riding || this.flightPhase !== 'freefall') return;
    const p = this.game.player.pos;
    setGroundRef(p.y);
    this.lancerScene({ hauteur: Math.max(0, p.y - surfaceAt(p.x, p.z)), vy: this.velocity.y, auSol: false, tombe: true });
  }

  requestLanding() {
    if (!this.riding) return;
    const { player, ui } = this.game;
    if (this.appel) return abreger(this.appel);
    if (this.flightPhase === 'landing') return;
    if (this.flightPhase === 'freefall') {
      this.catchBird();
      return;
    }
    const floor = groundAt(player.pos.x, player.pos.z).y;
    if (floor < 0.35 || player.pos.y - floor > 4.5) {
      ui.toast(`Approche-toi d'une île et descends un peu pour atterrir.`, { icon: 'bird' });
      return;
    }
    // Lancer la phase d'atterrissage cinématique
    this.flightPhase = 'landing';
    this._razPique();
    this._landingTimer = 0;
    this._poseT = 0;
  }

  // dos : il descend du dos de l'aigle posé, d'un petit saut de côté, et l'aigle repart
  finishRide(landingPose = 'idle', dos = false) {
    const { player, rig, ui } = this.game;
    const floor = groundAt(player.pos.x, player.pos.z).y;
    const y = dos ? Math.max(floor, Math.min(player.pos.y, floor + DEBOUT)) : floor;
    player.pos.y = y;
    player.mode = 'free';
    player.vel.set(0, 0, 0);
    player.actualSpeed = 0;
    player.targetSpeed = 0;
    player.sync();
    this.riding = false;
    this.flightPhase = 'idle';
    this.appel = null;
    this.impact = 0;
    this.vent = 0;
    this._razPique();
    this.finReprise();
    this.pitchAngle = 0;
    this.bankAngle  = 0;
    this.speed = 0;
    this.bird.scale.set(1, 1, 1);
    this.depart = null;
    if (dos) {
      const m = player.motor;
      const cap = this.heading + 0.95;
      resetMotor(m, player.pos.x, y, player.pos.z, cap);
      Object.assign(m, { grounded: false, state: 'FALL', v: 1.9, vy: 2.4 });
      player._resync = false;
      player.facing = cap;
      player.loco.grounded = false;
      this.laisserPartir(Math.sin(this.heading) * 3, 2, Math.cos(this.heading) * 3);
    } else this.bird.visible = false;
    this.velocity.set(0, 0, 0);
    if (this.savedCamera) {
      rig.distance   = this.savedCamera.distance;
      rig.pitch      = this.savedCamera.pitch;
      rig.limits     = this.savedCamera.limits;
      rig.followRate = this.savedCamera.followRate;
      rig.groundFn   = this.savedCamera.groundFn;
      this.savedCamera = null;
    }
    rig.tilt = 0;
    if (this.game.camera) {
      this.game.camera.rotation.z = 0;
    }
    this.game.character.setPose(landingPose);
    if (!dos) this.game.character.bounce(landingPose === 'pickup' ? 1.4 : 0.45);
    if (landingPose === 'swim') {
      this.game.pad?.hapticSplash?.();
    } else {
      this.game.pad?.hapticLand?.(this.speed);
    }
    if (landingPose !== 'swim') {
      ui.toast(`Tu retrouves la terre ferme.`, { icon: 'leaf' });
    }
  }

  // la caméra de cinéma rend la main : le suivi normal repart de l'angle et de la distance atteints
  finReprise() {
    const { rig } = this.game;
    this.reprise = 0;
    if (!rig.scene) return;
    rig.scene = null;
    rig.yaw = rig.cur.yaw;
    rig.distance = rig.cur.distance;
  }

  // ---------------------------------------------------------------------------
  // Scène d'appel : bond, chute, sifflet, l'oiseau qui surgit, choc (appelOiseau.js)
  // ---------------------------------------------------------------------------
  _updateAppel(dt) {
    const g = this.game;
    const { player, character, audio, locoFx } = g;
    const A = this.appel;
    const p = player.pos;
    const sol = surfaceAt(p.x, p.z);
    const { dy, ev } = pasAppel(A, dt, p.y - sol);
    p.y += dy;
    // dérive douce vers l'avant ; au contact, tout s'arrête
    const allure = A.phase === 'elan' || A.phase === 'bond' ? 0 : A.phase === 'plonge' ? 11 : 6;
    const k = A.phase === 'choc' ? 1 : damp(2.5, dt);
    this.velocity.x += (Math.sin(this.heading) * (A.phase === 'choc' ? 0 : allure) - this.velocity.x) * k;
    this.velocity.z += (Math.cos(this.heading) * (A.phase === 'choc' ? 0 : allure) - this.velocity.z) * k;
    this.velocity.y = A.vy;
    p.x += this.velocity.x * dt;
    p.z += this.velocity.z * dt;
    p.y = Math.max(p.y, surfaceAt(p.x, p.z));
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.bankAngle *= 1 - damp(4, dt);

    for (const e of ev) {
      if (e === 'saut') {
        audio?.bondCiel();
        locoFx?.crier(4);
        locoFx?.shake(0.16);
        locoFx?.rumble(0.7, 0.8, 220);
        // couronne de poussière (ou d'écume) au départ
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const o = { vx: Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: 0.9, size: 0.3, life: 0.75, grow: 0.9, drag: 3.5 };
          locoFx?.[waterDepth(p.x, p.z) > 0.3 ? 'foam' : 'dust'](p.x + Math.sin(a) * 0.3, sol + 0.1, p.z + Math.cos(a) * 0.3, o);
        }
      } else if (e === 'siffle') audio?.sifflet();
      else if (e === 'oiseau') {
        audio?.arriveeOiseau(A.duree.plonge);
        g.pad?.hapticFlap?.();
        this.bird.visible = true;
        this.bird.scale.set(1, 1, 1);
      } else if (e === 'choc') this._choc();
      else if (e === 'libre') {
        this.appel = null;
        this.finReprise();
        this.velocity.set(Math.sin(this.heading) * 6, 0, Math.cos(this.heading) * 6);
        this.commencerChute();
        return;
      } else if (e === 'vol') return this._reprendreVol();
    }
    if (A.phase === 'plonge') this._oiseauArrive(dt, p.y - sol);
    else if (A.phase === 'choc') this._poserOiseau(dt);

    this.vent = A.phase === 'elan' ? 0 : A.phase === 'bond' ? 0.95 - 0.65 * A.u : A.phase === 'chute' ? 0.3 + 0.4 * A.u : A.phase === 'siffle' ? 0.5 : A.phase === 'plonge' ? 0.55 + 0.35 * A.u : 0.3;
    player.facing = this.heading;
    player.vel.copy(this.velocity);
    player.actualSpeed = this.speed;
    player.targetSpeed = 0;
    player.sync();
    // vêtements et cheveux : le vent de la chute, borné pendant la montée
    this._velCorps.copy(this.velocity).clampLength(0, 26);
    character.update(dt, 0, { airRide: this, vel: this._velCorps, facing: this.heading });
    this._cadrer(A);
    this.traits.update(dt, p, this.velocity, A.phase === 'elan' ? 0 : this.vent);
  }

  // plan de caméra de la scène (ou de la reprise), donné à CameraRig
  _cadrer(etat) {
    const { rig, player, character } = this.game;
    const P = planCamera(etat, this._az0, this.calme, this._plan);
    P.yaw = this.cap0(etat) + P.az;
    P.vel.copy(this.velocity);
    character.placeOs(B.TORSO, this.heading, P.point);
    if (P.tete > 0) P.point.lerp(character.placeOs(B.HEAD, this.heading, this._os), P.tete);
    P.point.add(player.pos);
    // au choc et après, on regarde l'oiseau et son cavalier
    if (etat.phase === 'choc' || etat.phase === 'reprise') P.point.y -= 0.5;
    rig.scene = P;
  }

  cap0(etat) {
    return etat.phase === 'reprise' ? this.cap : this.heading;
  }

  // l'oiseau monte de l'arrière, ailes repliées, et les ouvre au dernier moment
  _oiseauArrive(dt, hauteur) {
    const A = this.appel;
    const p = this.game.player.pos;
    const bird = this.bird;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const cote = A.serre ? -1 : 1;
    const o = placeOiseau(A.u, hauteur - 2.5, this._off, cote);
    const { l, h } = o;
    const f = o.f - SELLE.z; // il arrive la base du cou sous les pieds
    bird.position.set(p.x + c * l + s * f, p.y + h, p.z - s * l + c * f);
    // direction : sa vitesse dans le monde (celle de sa trajectoire, plus celle du joueur)
    const n = placeOiseau(Math.min(1, A.u + 0.01), hauteur - 2.5, this._off, cote);
    const t = 0.01 * A.duree.plonge;
    const vl = (n.l - l) / t;
    const vf = Math.max(6, (n.f - o.f) / t + this.speed);
    const vh = (n.h - h) / t + this.velocity.y;
    const fin = 1 - smoothstep(A.u, 0.72, 1);
    bird.rotation.set(-Math.atan2(vh, Math.hypot(vl, vf)) * fin, this.heading + Math.atan2(vl, vf) * fin, 0.75 * fin * cote);
    const repli = smoothstep(A.u, 0, 0.18) * fin;
    // il se redresse en ouvrant ailes et queue
    this.aigle.niveau(Math.hypot(l, h, f) + 8);
    this._ailes(repli, -0.25 * repli + 0.75 * (1 - fin), { tangage: bird.rotation.x, eventail: 1 - fin });
  }

  // ailes sans battement : repli (0 à 1) vers l'arrière, leve (rad) au-dessus de l'horizontale
  _ailes(repli, leve, plus) {
    this._leve = leve;
    this._repli = repli;
    this.aigle.poser({ ampleur: 0, repli, leve, temps: this.time, tangage: 0, virage: 0, regard: 0, eventail: 0, pattes: 0, debout: 0, ...plus });
  }

  _poserOiseau() {
    const p = this.game.player.pos;
    this.bird.position.set(p.x - Math.sin(this.heading) * SELLE.z, p.y + SOUS_LES_PIEDS, p.z - Math.cos(this.heading) * SELLE.z);
    this.bird.rotation.set(0, this.heading, 0);
    this._eventail = 0.9;
    this._ailes(0, 0.95, { eventail: 0.9 });
  }

  // L'oiseau s'en va seul (saut dans le vide, ou cavalier descendu) : quelques grands battements, puis le ciel
  laisserPartir(vx, vy, vz) {
    this.depart = { t: 0, vx, vy, vz };
    Object.assign(this.rythme, creerRythme(), { force: 1 });
  }

  _partirOiseau(dt) {
    const D = this.depart;
    if (!D || !(dt > 0)) return;
    const { bird } = this;
    D.t += dt;
    const k = damp(1.6, dt);
    D.vx += (Math.sin(bird.rotation.y) * 21 - D.vx) * k;
    D.vz += (Math.cos(bird.rotation.y) * 21 - D.vz) * k;
    D.vy += (13 - D.vy) * k;
    bird.position.x += D.vx * dt;
    bird.position.y += D.vy * dt;
    bird.position.z += D.vz * dt;
    bird.rotation.x += (-0.42 - bird.rotation.x) * damp(3, dt);
    bird.rotation.z *= 1 - damp(3, dt);
    pasRythme(this.rythme, dt, 7.4, 1);
    const { etat } = this.aigle;
    const p = this.game.player.pos;
    this.aigle.niveau(Math.hypot(bird.position.x - p.x, bird.position.y - p.y, bird.position.z - p.z) + 10);
    this.aigle.poser({
      phase: this.rythme.phase, ampleur: 0.72, repli: 0, leve: etat.leve * (1 - damp(5, dt)), temps: etat.temps + dt, tangage: bird.rotation.x, virage: 0, regard: 0,
      eventail: etat.eventail * (1 - damp(2, dt)), pattes: etat.pattes * (1 - damp(3, dt)), debout: etat.debout * (1 - damp(9, dt)),
    });
    if (D.t > 5) {
      this.depart = null;
      bird.visible = false;
    }
  }

  _choc() {
    const g = this.game;
    const p = g.player.pos;
    this.impact = 1;
    this.cap = this.heading;
    this.velocity.set(0, 0, 0);
    g.character.setPose('glide');
    g.character.bounce(1);
    g.audio?.chocOiseau();
    g.locoFx?.crier(1, 0.03);
    g.locoFx?.shake(0.34);
    g.locoFx?.rumble(1, 0.9, 260);
    // l'air chassé et quelques plumes
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const v = 6 + (i % 3) * 2.5;
      g.locoFx?.foam(p.x + Math.sin(a) * 1.7, p.y - 1.2, p.z + Math.cos(a) * 1.7, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 1.5 - (i % 4), size: 0.03 + (i % 3) * 0.015, life: 0.4, grow: 0.3, drag: 4 });
    }
  }

  // le vol part aussitôt : élan vers l'avant, l'oiseau plie sous le poids puis remonte
  _reprendreVol() {
    const { ui, pad, rig } = this.game;
    this._serre = this.appel.serre;
    this.appel = null;
    this.flightPhase = 'flying';
    this.velocity.set(Math.sin(this.cap) * APPEL.elanVol, -3, Math.cos(this.cap) * APPEL.elanVol);
    this.speed = APPEL.elanVol;
    this.pitchAngle = 0.4;
    this.bodyYaw = this.heading;
    this._birdPitchSmooth = 0;
    this._birdBankSmooth = 0;
    this.ressort.y = 0;
    this.ressort.v = -8;
    Object.assign(this.rythme, creerRythme(), { force: 1 }); // ailes en haut : le premier battement descend
    this.reprise = APPEL.reprise;
    rig.pitch = 0.42;
    this._cadrer({ phase: 'reprise', u: 0, serre: this._serre });
    if (this.appels <= 1 && !this._aide) {
      this._aide = true;
      ui.toast(pad?.recent
        ? 'À dos du grand aigle ! Stick gauche pour voler · R2 monter, L2 piquer puis relâcher pour filer · L3 accélérer · ↑ chute libre · ✕ atterrir'
        : 'À dos du grand aigle ! ZQSD pour voler · Espace monter, Ctrl piquer puis relâcher pour filer · Maj accélérer · F chute libre · E atterrir', { icon: 'bird', duration: 6200 });
    }
  }

  get enSelle() {
    return this.riding && (this.flightPhase === 'flying' || this.flightPhase === 'landing');
  }

  // À chaque image : l'oiseau qui repart seul, et la préparation de ses textures et de ses shaders (une étape par image) :
  // sans elle, l'image accroche au premier appel
  preparer(dt = 0) {
    this._partirOiseau(dt);
    // hors selle, le corps du joueur se remet d'aplomb
    if (!this.enSelle) {
      this.trainees.update(dt, null, 0);
      const r = this.game.character.root.rotation;
      if (Math.abs(r.z) > Math.PI) r.z = Math.atan2(Math.sin(r.z), Math.cos(r.z)); // vrille interrompue : au plus court
      if (r.x || r.z) {
        r.x = Math.abs(r.x) < 0.004 ? 0 : r.x * (1 - damp(10, dt));
        r.z = Math.abs(r.z) < 0.004 ? 0 : r.z * (1 - damp(10, dt));
      }
    }
    if (this._pret) return;
    const { renderer, camera, world } = this.game;
    const compiler = (o) => {
      const vu = o.visible;
      o.visible = true;
      renderer.compile(o, camera, world.scene);
      o.visible = vu;
    };
    if (!this.aigle.demande) {
      compiler(this.traits.mesh);
      compiler(this.trainees.mesh);
      this.aigle.charger();
    } else if (this.aigle.pret) {
      const t = this.aigle.textures.pop();
      if (t) return renderer.initTexture(t);
      compiler(this.bird);
      this._pret = true;
    }
  }

  update(dt, input) {
    if (!this.riding) return;
    dt = Math.min(Math.max(dt, 0), 0.05);
    const { player, rig } = this.game;
    const p = player.pos;
    // en vol, le sol est celui que l'on survole à sa hauteur (dessus des îles célestes)
    setGroundRef(p.y);
    this.time += dt;

    if (this.appel) {
      this._updateAppel(dt);
      return;
    }
    // suites du choc : le corps se redresse, l'oiseau remonte, le vent retombe
    this.impact = Math.max(0, this.impact - dt / 0.75);
    pasRessort(this.ressort, dt);
    if (this.flightPhase !== 'freefall') {
      this.vent = Math.max(this.reprise > 0 ? 0.55 * (this.reprise / APPEL.reprise) : 0, Math.min(1, (this.elan.v / ELAN.max) * 0.85 + 0.5 * this.plonge));
      this.traits.update(dt, p, this.velocity, this.vent);
    }

    // -----------------------------------------------------------------------
    // Phase de chute libre (skydive)
    // -----------------------------------------------------------------------
    if (this.flightPhase === 'freefall') {
      this._updateFreefall(dt, input);
      return;
    }

    // -----------------------------------------------------------------------
    // Phase d'atterrissage progressif
    // -----------------------------------------------------------------------
    if (this.flightPhase === 'landing') {
      this._landingTimer += dt;
      // Freinage aérodynamique : nez relevé et décélération forcée
      this.pitchAngle += (0.28 - this.pitchAngle) * damp(3.5, dt);
      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      this.velocity.x *= 1 - damp(4.5, dt);
      this.velocity.z *= 1 - damp(4.5, dt);
      this.velocity.y += (-2.5 - this.velocity.y) * damp(3.0, dt);
      p.x += this.velocity.x * dt;
      p.z += this.velocity.z * dt;
      const floor = groundAt(p.x, p.z).y;
      p.y += this.velocity.y * dt;
      // l'aigle se pose sur ses pattes, un instant, puis le cavalier saute à terre
      p.y = Math.max(p.y, floor + DEBOUT);
      this.speed = Math.hypot(this.velocity.x, this.velocity.z);
      const pose = p.y - floor < DEBOUT + 0.06;
      if (pose && !this._poseT) {
        this.game.audio?.chocOiseau?.();
        this.game.locoFx?.rumble(0.5, 0.5, 140);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.game.locoFx?.dust(p.x + Math.sin(a) * 0.8, floor + 0.1, p.z + Math.cos(a) * 0.8, { vx: Math.sin(a) * 3.5, vz: Math.cos(a) * 3.5, vy: 0.6, size: 0.26, life: 0.7, grow: 0.8, drag: 3.5 });
        }
      }
      this._poseT = pose ? (this._poseT || 0) + dt : 0;
      if ((this._poseT > 0.5 && this.speed < 1.5) || this._landingTimer > 4) {
        this.finishRide('idle', true);
        return;
      }
      if (pose) this.pitchAngle *= 1 - damp(9, dt);
      player.facing = this.heading;
      player.vel.copy(this.velocity);
      player.actualSpeed = this.speed;
      player.targetSpeed = 0;
      player.sync();
      // (après : le cavalier suit la selle)
      this._updateBirdMesh(dt, this.speed, /* flapBoost */ 1.6, /* delta */ 0);
      this.game.character.update(dt, Math.min(1, this.speed / 52), { airRide: this, vel: this.velocity, facing: this.heading });
      return;
    }

    // -----------------------------------------------------------------------
    // 1. Inputs : direction horizontale et intention de montée/descente
    // -----------------------------------------------------------------------
    // pendant que la caméra revient derrière l'oiseau, « devant » reste le cap du choc
    const devant = this.reprise > 0 ? this._devant.set(Math.sin(this.cap), Math.cos(this.cap)) : rig.forward;
    input.moveVector(devant, this.wish);
    const boost     = input.run;
    const maxSpeed  = boost ? 52 : 28;
    const hasInput  = this.wish.lengthSq() > 0.01;
    const climbCmd  = input.held('Space')
      ? 1
      : (input.held('ControlLeft') || input.held('ControlRight') ? -1 : 0);

    // -----------------------------------------------------------------------
    // 2. Angle d'attaque longitudinal (pitchAngle)
    // -----------------------------------------------------------------------
    let pitchTarget = climbCmd === 1 ? 0.35 : climbCmd === -1 ? -0.5 : 0;
    let pitchRate   = climbCmd === 1 ? 2.2 : climbCmd === -1 ? 3.4 : this.elan.v > 4 ? 4.2 : 1.2;
    // près du sol (là où il est, et là où il sera), l'oiseau se redresse de lui-même et file au ras
    const solDevant = Math.max(groundAt(p.x, p.z).y, groundAt(p.x + this.velocity.x * 0.45, p.z + this.velocity.z * 0.45).y, 1);
    const haut = p.y - solDevant;
    const rase = redresseSeul(haut, -this.velocity.y);
    // presque à la verticale s'il a la place, de moins en moins près du sol
    if (climbCmd === -1) pitchTarget = -0.06 - (ELAN.angle - 0.06) * smoothstep(haut, 6, 34);
    if (rase && pitchTarget < 0) {
      pitchTarget = -0.06;
      pitchRate = 9;
    }
    this.pitchAngle  += (pitchTarget - this.pitchAngle) * damp(pitchRate, dt);
    this.plonge = smoothstep(-this.pitchAngle, 0.25, 0.85);
    this.fronde = Math.max(0, this.fronde - dt / ELAN.fronde);
    // il bascule : un cri, un tour sur lui-même, et le vide
    if (this.pitchAngle > -0.15) this._vrillePrete = true;
    else if (this._vrillePrete && this.pitchAngle < -0.4 && climbCmd === -1 && haut > VRILLE.hauteur) {
      this._vrillePrete = false;
      this.game.audio?.piqueAigle?.();
      this.game.locoFx?.rumble(0.25, 0.5, 260);
      if (!this.calme && !this.vrille) this.vrille = { t: 0, sens: Math.abs(this.bankAngle) > 0.08 ? Math.sign(this.bankAngle) : (this._cote = -(this._cote || 1)) };
    }

    // piqué : la vitesse se charge ; au redressement, elle part d'un coup
    const claque = pasElan(this.elan, dt, {
      pique: smoothstep(-this.pitchAngle, 0.15, 0.75), montee: clamp(this.pitchAngle * 3, 0, 1), roulis: this.bankAngle, chute: -this.velocity.y,
    });
    if (claque) this._claquer(claque);

    // -----------------------------------------------------------------------
    // 3. Physique horizontale (poussée + traînée + plané)
    // -----------------------------------------------------------------------
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);

    // Accélération vers la direction souhaitée
    const elan = this.elan.v;
    if (hasInput) {
      const accelRate = (boost ? 4.2 : 2.8) + 4 * this.fronde;
      // en piqué, la vitesse part vers le bas ; au redressement, elle revient toute vers l'avant
      const allure = Math.min(maxSpeed + elan, ELAN.plafond) * lerp(1, 0.5, this.plonge);
      this.velocity.x += (this.wish.x * allure - this.velocity.x) * damp(accelRate, dt);
      this.velocity.z += (this.wish.z * allure - this.velocity.z) * damp(accelRate, dt);
    } else if (elan > 1) {
      // aucune touche de direction : l'élan pousse droit devant
      const v = Math.min(12 + elan, ELAN.plafond) * lerp(1, 0.5, this.plonge);
      const k = damp(2.8 + 4 * this.fronde, dt);
      this.velocity.x += (Math.sin(this.heading) * v - this.velocity.x) * k;
      this.velocity.z += (Math.cos(this.heading) * v - this.velocity.z) * k;
    } else {
      // Plané : très peu de traînée, l'oiseau conserve son élan
      this.velocity.x += (0 - this.velocity.x) * damp(0.55, dt);
      this.velocity.z += (0 - this.velocity.z) * damp(0.55, dt);
    }

    // Limite de l'archipel : au-delà de 1,2 km l'oiseau infléchit sa route vers le centre,
    // au-delà de 1,4 km il fait demi-tour de lui-même
    const lim = worldLimit(player.pos.x, player.pos.z);
    if (lim.pull > 0) {
      const k = damp(lim.turn ? 3 : lim.pull * 1.6, dt);
      const cruise = Math.max(18, hSpeed);
      this.velocity.x += (lim.ux * cruise - this.velocity.x) * k;
      this.velocity.z += (lim.uz * cruise - this.velocity.z) * k;
    }

    // Traînée aérodynamique augmentée par l'angle d'attaque ; en piqué, rien ne le freine
    const dragFactor = 1 - Math.max(0, this.pitchAngle) * 0.04 * dt * 60;
    this.velocity.x *= dragFactor;
    this.velocity.z *= dragFactor;

    // -----------------------------------------------------------------------
    // 4. Physique verticale (portance, gravité, turbulences)
    // -----------------------------------------------------------------------
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);

    // Vitesse verticale cible pilotée par l'angle d'attaque et la vitesse
    const vyTarget = lerp(Math.sin(this.pitchAngle) * this.speed * 1.8, Math.sin(this.pitchAngle) * (ELAN.chute + elan), this.plonge);
    this.velocity.y += (vyTarget - this.velocity.y) * damp(rase && this.velocity.y < vyTarget ? 6 : 2.4 + 1.6 * Math.max(this.plonge, this.fronde), dt);
    // près du sol, la chute est bornée par la hauteur qui reste : il frôle, il ne touche pas
    const chuteMax = -Math.max(1.5, (haut - 3.4) * ELAN.frein);
    if (this.velocity.y < chuteMax) this.velocity.y += (chuteMax - this.velocity.y) * damp(16, dt);
    // lancé, il suit le relief : une pente ou une falaise devant lui, et il passe par-dessus
    if (elan > 4) {
      let monte = (solDevant + 5 - p.y) / 0.45;
      for (const t of [0.8, 1.2, 1.6]) monte = Math.max(monte, (groundAt(p.x + this.velocity.x * t, p.z + this.velocity.z * t).y + 6 - p.y) / t);
      monte = Math.min(75, monte);
      if (monte > 1 && this.velocity.y < monte) this.velocity.y += (monte - this.velocity.y) * damp(12, dt);
    }

    // Gravité douce aux faibles vitesses (décroche si trop lent)
    const liftFactor = smoothstep(this.speed, 5, 15);
    this.velocity.y -= 4.5 * dt * (1 - liftFactor);

    // Turbulences procédurales (légères oscillations de portance)
    const liftNoise = Math.sin(this.time * 1.1) * 0.30
                    + Math.sin(this.time * 2.7) * 0.12;
    this.velocity.y += liftNoise * (this.speed / 28) * dt;

    // Courant ascendant en altitude
    if (p.y > 60 && !this.plonge) this.velocity.y += 1.8 * dt;

    // -----------------------------------------------------------------------
    // 5. Rotation et virages banqués
    // -----------------------------------------------------------------------
    let headingDelta = 0;
    if (this.speed > 0.8) {
      const desired = Math.atan2(this.velocity.x, this.velocity.z);
      headingDelta   = (desired - this.heading + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      // Rayon de virage minimal croît avec la vitesse
      const turnResponse = Math.max(1.8, this.speed * 0.06);
      this.heading += headingDelta * damp(turnResponse, dt);
    }

    // Taux de virage → angle de bank
    const turnRate  = dt > 1e-4 ? headingDelta / dt : 0;
    const bankTarget = clamp(-turnRate * 0.38, -0.62, 0.62);
    this.bankAngle  += (bankTarget - this.bankAngle) * damp(5.0, dt);

    // Perte d'altitude dans les virages serrés
    this.velocity.y -= Math.abs(this.bankAngle) * this.speed * 0.12 * dt;

    // Le corps de l'oiseau "dérape" légèrement (yaw lent)
    const bodyYawDelta = ((this.heading - this.bodyYaw) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    this.bodyYaw      += bodyYawDelta * damp(2.0, dt);

    // -----------------------------------------------------------------------
    // 6. Intégration de la position
    // -----------------------------------------------------------------------
    p.x += this.velocity.x * dt;
    p.z += this.velocity.z * dt;
    p.y += this.velocity.y * dt;
    const floor = groundAt(p.x, p.z).y;
    p.y = Math.max(p.y, floor + 3.2, 4.2);
    this._gerbes(dt, p, floor);

    // -----------------------------------------------------------------------
    // 7. Synchronisation du joueur
    // -----------------------------------------------------------------------
    player.facing      = this.heading;
    player.vel.copy(this.velocity);
    player.actualSpeed = this.speed;
    player.targetSpeed = maxSpeed;
    player.sync();

    // -----------------------------------------------------------------------
    // 8. Mesh de l'oiseau (angles cinématiques)
    // -----------------------------------------------------------------------
    this._updateBirdMesh(dt, this.speed, 1 + 1.5 * (this.reprise / APPEL.reprise), headingDelta);

    // -----------------------------------------------------------------------
    // 9. Caméra dynamique
    // -----------------------------------------------------------------------
    if (this.reprise > 0) {
      this.reprise -= dt;
      if (this.reprise <= 0) this.finReprise();
    }
    this._updateCamera(dt, rig);

    // -----------------------------------------------------------------------
    // 10. Personnage
    // -----------------------------------------------------------------------
    this.game.character.update(dt, Math.min(1, this.speed / 52), { airRide: this, vel: this.velocity, facing: this.heading });
    if (this.reprise > 0) this._cadrer({ phase: 'reprise', u: 1 - this.reprise / APPEL.reprise, serre: this._serre });
  }

  // ---------------------------------------------------------------------------
  // Mise à jour du mesh de l'oiseau (angles cinématiques, battements, cou)
  // ---------------------------------------------------------------------------
  _updateBirdMesh(dt, speed, flapBoost, headingDelta) {
    const bird      = this.bird;
    const speedRatio = clamp(speed / 28, 0, 1);
    const air = Math.hypot(speed, this.velocity.y);

    // Pitch lissé : nez baissé en piqué, relevé en cabré
    // en vol, le corps suit surtout la pente de sa trajectoire : il plonge vraiment
    const pitchTarget = this.flightPhase === 'landing'
      ? -this.pitchAngle * 0.7 + this.velocity.y * 0.018
      : -0.4 * this.pitchAngle - 0.6 * Math.atan2(this.velocity.y, Math.max(14, speed));
    this._birdPitchSmooth += (pitchTarget - this._birdPitchSmooth) * damp(6, dt);

    // Bank lissé : inclinaison de virage
    const bankTarget = this.bankAngle;
    this._birdBankSmooth  += (bankTarget - this._birdBankSmooth)  * damp(5, dt);

    // Battement d'ailes : fréquence et amplitude liées à la vitesse ; il bat quand il pousse, sinon il se laisse porter
    const landing = this.flightPhase === 'landing';
    const pose = landing && this._poseT > 0;
    const climb = clamp(this.pitchAngle * 3, 0, 1);
    const pique = smoothstep(-this.pitchAngle, 0.1, 0.25) * smoothstep(air, 8, 20);
    // vol tranquille : de longues séries et de courts planés ; lancé sur son erre (aucune touche) : l'inverse
    const pousse = Math.max(climb, flapBoost > 1.02 ? 1 : 0, 1 - smoothstep(speed, 10, 16), smoothstep(speed - this.elan.v, 31, 40));
    // lancé par un piqué, il plane ailes à demi fermées, sauf s'il monte
    const file = smoothstep(this.elan.v, 10, 24) * (1 - climb);
    const besoin = pose || pique > 0.5 || file > 0.5 ? -1 : pousse;
    const avant = this.rythme.phase;
    const R = pasRythme(this.rythme, dt, lerp(5.1, 5.7, speedRatio) + 1.5 * Math.min(1, pousse), besoin, this.wish.lengthSq() > 0.01);
    const ampleur = pose ? 0 : Math.min(1, (lerp(0.84, 0.66, speedRatio) + 0.12 * Math.max(climb, flapBoost - 1)) * R.force);
    // un souffle à chaque abaissement
    if (ampleur > 0.25 && Math.floor(avant / (2 * Math.PI)) < Math.floor(R.phase / (2 * Math.PI))) this.game.audio?.coupAile?.(ampleur);
    // Piqué : ailes à demi repliées
    const repli = landing ? 0 : smoothstep(-this.pitchAngle, 0.12, 0.42) * smoothstep(air, 8, 20);
    this._repli += (Math.max(repli, 0.3 * file) - this._repli) * damp(repli > this._repli ? 4 : 9, dt);
    this._leve += ((pose ? 0.5 : landing ? 0.22 : 0) - this._leve) * damp(pose ? 9 : 5, dt);
    this._regard += (clamp(headingDelta * 0.9, -0.7, 0.7) - this._regard) * damp(4, dt);
    this._eventail += ((landing ? 0.95 : Math.min(1, Math.abs(bankTarget) * 0.7)) - this._eventail) * damp(5, dt);
    const { etat } = this.aigle;
    // chaque abaissement soulève l'oiseau, bec un peu relevé ; il retombe pendant la remontée, et s'enfonce en planant
    const { souleve, cabre } = portance(R.phase, ampleur);
    this._porte += ((pose ? 0 : -0.3 * (1 - R.force)) - this._porte) * damp(1.6, dt);
    const creux = this.ressort.y + souleve + this._porte;
    const P = this.game.player;
    const racine = P.character.root;
    // vrille de l'entrée du piqué : elle s'ajoute au virage, et va toujours à son terme
    let tour = 0;
    if (this.vrille) {
      this.vrille.t += dt;
      tour = angleVrille(this.vrille.t) * this.vrille.sens;
      if (!tour) this.vrille = null;
    }
    this._tour = tour;
    const plonge = landing ? 0 : this.plonge;
    bird.rotation.set(this._birdPitchSmooth + cabre, this.bodyYaw, this._birdBankSmooth + tour);
    racine.position.set(P.pos.x, P.pos.y + creux, P.pos.z);
    racine.rotation.order = 'YXZ';
    racine.rotation.copy(bird.rotation);
    bird.position.copy(racine.position).sub(_selle.set(0, SELLE.y, SELLE.z).applyEuler(bird.rotation));
    Object.assign(this.assise, { phase: R.phase, force: ampleur / 0.8, tangage: bird.rotation.x, roulis: this._birdBankSmooth, allure: clamp(air / 52, 0, 1), regard: this._regard, pique: plonge });
    this.aigle.niveau(this.game.rig.cur.distance);
    this.aigle.poser({
      phase: R.phase, ampleur, repli: this._repli, leve: this._leve + Math.sin(this.time * 44) * 0.03 * plonge, temps: this.time, tangage: bird.rotation.x, virage: this._birdBankSmooth, regard: this._regard, eventail: this._eventail,
      pattes: etat.pattes + ((landing ? 1 : 0) - etat.pattes) * damp(landing ? 6 : 3, dt), debout: etat.debout + ((pose ? 1 : 0) - etat.debout) * damp(14, dt),
    });
    // filets blancs au bout des ailes : en piqué, au redressement, puis tant qu'il file
    const filet = landing ? 0 : Math.max(plonge * smoothstep(air, 25, 45), this.fronde, 0.8 * smoothstep(this.elan.v, 12, 32));
    if (filet > 0.02 || this.trainees.actif) this._placerBouts();
    this.trainees.update(dt, this._bouts, filet);
  }

  // places des deux bouts d'ailes, dans le repère du monde (celui où sont posés l'oiseau et les filets)
  _placerBouts() {
    for (const [i, c, s] of [[0, 'G', 1], [1, 'D', -1]]) {
      const os = this.aigle.os?.[`bouts_${c}`];
      const b = this._bouts[i];
      if (os) {
        os.updateWorldMatrix(true, false);
        b.set(s * 0.8, 0, -0.25).applyMatrix4(os.matrixWorld);
        this.bird.parent?.worldToLocal(b);
      } else b.set(s * 4.4, 0, -0.4).applyEuler(this.bird.rotation).add(this.bird.position);
    }
  }

  // Lancé au ras du sol : le souffle soulève la poussière, ou la mer, de chaque côté
  _gerbes(dt, p, sol) {
    const surface = Math.max(sol, 0);
    const h = p.y - surface;
    const fx = this.game.locoFx;
    if (!fx || h > 13 || this.speed < 42) return;
    this._ras += this.speed * dt;
    if (this._ras < 3.4) return;
    this._ras %= 3.4;
    const k = clamp((13 - h) / 9, 0, 1) * smoothstep(this.speed, 42, 70);
    const eau = sol < 0.2 || waterDepth(p.x, p.z) > 0.1;
    const dx = Math.sin(this.heading), dz = Math.cos(this.heading);
    for (const s of [1, -1]) {
      const o = { vx: s * dz * 5 * k + dx * this.speed * 0.12, vz: -s * dx * 5 * k + dz * this.speed * 0.12, vy: (eau ? 5.5 : 3) * k, size: 0.35 + 0.4 * k, life: 0.75, grow: 1.1, drag: 2.2, grav: eau ? 9 : 1.5 };
      fx[eau ? 'foam' : 'dust'](p.x + s * dz * 1.8 - dx * 2, surface + 0.15, p.z - s * dx * 1.8 - dz * 2, o);
    }
    fx.rumble(0.12 * k, 0.3 * k, 90);
  }

  // Redressement après un piqué : les ailes claquent en s'ouvrant, l'air siffle, l'image recule d'un coup ; k : 0 à 1
  _claquer(k) {
    const g = this.game;
    this.fronde = k;
    this._leve = Math.max(this._leve, 0.7 * k);
    this._eventail = 0.95 * k;
    this.ressort.v -= 6 * k; // l'oiseau s'écrase un peu sous la charge, puis remonte
    this.champ += (this.calme ? 2 : 12) * k;
    g.audio?.redressement?.(k);
    g.locoFx?.rumble(0.9 * k, 1 * k, 320);
    g.locoFx?.shake(0.42 * k);
    // l'air éclate en couronne autour de lui
    const p = g.player.pos;
    const dx = Math.sin(this.heading), dz = Math.cos(this.heading);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = Math.cos(a), h = Math.sin(a), v = 13 * k;
      g.locoFx?.foam(p.x + dz * c * 2.4, p.y - 0.5 + h * 2, p.z - dx * c * 2.4, { vx: dz * c * v + this.velocity.x * 0.45, vy: h * v + this.velocity.y * 0.3, vz: -dx * c * v + this.velocity.z * 0.45, size: 0.34, life: 0.55, grow: 1.3, drag: 3 });
    }
  }

  // ---------------------------------------------------------------------------
  // Caméra dynamique pendant le vol
  // ---------------------------------------------------------------------------
  _updateCamera(dt, rig) {
    const speed = this.speed;

    // Zoom arrière en boost, rapprochement au plané lent
    // élan du piqué : la caméra se rapproche et le champ s'ouvre, la vitesse se sent
    const e = clamp(this.elan.v / ELAN.max, 0, 1);
    const vol = speed - this.elan.v;
    const targetDist = lerp(vol > 30 ? clamp(30 + vol * 0.22, 30, 45) : lerp(22, 30, clamp(vol / 28, 0, 1)), 19, e);
    const { plonge, fronde } = this;
    const calme = this.calme;
    this.champ += (Math.min(calme ? 7 : 30, (calme ? 7 : 20) * e + (calme ? 0 : 13) * plonge) - this.champ) * damp(3.5, dt);
    rig.distance += (lerp(targetDist, 17, Math.max(plonge, fronde)) - rig.distance) * damp(1.5 + 2 * Math.max(plonge, fronde), dt);
    // il tombe d'abord loin sous l'objectif, puis la caméra se jette derrière lui et ne le lâche plus
    const suivre = clamp((Math.abs(this.velocity.y) - 5) / 16, 0, 0.97);
    this._chute += (suivre - this._chute) * damp(suivre > this._chute ? 2.2 : 3, dt);
    if (this._chute > 0.01) rig.chuteVy = this.velocity.y * this._chute;
    // l'image tremble avec le vent
    if (!calme) rig.souffler?.(0.55 * plonge * clamp(-this.velocity.y / 60, 0, 1) + 0.4 * e * e);

    // Pitch caméra : au-dessus de lui en piqué, face au sol qui monte ; puis elle plonge à l'horizon quand il file
    const pitchTarget = lerp(lerp(0.42, 0.19, clamp(e * 1.6, 0, 1)), 1.04, plonge);
    rig.pitch += (pitchTarget - rig.pitch) * damp(2 + 3.5 * Math.max(plonge, fronde), dt);

    // Dutch tilt léger dans les virages, et l'horizon bascule avec la vrille
    rig.tilt += (this.bankAngle * (0.12 + 0.14 * e) + Math.sin(this._tour || 0) * 0.22 - rig.tilt) * damp(4.0, dt);
    const cam = this.game.camera;
    if (cam) {
      const tiltTarget = this.bankAngle * 0.12;
      cam.rotation.z  += (tiltTarget - cam.rotation.z) * damp(4.0, dt);
    }
  }

  // ---------------------------------------------------------------------------
  // Physique et cinématique de la chute libre (skydive)
  // ---------------------------------------------------------------------------
  _updateFreefall(dt, input) {
    const { player, rig } = this.game;
    const p = player.pos;
    const diving = input.run; // Maj / Shift = piqué tête première

    // 1. Direction souhaitée au clavier (ZQSD)
    input.moveVector(rig.forward, this.wish);
    const hasInput = this.wish.lengthSq() > 0.01;
    const maxH = diving ? 18 : 34;

    if (hasInput) {
      this.velocity.x += (this.wish.x * maxH - this.velocity.x) * damp(3.5, dt);
      this.velocity.z += (this.wish.z * maxH - this.velocity.z) * damp(3.5, dt);
    } else {
      // Glisse aérodynamique douce
      this.velocity.x += (0 - this.velocity.x) * damp(0.8, dt);
      this.velocity.z += (0 - this.velocity.z) * damp(0.8, dt);
    }

    // 2. Gravité, portance corporelle et vitesse terminale
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.speed = hSpeed;
    const terminalV = diving ? -65 : -38;
    const gravity = diving ? 38 : 25;
    this.velocity.y -= gravity * dt;
    // Portance : glisser horizontalement ralentit la chute (effet combinaison/ailes)
    this.velocity.y += (hSpeed / 34) * 8.5 * dt;
    this.velocity.y = Math.max(terminalV, this.velocity.y);

    // 3. Orientation & virages banqués du corps
    let headingDelta = 0;
    if (hSpeed > 0.8) {
      const desired = Math.atan2(this.velocity.x, this.velocity.z);
      headingDelta = (desired - this.heading + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      this.heading += headingDelta * damp(5.5, dt);
    }
    const turnRate = dt > 1e-4 ? headingDelta / dt : 0;
    const bankTarget = clamp(-turnRate * 0.45, -0.75, 0.75);
    this.bankAngle += (bankTarget - this.bankAngle) * damp(6.0, dt);

    // Angle d'inclinaison longitudinal
    const targetPitch = diving ? -1.1 : lerp(-0.25, -0.65, clamp(-this.velocity.y / 40, 0, 1));
    this.pitchAngle += (targetPitch - this.pitchAngle) * damp(4.0, dt);

    // 4. Intégration de la position
    p.x += this.velocity.x * dt;
    p.z += this.velocity.z * dt;
    p.y += this.velocity.y * dt;

    // 5. Collision avec le sol ou l'eau
    const floor = groundAt(p.x, p.z).y;
    const depth = waterDepth(p.x, p.z);
    const isWater = floor < 0.35 || depth > 0.35;

    // Atterrissage au contact de la surface
    if (p.y <= floor + 0.3) {
      if (isWater) {
        // Plongeon dans l'eau
        p.y = 0;
        player.swimming = true;
        this.finishRide('swim');
        this.game.ui.toast(`Plongeon dans l'océan !`, { icon: 'water' });
        return;
      } else {
        // Atterrissage au sol avec amorti / roulade
        p.y = floor;
        this.finishRide('pickup');
        // accroupi un instant pour amortir, puis debout : sans cela il courait plié jusqu'à la nage suivante
        const perso = this.game.character;
        setTimeout(() => perso.pose === 'pickup' && player.mode === 'free' && !this.riding && perso.setPose('idle'), 400);
        this.game.character.spawnDust(1);
        this.game.character.spawnDust(-1);
        this.game.ui.toast(`Atterrissage en chute libre réussi !`, { icon: 'leaf' });
        return;
      }
    }

    // 6. Synchronisation joueur
    player.facing = this.heading;
    player.vel.copy(this.velocity);
    player.actualSpeed = hSpeed;
    player.targetSpeed = maxH;
    player.sync();

    // 7. Caméra dynamique en chute libre
    const fallRatio = clamp((-this.velocity.y) / 55, 0, 1);
    rig.chuteVy = this.velocity.y; // il reste au milieu de l'image, même en piqué
    const targetDist = lerp(9, 15, fallRatio);
    rig.distance += (targetDist - rig.distance) * damp(2.5, dt);
    rig.pitch += (lerp(0.38, 0.22, fallRatio) - rig.pitch) * damp(2.5, dt);
    rig.tilt += (this.bankAngle * 0.18 - rig.tilt) * damp(6.0, dt);
    const cam = this.game.camera;
    if (cam) {
      cam.rotation.z += (this.bankAngle * 0.18 - cam.rotation.z) * damp(6.0, dt);
    }

    // vent : son et traits, plus forts en piqué
    this.vent = clamp(Math.hypot(hSpeed, this.velocity.y) / 60, 0, 1);
    this.traits.update(dt, p, this.velocity, this.vent);

    // 8. Animation personnage (pose 'freefall')
    this.game.character.update(dt, Math.min(1, hSpeed / 34), { airRide: this, diving, vel: this.velocity, facing: this.heading });
  }
}
