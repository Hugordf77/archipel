// Film d'un coup d'épée image par image (chantier des particules : captures/effets-epee/prompt.md) : la boucle du jeu est
// arrêtée, le temps avance d'un pas fixe de 1/120 s et une image est gardée aux instants demandés. Console du jeu :
//   const C = await import('/scripts/rendu/coup_epee.js');
//   C.lance(() => C.film(__ile, 'coup-herbe', { lieu: [x, z, cap] }));   // → captures/coup-herbe.png
// puis C.etat. Instants comptés depuis l'appui (la lame frappe de 0,12 à 0,22 s au premier coup).
import * as THREE from 'three';
import { ORIGIN } from '/src/core/globals.js';

export let etat = 'rien';
export function lance(f) {
  etat = 'en cours';
  f().then((r) => { etat = r ?? 'fini'; }, (e) => { etat = String(e?.stack || e); });
  return etat;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
export const vus = []; // contacts relevés par les films : [film, matière, sol ?, instant (s), x, y, z]
export const INSTANTS = [0.12, 0.15, 0.18, 0.22, 0.32, 0.47, 0.72, 1.12];

// lieu : [x, z, cap] ; coup : 1 à 4, ou 5 (saut vertical, instants comptés depuis le choc au sol) ; angle, pente,
// distance : appareil autour du joueur
export async function film(I, nom, { lieu, coup = 1, angle = 0.9, pente = 0.15, distance = 3.2, fov = 38, cote = 400, heure = 11, instants = INSTANTS } = {}) {
  const g = I.game;
  const P = g.player;
  g.skipSave = true;
  g.world.dayCycle.override = heure;
  g.paused = false;
  if (g.ui.panelOpen) g.ui.closePanel(); // un panneau ouvert bloque les commandes
  P.place(...lieu);
  P.vel.set(0, 0, 0);
  await attendre(2500); // herbe et décor du lieu
  const { renderer, clock } = g;
  const delta = clock.getDelta;
  const pas = 1 / 120;
  const c = document.createElement('canvas');
  c.width = cote * instants.length;
  c.height = cote;
  const x = c.getContext('2d');
  const cam = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, g.camera.near, g.camera.far);
  cam.layers.mask = g.camera.layers.mask;
  const avance = (n, fin = () => false) => {
    for (let i = 0; i < n && !fin(); i++) g.frame();
  };
  renderer.setAnimationLoop(null);
  // personne d'autre ne joue pendant le film : touches et clics ignorés, aucune intention de déplacement
  const libre = { move: new THREE.Vector3(), stick: { x: 0, y: 0 }, armed: true };
  g.buildIntent = () => libre;
  g.handleKey = g.handleClick = () => true;
  const onContact = g.combat.onContact;
  let t = 0;
  g.combat.onContact = (q) => {
    vus.push([nom, q.matiere, q.sol, +t.toFixed(3), ...[q.x, q.y, q.z].map((v) => +v.toFixed(2))]);
    onContact(q);
  };
  clock.getDelta = () => pas;
  try {
    avance(60);
    const m = P.motor;
    if (coup === 5) {
      // bond, puis attaque en l'air : on attend que la lame touche le sol
      m.vy = 4.5;
      m.grounded = false;
      m.state = 'JUMP';
      avance(6);
      P.attaquer();
      avance(240, () => m.state === 'SLAM');
    } else {
      for (let k = 1; k <= coup; k++) {
        if (k > 1) avance(120, () => m.state === 'SLASH' && m.coup === k - 1 && m.t > 0.25);
        P.attaquer();
      }
      if (coup > 1) avance(120, () => m.coup === coup);
    }
    const a = lieu[2] + angle;
    const [px, py, pz] = [P.pos.x - ORIGIN.x, P.pos.y + 0.75, P.pos.z - ORIGIN.z];
    cam.position.set(px + Math.sin(a) * Math.cos(pente) * distance, py + Math.sin(pente) * distance, pz + Math.cos(a) * Math.cos(pente) * distance);
    cam.lookAt(px, py, pz);
    cam.updateMatrixWorld();
    for (const [i, quand] of instants.entries()) {
      for (; t < quand - 1e-6; t += pas) g.frame();
      g.pipeline.forceShadow = true;
      const img = await createImageBitmap(await (await fetch(g.pipeline.capture(g.world.scene, cam, g.overlayScene))).blob());
      const k = Math.min(img.width, img.height);
      x.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, i * cote, 0, cote, cote);
      img.close();
      x.fillStyle = '#fff';
      x.font = '20px sans-serif';
      x.fillText(`${quand.toFixed(2)} s`, i * cote + 10, 26);
    }
  } finally {
    g.combat.onContact = onContact;
    delete g.buildIntent;
    delete g.handleKey;
    delete g.handleClick;
    clock.getDelta = delta;
    clock.getDelta();
    renderer.setAnimationLoop(() => g.frame());
  }
  if (g.ui.panelOpen || !g.combat.geste || g.combat.geste < 1) throw new Error(`aucun coup parti : ${nom}`);
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: c.toDataURL('image/png') });
}
