// Vues de la lumière du jour dans le bar (monde blanc), à charger dans la page : await (await import('/scripts/rendu/bar-jour.js')).jour('nom')
import { planche, VUES } from './bar.js';
import { SOL } from '../../src/essais/bar/plan.js';

Object.assign(VUES, {
  // cadrage de la capture de l'utilisateur du 24/12/2026 : tables hautes, fenêtre de la rue et porte
  tables: { j: [2.2, 0.2, Math.PI / 2, SOL], de: [0.7, SOL + 1.9, -1.7], vers: [2.35, SOL + 0.85, 2.4], champ: 56 },
  porte: { j: [-0.5, 4.9, Math.PI, SOL], de: [-0.5, SOL + 1.6, 4.4], vers: [-1.2, SOL + 0.9, -2], champ: 68 },
  contre: { j: [3, -4.6, 0, SOL], de: [0.6, SOL + 1.6, -2], vers: [-2.2, SOL + 0.5, 3.5], champ: 66 },
  contreJeu: { j: [-0.4, -1.5, 0, SOL], jeu: Math.PI },
});
export const jour = (nom, noms = ['tables', 'contre', 'contreJeu', 'service', 'porte', 'echecs'], l = 720, h = 450) => planche(nom, noms, l, h, 2);
