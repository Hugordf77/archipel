// COPIE DE LA SCÈNE POUR L'EAU (22/12/2026) : l'eau est dessinée après tous les objets opaques (renderOrder, water.js) ; juste
// avant son premier plan d'eau, l'image et la profondeur déjà dessinées sont copiées. Son shader y lit le fond (transparence,
// réfraction) et le décor (reflets), sans second tracé du monde. Une seule copie par tracé de la scène.
import * as THREE from 'three';

export const COPIE = {
  uFondImage: { value: null },
  uFondProf: { value: null },
  uFondTaille: { value: new THREE.Vector2(1, 1) },
};

let cible = null;
let faite = -1;

function preparer(renderer, rt) {
  const type = rt.texture.type;
  if (cible && cible.width === rt.width && cible.height === rt.height && cible.texture.type === type) return;
  cible?.depthTexture.dispose();
  cible?.dispose();
  cible = new THREE.WebGLRenderTarget(rt.width, rt.height, { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  // même format que la profondeur du pipeline, sinon la copie est refusée
  cible.depthTexture = new THREE.DepthTexture(rt.width, rt.height);
  cible.depthTexture.type = rt.depthTexture.type;
  cible.depthTexture.minFilter = cible.depthTexture.magFilter = THREE.NearestFilter;
  renderer.initRenderTarget(cible);
  COPIE.uFondImage.value = cible.texture;
  COPIE.uFondProf.value = cible.depthTexture;
  COPIE.uFondTaille.value.set(rt.width, rt.height);
}

// appelée par chaque plan d'eau avant son dessin ; ne fait rien hors de la scène du pipeline (ombres, vues à part)
export function copierScene(renderer) {
  const rt = renderer.getRenderTarget();
  if (!rt?.depthTexture || rt.textures.length !== 2) return false;
  const image = renderer.info.render.frame;
  if (faite === image) return true;
  faite = image;
  preparer(renderer, rt);
  COPIE.uFondTaille.value.set(rt.width, rt.height);
  const gl = renderer.getContext();
  const src = renderer.properties.get(rt).__webglFramebuffer;
  const dst = renderer.properties.get(cible).__webglFramebuffer;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
  gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  // la suite de la scène continue dans sa cible, telle que three la croit déjà branchée
  gl.bindFramebuffer(gl.FRAMEBUFFER, src);
  return true;
}

export function libererCopie() {
  cible?.depthTexture.dispose();
  cible?.dispose();
  cible = null;
  COPIE.uFondImage.value = COPIE.uFondProf.value = null;
}
