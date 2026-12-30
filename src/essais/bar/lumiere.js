// Lumière du monde blanc : un jour neutre et doux. Chaque face a son gris selon son orientation, le soleil venu du sud-ouest
// pose une ombre légère, les creux s'assombrissent un peu (ombres de contact) : les volumes se lisent blanc sur blanc.
import * as THREE from 'three';
import { U, HEURE } from '../../core/globals.js';
import { REALISTE } from '../../render/Pipeline.js';

// fond : la même clarté que le sol au loin, pour qu'il n'y ait pas d'horizon
// (au-dessus de 1 : l'image finale resserre les clairs, 1 sortait plus gris que le sol)
export const FOND = new THREE.Color(1.25, 1.25, 1.25);

export function eclairer(pipeline) {
  const gris = (u, v) => u.value.setRGB(v, v, v);
  U.uCurvature.value = 0;
  U.uSunDir.value.set(-0.34, 0.9, 0.26).normalize();
  gris(U.uSunColor, 1);
  gris(U.uSkyAmbient, 0.96);
  gris(U.uGroundAmbient, 0.98);
  gris(U.uSkyTop, 0.9);
  gris(U.uSkyHorizon, 1);
  gris(U.uShadowTint, 0.8);
  gris(U.uFogColor, 1);
  gris(U.uRimColor, 1);
  gris(U.uBounceColor, 0.95);
  U.uFogRange.value.set(4000, 9000);
  HEURE.soleil = HEURE.ciel = 1;
  Object.assign(pipeline.settings, { quality: 'high', style: 'realiste', brume: 0, faisceaux: 0, eclats: 0, astre: 0, flou: 0, halo: 0, vignette: 0, etalonnage: 0, nuages: 0, aurores: 0, contraste: 1 });
  pipeline.setQuality('high');
  pipeline.rebondCible?.copy(U.uBounceColor.value);
  // réglages du rendu réaliste propres à ce monde (copie : le jeu garde les siens)
  pipeline.R = { ...REALISTE, soleil: [0.42, 0.42], ciel: [1.2, 1.2], sol: [1.1, 1.1], albedo: [1, 0, 1], occlusion: [1.6, 3] };
}
