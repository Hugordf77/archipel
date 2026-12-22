// Brins d'herbe calculés une fois par image (22/12/2026, cadence ; shader : materiau.js, CUISSON et CUIT). Un brin par
// texel : un nuage de points écrit la place, la courbe, la couleur et l'ombre de chaque brin dans des images de travail,
// que les sommets du brin relisent. Mêmes calculs, sur la même carte graphique, en 32 bits : la même herbe.
import * as THREE from 'three';
import { BLADES } from './placement.js';
import { CUIT_LARGE, CUIT_N } from './materiau.js';

// rangs 0 à n − 1 (× pas) en position.z : un point par brin, ou par touffe
function rangsDe(n, pas) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p[i * 3 + 2] = i * pas;
  return new THREE.BufferAttribute(p, 3);
}

export class Four {
  // shared : uniformes communs à tous les maillages, qui reçoivent les images de travail ; images : leur nombre ; par
  // cellule, `rangs` points au plus, numérotés de `pas` en `pas`
  constructor(shared, { images = CUIT_N, rangs = BLADES, pas = 1 } = {}) {
    this.u = shared;
    this.images = images;
    for (let k = 0; k < images; k++) shared[`uCuit${k}`] = { value: null };
    shared.uCuitHaut = { value: 1 };
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.cible = null;
    this.peut = null;
    this.rangs = rangsDe(rangs, pas);
    this._c = new THREE.Color();
  }

  possible(renderer) {
    if (this.peut === null) {
      const gl = renderer.getContext();
      this.peut = !!gl.getExtension('EXT_color_buffer_float') && gl.getParameter(gl.MAX_DRAW_BUFFERS) >= this.images && gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) >= this.images;
    }
    return this.peut;
  }

  // points d'un maillage d'herbe : mêmes cellules, mêmes places (attributs partagés)
  points(cells, cases, mat) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', this.rangs);
    geo.setAttribute('aCell', cells);
    geo.setAttribute('aCase', cases);
    geo.instanceCount = 0;
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    p.matrixAutoUpdate = false;
    p.visible = false;
    this.scene.add(p);
    return p;
  }

  retirer(p) {
    this.scene.remove(p);
    p.geometry.dispose();
  }

  // images de travail assez grandes pour n brins (agrandies par paliers, jamais réduites)
  place(n) {
    const h = Math.max(1, Math.ceil(n / CUIT_LARGE));
    if (this.cible && this.cible.height >= h) return;
    this.cible?.dispose();
    const haut = Math.ceil((h * 1.25) / 8) * 8;
    this.cible = new THREE.WebGLRenderTarget(CUIT_LARGE, haut, {
      count: this.images,
      type: THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.cible.textures.forEach((t, k) => (this.u[`uCuit${k}`].value = t));
    this.u.uCuitHaut.value = haut;
  }

  cuire(renderer, camera, n) {
    this.place(n);
    const avant = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this._c);
    renderer.autoClear = false;
    // une image ne peut pas être lue et écrite à la fois : le nuage de points partage les uniformes des brins
    const lues = this.cible.textures;
    for (let k = 0; k < this.images; k++) this.u[`uCuit${k}`].value = null;
    renderer.setRenderTarget(this.cible);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(this.scene, camera);
    lues.forEach((t, k) => (this.u[`uCuit${k}`].value = t));
    renderer.setRenderTarget(avant);
    renderer.setClearColor(this._c, alpha);
    renderer.autoClear = auto;
  }
}
