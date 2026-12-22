// Prises de vue du ciel (outil de développement, dans la page du jeu) : mêmes lieux, mêmes heures, même taille
// d'image, pour comparer un avant et un après :
//   const C = await import('/scripts/rendu/banc/ciel.js'); C.lance(__ile, 'avant'); puis lire C.etat
// Sorties : captures/ciel-<série>-<vue>.png ; planche : python3 scripts/rendu/banc/planche_ciel.py avant apres
import * as B from './banc.js';
import * as G from '../gpu.js';
import { computeHorizonDip } from '/src/world/env/sky.js';

// vise: 'soleil' | 'dos-soleil' | [x, y, z] ; pente en radians ; meteo : mode de la météo (défaut : clair)
export const VUES = {
  midi: { heure: 11.5, joueur: [-100, -400], cam: [-100, 31, -362], visee: 'dos-soleil', pente: 0.12 },
  'midi-soleil': { heure: 10, joueur: [-100, -400], cam: [-100, 31, -362], visee: 'soleil', pente: 0.3 },
  coucher: { heure: 18.7, joueur: [-8, -150], cam: [-12, 4, -100], visee: 'soleil', pente: 0.12 },
  'coucher-dos': { heure: 18.7, joueur: [-8, -150], cam: [-12, 6, -60], visee: 'dos-soleil', pente: 0.16 },
  lever: { heure: 6.9, joueur: [-8, -150], cam: [28, 4.5, -100], visee: 'soleil', pente: 0.14 },
  nuit: { heure: 23, joueur: [-8, -150], cam: [-10, 4, -60], vise: [-240, 70, -500] },
  zenith: { heure: 23, joueur: [-8, -150], cam: [-10, 4, -112], vise: [-10, 118, -212] },
  vol: { heure: 13, joueur: [-120, -1250], cam: [-120, 380, -1250], vise: [-500, 400, -2200] },
  'vol-haut': { heure: 16, joueur: [-120, -1250], cam: [-120, 900, -1250], vise: [900, 860, -2200] },
  tempete: { heure: 13, meteo: 'tempete', joueur: [-100, -400], cam: [-100, 31, -362], visee: 'dos-soleil', pente: 0.12 },
};

export const etat = { fini: true, faites: [], erreur: null };

function point(ile, v) {
  const s = ile.U.uSunSkyDir.value;
  const k = v.visee === 'soleil' ? 1 : -1;
  const h = Math.hypot(s.x, s.z) || 1;
  const d = 100;
  return [v.cam[0] + (s.x / h) * k * d, v.cam[1] + Math.tan(v.pente || 0) * d, v.cam[2] + (s.z / h) * k * d];
}

// une vue : joueur posé, îles chargées, caméra figée, heure et météo figées
export async function vue(ile, v, { charge = true } = {}) {
  const game = ile.game;
  if (charge) {
    ile.tp(v.joueur[0], v.joueur[1]);
    await B.attendreChargement(ile, { max: 15000 });
  }
  B.figer(ile, v.heure);
  const tempete = v.meteo === 'tempete';
  game.weather.setMode(tempete ? 'tempete' : 'clair');
  game.weather.rain = tempete ? 1 : 0;
  game.world.rain = game.weather.rain;
  game.world.update(0, game.camera);
  const poser = B.poser(ile, { cam: v.cam, vise: v.vise || point(ile, v) });
  // horizon du monde courbé recalculé pour cette caméra, comme le fait CameraRig en jeu
  const av = { x: 0, y: 0 };
  const pose = () => {
    poser();
    const e = game.camera.matrixWorld.elements;
    const n = Math.hypot(e[8], e[10]) || 1;
    av.x = -e[8] / n;
    av.y = -e[10] / n;
    const U = ile.U;
    U.uCurveDir.value.set(av.x, av.y);
    U.uHorizonDip.value = computeHorizonDip(game.camera, U.uCurveOrigin.value, av, U.uCurvature.value);
  };
  pose();
  // image en orbite libre pendant le chargement : la pose est refaite à chaque image
  game.rig.update = pose;
  await ile.settle(600);
  B.figer(ile, v.heure);
  game.weather.setMode(tempete ? 'tempete' : 'clair');
  if (tempete) game.weather.rain = 1;
  game.world.rain = game.weather.rain;
  game.world.update(0, game.camera);
  pose();
  // carte des nuages de cet état, entière (nuages.js)
  game.world.sky.nuages?.refaire();
}

// coût de l'image (ms), vue figée, aux trois qualités : médiane de cinq bancs synchrones (gpu.js) ; gbuffer et
// image complètes, plus le travail par image du ciel s'il en a un (sky.rendreTranche)
export async function mesure(ile, serie, { vues = ['midi', 'vol'], qualites = ['low', 'medium', 'high'], n = 12 } = {}) {
  const game = ile.game;
  Object.assign(etat, { fini: false, faites: [], erreur: null, mesures: {} });
  try {
    for (const q of qualites) {
      const rendre = B.preparer(ile, { qualite: q });
      try {
        for (const nom of vues) {
          await vue(ile, VUES[nom]);
          const runs = [];
          for (let i = 0; i < 5; i++) {
            runs.push(G.banc(ile, n));
            await new Promise((r) => setTimeout(r, 60));
          }
          const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[2];
          etat.mesures[`${q}-${nom}`] = { gbuffer: med('gbuffer'), composition: med('composition'), image: med('image') };
          etat.faites.push(`${q}-${nom}`);
        }
      } finally {
        rendre();
      }
    }
  } catch (e) {
    etat.erreur = String(e?.stack || e);
  } finally {
    const rig = game.rig;
    if (rig.__updateBanc) rig.update = rig.__updateBanc;
    delete rig.__updateBanc;
    ile.follow();
    game.world.dayCycle.override = null;
    game.applySettings();
    etat.fini = true;
  }
  return etat.mesures;
}

export async function lance(ile, serie, { vues = Object.keys(VUES), style = 'realiste', qualite = 'high' } = {}) {
  const game = ile.game;
  Object.assign(etat, { fini: false, faites: [], erreur: null });
  const rendre = B.preparer(ile, { qualite });
  game.pipeline.settings.style = style;
  try {
    for (const n of vues) {
      await vue(ile, VUES[n]);
      game.pipeline.forceShadow = true;
      const url = game.pipeline.capture(game.world.scene, game.camera, game.overlayScene);
      await fetch(`/__capture?name=${encodeURIComponent(`ciel-${serie}-${n}`)}`, { method: 'POST', body: url });
      etat.faites.push(n);
    }
  } catch (e) {
    etat.erreur = String(e?.stack || e);
  } finally {
    const rig = game.rig;
    if (rig.__updateBanc) rig.update = rig.__updateBanc;
    delete rig.__updateBanc;
    ile.follow();
    game.world.dayCycle.override = null;
    rendre();
    game.applySettings();
    etat.fini = true;
  }
}
