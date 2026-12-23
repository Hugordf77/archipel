// Sons du bois de sapins (23/12/2026), tous synthétisés : souffle du vent dans les aiguilles, pic au loin le jour, chouette
// la nuit, et la cascade, qu'on entend venir selon la distance et le côté. info.bois : 0 dehors, 1 au cœur ;
// info.cascade : { d (m), cote (-1 gauche, 1 droite) }.
const rand = (a, b) => a + Math.random() * (b - a);

// force de la cascade : pleine au pied, moitié à 32 m, plus rien à 260 m
export const forceCascade = (d) => (d >= 260 ? 0 : (1 / (1 + (d / 32) ** 2)) * (1 - d / 260));
// frappes d'un pic : elles accélèrent et s'éteignent (retards en secondes)
export const tambour = (n) => Array.from({ length: n }, (_, i) => i * 0.062 - i * i * 0.0011);

export class SonsForet {
  constructor(moteur) {
    this.m = moteur;
    this.pic = rand(6, 14);
    this.chouette = rand(5, 12);
    const c = moteur.ctx;
    const voie = (bruit, type, freq, q) => {
      const f = Object.assign(c.createBiquadFilter(), { type });
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      moteur.loop(moteur.noise[bruit]).connect(f).connect(g).connect(p).connect(moteur.bus.ambience);
      return { f, g, p };
    };
    this.vent = [voie('pink', 'bandpass', 1500, 0.5), voie('white', 'bandpass', 3600, 0.7)];
    this.chute = [voie('brown', 'lowpass', 420, 0.4), voie('pink', 'bandpass', 1300, 0.35)];
  }

  update(dt, I) {
    const t = this.m.ctx.currentTime;
    const bois = I.bois || 0;
    // rafales : deux lentes, une plus vive, jamais au même moment à gauche et à droite
    const r = (k) => 0.5 + 0.28 * Math.sin(t * 0.23 + k) + 0.22 * Math.sin(t * 0.61 + 2.1 * k) * Math.sin(t * 0.17);
    this.vent.forEach((v, i) => {
      const f = r(i * 1.9);
      v.g.gain.setTargetAtTime(bois * [0.17, 0.034][i] * (0.35 + 1.1 * f * f) * (0.7 + 0.6 * (I.wind || 0)), t, 0.4);
      v.f.frequency.setTargetAtTime([1100, 3000][i] * (0.8 + 0.6 * f), t, 0.5);
      if (v.p.pan) v.p.pan.setTargetAtTime((i ? 0.35 : -0.35) * Math.sin(t * 0.11 + i), t, 0.5);
    });
    const k = forceCascade(I.cascade?.d ?? 999);
    this.chute.forEach((v, i) => {
      // de loin, seul le grave passe
      v.g.gain.setTargetAtTime(i ? 0.3 * k * k : 0.42 * k, t, 0.35);
      if (v.p.pan) v.p.pan.setTargetAtTime((I.cascade?.cote || 0) * 0.65 * (1 - k * 0.6), t, 0.2);
    });
    if (bois < 0.25 || I.rain > 0.5) return;
    const nuit = I.night || 0;
    this.pic -= dt;
    if (this.pic <= 0) {
      this.pic = rand(14, 34);
      if (nuit < 0.3) this.frapper();
    }
    this.chouette -= dt;
    if (this.chouette <= 0) {
      this.chouette = rand(13, 30);
      if (nuit > 0.6) this.hululer();
    }
  }

  frapper() {
    const m = this.m;
    const t0 = m.ctx.currentTime + 0.05;
    const pan = rand(-0.8, 0.8);
    const bois = rand(820, 1150); // la branche sèche qu'il a choisie
    const n = 11 + Math.floor(Math.random() * 6);
    tambour(n).forEach((d, i) => {
      const v = 0.05 * Math.sin(Math.PI * (0.25 + (0.7 * i) / n));
      m.tone(bois * rand(0.98, 1.02), { type: 'triangle', t0: t0 + d, peak: v, attack: 0.002, decay: 0.045, glide: bois * 0.8, dest: m.bus.nature, send: 0.9, pan });
      m.noiseBurst({ t0: t0 + d, freq: bois * 1.9, q: 3, peak: v * 0.7, attack: 0.001, decay: 0.02, dest: m.bus.nature, pan });
    });
  }

  // hulotte : un « hou » long, un silence, un court, puis un dernier qui tremble
  hululer() {
    const m = this.m;
    const c = m.ctx;
    const t0 = c.currentTime + 0.05;
    const f0 = rand(640, 760);
    const pan = rand(-0.8, 0.8);
    for (const [d, duree, tremble] of [[0, 0.75, 0], [2.3, 0.16, 0], [2.75, 1.5, 1]]) {
      const o = c.createOscillator();
      const g = c.createGain();
      const s = t0 + d;
      o.frequency.setValueAtTime(f0 * 0.94, s);
      o.frequency.linearRampToValueAtTime(f0 * 1.04, s + duree * 0.35);
      o.frequency.linearRampToValueAtTime(f0 * 0.9, s + duree);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.04, s + Math.min(0.12, duree * 0.4));
      g.gain.linearRampToValueAtTime(0.0001, s + duree);
      let sortie = o.connect(g);
      if (tremble) {
        const lfo = c.createOscillator();
        const a = c.createGain();
        const trem = c.createGain();
        lfo.frequency.value = 13;
        a.gain.value = 0.42;
        trem.gain.value = 0.58;
        lfo.connect(a).connect(trem.gain);
        lfo.start(s);
        lfo.stop(s + duree + 0.05);
        sortie = sortie.connect(trem);
      }
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = pan;
        sortie = sortie.connect(p);
      }
      sortie.connect(m.bus.nature);
      const loin = c.createGain();
      loin.gain.value = 1.1;
      sortie.connect(loin).connect(m.sendFx);
      o.start(s);
      o.stop(s + duree + 0.05);
    }
  }
}
