import { describe, it, expect } from 'vitest';
import { lireCran, bornerImages, APPAREIL } from '../src/core/appareil.js';
import { migrate } from '../src/core/state.js';

const THOR = 'Mozilla/5.0 (Linux; Android 13; AYN Thor; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36';

describe('appareil : cran d’allègement', () => {
  it('Android part au cran 1, l’ordinateur à 0', () => {
    expect(lireCran('', THOR)).toBe(1);
    expect(lireCran('', MAC)).toBe(0);
  });
  it('?leger= l’emporte, une valeur fausse est ignorée', () => {
    expect(lireCran('?leger=3', THOR)).toBe(3);
    expect(lireCran('?leger=2', MAC)).toBe(2);
    expect(lireCran('?leger=9', THOR)).toBe(1);
    expect(lireCran('?leger=', MAC)).toBe(0);
  });
  it('sur l’ordinateur, rien ne change', () => {
    const r = { capabilities: { maxTextureSize: 16384 } };
    bornerImages(r);
    expect(r.capabilities.maxTextureSize).toBe(16384);
    expect(APPAREIL.pixels).toBe(1);
    expect(migrate(null).settings.quality).toBe('medium');
  });
});
