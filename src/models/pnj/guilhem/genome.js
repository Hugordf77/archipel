// Identité de Guilhem, protecteur du village : ce que le monde lit d'un habitant (nom, île, métier, démarche), sans tenue
// composée (son corps et ses vêtements viennent de Blender). modele : reconnu par entities/pnj/PnjSculpte.js ; bourg et
// place : son coin du pré aux chênes, et le rayon de ses balades (m) ; titre : affiché à la place du métier ; semelles :
// hauteur dont il monte sur un chemin pavé (les pierres dépassent le sol, world/chemins/autotile.js, DY).
export const GENOME = {
  nom: 'Guilhem', modele: 'guilhem', graine: 52, age: 'adulte', ile: 'plateau', metier: 'villageois', titre: 'Protecteur du village',
  demarche: { allure: 0.95, bras: 1, voute: 0 },
  bourg: 'pre',
  place: { x: -162.7, z: -906.4, rayon: 4 },
  semelles: 0.068,
};
