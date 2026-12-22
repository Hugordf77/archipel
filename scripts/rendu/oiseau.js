// Planche de l'oiseau de vol, image par image et à caméra posée (outil de développement, à charger dans la console du jeu) :
//   const O = await import('/scripts/rendu/oiseau.js'); await O.planche(__ile, 'oiseau-apres'); await O.cadenceVol(__ile, 8);
// Scène d'appel (surgit, choc), vol plané, battement, virage, piqué, atterrissage. Sauvegarde verrouillée ; tout est remis ensuite.
// Écrit captures/<nom>.png, réduite.
import { ORIGIN } from '/src/core/globals.js';

const DEPART = [-40, -524];
// place de la caméra autour de l'oiseau, dans le repère de son cap : à gauche (+), en haut, devant (m) ; hauteur visée
const VUES = {
  profil: [11, 1.4, 1, 0.3],
  'trois-quarts': [7.5, 2.4, 8.5, 0.3],
  dos: [0.5, 6, -12, 0.2],
  dessous: [4, -7.5, 6, 0],
  dessus: [0.1, 14, -1, 0],
  tete: [2.8, 1.4, 5.4, 0.6],
  cavalier: [3, 1.7, 2.6, 1, 0.9],
};

export async function pilote(ile) {
  const g = ile.game;
  g.skipSave = true;
  ile.passerTitre();
  g.weather.mode = 'clear';
  ile.setHour(11);
  g.ui.closePanel?.(true);
  const majRig = g.rig.update;
  let pas = 0;
  // l'horloge n'avance que sur demande (la boucle du jeu tourne à vide entre deux images)
  g.clock.getDelta = () => { const p = pas; pas = 0; return p; };
  const V = g.airRide;
  const touches = (...t) => { g.input.keys.clear(); t.forEach((k) => g.input.keys.add(k)); };
  const P = {
    g, V, touches,
    avance(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { pas = dt; g.frame(); } },
    jusqua(f, max = 900) { for (let i = 0; i < max && !f(); i++) P.avance(); return f(); },
    async image(vue, l = 960, h = 540) {
      const [gx, hy, fz, vise, av = 0] = Array.isArray(vue) ? vue : VUES[vue];
      const o = V.bird.position;
      const s = Math.sin(V.heading), c = Math.cos(V.heading);
      const cam = g.camera;
      g.rig.update = () => {};
      const champ = cam.fov;
      cam.fov = 45;
      cam.position.set(o.x + c * gx + s * fz - ORIGIN.x, o.y + hy - ORIGIN.y, o.z - s * gx + c * fz - ORIGIN.z);
      cam.lookAt(o.x + s * av - ORIGIN.x, o.y + vise - ORIGIN.y, o.z + c * av - ORIGIN.z);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      try { return await P.brute(l, h); } finally {
        cam.fov = champ;
        cam.updateProjectionMatrix();
        delete g.rig.update;
        if (g.rig.update !== majRig) g.rig.update = majRig;
      }
    },
    // l'image telle que la caméra du jeu la voit
    async brute(l = 960, h = 540) {
      await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 120); }); // onglet masqué : pas d'image, on n'attend pas
      g.rig.update(0);
      g.camera.updateMatrixWorld();
      g.world.update(0, g.camera);
      g.pipeline.forceShadow = true;
      const im = new Image();
      im.src = g.pipeline.capture(g.world.scene, g.camera, g.overlayScene);
      await im.decode();
      const t = document.createElement('canvas');
      t.width = l; t.height = h;
      const k = Math.max(l / im.width, h / im.height);
      t.getContext('2d').drawImage(im, (l - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
      return t;
    },
    async sol() {
      if (V.riding) V.finishRide();
      ile.tp(...DEPART);
      for (let i = 0; i < 60; i++) { P.avance(2); await new Promise((r) => setTimeout(r, 16)); }
    },
    // en vol stable
    async vol(...t) {
      await P.sol();
      V.summon();
      P.jusqua(() => V.appel?.phase === 'bond' && V.appel.u > 0.5);
      V.summon();
      P.jusqua(() => V.flightPhase === 'flying');
      touches(...t);
      P.avance(150);
    },
    horloge() {
      delete g.clock.getDelta;
      g.clock.getDelta();
    },
    fin() {
      touches();
      if (V.riding) V.finishRide();
      P.horloge();
      g.world.dayCycle.override = null;
      g.applySettings();
    },
  };
  return P;
}

export async function composer(cases, nom, colonnes = 3) {
  const { width: l, height: h } = cases[0][1];
  const t = document.createElement('canvas');
  t.width = l * colonnes; t.height = h * Math.ceil(cases.length / colonnes);
  const c = t.getContext('2d');
  c.font = 'bold 22px sans-serif';
  cases.forEach(([texte, im], i) => {
    const x = (i % colonnes) * l, y = Math.floor(i / colonnes) * h;
    c.drawImage(im, x, y);
    c.fillStyle = '#0008'; c.fillRect(x, y, c.measureText(texte).width + 20, 32);
    c.fillStyle = '#fff'; c.fillText(texte, x + 10, y + 24);
  });
  await fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: t.toDataURL('image/png') });
  return nom;
}

// Un battement complet et l'assise, en huit instants (profil), puis le cavalier de près
export async function battement(ile, nom = 'aigle-battement', { l = 640, h = 420 } = {}) {
  const P = await pilote(ile);
  const { V } = P;
  const cases = [];
  try {
    await P.vol('KeyW');
    P.jusqua(() => V.rythme.force > 0.95 && Math.cos(V.rythme.phase) > 0 && Math.sin(V.rythme.phase) < -0.95, 600);
    const p0 = V.rythme.phase;
    for (let i = 0; i < 8; i++) {
      P.jusqua(() => V.rythme.phase >= p0 + (i / 8) * 2 * Math.PI, 200);
      cases.push([`${i + 1}/8`, await P.image([9.5, 1.6, 4, 0.5], l, h)]);
    }
    P.jusqua(() => Math.sin(V.rythme.phase) < -0.9, 200);
    for (const [t, v] of [['assise, côté', [2.7, 1.5, 1.7, 1.05, 0.95]], ['assise, devant', [1.7, 1.9, 3.3, 1, 0.95]], ['assise, dos', [1.3, 2.3, -1.6, 0.95, 0.95]], ['assise, dessus', [0.2, 4.2, 0.6, 0.7, 0.95]]]) cases.push([t, await P.image(v, l, h)]);
    return await composer(cases, nom, 4);
  } finally {
    P.fin();
  }
}

export async function planche(ile, nom = 'oiseau', { l = 800, h = 450 } = {}) {
  const P = await pilote(ile);
  const { V } = P;
  const cases = [];
  const ajoute = async (texte, vue) => cases.push([texte, vue ? await P.image(vue, l, h) : await P.brute(l, h)]);
  const bat = () => Math.sin(V.rythme?.phase ?? V.time * 7.5);
  try {
    await P.sol();
    V.summon();
    P.jusqua(() => V.appel?.phase === 'plonge' && V.appel.u > 0.62);
    await ajoute('appel : il surgit');
    P.jusqua(() => V.appel?.phase === 'choc' && V.appel.u > 0.4);
    await ajoute('appel : choc');
    P.jusqua(() => V.flightPhase === 'flying');
    P.avance(9);
    await ajoute('reprise du vol');
    await P.vol('KeyW');
    await ajoute('vol, vue du jeu');
    await ajoute('vol, profil', 'profil');
    await ajoute('vol, trois quarts', 'trois-quarts');
    P.jusqua(() => bat() < -0.97, 120);
    await ajoute('ailes en haut', 'dos');
    P.jusqua(() => bat() > 0.97, 120);
    await ajoute('ailes en bas', 'dos');
    await ajoute('dessus', 'dessus');
    P.jusqua(() => Math.abs(bat()) < 0.12, 120);
    await ajoute('dessous', 'dessous');
    await ajoute('tête', 'tete');
    await ajoute('cavalier', 'cavalier');
    P.touches('KeyW', 'KeyD');
    P.avance(40);
    await ajoute('virage, vue du jeu');
    await ajoute('virage', 'dos');
    P.touches('KeyW', 'ControlLeft');
    P.avance(35);
    await ajoute('piqué', 'profil');
    // atterrissage : descendre jusqu'au sol, puis se poser
    for (let i = 0; i < 1500 && V.flightPhase === 'flying'; i++) {
      P.avance();
      if (i % 10 === 0) V.requestLanding();
    }
    P.touches();
    P.avance(14);
    if (V.riding) await ajoute('atterrissage : il freine', 'trois-quarts');
    P.jusqua(() => V._poseT > 0.3 || !V.riding, 400);
    if (V.riding) await ajoute('posé', 'trois-quarts');
    P.jusqua(() => !V.riding, 200);
    P.avance(16);
    await ajoute('le cavalier descend');
    P.avance(26);
    await ajoute("l'aigle repart");
    return await composer(cases, nom);
  } finally {
    P.fin();
  }
}

// Cadence en vol, temps réel, toujours au même endroit ; onglet visible, sinon la mesure ne vaut rien
export async function cadenceVol(ile, s = 8) {
  const C = await import('/scripts/rendu/cadence.js');
  const P = await pilote(ile);
  try {
    await P.vol('KeyW');
    P.horloge();
    P.touches('KeyW');
    const r = await C.chrono(ile, s);
    return { visible: document.visibilityState, vol: P.V.flightPhase, ...r };
  } finally {
    P.fin();
  }
}
