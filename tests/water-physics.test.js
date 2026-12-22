import { describe, expect, it } from 'vitest';
import { WATER_PHYSICS, waterSurfaceAt, waveHeightAt } from '../src/world/env/water.js';
import { U } from '../src/core/globals.js';
import { setWaterProvider } from '../src/world/navigation.js';

describe('physique déterministe de l’eau', () => {
  it('retourne la même vague pour une position, un temps et un vent donnés', () => {
    const a = waveHeightAt(42.5, -18.2, 8, 12, 0.8, 0.6, 1.4, 0.4);
    const b = waveHeightAt(42.5, -18.2, 8, 12, 0.8, 0.6, 1.4, 0.4);
    expect(a).toBe(b);
    expect(Number.isFinite(a)).toBe(true);
  });

  it('atténue la houle à l’approche du rivage', () => {
    const shallow = waveHeightAt(31, 0, 0.2, 8, 1, 0, 1, 0.4);
    const deep = waveHeightAt(31, 0, 12, 8, 1, 0, 1, 0.4);
    expect(Math.abs(shallow)).toBeLessThanOrEqual(Math.abs(deep));
  });

  it('échantillonne les mêmes coordonnées et le même temps à 30, 60 et 120 Hz', () => {
    const samples = [30, 60, 120].map((fps) => {
      const dt = 1 / fps;
      let time = 0;
      for (let i = 0; i < fps * 2; i++) time += dt;
      // au même instant (2 s), quel que soit le nombre d'images pour y arriver
      return waveHeightAt(18, -74, 10, time, 0.7, 0.4, 1.2, 0.38);
    });
    expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(1e-6);
  });

  it('garde l’eau douce à son niveau, sans houle, et partage le temps shader', () => {
    const before = U.uTime.value;
    U.uTime.value = 4;
    // une rivière à 12 m d'altitude, puis la mer au même endroit
    setWaterProvider(() => 12);
    const riviere = waterSurfaceAt(-2, -7);
    setWaterProvider(null);
    expect(Math.abs(riviere - 12)).toBeLessThan(0.05);
    expect(Math.abs(waterSurfaceAt(-2, -7))).toBeLessThan(2);
    expect(WATER_PHYSICS.stormWaveAmplitude).toBeGreaterThan(WATER_PHYSICS.calmWaveAmplitude);
    U.uTime.value = before;
  });
});
