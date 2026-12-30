// La vie du bar d'essai, dans le monde blanc seulement (demande de l'utilisateur, 24/12/2026) : un serveur derrière son comptoir,
// des clients qui boivent et discutent, un joueur de fléchettes, la partie d'échecs (echecs.js) et la fête (fete.js). Tous sont des
// mannequins provisoires (mannequin.js) ; le mobilier est en volumes blancs (mobilier.js).
// Chaque personne suit un petit scénario écrit comme une suite de gestes (fonctions *…) : « yield » attend l'image suivante.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { COTES, ECHECS, SOL } from './plan.js';
import { BUFFET, chaise, CIBLE, COMPTOIR, ETAGERES, HAUT_TABOURET, GUITARE, LANCER, SERVEUR, suivre, TABLE, TABLES, TABOURETS } from './mobilier.js';
import { Formes, geometriesMannequin, Mannequin } from './mannequin.js';
import { Blague } from './blague.js';
import { PartieEchecs } from './echecs.js';
import { deplier } from './matieres.js';
import { semer } from './objets.js';
import { Danse, feter, Guitariste, saluer, taper, TEMPO, trinquer } from './fete.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, damp, lerp } = THREE.MathUtils;
const doux = (t) => t * t * (3 - 2 * t);
const VERRE = 0.15; // hauteur
const FLECHE = 0.15; // longueur, pointe vers +z
const _q = V();

// ---------------------------------------------------------------------------
// Une personne : un mannequin, ce qu'elle tient dans la main droite, son scénario
// ---------------------------------------------------------------------------
class Personne {
  constructor(vie, options) {
    this.vie = vie;
    this.m = new Mannequin(vie.formes, options);
    this.m.update(0);
    this.g = this.m.gestes;
    this.tenu = null; // { objet, dx, dy } : décalage devant la main et au-dessus
    this.hasard = (options.graine ?? 1) * 0.377;
    this.rang = 0;
  }

  // tirage qui ne dépend que de la personne (essais rejouables)
  tirer(a, b) {
    this.rang++;
    const x = Math.sin(this.rang * 12.9898 + this.hasard * 78.233) * 43758.5453;
    return lerp(a, b, x - Math.floor(x));
  }

  devant(k, v = V()) {
    return v.set(Math.sin(this.m.cap) * k, 0, Math.cos(this.m.cap) * k);
  }

  // geste de groupe, joué à la place du scénario ; refusé si la personne est occupée
  jouer(geste) {
    if (this.occupe || this.tenu) return false;
    this.occupe = true;
    this.g.droite = null;
    this.g.gauche = null;
    this.interlude = geste;
    geste.next();
    return true;
  }

  *attendre(s) {
    for (let t = 0; t < s;) t += yield;
  }

  // la main droite va jusqu'à but() en s secondes, en cloche
  *main(but, s, haut = 0.05) {
    const depart = this.g.droite?.ferme ? this.g.droite.p.clone() : this.m.mainMonde();
    for (let t = 0; t < s;) {
      t += yield;
      const k = doux(clamp(t / s, 0, 1));
      const p = V().lerpVectors(depart, but(), k);
      p.y += Math.sin(Math.PI * k) * haut;
      this.g.droite = { p, ferme: true };
    }
  }

  // où mettre la main pour tenir un verre posé en p
  prise(p) {
    return p.clone().sub(this.devant(0.045, _q)).add(_q.set(0, VERRE * 0.5, 0));
  }

  *prendre(verre, s = 0.7) {
    yield* this.main(() => this.prise(verre.position), s);
    this.tenu = verre;
  }

  // porter le verre tenu à la bouche et boire s secondes
  *gorgee(s = 0.9) {
    const levre = () => this.m.bouche().add(_q.set(0, -VERRE * 0.42, 0)).sub(this.devant(0.05));
    yield* this.main(levre, 0.7);
    for (let t = 0; t < s;) {
      t += yield;
      this.g.droite = { p: levre(), ferme: true };
    }
  }

  *deposer(ou, s = 0.8) {
    yield* this.main(() => this.prise(ou), s);
    if (this.tenu) this.tenu.position.copy(ou);
    this.tenu = null;
    this.g.droite = null;
  }

  // marcher ; s'arrête si le joueur est juste devant
  *aller(x, z, vitesse = 0.95) {
    const { m } = this;
    for (;;) {
      const dt = yield;
      const [dx, dz] = [x - m.pos.x, z - m.pos.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.02) break;
      this.tourner(Math.atan2(dx, dz), dt);
      const J = this.vie.joueur;
      const barre = J && Math.abs(J.y - m.pos.y) < 1 && Math.hypot(J.x - m.pos.x - (dx / d) * 0.45, J.z - m.pos.z - (dz / d) * 0.45) < 0.55;
      const face = Math.cos(m.cap - Math.atan2(dx, dz));
      m.vitesse = barre || face < 0.6 ? 0 : damp(m.vitesse, Math.min(vitesse, d * 4 + 0.1), 8, dt);
      const pas = Math.min(d, m.vitesse * dt);
      m.pos.x += (dx / d) * pas;
      m.pos.z += (dz / d) * pas;
    }
    m.vitesse = 0;
  }

  tourner(cap, dt, k = 8) {
    const e = Math.atan2(Math.sin(cap - this.m.cap), Math.cos(cap - this.m.cap));
    this.m.cap += clamp(e * (1 - Math.exp(-k * dt)), -4.5 * dt, 4.5 * dt);
    return Math.abs(e);
  }

  *faire_face(cap) {
    for (;;) if (this.tourner(cap, yield) < 0.03) return;
  }

  // la main accompagne la parole
  parler(actif) {
    if (this.tenu || this.occupe) return;
    if (!actif) {
      if (this.g.droite && !this.g.droite.ferme) this.g.droite = null;
      this.g.gauche = null;
      return;
    }
    const t = this.m.t;
    const leve = 0.5 + 0.5 * Math.sin(t * 1.1);
    this.g.droite = { p: this.m.monde(-0.24 + 0.05 * Math.sin(t * 2.7), (this.m.assise ?? 0.8) + 0.42 + 0.12 * leve + 0.03 * Math.sin(t * 5.3), 0.34 + 0.05 * Math.sin(t * 1.9)), ferme: false };
    // les grandes histoires se racontent à deux mains
    this.g.gauche = Math.sin(t * 0.63 + this.hasard * 9) > 0 ? { p: this.m.monde(0.26 + 0.07 * Math.sin(t * 2.2), (this.m.assise ?? 0.8) + 0.5 + 0.13 * Math.sin(t * 1.7), 0.33), ferme: false } : null;
  }

  // la porte vient de sauter : il s'arrête net, garde ce qu'il a en main et se tourne vers « vers » ; retour : il se remet en place.
  // Rend vrai quand il peut reprendre où il en était
  figer(dt, vers, retour, rire = 0) {
    const { m, g } = this;
    const F = (this.fige ??= { cap: m.cap, t: 0, penche: g.penche, mains: ['droite', 'gauche'].map((k) => (g[k]?.ferme ? [k, g[k].p.clone().applyMatrix4(m.inverse)] : [k, null])) });
    F.t += dt;
    const ecart = Math.atan2(Math.sin(Math.atan2(vers.x - m.pos.x, vers.z - m.pos.z) - F.cap), Math.cos(Math.atan2(vers.x - m.pos.x, vers.z - m.pos.z) - F.cap));
    const tour = m.assise === null ? 2.6 : m.assise > 0.6 ? 1.15 : 0.3; // debout, tabouret haut, chaise
    const reste = this.tourner(F.cap + (retour ? 0 : clamp(ecart, -tour, tour)), dt, 7);
    m.placer();
    for (const [k, p] of F.mains) g[k] = p ? { p: m.monde(p.x, p.y, p.z), ferme: true } : null;
    g.vise = retour ? null : vers;
    // sursaut, puis il se redresse ; au retour il se repenche comme avant
    F.droit = clamp((F.droit ?? 0) + (retour ? -dt / 0.45 : dt / 0.3), 0, 1);
    g.penche = F.penche * (1 - F.droit * F.droit * (3 - 2 * F.droit)) - 0.2 * Math.exp(-F.t * 4) * Math.min(1, F.t * 12);
    m.tord = retour ? 0 : 1;
    m.rire = rire;
    m.vitesse = 0;
    if (this === this.vie.conteur && !retour) this.conter(vers);
    this.suivre(dt);
    if (!retour || Math.abs(reste) > 0.01 || F.droit > 0 || Math.abs(m.vrille) > 0.02) return false;
    m.cap = F.cap;
    g.penche = F.penche;
    this.raccord = { t: 0, mains: F.mains.map(([k]) => [k, g[k]?.p]) };
    this.fige = null;
    return true;
  }

  // celui qui lance la blague : il montre l'enfant du pouce, puis prend la salle à témoin, bras ouverts
  conter(vers) {
    const S = this.vie.silence;
    if (!S?.replique && !S?.rire) return;
    const { m, g } = this;
    const [t, y] = [S.t, (m.assise ?? 0.83) + 0.4];
    g.vise = vers;
    if (S.raconte) g.gauche = { p: m.monde(0.36, y + 0.13 + 0.05 * Math.sin(t * 5.1), 0.3), ferme: false };
    if (this.tenu) return; // le verre reste dans la main droite
    g.droite = { p: S.raconte ? m.monde(-0.38, y + 0.15 + 0.05 * Math.sin(t * 5.7), 0.3) : m.monde(-0.2, y + 0.16 + 0.02 * Math.sin(t * 8), 0.42), ferme: !S.raconte };
  }

  update(dt) {
    if (this.interlude) {
      if (this.interlude.next(dt).done) {
        this.interlude = null;
        this.occupe = false;
      }
    } else if (this.scenario) this.scenario.next(dt);
    this.suivre(dt);
  }

  suivre(dt) {
    // reprise après le silence : la posture a bougé, la main rejoint son geste en une demi-seconde
    const R = this.raccord;
    if (R) {
      const k = 1 - doux(clamp((R.t += dt) / 0.5, 0, 1));
      const vrais = R.mains.map(([c, p]) => {
        const g = this.g[c];
        if (p && g) this.g[c] = { p: g.p.clone().lerp(p, k), ferme: g.ferme };
        return [c, g];
      });
      this.m.update(dt);
      for (const [c, g] of vrais) this.g[c] = g;
      if (k <= 0) this.raccord = null;
    } else this.m.update(dt);
    if (this.tenu) this.tenu.position.copy(this.m.mainMonde(-1, _q)).add(this.devant(0.045)).add(_q.set(0, -VERRE * 0.5, 0));
  }
}

// ---------------------------------------------------------------------------
// Scénarios
// ---------------------------------------------------------------------------
// client : boit de temps en temps, quand il a un verre devant lui
function* client(p) {
  yield* p.attendre(p.tirer(0.5, 5));
  for (;;) {
    const verre = p.verre?.();
    if (verre && !p.parle && !p.occupe && !p.retenu) {
      p.occupe = true;
      const place = verre.position.clone();
      yield* p.prendre(verre);
      yield* p.gorgee();
      yield* p.deposer(place);
      p.occupe = false;
      p.gorgees = (p.gorgees ?? 0) + 1;
    }
    yield* p.attendre(p.tirer(3, 8));
  }
}

// serveur : prend un verre au buffet, le pose devant un client, essuie le comptoir, reprend le verre vidé et le range
function* serveur(p) {
  const { vie } = p;
  const haut = SOL + COMPTOIR.h;
  const essuyer = function* (z, s) {
    yield* p.aller(SERVEUR.comptoir, z + 0.2);
    yield* p.faire_face(-Math.PI / 2);
    p.chiffon.scale.set(0.07, 0.014, 0.09);
    for (let t = 0; t < s;) {
      t += yield;
      const c = V(COMPTOIR.x1 - 0.2 + 0.09 * Math.sin(t * 4.2), haut + 0.03, z + 0.14 * Math.sin(t * 2.1));
      p.g.droite = { p: c, ferme: t > 0.5 };
      p.chiffon.position.copy(p.m.mainMonde(-1, _q)).setY(haut + 0.012);
      p.g.vise = vie.joueurAuBar() ?? (Math.sin(t * 0.9) > 0.3 ? vie.bar[vie.tour].m.teteMonde() : c);
    }
    p.g.droite = null;
    p.chiffon.scale.setScalar(0.0001);
  };
  yield* p.attendre(1);
  for (;;) {
    const c = vie.bar[vie.tour];
    const z = c.m.pos.z;
    // il se place pour que sa main droite tombe sur le verre
    const [zBuffet, zComptoir] = [z - 0.04, z + 0.33];
    const range = V(BUFFET.x0 + 0.13, SOL + BUFFET.h, z + 0.13);
    const place = V(COMPTOIR.x0 + 0.36, haut, z + 0.13);
    // le verre du client, au buffet
    p.g.vise = null;
    yield* p.aller(SERVEUR.buffet, zBuffet);
    yield* p.faire_face(Math.PI / 2);
    p.g.vise = range;
    yield* p.prendre(c.sonVerre);
    yield* p.main(() => p.m.monde(-0.2, 1.12, 0.34), 0.5, 0);
    // il le porte devant lui en marchant
    p.g.vise = null;
    const porter = p.aller(SERVEUR.comptoir, zComptoir);
    for (let r = porter.next(); !r.done; r = porter.next(yield)) p.g.droite = { p: p.m.monde(-0.2, 1.12, 0.34), ferme: true };
    const tourne = p.faire_face(-Math.PI / 2);
    for (let r = tourne.next(); !r.done; r = tourne.next(yield)) p.g.droite = { p: p.m.monde(-0.2, 1.12, 0.34), ferme: true };
    p.g.vise = c.m.teteMonde();
    yield* p.deposer(place);
    c.servi = true;
    c.gorgees = 0;
    yield* p.attendre(0.8);
    yield* essuyer(z + (vie.tour ? -0.5 : 0.6), 6);
    // le client boit trois gorgées ; le serveur attend, puis débarrasse
    for (let t = 0; t < 45 && c.gorgees < 3;) {
      t += yield;
      p.g.vise = vie.joueurAuBar() ?? c.m.teteMonde();
      p.parler(Math.sin(t * 0.8) > 0.2);
    }
    p.parler(false);
    while (c.occupe) yield;
    c.servi = false;
    yield* p.aller(SERVEUR.comptoir, zComptoir);
    yield* p.faire_face(-Math.PI / 2);
    p.g.vise = place;
    yield* p.prendre(c.sonVerre);
    yield* p.main(() => p.m.monde(-0.2, 1.12, 0.34), 0.5, 0);
    p.g.vise = null;
    const rendre = p.aller(SERVEUR.buffet, zBuffet);
    for (let r = rendre.next(); !r.done; r = rendre.next(yield)) p.g.droite = { p: p.m.monde(-0.2, 1.12, 0.34), ferme: true };
    const face = p.faire_face(Math.PI / 2);
    for (let r = face.next(); !r.done; r = face.next(yield)) p.g.droite = { p: p.m.monde(-0.2, 1.12, 0.34), ferme: true };
    p.g.vise = range;
    yield* p.deposer(range);
    vie.tour = 1 - vie.tour;
  }
}

// fléchettes : vise, recule la main, lance ; après trois, va les chercher et revient à sa ligne
function* lanceur(p) {
  const { vie } = p;
  const centre = V(CIBLE.x, SOL + CIBLE.h, CIBLE.z + 0.035);
  const F = vie.fleches;
  const plat = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);
  // fléchettes en réserve dans la main gauche, tenue devant lui
  let pleine = true;
  const enReserve = () => {
    if (pleine) p.g.gauche = { p: p.m.monde(0.16, 1.05, 0.24), ferme: false };
    F.forEach(ranger);
  };
  const ranger = (f, i) => {
    if (f.ou !== 'gauche') return;
    f.position.copy(p.m.mainMonde(1, _q)).add(_q.set(0.012 * (i - 1), 0.03, 0));
    f.quaternion.setFromAxisAngle(V(1, 0, 0), -Math.PI / 2 + 0.2 * (i - 1));
  };
  p.apres = enReserve;
  for (;;) {
    for (const f of F) {
      yield* p.faire_face(Math.PI);
      p.g.vise = centre;
      // prend la fléchette dans la main gauche
      yield* p.main(() => p.m.mainMonde(1), 0.6, 0);
      f.ou = 'droite';
      const tenir = function* (but, s, k = doux) {
        const depart = p.g.droite.p.clone();
        for (let t = 0; t < s;) {
          t += yield;
          p.g.droite = { p: V().lerpVectors(depart, but(), k(clamp(t / s, 0, 1))), ferme: true };
          f.position.copy(p.m.mainMonde(-1, _q));
          f.quaternion.copy(plat);
        }
      };
      yield* tenir(() => p.m.monde(-0.13, 1.6, 0.34), 0.7);
      yield* tenir(() => p.m.monde(-0.13, 1.6 + 0.004 * Math.sin(p.m.t * 9), 0.34), p.tirer(0.5, 1.4));
      while (vie.joueurDevantCible()) yield* tenir(() => p.m.monde(-0.13, 1.6, 0.34), 0.3); // jamais sur le joueur
      yield* tenir(() => p.m.monde(-0.14, 1.6, 0.17), 0.35);
      yield* tenir(() => p.m.monde(-0.12, 1.57, 0.5), 0.1, (t) => t);
      f.ou = 'vol';
      const [a, r] = [p.tirer(0, Math.PI * 2), Math.sqrt(p.tirer(0, 1)) * CIBLE.r * 0.75];
      const but = centre.clone().add(_q.set(Math.cos(a) * r, Math.sin(a) * r, FLECHE * 0.5 - 0.02));
      const depart = f.position.clone();
      p.g.droite = { p: p.m.monde(-0.12, 1.45, 0.5), ferme: false };
      for (let t = 0; t < 0.24;) {
        t += yield;
        const k = clamp(t / 0.24, 0, 1);
        f.position.lerpVectors(depart, but, k);
        f.position.y += Math.sin(Math.PI * k) * 0.07;
        f.quaternion.setFromEuler(new THREE.Euler(lerp(-0.12, 0.1, k), Math.PI, 0, 'YXZ'));
      }
      f.ou = 'cible';
      // près du centre : le lanceur lève les bras et la salle avec lui
      const reussi = r < CIBLE.r * 0.42;
      vie.lancer(reussi);
      if (reussi) {
        yield* feter(p, 1.6);
      } else yield* p.attendre(0.7);
      p.g.droite = null;
      yield* p.attendre(p.tirer(0.4, 1));
    }
    pleine = false;
    p.g.gauche = null;
    yield* p.aller(CIBLE.x - 0.18, CIBLE.z + 0.55);
    yield* p.faire_face(Math.PI);
    pleine = true;
    for (const f of F) {
      yield* p.main(() => f.position, 0.55, 0);
      f.ou = 'droite';
      const depart = p.g.droite.p.clone();
      for (let t = 0; t < 0.5;) {
        t += yield;
        p.g.droite = { p: V().lerpVectors(depart, p.m.mainMonde(1), doux(clamp(t / 0.5, 0, 1))), ferme: true };
        f.position.copy(p.m.mainMonde(-1, _q));
      }
      f.ou = 'gauche';
    }
    p.g.droite = null;
    p.g.vise = null;
    yield* p.aller(LANCER.x, LANCER.z);
  }
}

// ---------------------------------------------------------------------------
// Mobilier : un seul maillage blanc, plus la cible
// ---------------------------------------------------------------------------
const pave = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const rond = (x, z, y0, y1, r, r1 = r, n = 28) => new THREE.CylinderGeometry(r1, r, y1 - y0, n).translate(x, (y0 + y1) / 2, z);
const profilVerre = [[0, 0.012], [0.028, 0], [0.041, VERRE], [0.036, VERRE], [0.024, 0.014], [0, 0.014]];

// realiste : les objets de Blender (objets.js) remplacent tables, chaises et tabourets
function meubles(realiste) {
  const l = [];
  const S = SOL;
  // matière et sens du fil, quand l'intérieur a ses matières
  const en = (nom, fil, ...g) => g.forEach((q) => l.push(Object.assign(q, { userData: { nom, fil } })));
  const [debout, long] = [V(0, 1, 0), V(0, 0, 1)];
  // comptoir : corps, plateau qui déborde, repose-pieds
  const C = COMPTOIR;
  en('lambris', debout, pave(C.x0 + 0.12, C.x1 - 0.06, S, S + C.h - 0.05, C.z0 + 0.05, C.z1 - 0.05));
  en('plancher', long, pave(C.x0, C.x1, S + C.h - 0.05, S + C.h, C.z0, C.z1));
  en('laiton', long, new THREE.CylinderGeometry(0.02, 0.02, C.z1 - C.z0 - 0.3, 10).rotateX(Math.PI / 2).translate(C.x0 - 0.02, S + 0.2, (C.z0 + C.z1) / 2));
  for (const z of [C.z0 + 0.3, C.z1 - 0.3]) en('laiton', long, pave(C.x0 - 0.02, C.x0 + 0.14, S + 0.185, S + 0.215, z - 0.015, z + 0.015));
  const B = BUFFET;
  en('lambris', debout, pave(B.x0 + 0.03, B.x1, S, S + B.h - 0.04, B.z0 + 0.03, B.z1 - 0.03));
  en('plancher', long, pave(B.x0, B.x1, S + B.h - 0.04, S + B.h, B.z0, B.z1));
  const E = ETAGERES;
  const bouteille = (x, y, z, k) => en('bouteille', debout, new THREE.LatheGeometry([[0, 0], [0.038, 0], [0.04, 0.17 * k], [0.014, 0.23 * k], [0.013, 0.3 * k], [0, 0.3 * k]].map(([r, h]) => new THREE.Vector2(r, h)), 14).translate(x, y, z));
  for (const [j, h] of E.h.entries()) {
    en('poutre', long, pave(E.x0, E.x1, S + h - 0.03, S + h, E.z0, E.z1));
    for (let i = 0; i < 7; i++) if ((i + j * 2) % 5 !== 3) bouteille((E.x0 + E.x1) / 2, S + h, E.z0 + 0.13 + i * 0.173, 0.85 + 0.12 * ((i * 7 + j * 3) % 4) / 3);
  }
  for (let i = 0; i < 4; i++) bouteille(B.x1 - 0.12, S + B.h, B.z1 - 0.25 - i * 0.12, 0.9 + 0.05 * (i % 3));
  if (realiste) return l;
  // tabourets : assise ronde, pied, anneau
  for (const t of TABOURETS) l.push(rond(t.x, t.z, S + HAUT_TABOURET - 0.05, S + HAUT_TABOURET, 0.18), rond(t.x, t.z, S + 0.03, S + HAUT_TABOURET - 0.05, 0.03, 0.03, 10), rond(t.x, t.z, S, S + 0.03, 0.19), rond(t.x, t.z, S + 0.28, S + 0.3, 0.15));
  l.push(rond(GUITARE.x, GUITARE.z, S + GUITARE.assise - 0.05, S + GUITARE.assise, 0.17), rond(GUITARE.x, GUITARE.z, S, S + GUITARE.assise - 0.05, 0.12, 0.1, 14));
  for (const t of TABLES) {
    const [h, r] = [t.h ?? TABLE.h, t.r ?? TABLE.r];
    l.push(rond(t.x, t.z, S + h - 0.04, S + h, r, r, 36), rond(t.x, t.z, S + 0.03, S + h - 0.04, 0.045, 0.045, 12), rond(t.x, t.z, S, S + 0.03, 0.24));
    for (const c of t.debout ? [] : t.chaises) {
      const p = chaise(t, c);
      const q = [pave(-0.2, 0.2, TABLE.assise - 0.04, TABLE.assise, -0.2, 0.2), pave(-0.2, 0.2, TABLE.assise + 0.12, TABLE.assise + 0.44, -0.24, -0.205)];
      for (const [x, z] of [[-1, 1], [1, 1]]) q.push(pave(x * 0.18 - 0.02, x * 0.18 + 0.02, 0, TABLE.assise - 0.04, z * 0.17 - 0.02, z * 0.17 + 0.02));
      for (const x of [-1, 1]) q.push(pave(x * 0.18 - 0.02, x * 0.18 + 0.02, 0, TABLE.assise + 0.44, -0.24, -0.2));
      for (const g of q) l.push(g.rotateY(p.cap).translate(p.x, S, p.z));
    }
  }
  return l;
}

// les mêmes meubles, en bois
function meublesRealistes(scene, o) {
  const y = SOL;
  semer(scene, o.tabouret, TABOURETS.map((t, i) => ({ x: t.x, y, z: t.z, cap: 0.4 + i * 1.3 })), 'tabourets');
  semer(scene, o.tabouret_bas, [
    { x: GUITARE.x, y, z: GUITARE.z, cap: GUITARE.cap, echelle: GUITARE.assise / 0.44 },
    ...[1, -1].map((s) => ({ x: ECHECS.x, y: ECHECS.y, z: ECHECS.z + s * ECHECS.recul, cap: 0.5 * s, echelle: ECHECS.assise / 0.44 })),
  ], 'tabourets bas');
  semer(scene, o.table, TABLES.filter((t) => !t.debout).map((t, i) => ({ x: t.x, y, z: t.z, cap: 0.5 + i * 1.9 })), 'tables');
  semer(scene, o.table_haute, TABLES.filter((t) => t.debout).map((t) => ({ x: t.x, y, z: t.z, cap: 0.8 })), 'tables hautes');
  semer(scene, o.table_echecs, [{ x: ECHECS.x, y: ECHECS.y, z: ECHECS.z }], 'table d’échecs');
  semer(scene, o.chaise, TABLES.filter((t) => !t.debout).flatMap((t) => t.chaises.map((c) => ({ ...chaise(t, c), y }))), 'chaises');
  semer(scene, o.cible, [{ x: CIBLE.x, y: SOL + CIBLE.h, z: CIBLE.z - 0.038 }], 'cible');
}

function cible() {
  const claire = [];
  const sombre = [];
  const disque = (r, e, l) => l.push(new THREE.CylinderGeometry(r, r, e, 48).rotateX(Math.PI / 2).translate(0, 0, e / 2));
  disque(CIBLE.r, 0.03, sombre);
  for (let i = 0; i < 20; i++) {
    const [a, d] = [(i - 0.5) * (Math.PI / 10), Math.PI / 10];
    (i % 2 ? claire : sombre).push(new THREE.CircleGeometry(0.17, 4, a, d).translate(0, 0, 0.0315));
    // anneaux du double et du triple, en alternance inverse
    for (const [r0, r1] of [[0.162, 0.17], [0.099, 0.107]]) (i % 2 ? sombre : claire).push(new THREE.RingGeometry(r0, r1, 4, 1, a, d).translate(0, 0, 0.0325));
  }
  claire.push(new THREE.CircleGeometry(0.016, 20).translate(0, 0, 0.033));
  sombre.push(new THREE.CircleGeometry(0.0065, 14).translate(0, 0, 0.0335));
  return [claire, sombre];
}

const geometrieFleche = () => {
  const n = (g) => g.toNonIndexed();
  const h = FLECHE / 2;
  return mergeGeometries([
    n(new THREE.CylinderGeometry(0.0015, 0.003, 0.035, 6).rotateX(Math.PI / 2).translate(0, 0, h - 0.0175)),
    n(new THREE.CylinderGeometry(0.0055, 0.0045, 0.055, 8).rotateX(Math.PI / 2).translate(0, 0, h - 0.062)),
    n(new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, -0.04)),
    n(new THREE.BoxGeometry(0.036, 0.0015, 0.034).translate(0, 0, -h + 0.017)),
    n(new THREE.BoxGeometry(0.0015, 0.036, 0.034).translate(0, 0, -h + 0.017)),
  ]);
};

const PORTE = V(COTES.portes.entree.a, SOL + 1.2, COTES.salle.z1);
const GRIS = [0xffffff, 0xdfe2e5, 0xbcc3c9, 0xeceef0, 0xa6aeb6];

export class Vie {
  // corps : boîtes de collision de ceux qui marchent (mobilier.corpsMobiles)
  // objets : ceux de Blender (objets.js) ; sans eux, des formes blanches ; bois : matières de l'intérieur (matieres.js), ou null
  constructor(scene, corps, objets = null, bois = null) {
    this.corps = corps;
    this.joueur = null;
    this.tour = 0;
    this.formes = new Formes(scene, { ...geometriesMannequin(), verre: objets?.pinte ?? new THREE.LatheGeometry(profilVerre.map(([r, h]) => new THREE.Vector2(r, h)), 16), fleche: objets?.flechette ?? geometrieFleche() });
    const mat = (color) => toonMaterial({ color, rough: 1, rim: 0, pigment: 0 });
    const poser = (l, m, ombre = true) => {
      const o = new THREE.Mesh(mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g))), m);
      if (ombre) o.layers.enable(LAYER_SHADOW);
      scene.add(o);
      return o;
    };
    const lots = {};
    for (const g of meubles(!!objets)) {
      const nom = (bois && g.userData.nom) || 'blanc';
      const f = g.index ? g.toNonIndexed() : g;
      (lots[nom] ??= []).push(bois?.[nom] ? deplier(f, nom, g.userData.fil) : f);
    }
    const lisses = { laiton: [0xc79a4a, 0.3, 1], bouteille: [0x24331f, 0.12, 0] };
    for (const [nom, l] of Object.entries(lots)) {
      const [c, rough, metal] = lisses[nom] ?? [0xffffff, 1, 0];
      poser(l, bois?.[nom] ?? toonMaterial({ color: c, rough, metal, rim: 0, pigment: 0 })).name = `mobilier-${nom}`;
    }
    if (objets) meublesRealistes(scene, objets);
    else cible().forEach((l, i) => poser(l, mat(i ? 0x59616a : 0xf4f5f6), !!i).position.set(CIBLE.x, SOL + CIBLE.h, CIBLE.z - 0.03));

    this.echecs = new PartieEchecs(scene, this.formes, objets);
    const verre = (p) => {
      const v = this.formes.piece('verre', objets ? 0xffffff : 0xd3dbe2);
      v.position.copy(p);
      return v;
    };
    // comptoir : clients, chacun son verre, rangé au buffet tant qu'il n'est pas servi
    this.bar = TABOURETS.filter((t) => t.client).map((t, i) => {
      const p = new Personne(this, { x: t.x, y: SOL, z: t.z, cap: Math.PI / 2, assise: HAUT_TABOURET, pieds: 0.33, graine: 3 + i, teinte: GRIS[i], buste: GRIS[2 + i], repos: { y: COMPTOIR.h + 0.035, z: 0.36 } });
      p.sonVerre = verre(V(BUFFET.x0 + 0.13, SOL + BUFFET.h, t.z + 0.13));
      p.servi = false;
      p.verre = () => (p.servi ? p.sonVerre : null);
      p.scenario = client(p);
      return p;
    });
    // tables : un verre chacun, la parole tourne
    this.tables = TABLES.map((t, k) => [t, k, t.h ?? TABLE.h, t.r ?? TABLE.r, t.place ?? TABLE.chaise]).map(([t, k, h, r, place]) => ({
      t, reste: 3 + k, parle: 0, rire: 0, toast: 9 + k * 11, tchins: 0,
      gens: t.chaises.filter((c) => c.client).map((c, i) => {
        const q = chaise(t, c);
        const p = new Personne(this, { x: q.x, y: SOL, z: q.z, cap: q.cap, assise: t.debout ? null : TABLE.assise, graine: 7 + k * 5 + i, vieux: !!t.debout && i === 0, teinte: GRIS[(i + k) % 3], buste: GRIS[(i * 2 + k + 1) % 5], repos: { y: h + 0.035, z: place - r + 0.07 } });
        const d = p.devant(place - (t.debout ? 0.16 : 0.22));
        const v = verre(V(q.x + d.x - Math.cos(q.cap) * 0.13, SOL + h, q.z + d.z + Math.sin(q.cap) * 0.13));
        p.verre = () => v;
        p.scenario = client(p);
        return p;
      }),
    }));
    this.serveur = new Personne(this, { x: SERVEUR.comptoir, y: SOL, z: 2.35, cap: -Math.PI / 2, graine: 1, teinte: 0xffffff, buste: 0xe6e9eb, tablier: 0x747d86 });
    this.serveur.chiffon = this.formes.piece('boule', 0xc4cad0);
    this.serveur.chiffon.scale.setScalar(0.0001);
    this.serveur.scenario = serveur(this.serveur);
    this.lanceur = new Personne(this, { x: LANCER.x, y: SOL, z: LANCER.z, cap: Math.PI, graine: 2, teinte: 0xe6e9eb, buste: 0x9aa3ab });
    this.fleches = [0, 1, 2].map(() => Object.assign(this.formes.piece('fleche', objets ? 0xffffff : 0x3d444b), { ou: 'gauche' }));
    this.lanceur.scenario = lanceur(this.lanceur);
    this.gens = [...this.bar, ...this.tables.flatMap((t) => t.gens), this.serveur, this.lanceur];
    for (const p of this.gens) {
      p.scenario.next();
      p.m.rythme = p === this.lanceur ? 0 : p.tirer(0.4, 1.3);
    }
    this.guitariste = new Guitariste(this.formes);
    this.danse = new Danse(this.formes);
    this.temps = 0;
    this.accueil = 0;
    this.dedans = false;
    this.ovations = 0;
    this.tapes = []; // coups de paume sur les tables, à faire entendre (sons.js)
    this.update(0, null);
  }

  // une fléchette vient de toucher : la salle réagit
  lancer(reussi) {
    this.regards = 1.4; // les plus proches tournent la tête
    if (!reussi) return;
    this.ovations++;
    for (const t of this.tables) if (!t.ronde) for (const p of t.gens) p.jouer(feter(p, p.tirer(1.1, 1.8)));
  }

  // porte ébranlée (premier coup) : les têtes se tournent vers elle
  ebranlee() {
    this.alerte = 2.2;
  }

  // porte enfoncée : plus un mot, plus une note ; un client de la table haute casse le malaise d'une blague (blague.js), la salle
  // éclate de rire, la soirée reprend et on fait signe à celui qui entre
  enfoncee() {
    this.portes = (this.portes ?? 0) + 1;
    this.silence = new Blague(this.portes - 1, this.durees);
    this.conteur = this.tables.find((t) => t.t.debout).gens[0]; // le vieux au béret, celui qui est le plus près de la porte
    this.dedans = false;
    this.gens.forEach((p) => { p.retard = p.tirer(0.04, 0.42); });
  }

  // rend vrai tant que la salle se tait
  taire(dt, tete) {
    const S = this.silence;
    S.t += dt;
    const face = tete ?? PORTE;
    // l'enfant d'abord, puis celui qui raconte
    const vers = S.raconte ? this.conteur.m.teteMonde() : face;
    const rire = S.rire ? 1 : 0;
    let encore = false;
    for (const p of this.gens) {
      if (S.t < p.retard || p.repris || (!p.fige && this.fleches.some((f) => f.ou === 'vol') && p === this.lanceur)) {
        p.update(dt); // pas encore réagi, ou déjà reparti
        p.apres?.();
        encore ||= !p.repris;
        continue;
      }
      const sien = p !== this.conteur ? vers : S.raconte ? this.serveur.m.teteMonde() : face;
      p.repris = p.figer(dt, sien, S.fini && S.t > S.duree + p.retard, rire);
      p.apres?.();
      for (const f of this.fleches) if (p === this.lanceur && f.ou === 'droite') f.position.copy(p.m.mainMonde(-1, _q));
      encore ||= !p.repris;
    }
    this.danse.figer(dt, vers, rire);
    this.guitariste.figer(dt, vers, rire);
    this.echecs.figer(dt, vers);
    if (encore && S.t < S.duree + 4) return true;
    for (const p of this.gens) {
      if (p.fige) p.figer(9, vers, true);
      p.fige = null;
      p.repris = false;
      p.m.tord = 0;
    }
    // on en rit encore un moment, et on tape sur la table
    for (const t of this.tables) {
      t.rire = 2;
      if (!t.ronde) t.gens[1].jouer(taper(t.gens[1], t));
    }
    this.silence = null;
    return false;
  }

  // le joueur entre : on se retourne, on lui fait signe
  entree(dt) {
    const J = this.joueur;
    const dedans = !!J && Math.abs(J.y - SOL) < 0.6 && J.z < 3.2;
    if (dedans && !this.dedans) {
      this.accueil = 3;
      for (const p of [...this.bar, ...this.tables.flatMap((t) => (t.ronde ? [] : t.gens))]) p.jouer(saluer(p));
    }
    if (dedans || !J || J.z > 5.6) this.dedans = dedans; // le seuil ne compte pas deux fois
    this.accueil = Math.max(0, this.accueil - dt);
  }

  // une table : la parole tourne, les blagues font rire, et de temps en temps on trinque
  tablee(t, dt) {
    t.reste -= dt;
    t.toast -= dt;
    t.rire = Math.max(0, t.rire - dt);
    if (t.ronde && t.gens.every((p) => !p.interlude)) t.ronde = null;
    if (t.toast <= 0 && !t.ronde && t.gens.every((p) => !p.occupe && !p.tenu)) {
      t.ronde = { prets: 0, tchin: false };
      for (const p of t.gens) p.jouer(trinquer(p, t, t.ronde));
      t.toast = t.gens[0].tirer(22, 34);
    }
    if (t.reste <= 0 && !t.ronde) {
      // chute de l'histoire : toute la table rit, le voisin tape sur la table
      if (t.gens[t.parle].tirer(0, 1) < 0.6) {
        t.rire = 2.2;
        const v = t.gens[(t.parle + 1) % t.gens.length];
        v.jouer(taper(v, t));
      }
      for (let k = 1; k <= t.gens.length; k++) {
        const i = (t.parle + k) % t.gens.length;
        if (t.gens[i].occupe) continue;
        t.parle = i;
        break;
      }
      t.reste = t.gens[t.parle].tirer(3, 7);
    }
    t.gens.forEach((p, i) => {
      p.retenu = t.toast <= 0;
      p.parle = t.parle === i && !p.occupe && t.rire <= 0;
      const autre = t.gens[t.parle === i ? (i + 1 + (Math.floor(t.reste / 2) % (t.gens.length - 1))) % t.gens.length : t.parle];
      p.g.vise = autre.m.teteMonde();
      p.m.rire = t.rire > 0 ? 1 : 0;
      p.parler(p.parle);
    });
  }

  // le joueur accoudé au comptoir : sa tête, sinon null
  joueurAuBar() {
    const J = this.joueur;
    return J && Math.abs(J.y - SOL) < 0.6 && J.x > COMPTOIR.x0 - 1.4 && J.x < COMPTOIR.x0 && J.z > COMPTOIR.z0 - 0.5 && J.z < COMPTOIR.z1 + 0.5 ? V(J.x, J.y + 1.35, J.z) : null;
  }

  joueurDevantCible() {
    const J = this.joueur;
    return !!J && Math.abs(J.y - SOL) < 1.2 && Math.abs(J.x - CIBLE.x) < 0.55 && J.z < LANCER.z;
  }

  update(dt, joueur) {
    this.joueur = joueur;
    if (this.tapes.length > 20) this.tapes.length = 0; // personne n'écoute
    this.alerte = Math.max(0, (this.alerte ?? 0) - dt);
    if (this.silence && this.taire(dt, joueur ? V(joueur.x, joueur.y + 1.35, joueur.z) : null)) {
      suivre(this.corps.serveur, this.serveur.m.pos.x, this.serveur.m.pos.z);
      suivre(this.corps.lanceur, this.lanceur.m.pos.x, this.lanceur.m.pos.z);
      this.formes.maj();
      return;
    }
    this.echecs.update(dt);
    this.temps += dt * (this.tempo ?? TEMPO); // sons.js donne le tempo du morceau joué
    this.regards = Math.max(0, (this.regards ?? 0) - dt);
    this.entree(dt);
    for (const t of this.tables) this.tablee(t, dt);
    this.bar.forEach((p, i) => {
      const s = this.serveur.m;
      p.g.vise = Math.sin(p.m.t * 0.5 + i) > -0.2 ? s.teteMonde() : this.bar[1 - i].m.teteMonde();
      p.parle = false;
      p.m.rire = Math.sin(p.m.t * 0.37 + i * 2) > 0.75 ? 0.8 : 0;
    });
    const tete = joueur ? V(joueur.x, joueur.y + 1.35, joueur.z) : null;
    const cible = V(CIBLE.x, SOL + CIBLE.h, CIBLE.z);
    for (const p of this.gens) {
      if (this.regards > 0 && p !== this.lanceur && !p.tenu && p.m.pos.distanceTo(cible) < 4.6) p.g.vise = cible;
      if (this.accueil > 0 && p !== this.lanceur && !p.tenu) p.g.vise = tete;
      if (this.alerte > 0 && p !== this.lanceur) p.g.vise = PORTE;
      p.m.temps = this.temps;
      p.update(dt);
      if (p === this.lanceur) p.m.rire = 0;
      p.apres?.();
    }
    this.danse.update(dt, this.temps);
    this.guitariste.update(dt, this.temps, this.accueil > 0 ? tete : Math.sin(this.temps * 0.21) > 0 ? this.danse.duo[1].teteMonde() : null);
    suivre(this.corps.serveur, this.serveur.m.pos.x, this.serveur.m.pos.z);
    suivre(this.corps.lanceur, this.lanceur.m.pos.x, this.lanceur.m.pos.z);
    this.formes.maj();
  }
}
