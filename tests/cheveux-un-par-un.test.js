// Cheveux un par un du modèle renforcé (semisModele.js, filaments.js) : plantés sur les mèches, immobiles au calme, chacun
// à son retard quand les mèches bougent
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { semerModele } from '../src/entities/character/semisModele.js';
import { Filaments, FILS, alea } from '../src/entities/character/filaments.js';
import { versTete } from '../src/entities/character/persoModele.js';
import { NOEUDS } from '../src/entities/character/mechesSim.js';
import { GABARIT, B } from '../src/models/personnage/commun.js';
import { lirePerso } from './helpers/perso.js';

const { modele } = lirePerso();
const piece = modele.niveaux[0].get('Cheveux');
const noeuds = modele.meches.map((m) => versTete(m.axe).pos);
const meches = noeuds.map((p, i) => {
  const c = new THREE.CatmullRomCurve3(Array.from({ length: NOEUDS }, (_, k) => new THREE.Vector3().fromArray(p, k * 3)));
  return { i, courbe(t, P, T) { c.getPoint(Math.min(1, t), P); c.getTangent(Math.min(1, t), T); if (t > 1) P.addScaledVector(T, (t - 1) * c.getLength()); } };
});
const pos = versTete(piece.pos).pos;
const tete = new THREE.Vector3(...versTete([0, GABARIT.HC, -0.02]).pos);
const semer = () => semerModele(meches, { ...piece, pos }, tete, alea(51));
const S = semer();

describe('cheveux un par un', () => {
  it('plante des milliers de cheveux et un duvet, les mêmes à chaque fois, sur toutes les mèches', () => {
    expect(S.cheveux.length).toBeGreaterThan(8000);
    expect(S.cheveux.length).toBeLessThan(10000);
    expect(S.duvet.length).toBeGreaterThan(700);
    expect(new Set(S.cheveux.map((f) => f.guide)).size).toBe(meches.length);
    expect(semer().cheveux[1234].p[2].toArray()).toEqual(S.cheveux[1234].p[2].toArray());
  });

  it('garde la coupe : aucun cheveu à plus de 1,5 cm de la boîte des mèches, 4 cm pour le duvet', () => {
    const boite = new THREE.Box3().setFromArray(pos);
    for (const [liste, marge] of [[S.cheveux, 0.015], [S.duvet, 0.04]]) {
      const large = boite.clone().expandByScalar(marge);
      for (const f of liste) for (const p of f.p) expect(Number.isFinite(p.x) && large.containsPoint(p)).toBe(true);
    }
  });

  it('au calme rien ne bouge ; une mèche poussée entraîne ses cheveux, les plus lents en retard, puis tous la rejoignent', () => {
    const repos = noeuds.flatMap((p) => [...p]);
    const os = Array.from({ length: 30 }, () => new THREE.Bone());
    const ch = { bones: os, mat: { uniforms: { uCapC: { value: new THREE.Vector3() }, uCapR: { value: new THREE.Vector3() } } } };
    const F = new Filaments(ch, { cheveux: S.cheveux.slice(0, 50), duvet: S.duvet.slice(0, 20), r: alea(1), teinte: () => [0.4, 0.2, 0.1], rangs: noeuds.map((_, j) => j), nb: noeuds.length, repos });
    expect(os[B.HEAD].children).toContain(F.mesh);
    const lire = (col) => F.guides[(NOEUDS * 3 * 3 + col + NOEUDS - 1) * 4]; // pointe de la mèche 3, en x
    const p = Float32Array.from(repos);
    F.update(p, 0, 1 / 60);
    expect(lire(NOEUDS * 2)).toBeCloseTo(lire(0), 6);
    p[(3 * NOEUDS + NOEUDS - 1) * 3] += 0.05;
    F.update(p, 5, 1 / 60);
    expect(lire(NOEUDS) - lire(0)).toBeCloseTo(0.05, 5);
    expect(lire(NOEUDS * 2) - lire(0)).toBeLessThan(0.02);
    for (let i = 0; i < 90; i++) F.update(p, 5, 1 / 60);
    expect(lire(NOEUDS * 2) - lire(0)).toBeCloseTo(0.05, 3);
    F.dispose();
    expect(os[B.HEAD].children.length).toBe(0);
  });

  it('de loin, bien moins de cheveux, plus larges, et plus de duvet', () => {
    const a = (d) => Math.max(FILS.mini, 9000 * Math.min(1, (FILS.pres / d) ** 1.4));
    expect(a(1)).toBe(9000);
    expect(a(5)).toBeLessThan(1500);
    expect(FILS.duvetLoin).toBeLessThan(20);
  });
});
