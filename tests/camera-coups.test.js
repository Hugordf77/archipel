// La caméra joue les coups (gameplay/cameraCoups.js) : spectaculaire, mais les deux corps restent à l'image et le stick garde son repère
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Duel, modele, nouveauBuffle } from './aides/duel.js';
import { CameraRig } from '../src/app/CameraRig.js';
import { CLES, CameraCoups, EPAULE, flammeDesYeux, menace } from '../src/gameplay/cameraCoups.js';

let buffle;
beforeAll(async () => {
  buffle = nouveauBuffle(await modele());
}, 60000);

const _p = new THREE.Vector3();
// vrai moteur, vraie caméra : appuis [instant, 'c' | 't'] ; relève, à chaque image, où tombent les deux corps
function filmer(appuis, { d = 1.7, duree = 4.2, permis = true, geste = null } = {}) {
  const D = new Duel(buffle, 3);
  const C = D.b.cerveau;
  D.placer(0, d);
  C.geste = null;
  C.etat = 'combat';
  C.repit = 99;
  for (let i = 0; i < 30; i++) D.fige();
  D.placer(0, d);
  const cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 500);
  const rig = new CameraRig(cam);
  rig.groundFn = () => 0;
  rig.pitch = 0.25;
  rig.distance = 10;
  const J = new CameraCoups();
  const vues = [];
  const image = (dt) => {
    const { b, m } = D;
    rig.target.set(m.x, m.y + m.hop, m.z);
    rig.duel = { x: b.x, y: b.y, z: b.z, d: D.d, tourne: true, ferme: 1, cine: 0 };
    rig.jeu = J.update(dt, m, geste, permis, 2);
    rig.update(dt);
    const voir = (x, y, z) => _p.set(x, y, z).project(cam).toArray();
    const q = cam.quaternion.clone();
    vues.push({
      etat: m.state, coup: m.coup, gel: m.gel, tete: voir(m.x, m.y + m.hop + 1.15, m.z), pieds: voir(m.x, m.y + m.hop, m.z), torse: voir(b.x, b.y + 1.7, b.z),
      corps: Math.hypot(cam.position.x - b.x, cam.position.z - b.z), y: cam.position.y, pres: cam.position.distanceTo(rig.focus), q, x: { ...J.x }, stick: rig.forward.clone(),
      tourne: vues.length ? q.angleTo(vues.at(-1).q) / dt : 0,
    });
  };
  for (let i = 0; i < 180; i++) image(1 / 60);
  vues.length = 0;
  const reste = [...appuis];
  for (let t = 0; t < duree; t += 1 / 60) {
    C.repit = 99;
    D.I.mag = 0;
    D.I.guard = D.I.technique = false;
    D.I.vise = Math.atan2(D.b.x - D.m.x, D.b.z - D.m.z);
    D.I.viseCoup = D.d < 6;
    D.I.proie = { x: D.b.x, z: D.b.z, cap: D.b.cap, d: D.d, libre: D.b.ouvert };
    while (reste.length && t >= reste[0][0]) D.I[reste.shift()[1] === 'c' ? 'attack' : 'technique'] = true;
    D.pas();
    D.b.x = D.b.z = 0;
    image(1 / 60);
  }
  return vues;
}
const SUITES = {
  'quatre coups': [[0, 'c'], [0.3, 'c'], [0.6, 'c'], [0.9, 'c']],
  glissade: [[0, 'c'], [0.3, 'c'], [0.6, 't'], [1.1, 'c']],
  appui: [[0, 'c'], [0.3, 'c'], [0.6, 'c'], [0.9, 't']],
  balayage: [[0, 'c'], [0.25, 't'], [0.6, 'c']],
  estoc: [[0, 't']],
};

describe('la caméra joue les coups', () => {
  it('joueur et buffle restent à l’image, la caméra hors du sol, sans tournis', () => {
    const bilan = {};
    for (const [nom, appuis] of Object.entries(SUITES)) {
      const vues = filmer(appuis, { d: nom === 'estoc' ? 3.4 : 1.7 });
      const pire = (f) => Math.max(...vues.map(f));
      const hors = (c) => vues.filter((v) => v[c][2] > 1 || Math.abs(v[c][0]) > 0.95 || Math.abs(v[c][1]) > 0.98);
      bilan[nom] = {
        tete: hors('tete').length, torse: hors('torse').length, etats: [...new Set([...hors('tete'), ...hors('torse')].map((v) => v.etat + v.coup))].join(),
        tourne: +pire((v) => v.tourne).toFixed(1), y: +Math.min(...vues.map((v) => v.y)).toFixed(2), pres: +Math.min(...vues.map((v) => v.pres)).toFixed(2),
        corps: +Math.min(...vues.filter((v) => v.y > 0.75).map((v) => v.corps)).toFixed(2), sous: +Math.max(0, ...vues.filter((v) => v.corps < 0.9).map((v) => v.y)).toFixed(2),
        lacet: +pire((v) => Math.abs(v.x.lacet)).toFixed(2), roulis: +pire((v) => Math.abs(v.x.roulis)).toFixed(2), fin: +CLES.reduce((s, c) => s + Math.abs(vues.at(-1).x[c] - (EPAULE[c] || 0)), 0).toFixed(3),
      };
    }
    if (process.env.BILAN) console.log(JSON.stringify(bilan, null, 1));
    for (const [nom, b] of Object.entries(bilan)) {
      expect(b.tete, `${nom} : tête hors cadre (${b.etats})`).toBe(0);
      expect(b.torse, `${nom} : buffle hors cadre (${b.etats})`).toBeLessThan(nom === 'glissade' ? 40 : 1); // dessous, il est au-dessus de nous
      expect(b.y).toBeGreaterThan(0.3);
      expect(b.corps, `${nom} : jamais dans le corps du buffle`).toBeGreaterThan(0.9);
      expect(b.tourne, `${nom} : rotation`).toBeLessThan(9);
      expect(b.fin, `${nom} : revient à l’épaule`).toBeLessThan(0.05);
    }
  });
  it('pendant l’arrêt du choc, les corps sont figés et la caméra glisse encore', () => {
    const gels = filmer(SUITES['quatre coups']).filter((v) => v.gel > 0 && v.coup === 4);
    expect(gels.length).toBeGreaterThan(2);
    expect(Math.abs(gels.at(-1).x.lacet - gels[0].x.lacet)).toBeGreaterThan(0.12);
  });
  it('le stick garde son repère : l’avant ne bouge pas avec le jeu de la caméra', () => {
    const a = filmer(SUITES['quatre coups']);
    const b = filmer(SUITES['quatre coups'], { permis: false });
    a.forEach((v, i) => expect(v.stick.distanceTo(b[i].stick)).toBeLessThan(1e-9));
  });
  it('un coup ennemi arrive : elle se calme ; « Caméra stable » : elle ne bouge pas', () => {
    const grand = (o) => Math.max(...filmer(SUITES['quatre coups'], o).map((v) => Math.abs(v.x.lacet)));
    const libre = grand();
    expect(libre).toBeGreaterThan(0.6);
    expect(grand({ geste: { t: 0.5, actif: [0.7, 0.9] } })).toBeLessThan(libre * 0.6);
    expect(grand({ permis: false })).toBe(0);
    expect(menace({ t: 0.1, actif: [0.9, 1] })).toBe(false);
    expect(menace({ t: 1.1, actif: [0.9, 1] })).toBe(false);
  });
  it('les yeux : rien hors duel, une braise qui monte avec les coups, la flamme au gros plan', () => {
    expect(flammeDesYeux(false, 5, false)).toBe(0);
    expect(flammeDesYeux(true, 0, false)).toBeLessThan(0.3);
    expect(flammeDesYeux(true, 5, false)).toBeLessThan(0.75);
    expect(flammeDesYeux(true, 5, true)).toBe(1);
  });
});
