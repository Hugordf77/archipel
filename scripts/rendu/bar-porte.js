// La vieille porte du bar, image par image (monde blanc) : await (await import('/scripts/rendu/bar-porte.js')).porte('nom')
// Chaque étape continue la précédente : porte fermée, élan, choc, porte qui saute, salle qui regarde, reprise.
import { SOL } from '../../src/essais/bar/plan.js';

const DEHORS = { de: [1.9, 1.85, 9.2], vers: [-0.55, 1.35, 5.6], champ: 48 };
const PRES = { de: [1.05, 1.75, 7.6], vers: [-0.55, 1.45, 5.7], champ: 58 };
const COTE = { de: [2.3, 1.35, 6.75], vers: [-0.5, 1.15, 6.15], champ: 44 };
const DEDANS = { de: [1.5, SOL + 1.75, 0.6], vers: [-0.7, SOL + 1.15, 5.6], champ: 56 };
const SALLE = { de: [-0.5, SOL + 1.75, 4.3], vers: [0.2, SOL + 0.95, -2.5], champ: 78 };
const CONTEUR = { de: [0.2, SOL + 1.65, 4.1], vers: [2.0, SOL + 1.2, 1.7], champ: 60 };
const BAR = { de: [0.9, SOL + 1.75, 2.9], vers: [5, SOL + 1.05, 1.6], champ: 58 };
// [nom, vue, avant la photo]
export const ETAPES = {
  fermee: [DEHORS, (b) => { b.revenir(); b.placer(-0.4, 7.3, Math.PI, 0); b.jouer(null, 1); }],
  detail: [{ de: [0.35, 1.7, 7.1], vers: [-0.45, 1.35, 5.7], champ: 62 }, (b) => { b.placer(-3, 9, Math.PI, 0); b.jouer(null, 0.5); }],
  sombre: [DEDANS, () => {}],
  elan: [COTE, (b) => { b.placer(-0.4, 7.0, Math.PI, 0); b.jouer(null, 0.3); b.porte.frapper(b.player); b.jouer(null, 0.25); }],
  choc: [COTE, (b) => b.jouer(null, 0.17)],
  cede: [PRES, (b) => { b.jouer(null, 1.5); b.porte.frapper(b.player); b.jouer(null, 0.72); }],
  saute: [DEDANS, (b) => b.jouer(null, 0.1)],
  regards: [SALLE, (b) => { b.placer(-0.4, 4.6, Math.PI, SOL); b.jouer(null, 0.55); }],
  question: [CONTEUR, (b) => b.jouer(null, 0.9)],
  blague: [CONTEUR, (b) => b.jouer(null, 1.3)],
  vieux: [{ de: [1.35, SOL + 1.62, 3.75], vers: [1.85, SOL + 1.42, 2.3], champ: 34 }, () => {}],
  rire: [SALLE, (b) => { while (b.vie.silence && !b.vie.silence.rire) b.jouer(null, 1 / 60); b.jouer(null, 0.6); }],
  regardsBar: [BAR, () => {}],
  ouverte: [DEDANS, () => {}],
  reprise: [SALLE, (b) => b.jouer(null, 5.5)],
};
export async function porte(nom, noms = Object.keys(ETAPES), l = 640, h = 420, colonnes = 3) {
  const b = window.__bar;
  b.pause = true;
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [l * colonnes, h * Math.ceil(noms.length / colonnes)];
  const x = cv.getContext('2d');
  const c = b.camera;
  const champ = c.fov;
  let i = 0;
  for (const [n, [v, avant]] of Object.entries(ETAPES)) {
    avant(b);
    if (!noms.includes(n)) continue;
    b.pipeline.setSize(l, h);
    c.aspect = l / h;
    c.fov = v.champ;
    c.position.set(...v.de);
    c.lookAt(...v.vers);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    b.pipeline.forceShadow = true;
    b.dessiner();
    b.dessiner();
    x.drawImage(b.renderer.domElement, (i % colonnes) * l, Math.floor(i / colonnes) * h, l, h);
    x.fillStyle = '#fff';
    x.font = '15px sans-serif';
    x.fillText(n, (i % colonnes) * l + 10, Math.floor(i / colonnes) * h + 20);
    c.fov = champ;
    i++;
  }
  c.updateProjectionMatrix();
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
  dispatchEvent(new Event('resize'));
  return i;
}
