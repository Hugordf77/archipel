// Couche d'édition chargée au démarrage (src/world/terrain.json, écrite par le serveur de dev : route /__terrain
// de vite.config.js). Un exemplaire par fil : le Worker de génération a le sien, tenu à jour par les messages
// « couche » de l'IslandManager ; le fil principal garde celui-ci, que modifie l'outil Monde (Atelier).
import TERRAIN from '../terrain.json';
import { lireCouche } from './couche.js';

export const COUCHE = lireCouche(TERRAIN);
