// Torse et bassin de l'aventurier : profils tournés et surface où se posent les vêtements (corps/index.js,
// corps/sculpte.js). Positions de dessin. Planche du 06/12/2026 : buste plus fin (0,165 → 0,142 de rayon), taille
// marquée, bassin qui s'élargit à peine ; même aplatissement pour les deux (la ceinture les joint).
import * as THREE from 'three';

// torse (os TORSO) : profil tourné [y, rayon en x], aplati en profondeur (ZT)
export const ZT = 0.76;
export const TORSO = [[0.7, 0.0], [0.72, 0.126], [0.76, 0.134], [0.815, 0.135], [0.87, 0.138], [0.93, 0.142], [0.97, 0.141], [1.0, 0.133], [1.035, 0.112], [1.07, 0.08], [1.1, 0.0]];
export const HAUT = TORSO[TORSO.length - 1][0];
// bassin (os HIPS) : profil tourné, le plus large vers 0,68 ; les cuisses y entrent
export const ZH = 0.76;
export const HIPS = [[0.606, 0.0], [0.61, 0.05], [0.625, 0.105], [0.65, 0.142], [0.68, 0.155], [0.72, 0.153], [0.76, 0.146], [0.8, 0.139], [0.818, 0.137], [0.83, 0.0]];

export function radiusAt(prof, y) {
  for (let i = 1; i < prof.length; i++) {
    const [y1, r1] = prof[i];
    if (y <= y1) {
      const [y0, r0] = prof[i - 1];
      return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
    }
  }
  return 0;
}
// dessus du torse à l'écart x (sur l'épaule, entre le cou et le bras)
export function shoulderTop(x) {
  for (let i = TORSO.length - 1; i > 0; i--) {
    const [y1, r1] = TORSO[i - 1];
    const [y0, r0] = TORSO[i];
    if (r1 >= x) return y0 + ((x - r0) / (r1 - r0)) * (y1 - y0);
  }
  return TORSO[0][0];
}

// Surface du torse : point et normale à la hauteur y et à l'angle phi (0 : devant, + vers +x, π : dos).
// La pente du profil est lissée sur 1,6 cm (le profil est une ligne brisée).
export function surf(y, phi) {
  const r = radiusAt(TORSO, y);
  const dr = (radiusAt(TORSO, y + 0.008) - radiusAt(TORSO, y - 0.008)) / 0.016;
  const s = Math.sin(phi);
  const c = Math.cos(phi);
  const p = new THREE.Vector3(r * s, y, r * ZT * c);
  const n = new THREE.Vector3(ZT * s, -dr * ZT, c).normalize();
  return { p, n };
}
// angle du point du torse d'écart x (devant, ou dos)
export const angle = (y, x, dos = false) => {
  const a = Math.asin(THREE.MathUtils.clamp(x / radiusAt(TORSO, y), -1, 1));
  return dos ? Math.PI - a : a;
};
// point posé sur le torse, décollé de e le long de la normale
export function surTorse(y, x, e = 0, dos = false) {
  const { p, n } = surf(y, angle(y, x, dos));
  return { p: p.addScaledVector(n, e), n };
}
