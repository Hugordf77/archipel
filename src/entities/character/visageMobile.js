// Visage mobile du joueur (14/12/2026) : la peau se déplace sous l'action de quelques muscles (shader du visage, define
// FENTES, render/shaders/visage.js), les sourcils et la bouche sont en volume et la suivent. Les expressions et les
// petits gestes viennent d'expressions.js, les yeux de yeuxVolume.js.
// La bouche est une fente dans la peau, comme les yeux ; derrière : une cavité, deux rangées de dents, une langue ;
// autour : les lèvres. Cotes en mètres affichés, vues de face (relief : scripts/modeles/personnage/blender/tete.py).
import * as THREE from 'three';
import { GABARIT, B, ID } from '../../models/personnage/index.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { VisageVivant, gesteYeux } from './expressions.js';
import { YeuxVolume, reliefPeau } from './yeuxVolume.js';
import { CASES } from './visageJoueur.js';

const DEMI = 0.0285; // demi-largeur de la bouche
const RELEVE = 0.0048; // coins du pli entre les lèvres, sculptés un peu plus haut
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const pas = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const bosse = (x, y, sx, sy) => Math.exp(-0.5 * ((x * x) / (sx * sx) + (y * y) / (sy * sy)));

// jumelle de deplacerPeau (render/shaders/visage.js) ; m : muscles uMuscle
export function deplacerPeau(px, y, z, m, o = [0, 0, 0]) {
  const x = Math.abs(px);
  const cote = borne(px / 0.012, -1, 1);
  const d = pas(-0.02, 0.02, px);
  const devant = pas(0.02, 0.06, z);
  const coinD = bosse(px - 0.03, y - 1.11, 0.017, 0.012) * devant;
  const coinG = bosse(px + 0.03, y - 1.11, 0.017, 0.012) * devant;
  const bas = pas(0, 1, (1.109 - y) / 0.021) * pas(0, 1, (0.118 - x) / 0.055) * pas(-0.01, 0.06, z);
  const levre = bosse(x, y - 1.1065, 0.02, 0.012) * devant;
  const gonfle = bosse(x - 0.062, y - 1.114, 0.022, 0.017) * devant;
  const joue = bosse(x - 0.076, y - 1.13, 0.024, 0.013) * pas(0, 1, (1.157 - y) / 0.016) * devant;
  const narine = bosse(x - 0.012, y - 1.141, 0.006, 0.005) * devant;
  const front = bosse(0, y - 1.242, 1, 0.018) * pas(1.214, 1.246, y) * pas(0, 1, (0.128 - x) / 0.025) * devant;
  const tempe = borne((x - 0.0365) / 0.072, 0, 1);
  const sourcil = mix(mix(m[8], m[9], tempe), mix(m[10], m[11], tempe), d);
  o[0] = m[0] * (coinD - coinG) + cote * (0.005 * m[5] * gonfle + 0.0015 * m[6] * joue + 0.0022 * m[7] * narine);
  o[1] = m[1] * coinG + m[2] * coinD - 0.015 * m[4] * bas + 0.005 * m[6] * joue + 0.45 * sourcil * front;
  o[2] = m[3] * levre - 0.003 * m[4] * bas + 0.0075 * m[5] * gonfle + 0.0042 * m[6] * joue
    + 0.0028 * m[12] * bosse(x, y - 1.231, 0.011, 0.009) * devant;
  return o;
}

// jumelle de bordsBouche ; l : { x: demi-largeur, y: ouverture haute, z: ouverture basse, w: relevé }
export function bordsBouche(u, l) {
  const w = Math.abs(u);
  const ligne = 1.1075 + l.w * w ** 2.2;
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  return [ligne + l.y * (1 - w ** 2.4), ligne - l.z * s ** 1.15];
}

// bandes : N + 1 colonnes × rangs, plusieurs à la suite dans une même géométrie
class Bandes {
  constructor(liste) {
    this.liste = liste;
    let n = 0;
    const idx = [];
    for (const b of liste) {
      b.debut = n;
      for (let r = 0; r < b.rangs - 1; r++) {
        for (let i = 0; i < b.n; i++) {
          const a = n + r * (b.n + 1) + i;
          const c = a + b.n + 1;
          idx.push(a, a + 1, c + 1, a, c + 1, c);
        }
      }
      n += (b.n + 1) * b.rangs;
    }
    this.geo = new THREE.BufferGeometry();
    for (const nom of ['position', 'normal', 'color']) this.geo.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
  }

  fini() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

const NS = 30; // colonnes d'un sourcil
const NB = 26; // colonnes de la bouche

export class VisageMobile {
  constructor(tete) {
    const e = GABARIT.tete;
    const p = GABARIT.REST[B.HEAD];
    const dy = GABARIT.HC - p[1];
    this.local = (x, y, z, out, i) => {
      out[i] = (x - p[0]) / e[0];
      out[i + 1] = (y - p[1]) / e[1] - dy;
      out[i + 2] = (z - p[2]) / e[2];
    };
    // relief de chaque côté : le maillage n'est pas exactement symétrique
    const relief = (x1, y0, y1) => {
      const [droit, gauche] = [reliefPeau(tete, { x0: 0, x1, y0, y1 }), reliefPeau(tete, { x0: -x1, x1: 0, y0, y1 })];
      return (x, y) => (x < 0 ? gauche(x, y) : droit(x, y));
    };
    this.peauHaut = relief(0.14, 1.2, 1.27);
    this.peauBas = relief(0.06, 1.072, 1.13);
    this.yeux = new YeuxVolume(tete);
    this.vivant = new VisageVivant();
    this.muscles = new Float32Array(14);
    this.uniforms = {
      uMuscle: { value: this.muscles },
      uLevres: { value: new THREE.Vector4(DEMI, 0, 0, RELEVE) },
      uTeteEchelle: { value: new THREE.Vector3(...e) },
      uTeteOrigine: { value: new THREE.Vector3(p[0], p[1] + dy * e[1], p[2]) },
    };
    const mat = (o) => toonMaterial({ vertexColors: true, id: ID.head, rim: 0.5, pigment: 0, outline: 0, character: true, side: THREE.DoubleSide, ...o });
    // sourcils : une bande bombée par côté, au bord un peu irrégulier
    this.sourcils = new Bandes([{ n: NS, rangs: 5 }, { n: NS, rangs: 5 }]);
    // lèvre du haut, lèvre du bas
    this.levres = new Bandes([{ n: NB, rangs: 5 }, { n: NB, rangs: 5 }]);
    // cavité, dents du haut, du bas, langue
    this.dedans = new Bandes([{ n: 12, rangs: 7 }, { n: 12, rangs: 3 }, { n: 12, rangs: 3 }, { n: 10, rangs: 5 }]);
    this.group = new THREE.Group();
    this.group.name = 'visage';
    this.group.add(this.yeux.group);
    for (const [g, o] of [[this.sourcils, {}], [this.levres, { rough: 0.4, chair: 'levres' }], [this.dedans, { rough: 0.35, rim: 0 }]]) {
      const m = new THREE.Mesh(g.geo, mat(o));
      m.frustumCulled = false;
      g.maille = m;
      this.group.add(m);
    }
    this.poil = new THREE.Color('#42231d');
    this.chair = new THREE.Color('#e0a070');
    this.etat = this.vivant.etat;
    this.cles = ['', ''];
    this.appliquer();
  }

  // la peau du visage partage les uniformes des yeux et des muscles ; fards : deux cases fixes
  percer(matiere) {
    this.yeux.percer(matiere);
    Object.assign(matiere.uniforms, this.uniforms);
    matiere.uniforms.uEyeCell.value.copy(CASES.joues);
    matiere.uniforms.uMouthCell.value.copy(CASES.levres);
  }

  regler({ forme, peau = null, poil = null } = {}) {
    if (peau !== null) this.chair.set(peau);
    this.levres.maille.material.uniforms.uPeau.value.copy(this.chair); // ce qui est lèvre, ce qui est déjà peau
    if (poil !== null) this.poil.set(poil);
    this.yeux.regler({ forme, peau });
    this.cles = ['', ''];
    this.appliquer();
  }

  // point de la peau après déplacement, en mètres affichés
  point(x, y, z) {
    const o = deplacerPeau(x, y, z, this.muscles, this._o ??= [0, 0, 0]);
    return [x + o[0], y + o[1], z + o[2]];
  }

  appliquer() {
    const q = this.etat;
    const m = this.muscles;
    m[0] = q.large; m[1] = q.coin[0]; m[2] = q.coin[1]; m[3] = q.avance; m[4] = q.machoire; m[5] = q.gonfle; m[6] = q.leve;
    m[7] = q.narine; m[8] = q.inter[0]; m[9] = q.exter[0]; m[10] = q.inter[1]; m[11] = q.exter[1]; m[12] = q.fronce; m[13] = q.rouge;
    this.uniforms.uLevres.value.set(DEMI * q.demi, q.haut, q.bas, RELEVE * q.demi ** 2);
    const cle = (L) => L.map((x) => Math.round(x * 2e4)).join();
    const cs = cle([...q.inter, ...q.exter, q.arc, q.fronce * 0.02]);
    if (cs !== this.cles[0]) {
      this.cles[0] = cs;
      this.tracerSourcils();
    }
    const cb = cle([q.large, ...q.coin, q.avance, q.machoire * 0.02, q.haut, q.bas, q.demi * 0.03, q.dents * 0.01, q.gonfle * 0.01, q.leve * 0.005]);
    if (cb !== this.cles[1]) {
      this.cles[1] = cb;
      this.tracerBouche();
    }
  }

  tracerSourcils() {
    const q = this.etat;
    const P = this.sourcils.geo.attributes.position.array;
    const C = this.sourcils.geo.attributes.color.array;
    const c = new THREE.Color();
    for (const [b, s, j] of [[this.sourcils.liste[0], -1, 0], [this.sourcils.liste[1], 1, 1]]) {
      const ligne = (u) => {
        // ligne au repos (fuseau arqué), puis les muscles : bouts, bombé ; froncer rapproche les bouts intérieurs
        const x = 0.0365 + 0.072 * u - 0.0042 * q.fronce * (1 - u) ** 2;
        const y = 1.229 + (0.0125 + q.arc) * (1 - 0.6 * q.fronce) * Math.sin(Math.PI * u ** 0.82) - 0.002 * u + mix(q.inter[j], q.exter[j], u ** 0.8);
        return [x, y];
      };
      for (let i = 0; i <= NS; i++) {
        const u = i / NS;
        const [x, y] = ligne(u);
        const [x1, y1] = ligne(Math.min(1, u + 0.02));
        const [x0, y0] = ligne(Math.max(0, u - 0.02));
        const l = Math.hypot(x1 - x0, y1 - y0) || 1;
        const [nx, ny] = [-(y1 - y0) / l, (x1 - x0) / l];
        // épais vers le nez, effilé vers la tempe ; bord du haut un peu irrégulier, comme des poils
        const ep = 0.0062 * (1 - u) ** 0.56 * Math.min(1, 0.86 + u * 4) + 0.0002;
        const poil = 1 + 0.05 * Math.sin(i * 2.1) + 0.04 * Math.sin(i * 5.3);
        for (let r = 0; r < 5; r++) {
          const v = r / 2 - 1; // −1 bas, 1 haut
          const h = v * ep * (v > 0 ? poil : 1);
          const biais = v * 0.0056 * (1 - u) ** 3; // bout intérieur franc et incliné, comme sur la planche
          const X = x + nx * h + biais;
          const Y = y + ny * h;
          const z = this.peauHaut(s * X, Y) + 0.0028 * q.fronce * bosse(X, Y - 1.231, 0.011, 0.009) + 0.0002 + 0.0021 * (1 - v * v) * Math.min(1, ep / 0.004);
          const k = b.debut + r * (NS + 1) + i;
          this.local(s * X, Y, z, P, k * 3);
          c.copy(this.poil).multiplyScalar(0.96 + 0.07 * Math.sin(i * 2.7 + r * 1.9) + 0.06 * v);
          c.toArray(C, k * 3);
        }
      }
    }
    this.sourcils.fini();
  }

  tracerBouche() {
    const q = this.etat;
    const L = this.uniforms.uLevres.value;
    const P = this.levres.geo.attributes.position.array;
    const C = this.levres.geo.attributes.color.array;
    const trait = this._trait ??= new THREE.Color();
    const rose = this._rose ??= new THREE.Color();
    const bord = this._bord ??= new THREE.Color();
    const c = this._c ??= new THREE.Color();
    bord.copy(this.chair).lerp(c.set('#d0574c'), 0.3);
    rose.copy(this.chair).lerp(c.set('#b8403e'), 0.58);
    trait.copy(this.chair).lerp(c.set('#6b2a20'), 0.86);
    const poser = (g, k, x, y, z, coul, dz = 0) => {
      const [a, b, d] = this.point(x, y, z);
      this.local(a, b, d + dz, g === 0 ? P : this.dedans.geo.attributes.position.array, k * 3);
      coul.toArray(g === 0 ? C : this.dedans.geo.attributes.color.array, k * 3);
    };
    const ouvre = borne((q.haut + q.bas) / 0.006, 0, 1);
    const [haut, bas] = this.levres.liste;
    for (let i = 0; i <= NB; i++) {
      const u = Math.sin(((i / NB) * 2 - 1) * Math.PI * 0.5);
      const x = u * L.x;
      const [yh, yb] = bordsBouche(u, L);
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const fin = 0.25 + 0.75 * s;
      const z = (y) => this.peauBas(x, y);
      const K = (b, r) => b.debut + r * (NB + 1) + i;
      // fermée, la bouche est un trait sombre entre deux lèvres à peine roses ; ouverte, les lèvres prennent du volume
      const e = 0.00115 * fin * (1 - 0.65 * ouvre);
      poser(0, K(haut, 0), x, yh + 0.0006, z(yh), trait, -0.004 * ouvre - 0.0005);
      poser(0, K(haut, 1), x, yh - e, z(yh), trait, 0.0005);
      c.copy(trait).lerp(rose, ouvre);
      poser(0, K(haut, 2), x, yh + e * 0.9 + 0.0003, z(yh + e), c, 0.0007 + 0.0007 * ouvre * s);
      poser(0, K(haut, 3), x, yh + (0.0012 + 0.0012 * s) * (0.6 + 0.4 * ouvre) + e, z(yh + 0.0022), c.copy(bord).lerp(rose, 0.5 * ouvre), 0.0004 + 0.0004 * ouvre * s);
      poser(0, K(haut, 4), x, yh + 0.0042 * fin, z(yh + 0.0042 * fin), this.chair, -0.0005);
      poser(0, K(bas, 0), x, yb - 0.0006, z(yb), trait, -0.004 * ouvre - 0.0005);
      poser(0, K(bas, 1), x, yb + e * 0.6, z(yb), c.copy(trait).lerp(rose, ouvre), 0.0004 + 0.0006 * ouvre * s);
      poser(0, K(bas, 2), x, yb - 0.0016 * fin, z(yb - 0.0016 * fin), rose, 0.0006 + 0.0012 * ouvre * s);
      poser(0, K(bas, 3), x, yb - 0.0036 * fin, z(yb - 0.0036 * fin), c.copy(bord).lerp(rose, 0.5 * ouvre), 0.0005 + 0.0006 * ouvre * s);
      poser(0, K(bas, 4), x, yb - 0.0062 * fin, z(yb - 0.0062 * fin), this.chair, -0.0005); // se fond dans la peau
    }
    this.levres.fini();
    // dedans
    const D = this.dedans;
    const [cavite, dentsH, dentsB, langue] = D.liste;
    const fond = this._fond ??= new THREE.Color('#3a0f10');
    const parois = this._parois ??= new THREE.Color('#7a2b28');
    const email = this._email ??= new THREE.Color('#f5ece0');
    const gencive = this._gencive ??= new THREE.Color('#b9564f');
    const rougeL = this._langue ??= new THREE.Color('#cf5f58');
    const demi = Math.max(L.x, 0.012) * 1.12;
    const yHaut = 1.1075 + L.y + 0.004;
    const yBas = 1.1075 - L.z - 0.005;
    const grille = (b, f) => {
      for (let r = 0; r < b.rangs; r++) {
        for (let i = 0; i <= b.n; i++) f(b.debut + r * (b.n + 1) + i, (i / b.n) * 2 - 1, r / (b.rangs - 1));
      }
    };
    const zPeau = (x, y) => this.peauBas(x, y);
    grille(cavite, (k, u, v) => {
      // une coupe : bords contre la peau, fond en retrait
      const w = v * 2 - 1;
      const creux = (1 - u * u) * (1 - w * w);
      const x = u * demi;
      const y = mix(yHaut, yBas, v);
      poser(1, k, x, y, zPeau(x, y), c.copy(parois).lerp(fond, Math.min(1, creux * 1.6)), -0.0022 - 0.024 * creux);
    });
    // l'arcade dentaire suit la peau, en retrait : elle recule vers les coins et vers le menton
    const arc = (x) => -0.0038 - 2.5 * x * x;
    // une petite bouche ronde (soupir, surprise) cache les dents
    const montre = pas(0.6, 0.85, q.demi);
    grille(dentsH, (k, u, v) => {
      const x = u * demi * 0.86;
      const y = 1.1075 + L.w * Math.abs(u) ** 2.2 + mix(L.y + 0.003, mix(L.y + 0.0015, Math.min(L.y * 0.4, 0.001) - 0.0042 * (1 - 0.35 * u * u), montre), v);
      poser(1, k, x, y, zPeau(x, y), v < 0.2 ? gencive : email, arc(x) - 0.0012 * (1 - v));
    });
    grille(dentsB, (k, u, v) => {
      // serrées, elles touchent celles du haut ; sinon la mâchoire les emporte sous la lèvre
      const x = u * demi * 0.8;
      const sommet = mix(-L.z + 0.0012 * montre - 0.001 * (1 - montre), -0.0036, q.dents);
      const y = 1.1075 + L.w * Math.abs(u) ** 2.2 + mix(sommet, Math.min(sommet, -L.z) - 0.0035, v);
      poser(1, k, x, y, zPeau(x, y), v > 0.8 ? gencive : email, arc(x) - 0.0012);
    });
    grille(langue, (k, u, v) => {
      const x = u * demi * 0.6;
      const y = mix(1.1075 - L.z * 0.62, yBas, v) - 0.0015 * u * u;
      poser(1, k, x, y, zPeau(x, y), c.copy(rougeL).multiplyScalar(1 - 0.16 * Math.exp(-((u / 0.12) ** 2))), -0.0125 + 0.0065 * v * (1 - 0.5 * u * u) - 0.004 * u * u - 0.012 * q.dents);
    });
    D.fini();
  }

  // de loin (persoModele.js) : pas d'intérieur de bouche, globes allégés
  finesse(niveau) {
    this.dedans.maille.visible = !niveau;
    this.yeux.finesse(niveau);
  }

  crier(duree, dans, force) {
    this.vivant.crier(duree, dans, force);
  }

  parler(ouverture, humeur) {
    this.vivant.parler(ouverture, humeur);
  }

  // milieu des lèvres et sens du visage, en coordonnées de scène
  placeBouche(place, sens) {
    const l = (this._levres ??= [0, 0, 0]);
    this.local(0, 1.1075, 0.12, l, 0);
    this.group.updateWorldMatrix(true, false);
    place.fromArray(l).applyMatrix4(this.group.matrixWorld);
    sens.set(0, 0, 1).transformDirection(this.group.matrixWorld);
  }

  // mouvement de la poitrine pendant un soupir : 1 à l'inspiration, négatif quand il se relâche
  get poitrine() {
    return this.vivant.poitrine;
  }

  // va tout de suite à une expression (bancs de capture)
  figer(nom) {
    this.etat = this.vivant.figer(nom);
    this.yeux.figer(gesteYeux(this.etat));
    this.appliquer();
  }

  // nom : expression (expressions.js) ; ctx : { souffle, calme, tourne }
  update(dt, nom, ctx = {}) {
    this.etat = this.vivant.update(dt, nom, ctx);
    this.yeux.update(dt, gesteYeux(this.etat), ctx.tourne || 0);
    this.appliquer();
  }
}
