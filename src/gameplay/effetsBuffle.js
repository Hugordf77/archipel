// Ce que le guerrier buffle laisse dans le monde quand il frappe : le fil de lumière du fer, l'herbe qu'il fauche, la terre
// qu'il soulève, l'onde du séisme et l'éclat des yeux avant la prise. Les sons, les vibrations et la caméra sont dans
// entities/locomotion/feedback.js. Rien n'est créé d'une image à l'autre.
import { groundAt, waterDepth } from '../world/navigation.js';
import { matiereDuSol } from '../world/matieres.js';
import { FORME, majCalque } from '../render/particulesCoup.js';
import { FEU, chargerFeu } from '../render/feuCoup.js';
import { FeuHache } from './feuHache.js';
import { EffetsTirs } from './effetsTirs.js';
import { ORIGIN } from '../core/globals.js';
import { h } from '../ui/dom.js';

const ORANGE = [1, 0.46, 0.12]; // lumière que son feu jette autour
const FER = 0.5; // la traînée part d'ici sur le segment du col au bout : le fer, pas la hampe
const RAS = 1.1; // m : plus bas, le fer passe dans l'herbe
const LOIN = 45; // m : au-delà, ni herbe ni terre
const ROUGE = [1, 0.3, 0.12]; // éclat de la prise
const ETINCELLES = [12, 16, 24, 64, 80]; // arrachées à ses anneaux et à ses bracelets par chaque coup d'épée
const alea = (a, b) => a + Math.random() * (b - a);


export class EffetsBuffle {
  constructor(game) {
    this.game = game;
    this.hache = new FeuHache(); // flammes, étincelles et ruban du fer
    this.tirs = new EffetsTirs(this.hache); // ce qu'il envoie au loin
    this.trainee = this.hache.ruban;
    this.feu = this.hache.feu;
    this.foyers = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, t: 0, r: 0 })); // l'herbe qui brûle un instant
    this.foyer = 0;
    this.cine = 0; // 0 à 1 : la caméra se serre sur lui
    this.ralenti = { t: 0, duree: 0, k: 1 };
    this.pose = false; // le calque naît après nous (Game) : posée à la première image
    this.passe = [Infinity, Infinity];
    this.signe = 0;
    this._o = [0, 0, 0];
    this.cri = 0; // s de rugissement qui restent
    this.regard = 1; // force de la lueur des yeux
    this.haleine = 0;
    this.peur = 0; // 0 à 1 : l'écran se ferme, le cœur cogne
    this.battement = 0;
    this.pouls = 0;
    this.voile = h('div', { class: 'peur-ecran' });
    this.bandes = h('div', { class: 'cine-bandes' });
    document.body.append(this.voile, this.bandes);
    this.voileA = 0;
  }

  // sol sous un point : hauteur et matière
  sol(x, z, y) {
    const g = groundAt(x, z, y + 0.6);
    const s = (this._s ||= { y: 0, matiere: 'herbe' });
    s.y = g.y;
    s.matiere = matiereDuSol(g.surface, { chemin: g.deck ? null : this.game.chemins?.styleEn?.(x, z), eau: g.deck ? 0 : waterDepth(x, z) });
    return s;
  }

  // événements du buffle qui se voient au sol (Game.majBuffle)
  evenement(e) {
    const E = this.game.combat?.effets;
    if (!E) return;
    if (e.type === 'signe') this.signe = 0.42;
    if (e.type === 'arme' || e.type === 'signe') this.regard = Math.max(this.regard, e.lourd ? 9 : 5);
    if (e.type === 'cri' || e.type === 'rage') this.cri = e.type === 'cri' ? 1.7 : 3;
    if (e.type === 'charge') this.regard = 9;
    if (e.type === 'rompu') this.ralentir(0.5, 0.35);
    if (e.type === 'mort') this.ralentir(1.5, 0.3);
    if (e.coup) this.plaie(e, E);
    if (e.type === 'touche' || e.type === 'pare') {
      this.hache.touche(e.x, e.y + 0.9, e.z, e.dirX || 0, e.dirZ || 0, e.lourd);
      E.allumer(e.x, e.y + 0.9, e.z, ORANGE, e.lourd ? 7 : 4.5, 5, 0.28, true);
    }
    if (e.type === 'atterrit') {
      const s = this.sol(e.x, e.z, e.y);
      if (Number.isFinite(s.y)) this.mottes(e.x, s.y, e.z, s.matiere, 18, 0.7);
    }
    if (e.type === 'pas' && e.v > 4.5 && this.game.buffle?.enCombat) {
      const s = this.sol(e.x, e.z, e.y);
      if (Number.isFinite(s.y)) this.mottes(e.x, s.y, e.z, s.matiere, 7, 0.45);
    }
    if (e.type === 'traverse') return void this.parfaite(e, E);
    if (e.type === 'jaillit') return void this.faille(e, E);
    if (e.type === 'eclate') return void this.eclat(e, E);
    if (e.type === 'plante') {
      const s = this.sol(e.x, e.z, e.y);
      if (!Number.isFinite(s.y)) return;
      this.hache.gerbe(e.x, s.y + 0.1, e.z, 90, 0.9, 0, 0, s.y);
      this.feu.naitre(FEU.bouffee, e.x, s.y + 0.35, e.z, 0, 1.6, 0, 0.5, -1, 2.4, 0.5, 0.6, 1, s.y);
      return void this.mottes(e.x, s.y, e.z, s.matiere, 16, 0.7);
    }
    if (e.type === 'rattrape') {
      E.allumer(e.x, e.y, e.z, ORANGE, 5, 5, 0.2, true);
      return void this.hache.gerbe(e.x, e.y, e.z, 40, 0.6, 0, 0, this.game.buffle.y);
    }
    if (e.type !== 'sol' && e.type !== 'onde') return;
    const s = this.sol(e.x, e.z, e.y);
    if (!Number.isFinite(s.y)) return;
    if (e.type === 'onde') return void E.anneau(e.x, s.y, e.z, s.matiere, 22);
    const c = (this._c ||= { nx: 0, ny: 1, nz: 0, vx: 0, vy: -14, vz: 0, r: -1, g: 0, b: 0, sol: true });
    Object.assign(c, { x: e.x, y: s.y, z: e.z, matiere: s.matiere });
    E.impact(c, 1.6);
    E.anneau(e.x, s.y, e.z, s.matiere, 26);
    this.mottes(e.x, s.y, e.z, s.matiere, 34, 1);
    if (s.matiere !== 'eau') this.brasier(e.x, s.y, e.z);
    E.allumer(e.x, s.y + 0.6, e.z, ORANGE, 9, 8, 0.5, true);
    this.game.islands?.herbe?.cut(e.x, e.z, 1.9);
    this.game.petiteFaune?.effrayer(e.x, e.z, 14);
  }

  // l'épée l'a touché : un éclat à l'endroit de la plaie, des étincelles et des touffes de poil dans le sens de la lame, de la poussière
  // qui sort de sa robe. Le coup se lit là où il porte : son corps garde ses couleurs
  plaie(e, E) {
    const b = this.game.buffle;
    const P = this.game.player.pos;
    const tient = e.type === 'tient';
    const k = Math.min(1.3, e.force * (tient ? 1.6 : 1));
    this.rougeur = Math.max(this.rougeur || 0, tient ? 0.35 : Math.min(1, 0.55 + 0.45 * k));
    // le bout de la lame peut l'avoir dépassé : la plaie est sur son corps, du côté du joueur
    const l = Math.hypot(P.x - b.x, P.z - b.z) || 1;
    const [ux, uz] = [(P.x - b.x) / l, (P.z - b.z) / l];
    const de = Math.max(-0.4, Math.min(0.4, (e.x - b.x) * uz - (e.z - b.z) * ux));
    const x = b.x + ux * 0.58 + uz * de;
    const z = b.z + uz * 0.58 - ux * de;
    const y = Math.max(b.y + 1.15, Math.min(b.y + 2.2, e.y));
    const n5 = Math.min(5, Math.max(1, e.coup || 1)) - 1;
    E.allumer(x + ux * 0.45, y, z + uz * 0.45, [1, 0.74, 0.46], tient ? 4 : 6 + 9 * k, 1.7 + 0.7 * k, 0.12 + 0.1 * k, true);
    const large = tient ? 0.28 : 0.3 + 0.45 * k * k;
    E.particules.naitre(FORME.eclat, x + ux * 0.4, y, z + uz * 0.4, 0, 0, 0, 0.09 + 0.07 * k, 0, 1, large, large * 0.7, 1, 0.86, 0.62, 1.2);
    if (tient) this.hache.gerbe(x, y, z, 16, 0.45, e.dx, e.dz, b.y); // le coup glisse sur ses bracelets et ses anneaux
    else this.hache.gerbe(x, y, z, ETINCELLES[n5] * (b.cerveau.phase === 2 ? 1.5 : 1), 0.38 + 0.32 * k, e.dx * (0.6 + k), e.dz * (0.6 + k), b.y); // sa colère couve : il en sort davantage
    const n = Math.round((tient ? 8 : 26) * k);
    for (let i = 0; i < n; i++) {
      const v = alea(1.2, 5) * (0.6 + 0.4 * k);
      const c = alea(0.6, 1.5);
      E.particules.naitre(FORME.grain, x + alea(-0.12, 0.12), y + alea(-0.15, 0.15), z + alea(-0.12, 0.12),
        e.dx * v + ux * alea(0, 1.6) + alea(-1.1, 1.1), alea(-0.4, 2.8), e.dz * v + uz * alea(0, 1.6) + alea(-1.1, 1.1),
        alea(0.5, 1.1), 5.5, 3.2, alea(0.006, 0.017), 0, 0.34 * c, 0.21 * c, 0.13 * c, 1, 0, b.y, 0.05);
    }
    for (let i = 0; i < 5 * k; i++) {
      const v = alea(0.5, 1.8);
      E.particules.naitre(FORME.voile, x, y, z, e.dx * v + alea(-0.5, 0.5), alea(0, 0.8), e.dz * v + alea(-0.5, 0.5),
        alea(0.35, 0.6), 0.4, 3, 0.12, alea(0.3, 0.5), 0.42, 0.31, 0.24, 0.32, 0.2, -Infinity, 0, alea(-0.6, 0.6));
    }
  }

  // à peine une chaleur sur tout son corps, partie en un cinquième de seconde
  rougir(b, dt) {
    if (!this.rougeur) return;
    const u = b.corps.material.uniforms.uEmissive;
    const k = this.rougeur;
    this.rougeur = k < 0.02 ? 0 : k * Math.exp(-9 * dt);
    u?.value.setRGB(0.07 * this.rougeur, 0.02 * this.rougeur ** 2, 0.01 * this.rougeur ** 2);
  }

  // esquive au dernier instant : le fer lui passe au travers, le temps se retient, l'air claque autour de lui
  parfaite(e, E) {
    const g = this.game;
    const y = e.y + 0.75;
    const b = g.buffle;
    const vx = e.x - b.x, vz = e.z - b.z;
    const l = Math.hypot(vx, vz) || 1;
    E.allumer(e.x, y, e.z, [0.75, 0.88, 1], 5, 6, 0.3, true);
    // un anneau de vent, debout face au coup, et les grains de lumière qu'il chasse
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const dx = (-vz / l) * c, dz = (vx / l) * c;
      const v = alea(4.5, 6.5);
      E.particules.naitre(FORME.voile, e.x + dx * 0.35, y + s * 0.35, e.z + dz * 0.35, dx * v, s * v, dz * v, alea(0.28, 0.45), 0, 5, 0.1, 0.55, 0.88, 0.93, 1, 0.3, 0.3, -Infinity, 0, alea(-1, 1));
      if (i % 2) E.particules.naitre(FORME.grain, e.x + dx * 0.3, y + s * 0.3, e.z + dz * 0.3, dx * v * 1.7, s * v * 1.7, dz * v * 1.7, alea(0.35, 0.7), 1.5, 3, alea(0.006, 0.011), 0, 0.8, 0.92, 1, 0.9, 1);
    }
    g.locoFx?.buffle?.(e);
    // le temps ne se retient pas à chaque fois : cela doit rester un moment
    if (this.temps - (this.parfaitT ?? -9) < 2.4) return;
    this.parfaitT = this.temps;
    this.ralentir(0.55, 0.2);
  }

  // la faille perce : la terre saute, le feu en sort
  faille(e, E) {
    const s = this.sol(e.x, e.z, e.y);
    if (!Number.isFinite(s.y) || s.matiere === 'eau') return;
    this.tirs.jaillit(e.x, s.y, e.z, this.game.buffle.cerveau.phase === 2 ? 0.85 : 1);
    this.mottes(e.x, s.y, e.z, s.matiere, 9, 0.75);
    E.allumer(e.x, s.y + 0.8, e.z, ORANGE, 6, 7, 0.3, false);
    this.game.islands?.herbe?.cut(e.x, e.z, 0.8);
    this.game.petiteFaune?.effrayer(e.x, e.z, 6);
  }

  // le bloc de terre éclate
  eclat(e, E) {
    const s = this.sol(e.x, e.z, e.y);
    const y = Number.isFinite(s.y) ? s.y : e.y;
    this.hache.brasier(e.x, Math.max(y, e.y - 0.5), e.z, 1);
    this.mottes(e.x, Math.max(y, e.y - 0.3), e.z, 'terre', 44, 1);
    E.allumer(e.x, e.y + 0.4, e.z, ORANGE, 9, 8, 0.4, true);
    if (e.y - y < 1.2) this.game.islands?.herbe?.cut(e.x, e.z, 1.6);
  }

  // un sabot qui fend l'air ou la hache qui vole : le vent, la poussière
  souffleSabots(b, E, dt) {
    const g = b.cerveau.geste;
    if (b.vol.vif) {
      this.volT = (this.volT || 0) - dt;
      if (this.volT <= 0) {
        this.volT = 0.2;
        const p = b.vol.p;
        this.game.locoFx?.buffle?.({ type: 'siffle', x: p.x, y: p.y, z: p.z, lourd: true });
        const s = this.sol(p.x, p.z, p.y);
        if (Number.isFinite(s.y)) this.mottes(p.x, s.y, p.z, s.matiere, 3, 0.3);
      }
    }
    if (!g?.actif || !g.G.par.startsWith('pied') || g.t < g.actif[0] - 0.05 || g.t > g.actif[1]) return;
    const o = b.partie('piedD', this._o);
    for (let i = 0; i < 2; i++) E.particules.naitre(FORME.voile, o[0] + alea(-0.15, 0.15), o[1] + alea(-0.15, 0.15), o[2] + alea(-0.15, 0.15), alea(-0.4, 0.4), alea(-0.2, 0.5), alea(-0.4, 0.4), alea(0.25, 0.5), 0, 3, 0.16, 0.5, 0.86, 0.8, 0.7, 0.32, 0.4, -Infinity, 0, alea(-1, 1));
    if (g.nom === 'perche' || g.nom === 'tornade') this.hache.etincelle(o[0], o[1], o[2], alea(-2, 2), alea(0, 2), alea(-2, 2), 0.9, b.y);
  }

  // le fer s'écrase (feuHache.js), puis l'herbe brûle un moment tout autour
  brasier(x, y, z) {
    this.hache.brasier(x, y, z, this.game.buffle?.cerveau?.phase === 2 ? 1.45 : 1.2);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = alea(0.2, 1.3);
      const f = this.foyers[(this.foyer = (this.foyer + 1) % this.foyers.length)];
      f.x = x + Math.cos(a) * r;
      f.z = z + Math.sin(a) * r;
      f.y = groundAt(f.x, f.z, y + 0.6).y;
      f.t = Number.isFinite(f.y) ? alea(0.9, 2) : 0;
    }
  }

  // tout le feu de l'image : le fer qui flambe, l'herbe qui brûle, les braises de la colère
  bruler(b, E, dt) {
    const F = this.feu;
    for (const f of this.foyers) {
      if (f.t <= 0) continue;
      f.t -= dt;
      f.r -= dt;
      if (f.r > 0) continue;
      f.r = alea(0.1, 0.18);
      F.naitre(FEU.flamme, f.x + alea(-0.15, 0.15), f.y - 0.03, f.z + alea(-0.15, 0.15), 0, 0, 0, alea(0.5, 1.1), 0, 1, alea(0.22, 0.52) * Math.min(1, 0.35 + f.t), 0.08, alea(0.85, 1.05), f.y - 0.05);
    }
    const arc = b.balaye || b.brule ? b.arc.liste : null;
    if (arc) {
      const fort = (b.balaye ? 1 : 0.55) * (b.cerveau.phase === 2 ? 1.3 : 1);
      this.hache.solBas = b.y;
      const p = this.hache.passage(arc, dt, fort);
      if (p) E.allumer(p[0], p[1], p[2], ORANGE, (4.5 + Math.random()) * fort, 6, 0.18, false);
    } else this.hache.bout = null;
    // le fer traîné : une gerbe d'étincelles derrière lui, la terre qui s'ouvre, et une ligne de braises qui marque son passage
    const R = b.racle;
    if (R.k > 0 && R.v > 0.4) {
      const y = groundAt(R.x, R.z, R.y + 0.8).y;
      if (Number.isFinite(y) && R.y - y < 0.25) {
        const vite = Math.min(1, R.v / 9);
        if (this.hache.racle(R, y, dt, b.cerveau.phase === 2)) this.mottes(R.x, y, R.z, this.sol(R.x, R.z, R.y).matiere, 2, 0.28 + 0.25 * vite);
        E.allumer(R.x, y + 0.3, R.z, ORANGE, 0.8 + 2.4 * vite, 3, 0.1, false);
        this.racleT = (this.racleT || 0) - dt;
        if (this.racleT <= 0) {
          this.racleT = 0.2;
          this.game.locoFx?.buffle?.({ type: 'racle', x: R.x, y, z: R.z, v: R.v });
        }
      }
    }
    // passé la mi-vie, il fume et des braises s'échappent de lui
    if (b.cerveau.phase === 2 && b.enCombat) {
      this.braiseT = (this.braiseT || 0) - dt;
      if (this.braiseT <= 0) {
        this.braiseT = 0.05;
        F.naitre(FEU.braise, b.x + alea(-0.6, 0.6), b.y + (b.foulee?.saut || 0) + alea(0.6, 2.8), b.z + alea(-0.6, 0.6), alea(-0.3, 0.3), alea(0.6, 1.6), alea(-0.3, 0.3), alea(0.9, 1.8), -0.4, 0.8, alea(0.01, 0.022), 0, alea(0.55, 0.9));
      }
    }
  }

  // --- mise en scène -------------------------------------------------------
  // le joueur est-il aux prises avec lui, à pied ?
  duel() {
    const g = this.game;
    const b = g.buffle;
    return !!b?.enCombat && !!g.vie?.active && Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z) < 30;
  }

  // le temps se retient : duree en secondes vraies, k : la vitesse gardée au plus creux
  ralentir(duree, k) {
    const r = this.ralenti;
    if (r.t > 0 && r.k < k) return;
    r.t = r.duree = duree;
    r.k = k;
  }

  // vitesse du monde à cette image (Game.frame)
  rythme(brut) {
    const r = this.ralenti;
    if (r.t <= 0) return 1;
    r.t -= brut;
    const u = Math.min(1, Math.max(0, r.t / r.duree));
    return 1 - (1 - r.k) * Math.min(1, u * 3, (1 - u) * 8 + 0.4);
  }

  scene(b, d) {
    const C = b.cerveau;
    const G = C.geste;
    const entree = this.cri > 0 && (G?.nom === 'cri' || G?.nom === 'rage');
    const fin = C.etat === 'mort' && C.mortT < 2.4;
    let but = 0;
    if (d < 18) {
      if (entree || fin) but = 1;
      // les grands coups : il emplit l'image pendant l'élan, et la caméra se rouvre avant le choc
      else if (G?.G.lourd && G.actif && G.t < G.actif[0] - 0.12) but = 0.7;
    }
    // l'esquive parfaite : la caméra plonge sur eux deux
    if (this.temps - (this.parfaitT ?? -9) < 0.22) but = Math.max(but, 0.9);
    this.cine = but;
    // au sommet d'un salto ou d'un bond, un battement de cœur : on le voit suspendu, puis il tombe
    const s = G?.salto || (G?.nom === 'bond' ? G.saute : null);
    if (s && G.G.lourd && !G.suspendu && G.t > s[0] + (s[1] - s[0]) * 0.36) {
      G.suspendu = true;
      // pas à chaque figure : le temps retenu doit rester un événement
      if (d < 14 && this.temps - (this.suspenduT ?? -9) > 4) {
        this.suspenduT = this.temps;
        this.ralentir(0.26, 0.4);
      }
    }
    const on = d < 25 && (entree || fin || !!this.game.portrait?.actif);
    if (on !== this.bandesOn) this.bandes.classList.toggle('on', (this.bandesOn = on));
  }

  // la terre arrachée : des mottes qui montent haut et retombent, et la poussière qu'elles laissent
  mottes(x, y, z, matiere, n, force) {
    const E = this.game.combat?.effets;
    if (!E) return;
    const c = E.couleurSol(matiere === 'herbe' ? 'terre' : matiere, E._c);
    const { r, g, b } = c;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = alea(1, 5.5) * force;
      const l = alea(0.35, 0.75); // la terre du dessous est sombre
      const t = alea(0.035, 0.12) * (0.55 + 0.45 * force);
      E.particules.naitre(FORME.grain, x + Math.cos(a) * 0.35 * force, y + 0.08, z + Math.sin(a) * 0.35 * force, Math.cos(a) * v, alea(2.5, 9.5) * force, Math.sin(a) * v,
        alea(0.8, 1.6), 15, 0.5, t, 0, r * l, g * l, b * l, 1, 0, y, 0.25);
    }
    for (let i = 0; i < n / 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = alea(0.6, 3.4) * force;
      E.particules.naitre(FORME.voile, x, y + 0.15, z, Math.cos(a) * v, alea(1.2, 4.2) * force, Math.sin(a) * v,
        alea(0.9, 1.7), 1.2, 2.6, 0.3 * force, alea(0.7, 1.4) * force, r * 0.8, g * 0.8, b * 0.8, 0.55, 0.4, -Infinity, 0, alea(-0.5, 0.5));
    }
  }

  // herbe couchée (Game.updateGrass)
  coucher(add) {
    const b = this.game.buffle;
    if (!b?.objet?.visible || !b.charge) return;
    if (this.cri > 0) add(b.x, b.z, 8, 0.9);
    else if (b.enCombat) add(b.x, b.z, 2.3, 1);
    else add(b.x, b.z, 1.2, 1);
    if (b.racle.k > 0) add(b.racle.x, b.racle.z, 0.7, 1);
    if (b.balaye && b.lame) add(b.lame.pointe[0], b.lame.pointe[2], 2.6, 1);
  }

  update(dt) {
    const g = this.game;
    const b = g.buffle;
    const T = this.trainee;
    if (!this.pose && g.overlayScene) {
      g.overlayScene.add(...this.hache.maillages, ...this.tirs.maillages);
      this.pose = true;
    }
    this.temps = (this.temps || 0) + dt;
    if (g.pipeline) {
      this.hache.update(b?.gel > 0 ? dt * 0.25 : dt, g.pipeline, g.camera, ORIGIN);
      const r = g.rig;
      g.pipeline.secousse = b?.enCombat && r ? 1 - 0.9 * Math.min(1, (r.shakeAmp + r.grondeAmp) / 0.04) : 1;
    }
    g.ui?.ennemi?.suivre(b, dt, !g.creation?.actif && !g.titre?.actif);
    if (b?.corps) this.rougir(b, dt);
    if (!b?.objet?.visible) {
      this.cine = 0;
      if (this.bandesOn) this.bandes.classList.toggle('on', (this.bandesOn = false));
      if (T.n) T.vider();
      this.effroi(0, dt);
      return;
    }
    const P = g.player.pos;
    const pres = Math.hypot(b.x - P.x, b.z - P.z) < LOIN;
    if (b.gel <= 0) T.vieillir(dt);
    if ((b.balaye || b.brule) && pres) T.ajouter(b.arc.liste, dt, FER);
    if (b.balaye && pres) this.faucher(b.arc.liste);
    if (this.pose && g.pipeline) {
      majCalque(T.uniforms, g.pipeline, g.camera);
      T.uniforms.uForce.value = b.brule ? 0.75 : 1;
    }
    T.dessiner(P);
    this.menace(b, Math.hypot(b.x - P.x, b.z - P.z), dt);
    this.scene(b, Math.hypot(b.x - P.x, b.z - P.z));
    const E = g.combat?.effets;
    if (!E || !pres) return;
    this.bruler(b, E, dt);
    this.flammesDesYeux(b, dt);
    this.feu.montrer(ORIGIN);
    const G = (this._G ||= {
      mottes: (x, y, z, n, f) => this.mottes(x, y, z, 'terre', n, f),
      passer: (x, y, z, l) => {
        g.islands?.herbe?.cut(x, z, l);
        g.petiteFaune?.effrayer(x, z, 5);
      },
    });
    G.E = E;
    G.pipeline = g.pipeline;
    G.camera = g.camera;
    this.tirs.update(b, dt, P, G);
    this.souffleSabots(b, E, dt);
    if (this.signe > 0) this.yeux(b, E, dt);
    if (b.enCombat) this.souffler(b, E, dt);
    if (b.onde) this.vague(b.onde, E, dt);
  }

  // ce qui fait peur : ses yeux brûlent, son cri fait vibrer l'air, l'écran se ferme et le cœur cogne
  menace(b, d, dt) {
    const g = this.game;
    const C = b.cerveau;
    const combat = b.enCombat;
    if (d < 60) {
      g.audio?.chargerChocs?.();
      chargerFeu();
    }
    // les yeux : braises au repos, brasier quand il arme un coup, et pour de bon passé la mi-vie
    const base = !combat ? 1 : C.phase === 2 ? 5.5 : 2.4;
    this.regard += (base - this.regard) * (1 - Math.exp(-2.2 * dt));
    const u = b.corps.material.uniforms.uLumiereK;
    if (u) u.value = this.regard;
    if (this.cri > 0) {
      // la première demi-seconde, il inspire
      const plein = (C.geste?.nom === 'cri' || C.geste?.nom === 'rage') && b.cri.visible;
      if (plein && d < 40 && g.locoFx.shakeOn) {
        const k = Math.max(0, 1 - d / 40);
        g.rig.gronder?.(0.06 * k);
        g.rig.coup?.(5 * k);
      }
      if (plein && !this.envolee) {
        this.envolee = true;
        g.petiteFaune?.effrayer(b.x, b.z, 30); // tout ce qui vole s'enfuit
      }
      if (plein) this.regard = 8;
      this.cri -= dt;
    } else this.envolee = false;
    const G = C.geste;
    const arme = G?.G.actif && G.t < G.actif[1] ? (G.G.lourd ? 0.85 : 0.6) : 0;
    let but = 0;
    if (combat && d < 24 && g.vie?.active) {
      but = 0.28 + 0.12 * (C.phase - 1);
      if (d < 9) but = Math.max(but, arme);
      if (C.etat === 'charge' || G?.nom === 'gratte' || G?.nom === 'recharge') but = 0.9;
      if (this.cri > 0) but = 1;
      if (g.vie.v.pv <= 3) but = Math.min(1, but + 0.25);
    }
    this.effroi(but, dt);
  }

  effroi(but, dt) {
    this.peur += (but - this.peur) * (1 - Math.exp(-(but > this.peur ? 7 : 1.6) * dt));
    this.pouls *= Math.exp(-6 * dt);
    if (this.peur > 0.2) {
      this.battement -= dt;
      if (this.battement <= 0) {
        this.battement = 1 - 0.55 * this.peur;
        this.pouls = 1;
        this.game.audio?.coeur?.(0.35 + 0.65 * this.peur);
      }
    }
    const a = this.peur < 0.01 ? 0 : Math.round(Math.min(1, this.peur * (0.72 + 0.28 * this.pouls)) * 50) / 50;
    if (a !== this.voileA) this.voile.style.opacity = this.voileA = a;
  }

  // son haleine : une bouffée à chaque souffle, épaisse quand il se retient de frapper ou qu'il rugit
  souffler(b, E, dt) {
    this.haleine -= dt;
    if (this.haleine > 0) return;
    const crie = this.cri > 0 && b.cri.visible;
    this.haleine = crie ? 0.05 : 1.5 - 0.6 * (b.cerveau.phase - 1);
    const o = b.mufle(this._o);
    const s = Math.sin(b.cap);
    const c = Math.cos(b.cap);
    for (let i = 0; i < (crie ? 2 : 7); i++) {
      const v = crie ? alea(3, 7) : alea(0.8, 2.2);
      E.particules.naitre(FORME.voile, o[0], o[1], o[2], s * v + alea(-0.4, 0.4), alea(-0.5, 0.35), c * v + alea(-0.4, 0.4),
        alea(0.5, 1), -0.4, 2.6, 0.07, alea(0.25, 0.5), 0.93, 0.93, 0.95, crie ? 0.3 : 0.36, 0.4, -Infinity, 0, alea(-1, 1));
    }
  }

  // le fer dans l'herbe : un passage tous les 0,5 m, et ce qu'il arrache
  faucher(arc) {
    const g = this.game;
    for (const s of arc) {
      const x = s.pointe[0];
      const y = s.pointe[1];
      const z = s.pointe[2];
      if (Math.hypot(x - this.passe[0], z - this.passe[1]) < 0.5) continue;
      this.passe[0] = x;
      this.passe[1] = z;
      const f = this.sol(x, z, y);
      if (!Number.isFinite(f.y) || y - f.y > RAS) continue;
      g.islands?.herbe?.cut(x, z, 0.62);
      g.petiteFaune?.effrayer(x, z, 2.2);
      const E = g.combat?.effets;
      if (!E || y - f.y > 0.6) continue;
      const c = E.couleurSol(f.matiere, E._c);
      for (let i = 0; i < 3; i++) {
        E.particules.naitre(FORME.grain, x, f.y + 0.1, z, alea(-1.4, 1.4), alea(0.8, 2.4), alea(-1.4, 1.4), alea(0.4, 0.8), 9.81, 1.6, alea(0.008, 0.018), 0, c.r, c.g, c.b, 0.9, 0.3, f.y, 0.2);
      }
    }
  }

  // ses yeux en feu : une petite flamme dans chacun, qui monte et s'étire derrière sa tête ; elle gronde quand il arme, davantage en rage
  flammesDesYeux(b, dt) {
    if (!b.enCombat) return;
    const C = b.cerveau;
    const g = C.geste;
    const arme = g?.actif && g.t < g.actif[1] ? 1 : 0;
    this.ardeur = (this.ardeur ?? 0.6) + ((C.phase === 2 ? 1.25 : 0.8) + 0.35 * arme - (this.ardeur ?? 0.6)) * (1 - Math.exp(-6 * dt));
    // la prise s'annonce : ils flambent plus haut encore
    const k = this.ardeur + (this.signe > 0 ? 1 : 0);
    this.oeilT = (this.oeilT || 0) - dt;
    const nait = this.oeilT <= 0;
    if (nait) this.oeilT = 0.03;
    const yeux = (this._yeux ||= [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]);
    const cx = Math.cos(b.cap);
    const cz = -Math.sin(b.cap);
    for (let i = 0; i < 2; i++) {
      const cote = i ? 1 : -1;
      const o = b.oeil(cote, this._o);
      const Y = yeux[i];
      // sa tête bouge : les flammes la suivent, et s'étirent en arrière
      const f = dt > 1e-4 ? 1 - Math.exp(-14 * dt) : 0;
      for (let a = 0; a < 3; a++) {
        const v = f ? (o[a] - Y[a]) / dt : 0;
        if (Math.abs(v) < 30) Y[a + 3] += (Math.max(-2.5, Math.min(2.5, v)) - Y[a + 3]) * f;
        Y[a] = o[a];
      }
      // la prunelle suit l'œil : elle ne vit que le temps d'une image
      if (dt > 0) this.feu.naitre(FEU.prunelle, o[0], o[1], o[2], 0, 0, 0, 0.001, 0, 1, 0.1 * (0.85 + 0.15 * k) * alea(0.93, 1.07), 0, 1);
      if (!nait) continue;
      const d = cote * alea(0, 0.2);
      // tête lancée : flamme plus brève, sinon elle traîne sur la joue
      const vite = 1 + 1.3 * Math.hypot(Y[3], Y[4], Y[5]);
      this.feu.naitre(FEU.oeil, o[0], o[1] - 0.01, o[2], cx * d + Y[3] * 0.85, alea(0.15, 0.35) + Math.max(0, Y[4]), cz * d + Y[5] * 0.85, alea(0.1, 0.2) / vite, -1, 1.2, alea(0.035, 0.058) * (0.5 + 0.5 * k), 0.012, alea(0.85, 1.05));
      if (Math.random() < 0.05 * k) this.feu.naitre(FEU.braise, o[0], o[1], o[2], alea(-0.4, 0.4) - Y[3] * 0.3, alea(0.7, 1.5), alea(-0.4, 0.4) - Y[5] * 0.3, alea(0.5, 1), -0.5, 1, alea(0.006, 0.011), 0, alea(0.7, 0.95));
    }
  }

  // le signe de la prise, propre à elle seule : ses yeux s'allument
  yeux(b, E, dt) {
    this.signe -= dt;
    this.yeuxT = (this.yeuxT || 0) - dt;
    if (this.yeuxT > 0) return;
    this.yeuxT = 0.07;
    for (const cote of [-1, 1]) {
      const o = b.oeil(cote, this._o);
      E.particules.naitre(FORME.eclat, o[0], o[1], o[2], 0, 0, 0, 0.2, 0, 1, 0.34, 0.3, ROUGE[0], ROUGE[1], ROUGE[2], 1.1);
    }
  }

  // l'onde qui court : une crête de terre basse, qu'on voit venir et qu'on saute
  vague(o, E, dt) {
    this.vagueT = (this.vagueT || 0) - dt;
    if (this.vagueT > 0) return;
    this.vagueT = 0.045;
    const n = Math.round(9 + o.r * 2.2);
    const a0 = Math.random() * 6.28;
    const s = this.sol(o.x, o.z, o.y);
    const c = E.couleurSol(s.matiere === 'herbe' ? 'terre' : s.matiere, E._c);
    const { r, g, b } = c;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const x = o.x + Math.cos(a) * o.r;
      const z = o.z + Math.sin(a) * o.r;
      const y = groundAt(x, z, o.y + 0.8).y;
      if (!Number.isFinite(y) || Math.abs(y - o.y) > 1.5) continue;
      E.particules.naitre(i % 2 ? FORME.voile : FORME.grain, x, y + 0.06, z, Math.cos(a) * 3.2, alea(0.7, 1.9), Math.sin(a) * 3.2,
        alea(0.3, 0.55), i % 2 ? 1.5 : 9.81, 3, i % 2 ? 0.16 : alea(0.012, 0.028), i % 2 ? 0.3 : 0, r, g, b, i % 2 ? 0.5 : 0.95, 0.2, i % 2 ? -Infinity : y, 0.2, alea(-1, 1));
    }
  }
}
