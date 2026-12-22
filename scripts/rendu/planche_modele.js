// Comparaison du personnage renforcé (PER-001) à la planche de référence : longue focale (presque sans perspective, comme
// l'image), pose de liaison ou pose du jeu, quatre vues et gros plans. Console du jeu, en tâche de fond :
//   const M = await import('/scripts/rendu/planche_modele.js');
//   M.lance(() => M.corps(__ile, 'per1'));            // → captures/per1.png : face, trois-quarts, profil, dos
//   M.lance(() => M.prises(__ile, 'per1-v', [[1.18, 0.5, 0]]));  // [hauteur visée, hauteur cadrée (m), angle]
import { POSE } from '/scripts/rendu/cheveux.js';
import * as THREE from 'three';
import { ORIGIN } from '/src/core/globals.js';

export let etat = 'rien';
export function lance(f) {
  etat = 'en cours';
  f().then((r) => { etat = r ?? 'fini'; }, (e) => { etat = String(e?.stack || e); });
  return etat;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const FOV = 8;

// image du personnage ; reglage(ch) : appelé juste avant (pose, expression)
export async function prises(I, nom, liste, { w = 460, h = 900, heure = 12, reglage = null, lieu = POSE, niveau = 0, seul = true, avatar = null, vers = null } = {}) {
  const g = I.game;
  const P = g.player;
  const ch = g.character;
  const cam = g.camera;
  g.skipSave = true;
  g.world.dayCycle.override = heure;
  g.paused = false;
  P.place(...lieu);
  ch.setPose('idle');
  ch.fidget = null;
  ch.nextFidget = 1e9;
  ch.lookYaw = ch.lookTarget = 0;
  ch.lookTimer = 1e9;
  P.vel.set(0, 0, 0);
  if (avatar) ch.setAvatar({ ...ch.avatar, ...avatar });
  for (let i = 0; i < 120; i++) ch.update(1 / 60, 0);
  P.sync();
  for (let i = 0; i < 6; i++) g.world.update(0.016, cam); // heure demandée
  g.paused = true;
  await attendre(60);
  reglage?.(ch);
  const c = document.createElement('canvas');
  c.width = w * liste.length;
  c.height = h;
  const x = c.getContext('2d');
  const { fov, near } = cam;
  const choisir = ch.choisirFinesse;
  ch.choisirFinesse = () => ch.modele && ch.finesse(niveau);
  // seul : le personnage sur le ciel, sans décor (comme l'image), pour comparer les silhouettes
  const caches = !seul ? [] : g.world.root.children.filter((c) => c.visible && !c.getObjectById(ch.root.id) && /^(ile-|arbre|saule|erable|pnj|poses|chemins|habillage|decorations|depart|navire|dirigeable|iles-|golem|hibou|cheval|tresors|elements|feuilles|bateau|grand-oiseau)/.test(c.name));
  for (const c of caches) c.visible = false;
  try {
    for (const [i, [y, H, yaw, pitch = 0]] of liste.entries()) {
      const d = H / 2 / Math.tan((FOV * Math.PI) / 360);
      const o = { x: ch.root.position.x - ORIGIN.x, y: ch.root.position.y, z: ch.root.position.z - ORIGIN.z }; // la caméra vit en coordonnées locales (origine flottante)
      const a = P.facing + yaw;
      cam.fov = FOV;
      cam.near = Math.max(0.1, d - 1.2); // ce qui est entre l'appareil et le personnage (une butte, un arbre) est coupé
      cam.updateProjectionMatrix();
      cam.position.set(o.x + Math.sin(a) * Math.cos(pitch) * d, o.y + y + Math.sin(pitch) * d, o.z + Math.cos(a) * Math.cos(pitch) * d);
      cam.lookAt(new THREE.Vector3(o.x, o.y + y, o.z));
      cam.updateMatrixWorld();
      g.pipeline.forceShadow = true;
      const url = g.pipeline.capture(g.world.scene, cam, g.overlayScene);
      const img = await createImageBitmap(await (await fetch(url)).blob());
      const k = h / img.height;
      const L = Math.min(img.width, w / k);
      x.drawImage(img, (img.width - L) / 2, 0, L, img.height, i * w + (w - L * k) / 2, 0, L * k, h);
      img.close();
    }
  } finally {
    for (const c of caches) c.visible = true;
    ch.choisirFinesse = choisir;
    cam.fov = fov;
    cam.near = near;
    cam.updateProjectionMatrix();
    g.paused = false;
  }
  if (vers) return vers(c);
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: c.toDataURL('image/png') });
}
export const corps = (I, nom, o) => prises(I, nom, [[0.78, 1.75, 0], [0.78, 1.75, 0.62], [0.78, 1.75, Math.PI / 2], [0.78, 1.75, Math.PI]], o);
export const visage = (I, nom, o) => prises(I, nom, [[1.17, 0.46, 0], [1.17, 0.46, 0.62], [1.185, 0.12, 0], [1.12, 0.12, 0]], { w: 800, h: 700, ...o });

// course (ou marche) à la vitesse v, sur place : n images d'un cycle de deux appuis, vues de côté (yaw)
export async function cycle(I, nom, { v = 6, n = 8, yaw = Math.PI / 2, h = 480, w = 300, etat = 'RUN' } = {}) {
  const { strideLength, advanceGaitPhase } = await import('/src/entities/locomotion/pose.js');
  const ch = I.game.character;
  const c = document.createElement('canvas');
  c.width = w * n;
  c.height = h;
  const x = c.getContext('2d');
  const L = { ...I.game.player.loco };
  let phase = 0;
  const pas = 1 / 120;
  const avance = (d) => {
    phase = advanceGaitPhase(phase, v * d, strideLength(v));
    Object.assign(L, { state: etat, v, vLat: 0, phase, grounded: true, omega: 0, bank: 0, aLong: 0, inputAngle: 0, slopeAlong: 0, t: 1 });
    ch.setPose(etat === 'WALK' ? 'walk' : 'run');
    ch.update(d, Math.min(1, v / 6), { loco: L });
  };
  const duree = (2 * strideLength(v)) / v;
  for (let i = 0; i < n; i++) {
    await prises(I, '_cycle', [[0.8, 1.9, yaw]], {
      w, h,
      reglage: () => {
        for (let t = 0; t < 1.5; t += pas) avance(pas);
        while (phase > 0.06) avance(pas);
        for (let t = 0; t < (duree * i) / n; t += pas) avance(pas);
        ch.root.updateMatrixWorld(true);
      },
      vers: (img) => x.drawImage(img, i * w, 0),
    });
  }
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: c.toDataURL('image/png') });
}
