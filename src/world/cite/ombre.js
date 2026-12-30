// Ombres du château-cité vues de loin (23/12/2026 : « de loin je veux voir les détails du château »). Les cartes d'ombre du jeu suivent
// le joueur et s'arrêtent à 170 m (render/Pipeline.js) : à un kilomètre, aucune tour n'en portait et les murs étaient des aplats blancs.
// La cité ne bouge pas : une carte à elle, retracée seulement quand l'astre a tourné.
import * as THREE from 'three';
import { U } from '../../core/globals.js';

const TAILLE = 2048;
const DEMI = 225; // m : la ville et ses remparts, environ 22 cm par texel
const CENTRE = new THREE.Vector3(5, 225, 0); // repère du château
const TOURNE = Math.cos((0.35 * Math.PI) / 180); // l'astre a bougé : on retrace

export const OMBRE_GLSL = /* glsl */ `
uniform highp sampler2DShadow uOmbreCite;
uniform mat4 uOmbreCiteM;
float ombreCite(vec3 wp, vec3 n) {
  vec3 c = (uOmbreCiteM * vec4(wp + n * 0.35, 1.0)).xyz;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) > 0.499 || c.z > 1.0 || c.z < 0.0) return 1.0;
  const float o = ${(1 / TAILLE).toFixed(8)};
  float z = c.z - 0.0009;
  return 0.25 * (texture(uOmbreCite, vec3(c.xy + vec2(-o, -o), z)) + texture(uOmbreCite, vec3(c.xy + vec2(o, -o), z))
    + texture(uOmbreCite, vec3(c.xy + vec2(-o, o), z)) + texture(uOmbreCite, vec3(c.xy + vec2(o, o), z)));
}
`;

export class OmbreCite {
  constructor() {
    const rt = new THREE.WebGLRenderTarget(TAILLE, TAILLE, { depthBuffer: true });
    const d = new THREE.DepthTexture(TAILLE, TAILLE);
    d.type = THREE.UnsignedIntType;
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    rt.depthTexture = d;
    this.rt = rt;
    this.cam = new THREE.OrthographicCamera(-DEMI, DEMI, DEMI, -DEMI, 1, 900);
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.mat = new THREE.MeshDepthMaterial();
    this.uniforms = { uOmbreCite: { value: d }, uOmbreCiteM: { value: new THREE.Matrix4() } };
    this.locale = new THREE.Matrix4(); // repère du château → carte
    this.biais = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.dir = null;
  }

  // une pièce de la cité, à toutes ses places (matrices dans le repère du château)
  ajouter(geo, matrices) {
    const o = new THREE.InstancedMesh(geo, this.mat, matrices.length);
    o.frustumCulled = false;
    matrices.forEach((m, i) => o.setMatrixAt(i, m));
    this.scene.add(o);
  }

  // objet : le groupe de la cité (sa place change avec l'origine flottante, et tourne au banc)
  update(renderer, objet) {
    const d = objet.worldToLocal(U.uSunDir.value.clone().add(objet.getWorldPosition(new THREE.Vector3()))).normalize();
    if (!this.dir || this.dir.dot(d) < TOURNE) {
      this.dir = d;
      const { cam } = this;
      cam.position.copy(CENTRE).addScaledVector(d, 450);
      cam.lookAt(CENTRE);
      cam.updateMatrixWorld();
      this.locale.copy(this.biais).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const cible = renderer.getRenderTarget();
      const fond = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(this.rt);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.render(this.scene, cam);
      renderer.setClearColor(fond, alpha);
      renderer.setRenderTarget(cible);
      this.traces = (this.traces || 0) + 1;
    }
    this.uniforms.uOmbreCiteM.value.copy(objet.matrixWorld).invert().premultiply(this.locale);
  }
}
