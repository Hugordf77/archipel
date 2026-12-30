// Monde blanc (/monde-blanc.html, serveur de développement) : ni mer, ni ciel, ni île ; le vrai joueur, sa vraie locomotion, ses
// vraies collisions et sa vraie caméra dans la structure d'essai du bar (plan.js). Aucune sauvegarde n'est lue ni écrite :
// ni core/db.js ni core/state.js ne sont chargés (tests/bar-structure.test.js), l'apparence est celle par défaut.
import '../../app/setup.js';
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { Input } from '../../core/Input.js';
import { GamepadInput } from '../../core/Gamepad.js';
import { Pipeline } from '../../render/Pipeline.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { Character } from '../../entities/character/Character.js';
import { Player } from '../../entities/Player.js';
import { LocoFeedback } from '../../entities/locomotion/feedback.js';
import { CameraRig } from '../../app/CameraRig.js';
import { setBati, setGroundProvider } from '../../world/navigation.js';
import { DEPART, volumes, volumesEchecs } from './plan.js';
import { Batisse } from './batisse.js';
import { matieresInterieur } from './matieres.js';
import { construireMaquette } from './maquette.js';
import { brancherVue } from './vue.js';
import { corpsMobiles, volumesMobilier } from './mobilier.js';
import { Vie } from './vie.js';
import { chargerObjets } from './objets.js';
import { eclairer, FOND } from './lumiere.js';
import { Moteur, reglagesDuJeu } from './moteur.js';
import { durees, SonsBar } from './sons.js';
import { Porte, volumePorte, volumesVantail } from './porte.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
const depart = reglagesDuJeu(pipeline);
eclairer(pipeline);

const scene = new THREE.Scene();
scene.background = FOND;
const blanc = toonMaterial({ color: 0xffffff, rough: 1, rim: 0, pigment: 0 });
const V = volumes();
// /monde-blanc.html?blanc : l'architecture sans ses matières (matieres.js)
const nu = new URLSearchParams(location.search).has('blanc');
const bois = nu ? null : matieresInterieur();
const maquette = construireMaquette(V, blanc, bois);
const sol = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), toonMaterial({ color: 0xffffff, rough: 1, rim: 0, pigment: 0 }));
scene.add(maquette, sol);
// le rendu du jeu (moteur.js) ; ?neutre : la lumière blanche d'avant
const moteur = new Moteur({ pipeline, renderer, scene, maquette, sol, depart });
if (!new URLSearchParams(location.search).has('neutre')) moteur.basculer(true);

// collisions : le terrain blanc à 0 et les volumes du plan
// /monde-blanc.html?vide : l'architecture seule, sans mobilier ni personne
const vide = new URLSearchParams(location.search).has('vide');
const corps = corpsMobiles();
const [ferme, vantail] = [volumePorte(), volumesVantail()];
const batisse = new Batisse(vide ? V : [...V, ferme, ...vantail, ...volumesEchecs(), ...volumesMobilier(), ...Object.values(corps)]);
setGroundProvider(() => 0);
setBati(batisse);
const porte = vide ? null : new Porte({ scene, ferme, vantail });

const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 900);
const rig = new CameraRig(camera);
rig.distance = rig.cur.distance = 14; // cadrage du jeu (Game.defaultCam)
rig.pitch = rig.cur.pitch = 0.56;
const vue = brancherVue(rig, batisse);

const character = new Character();
const player = new Player(character);
scene.add(character.root, character.dust, character.foam);
const input = new Input(canvas);

// ce que la manette et les retours de course attendent du jeu : le strict nécessaire
const rien = () => {};
// le son attend un geste, le navigateur l'exige (sons.js) ; M le coupe
const sons = new SonsBar();
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sons.resume());
addEventListener('visibilitychange', () => document.hidden && sons.ctx?.suspend());
const monde = {
  canvas, renderer, pipeline, scene, camera, rig, player, character, input, batisse, maquette, moteur, porte, audio: sons,
  state: { settings: {}, sel: 0 },
  ui: { panelOpen: false, toast: rien },
  handleKey: (code) => touche(code), interactPrimary: () => !!porte?.frapper(player), peutCombattre: () => false,
  openInventory: rien, openJournal: rien, openMap: rien, openSettings: rien, markDirty: rien,
};
monde.pad = input.pad = new GamepadInput(monde);
monde.locoFx = new LocoFeedback(monde);

function placer(x, z, cap = 0, y = 0) {
  player.pos.set(x, y, z);
  player.facing = cap;
  player.vel.set(0, 0, 0);
  player.mode = 'free';
  player.target = null;
  player._resync = true;
  player.sync();
  rig.yaw = rig.cur.yaw = cap + Math.PI;
  rig.target.set(x, y + 0.3, z);
  rig.focus.copy(rig.target);
}
const revenir = () => {
  placer(DEPART.x, DEPART.z, DEPART.cap);
  porte?.refermer();
  pipeline.forceShadow = true;
};
revenir();

function touche(code) {
  if (code === 'KeyL') moteur.basculer();
  else if (code === 'KeyT') moteur.heureSuivante();
  else if (code === 'KeyM') sons.setMuted(!sons.muted);
  else if (code === 'KeyE') return !!porte?.frapper(player);
  else if (code !== 'KeyR') return false;
  else revenir();
  return true;
}
input.onKey = touche;
input.onDrag = (dx, dy) => rig.rotate(-dx * 0.006, dy * 0.004);
input.onWheel = (d) => rig.zoom(d > 0 ? 1.08 : 0.93);
// clic : aller à pied, sur un sol que l'on voit
const rayon = new THREE.Raycaster();
input.onClick = (x, y) => {
  rayon.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const t = rayon.intersectObjects([maquette, sol])[0];
  if (t && t.face.normal.y > 0.7) player.goTo(t.point.x, t.point.z);
};

const I = { move: new THREE.Vector3(), stick: { x: 0, y: 0 }, armed: false, guard: false };
function intention() {
  input.moveVector(rig.forward, I.move);
  const a = input.axes();
  I.stick.x = a.x;
  I.stick.y = a.y;
  I.sprint = input.run;
  I.walk = input.keys.has('AltLeft') || input.keys.has('AltRight');
  const saut = input.consumeTap('Space');
  I.jump = monde.pad.consume('jump') || saut;
  const roule = input.consumeTap('KeyC');
  I.roll = monde.pad.consume('roll') || roule;
  I.jumpHeld = input.keys.has('Space') || monde.pad.jumpHeld;
  input.taps.clear();
  return I;
}

const invite = document.getElementById('invite');
const dire = document.getElementById('dire');
function avancer(dt, intent = intention()) {
  dt *= porte?.rythme(dt) ?? 1;
  U.uTime.value += dt;
  porte?.avant(dt, player, monde);
  player.update(dt, intent);
  porte?.apres(player);
  if (porte?.update(dt)) pipeline.forceShadow = true;
  batisse.cogner(player);
  for (const e of player.events) {
    if (e.type === 'step') sons.pas(e);
    monde.locoFx.handle(e);
  }
  player.events.length = 0;
  monde.locoFx.update(dt);
  rig.followVelocity.copy(player.vel);
  rig.followSpeed = player.actualSpeed;
  monde.vie?.update(dt, player.pos);
  monde.discussion?.update(dt, player.pos);
  vue(player, dt);
  moteur.update(dt, camera);
  invite.classList.toggle('vue', !!porte?.aPortee(player.pos));
  const replique = monde.vie?.silence?.replique;
  if (replique) dire.textContent = `« ${replique.texte} »`;
  dire.classList.toggle('vue', !!replique);
  if (porte?.coups === 1) invite.lastChild.textContent = ' Encore un coup !';
  else invite.lastChild.textContent = ' Enfoncer la porte';
}
function dessiner() {
  pipeline.shadowCenter.copy(moteur.actif ? moteur.centre : rig.focus);
  pipeline.render(scene, camera);
}
function taille() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  pipeline.setSize(innerWidth, innerHeight);
}
addEventListener('resize', taille);
taille();

// Guilhem et Barnabé arrivent après l'ouverture : leurs modèles sont lourds, la page ne les attend pas
// les objets de Blender d'abord ; s'ils ne se lisent pas, le bar garde ses formes blanches
if (!vide) {
  monde.viePrete = chargerObjets(nu).catch((e) => console.error('objets du bar illisibles', e)).then((o) => {
    monde.vie = new Vie(scene, corps, o || null, bois);
    monde.vie.durees = durees; // la vraie longueur de chaque réplique
    if (o && !nu) porte.habiller(o);
    moteur.accueillir();
  });
}
monde.discussionPrete = import('./discussion.js').then(({ Discussion }) => {
  monde.discussion = new Discussion(scene);
  moteur.accueillir();
});

const horloge = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const brut = horloge.getDelta();
  const dt = Math.min(0.05, brut);
  // arrêté pour les essais ou onglet caché : le son attend aussi
  if (sons.ctx && (sons.ctx.state === 'running') === !!monde.pause) sons.ctx[monde.pause ? 'suspend' : 'resume']();
  if (monde.pause) return;
  pipeline.adapt(brut * 1000);
  monde.pad.poll(dt);
  avancer(dt);
  sons.update(dt, { joueur: player, camera, vie: monde.vie, porte, discussion: monde.discussion });
  dessiner();
  if (!document.body.classList.contains('pret')) document.body.classList.add('pret');
});
setTimeout(() => document.getElementById('aide')?.classList.add('efface'), 12000);

// outils d'essai : __bar.placer(x, z, cap, y), __bar.jouer(intention, secondes), __bar.capture(nom)
window.__bar = Object.assign(monde, {
  placer, revenir, avancer, dessiner,
  // fait tourner le monde à la main (l'onglet peut être en arrière-plan)
  jouer(intent, s) {
    monde.pause = true;
    for (let i = 0; i < Math.round(s * 60); i++) avancer(1 / 60, intent);
    dessiner();
    return [player.pos.x, player.pos.y, player.pos.z].map((v) => +v.toFixed(2));
  },
  async capture(nom) {
    pipeline.forceShadow = true;
    const url = pipeline.capture(scene, camera);
    await fetch(`/__capture?name=${nom}`, { method: 'POST', body: url });
    return nom;
  },
});
