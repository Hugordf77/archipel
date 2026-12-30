// Simulateur de duels, sans image ni hasard caché : le vrai buffle (os, lame, cerveau) contre un joueur artificiel qui passe par
// le vrai moteur du personnage (locomotion/motor.js). Mêmes règles que le jeu (app/Game.js, majBuffle), graine fixe.
// Les joueurs ne voient que ce qui se voit, avec un retard humain, et leurs appuis sont imprécis.
import fs from 'node:fs';
import path from 'node:path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Buffle } from '../../src/entities/buffle/Buffle.js';
import { BUFFLE } from '../../src/entities/buffle/cerveau.js';
import { TIRS } from '../../src/entities/buffle/tirs.js';
import { TECHNIQUES, menaceDe } from '../../src/entities/buffle/gestes.js';
import { A_TERRE, etatVisible, forceDuCoup, renverse, repousser } from '../../src/entities/combat/adversaire.js';
import { graine, preparer } from '../../src/entities/combat/decision.js';
import { chocEpee } from '../../src/entities/combat/choc.js';
import { coupN, createMotor, freezeMotor, poidsDe, projeterMotor, toucherMotor, stepMotor, wrapAngle } from '../../src/entities/locomotion/motor.js';

const GLB = path.resolve('public/modeles/buffle.glb');
export const DT = 1 / 60;
export const VIE_JOUEUR = 10; // demi-cœurs (gameplay/Vie.js)
const ALLONGE_EPEE = 1.95; // m : du joueur au centre du buffle, lame et corps compris

// le modèle sans ses images : seule la forme compte ici
export async function modele() {
  const b = fs.readFileSync(GLB);
  const l = b.readUInt32LE(12);
  const j = JSON.parse(b.toString('utf8', 20, 20 + l));
  delete j.images;
  delete j.textures;
  delete j.samplers;
  j.materials = j.materials.map((m) => ({ name: m.name }));
  let t = Buffer.from(JSON.stringify(j));
  t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 0x20)]);
  const tete = Buffer.alloc(20);
  tete.write('glTF', 0);
  tete.writeUInt32LE(2, 4);
  tete.writeUInt32LE(20 + t.length + b.length - 20 - l, 8);
  tete.writeUInt32LE(t.length, 12);
  tete.write('JSON', 16);
  const f = Buffer.concat([tete, t, b.subarray(20 + l)]);
  return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '');
}

export function nouveauBuffle(gltf) {
  const B = new Buffle();
  B.poser({ x: 0, z: 0, rot: 0, rayon: 5 }, () => 0);
  B.libre = () => true;
  B.installer(gltf);
  return B;
}

export class Duel {
  constructor(buffle, n = 1) {
    this.b = buffle;
    this.hasard = graine(n);
    buffle.poser({ x: 0, z: 0, rot: 0, rayon: 5 }, () => 0);
    buffle.cerveau.hasard = this.hasard;
    buffle.tours = null;
    buffle.evenements.length = 0;
    this.m = createMotor();
    this.env = {
      surface: 'grass', slopeX: 0, slopeZ: 0, ground: () => 0,
      // plaine nue : seul le buffle arrête le joueur
      sweep: (m, dx, dz, r, o) => {
        o.x = m.x + dx;
        o.z = m.z + dz;
        o.hit = false;
        o.frac = 1;
        o.trip = false;
        const ex = o.x - this.b.x;
        const ez = o.z - this.b.z;
        const d = Math.hypot(ex, ez);
        if (!this.b.survole && m.state !== 'PASSE' && this.b.cerveau.etat !== 'charge' && this.b.cerveau.etat !== 'mort' && d < 0.85 && d > 1e-4 && m.y < 2.4) {
          o.x = this.b.x + (ex / d) * 0.85;
          o.z = this.b.z + (ez / d) * 0.85;
          o.hit = true;
        }
        return o;
      },
    };
    this.I = { dirX: 0, dirZ: 0, mag: 0, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, noSkid: false, swim: false, speed: 0, attack: false, guard: false, armed: true };
    this.pv = VIE_JOUEUR;
    this.t = 0;
    this.frappe = -1;
    this.recus = []; // { t, nom, degats, etat }
    this.pares = 0;
    this.portes = [];
    this.suites = []; // techniques jouées, dans l'ordre : { nom, t, retard }
    this.faits = [];
    this._c = { state: '', prev: null };
  }

  placer(x, z) {
    Object.assign(this.m, { x, z, px: x, pz: z, y: 0, py: 0, heading: Math.atan2(this.b.x - x, this.b.z - z) });
    this.m.pHeading = this.m.heading;
    return this;
  }

  get d() {
    return Math.hypot(this.m.x - this.b.x, this.m.z - this.b.z);
  }

  touchable() {
    return this.pv > 0 && !A_TERRE.has(this.m.state);
  }

  // une image : le joueur, son épée, puis le buffle, comme dans Game.js
  pas() {
    const { b, m, I } = this;
    this.t += DT;
    I.menace = b.cerveau.etat === 'geste' && this.d < 7.5 ? menaceDe(b.cerveau.geste) : 0;
    stepMotor(m, I, this.env, DT);
    m.events.length = 0;
    I.jump = I.attack = I.roll = false;
    const J = (this._j ||= { x: 0, y: 0, z: 0 });
    J.x = m.x;
    J.y = m.y + m.hop;
    J.z = m.z;
    b.dessous = m.state === 'PASSE';
    const g0 = b.cerveau.geste;
    // l'épée : la fenêtre de frappe du vrai moteur, l'allonge d'un bras et d'une lame
    const C = m.state === 'SLASH' ? coupN(m.T, m.coup) : null;
    const actif = C ? m.t >= C.elan && m.t <= C.elan + C.frappe : m.state === 'LEAP' && m.tti <= m.T.sautFrappe;
    if (actif && this.frappe !== m.coupId && this.d < ALLONGE_EPEE && Math.abs(wrapAngle(Math.atan2(b.x - m.x, b.z - m.z) - m.heading)) < 0.9 && b.cerveau.etat !== 'mort') {
      this.frappe = m.coupId;
      this.portes.push({ t: this.t, coup: C ? poidsDe(m.coup) : 5, geste: b.cerveau.geste?.nom || b.cerveau.etat });
      const coup = C ? poidsDe(m.coup) : 5;
      freezeMotor(m, chocEpee(coup, b.recevoir({ coup, point: [m.x, 1.2, m.z] })).gel);
    }
    b.update(J, DT, this.touchable(), m.state === 'GUARD' ? { cap: m.heading } : null, etatVisible(m.state), m.invincible);
    const g = b.cerveau.geste;
    if (g && g !== g0) this.suites.push({ nom: g.nom, t: this.t, retard: g.retard, vite: g.vite, rang: b.cerveau.schema.length });
    for (const e of b.evenements.splice(0)) {
      this.faits.push({ t: this.t, type: e.type });
      if (e.type === 'touche') {
        const etat = m.state;
        const nom = b.cerveau.geste?.nom || b.cerveau.etat;
        const debout = !renverse(m, e);
        if (debout) toucherMotor(m, e.dirX, e.dirZ, forceDuCoup(e));
        else {
          projeterMotor(m, e.dirX, e.dirZ, e.vol, e.envol, this.hasard());
          if (!e.lourd) m.projete = 0;
        }
        freezeMotor(m, 0.07);
        this.pv = Math.max(0, this.pv - e.degats);
        this.recus.push({ t: this.t, nom, degats: e.degats, etat, debout, lourd: e.lourd, mt: m.t, rang: b.cerveau.schema.length, avant: this.suites.at(-2)?.nom, gt: b.cerveau.geste?.t ?? 0, d: this.d });
      } else if (e.type === 'pare') {
        this.pares++;
        repousser(m, e.dirX, e.dirZ);
        freezeMotor(m, 0.06);
      }
    }
  }

  // quelque chose de lancé court encore
  get court() {
    return this.b.vol.vif || this.b.tirs.actifs > 0;
  }

  // temps avant que la prochaine chose lancée n'arrive sur le joueur, s'il ne bouge pas
  arrive() {
    const { b, m } = this;
    let t = Infinity;
    for (const o of b.tirs.liste) if (o.vif && !o.touche) t = Math.min(t, b.tirs.arrive(o, m));
    if (b.vol.vif) t = Math.min(t, b.vol.arrive(m, b.x, 1.6, b.z, () => 0));
    // ce qu'il s'apprête à lancer se devine à son élan
    const g = b.cerveau.geste;
    if (g) for (const q of g.tirs) if (!q.parti && q.t - g.t < 0.4) t = Math.min(t, q.t - g.t + Math.max(0, this.d - (q.devant ?? 1.6) - 0.5) / (TIRS[q.forme]?.v ?? 24));
    return t;
  }

  // met le buffle en garde, face au joueur à la distance d (ang : le joueur est ailleurs que devant), et lance une technique
  epreuve(nom, d, ang = 0, options = {}) {
    const { b } = this;
    const C = b.cerveau;
    C.etat = 'combat';
    C.repit = 99;
    this.placer(0, d);
    for (let i = 0; i < 40; i++) this.fige();
    this.placer(Math.sin(ang) * d, Math.cos(ang) * d);
    this.b.tirs.vider();
    this.b.vol.vif = false;
    C.lancer(nom, [], options);
    C.geste.a = C.geste.aFeinte = undefined;
    this.recus.length = this.faits.length = 0;
    this.pares = 0;
    this.t = 0;
    return this;
  }

  fige() {
    this.b.update({ x: this.m.x, y: 0, z: this.m.z }, DT, true, null, 'libre');
    this.b.x = this.b.z = 0;
    this.b.evenements.length = 0;
  }
}

// ---------------------------------------------------------------------------
// Joueurs artificiels. reaction [moyenne, écart] (s) ; justesse (s) : écart type de l'appui ; hate (s) : esquive trop tôt ;
// avide : coups de trop ; apprend : l'erreur fond à force de revoir la même technique
export const JOUEURS = {
  immobile: { rien: true },
  fuyard: { fuit: true },
  hatif: { reaction: [0.3, 0.05], justesse: 0.06, hate: 1, avide: 0.4 },
  garde: { reaction: [0.3, 0.05], garde: true, avide: 0.25 },
  debutant: { reaction: [0.36, 0.08], justesse: 0.17, hate: 0.2, avide: 0.8, apprend: 0.6 },
  expert: { reaction: [0.25, 0.03], justesse: 0.03, hate: 0, avide: 0.02 },
};
// ce qu'un joueur apprend en regardant : à quel instant chaque coup porte vraiment, et de quel côté il est le plus sûr de passer
const PORTE = {};
const SUR = { fauche: 1, revers: -1, moulinet: 1, papillon: 1, sillon: 1, rase: 1, volte: -1, volteD: -1, seisme: -1 };
// instant de la fiche qui tombe à t dans ce geste
function fiche(g, t) {
  let a = 0;
  let b = 6;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (g.instant(m) < t) a = m;
    else b = m;
  }
  return b;
}
export function apprendre(buffle) {
  for (const nom in TECHNIQUES) {
    const T = TECHNIQUES[nom];
    if (!T.actif || T.par === 'tir' || PORTE[nom]) continue;
    const ang = T.arriere ? 3 : T.dos ? (nom === 'volteD' ? -2.4 : 2.4) : 0;
    const lire = (d) => {
      const t = choc(buffle, nom, d, { ang })?.t;
      return t ? fiche(preparer(nom, T, buffle.cerveau.tempo(nom, T)), t) : 0;
    };
    const loin = lire(T.saute && T.portee[0] > 2.5 ? 6 : Math.max(2.4, T.portee[0] + 0.7)) || T.actif[0] + 0.1;
    PORTE[nom] = [lire(1) || loin, loin];
  }
}
// de près, le coup arrive plus tôt
const porte = (nom, d) => PORTE[nom][0] + (PORTE[nom][1] - PORTE[nom][0]) * Math.min(1, Math.max(0, (d - 1) / 1.4));
const SUBIT = new Set(['essouffle', 'rompu', 'chancelle', 'derape', 'cri', 'rage']);

export class Joueur {
  constructor(profil, duel, memoire = {}) {
    this.p = profil;
    this.duel = duel;
    this.memoire = memoire; // techniques déjà vues : { nom: nombre }
    this.vu = null;
    this.cote = 1;
    this.lien = 0;
  }

  gauss() {
    const h = this.duel.hasard;
    return (h() + h() + h() + h() - 2) * 1.73;
  }

  agir() {
    const { duel: D, p } = this;
    const { m, b, I } = D;
    I.mag = 0;
    I.guard = false;
    I.sprint = false;
    if (p.rien || A_TERRE.has(m.state)) return;
    const vers = Math.atan2(b.x - m.x, b.z - m.z);
    const d = D.d;
    const aller = (cap, mag = 1) => {
      I.dirX = Math.sin(cap);
      I.dirZ = Math.cos(cap);
      I.mag = mag;
    };
    if (p.fuit) {
      aller(vers + Math.PI);
      return;
    }
    const C = b.cerveau;
    const g = C.geste;
    // un nouveau coup : il le reconnaît après son temps de réaction, et choisit quand appuyer
    if (g !== this.vu) {
      this.vu = g;
      this.fait = false;
      this.depuis = D.t;
      if (g) {
        const n = (this.memoire[g.nom] = (this.memoire[g.nom] || 0) + 1);
        const k = 1 / (1 + (p.apprend || 0) * (n - 1));
        // revoir un coup, c'est aussi le reconnaître plus vite, jusqu'au temps de réaction d'un bon joueur
        this.reaction = Math.max(0.18, 0.25 + (p.reaction[0] - 0.25 + this.gauss() * p.reaction[1]) * Math.sqrt(k));
        this.erreur = this.gauss() * (p.justesse || 0) * k - (p.hate || 0) * k;
        this.avide = D.hasard() < (p.avide || 0) * k;
        this.cote = SUR[g.nom] && D.hasard() < 1 - k * (p.apprend ? 1 : 0) ? SUR[g.nom] : D.hasard() < 0.5 ? 1 : -1;
      }
    }
    const su = g && D.t - this.depuis > this.reaction;
    const libre = m.state !== 'DODGE' && m.state !== 'FLIP' && m.state !== 'SLASH';
    const face = Math.abs(wrapAngle(vers - m.heading)) < 0.5;
    const esquive = () => {
      I.guard = true;
      aller(m.heading + (this.cote * Math.PI) / 2);
      I.jump = true;
      this.fait = true;
    };

    // l'onde du séisme : on la saute
    if (b.onde && !b.onde.touche) {
      const arrive = (Math.hypot(m.x - b.onde.x, m.z - b.onde.z) - b.onde.r) / 8;
      if (arrive > 0 && arrive < 0.24 + this.erreur && !this.saute && m.grounded) {
        I.jump = true;
        this.saute = true;
        return;
      }
      if (this.saute) return;
    } else this.saute = false;

    // la charge : pas de côté quand il est tout près
    if (C.etat === 'charge') {
      const t = (d - 1.6) / BUFFLE.charge;
      if (!this.charge && t < 0.2 + Math.max(-0.1, -this.erreur || 0) && libre) {
        esquive();
        this.charge = true;
      } else if (p.garde) I.guard = true;
      else if (!face) aller(vers, 0.3);
      return;
    }
    this.charge = false;

    // ce qu'il a lancé : on l'esquive quand cela arrive, une fois par passage
    if (D.court || (su && g.tirs.some((q) => !q.parti && q.t - g.t < 0.4))) {
      const quand = D.arrive();
      if (quand > 0.6) this.pare = false;
      if (quand < 0.17 + (this.erreur || 0) && !this.pare && libre) {
        this.pare = true;
        if (p.garde) I.guard = true;
        else esquive();
        return;
      }
      if (quand < 0.6) {
        if (!face) aller(vers, 0.4);
        else I.guard = true;
        if (!this.avide) return;
      }
    } else this.pare = false;

    const G = g?.actif && g.G.par !== 'tir' ? g : null;
    if (G && su && G.t < G.actif[1]) {
      if (p.garde && G.G.garde === 'arrete') {
        I.guard = true;
        return;
      }
      // instant du choc tel qu'il le prévoit : l'élan retenu ne se devine qu'une fois vu
      const retenu = G.retard && G.t - this.reaction * 0.7 > (G.instant(G.G.tenu) || 0) ? G.retard : 0;
      const quand = G.instant(porte(G.nom, d)) - (G.retard - retenu);
      const reste = quand - G.t + this.erreur;
      if (!this.fait && reste < 0.17 && libre && !(G.nom === 'seisme' && d > 3.6) && (d < G.G.portee[1] + 1.6 || G.G.saute)) {
        if (!face && Math.abs(wrapAngle(vers - m.heading)) > 2.2) this.fait = false;
        esquive();
        return;
      }
      // prêt, face à lui
      if (!face) aller(vers, 0.4);
      else I.guard = true;
      // pris au milieu d'un coup : trop tard
      if (!this.avide) return;
    }

    // ouverture : le coup est passé et il ne l'a pas enchaîné, ou il subit
    const fini = g && su && ((G && G.t > Math.max(G.actif[1], (G.a ?? 0) + 0.12)) || (SUBIT.has(g.nom) && g.nom !== 'cri'));
    const reste = g ? g.fin - g.t : 0;
    const ose = fini && (reste > 0.3 || this.avide);
    const creux = !g && C.etat === 'combat' && C.repit > 0.35 && D.hasard() < 0.6; // entre deux séquences
    if (ose || this.avide || creux) {
      if (d > 1.7) aller(vers);
      else {
        aller(vers, face ? 0 : 0.5);
        // il compte ses coups : pas plus que l'ouverture n'en permet
        const place = ose ? reste > 0.32 || this.avide : m.state !== 'SLASH' || this.avide;
        if (place) I.attack = true;
      }
      return;
    }
    if (p.garde && d < 5) {
      if (!face) aller(vers, 0.4);
      else I.guard = true;
      return;
    }
    // il se tient à une distance d'où il voit venir
    if (d > 3.4) aller(vers, 0.8);
    else if (!face) aller(vers, 0.35);
  }
}

// un duel entier ; rend ses mesures
export function jouerDuel(buffle, profil, n, { max = 240, memoire } = {}) {
  apprendre(buffle);
  const D = new Duel(buffle, n);
  D.placer(0, 9);
  const J = new Joueur(JOUEURS[profil], D, memoire);
  while (D.t < max && D.pv > 0 && buffle.cerveau.etat !== 'mort') {
    J.agir();
    D.pas();
  }
  const gagne = buffle.cerveau.etat === 'mort';
  return {
    gagne, duree: D.t, perdus: VIE_JOUEUR - D.pv, recus: D.recus, pares: D.pares, portes: D.portes, pvBuffle: buffle.cerveau.pv, phase: buffle.cerveau.phase,
    suites: D.suites, techniques: new Set(D.suites.map((s) => s.nom).filter((s) => TECHNIQUES[s].actif)), rompus: D.suites.filter((s) => s.nom === 'rompu').length, faits: D.faits,
  };
}

// Réponses possibles d'un joueur debout, face à lui ; chacune part à l'instant `quand`
export const REPONSES = {
  gauche: (D, t, quand) => cote(D, t, quand, 1),
  droite: (D, t, quand) => cote(D, t, quand, -1),
  salto: (D, t, quand) => {
    D.I.guard = t >= quand - 0.05;
    D.I.mag = 0;
    if (t >= quand && t < quand + DT) aller(D, D.m.heading + Math.PI, true);
  },
  garde: (D) => {
    D.I.guard = true;
    D.I.mag = 0;
  },
  saut: (D, t, quand) => {
    D.I.mag = 0;
    D.I.jump = t >= quand && t < quand + DT;
    D.I.jumpHeld = true;
  },
  fuite: (D, t, quand) => {
    D.I.mag = 0;
    if (t >= quand) aller(D, Math.atan2(D.m.x - D.b.x, D.m.z - D.b.z));
  },
};
function aller(D, cap, saute = false) {
  D.I.dirX = Math.sin(cap);
  D.I.dirZ = Math.cos(cap);
  D.I.mag = 1;
  if (saute) D.I.jump = true;
}
function cote(D, t, quand, s) {
  D.I.guard = t >= quand - 0.05;
  D.I.mag = 0;
  if (t >= quand && t < quand + DT) aller(D, D.m.heading + (s * Math.PI) / 2, true);
}
// une technique, une réponse, un instant : rend les demi-cœurs perdus
export function essai(buffle, nom, d, reponse, quand, { ang = 0, ...options } = {}) {
  const D = new Duel(buffle, 7).epreuve(nom, d, ang, options);
  const C = buffle.cerveau;
  const fin = (C.geste.actif?.[1] ?? 0) + (C.geste.onde ? 0.95 : 0.25);
  while ((D.t < fin || D.court) && D.t < 6 && !D.recus.length) {
    REPONSES[reponse](D, D.t, quand);
    D.pas();
  }
  return D.recus.reduce((s, r) => s + r.degats, 0);
}
// instant où la technique touche un joueur immobile, et ce qu'elle lui coûte (null si elle ne l'atteint pas)
export function choc(buffle, nom, d, { ang = 0, ...options } = {}) {
  const D = new Duel(buffle, 7).epreuve(nom, d, ang, options);
  while ((buffle.cerveau.geste || D.court) && !D.recus.length && D.t < 6) D.pas();
  return D.recus[0] || null;
}
// largeur (s) des instants d'appui qui évitent tout, parmi les dernières 0,4 s avant le choc : la réponse « au bon moment »
export function fenetre(buffle, nom, d, reponse, options = {}, pas = 1 / 40) {
  const c = choc(buffle, nom, d, options);
  if (!c) return null;
  let n = 0;
  let max = 0;
  let a = null;
  for (let t = c.t - 0.4; t < c.t; t += pas) {
    if (essai(buffle, nom, d, reponse, t, options) === 0) {
      n++;
      if (n > max) {
        max = n;
        a = c.t - t;
      }
    } else n = 0;
  }
  return { choc: c.t, large: max * pas, dernier: a };
}
