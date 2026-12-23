// Banc des navires du fleuve (docs/navires-medievaux/PROMPT.md, étapes 0, 5 et 6). Outil de développement, dans la console du jeu :
//   const N = await import('/scripts/rendu/navires.js');
//   await N.calme() && N.reserver(); await N.captures(__ile, 'navires-e0'); await N.mesures(__ile);
// Page visible, personne ne joue. Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite.
import { figer, calme, reserver } from '/scripts/rendu/foret.js';
import { AXE, BOUTS, FLOTTE, LIBRES, LONGUEUR, NAVIRES, naviguer } from '/src/world/fleuve/navires.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Mesh } from 'three';
import { partModel } from '/src/models/lieux.js';
import { mulberry32 } from '/src/core/random.js';
import { pont } from '/src/models/batiments/navire-coque/physique.js';
import { LAYER_SHADOW } from '/src/core/globals.js';

export { calme, reserver };
export const HEURES = { midi: 12.5, soir: 18.5, nuit: 23 };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const image = () => new Promise((r) => requestAnimationFrame(r));

// autour d'un navire : angle (0 = devant la proue, 90 = de côté, 180 = derrière), recul (m), hauteur visée (m), plongée (rad)
const autour = (i, angle, recul, h, haut = 0.04) => ({ navire: i, angle, recul, h, haut });
export const VUES = {
  profil: autour(0, 90, 50, 8),
  troisquarts: autour(0, 40, 46, 8),
  face: autour(0, 0, 48, 7),
  dos: autour(0, 180, 46, 7),
  pont: autour(0, 125, 22, 4, 0.5),
  proue: autour(0, 32, 27, 4, 0.02),
  poupe: autour(0, 150, 28, 6, 0.06),
  moyen: autour(0, 55, 95, 8, 0.03),
  loin: autour(0, 55, 270, 8, 0.03),
  sillage: autour(0, 150, 60, 4, 0.3),
  // plusieurs navires (étape 6)
  flotte: autour(0, 62, 115, 6, 0.22),
  convoi: autour(0, 165, 120, 8, 0.2),
  mouillage: autour(NAVIRES.findIndex((n) => n.mouille && n.x === 240), 60, 50, 8),
  // depuis la terre : joueur [x, z], point regardé [x, z]
  rive: { p: [255, -160], vers: [240, -70] },
  port: { p: [-8, -127], vers: [300, -70] },
};
// le navire 0 au milieu du fleuve, devant le village (s = 2 500 m), puis la flotte arrêtée : les captures se comparent
export function arreter(ile, s = 2500) {
  const f = ile.game.islands.flotte;
  f.allure = 0;
  f.route = (s - NAVIRES[0].s0 + LONGUEUR) / FLOTTE.vitesse;
  for (const n of NAVIRES) naviguer(n, f.route);
}
export const repartir = (ile) => (ile.game.islands.flotte.allure = 1);

// place le joueur et la caméra ; le joueur reste derrière la caméra
export async function aller(ile, nom, heure = HEURES.midi) {
  const g = ile.game;
  const v = VUES[nom];
  figer(ile);
  ile.setHour(heure);
  let [x, z, tx, tz, o] = [];
  if (v.p) {
    [x, z] = v.p;
    [tx, tz] = v.vers;
    o = { pitch: 0.06, dist: 6 };
  } else {
    const n = NAVIRES[v.navire];
    const a = n.cap + (v.angle * Math.PI) / 180;
    [tx, tz] = [n.x, n.z];
    [x, z] = [n.x + Math.sin(a) * v.recul, n.z + Math.cos(a) * v.recul];
  }
  const l = Math.hypot(tx - x, tz - z);
  const [jx, jz] = v.p ? [x, z] : [x + ((x - tx) / l) * 8, z + ((z - tz) / l) * 8];
  ile.tp(jx, jz);
  await g.islands.preload(jx, jz);
  await attendre(2500);
  // de près, la caméra tourne autour du navire ; depuis la terre, elle est derrière le joueur
  if (o) ile.look(tx, tz, { fx: x, fz: z, ...o });
  else ile.look(tx, tz, { fx: tx + (x - tx) / l, fz: tz + (z - tz) / l, pitch: v.haut, dist: v.recul, h: v.h });
  await attendre(2500);
  return etat(ile);
}

export function etat(ile) {
  const g = ile.game;
  const P = g.pipeline;
  const f = g.islands.flotte;
  return {
    joueur: g.player.pos.toArray().map((v) => +v.toFixed(1)), camera: g.camera.position.toArray().map((v) => +v.toFixed(1)),
    taille: [P.W, P.H], qualite: P.settings.quality, visible: !document.hidden,
    navires: f.navires.filter((b) => b.niv < 3).length, niveaux: [0, 1, 2].map((k) => f.navires.filter((b) => b.niv === k).length),
    appels: g.renderer.info.render.calls, proche: Math.round(Math.min(...f.navires.map((b) => b.d))),
  };
}

// places de l'ancienne flotte : 19 navires immobiles, un tous les 84 m le long du fleuve
function anciennesPlaces() {
  const rand = mulberry32(2212);
  const voies = [0.05, 0.4, -0.38, 0.2, -0.16, -0.44, 0.36];
  const out = [];
  let [reste, i] = [42, 0];
  for (let k = 0; k + 1 < AXE.length; k++) {
    const [[ax, az, al], [bx, bz, bl]] = [AXE[k], AXE[k + 1]];
    const l = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
    for (; reste < l && out.length < 22; reste += 84) {
      const t = reste / l;
      const d = voies[i++ % 7] * (al + (bl - al) * t);
      const [x, z] = [ax + (bx - ax) * t - uz * d, az + (bz - az) * t + ux * d];
      const n = { x, z, cap: Math.atan2(ux, uz) + (rand() - 0.5) * 0.16, ech: 0.46 + 0.16 * rand(), phase: rand() * 20 };
      if (LIBRES.every(([lx, lz, r]) => Math.hypot(x - lx, z - lz) > r + 20)) out.push(n);
    }
    reste -= l;
  }
  return out;
}

// L'ancienne flotte (22/12/2026 : coque et mâts du Navire-forteresse, réduits), gardée ici pour comparer au même endroit
function anciens(g) {
  const f = g.islands.flotte;
  if (f.groupe.userData.anciens) return f.groupe.userData.anciens;
  const mat = (forme, dz, k) => ({ t: 'navire_mat', forme, dy: pont(dz), dz, k });
  const pieces = [{ t: 'navire_coque', simple: true, dy: 0, dz: 0, k: 1 }, mat(1, 16.5, 1.75), mat(0, 0, 1.85), mat(1, -16, 1.6)];
  const geos = [0, 1].map((v) => mergeGeometries(pieces.map((e) => partModel({ ...e, v, x: 0, z: 0, y: 0, rot: 0 }).solid.build().scale(e.k, e.k, e.k).translate(0, e.dy - 5.6, e.dz)), false));
  const l = anciennesPlaces().map((n) => {
    const m = new Mesh(geos[1], g.islands.mats.struct);
    m.position.set(n.x, 0, n.z);
    m.rotation.y = n.cap;
    m.scale.setScalar(n.ech);
    m.visible = false;
    f.groupe.add(m);
    return m;
  });
  return (f.groupe.userData.anciens = { l, geos });
}

// quoi : 'flotte' (montrée ou cachée), 'ancien' (nouvelle flotte ou ancienne)
export function montrer(g, oui, quoi = 'flotte') {
  const f = g.islands.flotte;
  f.medievaux.groupe.visible = oui;
  f.sillages.m.visible = oui && f.sillages.m.count > 0;
  if (quoi === 'ancien') {
    const { l, geos } = anciens(g);
    l.forEach((m) => {
      const v = Math.hypot(m.position.x - g.player.pos.x, m.position.z - g.player.pos.z) < 190 ? 0 : 1;
      m.geometry = geos[v];
      m.visible = !oui;
      if (v) m.layers.disable(LAYER_SHADOW);
      else m.layers.enable(LAYER_SHADOW);
    });
  }
  g.pipeline.forceShadow = true;
}

// images par seconde réelles sur `s` secondes (bridées par l'écran)
async function cadence(s) {
  const d = [];
  let t = await image();
  const fin = t + s * 1000;
  while (t < fin) {
    const n = await image();
    d.push(n - t);
    t = n;
  }
  const o = [...d].sort((a, b) => a - b);
  return { ips: +((1000 * d.length) / d.reduce((a, b) => a + b, 0)).toFixed(1), mediane: +o[o.length >> 1].toFixed(1), p95: +o[Math.floor(o.length * 0.95)].toFixed(1) };
}

// coût d'une image entière, carte graphique comprise (ms), flotte montrée et masquée en alternance croisée
export function cout(ile, { ordre = [1, 0, 0, 1, 1, 0, 0, 1], n = 12, quoi = 'flotte' } = {}) {
  const g = ile.game;
  const P = g.pipeline;
  const gl = g.renderer.getContext();
  const px = new Uint8Array(4);
  const tour = () => {
    for (let i = 0; i < n; i++) P.render(g.world.scene, g.camera, g.overlayScene);
    g.renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  };
  const r = { avec: [], sans: [] };
  try {
    for (const oui of ordre) {
      montrer(g, !!oui, quoi);
      tour();
      const t = performance.now();
      tour();
      r[oui ? 'avec' : 'sans'].push(+((performance.now() - t) / n).toFixed(2));
    }
  } finally {
    montrer(g, true, quoi);
  }
  const m = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  return { ...r, moyenneAvec: +m(r.avec).toFixed(2), cout: +(m(r.avec) - m(r.sans)).toFixed(2) };
}

export async function mesures(ile, vues = ['rive', 'port', 'troisquarts']) {
  const out = {};
  for (const v of vues) {
    const e = await aller(ile, v);
    out[v] = { etat: e, cadence: await cadence(5), image: cout(ile) };
  }
  return out;
}

// avant (ancienne flotte) et après, au même endroit et à la même heure
export async function avantApres(ile, prefixe, vues) {
  for (const v of vues) {
    await aller(ile, v);
    for (const [oui, nom] of [[false, 'avant'], [true, 'apres']]) {
      montrer(ile.game, oui, 'ancien');
      await attendre(600);
      await ile.capture(`${prefixe}-${v}-${nom}`);
    }
  }
}

// captures/<prefixe>-<vue>-<heure>.png
export async function captures(ile, prefixe, { vues = Object.keys(VUES), heures = ['midi'] } = {}) {
  const faits = {};
  for (const v of vues) {
    faits[v] = await aller(ile, v, HEURES[heures[0]]);
    for (const h of heures) {
      ile.setHour(HEURES[h]);
      await attendre(1500);
      await ile.capture(`${prefixe}-${v}-${h}`);
    }
  }
  return faits;
}

// le même navire, à la même place, dessiné à chaque niveau demandé : le passage de l'un à l'autre doit se voir à peine
export async function niveaux(ile, prefixe, vue, liste = [0, 1]) {
  await aller(ile, vue);
  const M = ile.game.islands.flotte.medievaux;
  const vrai = M.update;
  try {
    for (const niv of liste) {
      M.update = function (l) {
        const d = l.map((b) => b.d);
        for (const b of l) Object.assign(b, { d: [30, 150, 400][niv], niv });
        vrai.call(this, l);
        l.forEach((b, i) => (b.d = d[i]));
      };
      await attendre(700);
      await ile.capture(`${prefixe}-${vue}-niveau${niv}`);
    }
  } finally {
    delete M.update;
  }
}
