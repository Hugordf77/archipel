// Retours de la locomotion : sons, bouffées (poussière, écume, souffle, sueur), vibrations
// de la manette et caméra (champ de vision au sprint, secousses), à partir des événements
// du moteur (player.events) et de son état continu (player.loco).
import { ORIGIN } from '../../core/globals.js';
import { bodyBank } from './pose.js';
import { BASE_TUNING } from './tuning.js';
import { chocEpee } from '../combat/choc.js';
import { freezeMotor } from './motor.js';

// seuils rapportés aux allures réglées (valeurs d'origine à 5,4 m/s de course)
// pas du golem (m) : on les entend jusqu'à, on les sent jusqu'à
const GOLEM_LOIN = 260;
const GOLEM_TREMBLE = 95;
const RUN_DUST = BASE_TUNING.run * (3.6 / 5.4); // poussière au talon au-delà
const TURN_DUST_BANK = 0.18; // rad : le pied extérieur pousse de la poussière
// grimpe : rappel des commandes aux premières accroches (compte gardé dans la sauvegarde)
const CLIMB_HELP_TIMES = 3;
const CLIMB_HELP_KEYS = 'Sur le tronc : Z / S monter, descendre · Q / D tourner autour · Espace sauter · C lâcher';
const CLIMB_HELP_PAD = 'Sur le tronc : stick ↑ ↓ monter, descendre · ← → tourner autour · ✕ sauter · ◯ lâcher';
const MUR_HELP_KEYS = 'Sur le mur : Z / S monter, descendre · Q / D de côté · Espace sauter · C lâcher (au bord du toit : se suspendre)';
const MUR_HELP_PAD = 'Sur le mur : stick pour grimper · ✕ sauter · ◯ lâcher (au bord du toit : se suspendre)';
const CLIMB_STATES = new Set(['CLIMB', 'CLIMB_TOP']);

export class LocoFeedback {
  constructor(game) {
    this.game = game;
    this.trailT = 0;
    this.turnT = 0;
    this.breathT = 0;
    this.sweatT = 0;
    this.pantT = 0;
    this.handT = 0;
    this.barkT = 0;
    this.volT = 0;
    this.volR = 0;
  }

  get shakeOn() {
    return this.game.state?.settings?.motion?.shake !== false;
  }

  get stepRumbleOn() {
    return this.game.state?.settings?.pad?.stepRumble !== false;
  }

  // positions absolues → scène (origine flottante)
  dust(x, y, z, o) {
    this.game.character.dustPool.spawn(x - ORIGIN.x, y, z - ORIGIN.z, o);
  }

  foam(x, y, z, o) {
    this.game.character.foamPool.spawn(x - ORIGIN.x, y, z - ORIGIN.z, o);
  }

  rumble(strong, weak, ms) {
    this.game.pad?.rumble(strong, weak, ms);
  }

  // cri d'effort : la voix, et la bouche avec elle
  crier(coup, dans = 0) {
    this.game.audio?.effort(coup, dans);
    this.game.character?.visage?.crier(coup >= 4 ? 0.56 : 0.26, dans, coup >= 4 ? 1 : 0.8);
  }

  // Point où la main touche le sol (coordonnées absolues) : celui visé par le bras du
  // personnage, sinon la sonde de Player, sinon l'événement.
  handPoint(e, out) {
    const g = this.game;
    const c = g.character;
    const p = g.player;
    if (c?.handContactOk) {
      const f = p.facing;
      const lx = c.handContact.x;
      const lz = c.handContact.z;
      out.x = p.pos.x + Math.cos(f) * lx + Math.sin(f) * lz;
      out.z = p.pos.z - Math.sin(f) * lx + Math.cos(f) * lz;
      out.y = p.pos.y + c.handContact.y;
      return out;
    }
    const L = p.loco;
    out.x = Number.isFinite(L.handX) ? L.handX : e?.x ?? p.pos.x;
    out.z = Number.isFinite(L.handZ) ? L.handZ : e?.z ?? p.pos.z;
    out.y = Number.isFinite(L.handY) ? L.handY : e?.y ?? p.pos.y;
    return out;
  }

  shake(amount) {
    if (this.shakeOn) this.game.rig.shake?.(amount);
  }

  // pas du golem { type: 'pas' | 'leve', x, y, z } : grondement, sol qui tremble, anneau de poussière ; tout s'éteint avec
  // la distance (`GOLEM_LOIN`). Le son arrive un peu après le choc, comme un tonnerre
  golem(e) {
    const g = this.game;
    const p = g.player.pos;
    const d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z);
    const k = Math.max(0, 1 - d / GOLEM_LOIN);
    if (!k) return;
    // à droite ou à gauche de la caméra, moins marqué de près
    const c = g.rig.camera;
    const dx = e.x - ORIGIN.x - c.position.x;
    const dz = e.z - ORIGIN.z - c.position.z;
    const m = c.matrixWorld.elements;
    const pan = ((dx * m[0] + dz * m[2]) / (Math.hypot(dx, dz) + 12)) * 0.8;
    if (e.type === 'leve') {
      g.audio?.golemLeve(k, pan);
      return;
    }
    if (e.type === 'arme') {
      g.audio?.golemArme(k, pan);
      if (this.shakeOn && d < 40) g.rig.gronder?.(0.035);
      return;
    }
    if (e.type === 'siffle') {
      g.audio?.golemSiffle(k, pan);
      return;
    }
    if (e.type === 'touche') {
      // le choc : tout s'arrête un instant, puis le corps part
      g.audio?.golemTouche();
      this.crier(5, 0.04);
      freezeMotor(g.player.motor, 0.09);
      this.shake(0.9);
      if (this.shakeOn) g.rig.gronder?.(0.12);
      this.rumble(1, 1, 450);
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 2 + Math.random() * 4;
        this.dust(e.x, e.y + 0.8, e.z, { vx: e.dirX * 4 + Math.cos(a) * v, vz: e.dirZ * 4 + Math.sin(a) * v, vy: 1 + Math.random() * 3, size: 0.35 + Math.random() * 0.4, grow: 1.2, life: 0.7 + Math.random() * 0.5, drag: 2 });
      }
      return;
    }
    g.audio?.golemPas(k, pan, d / 343);
    // le tremblement décroît plus vite que le son ; rien en vol ni en mer
    const sol = g.airRide?.riding || g.sailing?.aboard || g.player.swimming ? 0 : Math.max(0, 1 - d / GOLEM_TREMBLE) ** 2;
    if (sol > 0.01) {
      if (this.shakeOn) {
        g.rig.gronder?.(0.13 * sol);
        g.rig.bob?.(0.16 * sol);
      }
      this.rumble(0.9 * sol, 0.5 * sol, 380);
    }
    if (d < 170) {
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
        const v = 3 + Math.random() * 3;
        const r = 2.6 + Math.random() * 0.8;
        this.dust(e.x + Math.cos(a) * r, e.y + 0.4, e.z + Math.sin(a) * r, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.9 + Math.random() * 0.8, size: 0.5 + Math.random() * 0.5, grow: 1.6, life: 1.1 + Math.random() * 0.6, drag: 1.8 });
      }
    }
  }

  // guerrier buffle (entities/buffle) : pas, cri, coups ; e : { type, x, y, z, … }
  buffle(e) {
    const g = this.game;
    const p = g.player.pos;
    const d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z);
    const k = Math.max(0, 1 - d / 55);
    if (!k) return;
    const c = g.rig.camera;
    const dx = e.x - ORIGIN.x - c.position.x;
    const dz = e.z - ORIGIN.z - c.position.z;
    const m = c.matrixWorld.elements;
    const pan = ((dx * m[0] + dz * m[2]) / (Math.hypot(dx, dz) + 4)) * 0.8;
    const pres = Math.max(0, 1 - d / 16) ** 2;
    const large = Math.max(0, 1 - d / 26) ** 1.5; // ce qui passe par le sol porte plus loin
    const tremble = this.shakeOn;
    const bas = e.coup ? g.buffle.y : e.y; // coup d'épée reçu : e est la plaie, la poussière sort de ses pieds
    const poussiere = (n, v, taille) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        this.dust(e.x + Math.cos(a) * 0.3, bas + 0.08, e.z + Math.sin(a) * 0.3, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.4 + Math.random() * 0.5, size: taille, grow: 0.5, life: 0.5 + Math.random() * 0.3, drag: 2.5 });
      }
    };
    // le sol encaisse : l'image saute, gronde et s'ouvre ; force 0 à 1
    const choc = (force) => {
      if (tremble) {
        g.rig.shake?.(0.42 * large * force);
        g.rig.gronder?.(0.2 * large * force);
        g.rig.bob?.(0.5 * large * force);
        g.rig.coup?.(7 * large * force);
      }
      this.rumble(large * force, 0.8 * large * force, 420);
    };
    switch (e.type) {
      case 'pas': {
        const f = Math.min(1, 0.35 + (e.v || 0) * 0.09);
        // en combat, chaque pas se sent dans le sol
        const m = g.buffle?.enCombat ? 1.5 : 1;
        g.audio?.bufflePas(Math.min(1, k * f * m), pan);
        if (tremble) {
          g.rig.bob?.(0.1 * pres * f * m);
          if (e.v > 4) g.rig.gronder?.(0.05 * large);
        }
        if (e.v > 4) this.rumble(0.45 * large, 0.2 * large, 90);
        if (d < 30) poussiere(e.v > 3 ? 9 : 4, 0.8 + 0.25 * (e.v || 0), 0.13 + 0.03 * (e.v || 0));
        return;
      }
      case 'cri':
      case 'rage':
        g.audio?.buffleVoix(Math.min(1, k * 1.3), pan, 1);
        if (e.type === 'rage') {
          g.audio?.buffleImpact(k, pan, 0.8);
          choc(0.8);
          poussiere(24, 5, 0.4);
        }
        return;
      case 'arme':
        g.audio?.buffleVoix(k * (e.lourd ? 0.95 : 0.6), pan, e.lourd ? 0.42 : 0.16);
        if (e.lourd && tremble) g.rig.gronder?.(0.03 * large);
        return;
      case 'charge':
        g.audio?.buffleVoix(k, pan, 0.75);
        if (tremble) g.rig.gronder?.(0.08 * large);
        poussiere(18, 4, 0.36);
        return;
      // la prise ne se bloque pas : un son qu'aucun autre coup n'a
      case 'signe':
        g.audio?.buffleSigne(k, pan);
        this.rumble(0, 0.45 * pres, 160);
        return;
      case 'feinte':
      case 'essouffle':
      // la hache laboure la terre
      case 'racle':
        g.audio?.buffleRacle(k, pan, e.v);
        if (tremble && e.v > 6) g.rig.gronder?.(0.03 * pres);
        return;
      case 'recul':
      case 'roue':
      case 'rebours':
      case 'voltige':
      case 'ecart':
        g.audio?.buffleVoix(k * (e.type === 'essouffle' ? 0.55 : 0.4), pan, e.type === 'essouffle' ? 0.5 : 0.12);
        return;
      case 'freine':
        g.audio?.bufflePas(k, pan);
        if (tremble) g.rig.gronder?.(0.07 * large);
        if (d < 40) poussiere(18, 4, 0.36);
        return;
      // le coup d'épée glisse sur lui : il ne bronche pas, l'acier sonne
      case 'tient':
        g.audio?.toucheEpee?.(4);
        this.rumble(0.15, 0.4, 70);
        return;
      // sa posture cède : tout s'arrête un instant, il tombe à genoux
      case 'rompu':
        g.audio?.golemTouche(0.9);
        g.audio?.buffleVoix(k, pan, 0.6, true);
        freezeMotor(g.player.motor, 0.12);
        choc(0.6);
        poussiere(18, 3, 0.3);
        return;
      case 'onde':
        this.rumble(0.7 * large, 0.4 * large, 500);
        if (tremble) g.rig.gronder?.(0.16 * large);
        return;
      case 'siffle':
        g.audio?.buffleSiffle(k, pan, e.lourd ? 1 : 0.6);
        return;
      // esquivé au dernier instant : le fer passe, le cœur cogne
      case 'traverse':
        g.audio?.buffleSiffle(Math.min(1, k * 1.2), pan, 1);
        g.audio?.coeur?.(1);
        this.rumble(0.2, 0.5, 90);
        if (tremble) g.rig.coup?.(5 * large);
        return;
      // ce qu'il envoie au loin
      case 'lance':
      case 'retour':
        g.audio?.buffleSiffle(k, pan, 1);
        return;
      case 'tir':
        if (e.forme === 'roc') {
          g.audio?.buffleImpact(k, pan, 0.6);
          choc(0.45);
        } else if (e.forme !== 'faille') g.audio?.buffleSiffle(k, pan, 1);
        return;
      case 'jaillit': {
        const t = performance.now();
        if (t - (this.jailliT || 0) < 95) return;
        this.jailliT = t;
        g.audio?.buffleImpact(k, pan, 0.34);
        choc(0.28);
        return;
      }
      case 'eclate':
        g.audio?.buffleImpact(k, pan, 0.9);
        choc(0.8);
        poussiere(22, 5, 0.4);
        return;
      // la hampe claque dans sa paume ; le fer se plante
      case 'rattrape':
        g.audio?.bufflePas(Math.min(1, k * 1.3), pan);
        g.audio?.buffleImpact(k, pan, 0.28);
        if (tremble) g.rig.coup?.(3 * large);
        return;
      case 'plante':
        g.audio?.buffleImpact(k, pan, 0.55);
        choc(0.4);
        poussiere(14, 3, 0.3);
        return;
      // la hache est passée à côté : on en sent le vent et le poids
      case 'frole':
        if (tremble) {
          g.rig.shake?.((e.lourd ? 0.16 : 0.09) * pres * 2);
          g.rig.coup?.(e.lourd ? 3 : 2);
        }
        this.rumble(0.35, 0.5, 130);
        return;
      // il retombe d'un salto : trois mètres de muscles
      case 'atterrit':
        g.audio?.bufflePas(Math.min(1, k * 1.5), pan);
        if (e.geste === 'rebours' || e.geste === 'roue' || e.geste === 'voltige') g.audio?.buffleImpact(k, pan, 0.45);
        choc(e.geste === 'rebours' || e.geste === 'roue' || e.geste === 'voltige' ? 0.55 : 0.3);
        poussiere(20, 4.5, 0.36);
        return;
      case 'sol':
      case 'mur':
        g.audio?.buffleImpact(k, pan, 1);
        choc(1);
        poussiere(26, 5, 0.42);
        return;
      case 'touche':
        // l'arrêt, la secousse et le bruit disent la force du coup
        g.audio?.golemTouche(e.lourd ? 1 : 0.7);
        g.audio?.buffleImpact(1, 0, e.lourd ? 0.75 : 0.4);
        if (e.ecrase) g.audio?.toucheEpee?.(4);
        this.crier(e.lourd ? 5 : 3, 0.04);
        freezeMotor(g.player.motor, e.lourd ? 0.14 : 0.08);
        this.shake(e.lourd ? 0.8 : 0.45);
        if (tremble) {
          g.rig.gronder?.(e.lourd ? 0.14 : 0.06);
          g.rig.coup?.(e.lourd ? 9 : 5);
        }
        this.rumble(1, e.lourd ? 1 : 0.7, e.lourd ? 450 : 240);
        poussiere(e.lourd ? 16 : 9, e.lourd ? 3.6 : 2.2, 0.3);
        return;
      case 'pare':
        g.audio?.toucheEpee?.(4);
        g.audio?.buffleImpact(1, 0, 0.35);
        freezeMotor(g.player.motor, 0.08);
        this.shake(0.4);
        if (tremble) g.rig.coup?.(4);
        this.rumble(1, 0.7, 220);
        poussiere(8, 2, 0.2);
        return;
      case 'chancelle':
      case 'blesse':
        g.audio?.buffleVoix(k * 0.7, pan, e.type === 'blesse' ? 0.2 : 0.45);
        return;
      // ébranlé : le coup s'enfonce, il recule en grognant
      case 'flechit':
        g.audio?.golemTouche?.(0.55);
        g.audio?.buffleVoix(k * 0.9, pan, 0.38, true);
        freezeMotor(g.player.motor, 0.09);
        this.shake(0.22);
        this.rumble(0.9, 0.5, 160);
        poussiere(9, 2, 0.24);
        return;
      case 'mort':
        g.audio?.buffleVoix(k, pan, 1, true);
        return;
      default:
    }
  }

  // anneau de bouffées autour des pieds
  ring(e, n, speed, size, foam = false) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const vx = Math.cos(a) * speed;
      const vz = Math.sin(a) * speed;
      const life = 0.5 + Math.random() * 0.2;
      if (foam) this.foam(e.x, e.y + 0.05, e.z, { vx, vz, vy: 1.2, grav: 4, size, life, grow: 0.25 });
      else this.dust(e.x, e.y + 0.05, e.z, { vx, vz, vy: 0.3, size, life, grow: 0.25 });
    }
  }

  handle(e) {
    const g = this.game;
    const audio = g.audio;
    const fx = Math.sin(e.heading || 0);
    const fz = Math.cos(e.heading || 0);
    switch (e.type) {
      case 'step': {
        // chaque appui se sent : vibration légère alternée gauche / droite, caméra qui balance
        const k = Math.min(1, Math.max(0, (e.v - 2.2) / 6));
        if (k > 0) {
          if (this.stepRumbleOn) this.rumble(e.side < 0 ? 0.04 + 0.1 * k : 0, e.side > 0 ? 0.05 + 0.12 * k : 0, 32);
          if (this.shakeOn) g.rig.bob?.(0.025 + 0.06 * k, e.side * (0.4 + 0.6 * k));
        }
        if (e.surface === 'shallow') {
          for (let i = 0; i < 3; i++) this.foam(e.x, e.y + 0.05, e.z, { vx: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5, vy: 1.4, grav: 5, size: 0.08, life: 0.45, grow: 0.08 });
          return;
        }
        if (e.v < RUN_DUST) return;
        // poussière au talon, côté du pied qui pousse
        const sx = -fz * 0.09 * e.side;
        const sz = fx * 0.09 * e.side;
        const n = e.surface === 'sand' ? 2 : 1;
        for (let i = 0; i < n; i++) this.dust(e.x + sx - fx * 0.12, e.y + 0.04, e.z + sz - fz * 0.12, { size: 0.12 + e.v * 0.012, vy: 0.35, vx: -fx * 0.6, vz: -fz * 0.6, life: 0.5 });
        return;
      }
      case 'skidStart':
        audio?.skid(g.player.loco.surface, Math.max(0.4, e.v / 8));
        this.rumble(0.45, 0.2, 160);
        this.shake(0.03);
        this.trailT = 0;
        return;
      case 'pivot':
        audio?.hop(false);
        this.ring(e, 4, 1.2, 0.14);
        return;
      case 'turn':
        this.dust(e.x, e.y + 0.04, e.z, { size: 0.1, life: 0.35 });
        return;
      case 'roll':
        audio?.roll(e.chain || 0);
        if (e.chain > 0) this.rumble(0.3, 0.6, 60);
        else this.rumble(0.2, 0.4, 70);
        for (let i = 0; i < 2; i++) this.dust(e.x - fx * 0.2, e.y + 0.05, e.z - fz * 0.2, { size: 0.16, vx: -fx * 1.2 + (Math.random() - 0.5), vz: -fz * 1.2 + (Math.random() - 0.5), vy: 0.4 });
        return;
      case 'bonk':
        audio?.bonk();
        this.rumble(1, 0.6, 220);
        this.shake(0.12);
        // petites étoiles qui tournent au-dessus de la tête
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          this.foam(e.x + Math.cos(a) * 0.35, e.y + 1.5, e.z + Math.sin(a) * 0.35, { vx: -Math.sin(a) * 1.2, vz: Math.cos(a) * 1.2, vy: 0.2, size: 0.07, life: 0.7, grow: 0.02, drag: 0.5 });
        }
        this.ring(e, 4, 1.4, 0.16);
        return;
      case 'rebond':
        // projeté : premier contact avec le sol, le corps repart en l'air
        audio?.land(14, g.player.loco.surface);
        audio?.bump();
        audio?.golemTouche(0.35);
        this.rumble(1, 0.7, 200);
        this.shake(0.3);
        this.ring(e, 16, 4, 0.4);
        return;
      case 'trip':
        audio?.trip();
        this.rumble(0.5, 0.3, 110);
        this.dust(e.x + fx * 0.3, e.y + 0.05, e.z + fz * 0.3, { size: 0.18, vy: 0.5 });
        return;
      case 'faceplant': {
        const imp = e.impact || 6;
        audio?.land(imp + 4, g.player.loco.surface);
        audio?.bump();
        this.rumble(0.9, 0.6, 220);
        this.shake(0.1);
        // le corps est étendu devant les pieds : la poussière jaillit sous le ventre
        const c = { ...e, x: e.x + fx * 0.6, z: e.z + fz * 0.6 };
        this.ring(c, 8, 1.6, 0.2);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          this.foam(c.x + Math.cos(a) * 0.35, e.y + 0.7, c.z + Math.sin(a) * 0.35, { vx: -Math.sin(a) * 1.2, vz: Math.cos(a) * 1.2, vy: 0.15, size: 0.07, life: 0.8, grow: 0.02, drag: 0.5 });
        }
        return;
      }
      case 'peine':
        // il force sur ses bras, sur ses jambes
        audio?.peine();
        g.character?.visage?.crier?.(0.3, 0, 0.45);
        this.rumble(0.05, 0.22, 240);
        return;
      case 'retombe':
        // le bras lâche : de nouveau le nez dans l'herbe
        audio?.land(5, g.player.loco.surface);
        audio?.bump();
        this.rumble(0.4, 0.3, 120);
        this.shake(0.04);
        this.ring({ ...e, x: e.x + fx * 0.6, z: e.z + fz * 0.6 }, 6, 1.1, 0.15);
        return;
      case 'getup':
        this.ring({ ...e, x: e.x + fx * 0.4, z: e.z + fz * 0.4 }, 4, 0.8, 0.14);
        return;
      case 'jump':
        audio?.jumpSound(e.long);
        this.ring(e, 3, 0.8, 0.12);
        return;
      case 'land': {
        const imp = e.impact || 0;
        audio?.land(imp, g.player.loco.surface);
        this.ring(e, 4 + Math.min(6, Math.round(imp * 0.6)), 0.7 + imp * 0.14, 0.17 + imp * 0.012);
        if (imp > 9) {
          this.rumble(0.8, 0.4, 140);
          this.shake(0.08);
        }
        return;
      }
      case 'splash':
        audio?.splash(Math.min(1.5, 0.4 + (e.v || 0) / 8));
        this.ring(e, 8, 1.6, 0.12, true);
        return;
      case 'handTouch': {
        // la main effleure le sol dans le virage : frottement discret, petite traînée, vibration légère
        const surface = e.surface || g.player.loco.surface;
        audio?.handBrush?.(surface, e.v || 0);
        this.rumble(0.05, 0.18, 70);
        this.handT = 0.05;
        const h = this.handPoint(e, this._hp || (this._hp = { x: 0, y: 0, z: 0 }));
        const hx = Math.sin(e.heading ?? g.player.facing);
        const hz = Math.cos(e.heading ?? g.player.facing);
        if (surface === 'shallow') {
          for (let i = 0; i < 3; i++) this.foam(h.x, h.y + 0.04, h.z, { vx: -hx * 1.2 + (Math.random() - 0.5) * 0.6, vz: -hz * 1.2 + (Math.random() - 0.5) * 0.6, vy: 1.1, grav: 5, size: 0.07, life: 0.4, grow: 0.08 });
          return;
        }
        for (let i = 0; i < 3; i++) this.dust(h.x - hx * 0.08 * i, h.y + 0.03, h.z - hz * 0.08 * i, { size: 0.1 + i * 0.02, vx: -hx * 0.9, vz: -hz * 0.9, vy: 0.3, life: 0.45, grow: 0.3 });
        return;
      }
      case 'handLift':
        return;
      case 'grab': {
        // accroche : « toc » boisé, vibration courte, quelques copeaux sous les mains
        const imp = e.impact || 0;
        audio?.woodKnock(imp);
        this.rumble(0.3 + Math.min(0.3, imp * 0.05), 0.25, 70);
        if (imp > 4) this.shake(0.02);
        if (e.kind !== 'mur') this.chips(e, 3, 0.6);
        this.climbHelp(e.kind === 'mur');
        return;
      }
      case 'slideStart':
        this.rumble(0.06, 0.2, 120);
        this.barkT = 0;
        return;
      case 'slideStop':
        this.chips(e, 2, 0.4);
        return;
      case 'ledge':
      case 'toit':
        // prise du bord du toit ; pieds posés sur les tuiles
        audio?.woodKnock(e.type === 'toit' ? 2 : 1);
        this.rumble(0.12, 0.15, 60);
        return;
      case 'climbTop':
        // au sommet : bruissement des palmes, petite bouffée de feuilles
        audio?.palmRustle();
        this.rumble(0.05, 0.12, 60);
        return;
      case 'climbJump':
        audio?.jumpSound(e.kind === 'top');
        if (!e.mur) this.chips(e, 2, 0.8);
        return;
      case 'climbRelease':
        audio?.barkRub(1.5);
        return;
      // épée et esquives (gameplay/Combat.js : traînée, herbe, cibles)
      case 'swing': {
        const fort = e.coup >= 4;
        audio?.epee(e.coup);
        if (e.coup === 5) this.crier(5); // au sol, le cri part dès l'élan (slash)
        this.rumble(fort ? 0.16 : 0.06, fort ? 0.3 : 0.2, fort ? 80 : 50);
        return;
      }
      case 'slash':
        this.crier(e.coup, 0.05); // il crie en armant son coup, la lame siffle juste après
        // le pied qui pousse soulève un peu de poussière
        g.combat?.effets.pousse(e.x - fx * 0.2, e.y, e.z - fz * 0.2, -fx, -fz);
        return;
      case 'leapOff':
        audio?.jumpSound(false);
        this.ring(e, 4, 1, 0.13);
        return;
      case 'slam': {
        // la lame frappe le sol devant les pieds : seul retour franc de l'épée sans cible (poussière et lueur au
        // point de choc : gameplay/effetsCoup.js)
        audio?.impactEpee(g.player.loco.surface);
        this.rumble(0.75, 0.45, 130);
        this.shake(0.09);
        return;
      }
      case 'dodge':
        audio?.esquive(true);
        if (e.salto) this.crier(3, 0.04);
        this.rumble(e.salto ? 0.22 : 0.1, e.salto ? 0.4 : 0.25, e.salto ? 110 : 60);
        this.ring(e, e.salto ? 8 : 5, e.salto ? 1.6 : 1.2, e.salto ? 0.17 : 0.13);
        for (let i = 0; i < (e.salto ? 10 : 5); i++) this.dust(e.x, e.y + 0.04, e.z, { size: 0.13, vx: -fz * e.side * (1 + i * 0.5), vz: fx * e.side * (1 + i * 0.5), vy: 0.3, life: 0.45 });
        return;
      // la jambe fauche le sol : la poussière part en cercle, devant le pied
      case 'balaye': {
        const a = g.player.loco.heading + e.side * (Math.PI / 2 + e.u * Math.PI * 2);
        for (let i = 0; i < 2; i++) this.dust(e.x + Math.sin(a) * 0.5, e.y + 0.04, e.z + Math.cos(a) * 0.5, { size: 0.13, vx: Math.sin(a) * 1.6 + Math.cos(a) * e.side * 1.4, vz: Math.cos(a) * 1.6 - Math.sin(a) * e.side * 1.4, vy: 0.3 + Math.random() * 0.4, life: 0.5 });
        return;
      }
      // glissade entre ses jambes : le sol racle, la terre et l'herbe giclent derrière lui
      case 'passe':
        audio?.esquive(true);
        audio?.slideStart?.();
        this.crier(2, 0.02);
        this.rumble(0.16, 0.3, 320);
        this.ring(e, 6, 1.4, 0.15);
        return;
      case 'glisse': {
        const sx = Math.sin(e.cap);
        const sz = Math.cos(e.cap);
        const k = 1 - e.u;
        for (let i = 0; i < 3; i++) {
          const c = (Math.random() - 0.5) * 2;
          this.dust(e.x - sx * 0.15 + sz * c * 0.2, e.y + 0.05, e.z - sz * 0.15 - sx * c * 0.2, { size: 0.12 + 0.08 * k, vx: sx * 1.2 * k + sz * c * 1.8, vz: sz * 1.2 * k - sx * c * 1.8, vy: 0.5 + Math.random() * 0.9 * k, life: 0.55 });
        }
        return;
      }
      // un pied en plein poitrail : il s'y repousse
      case 'elan':
        audio?.esquive(true);
        this.crier(3, 0.04);
        return;
      case 'appui':
        g.buffle?.bousculer?.(fx, fz, 0.75);
        audio?.toucheEpee?.(2, true);
        freezeMotor(g.player.motor, 0.045);
        this.shake(0.12);
        if (this.shakeOn) g.rig?.bob?.(0.08, 0);
        this.rumble(0.5, 0.5, 90);
        for (let i = 0; i < 6; i++) this.dust(e.x + fx * 0.35, e.y + 0.75, e.z + fz * 0.35, { size: 0.1, vx: (Math.random() - 0.5) * 2.6, vz: (Math.random() - 0.5) * 2.6, vy: Math.random() * 1.2, life: 0.4 });
        return;
      // une main prend le sol en pleine figure
      case 'mainSol':
        audio?.land(2, g.player.loco.surface);
        this.rumble(0.12, 0.2, 45);
        for (let i = 0; i < 4; i++) this.dust(e.x, e.y + 0.03, e.z, { size: 0.12, vx: (Math.random() - 0.5) * 2.4, vz: (Math.random() - 0.5) * 2.4, vy: 0.35, life: 0.45 });
        return;
      case 'flip':
        audio?.esquive(true);
        this.rumble(0.1, 0.25, 60);
        this.ring({ ...e, x: e.x + fx * 0.1, z: e.z + fz * 0.1 }, 5, 1.1, 0.14);
        return;
      case 'salto':
        audio?.esquive(true);
        this.rumble(0.06, 0.16, 60);
        return;
      case 'dodgeLand':
        audio?.land(e.salto ? 5 : 3.6, g.player.loco.surface);
        this.rumble(e.salto ? 0.3 : 0.22, e.salto ? 0.25 : 0.18, e.salto ? 80 : 60);
        this.ring(e, e.salto ? 7 : 6, e.salto ? 1.3 : 1.15, e.salto ? 0.17 : 0.15, g.player.loco.surface === 'shallow');
        return;
      default:
    }
  }

  // un coup d'épée porte (point de contact [x, y, z] absolu) : choc, étincelles claires, petite secousse
  touche(p, coup, reponse = null) {
    const C = chocEpee(coup, reponse);
    this.game.audio?.toucheEpee?.(coup, reponse !== 'tient' && !!reponse);
    this.rumble(0.3 + 5 * C.gel, 0.3 + 2 * C.gel, 60 + 900 * C.gel);
    this.shake(C.secousse);
    if (this.shakeOn) {
      const rig = this.game.rig;
      rig?.coup?.(-C.champ); // l'image plonge vers l'ennemi
      rig?.bob?.(C.pousse, coup === 5 ? 0 : coup % 2 ? 1 : -1); // et part avec la lame
    }
    if (reponse) return; // l'ennemi montre lui-même sa plaie (gameplay/effetsBuffle.js)
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.foam(p[0], p[1], p[2], { vx: Math.cos(a) * 2.2, vz: Math.sin(a) * 2.2, vy: 1 + Math.random(), grav: 6, size: 0.05, life: 0.3, grow: 0.03, drag: 3 });
    }
  }

  // copeaux d'écorce autour du point de contact sur le tronc (e : x, y, z absolus, cap)
  chips(e, n, speed) {
    const fx = Math.sin(e.heading || 0);
    const fz = Math.cos(e.heading || 0);
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * 2.4;
      const vx = -fx * speed + Math.cos(a) * fz * speed * 0.6;
      const vz = -fz * speed - Math.cos(a) * fx * speed * 0.6;
      this.dust(e.x + fx * 0.15, e.y + 0.5 + Math.random() * 0.4, e.z + fz * 0.15, { vx, vz, vy: 0.4, grav: 3, size: 0.06, life: 0.5, grow: 0.05 });
    }
  }

  // Rappel des commandes de la grimpe, aux CLIMB_HELP_TIMES premières accroches (clavier ou manette)
  climbHelp(mur = false) {
    const g = this.game;
    const st = g.state?.player;
    const cle = mur ? 'aideMur' : 'aideGrimpe';
    if (!st || (st[cle] || 0) >= CLIMB_HELP_TIMES) return;
    st[cle] = (st[cle] || 0) + 1;
    g.markDirty?.();
    g.ui?.toast(g.pad?.recent ? (mur ? MUR_HELP_PAD : CLIMB_HELP_PAD) : mur ? MUR_HELP_KEYS : CLIMB_HELP_KEYS, { icon: 'leaf', duration: 5200 });
  }

  // effets continus : traînées, souffle, sueur, halètement, champ de vision
  update(dt) {
    const g = this.game;
    const p = g.player;
    const L = p.loco;
    const moving = p.mode === 'free' || p.mode === 'goto';
    const speed = p.actualSpeed;
    const fx = Math.sin(p.facing);
    const fz = Math.cos(p.facing);
    const P = p.pos;
    if (moving && (L.state === 'SKID' || L.state === 'SLIDE')) {
      this.trailT -= dt;
      if (this.trailT <= 0 && speed > 0.8) {
        this.trailT = 0.04;
        // le pied avant laboure le sol
        if (L.surface === 'shallow') this.foam(P.x + fx * 0.25, P.y + 0.05, P.z + fz * 0.25, { vx: fx * speed * 0.25, vz: fz * speed * 0.25, vy: 1.4, grav: 5, size: 0.1, life: 0.55 });
        else this.dust(P.x + fx * 0.25, P.y + 0.04, P.z + fz * 0.25, { size: 0.22 + speed * 0.02, vx: fx * speed * 0.25, vz: fz * speed * 0.25, vy: 0.45, life: 0.6, grow: 0.4 });
      }
    }
    // main au sol : petite traînée de poussière (ou d'écume) sous la main tant qu'elle frôle
    if (moving && L.handDown && L.surface !== 'shallow') {
      this.handT -= dt;
      if (this.handT <= 0) {
        this.handT = 0.05;
        const h = this.handPoint(null, this._hp || (this._hp = { x: 0, y: 0, z: 0 }));
        this.dust(h.x, h.y + 0.03, h.z, { size: 0.09 + speed * 0.006, vx: -fx * speed * 0.12, vz: -fz * speed * 0.12, vy: 0.25, life: 0.4, grow: 0.3 });
      }
    }
    // virage serré : le pied extérieur pousse (inclinaison du moteur au-delà de 0,18 rad)
    const bank = bodyBank(L, speed);
    if (moving && L.grounded && (L.state === 'RUN' || L.state === 'SPRINT') && Math.abs(bank) > TURN_DUST_BANK) {
      this.turnT -= dt;
      if (this.turnT <= 0) {
        this.turnT = 0.12;
        const side = bank > 0 ? -1 : 1;
        this.dust(P.x - fz * 0.15 * side, P.y + 0.04, P.z + fx * 0.15 * side, { size: 0.13, vx: -fz * side * 0.8, vz: fx * side * 0.8, vy: 0.3, life: 0.45 });
      }
    }
    // souffle au sprint, gouttes de sueur après 6 s
    if (moving && L.state === 'SPRINT') {
      this.breathT -= dt;
      if (this.breathT <= 0) {
        this.breathT = 0.5;
        this.foam(P.x + fx * 0.32, P.y + 0.95, P.z + fz * 0.32, { vx: fx * 0.6, vz: fz * 0.6, vy: 0.15, size: 0.05, life: 0.45, grow: 0.12, drag: 5 });
      }
      if (L.sprintTime > 6) {
        this.sweatT -= dt;
        if (this.sweatT <= 0) {
          this.sweatT = 0.45;
          const s = Math.random() < 0.5 ? -1 : 1;
          this.foam(P.x - fz * 0.22 * s, P.y + 1.25, P.z + fx * 0.22 * s, { vx: -fz * s * 0.8, vz: fx * s * 0.8, vy: 1.6, grav: 7, size: 0.035, life: 0.5, grow: 0, drag: 1 });
        }
      }
    }
    // sons des petits gestes du visage (entities/character/expressions.js)
    const sons = g.character.visage?.vivant.sons;
    while (sons?.length) g.audio?.[sons.shift()]?.();
    // essoufflé à l'arrêt après un long sprint
    if (g.character.breath > 0.5 && speed < 0.3) {
      this.pantT -= dt;
      if (this.pantT <= 0) {
        this.pantT = 0.75;
        g.audio?.pant();
      }
    }
    // glissade le long du tronc : frottement d'écorce en continu, copeaux, vibration légère
    if (moving && CLIMB_STATES.has(L.state) && L.sliding) {
      this.barkT -= dt;
      if (this.barkT <= 0) {
        this.barkT = 0.09;
        const v = Math.abs(L.climbSpeed || 0);
        g.audio?.barkRub(v);
        this.rumble(0.04, 0.1 + 0.03 * v, 100);
        this.chips({ x: P.x, y: P.y, z: P.z, heading: p.facing }, 1, 0.5 + 0.1 * v);
      }
    }
    // champ de vision un peu plus large au sprint
    const rig = g.rig;
    const T = BASE_TUNING;
    // projeté en l'air : le vent hurle, secoue l'image et la manette, et file en traînées derrière le corps
    const vole = moving && L.state === 'TRIP' && L.projete ? Math.min(1, Math.hypot(speed, L.vy) / 26) : 0;
    // (chute libre et scène de l'oiseau : AirRide.js, vent)
    g.audio?.souffleVol(Math.max(vole, g.airRide?.vent || 0));
    if (rig) {
      if (vole) rig.cadre = 'envol';
      else if (moving && g.golem?.revers && !g.golem.revers.touche && Math.hypot(g.golem.objet.position.x - P.x, g.golem.objet.position.z - P.z) < 18) rig.cadre = 'menace';
    }
    if (vole) {
      if (this.shakeOn) rig?.souffler?.(vole);
      this.volR -= dt;
      if (this.volR <= 0) {
        this.volR = 0.09;
        this.rumble(0.25 * vole, 0.7 * vole * (0.6 + 0.4 * Math.random()), 110);
      }
      this.volT -= dt;
      while (this.volT <= 0) {
        this.volT += 0.016;
        const r = () => (Math.random() - 0.5) * 1.6;
        const o = { vx: -fx * speed * 0.3 + r() * 2, vz: -fz * speed * 0.3 + r() * 2, vy: -L.vy * 0.25 + r(), drag: 1.5 };
        const x = P.x + r();
        const y = P.y + 0.7 + r();
        const z = P.z + r();
        if (Math.random() < 0.65) this.foam(x, y, z, { ...o, size: 0.05 + Math.random() * 0.05, life: 0.35 + Math.random() * 0.25, grow: 0.06 });
        else this.dust(x, y, z, { ...o, size: 0.16 + Math.random() * 0.14, life: 0.5 + Math.random() * 0.3, grow: 0.7 });
      }
    }
    if (rig) rig.fovKick = vole ? 16 * vole : g.airRide?.champ ? g.airRide.champ : moving && L.state === 'SPRINT' ? 6 * Math.min(1, Math.max(0, (speed - T.run) / (T.sprint - T.run))) : 0;
  }
}
