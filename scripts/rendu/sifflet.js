// Gros plans du sifflet qui appelle l'aigle (locomotion/chutePose.js, sifflet.js), hors du monde : la vraie scène
// (appelOiseau.js) est rejouée sur le personnage seul, lumière de studio, mêmes cadrages à chaque fois.
// À lancer dans /catalogue.html (jamais dans l'onglet où l'on joue) :
//   const F = await import('/scripts/rendu/sifflet.js');
//   await F.vues('sifflet-apres');       // face, trois quarts, profils, de près → captures/sifflet-apres-vues.png
//   await F.deroule('sifflet-apres');    // le geste image par image, vu par la caméra du jeu → …-geste.png
//   await F.cas('sifflet-apres');        // depuis le sol, chute haute, chute basse, appel abrégé → …-cas.png
import * as THREE from 'three';
import { U } from '../../src/core/globals.js';
import { creerAppel, pasAppel, abreger, planCamera } from '../../src/entities/appelOiseau.js';
import { B } from '../../src/models/personnage/index.js';
import { scene } from './repos.js';

export const CAS = {
  sol: { hauteur: 0, auSol: true },
  haut: { hauteur: 200, vy: -30, auSol: false, tombe: true },
  bas: { hauteur: 40, vy: -45, auSol: false, tombe: true },
  ras: { hauteur: 15, vy: -45, auSol: false, tombe: true },
};

// Rejoue la scène image par image ; voir(A, ev, c, t) est appelé après chaque pas (rend vrai pour arrêter)
export async function jouer(cas, voir, { dt = 1 / 60, appui = null } = {}) {
  const { c } = await scene();
  const o = CAS[cas];
  const A = creerAppel(o);
  let y = o.hauteur;
  const vel = new THREE.Vector3();
  const ride = { appel: A, riding: true, flightPhase: 'freefall', impact: 0, velocity: vel, bankAngle: 0, time: 0, vent: 0.5 };
  c.setPose('freefall');
  // vent de la chute installé avant la scène
  if (!o.auSol) {
    ride.appel = null;
    vel.set(0, o.vy, 6);
    for (let i = 0; i < 60; i++) { ride.time += dt; c.update(dt, 0, { airRide: ride, vel: vel.clone().clampLength(0, 26), facing: 0 }); }
    ride.appel = A;
  }
  let t = 0;
  for (; t < 8 && A.phase !== 'fini'; t += dt) {
    if (appui !== null && t >= appui) { abreger(A); appui = null; }
    const { dy, ev } = pasAppel(A, dt, y);
    y += dy;
    vel.set(0, A.vy, A.phase === 'elan' || A.phase === 'bond' ? 0 : 6);
    ride.time += dt;
    c.update(dt, 0, { airRide: ride, vel: vel.clone().clampLength(0, 26), facing: 0 });
    if (voir(A, ev, c, t)) return;
  }
  c.setPose('idle');
}

const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();
// caméra autour de la bouche, dans le repère du visage : angle (0 : de face, + : côté de la main), hauteur (rad), recul (m)
function autour(cam, c, [a, h, d, champ = 24]) {
  c.root.updateMatrixWorld(true);
  c.visage.placeBouche(_p, _s);
  const haut = _v.set(0, 1, 0).transformDirection(c.bones[B.HEAD].matrixWorld).clone();
  const cote = new THREE.Vector3().crossVectors(haut, _s).normalize();
  _s.crossVectors(cote, haut).normalize();
  const vise = _p.clone().addScaledVector(haut, d > 1 ? 0 : 0.01);
  cam.fov = champ;
  cam.up.copy(haut);
  cam.position.copy(vise).addScaledVector(_s, Math.cos(a) * Math.cos(h) * d).addScaledVector(cote, Math.sin(a) * Math.cos(h) * d).addScaledVector(haut, Math.sin(h) * d);
  cam.lookAt(vise);
}
// caméra de la scène, comme AirRide et CameraRig la posent (sans le ressort)
function duJeu(cam, c, A) {
  const P = planCamera(A, Math.PI, false, {});
  c.root.updateMatrixWorld(true);
  const vise = new THREE.Vector3().setFromMatrixPosition(c.bones[B.TORSO].matrixWorld).lerp(_p.setFromMatrixPosition(c.bones[B.HEAD].matrixWorld), P.tete || 0);
  cam.fov = 50 + (P.champ || 0);
  cam.up.set(0, 1, 0);
  cam.position.set(Math.sin(P.az) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.az) * Math.cos(P.pitch)).multiplyScalar(P.dist).add(vise);
  cam.lookAt(vise);
  cam.rotateZ(P.roulis || 0);
}

async function toile(nom, col, n, W, H) {
  const { renderer, pipeline, sc, camera } = await scene();
  pipeline.setSize(W, H);
  U.uShadowMap.value = pipeline.shadow.rt.depthTexture;
  U.uShadowMap2.value ||= U.uShadowMap.value;
  pipeline.shadowCenter.set(0, 0.8, 0);
  const cam = camera.clone();
  cam.aspect = W / H;
  cam.near = 0.03;
  const cv = document.createElement('canvas');
  cv.width = W * col;
  cv.height = H * Math.ceil(n / col);
  const x = cv.getContext('2d');
  let i = 0;
  return {
    prendre(texte, placer) {
      placer(cam);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      for (let k = 0; k < 2; k++) pipeline.render(sc, cam);
      const [px, py] = [(i % col) * W, Math.floor(i / col) * H];
      x.drawImage(renderer.domElement, px, py, W, H);
      x.font = '20px sans-serif';
      x.fillStyle = '#0008';
      x.fillRect(px, py, x.measureText(texte).width + 16, 30);
      x.fillStyle = '#fff';
      x.fillText(texte, px + 8, py + 21);
      i++;
    },
    finir: () => fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: cv.toDataURL('image/png') }),
  };
}

export const VUES = {
  face: [0, 0, 1.25], 'trois quarts, côté main': [0.75, 0, 1.25], 'trois quarts, autre côté': [-0.75, 0, 1.25],
  'profil, côté main': [1.5, 0, 1.25], 'profil, autre côté': [-1.5, 0, 1.25], 'de dessous': [0.25, -0.6, 1.25],
  'de près, face': [0.1, 0, 0.55], 'de près, trois quarts': [0.8, 0.05, 0.55],
};

// doigts à la bouche, au milieu du coup de sifflet
export async function vues(nom, cas = 'sol', quand = 0.62) {
  const T = await toile(`${nom}-vues`, 4, 8, 480, 480);
  await jouer(cas, (A, ev, c) => {
    if (A.phase !== 'siffle' || A.u < quand) return false;
    for (const [t, v] of Object.entries(VUES)) T.prendre(t, (cam) => autour(cam, c, v));
    return true;
  });
  await T.finir();
}

// n images également réparties de `de` (s avant le début de « siffle ») à `a` (s après)
export async function deroule(nom, { cas = 'sol', de = 0.2, a = 1.12, n = 12, vue = null, appui = null } = {}) {
  let debut = 0;
  await jouer(cas, (A, ev, c, t) => { if (A.phase === 'siffle' || (A.phase === 'plonge' && A.court)) { debut = t; return true; } return false; }, { appui });
  const T = await toile(`${nom}-geste`, 4, n, 480, 400);
  let k = 0;
  await jouer(cas, (A, ev, c, t) => {
    if (k < n && t >= debut - de + ((a + de) * k) / (n - 1) - 1e-6) {
      T.prendre(`${(t - debut).toFixed(2)} s, ${A.phase}`, (cam) => (vue ? autour(cam, c, vue) : duJeu(cam, c, A)));
      k++;
    }
    return k >= n;
  }, { appui });
  await T.finir();
}

// au moment où le son part, puis 0,12 s après, dans chaque cas
export async function cas(nom) {
  const L = [['sol', null, 'depuis le sol'], ['haut', null, 'chute, 200 m'], ['bas', null, 'chute, 40 m'], ['ras', null, 'chute, 15 m'], ['sol', 1.0, 'abrégé (G en montant)'], ['sol', 2.6, 'abrégé (G en chute)']];
  const T = await toile(`${nom}-cas`, 4, L.length * 2, 480, 400);
  for (const [q, appui, texte] of L) {
    let ts = null;
    let fait = 0;
    await jouer(q, (A, ev, c, t) => {
      if (ev.includes('siffle')) ts = t;
      if (ts !== null && t >= ts + fait * 0.12 - 1e-6) {
        T.prendre(`${texte}, son + ${(t - ts).toFixed(2)} s`, (cam) => autour(cam, c, [0.5, 0, 1.5]));
        fait++;
      }
      return fait > 1;
    }, { appui });
  }
  await T.finir();
}

// dans chaque cas : écart de la main à la bouche (mm) et pli du poignet (degrés) doigts en place, moment du son, durée tenue
export async function mesures() {
  const r = {};
  for (const [q, appui] of [['sol', null], ['haut', null], ['bas', null], ['ras', null], ['sol', 1.0], ['sol', 2.6]]) {
    const m = { mm: 0, poignet: 0, son: null, main: 0, tenu: 0 };
    await jouer(q, (A, ev, c) => {
      const S = c._sifflet;
      if (S.entre > 0.99) {
        m.mm = Math.max(m.mm, +(S.ecart * 1000).toFixed(1));
        m.poignet = Math.max(m.poignet, Math.round(S.poignet * 57.3));
        m.tenu++;
      }
      if (ev.includes('siffle')) m.son = `${A.phase} ${A.t.toFixed(2)} s, doigts ${S.entre.toFixed(2)}, tenue ${A.tenue.toFixed(2)}`;
      m.main = +A.main.toFixed(2); // à la fin : 0
    }, { appui });
    r[appui ? `${q}, G à ${appui} s` : q] = m;
  }
  return r;
}
export const tout = async (nom) => { await vues(nom); await deroule(nom); await cas(nom); return mesures(); };

// compare des réglages : liste de [légende, { doigts, dos, coude (vecteurs), dans… } (sifflet.js, SIFFLE)]
export async function essais(nom, liste, vuesEssai = [[0.3, -0.22, 1.7], [0.75, 0, 1.1]]) {
  const { SIFFLE } = await import('../../src/entities/locomotion/sifflet.js');
  const n = vuesEssai.length;
  const T = await toile(nom, 4, liste.length * n, 480, 440);
  const r = {};
  for (const [texte, o] of liste) {
    const avant = {};
    for (const [k, v] of Object.entries(o)) {
      avant[k] = SIFFLE[k].clone?.() ?? SIFFLE[k];
      if (Array.isArray(v)) SIFFLE[k].set(...v).normalize();
      else SIFFLE[k] = v;
    }
    await jouer('sol', (A, ev, c) => {
      if (A.phase !== 'siffle' || A.u < 0.62) return false;
      r[texte] = [+(c._sifflet.ecart * 1000).toFixed(1), Math.round(c._sifflet.poignet * 57.3)];
      for (const v of vuesEssai) T.prendre(`${texte} ${r[texte]}`, (cam) => autour(cam, c, v));
      return true;
    });
    for (const [k, v] of Object.entries(avant)) if (v.isVector3) SIFFLE[k].copy(v); else SIFFLE[k] = v;
  }
  await T.finir();
  return r;
}
