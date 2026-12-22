// OMBRES DES NUAGES AU SOL (21/12/2026, audit du réalisme : « tout est éclairé pareil ») : de grandes plages d'ombre
// douces traversent les prés, les collines et les falaises, au vent et à la couverture des nuages du ciel (nuages.js).
// Le motif est un bruit lu dans SHADOW (shaders/chunks.js, ombreNuage) par tout ce qui reçoit l'ombre du soleil ; ici,
// ses réglages à chaque image. Réaliste seulement ; rien la nuit, ni sous un ciel bouché (plus de soleil à cacher).
import * as THREE from 'three';
import { U, ORIGIN } from '../../core/globals.js';
import { COUCHE, couverture } from './nuages.js';

export const FORCE = 0.55; // part du soleil retenue au cœur d'une ombre
const PENTE_MAX = 2.5; // glissement au plus, soleil bas (m à l'horizontale par m de hauteur)
const { clamp, lerp, smoothstep } = THREE.MathUtils;

// seuil du bruit au-dessus duquel il fait ombre : environ un tiers du sol par beau temps
export const seuilOmbre = (couv) => lerp(0.57, 0.5, clamp((couv - 0.19) / 0.14, 0, 1));
export function forceOmbre({ style, nuit, pluie, hauteurSoleil }) {
  return FORCE * style * (1 - smoothstep(nuit, 0.1, 0.6)) * (1 - smoothstep(pluie, 0.15, 0.7)) * smoothstep(hauteurSoleil, 0.04, 0.2);
}

const vent = new THREE.Vector2();
export function majOmbresNuages() {
  const t = U.uCloudRot.value;
  const s = U.uSunDir.value;
  const k = Math.min(1 / Math.max(s.y, 0.05), PENTE_MAX / Math.max(Math.hypot(s.x, s.z), 1e-3));
  U.uNuagePente.value.set(s.x * k, s.z * k);
  vent.copy(U.uWindDir.value).normalize().multiplyScalar(-t * COUCHE.vent);
  U.uNuageSol.value.set(
    ORIGIN.x + vent.x,
    ORIGIN.z + vent.y,
    seuilOmbre(couverture(t, 0)),
    forceOmbre({ style: U.uStyle.value, nuit: U.uNight.value, pluie: U.uRain.value, hauteurSoleil: s.y }),
  );
}
