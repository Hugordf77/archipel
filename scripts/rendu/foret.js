// Banc de la forêt de sapins (docs/foret-sapins/PROMPT.md, sections 4 et 10). Outil de développement, dans la console du jeu :
//   const F = await import('/scripts/rendu/foret.js');
//   await F.calme() && F.reserver(); await F.aller(__ile, 'coeur'); await F.alterner(__ile); F.passes(__ile);
//   await F.captures(__ile, 'foret-e0');
// Page visible, personne ne joue. Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite.

import { U } from '/src/core/globals.js';
import { AIR_U } from '/src/world/sapins/airBois.js';

// joueur [x, z], point regardé [x, z], recul et inclinaison de la caméra
export const VUES = {
  rive: { p: [-6, -172], vers: [72, 380], dist: 9, pitch: 0.06 },
  moyen: { p: [60, 105], vers: [76, 330], dist: 9, pitch: 0.06 },
  // cap est : parmi les plus chargés en sapins, et caméra hors des branches
  coeur: { p: [186, 196], vers: [240, 196], dist: 6, pitch: 0.06 },
  // carré d'essai du sous-bois : à hauteur de jeu, au ras du sol, et depuis le pré
  sousbois: { p: [40, 251], vers: [30, 262], dist: 4, pitch: 0.2 },
  sol: { p: [36, 252], vers: [31, 262], dist: 2.6, pitch: 0.5 },
  versant: { p: [42, 261], vers: [52, 249], dist: 4, pitch: 0.2 },
  // tout le bois, face au soleil : 9 h (sud-est) et 17 h 30 (ouest)
  soleil: { p: [-46, 208], vers: [-28, 220], dist: 4.5, pitch: -0.12 },
  couchant: { p: [-20, 214], vers: [-46, 224], dist: 4.5, pitch: -0.04 },
  // point de vue de l'utilisateur (« un peu trop de brume »)
  sentier: { p: [15.1, 188.8], vers: [29, 210], dist: 8, pitch: 0.03 },
  pre: { p: [-6, 120], vers: [-10, 215], dist: 6, pitch: 0.06 },
  est: { p: [36, 256], vers: [60, 250], dist: 4.5, pitch: 0.1 }, // face au soleil du matin
  lisiere: { p: [22, 243], vers: [40, 254], dist: 5, pitch: 0.12 },
  cascade: { p: [88, 262], vers: [76, 330], dist: 9, pitch: 0.02 },
};
export const HEURES = { matin: 9, midi: 12.5, soir: 18.5 };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const image = () => new Promise((r) => requestAnimationFrame(r));

// partie protégée, ciel clair, résolution et herbe figées (l'adaptation fausserait la comparaison)
export function figer(ile, echelle = 1) {
  const g = ile.game;
  g.skipSave = true;
  ile.passerTitre();
  g.weather.setMode('clear');
  const P = g.pipeline;
  P.adaptation.image = () => echelle;
  if (P.dynScale !== echelle) {
    P.dynScale = echelle;
    P.setSize(P.width, P.height);
  }
}

export async function aller(ile, vue, heure = 12.5) {
  const g = ile.game;
  const v = VUES[vue];
  figer(ile);
  ile.setHour(heure);
  ile.tp(...v.p);
  await g.islands.preload(...v.p);
  g.player.place(v.p[0], v.p[1], Math.atan2(v.vers[0] - v.p[0], v.vers[1] - v.p[1]));
  await attendre(1500);
  ile.look(...v.vers, { fx: v.p[0], fz: v.p[1], pitch: v.pitch, dist: v.dist });
  await attendre(1500);
  return etat(ile);
}

export function etat(ile) {
  const g = ile.game;
  const P = g.pipeline;
  return {
    joueur: [g.player.pos.x, g.player.pos.y, g.player.pos.z].map((v) => +v.toFixed(1)),
    taille: [P.W, P.H], echelle: P.dynScale, qualite: P.settings.quality, pluie: g.weather.rain, visible: !document.hidden,
    sapins: Object.fromEntries(g.sapins.lots.map((l) => [l.nom, l.liste.length])),
    attente: g.sapins.arbres.filter((a) => !a.pose).length, refuses: g.sapins.arbres.filter((a) => a.noye).length,
  };
}

function montrer(g, oui, quoi = 'sapins') {
  if (quoi === 'etape2') {
    // tout ce que l'étape 2 a changé : sous-bois, litière, et le détail des sapins arrêté à 9 m au lieu de 11
    montrer(g, oui, 'sousbois');
    g.sapins.espece.niveaux[0].fin = oui ? 9 : 11;
    for (const a of g.sapins.arbres) a.niveau = -1;
    g.sapins.update(g.player.pos, 0, g.camera);
    return;
  }
  if (quoi === 'air') {
    // brume, renfort des rayons et aiguilles ; la mise à jour du jeu les rétablit à l'image suivante
    if (!oui) AIR_U.uBoisAir.value.set(0, 0, 0);
    else g.airBois.update(g.player.pos, g.world.dayCycle.hour, g.weather.rain);
    g.aiguilles.mesh.visible = oui && g.bois > 0;
    return;
  }
  if (quoi === 'sousbois') {
    g.sousBois.charge = oui; // ni dessin, ni tri
    g.sousBois.objet.visible = oui;
    U.uLitiereTon.value.w = oui ? 1 : 0;
    return;
  }
  g.sapins.objet.visible = oui;
  g.sapins.charge = oui; // sans forêt : ni dessin, ni ombre, ni tri
  g.pipeline.forceShadow = true;
}

// cadence réelle sur `s` secondes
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
  const moy = d.reduce((a, b) => a + b, 0) / d.length;
  return { ms: +moy.toFixed(2), mediane: +o[o.length >> 1].toFixed(1), p95: +o[Math.floor(o.length * 0.95)].toFixed(1), ips: +(1000 / moy).toFixed(1) };
}

// touches et clics reçus par la page : quelqu'un joue
let gestes = 0;
let dernier = -Infinity;
for (const e of ['keydown', 'pointerdown', 'wheel']) {
  addEventListener(e, (x) => {
    if (!x.isTrusted) return;
    gestes++;
    dernier = performance.now();
  }, true);
}
// vrai dès que personne n'a touché la page depuis `s` secondes ; faux si ce n'est pas arrivé en `max` secondes
export async function calme(s = 8, max = 40) {
  const t0 = performance.now();
  dernier = Math.max(dernier, t0 - 1000);
  while (performance.now() - dernier < s * 1000) {
    if (performance.now() - t0 > max * 1000) return false;
    await attendre(250);
  }
  return true;
}

// avec l'accord du joueur : bandeau, et appuis sans effet sur le jeu jusqu'au rechargement de la page
export function reserver() {
  if (document.getElementById('mesure')) return;
  const d = document.createElement('div');
  d.id = 'mesure';
  d.textContent = 'Mesure en cours, ne pas toucher (recharger la page pour jouer)';
  d.style.cssText = 'position:fixed;top:6px;right:6px;z-index:99999;background:#222;color:#fff;font:13px sans-serif;padding:6px 10px;border-radius:6px';
  document.body.append(d);
  for (const e of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click', 'wheel']) {
    addEventListener(e, (x) => {
      if (!x.isTrusted || x.metaKey || x.ctrlKey) return;
      x.stopImmediatePropagation();
      if (x.cancelable) x.preventDefault();
    }, { capture: true, passive: false });
  }
}

// trois fois avec, trois fois sans, en alternance croisée (une dérive lente de la machine s'annule) ; `gestes` doit valoir 0
export async function alterner(ile, { s = 4, ordre = [1, 0, 0, 1, 1, 0], quoi = 'sapins' } = {}) {
  const g = ile.game;
  const avec = [];
  const sans = [];
  const g0 = gestes;
  try {
    for (const oui of ordre) {
      montrer(g, !!oui, quoi);
      await attendre(700);
      (oui ? avec : sans).push(await cadence(s));
    }
  } finally {
    montrer(g, true, quoi);
  }
  const m = (l) => l.reduce((a, b) => a + b.ms, 0) / l.length;
  return { gestes: gestes - g0, avec, sans, cout: +(m(avec) - m(sans)).toFixed(2), etat: etat(ile) };
}

// coût d'une image entière, carte graphique comprise, hors synchronisation de l'écran (ms) ; chaque lot masqué à son tour
export function passes(ile, { n = 6, tours = 3 } = {}) {
  const g = ile.game;
  const P = g.pipeline;
  const gl = g.renderer.getContext();
  const px = new Uint8Array(4);
  const lire = () => {
    g.renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  };
  const tour = () => {
    for (let i = 0; i < n; i++) {
      P.forceShadow = true;
      P.render(g.world.scene, g.camera, g.overlayScene);
    }
    lire();
  };
  const cout = () => {
    tour();
    const t = performance.now();
    tour();
    return (performance.now() - t) / n;
  };
  const S = g.sapins;
  const lots = [['tout', S.lots], ...S.lots.map((l) => [l.nom, [l]]), ['ombres', S.ombres]];
  const r = {};
  for (let k = 0; k < tours; k++) {
    for (const [nom, l] of lots) {
      const avec = cout();
      const meshes = l.flatMap((x) => x.meshes);
      for (const [p, m] of S.prepasses || []) if (meshes.includes(m)) meshes.push(p);
      for (const m of meshes) m.visible = false;
      const sans = cout();
      for (const m of meshes) m.visible = true;
      (r[nom] ||= []).push(+(avec - sans).toFixed(1));
      if (nom === 'tout') (r.image ||= []).push(+avec.toFixed(1));
    }
  }
  return r;
}

// coût d'une image entière avec et sans `quoi` (ms, carte graphique comprise) : utile quand l'écran bride la cadence
export function cout(ile, { quoi = 'sousbois', ordre = [1, 0, 0, 1, 1, 0], n = 12 } = {}) {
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
  const m = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  return { ...r, cout: +(m(r.avec) - m(r.sans)).toFixed(2) };
}

// quatre points de vue, matin, midi et soir : captures/<prefixe>-<vue>-<heure>.png
export async function captures(ile, prefixe, { vues = Object.keys(VUES), heures = Object.keys(HEURES) } = {}) {
  const faits = [];
  for (const v of vues) {
    await aller(ile, v, HEURES[heures[0]]);
    for (const h of heures) {
      ile.setHour(HEURES[h]);
      await attendre(1500);
      await ile.capture(`${prefixe}-${v}-${h}`);
      faits.push(`${v}-${h}`);
    }
  }
  return faits;
}
