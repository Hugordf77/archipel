// Gros plans des verres du bar, chacun de deux côtés (monde blanc, depuis la console) :
//   const G = await import('/scripts/rendu/bar-verres.js'); await G.verres('bar-verres');
import { SOL } from '/src/essais/bar/plan.js';
import { planche, VUES } from './bar.js';

export async function verres(nom, plus = [], max = 9) {
  const b = window.__bar;
  let lot;
  b.scene.traverse((o) => { if (o.isInstancedMesh && o.material?.name === 'pinte') lot ??= o; });
  const noms = [...plus];
  for (let i = 0; i < lot.count && noms.length < max; i += 2) {
    const [x, y, z] = lot.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15);
    for (const dx of [0.3, -0.3]) {
      const n = `verre ${i}${dx > 0 ? 'a' : 'b'}`;
      VUES[n] = { j: [-1.6, 3.4, 2.6, SOL], de: [x + dx, y + 0.17, z + 0.3], vers: [x, y + 0.075, z], champ: 27, s: 0.01 };
      noms.push(n);
    }
  }
  await planche(nom, noms, 560, 460, 3);
}
