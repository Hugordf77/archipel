import * as THREE from 'three';
import { U, HEURE } from '../../core/globals.js';

// reel : couleurs remplacées dans le seul rendu réaliste (air plus naturel : pêche et or plutôt que rose bonbon)
// force (17/12/2026, retour de l'utilisateur : « les lumières du soleil pas assez explicites tout au long de la
// journée ») : [soleil, ciel], facteurs de REALISTE.soleil et REALISTE.ciel à cette heure. Le soleil porte la couleur
// de l'heure (or le matin, blanc chaud à midi, ambre puis orange le soir) et le ciel reste bleu : c'est cet écart,
// autant que la force, qui fait lire la lumière et l'ombre
// Palettes clés (heures « canoniques » : lever 6.5, coucher 19.5).
// Les ombres sont toujours teintées (violet / bleu), jamais noires.
const KEYS = [
  {
    h: 0, name: 'nuit',
    skyTop: '#1c2654', skyHorizon: '#3e5592', sunGlow: '#6f7fc0', sun: '#93a8e2', skyAmb: '#4f62a2', groundAmb: '#2c2f5c',
    shadowTint: '#5254a0', fog: '#3a4d88', waterShallow: '#3d82a2', waterDeep: '#1b3668', sand: '#8e93b6',
    cloudLit: '#8290c8', cloudShade: '#3e4884', rim: '#a3b8ff', stars: 1, night: 1,
    gradeLow: '#d6dcff', gradeHigh: '#e6ecff', gradeLift: '#0a0e28', contrast: 1.12, sat: 1.0,
    reel: { fog: '#2f3f70' },
  },
  {
    h: 5.4, name: 'avant-aube',
    skyTop: '#2f3a78', skyHorizon: '#9c88ba', sunGlow: '#e8a0b4', sun: '#b9a8d8', skyAmb: '#7d7fbe', groundAmb: '#5a4f80',
    shadowTint: '#6a62aa', fog: '#8a82b4', waterShallow: '#6fa8c0', waterDeep: '#2f4f88', sand: '#c5b0b8',
    cloudLit: '#d8a8c4', cloudShade: '#6f6aa8', rim: '#f0b0c4', stars: 0.5, night: 0.75,
    gradeLow: '#dcd6ff', gradeHigh: '#ffe8f2', gradeLift: '#100e2c', contrast: 1.1, sat: 1.02,
  },
  {
    h: 6.6, name: 'aube',
    skyTop: '#93a6de', skyHorizon: '#ffc9cf', sunGlow: '#ffb39e', sun: '#ffe2d0', skyAmb: '#d4c8f0', groundAmb: '#f2c4c8',
    shadowTint: '#9a8ad0', fog: '#f6cad2', waterShallow: '#a2dad8', waterDeep: '#5c88c2', sand: '#f3d8c8',
    cloudLit: '#ffdade', cloudShade: '#b5a2d8', rim: '#ffd2b2', stars: 0, night: 0.12,
    reel: { skyTop: '#86a4d6', skyHorizon: '#f5d3bc', sunGlow: '#ffb27c', fog: '#e6cfc6', sun: '#ffc893', skyAmb: '#b4bce8' },
    force: [1.8, 0.95],
    gradeLow: '#e6dcff', gradeHigh: '#fff0f0', gradeLift: '#0d0a19', contrast: 1.14, sat: 1.06,
  },
  {
    h: 8.4, name: 'matin',
    skyTop: '#78bcec', skyHorizon: '#e0f2f2', sunGlow: '#fff0cc', sun: '#fff7ea', skyAmb: '#c0e0f2', groundAmb: '#e6dcc4',
    shadowTint: '#8286cc', fog: '#d9eff2', waterShallow: '#90e4d6', waterDeep: '#3f9cc6', sand: '#f4e2b6',
    cloudLit: '#ffffff', cloudShade: '#c5cbec', rim: '#fff2d2', stars: 0, night: 0,
    reel: { sun: '#ffe4b4', sunGlow: '#ffe6b0', skyAmb: '#acd0f4' },
    force: [1.5, 0.76],
    gradeLow: '#e6deff', gradeHigh: '#ffeee6', gradeLift: '#0a0816', contrast: 1.18, sat: 1.06,
  },
  {
    h: 12.5, name: 'midi doré',
    skyTop: '#62b4ec', skyHorizon: '#e6f4ec', sunGlow: '#fff1c2', sun: '#fff6e2', skyAmb: '#c6e4f0', groundAmb: '#efe0bc',
    shadowTint: '#8287d0', fog: '#ddf0ee', waterShallow: '#8ee9d6', waterDeep: '#38a0cc', sand: '#f5e2b4',
    cloudLit: '#fffdf4', cloudShade: '#c8cdee', rim: '#fff0c4', stars: 0, night: 0,
    reel: { sun: '#fff2d4', skyAmb: '#b2d8f6' },
    force: [1.35, 0.8],
    gradeLow: '#e6eaff', gradeHigh: '#fffcf2', gradeLift: '#080914', contrast: 1.24, sat: 1.08,
  },
  {
    h: 16.0, name: 'après-midi',
    skyTop: '#7ab7e6', skyHorizon: '#f3ecd2', sunGlow: '#ffe0a4', sun: '#ffe8ba', skyAmb: '#cddbe8', groundAmb: '#f0d9b0',
    shadowTint: '#837ac4', fog: '#ece8d4', waterShallow: '#92e0cc', waterDeep: '#3f94c4', sand: '#f4dfb0',
    cloudLit: '#fff4dc', cloudShade: '#c9c0e2', rim: '#ffdba2', stars: 0, night: 0,
    reel: { sun: '#ffd894', skyAmb: '#b0caee' },
    force: [1.6, 0.74],
    gradeLow: '#e8e2ff', gradeHigh: '#fff6e6', gradeLift: '#0a0815', contrast: 1.22, sat: 1.08,
  },
  {
    h: 18.2, name: 'heure dorée',
    skyTop: '#8a9fd8', skyHorizon: '#ffcf94', sunGlow: '#ffac6a', sun: '#ffd49e', skyAmb: '#e6bcc8', groundAmb: '#f6c496',
    shadowTint: '#9e82c8', fog: '#ffd0a2', waterShallow: '#a8d8c2', waterDeep: '#4a7fb8', sand: '#f6cfa0',
    cloudLit: '#ffcf9c', cloudShade: '#c290b6', rim: '#ffc27a', stars: 0, night: 0.05,
    reel: { skyTop: '#7f9fd6', sunGlow: '#ffa960', fog: '#f0cba4', sun: '#ffc27e', skyAmb: '#b2bae6', groundAmb: '#e6b48c' },
    force: [2.3, 0.72],
    gradeLow: '#d8d0ff', gradeHigh: '#ffe8c8', gradeLift: '#0e091a', contrast: 1.34, sat: 1.14,
  },
  {
    h: 19.4, name: 'crépuscule',
    skyTop: '#5a5ea8', skyHorizon: '#f5a490', sunGlow: '#ff907c', sun: '#f0a290', skyAmb: '#a88cba', groundAmb: '#b87a9c',
    shadowTint: '#6e5aa8', fog: '#d898a2', waterShallow: '#8fb4c6', waterDeep: '#3a5a98', sand: '#d9aaa6',
    cloudLit: '#ffaa96', cloudShade: '#8a6aaa', rim: '#ffa284', stars: 0.2, night: 0.4,
    reel: { skyTop: '#4d62a8', skyHorizon: '#ee9f78', sunGlow: '#ff8852', fog: '#c79a98', sun: '#ffa26e', skyAmb: '#9a9cd2' },
    force: [1.8, 1.05],
    gradeLow: '#d6caff', gradeHigh: '#ffe2da', gradeLift: '#0f0a1e', contrast: 1.24, sat: 1.08,
  },
  {
    h: 20.4, name: 'heure bleue',
    skyTop: '#2b3676', skyHorizon: '#6b76b2', sunGlow: '#8f86c8', sun: '#a0a8e0', skyAmb: '#5a64a8', groundAmb: '#3a3a72',
    shadowTint: '#5a5aa6', fog: '#5866a2', waterShallow: '#5090b2', waterDeep: '#23427c', sand: '#9ca0c2',
    cloudLit: '#9096ce', cloudShade: '#4a5092', rim: '#a8b6ff', stars: 0.7, night: 0.88,
    gradeLow: '#d2d8ff', gradeHigh: '#e8ecff', gradeLift: '#0e1433', contrast: 1.12, sat: 1.0,
  },
  { h: 21.6, ref: 0 },
  { h: 24, ref: 0 },
];

const COLOR_FIELDS = ['skyTop', 'skyHorizon', 'sunGlow', 'sun', 'skyAmb', 'groundAmb', 'shadowTint', 'fog', 'waterShallow', 'waterDeep', 'sand', 'cloudLit', 'cloudShade', 'rim'];
// Étalonnage par heure (composition, après la peinture) : gradeLow et gradeHigh multiplient les
// ombres et les hautes lumières, gradeLift est le plancher teinté (jamais de noir), contrast et sat
// agissent sur la luminance et la saturation. Matin rosé, midi franc, heure dorée contrastée, nuit
// bleue lisible.
const GRADE_FIELDS = ['gradeLow', 'gradeHigh', 'gradeLift'];
export const GRADE_KEYS = KEYS;

// Prépare les couleurs
const PREPARED = KEYS.map((k) => {
  const src = k.ref !== undefined ? KEYS[k.ref] : k;
  const out = { h: k.h, name: src.name, stars: src.stars, night: src.night, contrast: src.contrast, sat: src.sat, force: src.force || [1, 1] };
  for (const f of [...COLOR_FIELDS, ...GRADE_FIELDS]) out[f] = new THREE.Color(src[f]);
  out.reel = Object.fromEntries(COLOR_FIELDS.map((f) => [f, src.reel?.[f] ? new THREE.Color(src.reel[f]) : out[f]]));
  return out;
});

// Lever / coucher approximés selon la saison (latitude moyenne européenne)
export function sunTimes(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const doy = (date - start) / 86400000;
  const dayLength = 12 + 3.6 * Math.sin((2 * Math.PI * (doy - 80)) / 365);
  const noon = 13.4;
  return { rise: noon - dayLength / 2, set: noon + dayLength / 2 };
}

// Convertit l'heure réelle en heure canonique (lever 6.5, coucher 19.5)
export function canonicalHour(hour, date = new Date()) {
  const { rise, set } = sunTimes(date);
  if (hour >= rise && hour <= set) return 6.5 + ((hour - rise) / (set - rise)) * 13;
  let t = hour < rise ? hour + 24 : hour;
  const nightLen = rise + 24 - set;
  const c = 19.5 + ((t - set) / nightLen) * 11;
  return c >= 24 ? c - 24 : c;
}

const tmpColor = new THREE.Color();
const grey = new THREE.Color('#9aa6b8');
const MOON_SKY = new THREE.Vector3(-0.42, 0.13, -0.9).normalize();
const MOON_LIGHT = new THREE.Vector3(-0.35, 0.75, -0.55).normalize();

// trajectoire du soleil (espace ciel) pour une heure canonique : est → (haut, un peu vers le sud) → ouest
export function soleilDir(ch, out = new THREE.Vector3()) {
  const th = ((ch - 6.5) / 13) * Math.PI;
  return out.set(Math.cos(th), Math.sin(th) * 1.45, Math.sin(th) * 0.95).normalize();
}

// étoile du berger : sur la trajectoire du soleil, 1,8 h derrière lui le soir (devant lui le matin),
// visible quand le soleil est couché et qu'elle est au-dessus de l'horizon
const BERGER = new THREE.Vector3();
export function etoileDuBerger(ch, sunY) {
  soleilDir(ch >= 12 ? ch - 1.8 : ch + 1.8, BERGER);
  const w = THREE.MathUtils.smoothstep(-sunY, 0.02, 0.12) * THREE.MathUtils.smoothstep(BERGER.y, 0.0, 0.06);
  return { dir: BERGER, w };
}

export class DayCycle {
  constructor() {
    this.hour = 12;
    this.canon = 12;
    this.override = null; // heure forcée (réglages / ?t=)
    this.state = { name: '', night: 0 };
    const t = new URLSearchParams(location.search).get('t');
    if (t !== null && !Number.isNaN(parseFloat(t))) this.override = parseFloat(t);
  }

  currentHour() {
    if (this.override !== null) return this.override;
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }

  update(rain = 0) {
    this.hour = this.currentHour();
    const ch = this.override !== null ? this.override : canonicalHour(this.hour);
    this.canon = ch;
    let i = 0;
    while (i < PREPARED.length - 1 && PREPARED[i + 1].h <= ch) i++;
    const a = PREPARED[i];
    const b = PREPARED[Math.min(i + 1, PREPARED.length - 1)];
    const span = b.h - a.h || 1;
    let t = THREE.MathUtils.clamp((ch - a.h) / span, 0, 1);
    t = t * t * (3 - 2 * t);
    const [pa, pb] = U.uStyle.value > 0.5 ? [a.reel, b.reel] : [a, b];
    const mix = (field, uniform) => {
      tmpColor.copy(pa[field]).lerp(pb[field], t);
      if (rain > 0) tmpColor.lerp(grey, rain * 0.32);
      uniform.value.copy(tmpColor);
    };
    mix('skyTop', U.uSkyTop);
    mix('skyHorizon', U.uSkyHorizon);
    mix('sunGlow', U.uSunGlow);
    mix('sun', U.uSunColor);
    mix('skyAmb', U.uSkyAmbient);
    mix('groundAmb', U.uGroundAmbient);
    mix('shadowTint', U.uShadowTint);
    mix('fog', U.uFogColor);
    mix('waterShallow', U.uWaterShallow);
    mix('waterDeep', U.uWaterDeep);
    mix('sand', U.uSandColor);
    mix('cloudLit', U.uCloudLit);
    mix('cloudShade', U.uCloudShade);
    mix('rim', U.uRimColor);
    if (rain > 0) U.uSunColor.value.multiplyScalar(1 - rain * 0.18);
    for (const [f, u] of [['gradeLow', U.uGradeLow], ['gradeHigh', U.uGradeHigh], ['gradeLift', U.uGradeLift]]) {
      u.value.copy(a[f]).lerp(b[f], t);
    }
    // pluie : lumière plus plate
    U.uGradeCS.value.set(
      THREE.MathUtils.lerp(a.contrast, b.contrast, t) * (1 - rain * 0.08),
      THREE.MathUtils.lerp(a.sat, b.sat, t) * (1 - rain * 0.1),
    );
    U.uStars.value = THREE.MathUtils.lerp(a.stars, b.stars, t) * (1 - rain);
    const night = THREE.MathUtils.lerp(a.night, b.night, t);
    U.uNight.value = night;
    // pluie : le soleil perd sa force, le ciel couvert la reprend
    HEURE.soleil = THREE.MathUtils.lerp(a.force[0], b.force[0], t) * (1 - rain * 0.4);
    HEURE.ciel = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a.force[1], b.force[1], t), 1, rain);

    const sun = soleilDir(ch);
    U.uSunSkyDir.value.copy(sun);
    const berger = etoileDuBerger(ch, sun.y);
    U.uBerger.value.set(berger.dir.x, berger.dir.y, berger.dir.z, berger.w * (1 - rain));
    const dayAmt = THREE.MathUtils.smoothstep(sun.y, -0.06, 0.14);
    const light = new THREE.Vector3(sun.x, Math.max(sun.y, U.uStyle.value > 0.5 ? 0.22 : 0.34), sun.z).normalize();
    light.lerp(MOON_LIGHT, 1 - dayAmt).normalize();
    U.uSunDir.value.copy(light);
    U.uMoonDir.value.copy(MOON_SKY);
    this.state = { name: t < 0.5 ? a.name : b.name, night, hour: this.hour, canon: ch };
    return this.state;
  }
}
