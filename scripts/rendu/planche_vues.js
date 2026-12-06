// Planche du personnage en une seule image, aux vues de la planche de l'utilisateur (face, trois-quarts, profil,
// dos ; docs/personnage-2/references/planche-2026-12-06.webp), ou gros plans d'une partie. Console du jeu :
//   const V = await import('/scripts/rendu/planche_vues.js');
//   V.lance(() => V.vues(__ile, 'per'));                  // → captures/per.png
//   V.lance(() => V.gros(__ile, 'per-buste', [[0.9, 1.2, 0], …]));  // [hauteur visée, distance, angle]
//   V.etat                                                // 'en cours', 'fini' ou l'erreur
// Lancée en tâche de fond : l'outil de navigation coupe les appels de plus de 45 s.
import { cadre } from '/scripts/rendu/cheveux.js';

export let etat = 'rien';
export function lance(f) {
  etat = 'en cours';
  f().then(() => { etat = 'fini'; }, (e) => { etat = String(e?.stack || e); });
  return etat;
}

// prises [hauteur visée (m), distance (m), angle autour du personnage (0 : de face), pente], en cases w × h
async function compose(I, nom, prises, w, h, heure) {
  const g = I.game;
  const c = document.createElement('canvas');
  c.width = w * prises.length;
  c.height = h;
  const x = c.getContext('2d');
  for (const [i, [y, dist, yaw, pitch = 0.03]] of prises.entries()) {
    await cadre(I, { dist, pitch, yaw, y, heure });
    const url = g.pipeline.capture(g.world.scene, g.camera, g.overlayScene);
    const img = await createImageBitmap(await (await fetch(url)).blob());
    const k = h / img.height;
    const L = Math.min(img.width, w / k);
    x.drawImage(img, (img.width - L) / 2, 0, L, img.height, i * w + (w - L * k) / 2, 0, L * k, h);
    img.close();
  }
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: c.toDataURL('image/png') });
  g.paused = false;
}
export const vues = (I, nom, { dist = 3.4, heure = 12, h = 900 } = {}) => compose(I, nom, [[0.78, dist, 0], [0.78, dist, -0.62], [0.78, dist, -Math.PI / 2], [0.78, dist, Math.PI]], Math.round(h * 0.5), h, heure);
export const gros = (I, nom, prises, { w = 620, h = 700, heure = 12 } = {}) => compose(I, nom, prises, w, h, heure);
