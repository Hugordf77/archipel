// Retours de la locomotion : sons, bouffées (poussière, écume, souffle, sueur), vibrations
// de la manette et caméra (champ de vision au sprint, secousses), à partir des événements
// du moteur (player.events) et de son état continu (player.loco).
import { ORIGIN } from '../../core/globals.js';
import { bodyBank } from './pose.js';
import { BASE_TUNING } from './tuning.js';

// seuils rapportés aux allures réglées (valeurs d'origine à 5,4 m/s de course)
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
        this.rumble(fort ? 0.16 : 0.06, fort ? 0.3 : 0.2, fort ? 80 : 50);
        return;
      }
      case 'slash':
        // le pied qui pousse soulève un peu de poussière
        this.dust(e.x - fx * 0.2, e.y + 0.04, e.z - fz * 0.2, { size: 0.1, vx: -fx * 0.7, vz: -fz * 0.7, vy: 0.25, life: 0.4 });
        return;
      case 'leapOff':
        audio?.jumpSound(false);
        this.ring(e, 4, 1, 0.13);
        return;
      case 'slam': {
        // la lame frappe le sol devant les pieds : seul retour franc de l'épée sans cible
        const c = { ...e, x: e.x + fx * 0.62, z: e.z + fz * 0.62 };
        const eau = g.player.loco.surface === 'shallow';
        audio?.impactEpee(g.player.loco.surface);
        this.ring(c, 11, 2.3, 0.2, eau);
        for (let i = 0; i < 4; i++) {
          const o = { vx: fx * (0.4 + i * 0.35) + (Math.random() - 0.5), vz: fz * (0.4 + i * 0.35) + (Math.random() - 0.5), vy: 1.5, grav: 4.5, size: 0.13, life: 0.5, grow: 0.22 };
          if (eau) this.foam(c.x, e.y + 0.06, c.z, o);
          else this.dust(c.x, e.y + 0.06, c.z, o);
        }
        this.rumble(0.75, 0.45, 130);
        this.shake(0.09);
        return;
      }
      case 'dodge':
        audio?.esquive(false);
        this.rumble(0.08, 0.22, 50);
        for (let i = 0; i < 3; i++) this.dust(e.x, e.y + 0.04, e.z, { size: 0.13, vx: -fz * e.side * (1 + i * 0.5), vz: fx * e.side * (1 + i * 0.5), vy: 0.3, life: 0.45 });
        return;
      case 'flip':
        audio?.esquive(true);
        this.rumble(0.1, 0.25, 60);
        this.ring({ ...e, x: e.x + fx * 0.1, z: e.z + fz * 0.1 }, 5, 1.1, 0.14);
        return;
      case 'dodgeLand':
        audio?.land(e.salto ? 5 : 2.5, g.player.loco.surface);
        this.rumble(e.salto ? 0.3 : 0.15, e.salto ? 0.25 : 0.12, e.salto ? 80 : 45);
        this.ring(e, e.salto ? 7 : 4, e.salto ? 1.3 : 0.9, e.salto ? 0.17 : 0.13, g.player.loco.surface === 'shallow');
        return;
      default:
    }
  }

  // un coup d'épée porte (point de contact [x, y, z] absolu) : choc, étincelles claires, petite secousse
  touche(p, coup) {
    this.game.audio?.toucheEpee?.(coup);
    this.rumble(coup >= 4 ? 0.7 : 0.45, 0.4, coup >= 4 ? 110 : 80);
    this.shake(coup >= 4 ? 0.08 : 0.05);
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
    if (rig) rig.fovKick = moving && L.state === 'SPRINT' ? 6 * Math.min(1, Math.max(0, (speed - T.run) / (T.sprint - T.run))) : 0;
  }
}
