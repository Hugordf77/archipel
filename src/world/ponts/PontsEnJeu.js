// Les ponts en jeu : données dans ponts.js, dessin dans pierre.js et bois.js. Créés et mis à jour par IslandManager.
// Un pont est bâti par tronçons d'environ 8 m, à trois niveaux de détail selon la distance, quelques
// millisecondes par image, pour ne jamais figer le jeu. Le passage (planchers, parapets, piles) existe dès le départ, avant le dessin.
import * as THREE from 'three';
import { mulberry32 } from '../../core/random.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { BuilderM } from '../../models/kit/maison/matiere.js';
import { reprendreHasard } from '../../models/kit/maison/pieces.js';
import { addObstacles, addPlanchers } from '../navigation.js';
import { PONTS, nbTroncons, obstacles, plancher, repere } from './ponts.js';
import { piecesPierre } from './pierre.js';
import { piecesBois } from './bois.js';

const MS = 3; // ms de construction par image
const PRES = 70; // m : pierres en relief
const PRES_ROYAL = 55; // m : le Grand Pont, plus chargé, y passe plus tard
const MOYEN = 260; // m : pierres à plat
const MARGE = 1.18; // un niveau se garde un peu plus loin qu'il ne se prend
const VUE = { pierre: 3200, bois: 900 };

export const piecesDe = (P) => (P.type === 'bois' ? piecesBois(P) : piecesPierre(P));

// Chantier du tronçon [u0, u1[ au niveau niv (0 près, 1 à plat, 2 loin) : avancer(ms) y travaille ce temps au plus et dit
// s'il est fini ; geometrie() l'assemble (null si le tronçon est vide)
export function chantier(P, u0, u1, niv) {
  const b = new BuilderM();
  const hasard = mulberry32(Math.round((u0 + 500) * 100));
  const L = piecesDe(P).filter((q) => q.u >= u0 && q.u < u1);
  let i = 0;
  reprendreHasard();
  return {
    avancer(ms = Infinity) {
      const fin = performance.now() + ms;
      while (i < L.length) {
        L[i++].faire(b, niv, hasard);
        if (i % 8 === 0 && performance.now() > fin) break;
      }
      return i >= L.length;
    },
    geometrie: () => (b.parts.length ? b.build() : null),
  };
}
export function troncon(P, u0, u1, niv) {
  const c = chantier(P, u0, u1, niv);
  c.avancer();
  return c.geometrie();
}

// bornes des tronçons d'un pont ; assez larges aux bouts pour ne rien perdre
export function tronconsDe(P) {
  const R = repere(P);
  const n = nbTroncons(P);
  return Array.from({ length: n }, (_, k) => [k ? R.a + (R.long * k) / n : R.a - 9, k < n - 1 ? R.a + (R.long * (k + 1)) / n : R.b + 9]);
}

export class PontsEnJeu {
  constructor({ root, material }) {
    this.material = material;
    this.chantier = null;
    this.stats = { batis: 0, pireMs: 0 };
    this.ponts = PONTS.map((P) => {
      const R = repere(P);
      const groupe = new THREE.Group();
      groupe.name = P.id;
      groupe.position.set(R.ox, 0, R.oz);
      groupe.rotation.y = R.rot;
      groupe.visible = false;
      root.add(groupe);
      addPlanchers([plancher(P)]);
      addObstacles(obstacles(P));
      const troncons = tronconsDe(P).map(([u0, u1]) => ({ u0, u1, meshes: [null, null, null], vides: [false, false, false], vu: -1 }));
      return { P, R, groupe, troncons };
    });
  }

  // position du joueur (monde)
  update(px, pz) {
    let travail = null; // le tronçon le plus pressé
    for (const o of this.ponts) {
      const { P, R, groupe, troncons } = o;
      const [u, v] = R.local(px, pz);
      groupe.visible = Math.hypot(Math.max(R.a - u, 0, u - R.b), v) < VUE[P.type];
      if (!groupe.visible) continue;
      const pres = P.royal ? PRES_ROYAL : PRES;
      for (const t of troncons) {
        const d = Math.hypot(Math.max(t.u0 - u, 0, u - t.u1), v);
        const garde = (k) => (t.vu === k ? MARGE : 1);
        const niv = d < pres * garde(0) ? 0 : d < MOYEN * garde(1) ? 1 : 2;
        // d'abord tout le pont au niveau du lointain (jamais de morceau qui flotte), puis le bon niveau, du plus proche au plus loin
        const nu = !t.meshes.some(Boolean) && !t.vides[2];
        const rang = nu ? d - 1e6 : d;
        if ((nu || (!t.meshes[niv] && !t.vides[niv])) && (!travail || rang < travail.d)) travail = { o, t, niv: nu ? 2 : niv, d: rang };
        // en attendant le bon niveau, le meilleur de ceux qui sont là
        const vu = [niv, 1, 2, 0].find((k) => t.meshes[k]) ?? -1;
        if (vu !== t.vu) {
          t.vu = vu;
          t.meshes.forEach((m, k) => { if (m) m.visible = k === vu; });
        }
        // le relief de près est lourd : rendu dès qu'on s'éloigne
        if (t.meshes[0] && t.vu !== 0 && d > pres * 2) {
          t.meshes[0].geometry.dispose();
          groupe.remove(t.meshes[0]);
          t.meshes[0] = null;
        }
      }
    }
    if (travail || this.chantier) this.batir(travail);
  }

  // un seul chantier à la fois, MS millisecondes par image, puis une image pour l'assembler
  batir(travail) {
    const t0 = performance.now();
    const C = this.chantier;
    if (!C) {
      const { o, t, niv } = travail;
      this.chantier = { o, t, niv, c: chantier(o.P, t.u0, t.u1, niv), fini: false };
    } else if (!C.fini) C.fini = C.c.avancer(MS);
    else {
      this.chantier = null;
      const geo = C.c.geometrie();
      if (geo) {
        geo.boundingSphere.radius *= 1.1; // la courbure du monde abaisse le lointain
        const m = new THREE.Mesh(geo, this.material);
        m.layers.enable(LAYER_SHADOW);
        m.visible = false;
        C.t.meshes[C.niv] = m;
        C.o.groupe.add(m);
        this.stats.batis++;
      } else C.t.vides[C.niv] = true;
    }
    this.stats.pireMs = Math.max(this.stats.pireMs, performance.now() - t0);
  }
}
