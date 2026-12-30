// Vues de la structure d'essai du bar, dans le monde blanc (/monde-blanc.html), depuis la console :
//   const S = await import('/scripts/rendu/bar.js'); await S.planche('bar-planche'); await S.vues('bar');
// « jeu » : la vraie caméra du jeu derrière le joueur ; sinon caméra posée { de, vers }. Écrit captures/<nom>.png.
import { SOL, MEZZ, COIN } from '/src/essais/bar/plan.js';

export const VUES = {
  dehors: { j: [-0.5, 9.5, Math.PI, 0], de: [-9, 3.2, 17], vers: [-0.5, 3, 4], champ: 46 },
  discussion: { j: [0.6, 10.6, 2.6, 0], de: [2.6, 1.7, 12.4], vers: [2.8, 1, 8.2], champ: 36, s: 4 },
  discussionProche: { j: [-0.5, 11, Math.PI, 0], de: [2.7, 1.45, 10.7], vers: [2.8, 1.05, 8.2], champ: 38 },
  service: { j: [2.6, 0.6, 1.2, SOL], de: [2.5, SOL + 1.9, 0.4], vers: [6, SOL + 1.05, 2.9], champ: 52 },
  serviceProche: { j: [2.2, 5, 1.2, SOL], de: [3.3, SOL + 1.75, 4.3], vers: [5.6, SOL + 1.1, 2.1], champ: 46 },
  trinque: { j: [3.4, 0.2, -0.8, SOL], de: [3.2, SOL + 1.8, 0.2], vers: [1.6, SOL + 1.15, 1.8], champ: 50 },
  danse: { j: [0.4, 0.9, 2.4, SOL], de: [1.6, SOL + 1.6, 0.6], vers: [-0.9, SOL + 0.95, -0.4], champ: 50 },
  guitare: { j: [1.5, -2.2, 0, SOL], de: [0.7, SOL + 1.5, -2.4], vers: [1.75, SOL + 0.85, -4.85], champ: 46 },
  ambiance: { j: [2.6, -0.9, -1.9, SOL], de: [2.3, SOL + 2.35, 3.15], vers: [-0.9, SOL + 0.75, -1.9], champ: 62 },
  ambianceBar: { j: [0.2, 0.9, 1.9, SOL], de: [-2.9, SOL + 2.2, -1.6], vers: [2.6, SOL + 0.85, 1.6], champ: 58 },
  table: { j: [-1.6, -0.6, 2.6, SOL], de: [1.9, SOL + 1.7, -1], vers: [0, SOL + 0.8, -3.1], champ: 46 },
  table2: { j: [-1.4, 0.6, -1.2, SOL], de: [-2.3, SOL + 1.75, 0.5], vers: [-4.4, SOL + 0.75, 1.6], champ: 54 },
  flechettes: { j: [-0.9, -1.6, 2.6, SOL], de: [-1.15, SOL + 1.7, -1.7], vers: [-2.3, SOL + 1.2, -4.3], champ: 58 },
  echecs: { j: [-4.6, -1.5, -1.9, COIN], de: [-4.3, COIN + 1.75, -2.2], vers: [-6.75, COIN + 0.72, -2.9], champ: 48, s: 4 },
  echecsProche: { j: [-4.2, -0.9, -1.9, COIN], de: [-5.5, COIN + 1.55, -2.55], vers: [-6.75, COIN + 0.78, -2.9], champ: 50, s: 2.1 },
  objetsTable: { j: [-1.6, 3.4, 2.6, SOL], de: [-0.75, SOL + 1.35, -1.95], vers: [0, SOL + 0.62, -3.1], champ: 42 },
  objetsPinte: { j: [-1.6, 3.4, 2.6, SOL], de: [2.25, SOL + 1.62, 1.05], vers: [1.6, SOL + 1.1, 1.8], champ: 30 },
  objetsTabourets: { j: [-1.6, 3.4, 2.6, SOL], de: [2.9, SOL + 1.25, 0.7], vers: [4.35, SOL + 0.6, 2.5], champ: 46 },
  objetsCible: { j: [-0.9, 3.4, 2.6, SOL], de: [-1.95, SOL + 1.75, -4.75], vers: [-2.4, SOL + 1.7, -5.8], champ: 38, s: 14 },
  objetsEchecs: { j: [-4.2, 3, -1.9, SOL], de: [-6.15, COIN + 1.2, -2.35], vers: [-6.75, COIN + 0.74, -2.9], champ: 38, s: 40 },
  entree: { j: [-0.5, 4.6, Math.PI, SOL], jeu: 0 },
  salle: { j: [0.4, 0.6, 1.9, SOL], de: [6.3, 2.7, 2.9], vers: [-3.4, 1.8, -0.9], champ: 60 },
  comptoir: { j: [3.6, 2.6, 1.5, SOL], de: [-2.6, 2.5, -4.6], vers: [4.2, 1.7, 2.4], champ: 60 },
  coin: { j: [-5.2, -2.4, 0.6, COIN], de: [-1.2, 1.9, 0.6], vers: [-6, 1.5, -3.4], champ: 58 },
  escalier: { j: [-6.85, 1.6, Math.PI, SOL + 9 * 0.17], de: [-0.6, 2.4, 2.2], vers: [-7, 2.3, 0.4], champ: 56 },
  mezzanine: { j: [-4.2, -2.6, Math.PI / 2, MEZZ], de: [-6.6, MEZZ + 1.75, -4.6], vers: [0.5, 2.7, 0.6], champ: 62 },
  arriere: { j: [5.2, -3, -1.2, SOL], de: [6.8, 2.4, -1.2], vers: [4, 1.2, -4.2], champ: 66 },
  jeuSalle: { j: [-0.4, 0.4, Math.PI, SOL], jeu: 0.5 },
  jeuMur: { j: [-0.4, -5, 0, SOL], jeu: Math.PI },
  jeuCoin: { j: [-5.6, -3, -1.2, COIN], jeu: 1.4 },
  jeuEscalier: { j: [-6.85, 0.6, 0, SOL + 13 * 0.17], jeu: Math.PI },
};

function image(b, v, l, h) {
  const [x, z, cap, y] = v.j;
  b.placer(x, z, cap, y);
  b.rig.distance = b.rig.cur.distance = 14;
  if (v.jeu !== undefined) b.rig.yaw = b.rig.cur.yaw = v.jeu;
  const c = b.camera;
  c.aspect = l / h;
  c.updateProjectionMatrix();
  b.pipeline.setSize(l, h);
  b.jouer(null, v.s ?? 2);
  if (v.de) {
    b.fov = c.fov;
    c.fov = v.champ;
    c.updateProjectionMatrix();
    c.position.set(...v.de);
    c.lookAt(...v.vers);
    c.updateMatrixWorld();
  }
  b.pipeline.forceShadow = true;
  b.dessiner();
  b.dessiner();
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [l, h];
  cv.getContext('2d').drawImage(b.renderer.domElement, 0, 0, l, h);
  if (v.de) {
    c.fov = b.fov;
    c.updateProjectionMatrix();
  }
  return cv;
}
const envoyer = (nom, cv) => fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
const fin = () => dispatchEvent(new Event('resize'));

export async function planche(nom, noms = Object.keys(VUES), l = 560, h = 350, cols = 3) {
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [l * cols, h * Math.ceil(noms.length / cols)];
  const x = cv.getContext('2d');
  noms.forEach((n, i) => {
    const [a, b] = [(i % cols) * l, Math.floor(i / cols) * h];
    x.drawImage(image(window.__bar, VUES[n], l, h), a, b);
    x.fillStyle = '#345';
    x.font = '15px sans-serif';
    x.fillText(n, a + 10, b + 20);
  });
  await envoyer(nom, cv);
  fin();
  return noms;
}

export async function vues(prefixe, noms = ['entree', 'salle', 'comptoir', 'mezzanine'], l = 1440, h = 900) {
  for (const n of noms) await envoyer(`${prefixe}-${n}`, image(window.__bar, VUES[n], l, h));
  fin();
  return noms.map((n) => `captures/${prefixe}-${n}.png`);
}
