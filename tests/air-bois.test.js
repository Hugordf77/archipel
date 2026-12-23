import { describe, it, expect } from 'vitest';
import { AirBois, AIR_U, brumeBois, boisAutour } from '../src/world/sapins/airBois.js';
import { PAN, chuteVue } from '../src/world/sapins/chute.js';
import { forceCascade, tambour } from '../src/audio/foret.js';

describe('air du bois', () => {
  it('brume pleine le matin, légère à midi, revient le soir', () => {
    expect(brumeBois(7.5)).toBe(1);
    expect(brumeBois(12.5)).toBe(0.22);
    expect(brumeBois(19.5)).toBeCloseTo(0.6);
    for (let h = 0; h < 24; h += 0.05) expect(Math.abs(brumeBois(h) - brumeBois((h + 0.05) % 24))).toBeLessThan(0.05);
  });
  it('muet tant que le relief manque et loin du bois', () => {
    const a = new AirBois();
    expect(a.relever(() => NaN)).toBe(0);
    expect([a.pret, AIR_U.uBoisAir.value.y]).toEqual([false, 0]);
    expect(a.relever(() => 20, 1e5)).toBeGreaterThan(5000);
    expect(a.reste).toBe(0);
    a.reposer([0, 200, 10, 210]);
    expect(a.reste).toBeGreaterThan(8);
    expect(a.reste).toBeLessThan(60);
    a.relever(() => 21, 1e5);
    expect(a.reste).toBe(0);
    a.update({ x: 45, z: 255 }, 7.5);
    expect(AIR_U.uBoisAir.value.toArray()).toEqual([1, 1, 1]);
    a.update({ x: 600, z: 255 }, 7.5);
    expect(AIR_U.uBoisAir.value.toArray()).toEqual([0, 0, 0]);
  });
  it('le bois s’entend dedans, pas au loin', () => {
    for (const [x, z] of [[38, 254], [-70, 215], [186, 196]]) expect(boisAutour(x, z)).toBeGreaterThan(0.7);
    expect(boisAutour(0, 0)).toBe(0);
  });
});

describe('cascade et pic', () => {
  it('la chute tombe vraiment, et son bruit décroît jusqu’au silence', () => {
    expect(PAN.length).toBeGreaterThan(5);
    expect(Math.max(...PAN.map((p) => p[2])) - Math.min(...PAN.map((p) => p[2]))).toBeGreaterThan(50);
    const f = [0, 20, 60, 150, 259].map(forceCascade);
    expect(f).toEqual([...f].sort((a, b) => b - a));
    expect(forceCascade(260)).toBe(0);
    expect(chuteVue({ x: 81, y: 30, z: 290 }).d).toBeLessThan(15);
  });
  it('les frappes du pic accélèrent', () => {
    const t = tambour(16);
    for (let i = 2; i < t.length; i++) expect(t[i] - t[i - 1]).toBeLessThan(t[i - 1] - t[i - 2]);
    expect(t[15] - t[14]).toBeGreaterThan(0.02);
  });
});
