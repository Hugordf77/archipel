// Les deux chemins de terre qui mènent au Grand Pont, depuis le sentier du Passeur (nord) et la Route de la Grande Chaîne (sud).
// Même forme que src/world/sentiers.json, que scripts/monde/construire.mjs réécrit ; lus avec lui par chemins/sentiers.js.
// Points [x, z, y] tous les 4 m, posés sur le relief du 23/12/2026 ; relie : pas de panneau, il y en a un au sentier rejoint.
export const CHEMINS = [
  {
    id: 'grand-pont-nord', nom: 'Chemin du Grand Pont', vers: 'La Grande Chaîne', l: 2.4, relie: true, belvederes: [],
    pts: [
      -75, -160, 4.45, -74.8, -164, 4.13, -74, -168, 3.47, -72.3, -171.6, 3.13, -70, -174.9, 3.15, -67.1, -177.7, 3.2,
      -63.8, -180, 3.26, -60.1, -181.8, 3.17, -56.4, -183.2, 3.01, -52.5, -184.3, 3.25, -48.5, -185, 3.46, -44.5, -185.5, 3.56,
      -40.5, -185.6, 3.7, -36.5, -185.5, 3.84, -32.5, -185.3, 3.85, -28.4, -184.8, 3.84, -24.5, -184.1, 3.82, -20.5, -183.2, 3.78,
      -16.7, -182, 4.26, -13, -180.4, 4.61, -9.4, -178.6, 4.56,
    ],
  },
  {
    id: 'grand-pont-sud', nom: 'Chemin du Grand Pont', vers: 'La Côte aux villages', l: 2.4, relie: true, belvederes: [],
    pts: [
      -93.5, 77, 7.49, -91.8, 80.4, 8.41, -88, 81.6, 8.1, -84, 81.9, 7.84, -80, 82, 7.85, -76, 82.1, 7.93,
      -72, 82.2, 7.8, -68.1, 82.4, 7.53, -64.1, 82.8, 7.08, -60.1, 83.2, 6.57, -56.1, 83.7, 6.22, -52.2, 84.2, 6.02,
      -48.2, 84.3, 5.85, -44.2, 84.1, 5.79, -40.2, 83.7, 5.95, -36.3, 83.2, 6.4, -32.3, 82.5, 6.45, -28.4, 81.7, 6.59,
    ],
  },
];
