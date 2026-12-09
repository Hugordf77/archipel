// Guilhem, protecteur du village (PNJ-052) : PNJ unique d'après la planche docs/personnage-2/references/planche-guilhem.jpg,
// sculpté dans Blender (maillage.js, pieces.gen.js), animé par entities/pnj/PnjSculpte.js.
import { fiche } from '../../kit/fiches.js';
import { PnjSculpte } from '../../../entities/pnj/PnjSculpte.js';
import { GENOME } from './genome.js';

const source = {
  ref: 'pnj:guilhem',
  build(q = {}) {
    const p = new PnjSculpte(GENOME, { lod: q.lod ?? 0 });
    if (q.fige) p.figer(0, 0, 0);
    return { object3d: p.root, anim: (dt) => p.update(dt, q.marche ? 1.1 : 0), pnj: p };
  },
};

export default fiche('PNJ-052', 'guilhem', 'Guilhem, protecteur du village', source, {
  variants: [
    { label: 'Au repos', params: {} },
    { label: 'En marche', params: { marche: true } },
    { label: 'Au loin (au-delà de 20 m)', params: { lod: 1 } },
  ],
  usedIn: ['Village du Plateau venté (Guilhem)'],
  tags: ['PNJ', 'animé', 'sculpté', 'nommé'],
  budget: { triangles: 30000, lod: 900 }, // accordé par l'utilisateur pour ce seul PNJ (07/12/2026)
  status: 'brouillon',
});
