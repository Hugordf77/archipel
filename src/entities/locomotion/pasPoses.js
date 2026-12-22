// Pieds posés pendant la marche et la course (22/12/2026). Après la pose des os, chaque pied qui arrive au sol est planté
// là où il tombe : il ne glisse ni ne tourne plus jusqu'à son départ, même quand le corps accélère, freine, penche ou
// tourne au-dessus de lui. En l'air, il rejoint en douceur la foulée de pose.js. Le reste suit : la jambe se plie en
// conséquence, le bassin descend juste assez pour que le pied d'appui tienne, la semelle épouse la pente.
// Les pieds sont calculés dans le plan de la foulée, sans l'inclinaison du virage : le corps penche, les pieds restent
// au sol, presque sous la ligne du corps, comme un coureur en courbe.
import * as THREE from 'three';
import { GABARIT } from '../../models/personnage/gabarit.js';
import { REST, B } from '../../models/personnage/commun.js';
import { hipInBody, solveLeg, LEG_LENGTH } from './rig.js';
import { cheville, partAppui, POINTE, TALON, CHEVILLE } from './course.js';
import { strideLength, appuiMarche, RUN_BLEND, SPRINT_BLEND } from './pose.js';

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const doux = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const tour = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export const PAS = {
  voieMarche: Math.abs(REST[B.FOOT_R][0]) * 0.8, // m : écart du pied à l'axe, en marche…
  voieCourse: Math.abs(REST[B.FOOT_R][0]) * 0.55, // … et en course (les pas se rapprochent d'une ligne)
  croise: 0.03, // m : en virage serré, les deux pieds se posent vers l'intérieur
  entree: 16, // 1/s : prise des jambes par les pieds posés, et retour à l'animation…
  deroule: 0.14, // s : au départ arrêté, temps pour que les pieds prennent leur inclinaison
  range: 0.24, // s : à l'arrêt, chaque pied fait un petit pas pour revenir sous sa hanche (puis repos.js le tient)
  rangeLeve: 0.035, // m : hauteur de ce petit pas
  tendue: 0.935, // part de la longueur de jambe qu'un appui peut prendre : jamais tout à fait tendue
  baisseMax: 0.17, // m : le bassin ne descend pas plus
  lache: 0.85, // part de l'appui où le pied est rendu à la foulée : il finit de pousser en se levant
  retour: 0.62, // part du vol où le pied a rejoint la foulée
  talonMax: 1.05, // rad : talon levé au plus pour qu'un pied resté derrière tienne
  capMax: 0.45, // rad : pied tourné vers la sortie du virage à la pose
};
// familles de pose où les pieds se plantent
const FAMILLES = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'ROLL_RECOVER', 'LAND', 'SKID', 'PIVOT']);
// Dérapage : pieds de part et d'autre du corps dans le sens de la glissade (m devant la racine), en travers comme lui ;
// celui de devant freine puis sert d'appui au demi-tour
export const DERAPE = { devant: 0.24, derriere: -0.17, voie: 0.06, pas: 0.13 };

// place d'un pied debout, sous sa hanche (m ; sans la pose de repos, qui a les siennes)
const place = (k) => ({ lx: k * Math.abs(REST[B.FOOT_R][0]), lz: REST[B.FOOT_R][2], lyaw: 0 });
const DEBOUT = { 1: place(1), [-1]: place(-1) };

const _h = new THREE.Vector3();
const nouveau = () => ({ pose: false, vu: false, k: 0, x: 0, z: 0, cap: 0, dx: 0, dz: 0, dcap: 0, u: 0, but: new THREE.Vector3(), inc: 0, lcap: 0, roulis: 0, pente: 0, y: 0, ey: 0, eyV: 0, etait: null, talon: 0, court: false, de: null, gt: 0 });

// hauteur de la cheville au-dessus du sol pour une semelle inclinée de inc (> 0 : sur la pointe, < 0 : sur le talon)
export const hauteurCheville = (inc) => CHEVILLE * Math.cos(inc) + (inc > 0 ? POINTE : TALON) * Math.sin(Math.abs(inc));
// et de combien elle avance depuis sa place à plat, la pointe (ou le talon) restant en place
export const avanceCheville = (inc) => (inc > 0 ? POINTE * (1 - Math.cos(inc)) : -TALON * (1 - Math.cos(inc))) + CHEVILLE * Math.sin(inc);

// Jambe presque tendue : extension adoucie (près de la longueur entière, le genou claquerait)
// (raide : 1 au départ arrêté, jambes encore droites, puis 0)
function souple(rig, k, but, raide = 0) {
  hipInBody(rig, k, _h);
  const d = but.distanceTo(_h);
  const d1 = LEG_LENGTH * (0.94 + 0.0592 * raide);
  if (d <= d1) return;
  const d2 = LEG_LENGTH * (0.992 + 0.0078 * raide);
  but.sub(_h).multiplyScalar((d1 + (d2 - d1) * (1 - Math.exp((d1 - d) / (d2 - d1)))) / d).add(_h);
}

const _a = { x: 0, y: 0, z: 0 };
// cheville d'un pied dont la place à plat est (x, z), tourné de cap, sur un sol de hauteur sol et de pente σ (> 0 : monte
// devant), incliné de inc par rapport à ce sol, à y au-dessus
function chevilleSur(x, z, cap, sol, sigma, inc, y) {
  const av = avanceCheville(inc);
  const f = av * Math.cos(sigma) - y * Math.sin(sigma);
  _a.x = x + f * Math.sin(cap);
  _a.z = z + f * Math.cos(cap);
  _a.y = sol + av * Math.sin(sigma) + y * Math.cos(sigma);
  return _a;
}

export class PasPoses {
  constructor(rig) {
    this.rig = rig;
    this.w = 0;
    this.baisse = 0;
    this[1] = nouveau();
    this[-1] = nouveau();
    this.repos = null; // pose de repos (repos.js) : elle sait où les pieds tiennent debout
    this.dernier = null;
    this.actif = false;
    this.arrete = false; // debout et immobile à l'image d'avant
    this.part = false; // départ arrêté en cours
    this.haut = 0; // hauteur des hanches debout
    this.tr = 0; // s : depuis que les pieds se rangent
    this.td = 1; // s : depuis le départ arrêté
  }

  debout(k) {
    return (this.repos?.pieds || DEBOUT)[k];
  }

  lacher() {
    this.w = 0;
    this.baisse = 0;
    this.tr = 0;
    this.actif = false;
    for (const k of [1, -1]) {
      this[k].pose = this[k].vu = false;
      this[k].etait = null;
    }
  }

  // Un pied en dérapage : il glisse avec le corps, à plat, en travers. Celui de devant (du côté opposé au demi-tour) est
  // planté là où la glissade finit : le demi-tour se fait dessus.
  deraper(f, k, L, psi, x, z, dt, pos, cap, c, s, h) {
    const D = DERAPE;
    const devant = L.stopOnly ? k < 0 : k === -L.sens;
    if (!f.glisse) {
      // depuis la foulée : là où le pied se trouve
      const gx = f.pose ? c * (f.x - pos.x) - s * (f.z - pos.z) : x + f.dx * f.k;
      const gz = f.pose ? s * (f.x - pos.x) + c * (f.z - pos.z) : z + f.dz * f.k;
      f.de = [gx, gz, f.lcap, Math.max(0, f.y - hauteurCheville(f.inc)), f.inc, f.roulis];
      f.glisse = true;
      f.gt = 0;
    }
    f.gt += dt;
    const e = doux(0, D.pas, f.gt);
    const vers = (i, b) => f.de[i] + (b - f.de[i]) * e;
    f.gx = vers(0, L.stopOnly ? k * D.voie * 1.3 : k * D.voie * Math.cos(psi));
    f.gz = vers(1, devant ? D.devant : D.derriere);
    f.gcap = vers(2, L.stopOnly ? -k * 0.12 : psi * (devant ? 0.95 : 0.7));
    f.gy = vers(3, 0);
    f.ginc = vers(4, L.stopOnly && devant ? -0.22 : devant ? 0 : 0.3);
    f.roulis = vers(5, 0);
    const sol = h(f.gx, f.gz);
    f.inc = f.ginc;
    f.lcap = f.gcap;
    f.pente = 0;
    f.y = f.gy + hauteurCheville(f.ginc);
    f.etait = true;
    f.ey = f.talon = 0;
    const av = avanceCheville(f.inc);
    f.but.set(f.gx + av * Math.sin(f.gcap), f.gy + hauteurCheville(f.inc) + sol - this.rig.spin.position.y, f.gz + av * Math.cos(f.gcap));
    // planté dès la fin du dérapage (l'autre pied, libre, repart de là)
    f.pose = devant && !L.stopOnly;
    f.x = pos.x + c * f.gx + s * f.gz;
    f.z = pos.z - s * f.gx + c * f.gz;
    f.cap = cap + f.gcap;
    f.k = devant ? 0 : 1;
    f.dx = f.gx - x;
    f.dz = f.gz - z;
    f.dcap = 0;
  }

  // Fin de course : chaque pied quitte l'endroit où il s'est arrêté et se pose sous sa hanche, l'un après l'autre
  ranger(dt, pos, cap, j, L) {
    const { rig } = this;
    const c = Math.cos(cap);
    const s = Math.sin(cap);
    if (!this.tr) {
      for (const k of [1, -1]) {
        const f = this[k];
        const X = f.x - pos.x;
        const Z = f.z - pos.z;
        // (un pied encore en l'air part de sa dernière cible)
        f.de = [f.pose ? c * X - s * Z : f.but.x, f.pose ? s * X + c * Z : f.but.z - avanceCheville(f.inc), f.pose ? tour(f.cap - cap) : f.lcap, f.inc, Math.max(0, f.y - hauteurCheville(f.inc))];
      }
      // le plus éloigné part le premier
      this.tot = Math.hypot(this[1].de[0], this[1].de[1]) > Math.hypot(this[-1].de[0], this[-1].de[1]) ? 1 : -1;
    }
    this.tr += dt;
    const h = (x, z) => (L.sol ? borne(L.sol(pos.x + c * x + s * z, pos.z - s * x + c * z), -0.6, 0.6) : 0);
    this.baisse *= Math.exp(-12 * dt);
    rig.body.position.y -= this.baisse;
    const max = LEG_LENGTH * 0.99;
    let manque = 0;
    let fini = true;
    for (const k of [1, -1]) {
      const f = this[k];
      const t = borne((this.tr - (k === this.tot ? 0 : PAS.range * 0.55)) / PAS.range, 0, 1);
      if (t < 1) fini = false;
      const e = doux(0, 1, t);
      const [x0, z0, cap0, inc0, y0] = f.de;
      const o = this.debout(k);
      const x = x0 + (o.lx - x0) * e;
      const z = z0 + (o.lz - z0) * e;
      const loin = Math.min(1, Math.hypot(x0 - o.lx, z0 - o.lz) / 0.12);
      f.lx = x;
      f.lz = z;
      f.lyaw = f.lcap = cap0 + (o.lyaw - cap0) * e;
      f.inc = inc0 * (1 - e);
      f.roulis = 0;
      f.y = hauteurCheville(f.inc) + y0 * (1 - e) + PAS.rangeLeve * loin * Math.sin(Math.PI * t);
      f.pente = L.sol ? -Math.atan(borne((h(x, z + 0.1) - h(x, z - 0.1)) / 0.2, -0.8, 0.8)) : 0;
      const q = chevilleSur(x, z, f.lcap, h(x, z), -f.pente, f.inc, f.y);
      f.but.set(q.x, q.y - rig.spin.position.y, q.z);
      hipInBody(rig, k, _h);
      const d = Math.min(Math.hypot(f.but.x - _h.x, f.but.z - _h.z), max * 0.98);
      manque = Math.max(manque, _h.y - f.but.y - Math.sqrt(max * max - d * d));
      f.pose = f.vu = false;
      f.etait = null;
      f.dx = f.dz = f.dcap = f.k = 0;
      f.ey = f.talon = 0;
    }
    rig.body.position.y -= borne(manque, 0, PAS.baisseMax);
    const hanches = rig.bones[B.HIPS].rotation.y;
    for (const k of [1, -1]) {
      const f = this[k];
      solveLeg(rig, k, f.but, f.lcap * 0.6 + hanches * 0.3, f.lcap, f.inc + f.pente, this.w, 0);
    }
    this.haut = rig.body.position.y;
    this.arrete = true;
    if (fini) this.lacher();
  }

  // Après applyJoints. L : instantané du moteur ; pos, cap : racine telle que rendue ; j : articulations appliquées ;
  // V : virage (virage.js). Ne fait rien à l'arrêt, en l'air, à la nage ni pendant les gestes.
  os(dt, loco, pos, cap, j, V = null) {
    // sans instantané (nage, bateau, vol, monture) : les pieds se décollent en fondu, sur le dernier connu
    const L = loco || (this.actif ? this.dernier : null);
    this.dernier = L;
    const v = L ? Math.hypot(L.v, L.vLat) : 0;
    const libre = !!loco && L.grounded && !L.swim && !L.trunk && !L.mur && FAMILLES.has(L.state) && !(L.state === 'LAND' && L.landHeavy);
    const tourneSurPlace = !!L && (L.state === 'SKID' || L.state === 'PIVOT');
    const but = !libre ? 0 : tourneSurPlace || v > 0.08 ? 1 : 0;
    // départ arrêté : les deux pieds sont déjà au sol, sous les hanches ; l'un pousse, l'autre part
    this.td += dt;
    const debout = libre && (!this.actif || this.tr > 0) && but === 1 && !tourneSurPlace && L.state !== 'LAND' && this.arrete;
    if (debout) {
      const c = Math.cos(cap);
      const s = Math.sin(cap);
      for (const k of [1, -1]) {
        const f = this[k];
        // (relancé pendant qu'ils se rangeaient : de là où ils en étaient)
        const { lx: x, lz: z, lyaw } = this.tr ? f : this.debout(k);
        Object.assign(f, { pose: true, vu: true, u: 0, k: 0, x: pos.x + c * x + s * z, z: pos.z - s * x + c * z, cap: cap + lyaw, y: this.tr ? f.y : CHEVILLE, etait: true, ey: 0, eyV: 0, talon: 0, inc: 0 });
      }
      this.td = 0;
      this.w = 1;
      this.part = true;
      // (les hanches descendent d'où elles étaient : les genoux ne plient pas d'un coup)
    }
    if (this.td >= PAS.deroule || but === 0) this.part = false;
    this.arrete = !!loco && L.grounded && L.state === 'IDLE' && v < 0.08;
    if (this.arrete && !this.actif) this.haut = this.rig.body.position.y;
    // arrêt : les pieds gardent la jambe le temps de se ranger
    if (libre && but === 0 && this.actif && this.w > 0.5 && L.state === 'IDLE') {
      this.ranger(dt, pos, cap, j, L);
      return;
    }
    this.tr = 0;
    const taux = but < this.w ? PAS.entree * 1.6 : PAS.entree;
    this.w += (but - this.w) * (1 - Math.exp(-taux * dt));
    if (this.w < 0.002 && but === 0) {
      if (this.actif) this.lacher();
      return;
    }
    if (!libre) {
      // le geste suivant prend les jambes : les pieds se décollent, sans autre calcul que le fondu
      this[1].pose = this[-1].pose = false;
    }
    this.actif = true;
    const w = this.w;
    const r = doux(RUN_BLEND[0], RUN_BLEND[1], v);
    const sp = doux(SPRINT_BLEND[0], SPRINT_BLEND[1], v);
    const D = appuiMarche(v) + (partAppui(sp) - appuiMarche(v)) * r;
    const serre = V?.serre || 0;
    const devers = -j.bodyRoll;
    const sens = Math.sign(devers);
    const foulee = L.stride || strideLength(v);
    const tAppui = Math.min(0.4, (2 * foulee * D) / Math.max(v, 0.5)); // s : durée d'un appui
    const tourne = borne((L.omega || 0) * tAppui * 0.5, -PAS.capMax, PAS.capMax);
    const c = Math.cos(cap);
    const s = Math.sin(cap);
    const cb = Math.cos(devers);
    const sb = Math.sin(devers);
    const voie = PAS.voieMarche + (PAS.voieCourse - PAS.voieMarche) * r;
    const h = (x, z) => (L.sol ? borne(L.sol(pos.x + c * x + s * z, pos.z - s * x + c * z), -0.6, 0.6) : 0);
    const { rig } = this;
    const raide = 1 - doux(0, PAS.deroule, this.td);
    const max = LEG_LENGTH * (PAS.tendue + (0.9995 - PAS.tendue) * raide);
    const psi = j.bodyYaw || 0;
    const cp = Math.cos(psi);
    const sp2 = Math.sin(psi);
    let baisse = 0;
    for (const k of [1, -1]) {
      const f = this[k];
      let u = (L.phase || 0) / (2 * Math.PI) + (k > 0 ? 0.5 : 0);
      u -= Math.floor(u);
      // foulée animée, vue de côté : place et inclinaison du pied, corps non penché dans le virage
      const a = cheville(j, k > 0 ? 'R' : 'L');
      const plat = a.z - avanceCheville(a.inc);
      let x = k * voie + sens * PAS.croise * serre + 0.5 * (L.aLat || 0) * (tAppui * 0.5) ** 2 * (u < D ? 1 : doux(0.6, 1, (u - D) / (1 - D)));
      let z = plat;
      if (L.state === 'SKID') {
        this.deraper(f, k, L, psi, x, z, dt, pos, cap, c, s, h);
        hipInBody(rig, k, _h);
        const d = Math.min(Math.hypot(f.but.x - _h.x, f.but.z - _h.z), max * 0.98);
        baisse = Math.max(baisse, _h.y - f.but.y - Math.sqrt(max * max - d * d));
        f.u = u;
        continue;
      }
      let lcap = tourne * (u < D ? 1 : doux(0.3, 0.95, (u - D) / (1 - D))) - k * 0.06;
      const debut = u < D && (f.u >= D || f.u > u + 0.5 || !f.vu);
      f.vu = true;
      f.glisse = false;
      if (psi) {
        // corps tourné sur ses appuis : la foulée tourne avec lui
        [x, z] = [x * cp + z * sp2, z * cp - x * sp2];
        lcap += psi;
      }
      if (libre && !f.pose && debut && L.state !== 'PIVOT') {
        f.pose = true;
        // l'écart qui restait du pas précédent est gardé : le pied se pose là où on le voit
        const lx = x + f.dx * f.k;
        const lz = z + f.dz * f.k;
        f.x = pos.x + c * lx + s * lz;
        f.z = pos.z - s * lx + c * lz;
        f.cap = cap + lcap + f.dcap * f.k;
      }
      // arrêt : le pied encore en l'air se pose où il est, et les deux restent plantés (repos.js prend la suite)
      const finit = L.state !== 'PIVOT' && v < 1 && (L.aLong || 0) < -2;
      if (libre && finit && !f.pose && f.y < hauteurCheville(f.inc) + 0.05) {
        const lx = x + f.dx * f.k;
        const lz = z + f.dz * f.k;
        f.pose = true;
        f.x = pos.x + c * lx + s * lz;
        f.z = pos.z - s * lx + c * lz;
        f.cap = cap + lcap + f.dcap * f.k;
      }
      f.k = 0;
      if (!f.pose) f.court = false;
      if (f.pose) {
        const X = f.x - pos.x;
        const Z = f.z - pos.z;
        const px = c * X - s * Z;
        const pz = s * X + c * Z;
        const pcap = tour(f.cap - cap);
        // départ : la fin de l'appui, ou un pied laissé trop loin (arrêt net, choc, téléportation)
        // (court : la jambe n'atteint plus ce pied, même sur la pointe)
        const loin = Math.hypot(px - x, pz) > 0.62;
        if ((u >= D * PAS.lache && L.state !== 'PIVOT' && !finit) || loin || f.court) {
          f.pose = false;
          f.dx = px - x;
          f.dz = loin ? 0 : pz - z;
          if (loin) f.dx = 0;
          f.dcap = loin ? 0 : tour(pcap - lcap);
          f.k = 1;
        }
        x = px;
        z = pz;
        lcap = pcap;
      } else {
        // en l'air : l'écart laissé par l'appui s'efface, et le pied rejoint la foulée
        const vol = borne((u - D) / (1 - D), 0, 1);
        f.k = 1 - doux(0, PAS.retour, vol);
        x += f.dx * f.k;
        z += f.dz * f.k;
        lcap += f.dcap * f.k;
      }
      f.u = u;
      // relief : hauteur et pente sous le pied
      const sol = h(x, z);
      const pente = L.sol ? -Math.atan(borne((h(x, z + 0.1) - h(x, z - 0.1)) / 0.2, -0.8, 0.8)) : 0;
      const sigma = -pente;
      // au départ arrêté, la semelle quitte le sol à plat peu à peu
      let inc = this.td < PAS.deroule ? a.inc * doux(0, PAS.deroule, this.td) : a.inc;
      const inc0 = inc;
      if (f.pose && z < 0) {
        // resté loin derrière, le pied lève le talon juste assez pour que la jambe l'atteigne
        hipInBody(rig, k, _h);
        const manque = (i) => {
          const q = chevilleSur(x, z, lcap, sol, sigma, i, hauteurCheville(i));
          return Math.hypot(q.x - _h.x, q.y - rig.spin.position.y - _h.y, q.z - _h.z) - max;
        };
        if (manque(inc) > 0) {
          let bas = inc;
          let haut = Math.max(inc, inc + (PAS.talonMax - inc) * doux(0.04, 0.3, -z));
          for (let i = 0; i < 6; i++) {
            const mi = (bas + haut) / 2;
            if (manque(mi) > 0) bas = mi;
            else haut = mi;
          }
          inc = haut;
          f.court = L.state !== 'PIVOT' && manque(haut) > 0.035;
        }
        f.talon = inc - inc0;
      } else {
        f.talon *= Math.exp(-14 * dt);
        inc += f.talon;
      }
      f.inc = inc;
      f.pente = pente;
      // en l'air, la semelle garde un jour sous elle, plus grand dans une pente où le sol monte vers le pied ; elle
      // rejoint le sol juste à la pose
      const vol = borne((u - D) / (1 - D), 0, 1);
      const jour = (0.045 + 0.12 * Math.min(1, Math.abs(pente) * 1.4)) * Math.sin(Math.PI * vol) + (L.state === 'PIVOT' ? 0.11 * Math.sin(Math.PI * borne(L.t / 0.16, 0, 1)) : 0);
      const y0 = hauteurCheville(inc) + (f.pose ? 0 : jour);
      let y = f.pose ? y0 : Math.max(a.y, y0);
      if (!f.pose && libre) y += (y0 - y) * doux(0.84, 1, vol);
      // un pied levé penche avec le corps, un pied au sol pas du tout
      const leve = doux(CHEVILLE * 1.3, CHEVILLE + 0.24, y) * (f.pose ? 0 : 1);
      f.roulis = -devers * leve;
      // la hauteur ne saute ni à la pose ni au départ
      if (f.pose !== f.etait) {
        f.ey = f.etait === null ? 0 : borne(f.y - y, -0.12, 0.12);
        f.eyV = 0;
      }
      f.etait = f.pose;
      // (ressort amorti : l'écart part sans vitesse, le genou ne claque pas au décollage)
      const we = f.pose ? 80 : 62;
      const ve = f.eyV + we * f.ey;
      const am = Math.exp(-we * dt);
      f.ey = (f.ey + ve * dt) * am;
      f.eyV = (f.eyV - we * ve * dt) * am;
      y += f.ey;
      f.y = y;
      f.lcap = lcap;
      const xr = x * cb + y * sb;
      const yr = Math.max(y * cb - x * sb, y0);
      const q = chevilleSur(x + (xr - x) * leve, z, lcap, sol, sigma, inc, y + (yr - y) * leve);
      f.but.set(q.x, q.y - rig.spin.position.y, q.z);
      // le bassin descend si la jambe d'appui n'atteint pas le sol
      if (f.pose) {
        hipInBody(rig, k, _h);
        const d = Math.min(Math.hypot(f.but.x - _h.x, f.but.z - _h.z), max * 0.98);
        baisse = Math.max(baisse, _h.y - f.but.y - Math.sqrt(max * max - d * d));
      }
    }
    // (vite vers le bas, plus lentement vers le haut : pas de soubresaut à chaque envol)
    baisse = borne(baisse, 0, PAS.baisseMax);
    if (this.part) {
      const y = rig.body.position.y;
      this.baisse = y - (this.haut + (y - baisse - this.haut) * doux(0, PAS.deroule, this.td));
    } else this.baisse += (baisse - this.baisse) * (1 - Math.exp(-(baisse > this.baisse ? 40 : 7) * dt));
    rig.body.position.y -= this.baisse * w;
    const hanches = rig.bones[B.HIPS].rotation.y;
    for (const k of [1, -1]) {
      const f = this[k];
      souple(rig, k, f.but, raide);
      solveLeg(rig, k, f.but, f.lcap * 0.6 + hanches * 0.3, f.lcap, f.inc + f.pente, w, f.roulis);
    }
  }
}
