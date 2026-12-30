// L'ambiance de bon vivant du bar d'essai (demande de l'utilisateur, 24/12/2026) : on trinque, on rit, on fête les fléchettes, on
// salue celui qui entre, un guitariste joue et un couple danse. Les gestes de groupe (fonctions *…) s'intercalent dans la vie
// de chacun (Personne.jouer, vie.js), jamais pendant qu'il a déjà quelque chose en main.
import * as THREE from 'three';
import { SOL } from './plan.js';
import { DANSE, GUITARE, TABLE } from './mobilier.js';
import { Mannequin } from './mannequin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp } = THREE.MathUtils;
const doux = (t) => t * t * (3 - 2 * t);
export const TEMPO = 1.9; // temps par seconde

// toute la table prend son verre, attend les autres, les verres se touchent au milieu, puis chacun boit et rit
export function* trinquer(p, table, ronde) {
  const verre = p.verre();
  const place = verre.position.clone();
  yield* p.prendre(verre, 0.5 + p.tirer(0, 0.3));
  ronde.prets++;
  const haut = SOL + (table.t.debout ? 1.42 : 1.16);
  const milieu = V(table.t.x, haut, table.t.z).sub(p.devant(0.055));
  const leve = V(table.t.x, haut - 0.02, table.t.z).sub(p.devant(0.24));
  yield* p.main(() => p.prise(leve), 0.4);
  while (ronde.prets < table.gens.length) yield;
  yield* p.attendre(0.25);
  yield* p.main(() => p.prise(milieu), 0.28, 0);
  if (!ronde.tchin) {
    ronde.tchin = true;
    table.tchins++;
  }
  yield* p.main(() => p.prise(leve), 0.22, 0);
  yield* p.main(() => p.prise(milieu), 0.22, 0);
  table.rire = 1.2;
  yield* p.main(() => p.prise(leve), 0.3, 0.06);
  yield* p.gorgee(1.1);
  yield* p.deposer(place);
  table.rire = Math.max(table.rire, 1.6);
}

// les deux bras en l'air, en cadence
export function* feter(p, s = 1.5) {
  const y = (p.m.assise ?? 0.83) + 1.06;
  for (let t = 0; t < s;) {
    t += yield;
    const b = 0.07 * Math.sin(t * 15);
    p.g.droite = { p: p.m.monde(-0.3, y + b, 0.12), ferme: false };
    p.g.gauche = { p: p.m.monde(0.3, y + b, 0.12), ferme: false };
    p.m.rire = 1;
  }
  p.g.droite = null;
  p.g.gauche = null;
}

// un signe de la main à celui qui entre
export function* saluer(p, s = 1.8) {
  yield* p.attendre(p.tirer(0, 0.5));
  const y = (p.m.assise ?? 0.83) + 0.86;
  for (let t = 0; t < s;) {
    t += yield;
    p.g.droite = { p: p.m.monde(-0.34 + 0.09 * Math.sin(t * 9), y, 0.2), ferme: false };
  }
  p.g.droite = null;
}

// à une table, celui qui rit le plus tape du plat de la main
export function* taper(p, table, s = 1.3) {
  const y = (table.t.h ?? TABLE.h) + 0.03;
  for (let t = 0; t < s;) {
    const avant = Math.floor((t * 7) / Math.PI);
    t += yield;
    if (Math.floor((t * 7) / Math.PI) > avant) p.vie.tapes.push(p.m.mainMonde()); // la main touche la table (sons.js)
    p.g.droite = { p: p.m.monde(-0.17, y + 0.16 * Math.abs(Math.sin(t * 7)), 0.4), ferme: false };
  }
  p.g.droite = null;
}

// guitariste : assis sur un tabouret, la guitare suit le buste, la main gratte sur chaque temps
export class Guitariste {
  constructor(formes) {
    const A = GUITARE.assise;
    this.m = new Mannequin(formes, { x: GUITARE.x, y: SOL, z: GUITARE.z, cap: GUITARE.cap, assise: A, graine: 21, teinte: 0xeceef0, buste: 0x8e979f });
    this.m.rythme = 1.6;
    const piece = (nom, teinte, p, s) => {
      const o = formes.piece(nom, teinte, this.m.base);
      o.position.copy(p);
      o.scale.copy(s);
      return o;
    };
    const y = A + 0.3;
    piece('boule', 0xd3d8dc, V(-0.13, y - 0.02, 0.25), V(0.185, 0.165, 0.05));
    piece('boule', 0xd3d8dc, V(0.07, y + 0.03, 0.25), V(0.14, 0.125, 0.048));
    piece('boule', 0x4c545c, V(-0.02, y + 0.005, 0.291), V(0.045, 0.045, 0.012));
    const [a, b] = [V(0.08, y + 0.035, 0.285), V(0.58, y + 0.19, 0.285)];
    const manche = piece('tige', 0x59616a, a.clone().add(b).multiplyScalar(0.5), V(0.021, a.distanceTo(b), 0.013));
    manche.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    piece('boule', 0x59616a, b, V(0.045, 0.045, 0.016));
    this.y = y;
  }

  // la musique s'arrête net
  figer(dt, vers, rire = 0) {
    this.m.gestes.vise = vers;
    this.m.tord = 1;
    this.m.rire = rire;
    this.m.update(dt);
  }

  update(dt, temps, cible) {
    this.m.tord = 0;
    const { m, y } = this;
    const g = m.gestes;
    // accord changé tous les quatre temps
    const accord = [0.4, 0.33, 0.45, 0.36][Math.floor(temps / 4) % 4];
    g.gauche = { p: m.monde(accord, y + 0.035 + (accord - 0.08) * 0.31 - 0.02, 0.31), ferme: false };
    g.droite = { p: m.monde(-0.03, y + 0.015 + 0.085 * Math.sin(temps * Math.PI * 2), 0.33), ferme: true };
    g.vise = cible;
    m.temps = temps;
    m.update(dt);
  }
}

// couple : ils tournent face à face, main dans la main ; tous les seize temps, elle tourne sous le bras levé
export class Danse {
  constructor(formes) {
    this.duo = [0, 1].map((i) => new Mannequin(formes, { x: DANSE.x, y: SOL, z: DANSE.z, graine: 30 + i, teinte: i ? 0xffffff : 0xdfe2e5, buste: i ? 0xf4f5f6 : 0x9aa3ab }));
    for (const m of this.duo) m.cadence = TEMPO / 2;
    this.angle = 0;
    this.tours = 0;
    this.update(0, 0);
  }

  // ils se lâchent et se tournent vers « vers »
  figer(dt, vers, rire = 0) {
    this.reprise = 0;
    for (const m of this.duo) {
      m.gestes.droite = m.gestes.gauche = null;
      m.gestes.vise = vers;
      m.cadence = m.saut = m.roulis = 0;
      m.rire = rire;
      m.tord = 1;
      const e = Math.atan2(vers.x - m.pos.x, vers.z - m.pos.z) - m.cap;
      m.cap += Math.atan2(Math.sin(e), Math.cos(e)) * (1 - Math.exp(-5 * dt));
      m.update(dt);
    }
  }

  update(dt, temps) {
    this.reprise = Math.min(1, (this.reprise ?? 1) + dt * 1.6);
    this.angle += dt * 0.75;
    const mesure = (temps % 16) - 12; // la pirouette occupe les temps 12 à 15
    const tour = mesure > 0 && mesure < 3 ? doux(mesure / 3) : 0;
    const leve = clamp(Math.min(mesure + 0.6, 3.6 - mesure) / 0.6, 0, 1);
    if (mesure >= 3 && !this.fait) this.tours++;
    this.fait = mesure >= 3;
    const e = 0.33 + 0.03 * Math.sin(temps * Math.PI);
    const dir = V(Math.sin(this.angle), 0, Math.cos(this.angle));
    const cote = V(dir.z, 0, -dir.x); // à droite de l'un, à gauche de l'autre
    const main = (s, y) => V(DANSE.x, SOL + y, DANSE.z).addScaledVector(cote, s);
    this.duo.forEach((m, i) => {
      const s = i ? 1 : -1;
      m.pos.set(DANSE.x, SOL, DANSE.z).addScaledVector(dir, s * e);
      const cap = this.angle + (i ? Math.PI : 0) + (i ? tour * Math.PI * 2 : 0);
      if (this.reprise < 1) m.cap += Math.atan2(Math.sin(cap - m.cap), Math.cos(cap - m.cap)) * this.reprise;
      else m.cap = cap;
      m.cadence = TEMPO / 2;
      m.tord = 0;
      m.saut = 0.018 * Math.abs(Math.sin(temps * Math.PI));
      m.roulis = 0.06 * Math.sin(temps * Math.PI) * s;
      m.temps = temps;
      m.rire = 0.35;
      // mains jointes : l'une au-dessus de sa tête pendant la pirouette, l'autre lâchée
      const h1 = main(-0.3, 1.16).lerp(V(DANSE.x, SOL + 1.8, DANSE.z).addScaledVector(dir, 0.1), leve);
      const h2 = leve > 0 ? null : { p: main(0.3, 1.16 + 0.05 * Math.sin(temps * Math.PI)), ferme: false };
      m.gestes[i ? 'gauche' : 'droite'] = { p: h1, ferme: true };
      m.gestes[i ? 'droite' : 'gauche'] = h2;
      m.gestes.vise = tour > 0.02 && i ? null : this.duo[1 - i].teteMonde();
      m.update(dt);
    });
  }
}
