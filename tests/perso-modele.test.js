// Modèle renforcé du joueur (public/modeles/perso.glb et perso_loin.glb ; persoModele.js, chevelureModele.js,
// pansModele.js) : budgets validés, habillage complet sur le squelette, coupe et pans immobiles au repos.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';
import { lirePerso } from './helpers/perso.js';
import { buildAvatarGeometry } from '../src/models/personnage/index.js';
import { defaultAvatar, piecesOf } from '../src/entities/character/avatar.js';
import { corpsModele, teteModele, teinteModele } from '../src/entities/character/persoModele.js';
import { CheveuxModele } from '../src/entities/character/chevelureModele.js';
import { PansModele } from '../src/entities/character/pansModele.js';
import { VisageMobile } from '../src/entities/character/visageMobile.js';
import { NOEUDS } from '../src/entities/character/mechesSim.js';

installCanvasStub();
const { modele, octets } = lirePerso();
const pieces = (av) => buildAvatarGeometry(av, true).userData.pieces;
const defauts = new Map(pieces(defaultAvatar()).map((q) => [q.nom, q]));
const tri = (g) => g.index.count / 3;
const faux = { bones: [], root: new THREE.Object3D() };
const coupe = (chapeau = null) => new CheveuxModele(faux, modele, { couleur: '#6f3b29', defaut: '#6f3b29', chapeau });

function verifie(g, nom) {
  const { position, normal, skinWeight, skinIndex } = g.attributes;
  for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite), nom).toBe(true);
  expect(g.index.array.reduce((a, b) => Math.max(a, b), 0), `${nom} : indices`).toBeLessThan(position.count);
  expect(normal.count).toBe(position.count);
  let pire = 0;
  for (let i = 0; skinWeight && i < skinWeight.count; i++) pire = Math.max(pire, Math.abs(skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i) - 1));
  expect(pire, `${nom} : poids`).toBeLessThan(1e-3);
  return skinIndex;
}

describe('modèle renforcé du joueur', () => {
  it('tient les budgets : 60 000 triangles de près (visage mobile compris), 15 000 de loin, 6 Mo', () => {
    const tete = [0, 1].map((n) => teteModele(modele, n));
    const visage = new VisageMobile(tete[0]);
    const compte = () => {
      let t = 0;
      visage.group.traverseVisible((o) => { if (o.isMesh) t += (o.geometry.index ?? o.geometry.attributes.position).count / 3; });
      return t;
    };
    const coiffe = coupe();
    const pans = new PansModele(modele, '#4f9c82', '#4f9c82');
    const total = [0, 1].map((n) => {
      visage.finesse(n);
      return tri(corpsModele(modele, pieces(defaultAvatar()), defauts, n)) + tri(tete[n]) + tri(coiffe.geometries[n]) + tri(pans.geometries[n]) + compte();
    });
    console.log(`triangles : ${total.join(' de près, ')} de loin ; ${(octets / 1e6).toFixed(2)} Mo`);
    expect(total[0]).toBeLessThanOrEqual(60000);
    expect(total[1]).toBeLessThanOrEqual(15000);
    expect(octets).toBeLessThan(6e6);
  });

  it('habille le squelette dans toutes les tenues du miroir, aux deux finesses', () => {
    for (const [champ, vide] of [['top', false], ['bottom', false], ['shoes', false], ['head', true], ['accessory', true], ['back', true]]) {
      for (const p of [...piecesOf(champ), ...(vide ? [null] : [])]) {
        const liste = pieces({ ...defaultAvatar(), [champ]: p });
        for (const n of [0, 1]) verifie(corpsModele(modele, liste, defauts, n), `${champ} ${p} (${n})`);
      }
    }
  });

  it('coupe : immobile au repos, une mèche poussée bouge au bout et pas à la racine', () => {
    for (const chapeau of [null, 'bob', 'casquette']) {
      const c = coupe(chapeau);
      for (const g of c.geometries) verifie(g, 'coupe');
      c.poser();
      const M = c.matrices.boneMatrices;
      const unite = new THREE.Matrix4().elements;
      expect(M.reduce((d, v, i) => Math.max(d, Math.abs(v - unite[i % 16])), 0)).toBeLessThan(1e-5);
      const j = c.meches.findIndex((m) => m.guide === 0);
      for (let k = 0; k < NOEUDS; k++) c.sim.p[k * 3] += 0.02 * (k / (NOEUDS - 1)) ** 2;
      c.poser();
      const place = (r) => new THREE.Vector3().fromArray(c.centre, (j * 9 + r) * 3).applyMatrix4(new THREE.Matrix4().fromArray(M, (j * 9 + r) * 16)).x - c.centre[(j * 9 + r) * 3];
      expect(Math.abs(place(0))).toBeLessThan(1e-5);
      expect(place(8)).toBeCloseTo(0.02 * c.meches[j].part, 4);
    }
  });

  it('pans d’écharpe : la trame de repos rend la sculpture', () => {
    const p = new PansModele(modele, '#4f9c82', '#4f9c82');
    for (const g of p.geometries) verifie(g, 'pans');
    modele.pans.forEach((trame, g) => p.poser(g, trame));
    const unite = new THREE.Matrix4().elements;
    expect(p.matrices.boneMatrices.reduce((d, v, i) => Math.max(d, Math.abs(v - unite[i % 16])), 0)).toBeLessThan(1e-4);
  });

  it('teintes : celle de Blender pour le look par défaut, décalée pour une autre couleur', () => {
    expect(teinteModele('#805030', '#112233', '#112233').getHexString()).toBe('805030');
    const clair = teinteModele('#805030', '#808080', '#404040');
    expect(clair.r).toBeGreaterThan(teinteModele('#805030', '#404040', '#404040').r);
  });

  it('mèches : aucun triangle ne relie deux mèches (il s’étirerait dès qu’elles bougent)', () => {
    modele.niveaux.forEach((p, n) => {
      const { meche, idx } = p.get('Cheveux');
      let ponts = 0;
      for (let i = 0; i < idx.length; i += 3) if (new Set([0, 1, 2].map((k) => Math.round(meche[idx[i + k] * 2]))).size > 1) ponts++;
      expect(ponts, `finesse ${n}`).toBe(0);
    });
  });
});
