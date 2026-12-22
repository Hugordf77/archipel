// Coupe en pics du modèle renforcé (persoModele.js) : 88 mèches sculptées, chacune portée par sa courbe simulée
// (mechesSim.js, comme cheveuxVivants.js). Neuf repères le long de chaque mèche suivent la courbe ; chaque sommet est
// tenu par les deux repères qui l'encadrent (matrices d'habillage : la carte graphique fait le reste). Les petites mèches
// de la nuque, très serrées, suivent une voisine simulée. Au calme, la coupe est exactement celle du modèle.
import * as THREE from 'three';
import { LAYER_SHADOW } from '../../core/globals.js';
import { NOEUDS } from './mechesSim.js';
import { ChevelureSimulee } from './cheveuxVivants.js';
import { matiereModele, versTete, teinteModele, Matrices, maillageMatrices } from './persoModele.js';
import { Filaments, alea, melanger } from './filaments.js';
import { semerModele } from './semisModele.js';
import { PERSO } from './reglagesPerso.js';
import { mecheSousCasquette, plaquer } from '../../models/personnage/accessoires/casquette.js';
import { ID, GABARIT } from '../../models/personnage/commun.js';

const REPERES = 9; // par mèche
const E = NOEUDS - 1;
const SOUS = 0.78; // ton des mèches sculptées sous les cheveux (sous-couche à leur ombre)

// Catmull-Rom aux nœuds p (début o, en nombres) : valeur et dérivée en t (0 à 1)
function courbe(p, o, t, val, der) {
  const x = Math.min(E - 1e-6, t * E);
  const i = Math.floor(x);
  const f = x - i;
  for (let k = 0; k < 3; k++) {
    const a = o + i * 3 + k;
    const d1 = p[a];
    const d2 = p[a + 3];
    const d0 = i > 0 ? p[a - 3] : 2 * d1 - d2;
    const d3 = i + 2 <= E ? p[a + 6] : 2 * d2 - d1;
    const c1 = (d2 - d0) / 2;
    const c2 = d0 - 2.5 * d1 + 2 * d2 - 0.5 * d3;
    const c3 = (d3 - d0) / 2 + 1.5 * (d1 - d2);
    val[k] = d1 + f * (c1 + f * (c2 + f * c3));
    der[k] = (c1 + f * (2 * c2 + 3 * c3 * f)) * E;
  }
}

export class CheveuxModele extends ChevelureSimulee {
  // couleur, defaut : cheveux choisis au miroir et couleur du look par défaut ; chapeau : 'bob' ou
  // 'casquette', qui couvre le haut de la tête
  constructor(ch, modele, { couleur, defaut, chapeau = null }) {
    super();
    const bob = !!chapeau;
    // sous le bob (corps/index.js) : les mèches dont la racine tient dans le dôme, ou qui partent de sous le bord
    const sousBob = (x, y, z) => y < 1.312 || (x / 0.169) ** 2 + ((y - 1.33) / 0.113) ** 2 + ((z + 0.048) / 0.189) ** 2 < 0.8;
    const garde = !bob ? () => true : chapeau === 'casquette' ? mecheSousCasquette
      : (m) => m.groupe !== 'epi' && m.groupe !== 'dessus' && [0, 3, 6, 9, 12, 15, 18].every((i) => sousBob(m.axe[i], m.axe[i + 1], m.axe[i + 2]));
    // la casquette plaque ce qu'elle couvre : l'axe des mèches, leur maillage et les cheveux semés dessus
    const forme = chapeau === 'casquette' ? plaquer : (p) => p;
    this.forme = forme;
    this.chapeau = chapeau;
    this.meches = modele.meches.map((m, i) => ({ ...m, i })).filter(garde).map((m) => ({ ...m, noeuds: versTete(forme(m.axe)).pos }));
    // mèches simulées : toutes, sauf une petite de la nuque sur deux
    const simulees = this.meches.filter((m, i) => !/^N\d/.test(m.nom) || i % 2 === 0);
    const longueur = (p) => {
      let l = 0;
      for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]);
      return l;
    };
    for (const m of this.meches) {
      const ecart = (s) => (s === m ? -1 : [0, 1, 2].reduce((d, k) => d + (s.noeuds[k + 9] - m.noeuds[k + 9]) ** 2, 0));
      const g = simulees.reduce((a, s) => (ecart(s) < ecart(a) ? s : a));
      m.guide = simulees.indexOf(g);
      m.part = g === m ? 1 : Math.min(1.2, longueur(m.noeuds) / longueur(g.noeuds));
    }
    this.preparer(ch, simulees.flatMap((m) => [...m.noeuds]), simulees.map((m) => m.groupe));

    // repères de repos : centre et sens de la mèche
    const n = this.meches.length * REPERES;
    this.centre = new Float32Array(n * 3);
    this.sens = new Float32Array(n * 3);
    const v = [0, 0, 0];
    const d = [0, 0, 0];
    this.meches.forEach((m, j) => {
      for (let r = 0; r < REPERES; r++) {
        courbe(m.noeuds, 0, r / (REPERES - 1), v, d);
        this.centre.set(v, (j * REPERES + r) * 3);
        this.sens.set(d, (j * REPERES + r) * 3);
      }
    });
    this.matrices = new Matrices(n + 1); // (la dernière, fixe : la calotte)
    this.ecarts = new Float32Array(NOEUDS * 3);

    const teintes = ['Cheveux', 'CheveuxCalotte'].map((nom) => teinteModele(modele.teintes[nom][0], couleur, defaut));
    this.geometries = modele.niveaux.map((pieces) => this.geometrie(pieces, teintes, bob));
    this.mat = matiereModele(modele, 'cheveux', { id: ID.hair, brins: true });
    this.mesh = maillageMatrices(this.geometries[0], this.mat, this.matrices);
    this.mesh.name = 'cheveux';
    this.mesh.layers.enable(LAYER_SHADOW);
    // cheveux un par un et duvet (filaments.js ; bascule `fils`) : créés à la première image où ils sont demandés
    this.fils = null;
    this.source = () => this.semer(modele.niveaux[0].get('Cheveux'), teintes[0]);
    this.noeuds = new Float32Array(this.meches.length * NOEUDS * 3);
  }

  // cheveux plantés sur les mèches affichées
  semer(piece, teinte) {
    const r = alea(51);
    const v = [0, 0, 0];
    const d = [0, 0, 0];
    const meches = this.meches.map((m) => ({
      i: m.i,
      courbe(t, C, T) {
        courbe(m.noeuds, 0, Math.min(t, 1), v, d);
        C.fromArray(v);
        T.fromArray(d);
        if (t > 1) C.addScaledVector(T, t - 1);
        T.normalize();
      },
    }));
    const tete = new THREE.Vector3(...versTete([0, GABARIT.HC, -0.02]).pos);
    const { cheveux, duvet } = semerModele(meches, { ...piece, pos: versTete(this.forme(piece.pos)).pos }, tete, r);
    if (this.chapeau === 'casquette') {
      // ils flottent un peu autour de leur mèche : plaqués à leur tour, dans le repère du modèle et retour
      const o = versTete([0, 0, 0]).pos;
      const e = versTete([1, 1, 1]).pos.map((v, k) => v - o[k]);
      for (const f of [...cheveux, ...duvet]) {
        for (const p of f.p) {
          const q = versTete(plaquer([0, 1, 2].map((k) => (p.getComponent(k) - o[k]) / e[k]))).pos;
          p.set(q[0], q[1], q[2]);
        }
      }
    }
    const c = [teinte.r, teinte.g, teinte.b];
    return { cheveux: melanger(cheveux, r), duvet, r, teinte: () => c, rangs: this.meches.map((m, j) => j), nb: this.meches.length, repos: this.meches.flatMap((m) => [...m.noeuds]) };
  }

  majFils(dt, vent) {
    const veut = PERSO.fils > 0;
    if (veut && !this.fils) this.fils = new Filaments(this.ch, this.source());
    if (this.fils) this.fils.mesh.visible = veut;
    this.mat.uniforms.uSousFils.value = veut ? SOUS : 1;
    if (!veut) return;
    // nœuds du moment de chaque mèche : les siens, ou ceux de la voisine qu'elle suit
    const { p, repos } = this.sim;
    const n = NOEUDS * 3;
    this.meches.forEach((m, j) => {
      for (let k = 0; k < n; k++) this.noeuds[j * n + k] = m.noeuds[k] + (p[m.guide * n + k] - repos[m.guide * n + k]) * m.part;
    });
    this.fils.update(this.noeuds, this.air(vent, dt), dt);
  }

  geometrie(pieces, teintes, bob) {
    const pos = [];
    const nor = [];
    const uv = [];
    const col = [];
    const brin = [];
    const si = [];
    const sw = [];
    const idx = [];
    const rang = new Map(this.meches.map((m, j) => [m.i, j]));
    const fixe = this.meches.length * REPERES;
    const v = [0, 0, 0];
    const d = [0, 0, 0];
    ['Cheveux', 'CheveuxCalotte'].forEach((nom, c) => {
      const g = pieces.get(nom);
      const q = versTete(this.forme(g.pos), g.nor);
      const base = pos.length / 3;
      const garde = [];
      for (let i = 0; i < g.pos.length / 3; i++) {
        const j = g.meche ? rang.get(Math.round(g.meche[i * 2])) : -1;
        garde.push(j !== undefined);
        const t = g.meche ? Math.min(1, Math.max(0, g.meche[i * 2 + 1])) : 0;
        // sous le chapeau, la calotte rentre un peu
        const k = bob && c ? 0.95 : 1;
        pos.push(q.pos[i * 3] * k, q.pos[i * 3 + 1] * k, q.pos[i * 3 + 2] * k);
        nor.push(q.nor[i * 3], q.nor[i * 3 + 1], q.nor[i * 3 + 2]);
        uv.push(g.uv[i * 2], g.uv[i * 2 + 1]);
        col.push(teintes[c].r, teintes[c].g, teintes[c].b);
        if (j >= 0) {
          courbe(this.meches[j].noeuds, 0, t, v, d);
          const l = Math.hypot(...d) || 1;
          brin.push(d[0] / l, d[1] / l, d[2] / l, t);
          const x = Math.min(REPERES - 1 - 1e-4, t * (REPERES - 1));
          const r = Math.floor(x);
          si.push(j * REPERES + r, j * REPERES + r + 1, 0, 0);
          sw.push(1 - (x - r), x - r, 0, 0);
        } else {
          // calotte : brins qui descendent le long du crâne
          const [nx, ny, nz] = nor.slice(-3);
          const l = Math.hypot(nx * ny, 1 - ny * ny, nz * ny) || 1;
          brin.push((nx * ny) / l, (ny * ny - 1) / l, (nz * ny) / l, 0.1);
          si.push(fixe, 0, 0, 0);
          sw.push(1, 0, 0, 0);
        }
      }
      for (let i = 0; i < g.idx.length; i += 3) if (garde[g.idx[i]]) idx.push(base + g.idx[i], base + g.idx[i + 1], base + g.idx[i + 2]);
    });
    const geo = new THREE.BufferGeometry();
    const f32 = (nom, q, k) => geo.setAttribute(nom, new THREE.BufferAttribute(Float32Array.from(q), k));
    f32('position', pos, 3);
    f32('normal', nor, 3);
    f32('aCarte', uv, 2);
    f32('color', col, 3);
    geo.setAttribute('aSeconde', geo.attributes.color);
    f32('aBrin', brin, 4);
    f32('skinWeight', sw, 4);
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(si), 4));
    geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1));
    return geo;
  }

  update(dt, temps, vent, vel = null) {
    this.avancer(dt, temps, vent, vel);
    this.poser();
    this.majFils(dt, vent);
  }

  // matrices des repères : translation de l'écart, rotation la plus courte du sens de repos vers le nouveau
  poser() {
    const { p, repos } = this.sim;
    const M = this.matrices.boneMatrices;
    const { centre, sens, ecarts } = this;
    const v = this._v ??= [0, 0, 0];
    const d = this._d ??= [0, 0, 0];
    for (let j = 0; j < this.meches.length; j++) {
      const m = this.meches[j];
      const o = m.guide * NOEUDS * 3;
      for (let k = 0; k < NOEUDS * 3; k++) ecarts[k] = (p[o + k] - repos[o + k]) * m.part;
      for (let r = 0; r < REPERES; r++) {
        courbe(ecarts, 0, r / (REPERES - 1), v, d);
        const b = (j * REPERES + r) * 3;
        const [cx, cy, cz] = [centre[b], centre[b + 1], centre[b + 2]];
        let [sx, sy, sz] = [sens[b], sens[b + 1], sens[b + 2]];
        let [tx, ty, tz] = [sx + d[0], sy + d[1], sz + d[2]];
        let l = 1 / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1);
        sx *= l; sy *= l; sz *= l;
        l = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1);
        tx *= l; ty *= l; tz *= l;
        const c = sx * tx + sy * ty + sz * tz;
        const wx = sy * tz - sz * ty;
        const wy = sz * tx - sx * tz;
        const wz = sx * ty - sy * tx;
        const h = 1 / Math.max(0.05, 1 + c);
        const a = (j * REPERES + r) * 16;
        M[a] = c + wx * wx * h;
        M[a + 1] = wx * wy * h + wz;
        M[a + 2] = wx * wz * h - wy;
        M[a + 4] = wx * wy * h - wz;
        M[a + 5] = c + wy * wy * h;
        M[a + 6] = wy * wz * h + wx;
        M[a + 8] = wx * wz * h + wy;
        M[a + 9] = wy * wz * h - wx;
        M[a + 10] = c + wz * wz * h;
        for (let k = 0; k < 3; k++) M[a + 12 + k] = this.centre[b + k] + v[k] - (M[a + k] * cx + M[a + 4 + k] * cy + M[a + 8 + k] * cz);
      }
    }
    this.matrices.envoyer();
  }

  // rend la coupe du modèle (bascule `meches` coupée) ; la simulation repartira de la coiffure
  rendre() {
    if (!this.actif) return;
    this.actif = false;
    this.vu = false;
    this.sim.p.set(this.sim.repos);
    this.poser();
    if (this.fils) this.fils.mesh.visible = false;
    this.mat.uniforms.uSousFils.value = 1;
  }

  finesse(niveau) {
    this.mesh.geometry = this.geometries[niveau];
  }

  dispose() {
    this.fils?.dispose();
    this.fils = null;
    this.mesh.parent?.remove(this.mesh);
    for (const g of this.geometries) g.dispose();
    this.mat.dispose();
    this.matrices.dispose();
  }
}
