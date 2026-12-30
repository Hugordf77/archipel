// Vues de la taverne, dans /monde-blanc.html?taverne : await (await import('/scripts/rendu/bar-taverne.js')).taverne('nom') écrit une image par vue,
// captures/nom-<vue>.png. La page est mise en pause : `__bar.pause = false` la relance.
const [L, H] = [1100, 760];
export const VUES = {
  allee: { de: [-1.6, 3.2, 34], vers: [-1.6, 5.4, 0], champ: 46 },
  ouest: { de: [-15, 3.4, 22], vers: [-1, 6.4, 0], champ: 56 },
  est: { de: [14, 3.2, 21], vers: [1, 4.6, 0], champ: 50 },
  terrasse: { de: [18, 3.4, 6], vers: [7.5, 2.8, -3], champ: 55 },
  arriere: { de: [13, 6, -22], vers: [0, 5, -10], champ: 58 },
  gens: { de: [6.6, 2.5, 8.6], vers: [8.6, 1.3, 0], champ: 50 },
  gensOuest: { de: [-14.6, 2.5, 8.4], vers: [-11.8, 1.3, 0.5], champ: 50 },
  palissade: { de: [3.2, 2.6, 27], vers: [4.6, 0.6, 14], champ: 52 },
  // tables de devant, à l'italienne
  tables: { de: [-1.6, 3.6, 21], vers: [-1.6, 1.4, 6], champ: 58 },
  tableEst: { de: [1.5, 1.75, 12.6], vers: [3.4, 0.75, 9.9], champ: 46 },
  couvert: { de: [3.9, 1.45, 11.1], vers: [3.3, 0.72, 10.1], champ: 42 },
  ferTable: { de: [-5.4, 0.95, 13.2], vers: [-6.8, 0.45, 11.8], champ: 40 },
  ferChaise: { de: [-12.0, 1.0, 11.2], vers: [-12.8, 0.55, 9.5], champ: 46 },
  parasol: { de: [6.6, 2.0, 14.0], vers: [9.6, 1.4, 9.2], champ: 52 },
  tablesOuest: { de: [-3.6, 2.0, 14.6], vers: [-8.8, 0.9, 9.4], champ: 54 },
  // architecture à hauteur de joueur, à comparer aux bâtiments du jeu
  porche: { de: [-3.6, 1.75, 11.2], vers: [-1.4, 2.0, 4.0], champ: 48 },
  angle: { de: [6.4, 1.7, 10.6], vers: [4.2, 2.6, 4.0], champ: 50 },
  pied: { de: [-7.2, 1.3, 7.4], vers: [-5.0, 0.7, 4.0], champ: 46 },
  rive: { de: [8.6, 5.6, 10.8], vers: [3.4, 7.6, 3.4], champ: 44 },
  flanc: { de: [-19, 2.2, -4], vers: [-9, 3.6, -6], champ: 54 },
  // matières de près
  mur: { de: [-6.9, 3.0, 8.2], vers: [-6.6, 5.6, 4.0], champ: 42 },
  toit: { de: [6.5, 9.5, 13], vers: [1.5, 9.0, 3.5], champ: 42 },
  dalles: { de: [-0.4, 1.5, 12.5], vers: [-2.2, 0, 8.6], champ: 50 },
  herbe: { de: [5.5, 1.5, 24], vers: [8.5, 0.1, 18.5], champ: 50 },
  volet: { de: [3.4, 3.2, 7.4], vers: [3.4, 3.0, 4.0], champ: 40 },
  toile: { de: [4.4, 4.0, 8.4], vers: [5.6, 4.4, 4.4], champ: 44 },
  pierres: { de: [-13.2, 1.6, 7.4], vers: [-14.6, 1.2, 3.6], champ: 42 },
  vitre: { de: [-7.6, 2.4, 7.0], vers: [-5.6, 2.8, 3.9], champ: 40 },
};
export async function taverne(nom = 'taverne', noms = ['allee', 'ouest', 'est', 'terrasse', 'arriere', 'vitre']) {
  const M = window.__bar;
  for (const p of ['prete', 'maisonPrete', 'viePrete', 'discussionPrete']) await M[p];
  M.pause = true;
  const oeil = M.camera.clone();
  const faites = [];
  M.pipeline.setSize(L, H); // toujours le même cadre, quelle que soit la fenêtre
  for (const n of noms) {
    const { de, vers, champ } = VUES[n];
    oeil.fov = champ;
    oeil.aspect = L / H;
    oeil.position.set(...de);
    oeil.lookAt(...vers);
    oeil.updateProjectionMatrix();
    oeil.updateMatrixWorld(true);
    M.pipeline.forceShadow = true;
    await fetch(`/__capture?name=${nom}-${n}`, { method: 'POST', body: M.pipeline.capture(M.scene, M.preparer(oeil)) });
    faites.push(`captures/${nom}-${n}.png`);
  }
  dispatchEvent(new Event('resize'));
  return faites;
}
