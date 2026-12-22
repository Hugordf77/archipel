// Effets visibles d'un coup d'épée selon la matière touchée (gameplay/contactLame.js → render/particulesCoup.js).
// Étape 2 du chantier (captures/effets-epee/prompt.md) : air entraîné par la lame, et au contact une petite
// poussière de la couleur de la matière. Étincelles, copeaux, brins, gouttes : étapes 3 à 5.
import * as THREE from 'three';
import { U, ORIGIN } from '../core/globals.js';
import { groundAt, waterDepth } from '../world/navigation.js';
import { matiereDuSol } from '../world/matieres.js';
import { ParticulesCoup, FORME } from '../render/particulesCoup.js';

// force de chaque coup : diagonal, latéral, inverse, ample, sauté
export const FORCE = [0.6, 0.7, 0.8, 1, 1.35];
// au contact : nombre de bouffées et de grains, éclat de la couleur (la poussière est plus pâle que sa matière),
// opacité des bouffées, vent suivi
export const POUSSIERE = {
  pierre: { voiles: 9, grains: 22, pale: 0.3, opacite: 0.62, vent: 0.5 },
  metal: { voiles: 1, grains: 4, pale: 0.2, opacite: 0.15, vent: 0.5 },
  bois: { voiles: 5, grains: 20, pale: 0.35, opacite: 0.42, vent: 0.5 },
  enduit: { voiles: 9, grains: 20, pale: 0.3, opacite: 0.62, vent: 0.5 },
  brique: { voiles: 8, grains: 22, pale: 0.2, opacite: 0.58, vent: 0.5 },
  vegetal: { voiles: 0, grains: 8, pale: 0, opacite: 0, vent: 0.4 },
  herbe: { voiles: 1, grains: 10, pale: 0, opacite: 0.12, vent: 0.4 },
  terre: { voiles: 7, grains: 22, pale: 0.1, opacite: 0.55, vent: 0.6 },
  sable: { voiles: 8, grains: 30, pale: 0.05, opacite: 0.55, vent: 0.7 },
  eau: { voiles: 2, grains: 14, pale: 0.7, opacite: 0.25, vent: 0.3 },
};
// lueur au contact : couleur, force, portée (m), durée (s), taille de l'éclat visible (m)
const CHAUD = [1, 0.78, 0.52];
const PALE = [0.95, 0.93, 0.85];
export const LUEUR = {
  pierre: [CHAUD, 3.4, 3, 0.16, 0.6],
  metal: [CHAUD, 4.6, 3.4, 0.18, 0.75],
  brique: [CHAUD, 2.4, 2.8, 0.14, 0.45],
  enduit: [PALE, 2.2, 2.6, 0.12, 0.32],
  bois: [PALE, 2, 2.6, 0.11, 0.3],
  vegetal: [PALE, 1.2, 2.2, 0.1, 0.2],
  herbe: [PALE, 1.2, 2.4, 0.1, 0.18],
  terre: [PALE, 1.8, 2.6, 0.12, 0.25],
  sable: [PALE, 2, 2.8, 0.12, 0.28],
  eau: [[0.7, 0.93, 1], 2.4, 3, 0.14, 0.3],
};
const LAME = [0.78, 0.9, 1]; // lueur qui suit la lame
const AIR = 5; // grains entraînés par mètre parcouru par la pointe
const alea = (a, b) => a + Math.random() * (b - a);

export class EffetsCoup {
  constructor(game) {
    this.game = game;
    this.particules = new ParticulesCoup();
    game.overlayScene?.add(this.particules.mesh);
    this.reste = 0;
    // la lumière du coup : une seule à la fois, celle du contact prend la place de celle de la lame
    this.lueur = { x: 0, y: 0, z: 0, coul: LAME, force: 0, portee: 2, t: 1, vie: 1, choc: false };
    this._c = new THREE.Color();
  }

  allumer(x, y, z, coul, force, portee, vie, choc) {
    const l = this.lueur;
    if (!choc && l.choc && l.t < l.vie) return;
    l.x = x;
    l.y = y;
    l.z = z;
    l.coul = coul;
    l.force = force;
    l.portee = portee;
    l.vie = vie;
    l.choc = choc;
    l.t = 0;
  }

  // air : quelques poussières en suspension, entraînées puis abandonnées par la lame
  souffle(arc, avant, dt, force) {
    let f = avant;
    const parS = arc.length / Math.max(dt, 1e-4);
    for (const e of arc) {
      const P = e.pointe, p = f.pointe, B = e.base;
      const d = Math.hypot(P[0] - p[0], P[1] - p[1], P[2] - p[2]);
      this.reste += d * AIR * force;
      while (this.reste >= 1) {
        this.reste--;
        const s = Math.sqrt(alea(0.2, 1));
        const u = Math.random();
        const x = B[0] + (P[0] - B[0]) * s, y = B[1] + (P[1] - B[1]) * s, z = B[2] + (P[2] - B[2]) * s;
        const k = alea(0.1, 0.24) * parS * s;
        const c = U.uSunGlow.value;
        this.particules.naitre(FORME.grain, x - (P[0] - p[0]) * u, y - (P[1] - p[1]) * u, z - (P[2] - p[2]) * u,
          (P[0] - p[0]) * k + alea(-0.3, 0.3), (P[1] - p[1]) * k + alea(-0.2, 0.35), (P[2] - p[2]) * k + alea(-0.3, 0.3),
          alea(0.3, 0.75), 0.15, 5.5, alea(0.0025, 0.0055), 0, 0.5 + c.r * 0.45, 0.5 + c.g * 0.42, 0.45 + c.b * 0.4, alea(0.35, 0.7), 1);
      }
      f = e;
    }
    if (!arc.length) return;
    const { base: B, pointe: P } = arc[arc.length - 1];
    this.allumer(B[0] + (P[0] - B[0]) * 0.8, B[1] + (P[1] - B[1]) * 0.8, B[2] + (P[2] - B[2]) * 0.8, LAME, 0.9 * force, 2.4, 0.1, false);
  }

  // couleur affichée du sol à l'endroit du contact
  couleurSol(matiere, out) {
    if (matiere === 'sable') return out.copy(U.uSandColor.value);
    if (matiere === 'herbe') return out.copy(U.uSolHerbe.value);
    if (matiere === 'eau') return out.copy(U.uWaterShallow.value).lerp(_blanc, 0.5);
    if (matiere === 'bois') return out.set('#b98d66');
    if (matiere === 'terre') return out.set('#a98f72');
    return matiere === 'brique' ? out.set('#c98d73') : out.set('#c2b8aa');
  }

  // la lame touche : c, contact de contactLame.js
  impact(c, force) {
    const R = POUSSIERE[c.matiere];
    if (!R) return;
    if (c.sol && force > 1.2) this.anneau(c.x, c.y, c.z, c.matiere);
    const col = this._c;
    if (c.r < 0) this.couleurSol(c.matiere, col);
    else col.setRGB(c.r, c.g, c.b);
    col.lerp(_blanc, R.pale);
    const P = this.particules;
    const v = Math.hypot(c.vx, c.vy, c.vz) || 1;
    // sens de départ : la lame renvoyée par la surface, en partie couchée le long d'elle
    const vn = c.vx * c.nx + c.vy * c.ny + c.vz * c.nz;
    const tx = (c.vx - vn * c.nx) / v, ty = (c.vy - vn * c.ny) / v, tz = (c.vz - vn * c.nz) / v;
    const elan = Math.min(1.5, Math.max(0.6, v / 8)) * (0.6 + 0.4 * force);
    const sol = c.sol ? c.y : this.game.player.pos.y;
    const x = c.x + c.nx * 0.02, y = c.y + c.ny * 0.02, z = c.z + c.nz * 0.02;
    const [teinte, eclat, portee, duree, taille] = LUEUR[c.matiere];
    // un peu devant la surface : la lumière la rase et montre son relief
    this.allumer(c.x + c.nx * 0.22, c.y + c.ny * 0.22, c.z + c.nz * 0.22, teinte, eclat * force, portee * (0.8 + 0.2 * force), duree, true);
    P.naitre(FORME.eclat, x + c.nx * 0.03, y + c.ny * 0.03, z + c.nz * 0.03, 0, 0, 0, duree * 0.8, 0, 1, taille * 0.8 * force, taille * 0.5 * force, teinte[0], teinte[1], teinte[2], Math.min(1.2, 0.35 + eclat * 0.22));
    for (let i = 0, n = Math.round(R.voiles * (0.6 + 0.4 * force)); i < n; i++) {
      const a = alea(0.5, 1.5) * elan, b = alea(0.5, 2.2) * elan;
      P.naitre(FORME.voile, x, y, z, c.nx * a + tx * b + alea(-0.8, 0.8), c.ny * a + ty * b + alea(-0.1, 0.9), c.nz * a + tz * b + alea(-0.8, 0.8),
        alea(0.5, 1.15), 0.25, 4.5, alea(0.05, 0.1), alea(0.16, 0.34) * (0.7 + 0.5 * force), col.r, col.g, col.b, R.opacite * alea(0.7, 1), R.vent, -Infinity, 0, alea(-0.6, 0.6));
    }
    for (let i = 0, n = Math.round(R.grains * (0.5 + 0.5 * force)); i < n; i++) {
      const a = alea(0.6, 2.6) * elan, b = alea(0.4, 3.2) * elan;
      const l = alea(0.8, 1.05);
      P.naitre(FORME.grain, x, y, z, c.nx * a + tx * b + alea(-0.9, 0.9), c.ny * a + ty * b + alea(0, 1.5), c.nz * a + tz * b + alea(-0.9, 0.9),
        alea(0.35, 0.9), 9.81, alea(1, 2.2), alea(0.005, 0.014), 0, col.r * l, col.g * l, col.b * l, 0.95, R.vent * 0.3, sol, 0.25);
    }
  }

  // coup sauté : la poussière du sol chassée en anneau autour du point de choc
  anneau(x, y, z, matiere, n = 14) {
    const R = POUSSIERE[matiere];
    const c = this.couleurSol(matiere, this._c).lerp(_blanc, R.pale);
    const a0 = Math.random() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + alea(-0.35, 0.35)) / n) * Math.PI * 2;
      const v = alea(2.2, 4.2);
      this.particules.naitre(FORME.voile, x + Math.cos(a) * 0.12, y + 0.05, z + Math.sin(a) * 0.12, Math.cos(a) * v, alea(0.15, 0.7), Math.sin(a) * v,
        alea(0.5, 1.05), 0.2, 4.2, alea(0.06, 0.1), alea(0.2, 0.38), c.r, c.g, c.b, R.opacite * alea(0.6, 0.95), R.vent, -Infinity, 0, alea(-0.8, 0.8));
    }
  }

  // le pied qui pousse au départ d'un coup : un peu du sol de l'endroit, vers l'arrière (sens dx, dz)
  pousse(x, y, z, dx, dz) {
    const g = groundAt(x, z, y + 0.3);
    const m = matiereDuSol(g.surface, { chemin: g.deck ? null : this.game.chemins?.styleEn?.(x, z), eau: g.deck ? 0 : waterDepth(x, z) });
    const c = this.couleurSol(m, this._c);
    const poudre = m === 'sable' || m === 'terre';
    for (let i = 0; i < (poudre ? 3 : m === 'herbe' || m === 'eau' ? 0 : 1); i++) {
      this.particules.naitre(FORME.voile, x, g.y + 0.04, z, dx * alea(0.3, 1) + alea(-0.2, 0.2), alea(0.1, 0.4), dz * alea(0.3, 1) + alea(-0.2, 0.2),
        alea(0.35, 0.7), 0.2, 4.5, 0.05, alea(0.1, 0.2), c.r, c.g, c.b, poudre ? 0.4 : 0.2, 0.5, -Infinity, 0, alea(-0.6, 0.6));
    }
    for (let i = 0; i < (poudre ? 9 : 4); i++) {
      this.particules.naitre(FORME.grain, x, g.y + 0.03, z, dx * alea(0.4, 1.8) + alea(-0.4, 0.4), alea(0.5, 1.6), dz * alea(0.4, 1.8) + alea(-0.4, 0.4),
        alea(0.3, 0.6), 9.81, 1.5, alea(0.004, 0.009), 0, c.r, c.g, c.b, 0.9, 0.1, g.y, 0.2);
    }
  }

  update(dt) {
    const l = this.lueur;
    l.t += dt;
    // en plein soleil, l'œil est ébloui : la même lueur se voit moins que la nuit
    const e = l.t < l.vie ? (1 - l.t / l.vie) ** 2 * l.force * (0.5 + 0.5 * U.uNight.value) : 0;
    U.uCoup.value.set(l.x - ORIGIN.x, l.y - ORIGIN.y, l.z - ORIGIN.z, l.portee);
    U.uCoupCol.value.set(l.coul[0] * e, l.coul[1] * e, l.coul[2] * e);
    this.particules.update(dt, this.game.pipeline, this.game.camera);
  }
}
const _blanc = new THREE.Color(1, 1, 1);
