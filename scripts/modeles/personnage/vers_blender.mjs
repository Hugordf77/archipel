// Sort le personnage du jeu (cheveux, corps) pour s'en servir de repère dans Blender : positions affichées en
// mètres (corps réduit, tête à l'échelle de l'os HEAD), repère du jeu (y en haut, avant = +z).
//   node scripts/modeles/personnage/vers_blender.mjs <dossier de sortie>
// → perso.json { sommets, triangles, HC, tete, REST } et perso.bin (positions, couleurs, [os, id], indices)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installCanvasStub } from '../../../tests/helpers/canvas.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const url = (rel) => pathToFileURL(path.join(RACINE, rel)).href;
const sortie = process.argv[2];
if (!sortie) throw new Error('dossier de sortie attendu');

installCanvasStub();
await import(url('src/models/registry.js'));
const { buildAvatarGeometry } = await import(url('src/models/personnage/corps/index.js'));
const { GABARIT, OS_TETE, HC_REEL } = await import(url('src/models/personnage/gabarit.js'));
const { defaultAvatar } = await import(url('src/entities/character/avatar.js'));

const r = buildAvatarGeometry(defaultAvatar());
const g = r.geometry || r;
const n = g.attributes.position.count;
const pos = new Float32Array(g.attributes.position.array);
const os = g.attributes.skinIndex;
const pivot = GABARIT.REST[2];
const t = GABARIT.tete || [1, 1, 1];
const marque = new Float32Array(n * 2);
for (let i = 0; i < n; i++) {
  const o = os.getX(i);
  if (OS_TETE.includes(o)) for (let k = 0; k < 3; k++) pos[i * 3 + k] = pivot[k] + (pos[i * 3 + k] - pivot[k]) * t[k];
  marque[i * 2] = o;
  marque[i * 2 + 1] = g.attributes.aId ? g.attributes.aId.getX(i) : 0;
}
const idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
fs.mkdirSync(sortie, { recursive: true });
fs.writeFileSync(path.join(sortie, 'perso.bin'), Buffer.concat([pos, new Float32Array(g.attributes.color.array), marque, idx].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
fs.writeFileSync(path.join(sortie, 'perso.json'), JSON.stringify({ sommets: n, triangles: idx.length / 3, couleur: g.attributes.color.itemSize, HC: HC_REEL, tete: t, REST: GABARIT.REST, corps: GABARIT.corps, attributs: Object.keys(g.attributes) }));
console.log(n, 'sommets,', idx.length / 3, 'triangles', Object.keys(g.attributes).join(' '));
