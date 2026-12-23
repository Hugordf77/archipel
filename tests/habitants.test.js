// Habitants (PNJ dans le monde) : déambulation sur la terre ferme autour du bourg, arrêt et regard vers le
// joueur quand il est dans leur champ de vision, rien quand il est dans leur dos ; tête du PNJ (PnjSculpte.regarder).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();

const { Habitants, VUE, BOURGS, PAROLE, RAYON, FOULE } = await import('../src/world/pnj/Habitants.js');
const { repliques, nomsVillageois, PRENOMS } = await import('../src/world/pnj/dialogues.js');
const { PNJ_NOMMES } = await import('../src/world/pnj/nommes.js');
const { PnjSculpte, ALLURE } = await import('../src/entities/pnj/PnjSculpte.js');
const { GENOME: VIEUX } = await import('../src/models/pnj/vieux-villageois/genome.js');
const { waterDepth, groundAt, setGroundProvider } = await import('../src/world/navigation.js');

// un bourg d'essai, à la place de celui du Sommet givré, sur un pré rond de 34 m au relief doux, la mer autour ; les vrais bourgs attendent leur sol
const ESSAI = { id: 'essai', nom: 'Bourg d’essai', ile: 'sommet', x: 0, z: 0, rayon: 18, villageois: 6 };
const PRE = 34;
const sol = (x, z) => (Math.hypot(x, z) < PRE + 20 ? Math.min(1.4 + Math.sin(x * 0.2) * 0.2, (PRE - Math.hypot(x, z)) * 0.3) : null);
setGroundProvider(sol);
const monde = () => ({ root: new THREE.Group(), islands: { heightAt: sol }, world: { dayCycle: { hour: 9 } } });
// périmètres par défaut (sans src/world/bourgs.json)
const habitants = () => {
  const H = new Habitants(monde(), { bourgs: [ESSAI, ...BOURGS.filter((b) => b.ile !== ESSAI.ile)], reglages: null });
  // seuls les habitants sculptés ont un corps : ceux du bourg d'essai empruntent celui du Vieux villageois
  const incarner = () => H.bourg('essai').genomes.forEach((g) => { g.modele = 'vieux-villageois'; });
  const regler = H.reglerDensite.bind(H);
  H.reglerDensite = (k) => { regler(k); incarner(); };
  incarner();
  return H;
};
const simuler = (H, player, secondes, dt = 1 / 30) => { for (let t = 0; t < secondes; t += dt) H.update(dt, player); };

describe('PNJ : regard (PnjSculpte.regarder)', () => {
  it('tourne la tête vers la cible, dans ses butées', () => {
    const p = new PnjSculpte(VIEUX);
    p.root.updateMatrixWorld(true);
    const l = p.regarder(new THREE.Vector3(1, 1.3, 2));
    expect(l).toBeCloseTo(Math.atan2(1, 2), 1);
    for (let i = 0; i < 60; i++) p.update(1 / 30, 0);
    expect(p.regard.lacet).toBeCloseTo(l, 2);
    // derrière lui : la tête s'arrête à sa butée, le lacet renvoyé dit de tourner le corps
    p.root.updateMatrixWorld(true);
    const derriere = p.regarder(new THREE.Vector3(-0.5, 1.3, -3));
    expect(Math.abs(derriere)).toBeGreaterThan(2.5);
    expect(Math.abs(p.regardVoulu.lacet)).toBeCloseTo(ALLURE.lacet, 5);
    // plus rien à regarder : la tête revient devant
    p.regarder(null);
    for (let i = 0; i < 90; i++) p.update(1 / 30, 0);
    expect(Math.abs(p.regard.lacet)).toBeLessThan(0.02);
  });
});

describe('PNJ : habitants', () => {
  it('un bourg se peuple, ses PNJ déambulent sur la terre ferme dans son périmètre', () => {
    const H = habitants();
    const loin = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, loin, 1);
    expect(H.liste.length).toBe(H.bourg('essai').genomes.length);
    const debut = H.liste.map((h) => [h.x, h.z]);
    simuler(H, loin, 40);
    const bouge = H.liste.filter((h, i) => Math.hypot(h.x - debut[i][0], h.z - debut[i][1]) > 0.5).length;
    expect(bouge).toBeGreaterThanOrEqual(3);
    for (const h of H.liste) {
      expect(waterDepth(h.x, h.z)).toBeLessThan(0.05);
      expect(Math.hypot(h.x - h.bourg.x, h.z - h.bourg.z)).toBeLessThan(h.bourg.rayon + 1);
      expect(Math.abs(h.y - groundAt(h.x, h.z).y)).toBeLessThan(0.15);
    }
  });

  it('quand il voit le joueur, il s\'arrête et le regarde ; de dos, il ne le voit pas', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, joueur, 1);
    const h = H.liste[0];
    const place = (dist, rel) => joueur.pos.set(h.x + Math.sin(h.cap + rel) * dist, groundAt(h.x, h.z).y, h.z + Math.cos(h.cap + rel) * dist);
    // joueur à 4 m devant lui, un peu de côté
    place(4, 0.5);
    simuler(H, joueur, 2.5);
    expect(h.etat).toBe('regarde');
    expect(h.vitesse).toBeLessThan(0.05);
    const vers = Math.atan2(joueur.pos.x - h.x, joueur.pos.z - h.z);
    const rel = Math.atan2(Math.sin(vers - h.cap), Math.cos(vers - h.cap));
    expect(Math.abs(h.pnj.regard.lacet - rel)).toBeLessThan(0.08);
    // trop loin : il le perd de vue, puis reprend sa balade
    joueur.pos.set(h.x + 40, 1, h.z + 40);
    simuler(H, joueur, VUE.apres + 0.5);
    expect(h.etat).not.toBe('regarde');
    // dans son dos, à 3 m : il ne le voit pas
    h.etat = 'repos';
    h.t = 100;
    place(3, Math.PI);
    simuler(H, joueur, 0.5);
    expect(h.etat).not.toBe('regarde');
  });

  it('le bourg se défait au loin et se refait au retour', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(10, 1, 10) };
    simuler(H, joueur, 1);
    expect(H.liste.length).toBeGreaterThan(0);
    joueur.pos.set(2000, 0, 2000);
    simuler(H, joueur, 0.1);
    expect(H.liste.length).toBe(0);
    joueur.pos.set(10, 1, 10);
    simuler(H, joueur, 1.5);
    expect(H.liste.length).toBeGreaterThan(0);
  });
  it('densité réglable : la foule grossit, seuls les plus proches sont dessinés, maillages construits au budget', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, joueur, 1);
    expect(H.liste.length).toBe(H.bourg('essai').genomes.length);
    H.reglerDensite(20); // borné à FOULE.densiteMax
    expect(H.densite).toBe(FOULE.densiteMax);
    expect(H.liste.length).toBe(0); // le bourg se refait à la nouvelle densité
    simuler(H, joueur, 4);
    expect(H.liste.length).toBeGreaterThan(ESSAI.villageois * 6);
    const vus = H.liste.filter((h) => h.pnj?.root.visible || h.loin?.root.visible).length;
    expect(vus).toBeGreaterThan(0);
    expect(vus).toBeLessThanOrEqual(FOULE.affiches);
    for (const h of H.liste) expect(Math.hypot(h.x - h.bourg.x, h.z - h.bourg.z)).toBeLessThan(h.bourg.rayon + 1);
    H.reglerDensite(1);
    simuler(H, joueur, 1);
    expect(H.liste.length).toBe(H.bourg('essai').genomes.length);
  });
});

describe('PNJ : noms', () => {
  it('chaque habitant a un nom : les PNJ nommés gardent le leur, les villageois un prénom unique et stable', () => {
    const H = habitants();
    const tous = H.bourgs.flatMap((b) => b.noms);
    expect(tous.length).toBe(H.bourgs.reduce((n, b) => n + b.genomes.length, 0));
    expect(tous.every((n) => typeof n === 'string' && n.length > 1)).toBe(true);
    expect(new Set(tous).size).toBe(tous.length);
    for (const p of PNJ_NOMMES) expect(tous).toContain(p.nom);
    const plateau = H.bourg('plateau');
    plateau.genomes.forEach((g, i) => {
      if (g.nom) expect(plateau.noms[i]).toBe(g.nom);
      else expect(PRENOMS).toContain(plateau.noms[i]);
    });
    // déterministe : un second monde donne les mêmes noms
    expect(habitants().bourgs.flatMap((b) => b.noms)).toEqual(tous);
    // jamais un nom déjà pris
    expect(nomsVillageois([1, 2, 3], ['Adèle', ...PRENOMS.slice(1)]).every((n, i, l) => l.indexOf(n) === i)).toBe(true);
  });

  it('l’habitant apparu porte son nom et son métier', () => {
    const H = habitants();
    simuler(H, { pos: new THREE.Vector3(30, 1, 30) }, 1);
    for (const h of H.liste) {
      expect(h.nom).toBe(h.bourg.noms[Number(h.id.split(':')[1])]);
      expect(typeof h.metier).toBe('string');
    }
  });
});

describe('PNJ : conversation', () => {
  it('répliques : une salutation avec le nom, puis deux répliques qui changent à chaque visite', () => {
    const h = { nom: 'Hector', genome: PNJ_NOMMES.find((p) => p.nom === 'Hector') && habitants().bourg('plateau').genomes.find((g) => g.nom === 'Hector') };
    const a = repliques(h, { visite: 0, heure: 9 });
    expect(a[0]).toMatch(/^Bonjour ! .*Hector/);
    expect(a.length).toBe(3);
    expect(a[1]).toMatch(/fer/);
    const b = repliques(h, { visite: 1, heure: 20 });
    expect(b[0]).toMatch(/^Bonsoir/);
    expect(b.slice(1)).not.toEqual(a.slice(1));
    expect(repliques(h, { visite: 0, heure: 9 })).toEqual(a);
  });

  it('E près d’un PNJ : il s’arrête, se tourne vers le joueur, dit ses répliques une à une puis se tait', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, joueur, 1);
    const h = H.liste[0];
    // dans son dos, à 1,5 m : il ne le voit pas, mais on peut lui parler
    h.etat = 'repos';
    h.t = 100;
    joueur.pos.set(h.x - Math.sin(h.cap) * 1.5, h.y, h.z - Math.cos(h.cap) * 1.5);
    expect(H.proche(joueur.pos, Math.atan2(h.x - joueur.pos.x, h.z - joueur.pos.z))).toBe(h);
    expect(H.parler(h)).toBe(true);
    expect(h.etat).toBe('parle');
    expect(H.replique().texte).toContain(h.nom);
    simuler(H, joueur, 2);
    const vers = Math.atan2(joueur.pos.x - h.x, joueur.pos.z - h.z);
    expect(Math.abs(Math.atan2(Math.sin(vers - h.cap), Math.cos(vers - h.cap)))).toBeLessThan(0.15);
    expect(h.vitesse).toBe(0);
    const n = H.conversation.lignes.length;
    for (let i = 1; i < n; i++) expect(H.parler(h)).toBe(true);
    expect(H.replique().derniere).toBe(true);
    expect(H.parler(h)).toBe(false);
    expect(H.conversation).toBe(null);
    expect(h.etat).toBe('regarde');
  });

  it('la conversation s’arrête quand le joueur s’éloigne ; trop loin, personne à qui parler', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, joueur, 1);
    const h = H.liste[0];
    joueur.pos.set(h.x + 1, h.y, h.z);
    H.parler(h);
    joueur.pos.set(h.x + PAROLE.fin + 1, h.y, h.z);
    simuler(H, joueur, 0.1);
    expect(H.conversation).toBe(null);
    joueur.pos.set(h.x + 40, h.y, h.z + 40);
    expect(H.proche(joueur.pos, 0)).toBe(null);
  });
});

describe('PNJ : périmètre des bourgs', () => {
  it('rayon réduit : les buts de balade restent dans le nouveau cercle, les PNJ y rentrent', () => {
    const H = habitants();
    const loin = { pos: new THREE.Vector3(30, 1, 30) };
    simuler(H, loin, 1);
    const b = H.bourg('essai');
    const avant = H.regler('essai', { rayon: 7 });
    expect(avant.rayon).toBe(18);
    expect(b.rayon).toBe(7);
    for (let k = 0; k < 200; k++) {
      const p = H.but(H.liste[k % H.liste.length]);
      expect(Math.hypot(p.x - b.x, p.z - b.z)).toBeLessThanOrEqual(7 + 1e-9);
    }
    simuler(H, loin, 90);
    const dedans = H.liste.filter((h) => Math.hypot(h.x - b.x, h.z - b.z) < 7 + 1.5).length;
    expect(dedans).toBeGreaterThanOrEqual(H.liste.length - 1);
  });

  it('centre déplacé : le bourg se refait autour du nouveau centre', () => {
    const H = habitants();
    const joueur = { pos: new THREE.Vector3(10, 1, 10) };
    simuler(H, joueur, 1);
    H.regler('essai', { x: 8, z: 2, rayon: 10 });
    expect(H.liste.length).toBe(0);
    simuler(H, joueur, 0.2);
    expect(H.liste.length).toBeGreaterThan(0);
    for (const h of H.liste) expect(Math.hypot(h.x - 8, h.z - 2)).toBeLessThanOrEqual(10);
  });

  it('villages vides : seul le pré aux chênes garde ses deux habitants sculptés', () => {
    const H = new Habitants(monde(), { presents: false });
    expect(H.bourg('pre').genomes.map((g) => g.nom).sort()).toEqual(['Barnabé', 'Guilhem']);
    H.charge = () => true;
    H.libre = () => true;
    H.afficher = () => {};
    const pre = H.bourg('pre');
    simuler(H, { pos: new THREE.Vector3(pre.x + 30, 1, pre.z) }, 0.2);
    expect(H.liste.map((h) => h.nom).sort()).toEqual(['Barnabé', 'Guilhem']);
  });

  it('réglages : relus depuis les données du monde, rayon borné, fichier relu à l’identique', () => {
    const H = new Habitants(monde(), { reglages: { version: 1, bourgs: [{ id: 'plateau', x: 20, z: -760, rayon: 500 }, { id: 'inconnu', x: 0, z: 0, rayon: 5 }] } });
    const p = H.bourg('plateau');
    expect([p.x, p.z, p.rayon]).toEqual([20, -760, RAYON.max]);
    expect(H.bourg('cote').rayon).toBe(BOURGS.find((b) => b.id === 'cote').rayon);
    const data = H.donnees();
    const D = new Habitants(monde(), { reglages: JSON.parse(JSON.stringify(data)) });
    expect(D.donnees()).toEqual(data);
  });
});
