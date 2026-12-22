// Fabrique la voix de l'enfant (répliques de src/gameplay/repliques.js) : VOICEVOX la joue et ffmpeg la mixe
// (voix-enfant.py, où sont réglés le jeu et le mixage), puis afconvert l'allège. Sur Mac.
//
//   node scripts/audio/voix-enfant.mjs                      toutes les répliques
//   node scripts/audio/voix-enfant.mjs touche1 arme2        seulement celles-là
//   node scripts/audio/voix-enfant.mjs --depuis <dossier>   autre voix : un <id>.wav (ou m4a, mp3, aiff) par réplique ;
//                                                           celles qui manquent gardent leur fichier actuel
//
// Sorties : public/audio/voix/<id>.m4a, et src/gameplay/voixEnfant.json : { id: { duree (s), bouche } }, où bouche donne
// l'ouverture de la bouche 20 fois par seconde, de 0 à 9. Le jeu n'a pas à changer quand la voix change.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TABLE } from '../../src/gameplay/repliques.js';

const FE = 44100;
const CRETE = 0.8;
const NIVEAU = 0.17; // niveau efficace visé
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SORTIE = path.join(RACINE, 'public/audio/voix');
const FICHE = path.join(RACINE, 'src/gameplay/voixEnfant.json');

const lireWav = (f) => {
  const b = fs.readFileSync(f);
  for (let i = 12; i < b.length - 8;) {
    const n = b.readUInt32LE(i + 4);
    if (b.toString('ascii', i, i + 4) === 'data') {
      const o = i + 8;
      return Float32Array.from({ length: Math.min(n, b.length - o) >> 1 }, (_, k) => b.readInt16LE(o + k * 2) / 32768);
    }
    i += 8 + n + (n & 1);
  }
  throw new Error(`pas de son dans ${f}`);
};
const ecrireWav = (f, x, fe) => {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + x.length * 2, 4);
  b.write('WAVEfmt ', 8);
  [[16, 4], [1, 2], [1, 2], [fe, 4], [fe * 2, 4], [2, 2], [16, 2]].reduce((o, [v, n]) => (n === 4 ? b.writeUInt32LE(v, o) : b.writeUInt16LE(v, o)), 16);
  b.write('data', 36);
  b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  fs.writeFileSync(f, b);
};
const efficace = (x, a = 0, b = x.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};

// silences du début et de la fin retirés, niveau égalisé, crêtes arrondies
function preparer(x, fe) {
  const pas = Math.round(fe * 0.01);
  const blocs = Array.from({ length: Math.floor(x.length / pas) }, (_, i) => efficace(x, i * pas, (i + 1) * pas));
  const seuil = Math.max(...blocs) * 0.015;
  const a = Math.max(0, blocs.findIndex((v) => v > seuil) - 2) * pas;
  const b = Math.min(x.length, (blocs.findLastIndex((v) => v > seuil) + 6) * pas);
  const y = x.slice(a, b);
  // niveau jugé sur la voix seule, sans les pauses ni les respirations
  const fort = blocs.filter((v) => v > Math.max(...blocs) * 0.25);
  const k = NIVEAU / Math.sqrt(fort.reduce((s, v) => s + v * v, 0) / fort.length);
  const bord = Math.round(fe * 0.008);
  return y.map((v, i) => CRETE * Math.tanh((v * k) / CRETE) * Math.min(1, i / bord, (y.length - 1 - i) / bord));
}

function bouche(x, fe) {
  const pas = fe / 20;
  const v = Array.from({ length: Math.ceil(x.length / pas) }, (_, i) => efficace(x, Math.round(i * pas), Math.min(x.length, Math.round((i + 1) * pas))));
  const max = Math.max(...v);
  return v.map((e) => Math.min(9, Math.round(9 * Math.sqrt(Math.max(0, e / max - 0.04))))).join('');
}

const args = process.argv.slice(2);
const iD = args.indexOf('--depuis');
const depuis = iD >= 0 ? args.splice(iD, 2)[1] : null;
if (iD >= 0 && !fs.existsSync(depuis ?? '')) throw new Error('--depuis : dossier introuvable');
const lignes = Object.values(TABLE).flatMap((e) => e.lignes);
const inconnues = args.filter((a) => !lignes.some((l) => l.id === a));
if (inconnues.length) throw new Error(`répliques inconnues : ${inconnues.join(', ')}`);

fs.mkdirSync(SORTIE, { recursive: true });
const ancienne = fs.existsSync(FICHE) ? JSON.parse(fs.readFileSync(FICHE, 'utf8')) : {};
const fiche = {};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voix-enfant-'));
const brut = path.join(tmp, 'brut.wav');
const pret = path.join(tmp, 'pret.wav');
try {
  if (!depuis) {
    const faire = lignes.filter((l) => !args.length || args.includes(l.id)).map(({ id, dit, jeu }) => ({ id, dit, jeu }));
    execFileSync('python3', [path.join(RACINE, 'scripts/audio/voix-enfant.py'), tmp], { input: JSON.stringify(faire), stdio: ['pipe', 'inherit', 'inherit'] });
  }
  for (const l of lignes) {
    if (ancienne[l.id]) fiche[l.id] = ancienne[l.id];
    if (args.length && !args.includes(l.id)) continue;
    const f = ['wav', 'm4a', 'mp3', 'aiff'].map((e) => path.join(depuis ?? tmp, `${l.id}.${e}`)).find((p) => fs.existsSync(p));
    if (!f) {
      console.warn(`${l.id} : pas d'enregistrement, gardé tel quel`);
      continue;
    }
    execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${FE}`, '-c', '1', f, brut]);
    const x = preparer(lireWav(brut), FE);
    ecrireWav(pret, x, FE);
    execFileSync('afconvert', ['-f', 'm4af', '-d', `aac@${FE}`, '-b', '96000', '-c', '1', pret, path.join(SORTIE, `${l.id}.m4a`)]);
    fiche[l.id] = { duree: Math.round((x.length / FE) * 100) / 100, bouche: bouche(x, FE) };
    console.log(`${l.id.padEnd(13)} ${fiche[l.id].duree.toFixed(2)} s  ${fiche[l.id].bouche}`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
fs.writeFileSync(FICHE, `{\n${Object.entries(fiche).map(([id, f]) => `  ${JSON.stringify(id)}: ${JSON.stringify(f)}`).join(',\n')}\n}\n`);
