// Planche du salto dans le vide, image par image et à caméra posée (outil de développement, console du jeu) :
//   const S = await import('/scripts/rendu/salto.js'); await S.planche(__ile, { x, z, cap }, 'salto');
// Le joueur court vers le vide depuis (x, z), cap en radians, et saute au bord. Sauvegarde verrouillée ; tout est remis
// ensuite. Écrit captures/<nom>.png. `suite` : touche appuyée pendant le tour ({ u: 0.5, code: 'KeyG' }).
import { ORIGIN } from '/src/core/globals.js';
import { pilote, composer } from '/scripts/rendu/oiseau.js';

const MOMENTS = [0.02, 0.12, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82, 0.92, 1.05, 1.6];

export async function planche(ile, { x, z, cap, sprint = false, saute = true, elan = 5, vue = [3.4, 0.6, 1.4], moments = MOMENTS, photos = true, suite = null, l = 480, h = 480, jeu = false }, nom = 'salto') {
  // l'écran-titre se ferme en temps réel : attendre avant de prendre l'horloge
  ile.passerTitre();
  for (let i = 0; i < 60 && ile.game.titre?.actif; i++) await new Promise((r) => setTimeout(r, 100));
  const P = await pilote(ile);
  const { g } = P;
  const pl = g.player;
  const m = pl.motor;
  const cases = [];
  const journal = [];
  const fx = Math.sin(cap), fz = Math.cos(cap);
  try {
    // le terrain se charge autour du joueur : on le repose une fois le sol arrivé
    for (let k = 0; k < 40; k++) {
      ile.tp(x - fx * elan, z - fz * elan);
      P.avance(2);
      await new Promise((r) => setTimeout(r, 150));
      if (k > 12 && pl.pos.y > 1 && !pl.swimming) break;
    }
    P.avance(10);
    pl.facing = cap;
    pl._resync = true;
    // la caméra regarde vers le vide : « avant » mène au bord
    g.rig.yaw = cap + Math.PI;
    let pose = 0, saut = false, fini = false;
    const y0 = pl.pos.y;
    for (let i = 0; i < 700 && !fini; i++) {
      // vers le vide, quelle que soit la caméra
      g.input.moveVector = (_, o) => o.set(fx, 0, fz);
      P.touches(...(saut ? ['Space'] : []), ...(sprint ? ['ShiftLeft'] : []));
      const d = (pl.pos.x - x) * fx + (pl.pos.z - z) * fz;
      if (saute && !saut && d >= -0.4) { saut = true; g.input.taps.add('Space'); P.touches('Space'); }
      P.avance(1);
      const u = pl.loco.saltoU;
      journal.push([+(i / 60).toFixed(2), m.state, +u.toFixed(2), +pl.pos.y.toFixed(1), pl.mode]);
      if (suite && u >= suite.u && !suite.fait) { suite.fait = i; if (suite.code === 'KeyG') g.airRide.summon(); else g.airRide.freeFall(); }
      if (suite?.fait && (i - suite.fait) % 4 === 1 && cases.length < 16) { cases.push([`${suite.code} + ${((i - suite.fait) / 60).toFixed(2)} s`, await image()]); fini = cases.length >= 16; }
      if (!suite || !suite.fait) while (pose < moments.length && u >= moments[pose]) {
        const v = moments[pose++];
        cases.push([`tour ${v}`, await image()]);
      }
      if (pose && !suite && (m.grounded || pl.swimming)) {
        cases.push([pl.swimming ? 'eau' : m.state, await image()]);
        P.avance(12);
        cases.push(['+ 0,2 s', await image()]);
        fini = true;
      }
      if (i > 240 && !pose) fini = true;
    }
    if (photos && cases.length) await composer(cases, nom, 4);
    return { nom, images: cases.length, chute: +(y0 - pl.pos.y).toFixed(1), parti: journal.some((j) => j[2] > 0), fin: journal.at(-1), depart: +y0.toFixed(1), etats: [...new Set(journal.map((j) => j[1]))].join(' ') };
  } finally {
    delete g.input.moveVector;
    P.fin();
  }

  // caméra posée à côté du joueur : à gauche (+), en haut, devant ; ou l'image de la caméra du jeu
  async function image() {
    if (!photos) return null;
    if (jeu) return P.brute(l, h);
    const o = pl.pos;
    const cam = g.camera;
    const maj = g.rig.update;
    const champ = cam.fov;
    g.rig.update = () => {};
    cam.fov = 42;
    cam.position.set(o.x + fz * vue[0] + fx * vue[2] - ORIGIN.x, o.y + 0.65 + vue[1] - ORIGIN.y, o.z - fx * vue[0] + fz * vue[2] - ORIGIN.z);
    cam.lookAt(o.x - ORIGIN.x, o.y + 0.65 - ORIGIN.y, o.z - ORIGIN.z);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    try { return await P.brute(l, h); } finally {
      cam.fov = champ;
      cam.updateProjectionMatrix();
      delete g.rig.update;
      if (g.rig.update !== maj) g.rig.update = maj;
    }
  }
}

// Réglage de la pose sans le jeu (léger, dans /catalogue.html) : le vrai personnage et le vrai moteur sautent d'une
// falaise fictive de `haut` m, photographiés de profil et de trois quarts face.
export async function studio(nom = 'salto-studio', { haut = 22, moments = [0.03, 0.1, 0.17, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 1, 1.4, 1.75], vues = [Math.PI / 2, 0.7], W = 230, H = 300, sprint = false } = {}) {
  const THREE = await import('three');
  const { scene } = await import('/scripts/rendu/course.js');
  const { createMotor, resetMotor, stepMotor, interpolate, H: PASM } = await import('/src/entities/locomotion/motor.js');
  const { U } = await import('/src/core/globals.js');
  const { pipeline, sc, camera, c, sol, renderer } = await scene();
  pipeline.setSize(W, H);
  U.uShadowMap.value = pipeline.shadow.rt.depthTexture;
  U.uShadowMap2.value ||= U.uShadowMap.value;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  sol.position.y = -200;
  const env = { surface: 'grass', slopeX: 0, slopeZ: 0, ground: (x, z) => (z < 6 ? 0 : -haut), sweep: (m, dx, dz, r, o) => Object.assign(o, { x: m.x + dx, z: m.z + dz, hit: false, frac: 1 }) };
  const m = createMotor();
  resetMotor(m, 0, 0, 0, 0);
  const cv = document.createElement('canvas');
  const n = moments.length + 1;
  cv.width = W * n;
  cv.height = H * vues.length;
  const x = cv.getContext('2d');
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), v = {}, L = {};
  let i = 0, saut = false;
  for (let k = 0; k < 400 && i < n; k++) {
    const it = { dirX: 0, dirZ: 1, mag: 1, sprint, jumpHeld: true, jump: !saut && m.z > 5.6 };
    saut ||= it.jump;
    stepMotor(m, it, env, 1 / 60);
    m.events.length = 0;
    interpolate(m, v);
    pos.set(v.x, v.y, v.z);
    vel.set(0, m.grounded ? 0 : m.vy, m.v);
    for (const q in m) if (typeof m[q] !== 'object') L[q] = m[q];
    Object.assign(L, { swim: false, phase: m.dist * 2.4, stride: 1.3, surface: 'grass', interp: m.acc / PASM, tuning: m.T, sol: (a, b) => env.ground(a, b) - pos.y, rollT: m.state === 'ROLL' ? Math.min(1, m.t / m.T.rollTime) : 0 });
    if (c.pose !== 'run') c.setPose('run');
    c.root.position.copy(pos);
    c.update(1 / 60, 1, { loco: L, facing: 0, vel, turnRate: 0, pos });
    const texte = saut && m.grounded ? m.state : i < moments.length && L.saltoU >= moments[i] ? `tour ${L.saltoU.toFixed(2)}` : null;
    if (!texte) continue;
    if (m.grounded) i = n - 1;
    vues.forEach((a, l) => {
      camera.position.set(pos.x + Math.sin(a) * 4.4, pos.y + 0.95, pos.z + Math.cos(a) * 4.4);
      camera.lookAt(pos.x, pos.y + 0.72, pos.z);
      pipeline.shadowCenter.set(pos.x, pos.y + 0.8, pos.z);
      U.uCurveOrigin.value.copy(pos);
      for (let r = 0; r < 2; r++) pipeline.render(sc, camera);
      x.drawImage(renderer.domElement, i * W, l * H, W, H);
      x.fillStyle = '#fff';
      x.font = '14px sans-serif';
      x.fillText(texte, i * W + 6, l * H + 18);
    });
    i++;
  }
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
  return { nom, images: i };
}
