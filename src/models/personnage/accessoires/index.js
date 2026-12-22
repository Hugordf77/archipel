// Accessoires du personnage (PER-020 à PER-023, PER-028 à PER-031) : barrette, lunettes (emplacement « accessoire »), bob et
// casquette (emplacement « tête » ; la casquette est dessinée dans ./casquette.js) et
// sac (emplacement « dos »), anneaux et bracelet (emplacements « oreilles » et « poignet », ./bijoux.js), présentés sur l'avatar.
// Leur géométrie est dessinée avec le corps (../corps/index.js, buildAvatarGeometry) : la fiche y renvoie.
import { PIECES } from '../../../entities/character/avatar.js';
import { fiche } from '../../kit/fiches.js';
import { Character } from '../../../entities/character/Character.js';
import { perso } from '../fiche.js';

export default [['bob', 20], ['barrette', 21], ['lunettes', 22], ['sac', 23], ['casquette', 28], ['anneaux', 29], ['bracelet', 30], ['anneau', 31]]
  .map(([k, n]) => fiche(`PER-${String(n).padStart(3, '0')}`, `accessoire-${k}`, PIECES[k].name, perso(() => Character, { [PIECES[k].slot]: k }, `piece:${k}`), { tags: ['accessoire'], source: 'src/models/personnage/corps/index.js' }));
