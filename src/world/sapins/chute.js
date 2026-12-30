// La cascade entendue depuis le bois : point le plus proche du pan qui tombe (cours riv-24 et la grande chute du lac suspendu, riv-24-chute) et son côté à l'écran.
import { COUCHE } from '../edition/terrain.js';

const cours = ['riv-24-chute', 'riv-24'].flatMap((id) => COUCHE.eaux.find((e) => e.id === id)?.pts || []);
// pan raide : plus de 40 cm de chute par mètre
export const PAN = cours.filter(([x, z, y], i) => {
  const s = cours[i + 1];
  return s && (y - s[2]) / Math.hypot(s[0] - x, s[1] - z) > 0.4;
});

export function chuteVue(p, camera = null) {
  let d = Infinity;
  let m = null;
  for (const c of PAN) {
    const e = Math.hypot(c[0] - p.x, c[1] - p.z, c[2] - p.y);
    if (e < d) [d, m] = [e, c];
  }
  if (!m || !camera) return { d, cote: 0 };
  const e = camera.matrixWorld.elements;
  return { d, cote: ((m[0] - p.x) * e[0] + (m[1] - p.z) * e[2]) / Math.max(1, Math.hypot(m[0] - p.x, m[1] - p.z)) };
}
