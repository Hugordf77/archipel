import * as THREE from 'three';

// Touffe : quelques brins effilés et courbés (uv.y = hauteur relative)
export function tuftGeometry() {
  const pos = [];
  const uv = [];
  const idx = [];
  const blades = 6;
  let v = 0;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + b * 0.7;
    const lean = 0.09 + (b % 3) * 0.05;
    const h = 0.26 + (b % 2) * 0.1;
    const w = 0.07;
    const bx = Math.cos(a) * 0.06;
    const bz = Math.sin(a) * 0.06;
    const segs = 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const ww = w * (1 - t) + 0.004;
      const ox = bx + Math.cos(a) * lean * t * t;
      const oz = bz + Math.sin(a) * lean * t * t;
      const px = -Math.sin(a) * ww;
      const pz = Math.cos(a) * ww;
      pos.push(ox - px, t * h, oz - pz, ox + px, t * h, oz + pz);
      uv.push(0, t, 1, t);
      if (s < segs) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      v += 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}
