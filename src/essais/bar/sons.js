// Le son du bar d'essai (24/12/2026, demandes de l'utilisateur : « sound design de gens qui parlent musique de bar style medieval et tout les
// autres bruits », puis « les sons font très robotique travaille a fond »). De vrais enregistrements : brouhaha, conversations, rires, verres,
// bois, portes, musiques ; les répliques sont des voix françaises de synthèse (scripts/audio/bar, public/audio/bar, sons.json).
// Chaque son part de l'endroit où il se produit et s'entend depuis l'enfant ; dehors, les murs et la porte fermée étouffent la salle.
// Quand la porte saute, tout s'arrête net, un client lance sa blague (blague.js), la salle rit et la musique repart.
// Rien n'est demandé à la vie du bar : tout est lu dans son état, image par image. Les bruits du corps de l'enfant (saut, chute,
// bâillement) sont ceux du jeu (AudioEngine).
import * as THREE from 'three';
import { AudioEngine } from '../../audio/AudioEngine.js';
import { CIBLE, DANSE, GUITARE, TABLE } from './mobilier.js';
import { COTES, ECHECS, PLACES, SOL } from './plan.js';
import FICHE from './sons.json';

const { clamp, damp, lerp } = THREE.MathUtils;
const VOLUMES = { master: 0.85, ambience: 0.7, nature: 0.5, weather: 0.6, sfx: 0.8, music: 0.7 };
export const NIVEAUX = { musique: 0.85, foule: 0.7, table: 0.8, parole: 1.3, voix: 0.75, retour: 0.22, vent: 0.05 };
const PHRASE = 12; // la musique reprend à un multiple de ces pas
const ORDRE = ['danse', 'auberge', 'conte']; // morceaux, chacun joué TOURS fois
const TOURS = 2;
const hasard = (a, b) => a + Math.random() * (b - a);
// qui rit comment : chacun garde sa hauteur
const TIMBRES = [1, 0.93, 0.88, 1.04, 0.96, 0.9, 0.86, 1.02];
const SALUTS = ['estelle-salut', 'javert-salut', 'paul-salut', 'giovanni-salut'];
const SANTES = ['giovanni-sante', 'javert-sante', 'paul-sante', 'estelle-sante'];
const CAUSETTE = [['paul-c1', 'giovanni-c1'], ['paul-c2', 'giovanni-c2'], ['paul-c3', 'giovanni-c3'], ['paul-c4', 'giovanni-c4']];
export const durees = Object.fromEntries(['question', 'chute1', 'chute2', 'chute3'].filter((k) => FICHE.voix[k]).map((k) => [k, FICHE.voix[k][1]]));
const PORTE = { x: COTES.portes.entree.a, y: SOL + 1.1, z: COTES.salle.z1 };
const _v = new THREE.Vector3();

export class SonsBar extends AudioEngine {
  constructor() {
    super(VOLUMES);
    this.tampons = {};
    this.suivi = new Map(); // ce que chacun faisait à l'image d'avant
    this.ouvert = 0;
    this.dedans = 0;
    this.derniers = {};
    this.bouches = []; // rires, appels et phrases en cours dans la salle
  }

  // ni mer, ni forêt, ni épée ici
  buildAmbience() {}
  cri() {}
  priseDe() {}
  priseSifflet() {}

  init() {
    super.init();
    const c = this.ctx;
    if (!c) return;
    // salle : tout ce qui sonne à l'intérieur → murs et porte → sortie
    this.salle = c.createGain();
    this.murs = c.createBiquadFilter();
    this.murs.type = 'lowpass';
    this.murs.frequency.value = 420;
    this.murs.Q.value = 0.4;
    this.passage = c.createGain();
    this.passage.gain.value = 0.4;
    this.salle.connect(this.murs).connect(this.passage).connect(this.out);
    const echo = c.createConvolver();
    echo.buffer = this.salleDeBois(0.95);
    this.retour = c.createGain();
    this.retour.gain.value = NIVEAUX.retour;
    this.retour.connect(echo).connect(this.salle);
    this.dehors = c.createGain();
    this.dehors.connect(this.out);
    const vent = this.loop(this.noise.pink);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 380;
    f.Q.value = 0.7;
    this.vent = c.createGain();
    this.vent.gain.value = 0;
    vent.connect(f).connect(this.vent).connect(this.dehors);
    this.pret = Promise.all([...Object.keys(FICHE.boucles), 'voix', 'bruits'].map((n) => this.charger(n)));
  }

  async charger(nom) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}audio/bar/${nom}.m4a`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      this.tampons[nom] = await this.ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) {
      console.warn(`son du bar illisible : ${nom}`, e);
    }
  }

  salleDeBois(s) {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * s);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      let bas = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const w = Math.random() * 2 - 1;
        bas += (w - bas) * lerp(0.55, 0.08, Math.min(1, t * 2.2)); // l'aigu meurt d'abord
        d[i] = bas * Math.exp(-6.5 * t) * Math.min(1, i / 500);
      }
    }
    return b;
  }

  // -------------------------------------------------------------------------
  // place d'un son : { x, y, z }
  situer(ou, portee = 2.4) {
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = portee;
    p.rolloffFactor = 0.95;
    this.bouger(p, ou);
    return p;
  }

  bouger(p, { x, y, z }) {
    if (p.positionX) [p.positionX.value, p.positionY.value, p.positionZ.value] = [x, y, z];
    else p.setPosition(x, y, z);
  }

  // joue un son d'un ruban (« voix » ou « bruits ») ; rend de quoi l'arrêter ou le déplacer, ou null
  emettre(ruban, nom, ou, { force = 1, taux = 1, retard = 0, hors = false, portee, echo = 1 } = {}) {
    const place = FICHE[ruban][nom];
    if (!this.ready || !this.tampons[ruban] || !place) return null;
    const c = this.ctx;
    const [s, g, p] = [c.createBufferSource(), c.createGain(), this.situer(ou, portee)];
    s.buffer = this.tampons[ruban];
    s.playbackRate.value = taux;
    g.gain.value = force;
    s.connect(g).connect(p).connect(hors ? this.dehors : this.salle);
    if (!hors && echo) {
      const e = c.createGain();
      e.gain.value = echo;
      g.connect(e).connect(this.retour);
    }
    const t = c.currentTime + retard;
    s.start(t, Math.max(0, place[0] - 0.01), place[1] + 0.03);
    return {
      p, fin: t + place[1] / taux,
      taire: (d = 0.12) => {
        const m = c.currentTime;
        if (m < t) return s.stop(); // pas encore parti
        g.gain.setValueAtTime(force, m);
        g.gain.linearRampToValueAtTime(0, m + d);
        s.stop(m + d + 0.01);
      },
    };
  }

  // une des variantes, jamais deux fois la même de suite
  bruit(nom, ou, o = {}) {
    const n = (this.variantes ??= {})[nom] ??= Object.keys(FICHE.bruits).filter((k) => k.replace(/\d+$/, '') === nom).length;
    let i = 1 + Math.floor(Math.random() * n);
    if (n > 1 && i === this.derniers[nom]) i = 1 + (i % n);
    this.derniers[nom] = i;
    return this.emettre('bruits', nom + i, ou, { taux: hasard(0.95, 1.06), ...o });
  }

  // une voix de la salle ; elle se coupe quand la porte saute
  crier(nom, ou, o = {}) {
    const son = this.emettre('voix', nom, ou, { force: NIVEAUX.voix, taux: hasard(0.98, 1.03), ...o });
    if (son && !o.hors) this.bouches.push(son);
    return son;
  }

  rire(i, ou, o = {}) {
    const n = Object.keys(FICHE.voix).filter((k) => /^rire\d/.test(k)).length;
    return this.crier(`rire${1 + ((i + Math.floor(Math.random() * 2)) % n)}`, ou, { taux: TIMBRES[i % TIMBRES.length] * hasard(0.97, 1.03), ...o });
  }

  // -------------------------------------------------------------------------
  // boucles : musique (à la place du guitariste) et brouhaha (partout dans la salle)
  boucler(nom, sortie, depuis = 0) {
    const { marge, duree } = FICHE.boucles[nom];
    const s = this.ctx.createBufferSource();
    s.buffer = this.tampons[nom];
    s.loop = true;
    s.loopStart = marge;
    s.loopEnd = marge + duree;
    s.connect(sortie);
    s.start(0, marge + (depuis % duree));
    return s;
  }

  jouerMusique(vie) {
    const c = this.ctx;
    const nom = ORDRE[(this.morceau ??= 0) % ORDRE.length];
    if (!this.tampons[nom]) return;
    const { duree, pas } = FICHE.boucles[nom];
    // après la blague, l'air reprend là où il s'était arrêté, au début d'une phrase
    const debut = PHRASE * Math.round((this.reprise ?? 0) / PHRASE);
    this.reprise = 0;
    vie.tempo = pas / duree;
    const g = c.createGain();
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(NIVEAUX.musique, c.currentTime + 0.05);
    if (!this.boite) {
      this.boite = this.situer({ x: GUITARE.x, y: SOL + 0.9, z: GUITARE.z }, 4.5);
      this.boite.connect(this.salle);
    }
    g.connect(this.boite);
    const e = c.createGain();
    e.gain.value = 0.4;
    g.connect(e).connect(this.retour);
    this.air = { s: this.boucler(nom, g, debut / vie.tempo), g, t0: c.currentTime, debut, fin: c.currentTime + duree * TOURS - debut / vie.tempo };
  }

  // coupée net, la main à plat sur les cordes
  couperMusique(d = 0.025) {
    if (!this.air) return;
    const { s, g, debut, t0 } = this.air;
    const t = this.ctx.currentTime;
    this.reprise = debut + (t - t0) * this.tempo;
    g.gain.setTargetAtTime(0, t, d);
    s.stop(t + d * 8);
    this.air = null;
  }

  // les gestes suivent la musique : l'horloge du bar se cale doucement sur ce que l'on entend
  caler(vie, dt) {
    this.tempo = vie.tempo;
    const entendu = this.air.debut + (this.ctx.currentTime - this.air.t0) * vie.tempo;
    const e = entendu - vie.temps;
    vie.temps += Math.abs(e) > 3 ? e : e * Math.min(1, dt * 1.5);
    if (this.ctx.currentTime < this.air.fin) return;
    // fin du morceau : la salle applaudit, le musicien souffle un instant
    this.couperMusique(0.35);
    this.reprise = 0;
    this.morceau++;
    this.pauseMusique = this.ctx.currentTime + 3.2;
    this.crier(`ovation${1 + (this.morceau % 2)}`, { x: GUITARE.x - 0.6, y: SOL + 1.2, z: GUITARE.z + 2 }, { force: 0.22, portee: 5 });
  }

  // -------------------------------------------------------------------------
  // vrai une fois, quand « valeur » vient de changer
  change(cle, valeur) {
    const avant = this.suivi.get(cle);
    this.suivi.set(cle, valeur);
    return avant !== undefined && avant !== valeur;
  }

  // à chaque image : l'oreille, les murs, puis ce qui vient d'arriver
  update(dt, { joueur, camera, vie, porte, discussion } = {}) {
    if (!this.ready || !joueur) return;
    const P = (this.ou = joueur.pos);
    this.oreille(P, camera);
    this.cloisons(dt, P, porte);
    if (this.change('gestePorte', !!porte?.geste) && porte.geste) this.bruit('lance', PORTE, { hors: true, force: 0.5, taux: 0.6, retard: 0.2 });
    if (porte) this.porte(porte);
    if (discussion) this.causette(discussion);
    if (vie) this.soiree(vie, dt);
    this.oiseaux = (this.oiseaux ?? 3) - dt;
    if (this.oiseaux < 0) {
      this.oiseaux = hasard(5, 13);
      if (this.dedans < 0.3) this.birdSong();
    }
  }

  // on entend depuis la tête de l'enfant, dans le sens où l'on regarde
  oreille(P, camera) {
    const l = this.ctx.listener;
    camera.getWorldDirection(_v).setY(0).normalize();
    if (l.positionX) {
      [l.positionX.value, l.positionY.value, l.positionZ.value] = [P.x, P.y + 1.3, P.z];
      [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = [_v.x, 0, _v.z];
    } else {
      l.setPosition(P.x, P.y + 1.3, P.z);
      l.setOrientation(_v.x, 0, _v.z, 0, 1, 0);
    }
  }

  cloisons(dt, P, porte) {
    const S = COTES.salle;
    const dans = P.x > S.x0 && P.x < S.x1 && P.z > S.z0 && P.z < S.z1 + 0.1;
    this.ouvert = !porte ? 1 : porte.enfoncee ? clamp(porte.angle / 1.1, 0, 1) : 0;
    this.dedans = damp(this.dedans, dans ? 1 : 0, 6, dt);
    const loin = 1 / (1 + 0.1 * Math.max(0, Math.hypot(P.x - PORTE.x, P.z - PORTE.z) - 2) * (1 - this.dedans));
    const t = this.ctx.currentTime;
    // sur une échelle d'octaves : 380 Hz porte fermée, 2 600 Hz par la porte ouverte, tout à l'intérieur
    const f = lerp(lerp(Math.log2(380), Math.log2(2600), this.ouvert), Math.log2(19000), this.dedans);
    this.murs.frequency.setTargetAtTime(2 ** f, t, 0.03);
    this.passage.gain.setTargetAtTime(lerp(lerp(0.55, 0.8, this.ouvert) * loin, 1, this.dedans), t, 0.03);
    this.dehors.gain.setTargetAtTime(lerp(1, lerp(0.25, 0.5, this.ouvert), this.dedans), t, 0.1);
    this.vent.gain.setTargetAtTime(NIVEAUX.vent * (0.7 + 0.3 * Math.sin(t * 0.31) * Math.sin(t * 0.13)), t, 0.4);
  }

  porte(p) {
    const o = { hors: true, taux: 1, portee: 3.5 };
    if (this.change('coups', p.coups) && p.coups) {
      this.bruit(p.enfoncee ? 'casse' : 'coup', PORTE, { ...o, force: p.enfoncee ? 1 : 0.75 });
    }
    if (this.change('mur', p.claquee) && p.claquee) {
      this.bruit('mur', PORTE, { ...o, force: 0.8 });
      this.bruit('grince', PORTE, { ...o, force: 0.14, retard: 0.3 }); // discret : quelqu'un va parler
    }
    // éclats qui retombent : les premiers seulement
    for (const q of p.eclats.tombes.splice(0)) {
      if (this.ctx.currentTime < (this.eclatSuivant ?? 0)) continue;
      this.eclatSuivant = this.ctx.currentTime + 0.05;
      this.bruit('eclat', q, { hors: true, force: hasard(0.12, 0.35), taux: hasard(0.8, 1.35) });
    }
  }

  // Guilhem et Barnabé : une réplique à chaque prise de parole, l'un répond à l'autre
  causette(d) {
    const parle = d.surpris ? -1 : d.parle;
    if (!this.change('causette', parle)) return;
    this.mot?.taire(0.08);
    this.mot = null;
    if (parle < 0) return;
    if (parle === 1 && this.sujet === undefined) return; // une réponse attend sa question
    if (parle === 0) this.sujet = ((this.sujet ?? -1) + 1) % CAUSETTE.length;
    const { x, z } = PLACES[parle];
    this.mot = this.emettre('voix', CAUSETTE[this.sujet][parle], { x, y: 1.4, z }, { hors: true, force: 0.75, portee: 2, retard: 0.35 });
  }

  soiree(vie, dt) {
    const T = this.tampons;
    const c = this.ctx;
    const S = vie.silence;
    const muet = !!S && !S.rire; // le rire rend la soirée à la musique
    if (T.foule && !this.fond_) {
      this.fond_ = c.createGain();
      this.fond_.gain.value = 0;
      this.fond_.connect(this.salle);
      this.boucler('foule', this.fond_, Math.random() * 20);
    }
    // une vraie conversation par table : la même, prise à trois endroits
    if (T.tables && !this.tablees) this.tablees = vie.tables.map((t, k) => {
      const [g, p] = [c.createGain(), this.situer({ x: t.t.x, y: SOL + 1.2, z: t.t.z }, 1.3)];
      g.gain.value = 0;
      g.connect(p).connect(this.salle);
      this.boucler('tables', g, 20 * k + 3);
      return g;
    });
    this.tablees?.forEach((g, k) => g.gain.setTargetAtTime(muet ? 0 : NIVEAUX.table * (vie.tables[k].rire > 0 ? 0.4 : 1), c.currentTime, muet ? 0.03 : 0.5));
    this.fond_?.gain.setTargetAtTime(muet ? 0 : NIVEAUX.foule, c.currentTime, muet ? 0.05 : 0.9);
    this.bouches = this.bouches.filter((b) => b.fin > c.currentTime);
    if (this.change('silence', muet)) this.malaise(vie, muet);
    if (muet) this.couperMusique();
    else if (!this.air && !(c.currentTime < this.pauseMusique)) this.jouerMusique(vie);
    else if (this.air) this.caler(vie, dt);
    if (this.change('replique', S?.replique?.cle ?? '') && S?.replique) {
      this.emettre('voix', S.replique.cle, this.bouche(vie.conteur), { force: NIVEAUX.parole, portee: 4.5, echo: 0.4 });
      this.parole = { S, t: S.t, c: c.currentTime };
    }
    // image lente ou ralentie : la scène suit la voix, le rire part à la fin de la phrase
    if (S && this.parole?.S === S) S.t = Math.max(S.t, this.parole.t + c.currentTime - this.parole.c);

    vie.tables.forEach((t, k) => {
      const centre = { x: t.t.x, y: SOL + (t.t.h ?? TABLE.h), z: t.t.z };
      // rire de la table : une ou deux personnes, jamais deux tablées coup sur coup (quatre vrais rires : on les reconnaîtrait)
      if (this.change(`rire${k}`, t.rire > 0 && !S) && t.rire > 0 && !S && c.currentTime > (this.prochainRire ?? 0)) {
        this.prochainRire = c.currentTime + hasard(9, 16);
        const i = Math.floor(Math.random() * t.gens.length);
        this.rire(k * 3 + i, this.bouche(t.gens[i]), { retard: 0.05, force: NIVEAUX.voix * hasard(0.13, 0.2) });
        if (Math.random() < 0.5) this.rire(k * 3 + i + 2, this.bouche(t.gens[(i + 1) % t.gens.length]), { retard: hasard(0.3, 0.6), force: NIVEAUX.voix * hasard(0.09, 0.15) });
      }
      // les verres se touchent deux fois (trinquer, fete.js)
      if (this.change(`tchin${k}`, t.tchins)) {
        this.bruit('tchin', { ...centre, y: centre.y + 0.4 }, { force: 0.5 });
        this.bruit('tchin', { ...centre, y: centre.y + 0.4 }, { force: 0.35, retard: 0.45 });
        t.gens.forEach((p, i) => this.crier(SANTES[(t.tchins + k + i) % SANTES.length], this.bouche(p), { retard: 0.02 + 0.12 * i, force: NIVEAUX.voix * 0.9 }));
      }
    });
    // il entre : on le hèle
    if (this.change('accueil', vie.accueil > 0) && vie.accueil > 0) {
      const n = (this.saluts = (this.saluts ?? -1) + 1);
      [vie.bar[0], vie.tables[1].gens[0]].forEach((p, i) => this.crier(SALUTS[(n * 2 + i) % SALUTS.length], this.bouche(p), { retard: 0.4 + 1.3 * i, force: NIVEAUX.voix * 1.1, portee: 3 }));
    }
    // un verre reposé
    vie.gens.forEach((p, i) => {
      if (this.change(`tenu${i}`, !!p.tenu) && !p.tenu) this.bruit('pose', p.m.mainMonde(-1, _v), { force: 0.32 });
    });
    // le serveur tire une bière
    if (this.change('sert', !!vie.serveur.tenu) && vie.serveur.tenu && !muet) this.bruit('sert', this.bouche(vie.serveur), { force: 0.3 });
    // fléchettes
    const cible = { x: CIBLE.x, y: SOL + CIBLE.h, z: CIBLE.z };
    vie.fleches.forEach((f, i) => {
      if (!this.change(`fleche${i}`, f.ou)) return;
      if (f.ou === 'vol') this.bruit('lance', f.position, { force: 0.25 });
      else if (f.ou === 'cible') this.bruit('cible', cible, { force: 0.5 });
    });
    if (this.change('ovations', vie.ovations)) {
      const p = vie.lanceur;
      this.crier(`ovation${1 + (vie.ovations % 2)}`, { x: CIBLE.x + 1, y: SOL + 1.4, z: CIBLE.z + 2 }, { force: 0.2, retard: 0.12, portee: 4 });
      this.crier(vie.ovations % 2 ? 'giovanni-mille' : 'paul-mille', this.bouche(p), { retard: 0.35 });
    }
    // échecs : la pièce touche le plateau
    const phase = this.suivi.get('phase');
    if (this.change('phase', `${vie.echecs.phase}${vie.echecs.file?.length ?? ''}`) && phase?.startsWith('porte')) this.bruit('piece', { x: ECHECS.x, y: ECHECS.y + ECHECS.plateau, z: ECHECS.z }, { force: 0.4 });
    // tapes sur la table
    for (const q of vie.tapes.splice(0)) this.bruit('table', q, { force: 0.45 });
    // pas : le couple sur le temps, le serveur et le lanceur à leur allure
    if (this.change('temps', Math.floor(vie.temps)) && !muet) {
      const o = { force: 0.2, portee: 2 };
      this.bruit('pas', { x: DANSE.x, y: SOL, z: DANSE.z }, o);
      this.bruit('pas', { x: DANSE.x + 0.3, y: SOL, z: DANSE.z }, { ...o, retard: hasard(0.02, 0.06) });
    }
    for (const p of [vie.serveur, vie.lanceur]) {
      const M = this.suivi.get(p.m) ?? { x: p.m.pos.x, z: p.m.pos.z, d: 0 };
      M.d += Math.hypot(p.m.pos.x - M.x, p.m.pos.z - M.z);
      [M.x, M.z] = [p.m.pos.x, p.m.pos.z];
      if (M.d > 0.55) {
        M.d = 0;
        this.bruit('pas', p.m.pos, { force: 0.2, taux: hasard(0.85, 1) });
      }
      this.suivi.set(p.m, M);
    }
    // une chaise craque de temps en temps
    this.chaise = (this.chaise ?? 4) - dt;
    if (this.chaise < 0) {
      this.chaise = hasard(5, 14);
      const t = vie.tables[Math.floor(Math.random() * vie.tables.length)].t;
      this.bruit(Math.random() < 0.5 ? 'chaise' : 'craque', { x: t.x, y: SOL + 0.3, z: t.z }, { force: 0.16, taux: hasard(0.85, 1.1) });
    }
  }

  // la salle se tait, une chaise racle ; à la chute de la blague tout le monde rit, et la musique repart
  malaise(vie, debut) {
    this.chaise = 6;
    if (debut) {
      for (const b of this.bouches.splice(0)) b.taire(hasard(0.04, 0.12));
      this.bruit('chaise', { x: -4.4, y: SOL + 0.3, z: 1.6 }, { force: 0.3, retard: 0.35, taux: 0.95 });
    } else {
      this.crier('hilarite', { x: 0.2, y: SOL + 1.3, z: -0.6 }, { force: 0.42, portee: 5, taux: 1 });
      this.crier(FICHE.voix.papi ? 'papi' : 'rire3', this.bouche(vie.conteur), { force: NIVEAUX.voix * 0.8, taux: 1, portee: 3 }); // lui le premier, de son propre rire
      vie.tables.forEach((t, k) => this.rire(k * 2, this.bouche(t.gens[0]), { retard: 0.5 + 0.45 * k, force: NIVEAUX.voix * 0.18 }));
      this.prochainRire = this.ctx.currentTime + 9;
      this.pauseMusique = this.ctx.currentTime + 1.3; // on rit d'abord
    }
  }

  bouche(p) {
    const { x, z } = p.m.pos;
    return { x, y: SOL + (p.m.assise ?? 0.83) + 0.72, z };
  }

  // -------------------------------------------------------------------------
  // l'enfant : bottes sur le bois, sur le perron et dans la salle ; dehors, l'herbe du jeu
  pas(e) {
    if (e.y < 0.1) return this.step('grass', Math.min(1.4, e.v / 4));
    this.bruit('pas', e, { hors: true, force: 0.2 + 0.05 * Math.min(6, e.v), portee: 2 });
    if (Math.random() < 0.06) this.bruit('craque', e, { hors: true, force: 0.1, taux: 0.7 });
  }

  land(impact = 5, surface) {
    super.land(impact, surface);
    if (this.ou?.y > 0.1) this.bruit('pas', this.ou, { hors: true, force: Math.min(0.9, 0.3 + impact * 0.06), taux: 0.8 });
  }
}
