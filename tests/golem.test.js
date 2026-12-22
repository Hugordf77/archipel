import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Golem, PIEDS, HAUTEUR, LOIN, REGARD, obstaclesGolem, solSousPieds, viseeGolem, poseRepos } from '../src/entities/golem/Golem.js';
import { GOLEM, DEPART, RONDE_GOLEM } from '../src/world/depart.js';
import { Ronde } from '../src/entities/golem/marche.js';
import { REVERS, IMPACT, FIN } from '../src/entities/golem/revers.js';
import { CHENES } from '../src/world/arbres.js';
import { Player } from '../src/entities/Player.js';
import { locomotionPose } from '../src/entities/locomotion/pose.js';
import { setObstacles, obstacleAt, obstacleCount, setGroundProvider } from '../src/world/navigation.js';

const GLB = path.resolve('public/modeles/golem.glb');

function lireJson() {
  const b = fs.readFileSync(GLB);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  return { poids: b.length, json: JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) };
}

describe('golem : fichier GLB', () => {
  const { json, poids } = lireJson();
  const prim = (nom) => json.meshes[json.nodes.find((n) => n.name === nom).mesh].primitives[0];
  const triangles = (nom) => json.accessors[prim(nom).indices].count / 3;

  it('porte les trois maillages, dans le budget (100 000 triangles, 12 Mo)', () => {
    expect(json.nodes.filter((n) => n.mesh != null).map((n) => n.name).sort()).toEqual(['golem_corps', 'golem_loin', 'golem_plantes']);
    expect(triangles('golem_corps') + triangles('golem_plantes')).toBeLessThan(100000);
    expect(triangles('golem_loin')).toBeLessThan(12000);
    expect(poids).toBeLessThan(12e6);
  });

  it('pose ses pieds à y = 0, regarde +Z et mesure la hauteur annoncée', () => {
    const a = json.accessors[prim('golem_corps').attributes.POSITION];
    expect(Math.abs(a.min[1])).toBeLessThan(0.05);
    expect(a.max[1]).toBeGreaterThan(HAUTEUR - 0.2);
    expect(a.max[1]).toBeLessThan(HAUTEUR + 0.1);
  });

  it('a couleur, relief et masques sur la pierre, une couleur par sommet sur les plantes', () => {
    const m = json.materials[prim('golem_corps').material];
    expect(m.pbrMetallicRoughness.baseColorTexture).toBeTruthy();
    expect(m.normalTexture).toBeTruthy();
    expect(m.emissiveTexture).toBeTruthy();
    expect(prim('golem_corps').attributes.TEXCOORD_0).toBeDefined();
    expect(prim('golem_plantes').attributes.COLOR_0).toBeDefined();
  });
});

// squelette du fichier, sans les images (pas de navigateur ici)
async function charge() {
  const b = fs.readFileSync(GLB);
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.toString('utf8', 20, 20 + n));
  for (const m of j.materials) {
    delete m.pbrMetallicRoughness?.baseColorTexture;
    delete m.normalTexture;
    delete m.emissiveTexture;
  }
  delete j.textures;
  delete j.images;
  delete j.extensionsUsed;
  delete j.extensionsRequired;
  let t = Buffer.from(JSON.stringify(j));
  t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]);
  const tete = Buffer.from(b.subarray(0, 20));
  const suite = b.subarray(20 + n);
  tete.writeUInt32LE(20 + t.length + suite.length, 8);
  tete.writeUInt32LE(t.length, 12);
  const tout = Buffer.concat([tete, t, suite]);
  return new GLTFLoader().parseAsync(tout.buffer.slice(tout.byteOffset, tout.byteOffset + tout.length), '');
}

describe('golem : squelette et regard', () => {
  it('se tourne vers le joueur dans ses limites, l’ignore de loin et dans son dos', () => {
    expect(viseeGolem({ x: 3, y: 0, z: 10 }, 20).lacet).toBeCloseTo(Math.atan2(3, 10));
    expect(viseeGolem({ x: 10, y: 0, z: 0 }, 20).lacet).toBe(REGARD.lacet);
    expect(viseeGolem({ x: 0, y: -50, z: 1 }, 20).tangage).toBe(REGARD.bas);
    expect(viseeGolem({ x: 1, y: 0, z: -10 }, 20)).toEqual({ lacet: 0, tangage: 0 });
    expect(viseeGolem({ x: 3, y: 0, z: 10 }, REGARD.portee + 1)).toEqual({ lacet: 0, tangage: 0 });
  });

  it('attache chaque pierre à un seul os, tourne la tête vers le joueur et garde les jambes immobiles', async () => {
    setObstacles([]);
    setGroundProvider(() => 5);
    const g = new Golem().poser({ x: 40, z: -30, rot: 0.4, hauteur: 18 });
    g.installer(await charge());
    expect(Object.keys(g.os)).toHaveLength(39);
    const w = g.corps.geometry.getAttribute('skinWeight');
    let raides = 0;
    for (let i = 0; i < w.count; i++) if (w.getX(i) > 0.999) raides++;
    expect(raides / w.count).toBeGreaterThan(0.6);

    g.objet.updateMatrixWorld(true);
    const avant = new Map(Object.entries(g.os).map(([n, o]) => [n, o.matrixWorld.clone()]));
    // au repos, la peau ne déplace rien
    const p = new THREE.Vector3();
    g.corps.getVertexPosition(100, p);
    expect(p.distanceTo(new THREE.Vector3().fromBufferAttribute(g.corps.geometry.getAttribute('position'), 100))).toBeLessThan(1e-3);
    // joueur à 30 m, de trois quarts sur sa gauche
    const a = 0.4 + 0.6;
    const joueur = { x: 40 + Math.sin(a) * 30, y: 5, z: -30 + Math.cos(a) * 30 };
    let pic = 0;
    for (let i = 0; i < 60 * 6; i++) {
      g.update(joueur, 1 / 60);
      pic = Math.max(pic, g.regard.lacet);
    }
    g.objet.updateMatrixWorld(true);
    // l'avant de la tête (axe +Z du golem au repos) pointe vers le joueur
    const tourne = new THREE.Matrix4().multiplyMatrices(g.os.tete.matrixWorld, avant.get('tete').clone().invert());
    const av = new THREE.Vector3(Math.sin(0.4), 0, Math.cos(0.4)).transformDirection(tourne);
    const cou = new THREE.Vector3().setFromMatrixPosition(g.os.tete.matrixWorld);
    // en direction : juste ; vers le bas : jusqu'à la limite du cou
    expect(Math.atan2(av.x, av.z)).toBeCloseTo(Math.atan2(joueur.x - cou.x, joueur.z - cou.z), 1);
    expect(Math.asin(-av.y)).toBeCloseTo(REGARD.bas, 2);
    expect(pic - g.regard.lacet).toBeLessThan(0.03);
    for (const [n, m] of avant) if (/^(racine|bassin|cuisse|tibia|pied)/.test(n)) expect(g.os[n].matrixWorld.elements.every((e, i) => Math.abs(e - m.elements[i]) < 1e-5), n).toBe(true);
  });
});

describe('golem : animation de repos', () => {
  it('bouge sans à-coup, de peu, et seulement au-dessus du bassin', () => {
    let avant = poseRepos(0);
    let ampleur = 0;
    let saut = 0;
    for (let t = 1 / 60; t < 120; t += 1 / 60) {
      const p = poseRepos(t);
      for (const os in p) {
        for (let k = 0; k < 3; k++) {
          ampleur = Math.max(ampleur, Math.abs(p[os][k]));
          saut = Math.max(saut, Math.abs(p[os][k] - avant[os][k]));
        }
      }
      avant = p;
    }
    expect(ampleur).toBeLessThan(0.28);
    expect(saut).toBeLessThan(0.004);
    expect(Object.keys(avant).some((n) => /racine|bassin|cuisse|tibia|pied|tete/.test(n))).toBe(false);
  });

  it('anime des os qui existent, sans faire tanguer le regard', async () => {
    setObstacles([]);
    setGroundProvider(() => 5);
    const g = new Golem().poser({ x: 0, z: 0, rot: 0, hauteur: 18 });
    g.installer(await charge());
    for (const n of Object.keys(poseRepos(0))) expect(g.os[n], n).toBeDefined();
    const q = new THREE.Quaternion();
    const ref = new THREE.Quaternion();
    const main = new THREE.Vector3();
    const boite = new THREE.Box3();
    for (let i = 0; i < 60 * 40; i++) {
      g.update({ x: 0, y: 5, z: 30 }, 1 / 60);
      if (i < 60 * 8) continue;
      g.objet.updateMatrixWorld(true);
      g.os.tete.getWorldQuaternion(q);
      if (i === 60 * 8) ref.copy(q);
      expect(q.angleTo(ref)).toBeLessThan(0.01);
      boite.expandByPoint(main.setFromMatrixPosition(g.os.main_D.matrixWorld));
    }
    // les mains bougent pour de bon, sans balayer la place
    const course = boite.getSize(main).length();
    expect(course).toBeGreaterThan(0.4);
    expect(course).toBeLessThan(3);
  });
});

describe('golem : pose', () => {
  beforeEach(() => {
    setObstacles([]);
    setGroundProvider(() => 5);
  });

  it('bloque aux pieds, laisse passer sous les poings et entre les jambes', () => {
    new Golem().poser({ x: 100, z: 200, rot: 0, hauteur: 12 });
    const k = 12 / HAUTEUR;
    for (const p of PIEDS) expect(obstacleAt(100 + p.x * k, 200 + p.z * k)).toBeTruthy();
    expect(obstacleAt(100 - 1.75 * k, 200)).toBeFalsy();
    expect(obstacleAt(100 + 0.02 * k, 200)).toBeFalsy();
  });

  it('arrête un joueur qui court dans un pied, le laisse passer entre les jambes (18 m)', () => {
    new Golem().poser({ x: 300, z: 300, rot: 0, hauteur: GOLEM.hauteur });
    const pieds = obstaclesGolem({ x: 300, z: 300, rot: 0, hauteur: GOLEM.hauteur });
    const court = (x) => {
      const c = { root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose() {}, update() {}, bounce() {} };
      const p = new Player(c);
      p.place(x, 312, Math.PI);
      let ecart = Infinity;
      for (let i = 0; i < 60 * 5; i++) {
        p.update(1 / 60, { move: new THREE.Vector3(0, 0, -1), sprint: true });
        for (const o of pieds) ecart = Math.min(ecart, Math.hypot(p.pos.x - o.x, p.pos.z - o.z) - o.r);
      }
      return { ecart, z: p.pos.z };
    };
    expect(court(pieds[0].x).ecart).toBeGreaterThan(0.1);
    const passage = court(300 + 0.02 * (GOLEM.hauteur / HAUTEUR));
    expect(passage.ecart).toBeGreaterThan(0.1);
    expect(passage.z).toBeLessThan(290);
  });

  it('se repose ailleurs sans laisser d’obstacles derrière lui', () => {
    const g = new Golem().poser({ x: 0, z: 0, hauteur: 12 });
    g.poser({ x: 50, z: 0, hauteur: 12 });
    expect(obstacleCount()).toBe(PIEDS.length);
    expect(obstacleAt(-0.7 * 3, 0.8)).toBeFalsy();
  });

  it('tourne ses pieds avec lui et garde des obstacles d’au plus 4 m', () => {
    const o = obstaclesGolem({ x: 0, z: 0, rot: Math.PI / 2, hauteur: HAUTEUR });
    const v = new THREE.Vector3(PIEDS[0].x, 0, PIEDS[0].z).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    expect(o[0].x).toBeCloseTo(v.x);
    expect(o[0].z).toBeCloseTo(v.z);
    for (const p of obstaclesGolem(GOLEM)) expect(p.r).toBeLessThanOrEqual(4);
  });

  it('descend au point le plus bas sous ses pieds', () => {
    expect(solSousPieds({ x: 0, z: 0, hauteur: 12 }, (x) => 10 + x * 0.1)).toBeLessThan(9.8);
  });

  it('est près du départ, sans gêner l’arrivée', () => {
    const d = Math.hypot(GOLEM.x - DEPART.x, GOLEM.z - DEPART.z);
    expect(d).toBeGreaterThan(12);
    expect(d).toBeLessThan(80);
  });

  it('ne montre de loin que sa silhouette', () => {
    const g = new Golem();
    Object.assign(g, { charge: true, corps: {}, plantes: {}, loin: {} });
    g.update({ x: LOIN - 1, z: 0 });
    expect([g.corps.visible, g.plantes.visible, g.loin.visible]).toEqual([true, true, false]);
    g.update({ x: LOIN + 1, z: 0 });
    expect([g.corps.visible, g.plantes.visible, g.loin.visible]).toEqual([false, false, true]);
  });
});

describe('golem : ronde', () => {
  const pente = (x, z) => 20 + x * 0.06 - z * 0.04 + Math.sin(x * 0.2) * 0.5;
  const monter = async (sol = pente) => {
    setObstacles([]);
    setGroundProvider(sol);
    const g = new Golem().poser(GOLEM).suivre(RONDE_GOLEM);
    g.installer(await charge());
    return g;
  };
  const loin = { x: 60, y: 20, z: -700 };

  it('marche sur la pente : pieds plantés au sol, jambes entières, corps sans à-coup', async () => {
    const g = await monter();
    const cheville = new THREE.Vector3();
    const avant = {};
    let derniere = null;
    let pas = 0;
    let glisse = 0;
    let ecart = 0;
    let saut = 0;
    let trajet = 0;
    for (let i = 0; i < 60 * 75; i++) {
      g.update(loin, 1 / 60);
      const chocs = g.evenements.splice(0).filter((e) => e.type === 'pas');
      pas += chocs.length;
      for (const e of chocs) expect(Math.abs(e.y - pente(e.x, e.z))).toBeLessThan(1.2);
      g.objet.updateMatrixWorld(true);
      const p = g.objet.position;
      if (derniere) {
        saut = Math.max(saut, p.distanceTo(derniere));
        trajet += Math.hypot(p.x - derniere.x, p.z - derniere.z);
      }
      derniere = p.clone();
      for (const c of ['D', 'G']) {
        cheville.setFromMatrixPosition(g.os[`pied_${c}`].matrixWorld);
        const f = g.marche.pied(c);
        // l'os du pied est bien là où la marche l'a posé
        const k = GOLEM.hauteur / HAUTEUR;
        ecart = Math.max(ecart, Math.hypot(cheville.x - f.x, cheville.z - f.z) - 0.47 * k * 0.5);
        if (f.leve === 0 && avant[c]) glisse = Math.max(glisse, cheville.distanceTo(avant[c]));
        avant[c] = f.leve === 0 ? cheville.clone() : null;
      }
    }
    expect(pas).toBeGreaterThan(20);
    expect(trajet).toBeGreaterThan(100);
    expect(glisse).toBeLessThan(0.02);
    expect(ecart).toBeLessThan(0.1);
    expect(saut).toBeLessThan(0.12);
  }, 20000);

  it('déplace ses obstacles avec ses pieds et n’en laisse aucun derrière lui', async () => {
    const g = await monter();
    for (let i = 0; i < 60 * 40; i++) {
      g.update(loin, 1 / 60);
      expect(obstacleCount()).toBe(g.marche.pas && g.marche.pas.u >= 0.12 && g.marche.pas.u < 0.6 ? 2 : 4);
    }
    const f = g.marche.pieds[g.marche.appui];
    expect(obstacleAt(f.x, f.z)).toBeTruthy();
    expect(obstacleAt(GOLEM.x, GOLEM.z, 0.3)).toBeFalsy();
  });

  it('attend quand le joueur est là où il va poser le pied, repart ensuite', async () => {
    const g = await monter();
    while (!g.marche?.pas) g.update(loin, 1 / 60);
    const prochain = g.marche.placeDe(g.marche.appui, g.marche.pas.vers.s + g.marche.pasM);
    const joueur = { x: prochain.x, y: prochain.y, z: prochain.z };
    for (let i = 0; i < 60 * 8; i++) g.update(joueur, 1 / 60);
    expect(g.marche.pas).toBeNull();
    for (let i = 0; i < 30; i++) g.update(loin, 1 / 60);
    expect(g.marche.pas).not.toBeNull();
  });

  it('attend que le relief soit chargé', async () => {
    const g = await monter(() => null);
    for (let i = 0; i < 120; i++) g.update(loin, 1 / 60);
    expect(g.marche).toBeNull();
    expect(g.objet.position.x).toBe(GOLEM.x);
  });

  it('passe loin des chênes, du mobilier du départ et de la ville', () => {
    const r = new Ronde(RONDE_GOLEM.points);
    for (let s = 0; s < r.longueur; s += 2) {
      const p = r.en(s);
      for (const a of CHENES) expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeGreaterThan(14);
      expect(Math.hypot(DEPART.x - p.x, DEPART.z - p.z)).toBeGreaterThan(18);
    }
  });
});

describe('golem : revers', () => {
  const monter = async () => {
    setObstacles([]);
    setGroundProvider(() => 5);
    const g = new Golem().poser(GOLEM).suivre(RONDE_GOLEM);
    g.installer(await charge());
    g.update({ x: 200, y: 5, z: 0 }, 1 / 60);
    g.evenements.length = 0;
    return g;
  };
  const devant = (g, ang, d) => {
    const a = g.objet.rotation.y + ang;
    return { x: g.objet.position.x + Math.sin(a) * d, y: 5, z: g.objet.position.z + Math.cos(a) * d };
  };

  it.each([[0, 9], [0.6, 8], [-0.6, 10], [1.3, 9], [-1.3, 9], [1.8, 8], [0.2, 11.5]])('arme, frappe et touche le joueur resté à %f rad, %f m', async (ang, d) => {
    const g = await monter();
    const j = devant(g, ang, d);
    const vus = [];
    let t = 0;
    let quand = 0;
    let bas = Infinity;
    const main = new THREE.Vector3();
    while (t < FIN + 0.1) {
      g.update(j, 1 / 60, true);
      t += 1 / 60;
      for (const e of g.evenements.splice(0)) {
        vus.push(e.type);
        if (e.type === 'touche') {
          quand = t;
          // envoyé vers l'extérieur
          expect(e.dirX * (j.x - g.objet.position.x) + e.dirZ * (j.z - g.objet.position.z)).toBeGreaterThan(0);
        }
      }
      if (g.revers?.main) {
        // l'os de la main suit bien le poing calculé
        g.objet.updateMatrixWorld(true);
        main.setFromMatrixPosition(g.os[`main_${g.revers.cote}`].matrixWorld);
        if (g.geste.tient === 1) expect(main.distanceTo(g.revers.main)).toBeLessThan(0.36 * (GOLEM.hauteur / HAUTEUR));
        bas = Math.min(bas, g.revers.main.y - 5);
      }
    }
    expect(vus).toEqual(['arme', 'siffle', 'touche']);
    expect(Math.abs(quand - IMPACT)).toBeLessThan(0.2);
    // le poing rase le sol sans y entrer
    if (process.env.VOIR) console.log('poing au plus bas', ang, d, bas.toFixed(2));
    expect(bas).toBeLessThan(5);
    expect(bas).toBeGreaterThan(1);
  });

  it('rate qui s’enfuit pendant l’élan, ignore qui est dans son dos ou intouchable', async () => {
    const g = await monter();
    const j = devant(g, 0.4, 9);
    const vus = [];
    for (let i = 0; i < 60 * 4; i++) {
      g.update(i < 60 ? j : devant(g, 0.4, 25), 1 / 60, true);
      vus.push(...g.evenements.splice(0).map((e) => e.type));
    }
    expect(vus).toContain('arme');
    expect(vus).not.toContain('touche');
    const h = await monter();
    for (let i = 0; i < 60; i++) h.update(devant(h, Math.PI, 8), 1 / 60, true);
    expect(h.revers).toBeNull();
    for (let i = 0; i < 60; i++) h.update(devant(h, 0, 9), 1 / 60, false);
    expect(h.revers).toBeNull();
  });

  it.each([0.05, 0.3, 0.5, 0.72, 0.95])('projette le joueur violemment (tirage %f) : haut, loin, des rebonds, puis il se relève', (alea) => {
    setObstacles([]);
    setGroundProvider(() => 5);
    const c = { root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose() {}, update() {}, bounce() {} };
    const p = new Player(c);
    p.place(0, 0, 0);
    p.update(1 / 60, {});
    expect(p.projeter(1, 0, REVERS.vol, REVERS.envol, alea)).toBe(true);
    const etats = new Set();
    const types = [];
    const caps = [];
    let haut = 0;
    let t = 0;
    for (; t < 12; t += 1 / 60) {
      p.update(1 / 60, { move: new THREE.Vector3(-1, 0, 0) });
      if (!['TRIP', 'FALLEN', 'GETUP'].includes(p.loco.state)) break;
      etats.add(p.loco.state);
      if (p.loco.state === 'TRIP') caps.push(p.motor.heading);
      types.push(...p.events.splice(0).map((e) => e.type));
      haut = Math.max(haut, p.pos.y - 5);
    }
    const loin = Math.hypot(p.pos.x, p.pos.z);
    if (process.env.VOIR) console.log('envol', alea, haut.toFixed(1), loin.toFixed(1), t.toFixed(1), types.filter((x) => x === 'rebond').length);
    expect(haut).toBeGreaterThan(9);
    expect(haut).toBeLessThan(26);
    expect(loin).toBeGreaterThan(35);
    expect(loin).toBeLessThan(120);
    expect(t).toBeLessThan(11.5);
    // la trajectoire serpente
    expect(Math.max(...caps) - Math.min(...caps)).toBeGreaterThan(0.5);
    expect([...etats]).toEqual(['TRIP', 'FALLEN', 'GETUP']);
    expect(types.filter((x) => x === 'rebond').length).toBeGreaterThanOrEqual(1);
    expect(types).toContain('faceplant');
  });

  it('ricoche sur un obstacle heurté en plein vol au lieu de s’y coller', () => {
    setObstacles(Array.from({ length: 21 }, (_, i) => ({ x: 13, z: (i - 10) * 1.5, r: 1 })));
    setGroundProvider(() => 5);
    const c = { root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose() {}, update() {}, bounce() {} };
    const p = new Player(c);
    p.place(0, 0, 0);
    p.update(1 / 60, {});
    p.projeter(1, 0, REVERS.vol, REVERS.envol, 0);
    let enLAir = 0;
    for (let t = 0; t < 8 && (t < 0.1 || p.loco.state === 'TRIP'); t += 1 / 60) {
      p.update(1 / 60, {});
      for (const e of p.events.splice(0)) if (e.type === 'rebond' && e.y > 6) enLAir++;
    }
    expect(enLAir).toBeGreaterThanOrEqual(1);
    // renvoyé du même côté de la rangée, loin d'elle
    expect(p.pos.x).toBeLessThan(6);
    setObstacles([]);
  });

  it('coûte deux cœurs, et l’atterrissage ne coûte rien de plus', async () => {
    const { Vie } = await import('../src/gameplay/Vie.js');
    const rouges = [];
    const c = { root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose() {}, update() {}, bounce() {} };
    setObstacles([]);
    setGroundProvider(() => 5);
    const player = new Player(c);
    player.place(0, 0, 0);
    player.update(1 / 60, {});
    const vie = new Vie({ state: {}, player, blessure: (f) => rouges.push(f) });
    const avant = vie.pv;
    player.projeter(1, 0, REVERS.vol, REVERS.envol, 0.3);
    vie.projete(5, REVERS.degats);
    expect(vie.pv).toBe(avant - 4);
    for (let t = 0; t < 11; t += 1 / 60) {
      player.update(1 / 60, {});
      for (const e of player.events.splice(0)) vie.evenement(e);
      vie.update(1 / 60);
    }
    expect(player.loco.state).toBe('IDLE');
    expect(vie.pv).toBe(avant - 4);
    expect(rouges).toHaveLength(1);
    expect(rouges[0]).toBeGreaterThan(0.9);
  });

  it('a du mal à se relever après l’envol : sonné, une rechute, et sauter n’y change rien ; un simple trébuchement reste court', () => {
    setObstacles([]);
    setGroundProvider(() => 5);
    const c = { root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose() {}, update() {}, bounce() {} };
    const p = new Player(c);
    p.place(0, 0, 0);
    p.update(1 / 60, {});
    p.projeter(1, 0, REVERS.vol, REVERS.envol, 0.3);
    const types = [];
    let auSol = 0;
    for (let t = 0; t < 14; t += 1 / 60) {
      p.update(1 / 60, { jump: true });
      if (p.loco.state === 'FALLEN' || p.loco.state === 'GETUP') auSol += 1 / 60;
      else if (auSol) break;
      types.push(...p.events.splice(0).map((e) => e.type));
    }
    expect(auSol).toBeGreaterThan(4.4);
    expect(auSol).toBeLessThan(5);
    expect(types.filter((x) => x === 'peine' || x === 'retombe')).toEqual(['peine', 'retombe', 'peine', 'peine']);
    expect(p.motor.sonne).toBe(false);
  });

  it('enchaîne les poses du relevé pénible sans à-coup, du sol à debout', () => {
    const pose = (t) => {
      const T = { lean: 0, bodyY: 0, sx: 1, sy: 1 };
      locomotionPose({ state: 'GETUP', t, sonne: true, v: 0, vLat: 0 }, T, {});
      return T;
    };
    expect(pose(0).lean).toBeCloseTo(1.45, 2);
    expect(pose(3.5).lean).toBeCloseTo(0, 2);
    for (let t = 0; t < 3.48; t += 1 / 60) {
      const a = pose(t);
      const b = pose(t + 1 / 60);
      for (const k in a) expect(Math.abs(b[k] - a[k]), `${k} à ${t.toFixed(2)}`).toBeLessThan(0.3);
    }
  });
});
