// Vol complet joué par le vrai AirRide, avec le vrai fichier de l'aigle (géométrie et os), sans navigateur.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CameraRig } from '../src/app/CameraRig.js';
import { ELAN } from '../src/entities/aigle/elan.js';
import { AirRide } from '../src/entities/AirRide.js';
import { Player } from '../src/entities/Player.js';
import { SELLE } from '../src/entities/aigle/cavalier.js';
import { groundAt, setGroundProvider } from '../src/world/navigation.js';

const muet = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}) });
const collines = (x, z) => 12 + Math.sin(x * 0.02) + Math.cos(z * 0.03);
let gltf;
beforeAll(async () => {
  setGroundProvider(collines);
  const b = readFileSync('public/modeles/aigle/aigle.glb');
  gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
});

function monde() {
  const poses = [];
  const character = { root: new THREE.Group(), pose: 'idle', setPose(n) { this.pose = n; poses.push(n); }, update() {}, bounce() {}, spawnDust() {}, placeOs: (o, c, out) => out.set(0, 1, 0) };
  const player = new Player(character);
  const touches = new Set();
  const forward = new THREE.Vector2(0, 1);
  const input = { run: false, wish: 0, held: (k) => touches.has(k), moveVector: (f, out) => out.set(Math.sin(input.cap), 0, Math.cos(input.cap)).multiplyScalar(input.wish), cap: 0 };
  const rig = { cur: { yaw: Math.PI, distance: 9 }, yaw: Math.PI, distance: 9, pitch: 0.4, tilt: 0, limits: { maxDist: 30 }, followRate: 5, groundFn: null, forward };
  const sons = [];
  const audio = new Proxy({}, { get: (o, k) => () => { sons.push(k); } });
  const game = { player, character, rig, input, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), ui: muet(), audio, locoFx: muet(), sailing: { aboard: false }, state: null, pad: null };
  const V = new AirRide(game);
  V.aigle.installer(gltf.scene.clone(true), { corps: {}, plumes: {} });
  V._pret = true;
  player.pos.set(-40, groundAt(-40, -524).y, -524);
  player.sync();
  const avance = (n = 1, dt = 1 / 60, chaque) => { for (let i = 0; i < n; i++) { if (V.riding) V.update(dt, input); V.preparer(dt); chaque?.(); } };
  return { V, player, character, input, touches, avance, poses, sons, jusqua: (f, max = 1500, chaque) => { for (let i = 0; i < max && !f(); i++) avance(1, 1 / 60, chaque); return f(); } };
}

// écart entre la racine du cavalier et la selle, dans le monde
const ecart = (M) => {
  const s = new THREE.Vector3(0, SELLE.y, SELLE.z).applyEuler(M.V.bird.rotation).add(M.V.bird.position);
  return s.distanceTo(M.character.root.position);
};

describe('vol à dos d’aigle', () => {
  it('le fichier de l’aigle : 27 os, plumes teintées à trois valeurs, ombre portée par la version légère', () => {
    const { V } = monde();
    expect(Object.keys(V.aigle.os).length).toBe(27);
    expect(V.aigle.pres.length).toBe(2);
    expect(V.aigle.loin.length).toBe(2);
    for (const o of [...V.aigle.pres, ...V.aigle.loin]) {
      const c = o.geometry.attributes.color;
      if (c) expect(c.itemSize).toBe(3);
      expect(o.geometry.index.count / 3).toBeLessThan(20000);
    }
  });

  it('appel, vol, virage, piqué, atterrissage : toujours en selle, puis à terre', () => {
    const M = monde();
    const { V, input, touches, avance, jusqua } = M;
    V.summon();
    expect(jusqua(() => V.appel?.phase === 'choc')).toBe(true);
    avance(1);
    expect(ecart(M)).toBeLessThan(0.05); // l'oiseau arrive la base du cou sous ses pieds
    expect(jusqua(() => V.flightPhase === 'flying')).toBe(true);
    input.wish = 1;
    let pire = 0, bas = 9, haut = -9, saut = 0, y0 = null;
    const suivre = () => {
      pire = Math.max(pire, ecart(M));
      const d = M.character.root.position.y - M.player.pos.y;
      bas = Math.min(bas, d); haut = Math.max(haut, d);
      if (y0 !== null) saut = Math.max(saut, Math.abs(d - y0));
      y0 = d;
    };
    avance(240, 1 / 60, () => {});
    const avant = M.sons.filter((s) => s === 'coupAile').length;
    avance(600, 1 / 60, suivre);
    expect(pire).toBeLessThan(1e-6);
    expect(haut - bas).toBeGreaterThan(0.3); // l'oiseau se soulève à chaque battement
    expect(saut).toBeLessThan(0.06); // sans à-coup
    expect(M.sons.filter((s) => s === 'coupAile').length - avant).toBeGreaterThan(5);
    input.cap = 1.5;
    avance(60, 1 / 60, suivre);
    expect(Math.abs(V.bird.rotation.z)).toBeGreaterThan(0.1);
    M.player.pos.y += 150;
    y0 = null;
    touches.add('ControlLeft');
    avance(50, 1 / 60, suivre);
    expect(V.aigle.etat.repli).toBeGreaterThan(0.3);
    expect(pire).toBeLessThan(1e-6);
    // descendre au-dessus de la terre, puis se poser
    M.player.pos.set(-40, groundAt(-40, -524).y + 14, -524);
    expect(jusqua(() => { V.requestLanding(); return V.flightPhase === 'landing'; }, 900)).toBe(true);
    touches.clear();
    input.wish = 0;
    expect(jusqua(() => V._poseT > 0.3 || !V.riding, 400, () => V.riding && suivre())).toBe(true);
    expect(pire).toBeLessThan(1e-6);
    expect(V.aigle.etat.debout).toBeGreaterThan(0.9);
    const sol = groundAt(M.player.pos.x, M.player.pos.z).y;
    expect(V.bird.position.y - 1.27).toBeCloseTo(sol, 0);
    expect(jusqua(() => !V.riding, 200)).toBe(true);
    expect(M.character.pose).toBe('idle');
    // il saute à terre, l'aigle repart puis disparaît
    const intent = { move: new THREE.Vector2(), armed: false };
    for (let i = 0; i < 120; i++) { M.player.update(1 / 60, intent); avance(1); }
    expect(M.player.loco.grounded).toBe(true);
    expect(M.player.pos.y).toBeCloseTo(groundAt(M.player.pos.x, M.player.pos.z).y, 1);
    expect(M.character.root.rotation.x).toBe(0);
    expect(V.bird.position.y).toBeGreaterThan(sol + 6);
    avance(240);
    expect(V.bird.visible).toBe(false);
  });

  it('piquer puis se redresser donne beaucoup de vitesse, qui dure ; au ras du sol, il se redresse seul', () => {
    const joue = (dt) => {
      const M = monde();
      const { V, input, touches, avance } = M;
      V.summon();
      M.jusqua(() => V.flightPhase === 'flying');
      input.wish = 1;
      M.player.pos.y += 220;
      avance(Math.round(4 / dt), dt);
      const croisiere = V.speed;
      touches.add('ControlLeft');
      let creux = 99;
      avance(Math.round(2.6 / dt), dt, () => { creux = Math.min(creux, Math.hypot(V.speed, V.velocity.y)); });
      const descente = -V.velocity.y;
      const penche = V.bird.rotation.x;
      const replie = V.aigle.etat.repli;
      touches.clear();
      let max = 0;
      avance(Math.round(1.5 / dt), dt, () => { max = Math.max(max, V.speed); });
      const claque = M.sons.filter((x) => x === 'redressement').length;
      avance(Math.round(3 / dt), dt);
      const apres = V.speed;
      avance(Math.round(25 / dt), dt);
      return { M, descente, creux, croisiere, penche, replie, max, claque, apres, fin: V.speed };
    };
    const r = joue(1 / 60);
    expect(r.croisiere).toBeLessThan(30);
    expect(r.penche).toBeGreaterThan(1); // presque à la verticale
    expect(r.descente).toBeGreaterThan(65);
    expect(r.creux).toBeGreaterThan(r.croisiere * 0.95); // piquer ne le ralentit pas
    expect(r.replie).toBeGreaterThan(0.9);
    expect(r.max).toBeGreaterThan(r.croisiere * 3);
    expect(r.max).toBeLessThanOrEqual(95);
    expect(r.claque).toBe(1);
    expect(r.apres).toBeGreaterThan(r.croisiere * 1.6);
    expect(r.fin).toBeLessThan(r.croisiere * 1.15);
    const lent = joue(1 / 30);
    expect(lent.max / r.max).toBeGreaterThan(0.9);
    expect(lent.max / r.max).toBeLessThan(1.1);

    // piqué jusqu'au sol : il rase sans le toucher, sans s'y écraser d'un coup
    const { M } = r;
    M.player.pos.y = groundAt(M.player.pos.x, M.player.pos.z).y + 130;
    M.touches.add('ControlLeft');
    let bas = 99, choc = 0, vy = 0;
    M.avance(420, 1 / 60, () => {
      const h = M.player.pos.y - groundAt(M.player.pos.x, M.player.pos.z).y;
      bas = Math.min(bas, h);
      if (h <= 3.21) choc = Math.max(choc, -vy);
      vy = M.V.velocity.y;
    });
    expect(bas).toBeGreaterThanOrEqual(3.19);
    expect(choc).toBeLessThan(14);
    expect(bas).toBeLessThan(4.5); // on peut encore se poser
  });

  it('à l’entrée du piqué, un tour entier sur lui-même, cavalier en selle ; aucun si les secousses sont coupées', () => {
    for (const calme of [false, true]) {
      const M = monde();
      const { V, touches, avance, input } = M;
      if (calme) V.game.state = { settings: { motion: { shake: false } } };
      V.summon();
      M.jusqua(() => V.flightPhase === 'flying');
      input.wish = 1;
      M.player.pos.y += 200;
      avance(200);
      touches.add('ControlLeft');
      let tour = 0, saut = 0, avant = V.bird.rotation.z, pire = 0;
      avance(90, 1 / 60, () => {
        const z = V.bird.rotation.z;
        const d = Math.atan2(Math.sin(z - avant), Math.cos(z - avant)); // un tour complet revient à zéro
        tour += d; saut = Math.max(saut, Math.abs(d)); avant = z;
        pire = Math.max(pire, ecart(M));
      });
      if (calme) expect(Math.abs(tour)).toBeLessThan(0.8); // la fin du virage d'avant, rien de plus
      else expect(Math.abs(tour)).toBeCloseTo(2 * Math.PI, 0);
      expect(saut).toBeLessThan(0.3);
      expect(pire).toBeLessThan(1e-6);
      expect(M.sons.filter((x) => x === 'piqueAigle').length).toBe(1);
    }
  });

  it('la vraie caméra garde l’aigle dans l’image du piqué au redressement', () => {
    const M = monde();
    const { V, input, touches, player } = M;
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 4000);
    const rig = new CameraRig(cam);
    rig.groundFn = (x, z) => groundAt(x, z).y;
    Object.assign(V.game, { rig, camera: cam });
    const p = new THREE.Vector3();
    let bas = 0, cote = 0;
    const pas = (n, mesure) => {
      for (let i = 0; i < n; i++) {
        V.update(1 / 60, input);
        V.preparer(1 / 60);
        rig.mode = 'follow';
        rig.target.set(player.pos.x, player.pos.y + 1.2, player.pos.z);
        rig.followVelocity.copy(player.vel);
        rig.fovKick = V.champ;
        rig.update(1 / 60);
        cam.updateMatrixWorld();
        if (!mesure) continue;
        p.copy(V.bird.position).project(cam);
        bas = Math.min(bas, p.y); cote = Math.max(cote, Math.abs(p.x));
      }
    };
    V.summon();
    for (let i = 0; i < 1500 && V.flightPhase !== 'flying'; i++) pas(1);
    input.wish = 1;
    player.pos.y += 230;
    rig.focus.y += 230;
    pas(240);
    touches.add('ControlLeft');
    pas(130, true);
    touches.clear();
    pas(180, true);
    expect(bas).toBeGreaterThan(-0.66);
    expect(cote).toBeLessThan(0.3);
    expect(cam.fov).toBeGreaterThan(55);
  });

  it('lancé à pleine vitesse, il passe par-dessus une montagne au lieu de la heurter', () => {
    const M = monde();
    const { V, input } = M;
    V.summon();
    M.jusqua(() => V.flightPhase === 'flying');
    input.wish = 1;
    M.avance(240);
    V.elan.v = ELAN.max;
    M.avance(60);
    const z0 = M.player.pos.z + 220;
    setGroundProvider((x, z) => 12 + 70 * Math.min(1, Math.max(0, (z - z0) / 60)));
    let marge = 99, y = M.player.pos.y, saut = 0;
    M.avance(360, 1 / 60, () => {
      marge = Math.min(marge, M.player.pos.y - groundAt(M.player.pos.x, M.player.pos.z).y);
      saut = Math.max(saut, M.player.pos.y - y);
      y = M.player.pos.y;
    });
    setGroundProvider(collines);
    expect(M.player.pos.z).toBeGreaterThan(z0 + 60);
    expect(marge).toBeGreaterThan(3.19);
    expect(saut).toBeLessThan(1.6);
  });

  it('chute libre depuis le vol : l’aigle s’en va et revient à l’appel', () => {
    const M = monde();
    M.V.summon();
    M.jusqua(() => M.V.flightPhase === 'flying');
    M.player.pos.y += 120;
    M.avance(120);
    M.V.freeFall();
    M.avance(60);
    expect(M.V.flightPhase).toBe('freefall');
    expect(M.V.bird.visible).toBe(true);
    M.V.summon();
    expect(M.jusqua(() => M.V.flightPhase === 'flying')).toBe(true);
    M.avance(30);
    expect(ecart(M)).toBeLessThan(1e-6);
  });
});
