// Outillage du chantier « cheveux et vêtements vivants » (étape 0, 28/11/2026). Dans la console du jeu :
//   const C = await import('/scripts/rendu/cheveux.js');
//   await C.serie(__ile, 'chv1');            // captures A/B (bascules cheveux et tissus), deux styles
//   await C.ombres(__ile, 'chv1');           // ombres chinoises des cheveux en pose de liaison (8 vues)
//   C.recouvrement('chv0', 'chv1');          // recouvrement (intersection / union) vue par vue
//   C.boites(__ile);                         // boîte de chaque groupe de mèches (pose de liaison)
//   await C.cout(__ile);                     // GPU du personnage seul (G-buffer, ombre) et processeur
// Captures dans captures/ (plugin /__capture). Sauvegarde verrouillée (skipSave) à chaque appel.
// Méthode (état des lieux du 28/11) : au repos, deux images du personnage ne se recouvrent qu'à ≈ 0,89
// (respiration) et la brise seule descend à ≈ 0,8 : l'enveloppe se juge en pose de liaison, os figés.
import { GROUPES_MECHES, MECHES_LISTE, MECHE_CODE } from '/src/models/personnage/coupes/index.js';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// pré de la Grande Île, dégagé (scripts/rendu/personnage.js) ; [x, z, orientation]
export const POSE = [-100, -400, 0.4];

// place le joueur au repos et cadre la caméra (dist, pitch, yaw autour de lui, 0 = de face ; y : hauteur
// visée au-dessus des pieds) ; jeu en pause à la fin
export async function cadre(I, { dist, pitch, yaw = 0, y, heure = 12, absYaw = null }) {
  const g = I.game;
  const P = g.player;
  const ch = g.character;
  const r = g.rig;
  g.skipSave = true;
  g.world.dayCycle.override = heure;
  g.paused = false;
  P.place(POSE[0], POSE[1], POSE[2]);
  ch.setPose('idle');
  ch.fidget = null;
  ch.idleTime = 0;
  ch.nextFidget = 1e9;
  ch.lookYaw = ch.lookTarget = 0;
  ch.lookTimer = 1e9;
  P.vel.set(0, 0, 0);
  for (let i = 0; i < 90; i++) ch.update(1 / 60, 0);
  P.sync();
  r.mode = 'shot';
  I.frame({ dist, pitch, yaw: absYaw ?? P.facing + yaw, tx: P.pos.x, tz: P.pos.z });
  r.target.y = r.focus.y = P.pos.y + y - r.lookOffset.y;
  for (let i = 0; i < 40; i++) r.update(0.05);
  for (let i = 0; i < 6; i++) g.world.update(0.016, g.camera);
  g.paused = true;
  await attendre(150);
}

// situations de la série : gros plans de la tête, cadrage « personnage », contre-jour, tempête, course, jeu
export const SITUATIONS = {
  'tete-face': (I) => cadre(I, { dist: 1.5, pitch: 0.05, yaw: 0, y: 1.42 }),
  'tete-34': (I) => cadre(I, { dist: 1.5, pitch: 0.08, yaw: -0.7, y: 1.42 }),
  'tete-profil': (I) => cadre(I, { dist: 1.5, pitch: 0.05, yaw: Math.PI / 2, y: 1.42 }),
  'tete-dos': (I) => cadre(I, { dist: 1.5, pitch: 0.12, yaw: Math.PI - 0.4, y: 1.42 }),
  personnage: (I) => cadre(I, { dist: 2.9, pitch: 0.12, yaw: -0.7, y: 1.0 }),
  contrejour: async (I) => {
    const { U } = await import('/src/core/globals.js');
    await cadre(I, { dist: 2.2, pitch: 0.1, yaw: 0, y: 1.2, heure: 18.5 });
    const s = U.uSunDir.value;
    await cadre(I, { dist: 2.2, pitch: 0.1, absYaw: Math.atan2(-s.x, -s.z), y: 1.2, heure: 18.5 });
  },
  tempete: async (I) => {
    const { U } = await import('/src/core/globals.js');
    await cadre(I, { dist: 2.9, pitch: 0.12, yaw: -0.7, y: 1.0 });
    U.uWindStrength.value = 1.8;
    for (let i = 0; i < 90; i++) I.game.character.update(1 / 60, 0);
  },
  // course du vrai moteur (clic pour aller) : le jeu tourne 1,2 s, puis pause
  course: async (I) => {
    const g = I.game;
    const P = g.player;
    await cadre(I, { dist: 3.4, pitch: 0.12, yaw: -1.3, y: 1.0 });
    g.paused = false;
    g.rig.mode = 'follow';
    P.goTo(P.pos.x + Math.sin(P.facing) * 40, P.pos.z + Math.cos(P.facing) * 40);
    await attendre(1200);
    g.paused = true;
    g.rig.mode = 'shot';
    I.frame({ dist: 3.4, pitch: 0.12, yaw: P.facing - 1.3, tx: P.pos.x, tz: P.pos.z });
    g.rig.target.y = g.rig.focus.y = P.pos.y + 1.0 - g.rig.lookOffset.y;
    for (let i = 0; i < 40; i++) g.rig.update(0.05);
    await attendre(150);
  },
  jeu: (I) => cadre(I, { dist: I.game.defaultCam.dist, pitch: I.game.defaultCam.pitch, yaw: Math.PI, y: 0.3 }),
};

// Série A/B : pour chaque style et chaque situation, la capture bascules coupées (a) puis actives (b), dans le
// même état. avatar : apparence essayée (ex. { bottom: 'jupe' }), rendue à la fin
export async function serie(I, prefixe, { styles = ['realiste', 'peint'], situations = Object.keys(SITUATIONS), bascules = ['cheveux', 'tissus'], avatar = null } = {}) {
  const g = I.game;
  const S = g.pipeline.settings;
  const st0 = g.state.settings.style;
  const av0 = g.character.avatar;
  const { U } = await import('/src/core/globals.js');
  const vent0 = U.uWindStrength.value;
  const out = [];
  try {
    if (avatar) g.character.setAvatar({ ...av0, ...avatar });
    for (const st of styles) {
      g.state.settings.style = st;
      g.applySettings();
      for (const nom of situations) {
        for (const [ab, val] of [['a', 0], ['b', null]]) {
          for (const k of bascules) S[k] = val;
          // la course et la tempête avancent la simulation : refaites pour chaque côté
          await SITUATIONS[nom](I);
          const f = `${prefixe}-${st === 'realiste' ? 'rea' : 'pei'}-${nom}-${ab}`;
          await I.capture(f);
          out.push(f);
          U.uWindStrength.value = vent0;
        }
      }
    }
  } finally {
    for (const k of bascules) S[k] = null;
    if (avatar) g.character.setAvatar(av0);
    g.state.settings.style = st0;
    g.applySettings();
    g.skipSave = true;
    g.paused = false;
    g.rig.mode = 'follow';
    g.world.dayCycle.override = null;
  }
  return out;
}

// --- enveloppe de la coupe -------------------------------------------------------------------------------
// vues des ombres chinoises : [yaw, distance, pitch] autour du centre de la tête (pose de liaison)
export const VUES_OMBRE = {
  face: [0, 1.6, 0.08],
  dos: [Math.PI, 1.6, 0.08],
  'profil-g': [Math.PI / 2, 1.6, 0.08],
  'profil-d': [-Math.PI / 2, 1.6, 0.08],
  '34-avant': [-0.7, 1.6, 0.08],
  '34-arriere': [Math.PI - 0.7, 1.6, 0.08],
  jeu: [Math.PI, 14, 0.56],
  loin15: [-0.5, 15, 0.06],
};
const TAILLE = 512;
const memoire = {};

// masques des cheveux (sommets marqués aSway ≥ 0,5) du maillage du personnage, en pose de liaison ; extra :
// maillages de détail à ajouter (cartes, brins : étapes suivantes) ; enregistrés captures/<prefixe>-ombre-<vue>
export async function ombres(I, prefixe, { extra = [], enregistrer = true } = {}) {
  const THREE = await import('/node_modules/.vite/deps/three.js');
  const R = I.game.renderer;
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'attribute float aSway; varying float vH; void main(){ vH = aSway; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vH; void main(){ if (vH < 0.5) discard; gl_FragColor = vec4(1.0); }',
    side: THREE.DoubleSide,
  });
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(I.game.character.mesh.geometry, mat));
  for (const m of extra) sc.add(m);
  const rt = new THREE.WebGLRenderTarget(TAILLE, TAILLE);
  const buf = new Uint8Array(TAILLE * TAILLE * 4);
  const C = new THREE.Vector3(0, 1.27, -0.08);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const out = {};
  for (const [nom, [yaw, dist, pitch]] of Object.entries(VUES_OMBRE)) {
    cam.position.set(C.x + Math.sin(yaw) * Math.cos(pitch) * dist, C.y + Math.sin(pitch) * dist, C.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(C);
    cam.updateMatrixWorld();
    R.setRenderTarget(rt);
    R.setClearColor(0, 1);
    R.clear();
    R.render(sc, cam);
    R.readRenderTargetPixels(rt, 0, 0, TAILLE, TAILLE, buf);
    R.setRenderTarget(null);
    const bits = new Uint8Array(TAILLE * TAILLE);
    for (let i = 0; i < bits.length; i++) bits[i] = buf[i * 4] > 127 ? 1 : 0;
    out[nom] = bits;
    if (enregistrer) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = TAILLE;
      const cx = cv.getContext('2d');
      const im = cx.createImageData(TAILLE, TAILLE);
      for (let y = 0; y < TAILLE; y++) {
        for (let x = 0; x < TAILLE; x++) {
          const v = bits[(TAILLE - 1 - y) * TAILLE + x] ? 255 : 0;
          const o = (y * TAILLE + x) * 4;
          im.data[o] = im.data[o + 1] = im.data[o + 2] = v;
          im.data[o + 3] = 255;
        }
      }
      cx.putImageData(im, 0, 0);
      await fetch(`/__capture?name=${encodeURIComponent(`${prefixe}-ombre-${nom}`)}`, { method: 'POST', body: cv.toDataURL('image/png') });
    }
  }
  rt.dispose();
  mat.dispose();
  memoire[prefixe] = out;
  return out;
}

// pics du profil haut d'un masque (maxima locaux de la ligne la plus haute par colonne) : masses lisibles
export function pointes(bits, W = TAILLE) {
  const H = bits.length / W;
  const top = new Int32Array(W).fill(-1);
  for (let x = 0; x < W; x++) {
    for (let y = H - 1; y >= 0; y--) {
      if (bits[y * W + x]) {
        top[x] = y;
        break;
      }
    }
  }
  let c = 0;
  for (let x = 2; x < W - 2; x++) {
    if (top[x] < 0) continue;
    let l = x;
    let r = x;
    while (l > 0 && top[l - 1] === top[x]) l--;
    while (r < W - 1 && top[r + 1] === top[x]) r++;
    if (l !== x) continue;
    if (top[x] - top[Math.max(0, l - 6)] >= 2 && top[x] - top[Math.min(W - 1, r + 6)] >= 2) c++;
  }
  return c;
}

// recouvrement (intersection / union) des ombres de deux séries gardées en mémoire (ombres) et pointes
export function recouvrement(a, b) {
  const A = memoire[a];
  const Bm = memoire[b];
  const res = {};
  for (const k of Object.keys(A)) {
    let i = 0;
    let u = 0;
    for (let j = 0; j < A[k].length; j++) {
      if (A[k][j] && Bm[k][j]) i++;
      if (A[k][j] || Bm[k][j]) u++;
    }
    res[k] = { recouvrement: +(i / u).toFixed(4), pointes: [pointes(A[k]), pointes(Bm[k])] };
  }
  return res;
}

// boîte (m, pose de liaison) de chaque groupe de mèches, des sommets du maillage (aSway ≥ 3 : index de mèche)
export function boites(I) {
  const g = I.game.character.mesh.geometry;
  const p = g.attributes.position;
  const sw = g.attributes.aSway;
  const out = {};
  for (let i = 0; i < p.count; i++) {
    const s = sw.getX(i);
    if (s < MECHE_CODE.base) continue;
    const grp = MECHES_LISTE[Math.floor(s - MECHE_CODE.base + MECHE_CODE.eps)].groupe;
    const b = (out[grp] ||= { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    for (let k = 0; k < 3; k++) {
      b.min[k] = Math.min(b.min[k], v[k]);
      b.max[k] = Math.max(b.max[k], v[k]);
    }
  }
  for (const k of GROUPES_MECHES) if (out[k]) for (const m of ['min', 'max']) out[k][m] = out[k][m].map((v) => +v.toFixed(4));
  return out;
}

// --- coût ------------------------------------------------------------------------------------------------
// GPU du personnage seul (scène vidée sauf lui, moins la scène vide ; médiane de 3) au cadrage « personnage »
// et à la caméra de jeu, G-buffer et ombre ; triangles et appels ; processeur de Character.update (boucle de
// 600 images à 60 i/s), et de la jupe et de l'écharpe seules
export async function cout(I, { n = 150 } = {}) {
  const g = I.game;
  const P = g.pipeline;
  const R = g.renderer;
  const gl = R.getContext();
  const scene = g.world.scene;
  const cam = g.camera;
  const ch = g.character;
  const garder = new Set();
  const marque = (o) => {
    for (let x = o; x; x = x.parent) garder.add(x);
    o.traverse((c) => garder.add(c));
  };
  marque(ch.root);
  ch.echarpe?.pans.forEach((p) => marque(p.mesh));
  if (ch.jupe) marque(ch.jupe.mesh);
  const sync = (rt) => {
    R.setRenderTarget(rt);
    if (rt.texture.type !== 1009) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4));
    else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    R.setRenderTarget(null);
  };
  const temps = (f, rt, k) => {
    f();
    sync(rt);
    const t0 = performance.now();
    for (let i = 0; i < k; i++) f();
    sync(rt);
    return (performance.now() - t0) / k;
  };
  const sauve = [];
  const cacher = (tout) => scene.traverse((o) => {
    if (o !== scene && (tout || !garder.has(o))) {
      sauve.push([o, o.visible]);
      o.visible = false;
    }
  });
  const rendre = () => {
    for (const [o, v] of sauve) o.visible = v;
    sauve.length = 0;
  };
  const net = (f, rt, k) => {
    const e = [];
    for (let j = 0; j < 3; j++) {
      cacher(false);
      const a = temps(f, rt, k);
      rendre();
      cacher(true);
      const b = temps(f, rt, k);
      rendre();
      e.push(a - b);
    }
    return +e.sort((x, y) => x - y)[1].toFixed(3);
  };
  const out = { qualite: P.settings.quality, style: P.settings.style };
  try {
    for (const [nom, c] of [['personnage', { dist: 2.9, pitch: 0.12, yaw: -0.7, y: 1.0 }], ['jeu', { dist: g.defaultCam.dist, pitch: g.defaultCam.pitch, yaw: Math.PI, y: 0.3 }]]) {
      await cadre(I, c);
      P.render(scene, cam, g.overlayScene);
      const gb = () => {
        R.setRenderTarget(P.sceneRT);
        R.render(scene, cam);
      };
      const m = { gbuffer: net(gb, P.sceneRT, n), ombre: net(() => P.shadow.render(R, scene, P.shadowCenter), P.shadow.rt, n) };
      R.info.autoReset = false;
      R.info.reset();
      cacher(false);
      gb();
      m.appels = R.info.render.calls;
      m.triangles = R.info.render.triangles;
      rendre();
      R.info.autoReset = true;
      out[nom] = m;
    }
    // processeur : boucle serrée, 60 i/s
    const N = 600;
    let t0 = performance.now();
    for (let i = 0; i < N; i++) ch.update(1 / 60, 0);
    out.processeur = { update: +((performance.now() - t0) / N).toFixed(3) };
    if (ch.jupe) {
      t0 = performance.now();
      for (let i = 0; i < N; i++) ch.jupe.update(1 / 60, i / 60, [3, 0, 2]);
      out.processeur.jupe = +((performance.now() - t0) / N).toFixed(3);
    }
    if (ch.echarpe) {
      t0 = performance.now();
      for (let i = 0; i < N; i++) ch.echarpe.update(1 / 60, i / 60, [3, 0, 2]);
      out.processeur.echarpe = +((performance.now() - t0) / N).toFixed(3);
    }
  } finally {
    g.paused = false;
    g.rig.mode = 'follow';
    g.world.dayCycle.override = null;
  }
  return out;
}
