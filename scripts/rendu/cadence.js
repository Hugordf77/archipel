// Où part le temps d'une image ? Outil de développement, à charger dans la console du jeu :
//   const C = await import('/scripts/rendu/cadence.js'); await C.chrono(__ile, 8); C.familles(__ile);
// Ne change ni la partie, ni les réglages, ni la sauvegarde : tout ce qui est enveloppé ou masqué est remis avant de rendre.

// chrono : temps du processeur par poste (ms par image), cadence réelle, sur `s` secondes de jeu
export async function chrono(ile, s = 8) {
  const g = ile.game;
  const P = g.pipeline;
  const acc = {};
  const defaire = [];
  const w = (o, k, nom) => {
    if (!o || typeof o[k] !== 'function') return;
    const propre = Object.prototype.hasOwnProperty.call(o, k);
    const f = o[k];
    o[k] = function (...a) {
      const t = performance.now();
      try { return f.apply(this, a); } finally {
        const d = performance.now() - t;
        const x = (acc[nom] ||= [0, 0]);
        x[0] += d;
        x[1] = Math.max(x[1], d);
      }
    };
    defaire.push(() => { if (propre) o[k] = f; else delete o[k]; });
  };
  for (const k of Object.keys(g)) if (g[k] && typeof g[k] === 'object' && typeof g[k].update === 'function') w(g[k], 'update', k);
  for (const k of ['frame', 'updateGrass', 'updatePrompt', 'updateAudio', 'updateNavHud', 'swimCurrent']) w(g, k, k === 'frame' ? 'IMAGE' : k);
  w(P, 'render', 'RENDU');
  w(g.world.scene, 'updateMatrixWorld', 'rendu : matrices');
  w(P.shadow, 'render', 'rendu : ombres');
  w(g.ui.minimap, 'update', 'minicarte');
  w(g.islands.herbe, 'update', '(îles : herbe)');
  w(g.islands.fauna, 'update', 'faune');
  const R = g.renderer;
  const rr = R.render;
  const scene = { ms: 0, n: 0, appels: 0, tri: 0 };
  R.render = function (sc, c) {
    const la = R.getRenderTarget() === P.sceneRT;
    const t = performance.now();
    rr.call(this, sc, c);
    if (la) {
      scene.ms += performance.now() - t;
      scene.n++;
      scene.appels = R.info.render.calls;
      scene.tri = R.info.render.triangles;
    }
  };
  const dts = [];
  let last = performance.now();
  let on = true;
  const boucle = () => {
    const n = performance.now();
    dts.push(n - last);
    last = n;
    if (on) requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);
  try { await new Promise((r) => setTimeout(r, s * 1000)); } finally {
    on = false;
    defaire.reverse().forEach((f) => f());
    R.render = rr;
  }
  const n = dts.length;
  const tri = dts.slice(1).sort((a, b) => a - b);
  const total = tri.reduce((a, b) => a + b, 0);
  return {
    ips: +((1000 * (n - 1)) / total).toFixed(1),
    mediane: +tri[n >> 1].toFixed(1),
    p95: +tri[Math.floor((n - 1) * 0.95)].toFixed(1),
    scene: { ms: +(scene.ms / scene.n).toFixed(2), appels: scene.appels, triangles: scene.tri },
    echelle: P.dynScale,
    taille: [P.W, P.H],
    postes: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, `${(v[0] / n).toFixed(2)} (max ${v[1].toFixed(1)})`]).filter((e) => parseFloat(e[1]) >= 0.05).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]))),
  };
}

// familles : coût de la scène (processeur et carte graphique, ms) sans chaque famille d'objets, comparé à la scène entière.
// Chaque mesure rejoue la passe n fois entre deux lectures d'un pixel ; le jeu se fige une ou deux secondes.
export function familles(ile, { n = 4, min = 20000, max = 16 } = {}) {
  const g = ile.game;
  const P = g.pipeline;
  const R = g.renderer;
  const gl = R.getContext();
  const scene = g.world.scene;
  const cam = g.camera;
  const f4 = new Float32Array(4);
  const nom = (o) => (o.name || o.parent?.name || o.type).replace(/[\d_:,.-]+/g, '#');
  const F = new Map();
  scene.traverseVisible((o) => {
    if (!o.geometry || !o.layers.test(cam.layers)) return;
    const geo = o.geometry;
    const nb = (geo.index ? geo.index.count : geo.attributes.position?.count) || 0;
    const t = (Math.min(nb, geo.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : Number.isFinite(geo.instanceCount) ? geo.instanceCount : 1);
    const x = F.get(nom(o)) || F.set(nom(o), { l: [], tri: 0 }).get(nom(o));
    x.l.push(o);
    x.tri += t;
  });
  const auto = scene.matrixWorldAutoUpdate;
  scene.matrixWorldAutoUpdate = false;
  const passe = () => {
    R.setRenderTarget(P.sceneRT);
    R.clear(true, true, true);
    R.render(scene, cam);
  };
  const lire = () => {
    R.setRenderTarget(P.sceneRT);
    if (P.hdr) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, f4);
    else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  };
  const cout = () => {
    passe();
    lire();
    const t0 = performance.now();
    for (let i = 0; i < n; i++) passe();
    const cpu = performance.now() - t0;
    lire();
    return [(performance.now() - t0) / n, cpu / n];
  };
  const out = {};
  try {
    P.render(scene, cam, g.overlayScene);
    scene.matrixWorldAutoUpdate = false;
    cout(); // mise en route
    // sommets seuls : la même passe, un seul pixel dessiné
    const [plein, cpu] = cout();
    const T = P.sceneRT;
    const sc = T.scissor.clone();
    T.scissor.set(0, 0, 1, 1);
    T.scissorTest = true;
    try { out.sommets = +cout()[0].toFixed(1); } finally {
      T.scissor.copy(sc);
      T.scissorTest = false;
    }
    out.scene = `${plein.toFixed(1)} ms, dont processeur ${cpu.toFixed(1)}`;
    // chaque famille entre deux mesures témoins
    let temoin = cout()[0];
    const l = [];
    for (const [k, x] of [...F].filter(([, x]) => x.tri > min).sort((a, b) => b[1].tri - a[1].tri).slice(0, max)) {
      const m = x.l.map((o) => o.layers.mask);
      for (const o of x.l) o.layers.mask = 0;
      let sans;
      try { sans = cout()[0]; } finally { x.l.forEach((o, i) => { o.layers.mask = m[i]; }); }
      const apres = cout()[0];
      l.push([(temoin + apres) / 2 - sans, `${k} (${x.l.length} obj., ${Math.round(x.tri / 1000)} k tri., écart des témoins ${Math.abs(apres - temoin).toFixed(1)})`]);
      temoin = apres;
    }
    out.gagneSans = l.sort((a, b) => b[0] - a[0]).map(([v, k]) => `${v.toFixed(1)} ms : ${k}`);
  } finally {
    scene.matrixWorldAutoUpdate = auto;
    R.setRenderTarget(null);
  }
  return out;
}
