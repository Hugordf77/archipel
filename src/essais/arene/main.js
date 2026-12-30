// L'arène (/monde-blanc.html?combat, serveur de développement) : le duel contre le guerrier buffle, seul, dans le monde blanc. Vrais
// joueur, buffle, épée, caméra, effets et sons du jeu ; ni île, ni herbe, ni sauvegarde : tout s'ouvre en quelques secondes et chaque
// image se juge sans décor. La logique du duel est celle du jeu (gameplay/duel.js).
// 1 : il se bat · 2 : il encaisse sans répondre · 3 : ralenti · R : recommencer · T : heure du jour
import '../../app/setup.js';
import '../../ui/style.css';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ORIGIN, U } from '../../core/globals.js';
import { Input } from '../../core/Input.js';
import { GamepadInput } from '../../core/Gamepad.js';
import { Pipeline } from '../../render/Pipeline.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { DayCycle } from '../../world/env/daycycle.js';
import { Sky } from '../../world/env/sky.js';
import { Character } from '../../entities/character/Character.js';
import { Player } from '../../entities/Player.js';
import { Buffle } from '../../entities/buffle/Buffle.js';
import { LocoFeedback } from '../../entities/locomotion/feedback.js';
import { CameraRig } from '../../app/CameraRig.js';
import { AudioEngine } from '../../audio/AudioEngine.js';
import { Combat } from '../../gameplay/Combat.js';
import { Verrou } from '../../gameplay/Verrou.js';
import { Vie } from '../../gameplay/Vie.js';
import { EffetsBuffle } from '../../gameplay/effetsBuffle.js';
import { CameraCoups } from '../../gameplay/cameraCoups.js';
import { Portrait } from '../../gameplay/portrait.js';
import { A_TERRE } from '../../entities/combat/adversaire.js';
import { cameraDuel, majDuel, rythmeDuel } from '../../gameplay/duel.js';
import { rangementDos } from '../../gameplay/armes.js';
import { BarreEnnemi } from '../../ui/barreEnnemi.js';
import { Coeurs } from '../../ui/coeurs.js';
import { h } from '../../ui/dom.js';
import { setGroundProvider } from '../../world/navigation.js';

const HEURES = [17.3, 8.4, 12.5, 19, 22];
const RAYON = 22; // m : on n'en sort pas
const PIERRES = 36; // m : le cercle, assez loin pour ne jamais boucher la vue
const rien = () => {};

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
pipeline.setQuality('high');
U.uCurvature.value = 0;

// décor : un sol clair en grandes dalles, qui donne la vitesse, et un cercle de pierres levées, qui donne la profondeur quand la vue tourne
const scene = new THREE.Scene();
const teinte = (geo, v) => {
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => v * [1, 0.975, 0.93][i % 3]), 3));
  return geo;
};
const dalles = [];
for (let i = -16; i < 16; i++) {
  for (let j = -16; j < 16; j++) {
    const x = i * 3 + 1.5, z = j * 3 + 1.5;
    if (Math.hypot(x, z) > 46) continue;
    const v = 0.6 + 0.05 * ((i + j) & 1) + 0.03 * Math.sin(i * 12.99 + j * 78.2);
    dalles.push(teinte(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2).translate(x, 0.004, z), v));
  }
}
const pierres = [];
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2, t = 4.6 + 2.4 * Math.abs(Math.sin(i * 2.7));
  pierres.push(teinte(new THREE.BoxGeometry(1.3, t, 0.8).rotateZ(0.05 * Math.sin(i * 5)).rotateY(a).translate(Math.sin(a) * PIERRES, t / 2 - 0.1, Math.cos(a) * PIERRES).toNonIndexed(), 0.66));
}
const mat = (o = {}) => toonMaterial({ color: 0xffffff, rough: 1, rim: 0, pigment: 0, ...o });
const fond = new THREE.Mesh(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2), mat({ color: 0x8f8a80 }));
const sol = new THREE.Mesh(mergeGeometries(dalles), mat({ vertexColors: true }));
const cercle = new THREE.Mesh(mergeGeometries(pierres), mat({ vertexColors: true }));
cercle.castShadow = true;
cercle.layers.enable(1);
scene.add(fond, sol, cercle);
setGroundProvider(() => 0);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
const rig = new CameraRig(camera);
rig.distance = rig.cur.distance = 10;
rig.pitch = rig.cur.pitch = 0.3;
rig.groundFn = () => 0;

const character = new Character();
const player = new Player(character);
scene.add(character.root, character.dust, character.foam);
const input = new Input(canvas);

const ui = document.createElement('div');
ui.className = 'arene-ui';
document.body.append(ui);
const ennemi = new BarreEnnemi();
const coeurs = new Coeurs();
const rouge = h('div', { class: 'degats-ecran' });
const fade = h('div', { class: 'paper-fade' });
ui.append(ennemi.el, coeurs.el);
document.body.append(rouge, fade);

const g = {
  canvas, renderer, pipeline, scene, camera, rig, player, character, input, rouge, fade,
  overlayScene: new THREE.Scene(),
  audio: new AudioEngine({ master: 0.8, ambience: 0, nature: 0, weather: 0, sfx: 0.8, music: 0.2 }),
  state: { settings: { motion: { shake: true }, pad: {} }, player: { arme: 'epee' }, sel: 0 },
  ui: { panelOpen: false, toast: rien, ennemi, coeurs, root: ui },
  chemins: { styleEn: () => 'gravier' }, // le fer et les pas y lèvent de la terre
  clock: new THREE.Clock(),
  openInventory: rien, openJournal: rien, openMap: rien, openSettings: rien, markDirty: rien, interactPrimary: () => false,
  peutCombattre: () => !(player.locked || player.mode === 'action' || player.mode === 'seated'),
  enDuel: () => !!g.verrou.pris && g.peutCombattre(),
  touchable: () => !g.vie.ko && !A_TERRE.has(player.motor.state),
  handleKey: (code) => touche(code),
  blessure(force) {
    rouge.style.setProperty('--force', force.toFixed(2));
    rouge.classList.remove('on');
    void rouge.offsetWidth;
    rouge.classList.add('on');
    character.rougir(force);
  },
  reposer: () => recommencer(),
};
g.pad = input.pad = new GamepadInput(g);
character.porterArme(rangementDos('epee'));
g.vie = new Vie(g);
g.buffle = new Buffle({ root: scene });
g.cameraCoups = new CameraCoups();
g.portrait = new Portrait(g);
g.effetsBuffle = new EffetsBuffle(g);
g.locoFx = new LocoFeedback(g);
g.verrou = new Verrou();
g.combat = new Combat(g);
g.overlayScene.add(g.combat.trainee.mesh);
const CAMP = { x: 0, z: 0, rot: 0, rayon: 9 };
g.buffle.poser(CAMP);
g.pret = g.buffle.charger().then(() => g.combat.cibles.add(g.buffle.cible));

function placer(x, z, cap = Math.atan2(-x, -z)) {
  player.pos.set(x, 0, z);
  player.facing = cap;
  player.vel.set(0, 0, 0);
  player.mode = 'free';
  player.target = null;
  player._resync = true;
  player.sync();
  rig.yaw = rig.cur.yaw = cap + Math.PI;
  rig.target.set(x, 0.3, z);
  rig.focus.copy(rig.target);
}
function recommencer() {
  const b = g.buffle;
  b.poser(CAMP); // un cerveau neuf : toute sa vie, aucune colère
  g.combat.cibles.add(b.cible);
  g.vie.v.pv = g.vie.max;
  coeurs.regler(g.vie.v.pv, g.vie.max, 0);
  placer(0, 7);
  pipeline.forceShadow = true;
}

// --- modes d'essai ---
let mode = 1;
let lent = false;
function passif() {
  const C = g.buffle.cerveau;
  if (!C || C.etat === 'mort') return;
  C.repit = 99;
  C.deplacer = rien;
  C.suivre = () => false;
  g.vie.v.pv = g.vie.max;
  if (C.pv < 30) C.pv = 60;
}
function choisir(n) {
  mode = n;
  const C = g.buffle.cerveau;
  if (n === 1 && C) {
    delete C.deplacer;
    delete C.suivre;
    C.repit = 0.4;
  }
  ecrire();
}
const jour = new DayCycle();
jour.override ??= HEURES[0];
const ciel = new Sky();
ciel.prepare(renderer);
pipeline.nuages = ciel.nuages;
pipeline.aurores = ciel.aurores;
scene.add(ciel.group);

function touche(code) {
  if (code === 'KeyV') g.peutCombattre() && player.attaquer();
  else if (code === 'KeyB' && g.enDuel()) player.technique();
  else if (code === 'Digit1' || code === 'Digit2') choisir(Number(code[5]));
  else if (code === 'Digit3') (lent = !lent), ecrire();
  else if (code === 'KeyR') recommencer();
  else if (code === 'KeyT') (jour.override = HEURES[(HEURES.indexOf(jour.override) + 1) % HEURES.length]), (pipeline.forceShadow = true);
  else return false;
  return true;
}
input.onKey = (code, e) => (e?.repeat ? false : touche(code));
input.onDrag = (dx, dy) => rig.rotate(-dx * 0.006, dy * 0.004);
input.onWheel = (d) => rig.zoom(d > 0 ? 1.08 : 0.93);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => g.audio.resume());

const aide = document.getElementById('aide');
aide.style.cssText += 'left:auto;right:16px;top:14px;bottom:auto;max-width:380px;white-space:pre-line;background:rgb(28 20 14 / .62);color:#fff3df;padding:8px 14px;border-radius:10px;font-size:13px;z-index:9';
function ecrire() {
  aide.textContent = `${mode === 1 ? '● Il se bat' : '○ Il se bat'} (1)   ${mode === 2 ? '● Il encaisse' : '○ Il encaisse'} (2)   ${lent ? '● Ralenti' : '○ Ralenti'} (3)\nR : recommencer · T : heure\nV ou □ : frapper\nB ou △ : estoc · □△ balayage\n□□△ glissade · □□□△ salto\nPoint DORÉ sur lui, △ : courir sur sa hache plantée, ou l’attraper au vol\nDernier coup : le coup final part tout seul\nX ou L2 : garde, puis Espace ou ✕ : esquive`;
}
ecrire();

const I = { move: new THREE.Vector3(), stick: { x: 0, y: 0 } };
g.buildIntent = () => {
  input.moveVector(rig.forward, I.move);
  const a = input.axes();
  I.stick.x = a.x;
  I.stick.y = a.y;
  I.sprint = input.run;
  I.walk = input.keys.has('AltLeft') || input.keys.has('AltRight');
  const saut = input.consumeTap('Space');
  I.jump = g.pad.consume('jump') || saut;
  const roule = input.consumeTap('KeyC');
  I.roll = g.pad.consume('roll') || roule;
  I.jumpHeld = input.keys.has('Space') || g.pad.jumpHeld;
  I.armed = g.peutCombattre();
  I.guard = I.armed && (input.keys.has('KeyX') || !!g.pad.guard);
  g.verrou.dire(I);
  input.taps.clear();
  return I;
};
g.majBuffle = (dt) => majDuel(g, dt);

function evenements() {
  for (const e of player.events) {
    g.locoFx.handle(e);
    g.vie.evenement(e);
  }
  player.events.length = 0;
}
function pas(dt) {
  if (mode === 2) passif();
  g.pad.poll(dt);
  player.update(dt, g.buildIntent());
  evenements();
  g.combat.update(dt);
}
g.frame = () => {
  const brut = g.clock.getDelta();
  const dt = Math.min(0.05, brut) * rythmeDuel(g, brut) * (lent ? 0.3 : 1);
  U.uTime.value += dt;
  // machine lente : le combat garde sa vraie vitesse, comme dans le jeu
  if (brut > 0.05 && g.effetsBuffle.duel()) {
    const reste = (Math.min(brut, 0.1) - 0.05) * (dt / 0.05);
    pas(reste);
    majDuel(g, reste);
  }
  pas(dt);
  g.locoFx.update(dt);
  rig.followVelocity.copy(player.vel);
  rig.followSpeed = player.actualSpeed;
  majDuel(g, dt);
  g.portrait.update(dt);
  g.vie.update(dt);
  const r = Math.hypot(player.pos.x, player.pos.z);
  if (r > RAYON) {
    player.pos.x *= RAYON / r;
    player.pos.z *= RAYON / r;
    player._resync = true;
  }
  rig.target.set(player.pos.x, player.pos.y + 0.3, player.pos.z);
  cameraDuel(g, brut);
  rig.update(dt);
  g.portrait.cadrer(camera);
  g.verrou.marquer(g.buffle, camera, ui);
  pipeline.shadowCenter.set(rig.focus.x - ORIGIN.x, rig.focus.y, rig.focus.z - ORIGIN.z);
  const e = jour.update();
  ciel.update(camera, dt, e.canon);
  g.audio.update(dt, { golem: g.buffle.enCombat, arme: false, heure: e.canon, coast: 0, night: U.uNight.value, rain: 0, wind: 0, bois: 0 });
  pipeline.adapt(brut * 1000);
  pipeline.render(scene, camera, g.overlayScene);
};

function taille() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  pipeline.setSize(innerWidth, innerHeight);
}
addEventListener('resize', taille);
taille();
window.__ile = { game: g, tp: (x, z) => placer(x, z), choisir, recommencer };
document.title = 'Aurelia : l’arène';

g.pret.then(() => {
  recommencer();
  g.clock.getDelta();
  renderer.setAnimationLoop(g.frame);
  document.body.classList.add('pret');
}).catch((e) => {
  document.getElementById('attente').textContent = 'Le buffle ne s’est pas chargé.';
  console.error('[arene]', e);
});
