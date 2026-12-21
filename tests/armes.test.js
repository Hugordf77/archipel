// Roulette d'armes : catalogue, case visée par une direction, choix gardé dans la sauvegarde.
import { describe, it, expect } from 'vitest';
import { ARMES, CASES, ARME_PAR_DEFAUT, arme, armeEnCase, armeCombat, caseVisee, modelePorte, rangementDos, PORTEES_MAX } from '../src/gameplay/armes.js';
import { existsSync, readFileSync } from 'node:fs';
import { ICONES_ARMES, IMAGES_ARMES } from '../src/ui/rouletteArmes.js';
import { migrate, createDefaultState } from '../src/core/state.js';
import * as THREE from 'three';
import { MAIN_ARMES } from '../src/entities/character/Character.js';
import { EPEE } from '../src/entities/character/epeeModele.js';

describe("catalogue d'armes", () => {
  it("garde l'épée par défaut, chaque arme dans sa case et avec son icône", () => {
    expect(ARME_PAR_DEFAUT).toBe('epee');
    expect(armeEnCase(0).id).toBe('epee');
    const cases = new Set(ARMES.map((a) => a.case));
    expect(cases.size).toBe(ARMES.length);
    for (const a of ARMES) {
      expect(a.case).toBeGreaterThanOrEqual(0);
      expect(a.case).toBeLessThan(CASES);
      expect(ICONES_ARMES[a.id], a.id).toBeTruthy();
    }
  });
  it("montre la vraie épée, détourée, dans la roulette", () => {
    for (const id of ['epee', 'hache', 'bouclier']) {
      expect(IMAGES_ARMES[id]).toMatch(new RegExp(`textures/interface/arme-${id}\\.png$`));
      expect(existsSync(new URL(`../public/textures/interface/arme-${id}.png`, import.meta.url))).toBe(true);
    }
    expect(existsSync(new URL('../public/modeles/hache.glb', import.meta.url))).toBe(true);
  });
  it('ne laisse frapper que les armes de combat ; une arme inconnue redevient l’épée', () => {
    expect(armeCombat('epee')).toBe(true);
    expect(armeCombat('mains')).toBe(false);
    expect(armeCombat(undefined)).toBe(true);
    expect(arme('arc-disparu').id).toBe('epee');
    expect(armeCombat('hache')).toBe(true);
  });
  it("porte le bon modèle : la hache, sinon l'épée (même sans arme de combat)", () => {
    expect(modelePorte('hache')).toBe('hache');
    expect(modelePorte('bouclier')).toBe('bouclier');
    expect(modelePorte('epee')).toBe('epee');
    expect(modelePorte('mains')).toBe('epee');
    expect(modelePorte('inconnue')).toBe('epee');
  });
  it('laisse des cases libres pour les armes à venir', () => {
    expect(armeEnCase(1)).toBeNull();
    expect(ARMES.length).toBeLessThan(CASES);
  });
});

describe('bouclier de chêne', () => {
  it('porte ses textures cuites (couleur, relief, masques) et tient son budget', () => {
    const f = readFileSync(new URL('../public/modeles/bouclier.glb', import.meta.url));
    const j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString());
    expect(j.materials.length).toBe(1);
    const m = j.materials[0];
    expect(m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture && m.normalTexture).toBeTruthy();
    const triangles = j.meshes.flatMap((x) => x.primitives).reduce((a, p) => a + j.accessors[p.indices].count / 3, 0);
    expect(triangles).toBeLessThanOrEqual(10000); // l'épée en a 11 749 ; l'écorce sculptée en prend 7 200
    expect(f.length).toBeLessThan(2.7e6);
  });
  it('se tient face en avant, la poignée dans le poing', () => {
    const { rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0 } = MAIN_ARMES.bouclier;
    // la face du modèle regarde vers −Z ; en main, l'avant est −Y (sens de la lame)
    const face = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(rx, ry, rz));
    expect(face.y).toBeLessThan(-0.99);
    // le poing est à EPEE.prise au-dessus de l'origine du groupe : juste derrière le bois, à portée de la poignée (24 cm)
    expect(EPEE.prise - y).toBeGreaterThan(0.02);
    expect(EPEE.prise - y).toBeLessThan(0.08);
    expect(Math.hypot(x, z)).toBeLessThan(0.1);
  });
});

describe('armes sur le dos', () => {
  it('garde chaque arme à sa place sur le dos, trois au plus', () => {
    // chaque arme garde sa place, quelle que soit l'arme tenue
    const p = ['epee', 'hache', 'bouclier'];
    expect(rangementDos('hache')).toEqual({ actif: 'hache', portees: p });
    expect(rangementDos('bouclier')).toEqual({ actif: 'bouclier', portees: p });
    expect(rangementDos('mains')).toEqual({ actif: 'epee', portees: p });
    const r = rangementDos('epee', ['epee', 'hache', 'lance', 'arc', 'hache']);
    expect(PORTEES_MAX).toBe(3);
    expect(r.portees).toEqual(['epee', 'hache', 'lance']);
  });
});

describe('case visée', () => {
  it('suit la direction : haut 0, droite 2, bas 4, gauche 6, diagonales entre', () => {
    expect(caseVisee(0, -1)).toBe(0);
    expect(caseVisee(1, -1)).toBe(1);
    expect(caseVisee(1, 0)).toBe(2);
    expect(caseVisee(0, 1)).toBe(4);
    expect(caseVisee(-1, 0)).toBe(6);
    expect(caseVisee(-1, -1)).toBe(7);
    expect(caseVisee(-0.2, -1)).toBe(0);
  });
  it('ne choisit rien au centre', () => {
    expect(caseVisee(0.1, 0.1)).toBeNull();
    expect(caseVisee(0, 0)).toBeNull();
  });
});

describe('sauvegarde', () => {
  it("une partie neuve tient l'épée, une ancienne aussi, un choix est gardé", () => {
    expect(createDefaultState().player.arme).toBe('epee');
    expect(migrate({ player: { name: 'X', x: 1, z: 2 } }).player.arme).toBe('epee');
    expect(migrate({ player: { name: 'X', x: 1, z: 2, arme: 'mains' } }).player.arme).toBe('mains');
  });
});
