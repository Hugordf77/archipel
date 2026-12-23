// Gros plans du visage du joueur, toujours au même endroit, à la même heure et sous le même angle : comparer avant / après
// un changement de matière (render/shaders/peau.js, oeil.js). Console du jeu :
//   const F = await import('/scripts/rendu/visage.js');
//   F.lance(() => F.serie(__ile, 'visage-avant'));        // une planche par lumière → captures/visage-avant-<lumière>.png
//   F.lance(() => F.serie(__ile, 'essai', { lumieres: ['soleil'], humeur: 'joie' }));
//   F.lance(() => F.cout(__ile));                         // temps de la carte graphique, visage plein cadre et en jeu
//   F.etat                                                // 'en cours', 'fini', le résultat ou l'erreur
//   F.lance(() => F.serie(__ile, 'visage', { bascule: true })); // avant (en haut) et après (en bas), au même instant
// Lancée en tâche de fond : l'outil de navigation coupe les appels de plus de 45 s. Sauvegarde verrouillée (skipSave).
import * as THREE from 'three';
import { U, LAYER_SHADOW } from '/src/core/globals.js';

const LIEU = [-100, -400]; // pré de la Grande Île, dégagé (scripts/rendu/personnage.js)
// heure ; cap : angle du visage par rapport à l'astre (0 : il lui fait face, π : il lui tourne le dos) ; abri : à l'ombre
export const LUMIERES = {
  soleil: { heure: 10, cap: 0.75 },
  contrejour: { heure: 16.5, cap: Math.PI - 0.5 },
  ombre: { heure: 12, cap: 0.75, abri: true },
  crepuscule: { heure: 18.6, cap: 0.9 },
  nuit: { heure: 23, cap: 0.75 },
};
// [angle autour du visage (0 : de face), distance (m), champ (degrés), hauteur au-dessus du milieu du visage (m)]
export const VUES = { face: [0, 1.15, 24, 0.02], quart: [-0.65, 1.15, 24, 0.03], profil: [-Math.PI / 2, 1.15, 26, 0.02], jeu: [-0.5, 6, 24, 0.9], macro: [-0.3, 0.7, 24, 0.01] };

export let etat = 'rien';
export function lance(f) {
  etat = 'en cours';
  f().then((r) => { etat = r === undefined ? 'fini' : r; }, (e) => { etat = String(e?.stack || e); });
  return etat;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

let abri = null;
function poserAbri(I, oui, tete) {
  abri ??= new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 12), new THREE.MeshBasicMaterial());
  abri.layers.set(LAYER_SHADOW); // vu par la carte d'ombre seulement
  if (!oui) return abri.removeFromParent();
  abri.position.copy(tete).addScaledVector(U.uSunDir.value, 9);
  I.game.world.scene.add(abri);
  abri.updateMatrixWorld(true);
  return abri;
}

// place le joueur au repos sous une lumière, jeu en pause ; rend le milieu du visage et son sens (scène)
export async function poser(I, nom, humeur = 'neutre') {
  const g = I.game;
  const P = g.player;
  const ch = g.character;
  const L = LUMIERES[nom];
  g.skipSave = true;
  g.world.dayCycle.override = L.heure;
  g.paused = false;
  for (let i = 0; i < 4; i++) g.world.update(0.016, g.camera);
  const s = U.uSunDir.value;
  P.place(LIEU[0], LIEU[1], Math.atan2(s.x, s.z) + L.cap);
  ch.setPose('idle');
  Object.assign(ch, { fidget: null, idleTime: 0, nextFidget: 1e9, lookYaw: 0, lookTarget: 0, lookTimer: 1e9 });
  P.vel.set(0, 0, 0);
  for (let i = 0; i < 90; i++) ch.update(1 / 60, 0);
  P.sync();
  ch.visage.figer(humeur);
  g.paused = true;
  g.world.scene.updateMatrixWorld(true);
  const tete = new THREE.Vector3();
  const sens = new THREE.Vector3();
  ch.visage.placeBouche(tete, sens);
  tete.y += 0.055;
  tete.addScaledVector(sens, -0.06);
  poserAbri(I, !!L.abri, tete);
  return { tete, cap: Math.atan2(sens.x, sens.z) };
}

export function camera(I, { tete, cap }, [angle, dist, champ, haut]) {
  const cam = I.game.camera.clone();
  cam.near = 0.05;
  cam.fov = champ;
  const a = cap + angle;
  cam.position.set(tete.x + Math.sin(a) * dist, tete.y + haut, tete.z + Math.cos(a) * dist);
  cam.lookAt(tete.x, tete.y - (dist > 3 ? 0.35 : 0), tete.z);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

async function image(I, cam) {
  const p = I.game.pipeline;
  for (let i = 0; i < 6; i++) {
    p.forceShadow = true;
    p.render(I.game.world.scene, cam, I.game.overlayScene);
    await attendre(20);
  }
  p.forceShadow = true;
  const url = p.capture(I.game.world.scene, cam, I.game.overlayScene);
  return createImageBitmap(await (await fetch(url)).blob());
}

export function rendreLaMain(I) {
  poserAbri(I, false);
  I.game.paused = false;
  I.game.rig.mode = 'follow';
  I.game.world.dayCycle.override = null;
}

export async function serie(I, prefixe, { lumieres = Object.keys(LUMIERES), vues = ['face', 'quart', 'profil', 'jeu'], humeur = 'neutre', cote = 640, bascule = false } = {}) {
  const g = I.game;
  g.skipSave = true;
  if (Math.hypot(g.player.pos.x - LIEU[0], g.player.pos.z - LIEU[1]) > 30) {
    I.tp(...LIEU);
    await I.settle(6000);
    g.skipSave = true;
  }
  g.ui.closePanel?.(true);
  try {
    for (const nom of lumieres) {
      const pose = await poser(I, nom, humeur);
      const c = document.createElement('canvas');
      c.width = cote * vues.length;
      c.height = bascule ? cote * 2 : cote;
      const x = c.getContext('2d');
      for (const [i, v] of vues.entries()) {
        for (const [j, fin] of (bascule ? [0, null] : [null]).entries()) {
          g.pipeline.settings.visage = fin;
          const img = await image(I, camera(I, pose, VUES[v]));
          const L = Math.min(img.width, img.height);
          x.drawImage(img, (img.width - L) / 2, (img.height - L) / 2, L, L, i * cote, j * cote, cote, cote);
          img.close();
        }
      }
      await fetch(`/__capture?name=${encodeURIComponent(`${prefixe}-${nom}`)}`, { method: 'POST', body: c.toDataURL('image/png') });
    }
  } finally {
    g.pipeline.settings.visage = null;
    rendreLaMain(I);
  }
}

// Temps de la carte graphique pour dessiner la scène (ms, médiane de n images), visage plein cadre et à distance de jeu.
export async function cout(I, n = 40) {
  const g = I.game;
  const gl = g.renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pose = await poser(I, 'soleil');
  const out = {};
  try {
    for (const [nom, v] of [['gros plan', [0, 0.55, 30, 0]], ['jeu', VUES.jeu]]) {
      const cam = camera(I, pose, v);
      const ms = [[], []];
      // avant et après en alternance : la charge de la machine pèse autant sur les deux
      for (let i = 0; i < 2 * n; i++) {
        g.pipeline.settings.visage = i % 2;
        if (ext) {
          const q = gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          g.pipeline.render(g.world.scene, cam, g.overlayScene);
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          for (let k = 0; k < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await attendre(2);
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ms[i % 2].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(q);
        } else {
          const t = performance.now();
          g.pipeline.render(g.world.scene, cam, g.overlayScene);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
          ms[i % 2].push(performance.now() - t);
          await attendre(4);
        }
      }
      const mediane = (l) => +l.sort((x, y) => x - y)[l.length >> 1].toFixed(2);
      out[nom] = { avant: mediane(ms[0]), apres: mediane(ms[1]), n, minuteur: !!ext };
    }
  } finally {
    g.pipeline.settings.visage = null;
    rendreLaMain(I);
  }
  return out;
}
