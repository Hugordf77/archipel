// Formes d'yeux des PNJ (PNJ-046 à PNJ-050) : en amande, ronds, tombants, rieurs, mi-clos. Peintes (pas de
// géométrie propre) : entities/pnj/visage.js (FORMES) dessine l'œil, l'iris en dégradé, la pupille, le
// reflet et le trait de cils, sur la calotte sculptée du visage du héros (tete.js). Chaque fiche montre le
// mannequin avec cette forme et un iris qui la met en valeur ; variantes : autres iris, sourcils, rides.
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { FORMES_YEUX } from '../../../entities/pnj/catalogue.js';

const IRIS = { amande: 'ambre', ronds: 'noisette', tombants: 'gris-bleu', rieurs: 'vert mousse', miclos: 'lilas' };
export default Object.keys(FORMES_YEUX).map((forme, i) => fiche(`PNJ-${String(46 + i).padStart(3, '0')}`, `pnj-yeux-${forme}`, `Yeux ${FORMES_YEUX[forme].toLowerCase()}`,
  pnjFiche((q) => ({
    yeux: { forme, iris: q.iris || IRIS[forme], taille: q.grands ? 1.14 : 1, ecart: 0 },
    sourcils: q.sourcils || 'fins',
    peau: { rides: q.rides ?? 0, taches: q.taches ?? 0, joues: 0.5 },
  }), `pnj:yeux:${forme}`, () => Pnj),
  {
    variants: [
      ...VARIANTES,
      { label: 'Grands, turquoise', params: { iris: 'turquoise', grands: true } },
      { label: 'Violet nuit, sourcils arqués', params: { iris: 'violet nuit', sourcils: 'arques' } },
      { label: 'Taches de rousseur, sourcils épais', params: { taches: 2, sourcils: 'epais' } },
      { label: 'Rides, sourcils broussailleux', params: { rides: 2, sourcils: 'broussailleux', iris: 'gris' } },
    ],
    tags: ['visage', 'peint'],
  }));
