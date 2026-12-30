// Deux joueurs d'échecs dans le coin bas du bar, monde blanc seulement (demande de l'utilisateur, 24/12/2026 : « même si les
// PNJ ne sont pas modélisés »). Ce sont des mannequins de formes simples, provisoires, à remplacer par de vrais PNJ. Ils rejouent
// une vraie partie (partie.js) : chacun réfléchit, la main au menton, prend la pièce, la pose, puis attend.
// Repère local : centre de la table au sol ; les Blancs sont assis en +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { ECHECS as E } from './plan.js';
import { COUPS, debut, gestes, poser } from './partie.js';
import { Mannequin } from './mannequin.js';

const CASE = 0.07;
const DAMIER = E.plateau + 0.024; // dessus de l'échiquier
export const DUREE = { reflechit: [1.6, 4.5], va: 0.65, porte: 0.75, lache: 0.2, fin: 9 };
const { lerp, clamp } = THREE.MathUtils;
const doux = (t) => t * t * (3 - 2 * t);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const centre = (c, r, v = V()) => v.set((c - 3.5) * CASE, DAMIER, (3.5 - r) * CASE);
// pièces prises : alignées à la main droite de celui (camp) qui les a gagnées
const rebut = (camp, n, v) => v.set((n % 2 ? 0.335 : 0.31) * (camp ? -1 : 1), E.plateau, (camp ? -1 : 1) * (0.3 - n * 0.034));

function geometriesPieces() {
  const tour = (l) => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const pied = [[0, 0], [0.024, 0], [0.024, 0.008], [0.014, 0.016]];
  const boite = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const fondre = (...l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));
  return {
    P: tour([...pied, [0.008, 0.034], [0.013, 0.038], [0.012, 0.05], [0, 0.056]]),
    T: tour([...pied, [0.013, 0.044], [0.019, 0.05], [0.019, 0.064], [0.012, 0.064], [0.012, 0.058], [0, 0.058]]),
    F: tour([...pied, [0.009, 0.05], [0.014, 0.055], [0.012, 0.07], [0.004, 0.08], [0, 0.084]]),
    D: tour([...pied, [0.01, 0.062], [0.019, 0.082], [0.012, 0.082], [0, 0.094]]),
    R: fondre(tour([...pied, [0.011, 0.066], [0.018, 0.084], [0, 0.09]]), boite(0.006, 0.026, 0.006, 0, 0.1, 0), boite(0.018, 0.006, 0.006, 0, 0.104, 0)),
    C: fondre(tour([...pied, [0.013, 0.026], [0, 0.028]]), boite(0.016, 0.044, 0.02, 0, 0.044, 0.004), boite(0.015, 0.016, 0.036, 0, 0.062, -0.008)),
  };
}

export class PartieEchecs {
  // objets : table, échiquier et pièces de Blender (objets.js) ; sans eux, des formes simples
  constructor(scene, formes, objets = null) {
    const mat = (color) => toonMaterial({ color, rough: 1, rim: 0, pigment: 0 });
    const [blanc, clair, gris, sombre] = [0xffffff, 0xe4e6e8, 0x9aa1a8, 0x4d545b].map(mat);
    const groupe = (this.groupe = new THREE.Group());
    groupe.name = 'partie d’échecs';
    groupe.position.set(E.x, E.y, E.z);
    const maille = (g, m, ombre = true) => {
      const o = new THREE.Mesh(g, m);
      if (ombre) o.layers.enable(LAYER_SHADOW);
      groupe.add(o);
      return o;
    };
    const boite = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const cote = E.table * 2;
    if (objets) maille(objets.echiquier.geo, objets.echiquier.mat).position.y = E.plateau;
    else {
      maille(mergeGeometries([
        boite(cote, 0.04, cote, 0, E.plateau - 0.02, 0),
        boite(0.1, E.plateau - 0.08, 0.1, 0, (E.plateau - 0.04) / 2 + 0.02, 0),
        boite(0.42, 0.04, 0.42, 0, 0.02, 0),
        ...[-1, 1].flatMap((s) => [boite(0.36, 0.05, 0.34, 0, E.assise - 0.025, s * E.recul), ...[-1, 1].map((c) => boite(0.05, E.assise - 0.05, 0.28, c * 0.14, (E.assise - 0.05) / 2, s * E.recul))]),
      ]), blanc);
      maille(boite(CASE * 8 + 0.03, 0.022, CASE * 8 + 0.03, 0, E.plateau + 0.011, 0), clair, false);
      const cases = [];
      for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) if ((c + r) % 2 === 0) cases.push(boite(CASE, 0.002, CASE, (c - 3.5) * CASE, DAMIER - 0.001, (3.5 - r) * CASE));
      maille(mergeGeometries(cases), gris, false);
    }

    this.pieces = debut();
    const moules = objets ? null : geometriesPieces();
    for (const p of this.pieces) {
      const o = objets?.[p.type + p.camp];
      p.maille = o ? maille(o.geo, o.mat) : maille(moules[p.type], p.camp ? sombre : blanc);
      p.maille.rotation.y = p.camp ? Math.PI : 0;
    }
    // les Blancs en +z, les Noirs en face ; mains posées au bord de la table
    this.joueurs = [1, -1].map((s, i) => new Mannequin(formes, {
      x: E.x, y: E.y, z: E.z + s * E.recul, cap: s > 0 ? Math.PI : 0, assise: E.assise, graine: i,
      repos: { y: E.plateau + 0.035, z: E.recul - E.table + 0.06 }, teinte: i ? 0xc9ced3 : 0xffffff, buste: i ? 0xaab1b8 : 0xf2f3f4,
    }));
    this.t = 0;
    this.recommencer();
    scene.add(groupe);
  }

  recommencer() {
    debut().forEach((d, i) => Object.assign(this.pieces[i], d));
    for (const p of this.pieces) centre(p.c, p.r, p.maille.position);
    this.coup = 0;
    this.camp = 0;
    this.file = null;
    this.phase = 'reflechit';
    this.reste = DUREE.reflechit[0];
    this.main = null;
  }

  // main du joueur qui a le trait : va à la pièce, la porte en cloche, la lâche, puis la pièce suivante
  suivant() {
    if (this.phase === 'reflechit') {
      if (this.coup === COUPS.length) return this.recommencer();
      this.file = gestes(this.pieces, COUPS[this.coup]);
      return this.partir();
    }
    const g = this.file[0];
    if (this.phase === 'va') {
      this.depart = g.piece.maille.position.clone();
      this.arrivee = g.prise !== undefined ? rebut(this.camp ? 1 : 0, g.prise, V()) : centre(g.c, g.r);
      this.passer('porte');
    } else if (this.phase === 'porte') {
      poser(g);
      g.piece.maille.position.copy(this.arrivee);
      this.file.shift();
      if (this.file.length) this.partir();
      else this.passer('lache');
    } else {
      this.camp = 1 - this.camp;
      this.coup++;
      this.main = null;
      this.passer('reflechit');
      this.reste = this.coup === COUPS.length ? DUREE.fin : lerp(...DUREE.reflechit, 0.5 + 0.5 * Math.sin(this.coup * 7.3));
    }
  }

  partir() {
    this.depart = this.joueurs[this.camp].mainMonde().sub(this.groupe.position);
    this.arrivee = this.file[0].piece.maille.position.clone().add(V(0, PRISE, 0));
    this.passer('va');
  }

  passer(phase) {
    this.phase = phase;
    this.reste = DUREE[phase] ?? 0;
  }

  // la partie s'arrête, les deux joueurs regardent « vers »
  figer(dt, vers) {
    for (const j of this.joueurs) {
      if (!j.gestes.droite?.ferme) j.gestes.droite = null;
      j.gestes.menton = false;
      j.gestes.vise = vers;
      j.tord = 1;
      j.update(dt);
    }
  }

  update(dt) {
    for (const j of this.joueurs) j.tord = 0;
    this.t += dt;
    this.reste -= dt;
    if (this.reste <= 0) this.suivant();
    if (this.phase === 'va' || this.phase === 'porte') {
      const k = doux(clamp(1 - this.reste / DUREE[this.phase], 0, 1));
      this.main = (this.main ?? V()).lerpVectors(this.depart, this.arrivee, k);
      this.main.y += Math.sin(Math.PI * k) * 0.1;
      if (this.phase === 'porte') {
        this.file[0].piece.maille.position.copy(this.main);
        this.main.y += PRISE;
      }
    }
    const fini = this.coup === COUPS.length;
    this.joueurs.forEach((j, i) => {
      const trait = this.camp === i && !fini;
      const G = j.gestes;
      // celui qui attend lève parfois les yeux vers son adversaire ; à la fin, ils se regardent
      const leve = fini || (!trait && Math.sin(this.t * 0.7 + i * 2) > 0.55);
      G.droite = trait && this.main ? { p: this.main.clone().add(this.groupe.position), ferme: true } : null;
      G.menton = trait && this.phase === 'reflechit';
      G.vise = leve ? this.joueurs[1 - i].teteMonde() : (trait && this.main ? this.main : TABLIER).clone().add(this.groupe.position);
      j.update(dt);
    });
  }
}
const PRISE = 0.075; // la main tient la pièce par le haut
const TABLIER = V(0, DAMIER, 0);
