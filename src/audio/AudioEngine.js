// Moteur audio Web Audio : ambiance et effets procéduraux, musique et certains sons en fichiers :
//   ambiance  : vagues, vent, cascade
//   nature    : oiseaux le jour, mouettes, grillons la nuit
//   météo     : pluie
//   effets    : « pop », coquillages, carillons, pas, arrosoir
//   musique   : piano, violon et cordes selon le moment (musique.js ; boîte à musique de secours si aucun fichier
//               n'est lisible) ; sur l'écran-titre, son propre morceau (à défaut, le thème de pianoTitre.js), la musique du jeu attend
// Chaque canal a son propre volume, plus un volume général.
import { MusiqueJeu } from './musique.js';
import { PianoTitre } from './pianoTitre.js';
import { COUPS_LAME, sonLame } from './sonLame.js';
import { sonSifflet } from './sonSifflet.js';
import { CRIS, CRIS_DU_COUP, crieEffort } from './voixEffort.js';
import { VOIX_PLACE, ecouteVoix } from './voixPlace.js';
import { SonsForet } from './foret.js';

// chocs enregistrés dans audio/buffle/chocs.m4a : [début, durée] (s)
const CHOCS = { coup1: [0.05, 0.9075], coup2: [1.0797, 0.8728], casse: [2.0725, 1.1872], mur: [3.3797, 1.32] };

export const CHANNELS = ['master', 'ambience', 'nature', 'weather', 'sfx', 'music'];
export const CHANNEL_LABELS = {
  master: 'Général',
  ambience: 'Vagues & vent',
  nature: 'Oiseaux & grillons',
  weather: 'Pluie',
  sfx: 'Effets',
  music: 'Musique',
};

// mixage des coups d'épée (mixCombat) : la voix devant, la lame en air autour d'elle
const NIVEAU_LAME = 0.3;
const NIVEAU_VOIX = 0.5;
const NIVEAU_PAROLE = 2.3; // répliques de l'enfant (public/audio/voix), à pleine voix tout près de lui
const ECHO_PAROLE = 0.55; // réponse du lieu à ces répliques (parts : VOIX_PLACE)
const PENTA = [0, 2, 4, 7, 9]; // gamme pentatonique majeure
const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);

export class AudioEngine {
  constructor(volumes) {
    this.volumes = { ...volumes };
    this.ctx = null;
    this.muted = false;
    this.info = { coast: 0.5, night: 0, rain: 0, wind: 0.5, focus: false };
    this.timers = { bird: 2, gull: 12, cricket: 1, note: 1, pad: 2, drop: 0, step: 0 };
    this.wavePhase = 0;
    this.waveCrash = 0;
    this.grassFootstepBuffer = null;
    this.grassFootstepLoading = false;
    this.musique = null; // MusiqueJeu, dès que le son est permis
    this.jumpBuffer = null;
    this.jumpSoundLoading = false;
    this.priseLame = 0;
    // écran-titre : la musique du jeu attend la fin du titre (libererMusique), le thème joue
    this.musiqueRetenue = false;
    this.fonduMusique = 0;
    this.theme = null;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  // Doit être appelé depuis un geste utilisateur (politique d'autoplay)
  resume() {
    if (!this.ctx) this.init();
    // Safari a aussi l'état « interrupted » (onglet quitté, autre application) : tout ce qui ne joue pas est relancé
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume()?.catch?.(() => {});
    this.musique?.reprendre();
  }

  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(c.destination);
    this.out = c.createGain();
    this.out.connect(comp);
    this.bus = {};
    // tout sauf les effets passe par le fond, qui s'efface quand l'enfant parle (parler)
    this.fond = c.createGain();
    this.fond.connect(this.out);
    for (const ch of CHANNELS) {
      if (ch === 'master') continue;
      const g = c.createGain();
      g.connect(ch === 'sfx' ? this.out : this.fond);
      this.bus[ch] = g;
    }
    // réverbération douce partagée
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.6, 2.4);
    this.reverbOut = c.createGain();
    this.reverbOut.gain.value = 0.35;
    this.reverb.connect(this.reverbOut);
    this.reverbOut.connect(this.out);
    this.sendFx = c.createGain();
    this.sendFx.gain.value = 0.5;
    this.sendFx.connect(this.reverb);

    // bruits en boucle
    this.noise = { white: this.makeNoise('white'), pink: this.makeNoise('pink'), brown: this.makeNoise('brown') };
    this.buildAmbience();
    this.applyVolumes();
    this.loadGrassFootstep();
    this.musique = new MusiqueJeu(c, this.bus.music, { base: `${import.meta.env.BASE_URL}audio/musique/` });
    this.loadJumpSound();
    Object.keys(CRIS).forEach((nom, i) => [1, 2].forEach((g) => setTimeout(() => this.cri(nom, g), 4000 + (i * 2 + g) * 120)));
    // sons de l'épée prêts avant le premier coup, un par un pour ne pas retenir l'image
    for (let i = 0; i < 20; i++) setTimeout(() => this.priseDe(1 + (i % 5), Math.floor(i / 5)), 1500 + i * 120);
    [0.7, 0.2, 0.3].forEach((d, i) => [0, 1].forEach((k) => setTimeout(() => this.priseSifflet(d, k), 7000 + (i * 2 + k) * 150)));
  }

  async loadJumpSound() {
    if (!this.ctx || this.jumpBuffer || this.jumpSoundLoading) return;
    const ctx = this.ctx;
    this.jumpSoundLoading = true;
    try {
      const response = await fetch('/audio/jump.m4a');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const encoded = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(encoded);
      if (this.ctx === ctx) this.jumpBuffer = decoded;
    } catch (error) {
      console.warn('Son de saut indisponible ; utilisation du son synthétique de secours.', error);
    } finally {
      this.jumpSoundLoading = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Écran-titre : la musique du jeu attend, le morceau du titre joue en boucle ; illisible, le thème au piano le remplace
  retenirMusique() {
    this.musiqueRetenue = true;
  }

  jouerTheme() {
    if (!this.ctx) this.init();
    if (!this.ctx || this.theme || this.musique.moment === 'titre') return;
    this.musique.jouerTitre(() => {
      this.theme = new PianoTitre(this);
      this.theme.demarrer();
    });
  }

  arreterTheme(fondu = 2.5) {
    if (this.musique?.moment === 'titre') this.musique.taire(fondu);
    this.theme?.arreter(fondu);
    this.theme = null;
  }

  // fin du titre : la musique du jeu entre en fondu (s)
  libererMusique(fondu = 4) {
    this.musiqueRetenue = false;
    this.fonduMusique = fondu;
  }

  async loadGrassFootstep() {
    if (!this.ctx || this.grassFootstepBuffer || this.grassFootstepLoading) return;
    const ctx = this.ctx;
    this.grassFootstepLoading = true;
    try {
      const response = await fetch('/audio/walking-grass.mp3');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const encoded = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(encoded);
      if (this.ctx === ctx) this.grassFootstepBuffer = decoded;
    } catch (error) {
      // Le pas synthétique reste disponible si le fichier manque ou si le navigateur ne le décode pas.
      console.warn('Son de pas dans l’herbe indisponible ; utilisation du son de secours.', error);
    } finally {
      this.grassFootstepLoading = false;
    }
  }

  makeNoise(kind, seconds = 4) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else {
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        }
      }
    }
    return buf;
  }

  makeImpulse(seconds, decay) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  loop(buffer) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = Math.random();
    s.start(0, Math.random() * buffer.duration);
    return s;
  }

  buildAmbience() {
    const c = this.ctx;
    const A = this.bus.ambience;
    // vagues : bruit brun filtré + écume
    const wave = this.loop(this.noise.brown);
    this.waveFilter = c.createBiquadFilter();
    this.waveFilter.type = 'lowpass';
    this.waveFilter.frequency.value = 500;
    this.waveGain = c.createGain();
    this.waveGain.gain.value = 0;
    wave.connect(this.waveFilter).connect(this.waveGain).connect(A);
    const foam = this.loop(this.noise.white);
    this.foamFilter = c.createBiquadFilter();
    this.foamFilter.type = 'bandpass';
    this.foamFilter.frequency.value = 2600;
    this.foamFilter.Q.value = 0.6;
    this.foamGain = c.createGain();
    this.foamGain.gain.value = 0;
    foam.connect(this.foamFilter).connect(this.foamGain).connect(A);
    // vent
    const wind = this.loop(this.noise.pink);
    this.windFilter = c.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.8;
    this.windGain = c.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(A);
    // pluie
    const rain = this.loop(this.noise.pink);
    const rf = c.createBiquadFilter();
    rf.type = 'highpass';
    rf.frequency.value = 900;
    this.rainGain = c.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rf).connect(this.rainGain).connect(this.bus.weather);
    const rain2 = this.loop(this.noise.brown);
    const rf2 = c.createBiquadFilter();
    rf2.type = 'lowpass';
    rf2.frequency.value = 350;
    this.rainLowGain = c.createGain();
    this.rainLowGain.gain.value = 0;
    rain2.connect(rf2).connect(this.rainLowGain).connect(this.bus.weather);
    this.foret = new SonsForet(this);
  }

  // ---------------------------------------------------------------------------
  vol(ch) {
    const v = this.volumes[ch] ?? 0.7;
    return v * v;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(this.muted ? 0 : this.vol('master'), t, 0.05);
    for (const ch of Object.keys(this.bus)) this.bus[ch].gain.setTargetAtTime(this.vol(ch), t, 0.05);
  }

  setVolume(ch, v) {
    this.volumes[ch] = v;
    this.applyVolumes();
  }

  setMuted(m) {
    this.muted = m;
    this.applyVolumes();
  }

  // ---------------------------------------------------------------------------
  // Mise à jour continue de l'ambiance (appelée à chaque image)
  update(dt, info) {
    Object.assign(this.info, info);
    if (!this.ready) return;
    const c = this.ctx;
    const t = c.currentTime;
    const I = this.info;
    // houle : cycle lent, déferlement au sommet
    this.wavePhase += dt / 7.5;
    const ph = this.wavePhase % 1;
    const swell = Math.pow(Math.sin(ph * Math.PI), 2);
    const near = (0.25 + I.coast * 0.75) * (1 - 0.85 * (I.bois || 0)); // la houle ne porte pas sous les sapins
    this.waveGain.gain.setTargetAtTime((0.12 + swell * 0.28) * near, t, 0.25);
    // au large, la houle est plus sourde et plus ample
    const deep = I.deep || 0;
    this.waveFilter.frequency.setTargetAtTime((300 + swell * 650) * (1 - deep * 0.45), t, 0.3);
    if (ph > 0.55 && ph < 0.62) this.waveCrash = 1;
    this.waveCrash = Math.max(0, this.waveCrash - dt * 0.6);
    this.foamGain.gain.setTargetAtTime(this.waveCrash * 0.06 * near, t, 0.15);
    // vent qui respire
    const w = 0.55 + 0.45 * Math.sin(t * 0.13) * Math.sin(t * 0.071 + 1);
    this.windGain.gain.setTargetAtTime((0.025 + w * 0.05) * (0.6 + I.wind * 0.8) * (1 + I.rain * 0.5) * (I.sailing ? 1.7 : 1), t, 0.5);
    this.windFilter.frequency.setTargetAtTime(380 + w * 520, t, 0.6);
    this.rainGain.gain.setTargetAtTime(I.rain * 0.16, t, 0.6);
    this.rainLowGain.gain.setTargetAtTime(I.rain * 0.2, t, 0.6);

    if (!this.musiqueRetenue) this.musique.update(dt, I, this.fonduMusique || undefined);

    this.foret.update(dt, I);

    // événements ponctuels
    const day = 1 - I.night;
    const T = this.timers;
    T.bird -= dt;
    if (T.bird <= 0) {
      T.bird = rand(1.6, 6) / Math.max(0.2, day);
      if (day > 0.4 && I.rain < 0.5) this.birdSong();
    }
    T.gull -= dt;
    if (T.gull <= 0) {
      T.gull = rand(14, 40);
      if (day > 0.5 && I.coast > 0.3) this.gullCall();
    }
    T.cricket -= dt;
    if (T.cricket <= 0) {
      T.cricket = rand(0.35, 1.3);
      if (I.night > 0.5) this.cricket();
    }
    if (I.rain > 0.05) {
      T.drop -= dt;
      if (T.drop <= 0) {
        T.drop = rand(0.02, 0.18) / I.rain;
        this.raindrop();
      }
    }
    T.note -= dt;
    if (T.note <= 0) {
      T.note = rand(0.7, 1.6) * (I.night > 0.5 ? 1.5 : 1);
      if (this.musique.enPanne && !this.musiqueRetenue && this.vol('music') > 0.001) this.musicNote();
    }
    T.pad -= dt;
    if (T.pad <= 0) {
      T.pad = 9;
      if (this.musique.enPanne && !this.musiqueRetenue && this.vol('music') > 0.001) this.musicPad();
    }
  }

  // ---------------------------------------------------------------------------
  // Synthèse
  env(gainNode, t0, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(peak, t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  tone(freq, { type = 'sine', t0 = this.ctx.currentTime, peak = 0.1, attack = 0.005, decay = 0.3, dest = this.bus.sfx, send = 0, glide = null, pan = 0 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + attack + decay * 0.6);
    const g = c.createGain();
    this.env(g, t0, peak, attack, decay);
    let node = o.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      node = node.connect(p);
    }
    node.connect(dest);
    if (send) {
      const s = c.createGain();
      s.gain.value = send;
      node.connect(s).connect(this.sendFx);
    }
    o.start(t0);
    o.stop(t0 + attack + decay + 0.05);
  }

  noiseBurst({ t0 = this.ctx.currentTime, type = 'bandpass', freq = 1000, q = 1, peak = 0.05, attack = 0.005, decay = 0.08, dest = this.bus.sfx, kind = 'white', pan = 0, sweep = null } = {}) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise[kind];
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    // balayage du filtre (souffle de roulade, frottement qui s'éteint)
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + attack + decay);
    f.Q.value = q;
    const g = c.createGain();
    this.env(g, t0, peak, attack, decay);
    let node = s.connect(f).connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      node = node.connect(p);
    }
    node.connect(dest);
    s.start(t0, Math.random() * 2);
    s.stop(t0 + attack + decay + 0.05);
  }

  bell(freq, t0, peak = 0.08, decay = 1.6, send = 0.6) {
    // cloche douce : fondamentale + partiels inharmoniques
    this.tone(freq, { t0, peak, attack: 0.004, decay, send });
    this.tone(freq * 2.0, { t0, peak: peak * 0.35, attack: 0.003, decay: decay * 0.6, send });
    this.tone(freq * 3.01, { t0, peak: peak * 0.15, attack: 0.002, decay: decay * 0.35, send });
  }

  birdSong() {
    const t0 = this.ctx.currentTime + 0.02;
    const base = rand(2300, 4200);
    const notes = 2 + Math.floor(Math.random() * 4);
    const pan = rand(-0.7, 0.7);
    for (let i = 0; i < notes; i++) {
      const f = base * (1 + (Math.random() - 0.5) * 0.25);
      this.tone(f, { t0: t0 + i * rand(0.08, 0.14), peak: 0.035, attack: 0.01, decay: 0.07, glide: f * rand(1.15, 1.45), dest: this.bus.nature, send: 0.4, pan });
    }
  }

  gullCall() {
    const c = this.ctx;
    const t0 = c.currentTime + 0.05;
    for (let i = 0; i < 2; i++) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const s = t0 + i * 0.4;
      o.frequency.setValueAtTime(1050, s);
      o.frequency.exponentialRampToValueAtTime(680, s + 0.32);
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1400;
      f.Q.value = 2.5;
      const g = c.createGain();
      this.env(g, s, 0.018, 0.03, 0.3);
      o.connect(f).connect(g).connect(this.bus.nature);
      o.start(s);
      o.stop(s + 0.4);
    }
  }

  cricket() {
    const c = this.ctx;
    const t0 = c.currentTime + 0.02;
    const f = rand(4300, 4900);
    const pulses = 3 + Math.floor(Math.random() * 3);
    const pan = rand(-0.8, 0.8);
    for (let i = 0; i < pulses; i++) {
      this.tone(f, { t0: t0 + i * 0.045, peak: 0.012 * this.info.night, attack: 0.004, decay: 0.03, dest: this.bus.nature, pan });
    }
  }

  raindrop() {
    const t0 = this.ctx.currentTime;
    this.tone(rand(1800, 5000), { t0, peak: 0.012 * this.info.rain, attack: 0.001, decay: 0.03, dest: this.bus.weather, pan: rand(-0.9, 0.9) });
  }

  musicNote() {
    const night = this.info.night > 0.5;
    const root = night ? 60 : 67; // do4 la nuit, sol4 le jour
    const deg = PENTA[Math.floor(Math.random() * PENTA.length)];
    const oct = Math.random() < 0.3 ? 12 : 0;
    const f = midiToHz(root + deg + oct);
    if (Math.random() < 0.55) return; // laisser respirer : beaucoup de silences
    const t0 = this.ctx.currentTime + 0.02;
    this.tone(f, { t0, peak: 0.05, attack: 0.004, decay: 1.4, dest: this.bus.music, send: 0.5 });
    this.tone(f * 4.07, { t0, peak: 0.008, attack: 0.002, decay: 0.25, dest: this.bus.music, send: 0.3 });
  }

  musicPad() {
    const night = this.info.night > 0.5;
    const chords = night ? [[48, 55, 64], [45, 52, 60], [53, 57, 64]] : [[55, 59, 64], [52, 59, 64], [57, 60, 67], [53, 60, 64]];
    const ch = chords[Math.floor(Math.random() * chords.length)];
    const t0 = this.ctx.currentTime + 0.05;
    for (const m of ch) this.tone(midiToHz(m), { t0, peak: 0.02, attack: 2.5, decay: 6, dest: this.bus.music, send: 0.7 });
  }

  // ---------------------------------------------------------------------------
  // Effets d'interface et de jeu
  pop(pitch = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(320 * pitch, { t0, peak: 0.14, attack: 0.004, decay: 0.12, glide: 880 * pitch });
    this.tone(1200 * pitch, { t0: t0 + 0.01, peak: 0.03, attack: 0.002, decay: 0.05, type: 'triangle' });
  }

  // sons doux de l'inventaire : ouverture, fermeture, curseur, onglet, refus
  menu(kind = 'tick') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    if (kind === 'open') {
      this.bell(587.33, t0, 0.035, 0.5, 0.4);
      this.bell(880, t0 + 0.06, 0.03, 0.6, 0.4);
    } else if (kind === 'close') {
      this.bell(880, t0, 0.03, 0.4, 0.3);
      this.bell(587.33, t0 + 0.06, 0.03, 0.5, 0.3);
    } else if (kind === 'tab') {
      this.tone(660, { t0, peak: 0.035, attack: 0.003, decay: 0.09, type: 'triangle', glide: 990 });
    } else if (kind === 'no') {
      this.tone(220, { t0, peak: 0.05, attack: 0.004, decay: 0.12, type: 'triangle', glide: 180 });
    } else {
      this.tone(1320, { t0, peak: 0.018, attack: 0.002, decay: 0.045, type: 'triangle' });
    }
  }

  coin() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.bell(1318.5, t0, 0.06, 0.5, 0.3);
    this.bell(1760, t0 + 0.08, 0.06, 0.7, 0.3);
  }

  chime(kind = 'end') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + 0.05;
    if (kind === 'end') {
      // carillon doux de fin de session
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.bell(f, t0 + i * 0.2, 0.07, 2.6, 0.9));
      this.bell(261.63, t0, 0.04, 3.5, 0.8);
    } else if (kind === 'start') {
      [392, 523.25, 659.25].forEach((f, i) => this.bell(f, t0 + i * 0.14, 0.045, 1.4, 0.7));
    } else {
      [659.25, 783.99].forEach((f, i) => this.bell(f, t0 + i * 0.18, 0.05, 1.8, 0.8));
    }
  }

  water() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + 0.25;
    this.noiseBurst({ t0, freq: 1600, q: 0.8, peak: 0.07, attack: 0.15, decay: 0.9 });
    for (let i = 0; i < 6; i++) this.tone(rand(500, 900), { t0: t0 + 0.1 + i * 0.13, peak: 0.02, attack: 0.005, decay: 0.06, glide: rand(900, 1400) });
  }

  // --- navigation ---------------------------------------------------------
  creak(pitch = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(rand(85, 120) * pitch, { t0, type: 'sawtooth', peak: 0.025, attack: 0.08, decay: 0.45, glide: rand(130, 170) * pitch });
    this.noiseBurst({ t0: t0 + 0.05, freq: 700 * pitch, q: 4, peak: 0.02, attack: 0.05, decay: 0.3 });
  }

  splash(amount = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, type: 'lowpass', freq: 1400, q: 0.6, peak: 0.09 * amount, attack: 0.01, decay: 0.55, kind: 'pink' });
    for (let i = 0; i < 4; i++) this.tone(rand(600, 1000), { t0: t0 + 0.08 + i * 0.07, peak: 0.015 * amount, attack: 0.004, decay: 0.05, glide: rand(1000, 1500) });
  }

  bump() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(70, { t0, peak: 0.12, attack: 0.005, decay: 0.25, glide: 50 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 500, peak: 0.05, decay: 0.2, kind: 'pink' });
  }

  // --- outils --------------------------------------------------------------
  chop() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(rand(200, 240), { t0, type: 'triangle', peak: 0.09, attack: 0.002, decay: 0.09 });
    this.noiseBurst({ t0, freq: 1800, q: 1.5, peak: 0.05, decay: 0.06 });
  }

  mine() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(rand(1500, 1900), { t0, type: 'triangle', peak: 0.05, attack: 0.001, decay: 0.18 });
    this.tone(rand(2500, 2900), { t0, type: 'sine', peak: 0.025, attack: 0.001, decay: 0.12 });
    this.noiseBurst({ t0, freq: 3000, q: 2, peak: 0.03, decay: 0.04 });
  }

  dig() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, type: 'lowpass', freq: 650, q: 0.7, peak: 0.08, attack: 0.01, decay: 0.16, kind: 'pink' });
  }

  plop() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(420, { t0, peak: 0.06, attack: 0.003, decay: 0.12, glide: 900 });
  }

  // --- locomotion -------------------------------------------------------------
  // dérapage : chuintement sur l'herbe, sifflement sur le sable, grincement sur le bois
  skid(surface = 'grass', amount = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const a = Math.min(1.3, amount);
    if (surface === 'wood') {
      this.tone(rand(820, 960), { t0, type: 'triangle', peak: 0.035 * a, attack: 0.01, decay: 0.3, glide: rand(520, 600) });
      this.noiseBurst({ t0, freq: 1400, q: 3, peak: 0.03 * a, attack: 0.01, decay: 0.25 });
    } else if (surface === 'sand') {
      this.noiseBurst({ t0, type: 'highpass', freq: 2600, q: 0.7, peak: 0.06 * a, attack: 0.015, decay: 0.32, sweep: 1400 });
    } else if (surface === 'shallow') {
      this.splash(0.7 * a);
    } else {
      this.noiseBurst({ t0, freq: 2200, q: 0.8, peak: 0.05 * a, attack: 0.012, decay: 0.3, sweep: 900, kind: 'pink' });
    }
  }

  // roulade : un souffle qui tourne, puis le « tchouc » de la réception
  roll(chain = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const up = 1 + Math.min(4, chain) * 0.08;
    this.noiseBurst({ t0, freq: 600 * up, q: 1.4, peak: 0.05, attack: 0.08, decay: 0.32, sweep: 1800 * up, kind: 'pink' });
    this.tone(95 * up, { t0: t0 + 0.42, peak: 0.08, attack: 0.004, decay: 0.12, glide: 60 });
    this.noiseBurst({ t0: t0 + 0.42, type: 'lowpass', freq: 700, peak: 0.04, decay: 0.1, kind: 'pink' });
    if (chain > 0) this.tone(520 * up, { t0, type: 'triangle', peak: 0.025, attack: 0.004, decay: 0.12, glide: 880 * up });
  }

  // main qui effleure le sol dans un virage serré : frottement bref et discret
  handBrush(surface = 'grass', v = 6) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const a = Math.max(0.4, Math.min(1, v / 9));
    if (surface === 'shallow') {
      this.noiseBurst({ t0, type: 'highpass', freq: 1800, q: 0.6, peak: 0.022 * a, attack: 0.01, decay: 0.16 });
    } else if (surface === 'sand') {
      this.noiseBurst({ t0, type: 'highpass', freq: 3000, q: 0.7, peak: 0.024 * a, attack: 0.012, decay: 0.2, sweep: 1800 });
    } else if (surface === 'wood') {
      this.noiseBurst({ t0, freq: 1600, q: 2.2, peak: 0.018 * a, attack: 0.008, decay: 0.12 });
    } else {
      this.noiseBurst({ t0, freq: 2400, q: 0.9, peak: 0.02 * a, attack: 0.012, decay: 0.18, sweep: 1200, kind: 'pink' });
    }
  }

  // grimpe : « toc » boisé à l'accroche, plus sourd et plus fort avec la vitesse d'impact (m/s)
  woodKnock(impact = 3) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const k = Math.max(0.4, Math.min(1.2, impact / 5));
    this.tone(420 - k * 60, { t0, type: 'triangle', peak: 0.05 + 0.03 * k, attack: 0.002, decay: 0.07, glide: 300 });
    this.tone(180, { t0, peak: 0.04 * k, attack: 0.002, decay: 0.09, glide: 140 });
    this.noiseBurst({ t0, freq: 1100, q: 3, peak: 0.02 * k, attack: 0.002, decay: 0.05 });
  }

  // grimpe : frottement d'écorce, rejoué par petits grains tant que l'on glisse (v en m/s)
  barkRub(v = 2) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const a = Math.max(0.3, Math.min(1, v / 4));
    this.noiseBurst({ t0, freq: 700 + 500 * a, q: 1.4, peak: 0.016 * a, attack: 0.01, decay: 0.09, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.02, type: 'highpass', freq: 2600, q: 0.7, peak: 0.006 * a, attack: 0.005, decay: 0.05 });
  }

  // la lame fend l'air (sonLame.js), un son par coup : 1 diagonal, 2 latéral, 3 diagonal inverse, 4 latéral ample,
  // 5 saut vertical ; quatre prises de chaque, jamais deux fois la même de suite, et le son traverse avec la lame
  epee(coup = 1, dans = 0) {
    if (!this.ready) return;
    const c = this.ctx;
    const t0 = c.currentTime + dans;
    const n = COUPS_LAME[coup] ? coup : 1;
    this.priseLame = (this.priseLame + 1 + Math.floor(Math.random() * 3)) % 4;
    const s = c.createBufferSource();
    s.buffer = this.priseDe(n, this.priseLame);
    s.playbackRate.value = rand(0.96, 1.04);
    const g = c.createGain();
    g.gain.value = NIVEAU_LAME * (n >= 4 ? 1 : 1.5) * rand(0.9, 1.05); // coups brefs : remontés, l'oreille les entend moins
    let node = s.connect(g);
    if (c.createStereoPanner) {
      // vue de dos, le côté de l'épée est à gauche
      const [de, a] = { 1: [-0.3, 0.2], 2: [0.3, -0.35], 3: [-0.3, 0.2], 4: [0.4, -0.45], 5: [0, 0] }[n];
      const p = c.createStereoPanner();
      p.pan.setValueAtTime(de, t0);
      p.pan.linearRampToValueAtTime(a, t0 + COUPS_LAME[n].sommet * 2);
      node = node.connect(p);
    }
    node.connect(this.mixCombat().lame);
    s.start(t0);
  }

  // Console des coups d'épée. Sans elle, voix et lame se battent entre 1 et 2 kHz et le tout devient criard :
  // la voix garde le médium (corps vers 700 Hz, nasal creusé vers 1,4 kHz, éclat relevé vers 3 kHz), la lame l'air au-dessus
  // (grave et médium retirés) et s'efface pendant le cri ; un compresseur commun les soude. La réverbération générale, trop
  // longue, brouillait les enchaînements : la voix a la sienne (echoCri).
  mixCombat() {
    if (this.combat) return this.combat;
    const c = this.ctx;
    const filtre = (type, f, gain = 0, q = 0.8) => {
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.gain.value = gain;
      b.Q.value = q;
      return b;
    };
    const chaine = (...n) => n.reduce((a, b) => a.connect(b));
    const colle = c.createDynamicsCompressor();
    colle.threshold.value = -24;
    colle.knee.value = 12;
    colle.ratio.value = 3;
    colle.attack.value = 0.004;
    colle.release.value = 0.12;
    const sortie = c.createGain();
    sortie.gain.value = 0.6; // le compresseur du navigateur rajoute du niveau
    chaine(colle, sortie, this.bus.sfx);
    const voix = filtre('highpass', 220);
    const voixSortie = filtre('peaking', 1450, -5, 1);
    chaine(voix, filtre('peaking', 700, 4, 0.7), filtre('peaking', 3300, 7, 0.8), filtre('highshelf', 6000, 5), voixSortie);
    voixSortie.connect(colle);
    // résonance : le cri frappe les murs et revient (échos brefs, puis une courte traîne) ; assez courte pour ne pas
    // baver sur le coup suivant
    const lieu = c.createConvolver();
    lieu.buffer = this.echoCri();
    const retour = c.createGain();
    retour.gain.value = 0.5;
    chaine(voixSortie, filtre('highpass', 350), lieu, retour, this.bus.sfx);
    const lame = filtre('highpass', 420);
    const creux = c.createGain(); // s'efface sous la voix (effort)
    chaine(lame, filtre('peaking', 1200, -6, 0.8), filtre('highshelf', 3200, 5), creux, colle);
    const salle = c.createGain();
    salle.gain.value = 0.05;
    chaine(sortie, salle, this.sendFx);
    this.combat = { voix, lame, creux };
    return this.combat;
  }

  // réponse d'une cour de pierre : premières réflexions nettes, puis une traîne d'une demi-seconde qui s'assourdit
  echoCri() {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * 0.65);
    const buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let bas = 0;
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate;
        const k = 0.75 * Math.exp(-t * 5) + 0.08;
        bas += ((Math.random() * 2 - 1) - bas) * k;
        d[i] = t < 0.02 ? 0 : bas * Math.exp(-t * 8.5) * 0.5 * Math.min(1, (0.65 - t) / 0.1);
      }
      for (const [ms, g] of ch ? [[19, 0.6], [34, -0.42], [58, 0.34], [97, 0.2]] : [[23, 0.6], [41, 0.4], [66, -0.3], [108, 0.2]]) d[Math.floor((ms / 1000) * c.sampleRate)] += g * 2.5;
    }
    return buf;
  }

  // une prise (0 à 3), calculée une seule fois
  priseDe(n, k) {
    const cle = n * 10 + k;
    this.lames ??= new Map();
    if (!this.lames.has(cle)) {
      const d = sonLame(n, k + 1, this.ctx.sampleRate);
      const b = this.ctx.createBuffer(1, d.length, this.ctx.sampleRate);
      b.copyToChannel(d, 0);
      this.lames.set(cle, b);
    }
    return this.lames.get(cle);
  }

  // cri d'effort du garçon pendant un coup d'épée (voixEffort.js) : jamais deux fois le même de suite, un nouveau cri
  // coupe le précédent ; dans : s avant de crier
  effort(coup = 1, dans = 0, { hauteur = 1, niveau = 1 } = {}) {
    if (!this.ready) return;
    if (this.parole) return; // une seule voix à la fois : pas de cri pendant qu'il parle
    const c = this.ctx;
    const t0 = c.currentTime + 0.005 + dans;
    const choix = (CRIS_DU_COUP[coup] || CRIS_DU_COUP[1]).filter((n) => n !== this.dernierCri);
    const nom = choix[Math.floor(Math.random() * choix.length)];
    this.dernierCri = nom;
    if (this.voixEnCours) {
      const v = this.voixEnCours;
      v.g.gain.setTargetAtTime(0, t0, 0.015);
      v.s.stop(t0 + 0.1);
    }
    const s = c.createBufferSource();
    s.buffer = this.cri(nom, 1 + Math.floor(Math.random() * 2));
    s.playbackRate.value = rand(0.97, 1.04) * hauteur;
    const g = c.createGain();
    g.gain.value = niveau * NIVEAU_VOIX * (coup >= 4 ? 0.8 : 0.72) * rand(0.9, 1.05); // les petits coups en retrait
    const mix = this.mixCombat();
    s.connect(g).connect(mix.voix);
    mix.creux.gain.setTargetAtTime(0.6, t0, 0.02);
    mix.creux.gain.setTargetAtTime(1, t0 + CRIS[nom].duree * 0.7, 0.08);
    const voix = { s, g };
    this.voixEnCours = voix;
    s.onended = () => { if (this.voixEnCours === voix) this.voixEnCours = null; };
    s.start(t0);
  }

  // répliques de l'enfant (gameplay/VoixEnfant.js) : fichiers chargés une seule fois, à l'approche du golem
  chargerVoix(ids) {
    if (!this.ctx) return;
    this.paroles ??= new Map();
    for (const id of ids) {
      if (this.paroles.has(id)) continue;
      this.paroles.set(id, null);
      fetch(`${import.meta.env.BASE_URL}audio/voix/${id}.m4a`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((b) => this.ctx.decodeAudioData(b))
        .then((b) => this.paroles.set(id, b))
        .catch((e) => console.warn(`Voix « ${id} » indisponible ; le sous-titre s'affiche seul.`, e));
    }
  }

  // La voix sort de la bouche : une source placée dans l'espace (placerVoix), voilée par la distance et par la tête, et à
  // part la réponse du lieu (celle des cris, sans grave), qui ne faiblit pas avec la distance.
  mixParole() {
    if (this.voixMix) return this.voixMix;
    const c = this.ctx;
    const entree = c.createGain();
    entree.gain.value = NIVEAU_PAROLE;
    const voile = c.createBiquadFilter();
    voile.type = 'lowpass';
    voile.frequency.value = VOIX_PLACE.clair;
    voile.Q.value = 0.5;
    const bouche = c.createPanner();
    bouche.panningModel = 'HRTF';
    bouche.distanceModel = 'inverse';
    bouche.refDistance = VOIX_PLACE.pres;
    bouche.rolloffFactor = VOIX_PLACE.perte;
    bouche.coneInnerAngle = 120;
    bouche.coneOuterAngle = 320;
    bouche.coneOuterGain = VOIX_PLACE.dos;
    entree.connect(voile).connect(bouche).connect(this.bus.sfx);
    const coupe = c.createBiquadFilter();
    coupe.type = 'highpass';
    coupe.frequency.value = 380;
    const lieu = c.createConvolver();
    lieu.buffer = this.echoCri();
    const retour = c.createGain();
    retour.gain.value = VOIX_PLACE.echo * ECHO_PAROLE;
    entree.connect(coupe).connect(lieu).connect(retour).connect(this.bus.sfx);
    this.voixMix = { entree, voile, bouche, retour };
    return this.voixMix;
  }

  // où est la bouche, dans le repère de la caméra (l'écouteur reste à l'origine, tourné vers −z) : { x, y, z, dx, dy, dz } ;
  // d'un coup au début d'une réplique (net), puis en douceur à chaque image
  placerVoix(b, salle = false, net = false) {
    if (!this.ready) return;
    const { voile, bouche, retour } = this.mixParole();
    const e = ecouteVoix(b, salle);
    const t = this.ctx.currentTime;
    const mener = (p, v) => {
      p.cancelScheduledValues(t);
      if (net) p.setValueAtTime(v, t);
      else p.setTargetAtTime(v, t, 0.04);
    };
    mener(bouche.positionX, b.x);
    mener(bouche.positionY, b.y);
    mener(bouche.positionZ, b.z);
    mener(bouche.orientationX, b.dx);
    mener(bouche.orientationY, b.dy);
    mener(bouche.orientationZ, b.dz);
    mener(voile.frequency, e.coupure);
    mener(retour.gain, e.echo * ECHO_PAROLE);
  }

  parler(id) {
    this.taire();
    const son = this.paroles?.get(id);
    if (!this.ready || !son) return;
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = son;
    const g = c.createGain();
    s.connect(g).connect(this.mixParole().entree);
    // musique et ambiance s'effacent un peu, puis reviennent doucement
    const t = c.currentTime;
    this.fond.gain.cancelScheduledValues(t);
    this.fond.gain.setTargetAtTime(0.5, t, 0.06);
    this.fond.gain.setTargetAtTime(1, t + son.duration, 0.45);
    const parole = { s, g };
    this.parole = parole;
    s.onended = () => { if (this.parole === parole) this.parole = null; };
    s.start();
  }

  taire() {
    const p = this.parole;
    if (!p) return;
    this.parole = null;
    const t = this.ctx.currentTime;
    p.g.gain.setTargetAtTime(0, t, 0.015);
    p.s.stop(t + 0.1);
    this.fond.gain.cancelScheduledValues(t);
    this.fond.gain.setTargetAtTime(1, t, 0.45);
  }

  // gémissement de celui qui se relève avec peine : un cri bref, plus grave, étouffé, puis le souffle
  peine() {
    if (!this.ready) return;
    this.effort(1, 0, { hauteur: 0.74, niveau: 0.5 });
    this.noiseBurst({ t0: this.ctx.currentTime + 0.38, type: 'bandpass', freq: 1150, sweep: 700, q: 1.1, peak: 0.02, attack: 0.06, decay: 0.3, kind: 'pink' });
  }

  cri(nom, graine) {
    this.cris ??= new Map();
    const cle = nom + graine;
    if (!this.cris.has(cle)) {
      const d = crieEffort(nom, graine, this.ctx.sampleRate);
      const b = this.ctx.createBuffer(1, d.length, this.ctx.sampleRate);
      b.copyToChannel(d, 0);
      this.cris.set(cle, b);
    }
    return this.cris.get(cle);
  }

  // saut vertical : la lame et les pieds frappent le sol
  impactEpee(surface = 'grass') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(120, { t0, type: 'sine', peak: 0.4, attack: 0.003, decay: 0.2, glide: 48 });
    this.noiseBurst({ t0, type: 'lowpass', freq: surface === 'wood' ? 1500 : 800, peak: 0.34, attack: 0.002, decay: 0.12, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.03, type: 'bandpass', freq: 2200, q: 0.8, peak: 0.06, attack: 0.01, decay: 0.18, sweep: 900 });
  }

  // un coup porte sur une cible ; corps : une masse vivante (le buffle), où la lame s'enfonce. Vrais chocs enregistrés, plus graves et
  // plus longs de coup en coup ; sans eux (pas encore chargés), l'ancien son
  toucheEpee(coup = 1, corps = false) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    if (corps && this.chocs) {
      const n = [0.36, 0.44, 0.56, 0.95, 1][Math.min(5, coup) - 1];
      this.choc(coup % 2 ? CHOCS.coup1 : CHOCS.coup2, { niveau: 0.95 * n, taux: 1.35 - 0.6 * n, grave: 3 + 7 * n });
      if (coup >= 4) this.choc(CHOCS.casse, { niveau: 0.55 * n, taux: 0.95, grave: 6 });
      this.tone(150 - 50 * n, { t0, peak: 0.5 * n, attack: 0.002, decay: 0.1 + 0.22 * n, glide: 42 });
      this.noiseBurst({ t0, type: 'highpass', freq: 3800, q: 0.7, peak: 0.1 + 0.1 * n, attack: 0.001, decay: 0.05 }); // le tranchant
      return;
    }
    this.tone(coup >= 4 ? 190 : 260, { t0, type: 'triangle', peak: 0.3, attack: 0.002, decay: 0.1, glide: 90 });
    this.noiseBurst({ t0, freq: 3000, q: 1.5, peak: 0.2, attack: 0.002, decay: 0.07 });
  }

  // esquive de côté (bref) ou salto arrière (souffle qui tourne)
  // le temps se retient avant un grand coup : l'air se creuse, un grondement monte, l'acier chante
  suspens(duree = 0.8) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(58, { t0, peak: 0.32, attack: 0.03, decay: duree * 0.9, glide: 34 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 260, q: 0.8, peak: 0.12, attack: duree * 0.7, decay: duree * 0.25, kind: 'pink', sweep: 1500 });
    this.tone(2350, { t0: t0 + 0.05, peak: 0.018, attack: 0.02, decay: duree, send: 0.5 });
  }

  esquive(salto = false) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, freq: salto ? 500 : 800, q: 1.1, peak: 0.045, attack: 0.03, decay: salto ? 0.3 : 0.14, sweep: salto ? 1500 : 1700, kind: 'pink' });
    this.tone(salto ? 240 : 300, { t0, type: 'triangle', peak: 0.03, attack: 0.004, decay: 0.1, glide: salto ? 460 : 420 });
  }

  // herbe fauchée à l'épée : bruissement bref, plus fourni quand l'herbe était haute (amount 0 à 1)
  grassCut(amount = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const a = Math.max(0.3, Math.min(1, amount));
    this.noiseBurst({ t0, type: 'highpass', freq: 2600, q: 0.7, peak: 0.03 * a, attack: 0.006, decay: 0.14, sweep: 4200, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.04, freq: 1500, q: 1.2, peak: 0.014 * a, attack: 0.01, decay: 0.1 });
  }

  // petite faune des prés (entities/fauna/PetiteFaune.js) ; k : force (0 à 1), pan : côté
  // saut de sauterelle : détente sèche, puis froissement d'ailes en crécelle
  sauterelle(k = 1, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const dest = this.bus.nature;
    this.noiseBurst({ t0, type: 'highpass', freq: 3800, q: 0.8, peak: 0.03 * k, attack: 0.002, decay: 0.03, dest, pan });
    const n = Math.round(3 + 6 * k);
    const f = rand(4800, 6200);
    for (let i = 0; i < n; i++) this.noiseBurst({ t0: t0 + 0.03 + i * 0.021, freq: f, q: 3, peak: 0.02 * k * (1 - i / (n + 2)), attack: 0.003, decay: 0.012, dest, pan });
  }

  // stridulation : deux à quatre coups d'archet, râpeux et ténus
  stridule(k = 1, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + 0.02;
    const f = rand(5600, 7200);
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 5; j++) this.noiseBurst({ t0: t0 + i * 0.2 + j * 0.024, freq: f, q: 7, peak: 0.02 * k * (0.5 + j * 0.12), attack: 0.004, decay: 0.014, dest: this.bus.nature, pan });
    }
  }

  // volée qui décolle : battements d'ailes décalés, qui s'éloignent, et quelques cris d'alarme
  envolee(k = 1, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const dest = this.bus.nature;
    for (let o = 0; o < 4; o++) {
      const d = o * rand(0.05, 0.12);
      for (let i = 0; i < 9; i++) this.noiseBurst({ t0: t0 + d + i * rand(0.066, 0.078), freq: 1100 + o * 160 - i * 40, q: 0.9, peak: 0.034 * k * (1 - i / 10), attack: 0.008, decay: 0.036, dest, kind: 'pink', pan: Math.max(-1, Math.min(1, pan + (o - 1.5) * 0.12)) });
    }
    for (let i = 0; i < 5; i++) {
      const f = rand(3300, 4700);
      this.tone(f, { t0: t0 + 0.08 + i * rand(0.1, 0.17), peak: 0.022 * k, attack: 0.006, decay: 0.05, glide: f * rand(0.72, 0.9), dest, send: 0.3, pan });
    }
  }

  // nuée de moucherons traversée : zézaiement ténu à l'oreille
  moucherons(k = 1, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const f = rand(520, 760);
      this.tone(f, { type: 'sawtooth', t0: t0 + i * 0.16, peak: 0.0035 * k, attack: 0.12, decay: 0.45, glide: f * rand(0.9, 1.12), dest: this.bus.nature, pan: Math.max(-1, Math.min(1, pan + rand(-0.5, 0.5))) });
    }
  }

  // grimpe : bruissement des palmes au sommet
  palmRustle() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this.noiseBurst({ t0: t0 + i * 0.07, type: 'highpass', freq: 3200 - i * 400, q: 0.6, peak: 0.014, attack: 0.03, decay: 0.22, sweep: 1600, kind: 'pink' });
    }
  }

  hop(long = false) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(long ? 260 : 320, { t0, type: 'triangle', peak: 0.05, attack: 0.004, decay: 0.12, glide: long ? 480 : 560 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 900, peak: 0.025, decay: 0.06, kind: 'pink' });
  }

  jumpSound(long = false) {
    if (!this.ready) return;
    if (!this.jumpBuffer) {
      this.hop(long);
      return;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.jumpBuffer;
    source.playbackRate.value = long ? 1.04 : 1;
    source.connect(this.bus.sfx);
    source.start();
  }

  // « poc » d'atterrissage, plus sourd et plus fort avec l'impact
  land(impact = 5, surface = 'grass') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const k = Math.min(1.5, impact / 8);
    this.tone(90 - k * 20, { t0, peak: 0.05 + 0.06 * k, attack: 0.003, decay: 0.12 + 0.1 * k, glide: 50 });
    this.noiseBurst({ t0, type: 'lowpass', freq: surface === 'sand' ? 1100 : 700, peak: 0.03 + 0.04 * k, attack: 0.005, decay: 0.12 + 0.08 * k, kind: 'pink' });
  }

  // pas du golem, 18 m de pierre : coup sourd, grondement qui roule, cailloux qui retombent. k : 0 (loin) à 1 (tout près) ;
  // retard (s) : temps du son. De loin, il ne reste que le grave
  golemPas(k, pan = 0, retard = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + retard;
    const v = k ** 1.7;
    // coup : grave profond, doublé plus haut pour les petits haut-parleurs
    this.tone(62, { t0, peak: 0.5 * v, attack: 0.006, decay: 0.9, glide: 27, pan: pan * 0.4, send: 0.35 });
    this.tone(118 + Math.random() * 14, { t0, type: 'triangle', peak: 0.26 * v, attack: 0.004, decay: 0.34, glide: 46, pan, send: 0.3 });
    // la terre s'écrase
    this.noiseBurst({ t0, type: 'lowpass', freq: 160 + 900 * k * k, sweep: 70, q: 0.5, peak: 0.6 * v, attack: 0.006, decay: 0.4, kind: 'brown', pan });
    // le sol roule et tremble après le choc : secousses de plus en plus faibles
    this.noiseBurst({ t0: t0 + 0.05, type: 'lowpass', freq: 120, sweep: 55, q: 0.8, peak: 0.5 * v, attack: 0.14, decay: 1.5, kind: 'brown', pan: pan * 0.5 });
    for (let i = 1; i <= 5; i++) {
      this.tone(48 - i * 2.5 + Math.random() * 4, { t0: t0 + 0.12 * i + Math.random() * 0.02, peak: 0.16 * v * 0.72 ** i, attack: 0.012, decay: 0.13, glide: 30, pan: pan * 0.5 });
    }
    // gravats, seulement de près
    if (k < 0.6) return;
    const p = (k - 0.6) / 0.4;
    for (let i = 0; i < 8; i++) {
      this.noiseBurst({ t0: t0 + 0.06 + Math.random() * 0.75, freq: rand(420, 1700), q: 2.5, peak: 0.035 * p * Math.random(), attack: 0.002, decay: 0.03 + Math.random() * 0.05, pan: Math.max(-1, Math.min(1, pan + Math.random() * 0.5 - 0.25)) });
    }
  }

  // la jambe s'arrache du sol : pierres qui frottent
  golemLeve(k, pan = 0) {
    if (!this.ready || k < 0.45) return;
    const t0 = this.ctx.currentTime;
    const p = (k - 0.45) / 0.55;
    this.noiseBurst({ t0, freq: 190, sweep: 330, q: 2.2, peak: 0.16 * p, attack: 0.25, decay: 0.6, kind: 'brown', pan });
    this.noiseBurst({ t0: t0 + 0.12, freq: 620, sweep: 380, q: 3, peak: 0.018 * p, attack: 0.2, decay: 0.4, kind: 'pink', pan });
  }

  // le bras se charge : les pierres grincent et montent
  golemArme(k, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, freq: 150, sweep: 420, q: 2, peak: 0.34 * k, attack: 0.8, decay: 0.5, kind: 'brown', pan });
    this.tone(38, { t0, type: 'triangle', peak: 0.22 * k, attack: 0.7, decay: 0.6, glide: 66, pan: pan * 0.5, send: 0.3 });
    for (let i = 0; i < 9; i++) {
      this.noiseBurst({ t0: t0 + 0.1 * i + Math.random() * 0.05, freq: rand(300, 900), q: 4, peak: 0.05 * k * (0.4 + 0.07 * i), attack: 0.003, decay: 0.06, pan });
    }
  }

  // le bras fend l'air : souffle grave qui enfle puis passe
  golemSiffle(k, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, freq: 180, sweep: 760, q: 0.9, peak: 0.42 * k, attack: 0.2, decay: 0.4, kind: 'pink', pan });
    this.tone(58, { t0, peak: 0.2 * k, attack: 0.18, decay: 0.4, glide: 34, pan: pan * 0.4 });
  }

  // pas du guerrier buffle : lourd, mat, sans l'écho de la pierre
  bufflePas(k, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(88, { t0, peak: 0.3 * k, attack: 0.004, decay: 0.16, glide: 38, pan });
    this.noiseBurst({ t0, type: 'lowpass', freq: 420, sweep: 110, q: 0.6, peak: 0.26 * k, attack: 0.004, decay: 0.13, kind: 'brown', pan });
  }

  // voix du buffle, provisoire en attendant de vrais enregistrements d'animaux : trois gorges criées (voixEffort.js) très ralenties,
  // saturées ensemble, sur un grondement de poitrine ; duree : 0,2 (souffle) à 1 (grand cri) ; tombe : elle s'éteint
  buffleVoix(k, pan = 0, duree = 1, tombe = false) {
    if (!this.ready || k < 0.02) return;
    const c = this.ctx;
    const t0 = c.currentTime;
    const d = 0.3 + 1.7 * duree;
    if (!this.gorge) {
      // la saturation et les résonances d'un grand mufle, une fois pour toutes
      const e = c.createGain();
      const w = c.createWaveShaper();
      const x = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) x[i] = Math.tanh(((i / 511.5) - 1) * 3.2);
      w.curve = x;
      const f = (type, freq, gain, q) => {
        const b = c.createBiquadFilter();
        b.type = type;
        b.frequency.value = freq;
        if (gain) b.gain.value = gain;
        if (q) b.Q.value = q;
        return b;
      };
      const fin = c.createGain();
      fin.gain.value = 0.75;
      e.connect(w).connect(f('highpass', 45)).connect(f('peaking', 190, 7, 1.1)).connect(f('peaking', 520, 5, 1.3)).connect(f('lowpass', 1700)).connect(fin).connect(this.bus.sfx);
      const s = c.createGain();
      s.gain.value = 0.55;
      fin.connect(s).connect(this.sendFx);
      this.gorge = e;
    }
    const p = c.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.gorge);
    ['haaa', 'hyaaa', 'tyaaa'].forEach((nom, i) => {
      const s = c.createBufferSource();
      s.buffer = this.cri(nom, 1);
      // chaque gorge à sa hauteur, assez lente pour durer tout le cri
      const taux = Math.min([0.3, 0.225, 0.4][i] * rand(0.95, 1.05), s.buffer.duration / d * 1.5);
      s.playbackRate.setValueAtTime(taux * 0.8, t0);
      s.playbackRate.linearRampToValueAtTime(taux, t0 + d * 0.25);
      s.playbackRate.linearRampToValueAtTime(taux * (tombe ? 0.45 : 0.72), t0 + d);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime([0.75, 0.8, 0.4][i] * k, t0 + 0.05 + 0.07 * duree);
      g.gain.setValueAtTime([0.75, 0.8, 0.4][i] * k, t0 + d * 0.6);
      g.gain.linearRampToValueAtTime(0, t0 + d);
      s.connect(g).connect(p);
      s.start(t0 + i * 0.012);
      s.stop(t0 + d + 0.05);
    });
    this.tone(46, { t0, type: 'triangle', peak: 0.3 * k * (0.4 + 0.6 * duree), attack: 0.08, decay: d, glide: tombe ? 27 : 36, pan: pan * 0.4 });
    this.noiseBurst({ t0, freq: 380, sweep: 170, q: 0.9, peak: 0.3 * k, attack: 0.06 + 0.08 * duree, decay: d, kind: 'brown', pan });
  }

  // vrais chocs enregistrés (coups dans une porte, bois et mur qui cèdent : audio/buffle, CC0), chargés à l'approche du buffle et joués
  // au ralenti : le même choc, venu d'une masse bien plus grande
  chargerChocs() {
    if (!this.ctx || this.chocs !== undefined) return;
    this.chocs = null;
    fetch(`${import.meta.env.BASE_URL}audio/buffle/chocs.m4a`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b) => this.ctx.decodeAudioData(b))
      .then((b) => (this.chocs = b))
      .catch((e) => console.warn('[son] chocs', e));
    // la bête : calculée d'avance, un cri par image au plus
    ['haaa', 'hyaaa', 'tyaaa'].forEach((n, i) => setTimeout(() => this.cri(n, 1), 60 + i * 90));
  }

  choc([debut, duree], { niveau = 0.6, taux = 0.6, grave = 0, pan = 0, dans = 0 } = {}) {
    if (!this.ready || !this.chocs) return;
    const c = this.ctx;
    const t0 = c.currentTime + dans;
    const s = c.createBufferSource();
    s.buffer = this.chocs;
    s.playbackRate.value = taux * rand(0.94, 1.06);
    const f = c.createBiquadFilter();
    f.type = 'lowshelf';
    f.frequency.value = 160;
    f.gain.value = grave;
    const g = c.createGain();
    const d = duree / taux;
    g.gain.setValueAtTime(niveau, t0);
    g.gain.setValueAtTime(niveau, t0 + d * 0.6);
    g.gain.linearRampToValueAtTime(0, t0 + d);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.bus.sfx);
    const e = c.createGain();
    e.gain.value = 0.35;
    p.connect(e).connect(this.sendFx);
    s.start(t0, debut, duree);
  }

  // la hache dans la terre ; force 0 à 1
  buffleImpact(k, pan = 0, force = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(74, { t0, peak: 0.75 * k * force, attack: 0.003, decay: 0.55, glide: 26, pan: pan * 0.4, send: 0.25 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 2400, sweep: 130, q: 0.5, peak: 0.55 * k * force, attack: 0.002, decay: 0.3, kind: 'brown', pan });
    this.choc(CHOCS.mur, { niveau: 0.9 * k * force, taux: 0.62, grave: 8, pan });
    this.choc(Math.random() < 0.5 ? CHOCS.coup1 : CHOCS.coup2, { niveau: 0.8 * k * force, taux: 0.5, grave: 9, pan });
    // la terre retombe
    for (let i = 0; i < 7; i++) this.noiseBurst({ t0: t0 + 0.25 + Math.random() * 0.5, freq: rand(300, 1100), q: 2, peak: 0.05 * k * force, attack: 0.002, decay: 0.05, pan });
  }

  // le fer fend l'air : il gronde, passe et claque ; force 0 à 1
  buffleSiffle(k, pan = 0, force = 0.6) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, freq: 240, sweep: 1500, q: 0.7, peak: (0.4 + 0.35 * force) * k, attack: 0.1, decay: 0.2, kind: 'pink', pan });
    this.noiseBurst({ t0: t0 + 0.05, freq: 900, sweep: 260, q: 0.9, peak: (0.25 + 0.25 * force) * k, attack: 0.07, decay: 0.3, kind: 'brown', pan: -pan * 0.5 });
    this.tone(92, { t0, peak: (0.2 + 0.25 * force) * k, attack: 0.09, decay: 0.28, glide: 38, pan: pan * 0.4 });
  }

  // le fer traîné dans la terre : un grain râpeux par quart de seconde, plus aigu quand il va vite ; v en m/s
  buffleRacle(k, pan = 0, v = 2) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const f = Math.min(1, v / 14);
    const h = 0.8 + Math.random() * 0.4;
    this.noiseBurst({ t0, freq: (1500 + 1900 * f) * h, sweep: (1100 + 900 * f) * h, q: 1.6, peak: (0.05 + 0.13 * f) * k, attack: 0.07, decay: 0.26, kind: 'pink', pan });
    this.noiseBurst({ t0, freq: 210 * h, sweep: 130, q: 0.8, peak: (0.14 + 0.16 * f) * k, attack: 0.06, decay: 0.28, kind: 'brown', pan });
  }

  // cœur qui cogne : deux coups sourds, sans la salle
  coeur(v) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(58, { t0, peak: 0.34 * v, attack: 0.008, decay: 0.12, glide: 40 });
    this.tone(50, { t0: t0 + 0.17, peak: 0.24 * v, attack: 0.008, decay: 0.14, glide: 34 });
  }

  // la prise s'annonce : l'acier tinte et monte, au-dessus d'un grondement
  buffleSigne(k, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    for (const [f, p, d] of [[1180, 0.09, 0.5], [1770, 0.06, 0.42], [2630, 0.03, 0.3]]) this.tone(f, { t0, type: 'triangle', peak: p * k, attack: 0.004, decay: d, glide: f * 1.12, pan, send: 0.4 });
    this.tone(66, { t0, peak: 0.24 * k, attack: 0.12, decay: 0.5, glide: 48, pan: pan * 0.5 });
  }

  // la main de pierre frappe le corps : claquement sec, grave profond
  golemTouche(v = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(95, { t0, peak: 0.6 * v, attack: 0.003, decay: 0.5, glide: 30, send: 0.3 });
    this.tone(210, { t0, type: 'triangle', peak: 0.26 * v, attack: 0.002, decay: 0.16, glide: 70 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 1900, sweep: 200, q: 0.6, peak: 0.5 * v, attack: 0.002, decay: 0.2, kind: 'pink' });
  }

  // vent de la vitesse, à redire à chaque image (0 : silence) : souffle large et sifflement, hachés par les rafales
  souffleVol(k) {
    if (!this.ready || (!k && !this.ventVitesse)) return;
    const c = this.ctx;
    const t = c.currentTime;
    if (!this.ventVitesse) {
      const bande = (kind, freq, q) => {
        const s = this.loop(this.noise[kind]);
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = freq;
        f.Q.value = q;
        const g = c.createGain();
        g.gain.value = 0;
        s.connect(f).connect(g).connect(this.bus.sfx);
        return { s, f, g };
      };
      this.ventVitesse = { large: bande('pink', 480, 0.6), siffle: bande('white', 1500, 5), fin: 0 };
    }
    const V = this.ventVitesse;
    if (k) V.fin = 0;
    else if (!V.fin) V.fin = t;
    else if (t - V.fin > 1) {
      // retombé : on rend les sources
      V.large.s.stop();
      V.siffle.s.stop();
      V.large.g.disconnect();
      V.siffle.g.disconnect();
      this.ventVitesse = null;
      return;
    }
    const rafale = 0.62 + 0.38 * Math.sin(t * 47) * Math.sin(t * 8.3);
    V.large.g.gain.setTargetAtTime(0.5 * k * k * rafale, t, k ? 0.02 : 0.12);
    V.large.f.frequency.setTargetAtTime(320 + 900 * k, t, 0.06);
    V.siffle.g.gain.setTargetAtTime(0.07 * k ** 3 * rafale, t, k ? 0.03 : 0.1);
    V.siffle.f.frequency.setTargetAtTime(900 + 1300 * k + 250 * Math.sin(t * 6), t, 0.05);
  }

  // sifflet entre deux doigts (sonSifflet.js) ; tenue : s pendant lesquelles les doigts restent à la bouche (appelOiseau.js)
  sifflet(tenue = 0.68) {
    if (!this.ready) return;
    const c = this.ctx;
    const s = c.createBufferSource();
    this.tourSifflet = ((this.tourSifflet ?? -1) + 1) % 2;
    s.buffer = this.priseSifflet(tenue, this.tourSifflet);
    s.connect(this.bus.sfx);
    const g = c.createGain();
    g.gain.value = 0.22;
    s.connect(g).connect(this.sendFx);
    s.start();
  }

  // deux prises par durée, au dixième de seconde
  priseSifflet(tenue, k) {
    const d = Math.min(0.7, Math.max(0.2, Math.round(tenue * 10) / 10));
    const cle = `${d}|${k}`;
    this.sifflets ??= new Map();
    let b = this.sifflets.get(cle);
    if (!b) {
      const { gauche, droite } = sonSifflet(d, k + 1, this.ctx.sampleRate);
      b = this.ctx.createBuffer(2, gauche.length, this.ctx.sampleRate);
      b.copyToChannel(gauche, 0);
      b.copyToChannel(droite, 1);
      this.sifflets.set(cle, b);
    }
    return b;
  }

  // élan vers le ciel : souffle qui explose sous les pieds et file vers l'aigu
  bondCiel() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(120, { t0, peak: 0.4, attack: 0.004, decay: 0.45, glide: 38 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 2400, sweep: 300, q: 0.6, peak: 0.3, attack: 0.004, decay: 0.35, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.05, freq: 350, sweep: 2600, q: 1.1, peak: 0.22, attack: 0.12, decay: 0.8, kind: 'pink' });
  }

  // cri perçant du grand oiseau, puis l'air qu'il fend en arrivant (duree : s avant le contact)
  arriveeOiseau(duree = 0.7) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    for (const [dt, f0, f1, d, p] of [[0, 1250, 2050, 0.14, 0.07], [0.1, 2100, 1050, 0.42, 0.09]]) {
      this.tone(f0, { t0: t0 + dt, type: 'sawtooth', peak: p * 0.5, attack: 0.02, decay: d, glide: f1, send: 0.6, pan: -0.25 });
      this.tone(f0 * 1.5, { t0: t0 + dt, type: 'triangle', peak: p, attack: 0.02, decay: d, glide: f1 * 1.5, send: 0.6, pan: -0.25 });
      this.noiseBurst({ t0: t0 + dt, freq: f0 * 1.8, sweep: f1 * 1.8, q: 5, peak: p * 0.6, attack: 0.015, decay: d, pan: -0.25 });
    }
    this.noiseBurst({ t0, freq: 240, sweep: 1900, q: 0.8, peak: 0.42, attack: Math.max(0.1, duree * 0.92), decay: 0.16, kind: 'pink' });
  }

  // contact : coup mat dans les plumes, puis deux grands battements d'ailes
  chocOiseau() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(88, { t0, peak: 0.6, attack: 0.003, decay: 0.42, glide: 32 });
    this.tone(190, { t0, type: 'triangle', peak: 0.2, attack: 0.002, decay: 0.13, glide: 80 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 1500, sweep: 220, q: 0.6, peak: 0.42, attack: 0.002, decay: 0.24, kind: 'pink' });
    for (const [dt, p] of [[0.13, 0.4], [0.5, 0.26]]) {
      this.noiseBurst({ t0: t0 + dt, freq: 210, sweep: 620, q: 0.8, peak: p, attack: 0.07, decay: 0.24, kind: 'pink' });
      this.tone(62, { t0: t0 + dt, peak: p * 0.5, attack: 0.05, decay: 0.2, glide: 40 });
    }
  }

  // l'aigle bascule dans le vide : un cri long qui descend, puis l'air qui se met à hurler
  piqueAigle() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    for (const [dt, f0, f1, d, p] of [[0, 1500, 2350, 0.12, 0.08], [0.09, 2400, 900, 0.75, 0.1]]) {
      this.tone(f0, { t0: t0 + dt, type: 'sawtooth', peak: p * 0.5, attack: 0.015, decay: d, glide: f1, send: 0.6 });
      this.tone(f0 * 1.5, { t0: t0 + dt, type: 'triangle', peak: p, attack: 0.015, decay: d, glide: f1 * 1.5, send: 0.6 });
      this.noiseBurst({ t0: t0 + dt, freq: f0 * 1.8, sweep: f1 * 1.8, q: 5, peak: p * 0.6, attack: 0.015, decay: d });
    }
    this.noiseBurst({ t0: t0 + 0.1, freq: 260, sweep: 1500, q: 0.8, peak: 0.26, attack: 0.7, decay: 0.7, kind: 'pink' });
  }

  // l'aigle se redresse après un piqué : les ailes claquent, puis l'air file ; k : 0 à 1
  redressement(k = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(82, { t0, peak: 0.46 * k, attack: 0.003, decay: 0.5, glide: 30 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 2600, sweep: 220, q: 0.6, peak: 0.42 * k, attack: 0.004, decay: 0.2, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.04, freq: 420, sweep: 2300, q: 1, peak: 0.24 * k, attack: 0.1, decay: 0.9, kind: 'pink' });
  }

  // un coup d'aile de l'aigle : l'air poussé, grave et doux ; k : force (0 à 1)
  coupAile(k = 0.7) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const h = 0.94 + Math.random() * 0.12;
    this.noiseBurst({ t0, freq: 190 * h, sweep: 520 * h, q: 0.8, peak: 0.13 * k, attack: 0.09, decay: 0.26, kind: 'pink' });
    this.tone(58 * h, { t0, peak: 0.06 * k, attack: 0.06, decay: 0.2, glide: 40 });
  }

  bonk() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(180, { t0, type: 'triangle', peak: 0.08, attack: 0.003, decay: 0.35, glide: 420 });
    this.tone(260, { t0: t0 + 0.06, type: 'sine', peak: 0.04, attack: 0.003, decay: 0.25, glide: 200 });
    this.noiseBurst({ t0, type: 'lowpass', freq: 500, peak: 0.05, decay: 0.12, kind: 'pink' });
  }

  // trébucher : petit cri qui descend
  trip() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.tone(520, { t0, type: 'triangle', peak: 0.05, attack: 0.01, decay: 0.22, glide: 260 });
    this.noiseBurst({ t0, freq: 1500, q: 1, peak: 0.02, attack: 0.01, decay: 0.12, kind: 'pink' });
  }

  // halètement discret après un long sprint
  pant() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, type: 'bandpass', freq: 1300, q: 1.2, peak: 0.012, attack: 0.03, decay: 0.12, kind: 'pink' });
    this.noiseBurst({ t0: t0 + 0.22, type: 'bandpass', freq: 1100, q: 1.2, peak: 0.009, attack: 0.03, decay: 0.14, kind: 'pink' });
  }

  // soupir : l'air entre doucement par le nez, puis sort longuement par la bouche (durées : expressions.js, GESTES_VIE)
  soupir() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this.noiseBurst({ t0, type: 'bandpass', freq: 1500, q: 0.8, peak: 0.008, attack: 0.6, decay: 0.25, kind: 'pink', sweep: 2300 });
    this.noiseBurst({ t0: t0 + 0.95, type: 'bandpass', freq: 1250, q: 0.9, peak: 0.02, attack: 0.16, decay: 0.95, kind: 'pink', sweep: 620 });
    this.noiseBurst({ t0: t0 + 0.95, type: 'bandpass', freq: 2900, q: 1.4, peak: 0.006, attack: 0.12, decay: 0.6, kind: 'pink', sweep: 2000 });
  }

  step(surface, speed = 1, pan = 0) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const v = 0.5 + speed * 0.5;
    if (surface === 'water') {
      this.noiseBurst({ t0, type: 'lowpass', freq: 900, q: 0.6, peak: 0.03 * v, attack: 0.02, decay: 0.2, kind: 'pink' });
      return;
    }
    if (surface === 'grass' && this.grassFootstepBuffer) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.grassFootstepBuffer;
      source.playbackRate.value = Math.max(0.92, Math.min(1.08, 0.96 + Math.random() * 0.06 + Math.min(1.4, speed) * 0.025));
      const gain = this.ctx.createGain();
      const amount = Math.max(0, Math.min(1, speed / 1.4));
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.11 + amount * 0.07, t0 + 0.008);
      let node = source.connect(gain);
      if (pan && this.ctx.createStereoPanner) {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        node = node.connect(panner);
      }
      node.connect(this.bus.sfx);
      source.start(t0);
      return;
    }
    if (surface === 'wood') {
      this.tone(rand(150, 190), { t0, peak: 0.06 * v, attack: 0.002, decay: 0.08, pan });
      this.noiseBurst({ t0, freq: 900, q: 1.2, peak: 0.02 * v, decay: 0.05, pan });
    } else if (surface === 'stone') {
      // pavé : un choc sec et court, à peine de grave
      this.tone(rand(230, 290), { t0, type: 'triangle', peak: 0.03 * v, attack: 0.001, decay: 0.045, pan });
      this.noiseBurst({ t0, freq: rand(1700, 2300), q: 1.6, peak: 0.028 * v, attack: 0.002, decay: 0.045, pan });
    } else if (surface === 'sand') {
      this.noiseBurst({ t0, type: 'lowpass', freq: 1100, q: 0.5, peak: 0.035 * v, attack: 0.01, decay: 0.09, kind: 'pink', pan });
    } else {
      this.noiseBurst({ t0, freq: rand(2200, 3200), q: 0.9, peak: 0.018 * v, attack: 0.01, decay: 0.07, pan });
    }
  }
}
