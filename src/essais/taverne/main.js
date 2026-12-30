// La taverne de la photo (/monde-blanc.html?taverne, serveur de développement) : la salle entière de docs/taverne/reference.webp, avec le
// vrai joueur, sa locomotion, ses collisions, la caméra et le rendu du jeu. Aucune sauvegarde n'est lue ni écrite. Sans ?taverne, la page
// ouvre toujours le bar d'essai (../bar/main.js), que ce dossier ne modifie pas.
import '../../app/setup.js';
import { corpsServeuse, DEPART, RUE, S, SOL, volumesHabitants } from './plan.js'; // en premier : il donne ses places au reste
import * as THREE from 'three';
import { U, HEURE as FORCE } from '../../core/globals.js';
import { Input } from '../../core/Input.js';
import { GamepadInput } from '../../core/Gamepad.js';
import { Pipeline } from '../../render/Pipeline.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { Character } from '../../entities/character/Character.js';
import { Player } from '../../entities/Player.js';
import { LocoFeedback } from '../../entities/locomotion/feedback.js';
import { CameraRig } from '../../app/CameraRig.js';
import { setBati, setGroundProvider } from '../../world/navigation.js';
import { DayCycle } from '../../world/env/daycycle.js';
import { Sky } from '../../world/env/sky.js';
import { brancherVue } from '../bar/vue.js';
import { durees, SonsBar } from '../bar/sons.js';
import { Porte, volumePorte, volumesVantail } from '../bar/porte.js';
import { corpsMobiles } from '../bar/mobilier.js';
import { volumesEchecs } from '../bar/plan.js';
import { chargerObjets } from '../bar/objets.js';
import { BatisseTaverne, volumes } from './bati.js';
import { VieTaverne } from './vie.js';
import { Terrasses } from './terrasses.js';
import { brancherLueurs, L, regler, vaciller } from './lueurs.js';
import { uRayons } from './feux.js';
import { monterSalle } from './salle.js';
import { monterMaison } from './maison.js';

const HEURE = 17.2; // le soleil passe au-dessus de la galerie et pose ses taches au milieu de la salle
const CAP_SOLEIL = Math.atan2(-0.04, -1); // il vient du mur du comptoir
// dehors, on regarde la façade : le soleil passe devant la maison, à gauche ; il tourne pendant qu'on franchit la porte
const HEURE_RUE = 15.4;
const CAP_RUE = -0.62;
const CENTRE = new THREE.Vector3(-4.2, 2, -4.85);
const CENTRE_RUE = new THREE.Vector3(-1.8, 3, -2);
const DEMI = 14.5;
const DEMI_RUE = 26;
const RECUL = { dedans: 3.4, dehors: 6.6 }; // m : recul de la caméra ; la molette le change
export const PHOTO = { x: 0, y: SOL + 1.25, z: 0, cap: (35 * Math.PI) / 180, champ: 52.7, decale: (632 - 470.5) / 941 };

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
const scene = new THREE.Scene();
const dehors = new THREE.Mesh(new THREE.CircleGeometry(300, 40).rotateX(-Math.PI / 2).translate(0, -0.06, 0), toonMaterial({ color: 0x5d6440, rough: 1, rim: 0, pigment: 0 }));
dehors.material.userData.lueurs = true; // au loin, la lumière du jeu
scene.add(dehors);

// jour et ciel du jeu ; la nuit ne vient pas ici, les feux restent maîtres de la salle
const jour = new DayCycle();
const ciel = new Sky();
ciel.prepare(renderer);
scene.add(ciel.group);
pipeline.nuages = ciel.nuages;
pipeline.aurores = ciel.aurores;
pipeline.settings.quality = 'high'; // brume, halo, rayons : voir AIR
pipeline.setQuality('high');
U.uCurvature.value = 0;
U.uLanternColor.value.setRGB(0, 0, 0);
{
  const c = pipeline.shadow.cam;
  c.left = c.bottom = -DEMI_RUE;
  c.right = c.top = DEMI_RUE;
  c.updateProjectionMatrix();
}
const Y = new THREE.Vector3(0, 1, 0);
const heureForcee = jour.override;
const gris_ = new THREE.Color();
const lieu = { dehors: 1 }; // 0 : l'œil est dans la salle ; 1 : dans la rue
// lumière [dans la salle, dans la rue]. Dehors, celle du monde ouvert (25/12/2026 : « au même niveau [que] mon jeu de base ») : un soleil franc,
// des ombres qui creusent les pierres, de l'air dans le lointain et des rayons ; à peine plus claire, la cour reste gaie
const AIR = { soleil: [1.7, 1.15], gris: [0, 0.2], ciel: [1, 1.2], exposition: [1, 1.12], brume: [0, 1], faisceaux: [0, 0.8], eclats: [0, 0.8], halo: [0.4, 0.5] };
const air = (nom) => AIR[nom][0] + (AIR[nom][1] - AIR[nom][0]) * lieu.dehors;
function tourner() {
  const k = lieu.dehors;
  if (heureForcee == null) jour.override = HEURE + (HEURE_RUE - HEURE) * k;
  const e = jour.update();
  const s = U.uSunColor.value.multiplyScalar(air('soleil')); // dedans, les taches de soleil se lisent entre les lampes
  s.lerp(gris_.setScalar(s.r * 0.35 + s.g * 0.5 + s.b * 0.15), air('gris')); // dehors, l'enduit reste clair, pas jaune
  FORCE.ciel *= air('ciel');
  for (const n of ['exposition', 'brume', 'faisceaux', 'eclats', 'halo']) pipeline.settings[n] = air(n);
  const d = U.uSunDir.value;
  const tour = CAP_SOLEIL + (CAP_RUE - CAP_SOLEIL) * k - Math.atan2(d.x, d.z);
  for (const u of [U.uSunDir, U.uSunSkyDir]) u.value.applyAxisAngle(Y, tour);
  return e;
}
tourner();

const corps = { ...corpsMobiles(), serveuse: corpsServeuse() };
const [ferme, vantail] = [volumePorte(), volumesVantail()];
const batisse = new BatisseTaverne([...volumes(), ferme, ...vantail, ...volumesEchecs(), ...volumesHabitants(), ...Object.values(corps)]);
setGroundProvider(() => 0);
setBati(batisse);
const porte = new Porte({ scene, ferme, vantail });
const camera = new THREE.PerspectiveCamera(46, 1, 0.08, 900);
const rig = new CameraRig(camera);
rig.distance = rig.cur.distance = RECUL.dehors;
rig.pitch = rig.cur.pitch = 0.16;
const vue = brancherVue(rig, batisse);

const character = new Character();
const player = new Player(character);
scene.add(character.root, character.dust, character.foam);
const input = new Input(canvas);
const rien = () => {};
const sons = new SonsBar();
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sons.resume());
addEventListener('visibilitychange', () => document.hidden && sons.ctx?.suspend());
const monde = {
  canvas, renderer, pipeline, scene, camera, rig, player, character, input, batisse, porte, jour, audio: sons, L, regler, U, uRayons,
  state: { settings: {}, sel: 0 },
  ui: { panelOpen: false, toast: rien },
  handleKey: (code) => touche(code), interactPrimary: () => !!porte.frapper(player), peutCombattre: () => false,
  openInventory: rien, openJournal: rien, openMap: rien, openSettings: rien, markDirty: rien,
  photo: false, // vrai : la caméra se met à la place de l'œil de l'image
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
  porte.refermer();
  pipeline.forceShadow = true;
};
revenir();

function touche(code) {
  if (code === 'KeyP') {
    monde.photo = !monde.photo;
    for (const o of scene.children) o.visible = true;
    taille();
  } else if (code === 'KeyM') sons.setMuted(!sons.muted);
  else if (code === 'KeyE') return !!porte.frapper(player);
  else if (code !== 'KeyR') return false;
  else revenir();
  return true;
}
input.onKey = touche;
input.onDrag = (dx, dy) => rig.rotate(-dx * 0.006, dy * 0.004);
input.onWheel = (d) => rig.zoom(d > 0 ? 1.08 : 0.93);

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

const oeil = new THREE.PerspectiveCamera(PHOTO.champ, 16 / 9, 0.08, 900);
oeil.position.set(PHOTO.x, PHOTO.y, PHOTO.z);
oeil.rotation.y = PHOTO.cap;
oeil.updateMatrixWorld();

const invite = document.getElementById('invite');
const dire = document.getElementById('dire');
let dansLaSalle = false;
function avancer(dt, intent = intention()) {
  dt *= porte.rythme(dt);
  U.uTime.value += dt;
  porte.avant(dt, player, monde);
  player.update(dt, intent);
  porte.apres(player);
  if (porte.update(dt)) pipeline.forceShadow = true;
  L.uPorteT.value = porte.enfoncee ? Math.min(1, porte.angle / 1.1) : 0;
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
  if (monde.terrasses?.groupe.visible) monde.terrasses.update(dt, player.pos);
  monde.discussion?.update(dt, player.pos);
  // la caméra se rapproche en entrant, recule en sortant
  const entre = player.pos.z < (dansLaSalle ? RUE : S.z1);
  if (entre !== dansLaSalle) {
    rig.distance = entre ? RECUL.dedans : RECUL.dehors;
    if (entre) rig.pitch = Math.max(rig.pitch, 0.27); // l'œil passe au-dessus des chaises
  }
  dansLaSalle = entre;
  vue(player, dt);
  invite.classList.toggle('vue', porte.aPortee(player.pos) && !monde.photo);
  invite.lastChild.textContent = porte.coups === 1 ? ' Encore un coup !' : ' Enfoncer la porte';
  const replique = monde.vie?.silence?.replique;
  if (replique) dire.textContent = `« ${replique.texte} »`;
  dire.classList.toggle('vue', !!replique);
  montrer(dt);
  if (monde.photo) for (const o of scene.children) if (o.name !== 'taverne' && o !== dehors && o !== ciel.group) o.visible = false; // l'image est vide de monde
  vaciller(U.uTime.value);
  const e = tourner();
  U.uNight.value = 0;
  ciel.update(monde.photo ? oeil : camera, dt, e.canon);
}
// ce qui se dessine dépend de l'œil : la salle, la maison, ou les deux quand la porte est ouverte
function montrer(dt) {
  const p = camera.position;
  const dedans = monde.photo || batisse.dedans(p.x, p.y, p.z);
  const ouverte = porte.angle > 0.02;
  if (monde.salle) monde.salle.groupe.visible = dedans || ouverte;
  if (monde.vie) monde.vie.groupe.visible = dedans || ouverte;
  const rue = !dedans || (ouverte && p.z > -6);
  dehors.visible = !(rue && monde.maison); // le vrai pays prend la place du disque
  if (monde.maison) monde.maison.groupe.visible = rue;
  if (monde.terrasses) monde.terrasses.groupe.visible = rue && !monde.photo;
  if (lieu.dedans !== dedans) {
    lieu.dedans = dedans;
    monde.maison?.ombre(!dedans);
    const [c, r] = [pipeline.shadow.cam, dedans ? DEMI : DEMI_RUE];
    [c.left, c.bottom, c.right, c.top] = [-r, -r, r, r];
    c.updateProjectionMatrix();
    pipeline.forceShadow = true;
  }
  const but = dedans ? 0 : 1;
  if (lieu.dehors !== but) {
    const pas = dt / 0.7;
    lieu.dehors = Math.abs(but - lieu.dehors) <= pas ? but : lieu.dehors + Math.sign(but - lieu.dehors) * pas;
    pipeline.forceShadow = true;
  }
}
// l'herbe du jeu : ses brins se calculent une fois par image, juste avant la scène
pipeline.avantScene = (r, c) => { if (monde.maison?.groupe.visible) monde.maison.pays.herbe.cuire(r, c); };
function preparer(c = monde.photo ? oeil : camera) {
  pipeline.shadowCenter.copy(lieu.dedans ? CENTRE : CENTRE_RUE);
  if (monde.maison?.groupe.visible) {
    monde.maison.pays.pousser(player.pos);
    monde.maison.pays.suivre(c, player.pos);
  }
  return c;
}
const dessiner = () => pipeline.render(scene, preparer());
function taille() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  // l'œil de l'image garde son cadre ; ses verticales restent droites (l'horizon est décalé, pas la tête)
  oeil.aspect = camera.aspect;
  oeil.fov = PHOTO.champ;
  oeil.updateProjectionMatrix();
  oeil.projectionMatrix.elements[9] += 2 * PHOTO.decale;
  oeil.projectionMatrixInverse.copy(oeil.projectionMatrix).invert();
  pipeline.setSize(innerWidth, innerHeight);
}
addEventListener('resize', taille);
if (new URLSearchParams(location.search).has('photo')) monde.photo = true;
taille();

const attente = document.getElementById('attente');
Object.assign(document.getElementById('aide').style, { color: '#fff3df', textShadow: '0 1px 3px #000, 0 0 10px rgb(0 0 0 / 0.7)' }); // la cour est sombre
document.getElementById('aide').textContent = 'ZQSD ou flèches : marcher · Maj : courir · Espace : sauter · C : rouler · E : enfoncer la porte · glisser : tourner la vue · molette : reculer · P : point de vue de l’image · R : revenir devant la porte · M : couper le son';
monde.prete = monterSalle(scene, U.uSunDir.value.clone()).then((s) => {
  monde.salle = s;
  monde.maisonPrete = monterMaison(scene, s).then((m) => {
    monde.maison = m;
    m.pays.pret.then(() => { pipeline.forceShadow = true; }); // les chênes arrivent après la maison
    m.ombre(!lieu.dedans);
    pipeline.forceShadow = true;
  }).catch((e) => console.error('maison illisible', e));
  pipeline.forceShadow = true;
  // les habitants arrivent ensuite : la salle ne les attend pas. Un fichier illisible laisse la taverne ouverte, avec des formes simples
  monde.viePrete = chargerObjets().catch((e) => console.error('objets du bar illisibles', e)).then((o) => {
    monde.vie = new VieTaverne(scene, corps, o || null);
    monde.vie.durees = durees; // la vraie longueur de chaque réplique
    monde.terrasses = new Terrasses(scene, monde.vie, corps.serveuse, o || null);
    if (o) porte.habiller(o);
    brancherLueurs(scene);
    pipeline.forceShadow = true;
  });
  monde.discussionPrete = import('../bar/discussion.js').then(({ Discussion }) => {
    monde.discussion = new Discussion(scene);
    brancherLueurs(scene);
  }).catch((e) => console.error('Guilhem et Barnabé illisibles', e));
  return true;
}).catch((e) => {
  console.error('taverne illisible', e);
  attente.textContent = 'La taverne n’a pas pu s’ouvrir. Recharge la page.';
  return false;
});

const horloge = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const brut = horloge.getDelta();
  const dt = Math.min(0.05, brut);
  if (sons.ctx && (sons.ctx.state === 'running') === !!monde.pause) sons.ctx[monde.pause ? 'suspend' : 'resume']();
  if (monde.pause || !monde.salle) return;
  pipeline.adapt(brut * 1000);
  monde.pad.poll(dt);
  avancer(dt);
  sons.update(dt, { joueur: player, camera, vie: monde.vie, porte, discussion: monde.discussion });
  if (monde.terrasses?.groupe.visible) monde.terrasses.entendre(sons);
  dessiner();
  document.body.classList.add('pret');
});
setTimeout(() => document.getElementById('aide')?.classList.add('efface'), 14000);

// outils d'essai : __bar.placer(x, z, cap, y), __bar.jouer(intention, secondes), __bar.capture(nom)
window.__bar = Object.assign(monde, {
  placer, revenir, avancer, dessiner, preparer, tourner, brancherLueurs, AIR,
  jouer(intent, s) {
    monde.pause = true;
    for (let i = 0; i < Math.round(s * 60); i++) avancer(1 / 60, intent);
    dessiner();
    return [player.pos.x, player.pos.y, player.pos.z].map((v) => +v.toFixed(2));
  },
  async capture(nom) {
    pipeline.forceShadow = true;
    const url = pipeline.capture(scene, preparer());
    await fetch(`/__capture?name=${nom}`, { method: 'POST', body: url });
    return nom;
  },
});
