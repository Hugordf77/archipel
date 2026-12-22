// Fard du visage du joueur (aventurier), aux teintes de la planche du 06/12/2026 : joues roses, nez et lèvre du bas
// rosés. Les traits, peints ici jusqu'au 14/12/2026, sont en volume et mobiles : yeux (yeuxVolume.js), sourcils et bouche
// (visageMobile.js). Deux cases côte à côte, superposées par le shader du visage (FACE) comme celles de FaceAtlas
// (face.js, gardé pour le chibi et les habitants) : les joues (leur force varie, uMuscle[13]) et le reste.
// Tout se dessine en mètres affichés, vu de face, dans le cadre CADRE_VISAGE, aux cotes du relief sculpté
// (scripts/modeles/personnage/blender/tete.py).
import * as THREE from 'three';
import { CADRE_VISAGE as C } from '../../models/personnage/corps/sculpte.js';

const CELL = 256;
export const CASES = { joues: new THREE.Vector4(0, 0, 0.5, 1), levres: new THREE.Vector4(0.5, 0, 0.5, 1) };

export class VisageJoueur {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2 * CELL;
    this.canvas.height = CELL;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.premultiplyAlpha = true;
    this.texture.anisotropy = 8;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.fait = false;
  }

  draw() {
    if (this.fait) return;
    this.fait = true;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.case(0, () => {
      for (const sx of [-1, 1]) this.halo(sx * 0.09, 1.133, 0.046, 0.037, '233, 112, 84', 0.75);
    });
    this.case(1, () => {
      this.halo(0, 1.146, 0.022, 0.02, '226, 120, 88', 0.45); // nez
      this.halo(0, 1.102, 0.026, 0.0085, '214, 112, 88', 0.42); // lèvre du bas
    });
    this.texture.needsUpdate = true;
  }

  // dessine dans la case i, en mètres (x à droite, y vers le haut) ; bord vide : les UV hors du cadre s'y bloquent
  case(i, dessin) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(i * CELL + 3, 3, CELL - 6, CELL - 6);
    ctx.clip();
    const sx = CELL / (2 * C.x);
    const sy = CELL / (C.y1 - C.y0);
    ctx.setTransform(sx, 0, 0, -sy, i * CELL + CELL / 2, C.y1 * sy);
    dessin();
    ctx.restore();
  }

  // tache douce
  halo(x, y, a, b, rgb, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(a, b);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, `rgba(${rgb}, ${(alpha * (Math.exp(-4 * t * t) - Math.exp(-4))).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}
