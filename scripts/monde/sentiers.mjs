// Itinéraires des sentiers du fleuve et de ses montagnes. etapes : [x, z] ; { sommet: [x, z, rayon] } : le point le plus
// haut alentour ; { sur: id, part } : un point d'un sentier déjà tracé. l : largeur (m).
export const ITINERAIRES = [
  { id: 'passeur', nom: 'Sentier du Passeur', vers: 'Le port et le fleuve', l: 2.6, etapes: [[4, -704], [14, -520], [2, -330], [-8, -168]] },
  { id: 'aiguilles', nom: 'Sentier des Aiguilles', vers: 'Les Aiguilles du Couchant', l: 2.2, etapes: [[14, -520], [-120, -500], [-268, -470], { sommet: [-450, -400, 110], belvedere: 'Belvédère du Couchant' }] },
  { id: 'aube', nom: 'Sentier de l’Aube', vers: 'Les Cimes de l’Aube', l: 2.2, etapes: [[14, -520], [240, -520], [420, -520], [564, -304]] },
  { id: 'terrasse', nom: 'Sentier de la Terrasse', vers: 'La Terrasse', l: 2.2, etapes: [[420, -520], [591, -428]] },
  { id: 'cimes', nom: 'Sentier des Cimes', vers: 'Le Belvédère de l’Aube', l: 2.2, etapes: [[420, -520], [590, -585], [735, -600], { sommet: [860, -490, 110], belvedere: 'Belvédère de l’Aube' }] },
  { id: 'grande-chaine', nom: 'Route de la Grande Chaîne', vers: 'Le Toit du fleuve', l: 2.6, etapes: [[-30, 78], [10, 200], { sommet: [300, 450, 90], belvedere: 'Le Toit du fleuve' }] },
  { id: 'corne', nom: 'Sentier de la Corne', vers: 'La Corne blanche', l: 2.2, etapes: [{ sur: 'grande-chaine', part: 0.8 }, { sommet: [-110, 490, 70], belvedere: 'La Corne blanche' }] },
];

// pente (m/m) la plus raide que l'on monte hors sentier (MONTEE de src/world/chemins/sentiers.js, un peu moins)
export const MONTEE_HORS = 0.72;
