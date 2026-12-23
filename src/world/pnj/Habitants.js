// Habitants : les PNJ posés dans le monde, qui déambulent dans le périmètre de leur bourg, regardent le
// joueur quand ils le voient, portent leur nom au-dessus de la tête et lui parlent. Un bourg = un centre, un
// rayon (son périmètre) et des génomes (PNJ nommés de son île, villageois tirés au hasard). Ses PNJ
// apparaissent quand le joueur approche (et que le sol de l'île est chargé), et disparaissent quand il
// s'éloigne. Coordonnées absolues (le groupe racine du monde porte l'origine flottante, comme la faune).
//
// Comportement (machine à états) :
//   repos     immobile quelques secondes, puis choisit un but dans le périmètre de son bourg (terre ferme,
//             ni eau ni obstacle)
//   marche    va vers le but, dans l'axe du corps, à l'allure de sa démarche et de sa taille ; revient au repos
//             si le chemin est barré (eau, obstacle, pente, joueur juste devant)
//   regarde   le joueur est dans son champ de vision (VUE) : il s'arrête, tourne la tête vers lui, puis le
//             corps quand la tête n'y suffit plus ; il le suit des yeux tant qu'il reste près, puis reprend
//             sa balade après un temps
//   parle     conversation (E près de lui) : il se tourne vers le joueur et dit ses répliques une à une
//             (bulle au-dessus de son nom, dialogues.js) ; elle s'arrête à la dernière ou si l'on s'éloigne
//
// Périmètre : réglable par bourg (centre et rayon) dans le mode Création, outil « PNJ » ; enregistré dans
// src/world/bourgs.json (données du monde, POST /__bourgs en dev, vite.config.js), hors sauvegarde du joueur.
// Pas encore d'horaires (E7).
import * as THREE from 'three';
import { PnjSculpte } from '../../entities/pnj/PnjSculpte.js';
import { GENOME as VIEUX_VILLAGEOIS } from '../../models/pnj/vieux-villageois/genome.js';
import { GENOME as GUILHEM } from '../../models/pnj/guilhem/genome.js';
import { genererGenome } from '../../entities/pnj/genome.js';
import { mulberry32, hashString } from '../../core/random.js';
import { groundAt, waterDepth, obstacleAt, canStand, projectCurved } from '../navigation.js';
import { ZONE_BY_ID } from '../archipel.js';
import { GENOMES_NOMMES } from './nommes.js';
import { nomsVillageois, metierDe, repliques } from './dialogues.js';
import REGLAGES_FICHIER from '../bourgs.json';

// Champ de vision : distance à laquelle un PNJ remarque le joueur, demi-angle de son regard (rad), distance
// à laquelle il le perd de vue, temps qu'il le suit encore des yeux après
export const VUE = { distance: 9, demiAngle: 1.9, perdu: 12, apres: 1.6 };
// Distances (m) : au-delà de detail, version allégée ; au-delà de visible, rien ; au-delà de simulation, une
// image sur trois ; au-delà de apparition, le bourg se défait (il se refait à moins de apparition − 40 m)
export const DISTANCES = { detail: 20, visible: 150, simulation: 60, apparition: 260 };
// FOULE (06/12/2026, « densité de PNJ réglable et vraiment grosse », sans lag) : densité = multiplicateur
// des villageois de chaque bourg (réglage « Habitants », state.settings.pnj, de 0,5 à 12) ; au plus
// affiches PNJ dessinés (les plus proches, revu toutes les 0,5 s), constructions de PNJ limitées à
// budgetMs par image (la version lointaine d'abord, la détaillée en approchant)
export const FOULE = { densiteMax: 12, affiches: 90, budgetMs: 3 };
// Marche : vitesse d'un adulte (m/s, × allure du génome × échelle du corps), virage (1/s), rayon du corps,
// distance du pas regardé devant soi, pas d'une balade (m, au plus)
export const MARCHE = { vitesse: 1.1, virage: 4, rayon: 0.35, prochain: 0.6, balade: 12 };
// Conversation : portée pour engager (m), distance où elle s'arrête ; noms : distance d'affichage (à l'œil)
// et distance où ils commencent à s'estomper
export const PAROLE = { portee: 2.6, fin: 4.5, noms: 18, fondu: 12 };
// Périmètre d'un bourg : rayon permis (m)
export const RAYON = { min: 4, max: 120 };

// Bourgs : un par île des PNJ nommés
// (centre par défaut : le repère de sa zone, archipel.js). Valeurs par défaut : bourgs.json les remplace.
export const BOURGS = [
  { id: 'cote', nom: 'Côte aux villages', ile: 'cote', zone: 'cote-aux-villages', rayon: 40, villageois: 4 },
  // village du Plateau venté (rue pavée entre les maisons), posé à la demande de l'utilisateur le 29/11/2026
  { id: 'plateau', nom: 'Village du Plateau venté', ile: 'plateau', x: 9, z: -773, rayon: 28, villageois: 8 },
  { id: 'sommet', nom: 'Sommet givré', ile: 'sommet', zone: 'sommet-givre', rayon: 40, villageois: 3 },
  { id: 'englouti', nom: 'Village englouti', ile: 'englouti', zone: 'village-englouti', rayon: 35, villageois: 3 },
  // pré aux chênes, face au volcan : les deux PNJ sculptés, seuls, à la demande de l'utilisateur (22/12/2026) ; peuplé même
  // quand les villages restent vides
  { id: 'pre', nom: 'Pré aux chênes', x: -164.5, z: -907.3, rayon: 8, villageois: 0, toujours: true },
];

// Habitants nommés sculptés à part (leur génome dit leur modèle, leur bourg et leur coin), en plus des 20 de nommes.js
export const SCULPTES = [VIEUX_VILLAGEOIS, GUILHEM];

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const arrondi = (v) => Math.round(v * 10) / 10;
export const bornerRayon = (r) => THREE.MathUtils.clamp(Number(r) || RAYON.min, RAYON.min, RAYON.max);

export class Habitants {
  constructor(game, { bourgs = BOURGS, reglages = REGLAGES_FICHIER, densite = 1, presents = true } = {}) {
    // faux : les bourgs restent vides (leurs périmètres et leurs réglages sont gardés), sauf ceux marqués « toujours »
    this.presents = presents;
    this.game = game;
    this.root = game.world?.root ?? game.root;
    this.bourgs = bourgs.map((b) => {
      const zn = b.zone ? ZONE_BY_ID.get(b.zone) : null;
      const x = zn ? zn.lx : b.x;
      const z = zn ? zn.lz : b.z;
      return { ...b, x, z, defaut: { x, z, rayon: b.rayon }, genomes: [], noms: [], liste: null, attente: 0 };
    });
    this.densite = null;
    this.reglerDensite(densite);
    this.appliquerReglages(reglages);
    this.liste = [];
    this.conversation = null;
    this.tags = new Set();
    this._tete = new THREE.Vector3();
    this._scene = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._oeil = new THREE.Vector3();
  }

  // ---------------------------------------------------------------------------
  // Réglages des bourgs (périmètre : centre et rayon), données du monde
  appliquerReglages(data) {
    for (const r of data?.bourgs || []) {
      const b = this.bourg(r.id);
      if (!b) continue;
      if (Number.isFinite(r.x) && Number.isFinite(r.z)) {
        b.x = r.x;
        b.z = r.z;
      }
      if (Number.isFinite(r.rayon)) b.rayon = bornerRayon(r.rayon);
    }
  }

  // en dev, le fichier tel qu'il est sur le disque (le module importé peut dater du chargement de la page)
  async charger() {
    if (!import.meta.env?.DEV || typeof fetch === 'undefined') return;
    try {
      const r = await fetch('/__bourgs');
      if (!r.ok) return;
      const data = await r.json();
      const avant = new Map(this.bourgs.map((b) => [b, { x: b.x, z: b.z }]));
      this.appliquerReglages(data);
      for (const b of this.bourgs) {
        const a = avant.get(b);
        if (b.liste && (b.x !== a.x || b.z !== a.z)) this.defaire(b);
      }
    } catch { /* fichier importé */ }
  }

  donnees() {
    return { version: 1, bourgs: this.bourgs.map((b) => ({ id: b.id, x: arrondi(b.x), z: arrondi(b.z), rayon: arrondi(b.rayon) })) };
  }

  async enregistrer() {
    if (!import.meta.env?.DEV || typeof fetch === 'undefined') return;
    try {
      const r = await fetch('/__bourgs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.donnees()) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      this.game.ui?.toast?.('Périmètres des PNJ non enregistrés (serveur injoignable).', { icon: 'leaf' });
      console.warn('[bourgs]', e);
    }
  }

  bourg(id) {
    return this.bourgs.find((b) => b.id === id) ?? null;
  }

  // Règle le périmètre d'un bourg ({ x, z, rayon }, partiel) ; rend l'ancien. Un centre déplacé refait le
  // bourg à sa nouvelle place ; un rayon changé s'applique tout de suite (les PNJ dehors rentrent).
  regler(id, { x, z, rayon } = {}) {
    const b = this.bourg(id);
    if (!b) return null;
    const avant = { x: b.x, z: b.z, rayon: b.rayon };
    if (rayon !== undefined) b.rayon = bornerRayon(rayon);
    const bouge = (x !== undefined && x !== b.x) || (z !== undefined && z !== b.z);
    if (x !== undefined) b.x = x;
    if (z !== undefined) b.z = z;
    if (bouge && b.liste) {
      this.defaire(b);
      b.attente = 0;
    }
    if (b.liste) for (const h of b.liste) if (!h.genome.place) h.foyer.r = b.rayon;
    return avant;
  }

  // ---------------------------------------------------------------------------
  // sol chargé en (x, z) : les îles le sont quand le joueur en approche
  charge(x, z) {
    return this.game.islands?.heightAt(x, z) != null;
  }

  // terre ferme où un PNJ peut se tenir (sol chargé, sec, sans obstacle)
  libre(x, z) {
    if (!this.charge(x, z)) return false;
    if (groundAt(x, z).y < 0.3 || waterDepth(x, z) > 0.04) return false;
    return !obstacleAt(x, z, MARCHE.rayon);
  }

  // Densité de la foule : villageois de chaque bourg × k (les PNJ nommés restent seuls de leur nom) ; les
  // bourgs déjà peuplés se défont et se refont à la nouvelle densité
  reglerDensite(k = 1) {
    k = THREE.MathUtils.clamp(Number(k) || 1, 0.5, FOULE.densiteMax);
    if (k === this.densite) return;
    this.densite = k;
    for (const b of this.bourgs) {
      if (b.liste) this.defaire(b);
      const n = b.villageois ? Math.max(1, Math.round(b.villageois * k)) : 0;
      b.genomes = [
        ...GENOMES_NOMMES.filter((g) => g.ile === b.ile),
        ...Array.from({ length: n }, (_, i) => genererGenome(hashString(`${b.id}:${i}`), { ile: b.ile })),
        ...SCULPTES.filter((g) => g.bourg === b.id),
      ];
      b.attente = 0;
    }
    // noms : celui du PNJ nommé, sinon un prénom tiré sur la graine du villageois (uniques dans l'archipel)
    const anonymes = this.bourgs.flatMap((b) => b.genomes.filter((g) => !g.nom));
    const prenoms = nomsVillageois(anonymes.map((g) => g.graine), [...GENOMES_NOMMES, ...SCULPTES].map((g) => g.nom));
    const noms = new Map(anonymes.map((g, i) => [g, prenoms[i]]));
    for (const b of this.bourgs) b.noms = b.genomes.map((g) => g.nom || noms.get(g));
  }

  // dans le périmètre du bourg
  dedans(b, x, z, marge = 0) {
    return Math.hypot(x - b.x, z - b.z) <= b.rayon + marge;
  }

  // fait apparaître les PNJ d'un bourg, en spirale autour de son centre, sur des places libres du périmètre ;
  // les maillages viennent ensuite, quelques-uns par image (afficher, FOULE.budgetMs)
  peupler(b) {
    const r = mulberry32(hashString(b.id));
    const liste = [];
    let essai = 0;
    const essais = 400 + b.genomes.length * 40;
    b.genomes.forEach((g, n) => {
      // seuls les habitants sculptés ont un corps (les autres gardent leur nom, en attendant un modèle)
      if (!g.modele) return;
      let place = null;
      // un habitant qui a son coin : la place libre la plus proche de son centre
      for (let k = 0; g.place && k < 200 && !place; k++) {
        const x = g.place.x + Math.cos(k * 2.39996) * Math.sqrt(k) * 0.5;
        const z = g.place.z + Math.sin(k * 2.39996) * Math.sqrt(k) * 0.5;
        if (this.libre(x, z)) place = { x, z };
      }
      for (; essai < essais && !place; essai++) {
        const a = essai * 2.39996 + r() * 0.4;
        const d = Math.min(b.rayon * 0.95, 2 + Math.sqrt(essai) * b.rayon * 0.16);
        const x = b.x + Math.cos(a) * d;
        const z = b.z + Math.sin(a) * d;
        if (this.libre(x, z)) place = { x, z };
      }
      if (!place) return;
      const h = {
        id: `${b.id}:${n}`, bourg: b, genome: g, nom: b.noms[n], metier: metierDe(g), pnj: null, loin: null,
        x: place.x, z: place.z, y: groundAt(place.x, place.z).y, cap: r() * Math.PI * 2,
        foyer: { x: place.x, z: place.z, r: g.place?.rayon ?? b.rayon },
        etat: 'repos', t: 1 + r() * 4, but: null, vitesse: 0, vu: 0, visites: 0, pas: n % 3,
      };
      liste.push(h);
    });
    b.liste = liste;
    this.liste.push(...liste);
  }

  defaire(b) {
    for (const h of b.liste) {
      if (this.conversation?.h === h) this.finir();
      for (const p of [h.pnj, h.loin]) {
        if (!p) continue;
        this.root.remove(p.root);
        p.dispose();
      }
    }
    const set = new Set(b.liste);
    this.liste = this.liste.filter((h) => !set.has(h));
    b.liste = null;
  }

  update(dt, player) {
    const P = player.pos;
    // bourgs : apparition à l'approche (une fois le sol chargé), disparition au loin
    for (const b of this.bourgs) {
      if (!this.presents && !b.toujours) continue;
      const d = Math.hypot(b.x - P.x, b.z - P.z);
      if (!b.liste && d < DISTANCES.apparition - 40) {
        b.attente -= dt;
        if (b.attente <= 0) {
          b.attente = 1;
          if (this.charge(b.x, b.z)) this.peupler(b);
        }
      } else if (b.liste && d > DISTANCES.apparition) this.defaire(b);
    }
    // conversation : s'arrête quand le joueur s'éloigne
    const c = this.conversation;
    if (c && Math.hypot(P.x - c.h.x, P.z - c.h.z) > PAROLE.fin) this.finir();
    // tête du joueur, en coordonnées de scène (le groupe du monde porte l'origine flottante)
    this.root.updateMatrixWorld();
    const tete = this.root.localToWorld(this._tete.set(P.x, P.y + 1.25, P.z));
    // foule : distance du FOULE.affiches-ième PNJ le plus proche, revue toutes les 0,5 s
    this.revue = (this.revue ?? 0) - dt;
    if (this.revue <= 0) {
      this.revue = 0.5;
      this.portee = DISTANCES.visible;
      if (this.liste.length > FOULE.affiches) {
        const ds = this.liste.map((h) => Math.hypot(P.x - h.x, P.z - h.z)).sort((a, b) => a - b);
        this.portee = Math.min(DISTANCES.visible, ds[FOULE.affiches - 1]);
      }
    }
    this.budget = FOULE.budgetMs;
    this.image = ((this.image ?? 0) + 1) % 3;
    for (const h of this.liste) {
      const dx = P.x - h.x;
      const dz = P.z - h.z;
      const dist = Math.hypot(dx, dz);
      if (dist > this.portee) {
        if (h.pnj) h.pnj.root.visible = false;
        if (h.loin) h.loin.root.visible = false;
        continue;
      }
      // au-delà de la simulation complète, comportement une image sur trois (chacun la sienne)
      const pres = dist < DISTANCES.simulation;
      if (pres || h.pas === this.image) this.comporter(h, pres ? dt : dt * 3, dist, dx, dz, P);
      this.afficher(h, dt, dist, tete);
    }
  }

  // maillage d'un PNJ (0 détaillé, 1 lointain), construit si le budget de l'image le permet
  maillage(h, lod) {
    const cle = lod ? 'loin' : 'pnj';
    if (h[cle]) return h[cle];
    if (this.budget <= 0) return null;
    const t0 = performance.now();
    const p = new PnjSculpte(h.genome, lod ? { lod: 1 } : {});
    p.root.position.set(h.x, h.y, h.z);
    p.root.rotation.y = h.cap;
    this.root.add(p.root);
    h[cle] = p;
    this.budget -= performance.now() - t0;
    return p;
  }

  // le joueur est-il dans le champ de vision du PNJ ?
  voit(h, dist, dx, dz) {
    if (dist > (h.etat === 'regarde' ? VUE.perdu : VUE.distance)) return false;
    return Math.abs(angle(Math.atan2(dx, dz) - h.cap)) < VUE.demiAngle;
  }

  // prochain but de balade : un pas autour de soi, dans le périmètre ; sinon un point du périmètre
  but(h) {
    const b = h.genome.place ?? h.bourg;
    const pas = Math.min(MARCHE.balade, b.rayon);
    for (let k = 0; k < 4; k++) {
      const a = Math.random() * Math.PI * 2;
      const d = 2 + Math.random() * pas;
      const x = h.x + Math.cos(a) * d;
      const z = h.z + Math.sin(a) * d;
      if (this.dedans(b, x, z)) return { x, z };
    }
    const a = Math.random() * Math.PI * 2;
    const d = b.rayon * Math.sqrt(Math.random());
    return { x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d };
  }

  comporter(h, dt, dist, dx, dz, P) {
    h.t -= dt;
    let v = 0;
    if (h.etat === 'parle') {
      // en conversation : immobile, tourné vers le joueur
      h.cap += angle(Math.atan2(dx, dz) - h.cap) * damp(3, dt);
    } else {
      // regarder le joueur quand on le voit ; le suivre des yeux, puis reprendre sa balade
      if (this.voit(h, dist, dx, dz)) {
        h.etat = 'regarde';
        h.vu = VUE.apres;
      } else if (h.etat === 'regarde') {
        h.vu -= dt;
        if (h.vu <= 0) {
          h.etat = 'repos';
          h.t = 1 + Math.random() * 2;
        }
      }
      if (h.etat === 'repos' && h.t <= 0) {
        const { x: tx, z: tz } = this.but(h);
        if (this.libre(tx, tz)) {
          h.but = { x: tx, z: tz };
          h.etat = 'marche';
          h.t = 25;
        } else h.t = 0.5;
      }
      if (h.etat === 'marche' && h.but) v = this.marcher(h, dt, P);
    }
    h.vitesse += (v - h.vitesse) * damp(6, dt);
    if (h.vitesse < 0.02) h.vitesse = 0;
    h.y += (groundAt(h.x, h.z).y - h.y) * damp(12, dt);
  }

  marcher(h, dt, P) {
    const tx = h.but.x - h.x;
    const tz = h.but.z - h.z;
    const d = Math.hypot(tx, tz);
    if (d < 0.3 || h.t <= 0) {
      h.etat = 'repos';
      h.t = 2 + Math.random() * 5;
      return 0;
    }
    const voulu = Math.atan2(tx, tz);
    h.cap += angle(voulu - h.cap) * damp(MARCHE.virage, dt);
    // on avance dans l'axe du corps (pas en crabe), plus doucement tant qu'on n'est pas tourné
    const v = MARCHE.vitesse * Math.max(0, Math.cos(angle(voulu - h.cap)));
    const pas = v * h.genome.demarche.allure * ((h.pnj || h.loin)?.prop.foulee ?? 1) * dt;
    const nx = h.x + Math.sin(h.cap) * pas;
    const nz = h.z + Math.cos(h.cap) * pas;
    const sx = h.x + Math.sin(h.cap) * MARCHE.prochain;
    const sz = h.z + Math.cos(h.cap) * MARCHE.prochain;
    const joueurDevant = Math.hypot(P.x - sx, P.z - sz) < 0.7;
    if (joueurDevant || !this.libre(sx, sz) || !canStand(nx, nz, h.y, Math.max(pas, 0.05))) {
      h.etat = 'repos';
      h.t = 0.8 + Math.random();
      return 0;
    }
    h.x = nx;
    h.z = nz;
    return v;
  }

  afficher(h, dt, dist, tete) {
    // version voulue, sinon l'autre si elle existe déjà (le temps que la voulue se construise)
    const voulu = dist > DISTANCES.detail ? 1 : 0;
    const p = this.maillage(h, voulu) || (voulu ? h.pnj : h.loin) || this.maillage(h, 1);
    if (h.pnj) h.pnj.root.visible = p === h.pnj;
    if (h.loin) h.loin.root.visible = p === h.loin;
    if (!p) return;
    const loin = p === h.loin;
    // semelles sur les pavés, pas dedans (habitants qui le demandent)
    const { semelles } = h.genome;
    if (semelles) {
      const voulue = this.game.chemins?.couvre(h.x, h.z) ? semelles : 0;
      h.pave = h.pave === undefined ? voulue : h.pave + (voulue - h.pave) * damp(12, dt);
    }
    p.root.position.set(h.x, h.y + (h.pave ?? 0), h.z);
    p.root.rotation.y = h.cap;
    // regard : de près seulement ; quand la tête ne suffit plus, le corps se tourne vers le joueur
    if ((h.etat === 'regarde' || h.etat === 'parle') && !loin) {
      p.root.updateMatrixWorld(true);
      const lacet = p.regarder(this._scene.copy(tete));
      if (h.etat === 'regarde' && Math.abs(lacet) > 0.8) h.cap += angle(lacet) * damp(2.2, dt);
    } else p.regarder(null);
    // simulation complète de près, une image sur trois au-delà
    const pres = dist < DISTANCES.simulation;
    h.saut = ((h.saut ?? 0) + 1) % 3;
    if (pres || h.saut === 0) p.update(pres ? dt : dt * 3, h.vitesse);
  }

  // ---------------------------------------------------------------------------
  // Conversation
  // PNJ à qui parler : celui de la conversation en cours, sinon le plus proche à portée, devant de préférence
  proche(pos, facing = 0) {
    if (this.conversation) return this.conversation.h;
    let best = null;
    let score = Infinity;
    for (const h of this.liste) {
      const dx = h.x - pos.x;
      const dz = h.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > PAROLE.portee || Math.abs(h.y - pos.y) > 1.6) continue;
      const devant = d > 0.01 ? Math.cos(angle(Math.atan2(dx, dz) - facing)) : 1;
      const s = d + (1 - devant) * 1.2;
      if (s < score) {
        score = s;
        best = h;
      }
    }
    return best;
  }

  // E près d'un PNJ : engage la conversation, puis passe à la réplique suivante ; rend vrai si elle continue
  parler(h) {
    const c = this.conversation;
    if (c && c.h === h) {
      c.i++;
      if (c.i >= c.lignes.length) {
        this.finir();
        return false;
      }
      return true;
    }
    if (c) this.finir();
    const heure = this.game.world?.dayCycle?.hour ?? 10;
    this.conversation = { h, i: 0, lignes: repliques(h, { visite: h.visites++, heure }) };
    h.etat = 'parle';
    h.but = null;
    return true;
  }

  finir() {
    const c = this.conversation;
    if (!c) return;
    this.conversation = null;
    if (c.h.etat === 'parle') {
      c.h.etat = 'regarde';
      c.h.vu = VUE.apres;
    }
  }

  // réplique affichée : { h, texte, derniere } ou null
  replique() {
    const c = this.conversation;
    return c ? { h: c.h, texte: c.lignes[c.i], derniere: c.i >= c.lignes.length - 1 } : null;
  }

  // ---------------------------------------------------------------------------
  // Noms au-dessus des têtes et bulle de la conversation (calque DOM de l'interface)
  etiquettes(camera, ui, { masquer = false } = {}) {
    if (!ui?.nameTag) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const vus = new Set();
    const c = this.conversation;
    let bulle = null;
    if (!masquer) {
      // l'œil de la caméra, en absolu : les noms suivent la distance à l'œil (vol de la Création compris)
      const oeil = this._oeil.copy(camera.position).sub(this.root.position);
      for (const h of this.liste) {
        if (!h.pnj?.root.visible) continue;
        const d = Math.hypot(h.x - oeil.x, h.z - oeil.z);
        if (d > PAROLE.noms && c?.h !== h) continue;
        const haut = h.y + h.pnj.prop.hauteur + 0.28;
        const p = projectCurved(this._p.set(h.x, haut, h.z), camera, W, H, this._v);
        if (!p.visible) continue;
        const op = d < PAROLE.fondu ? 1 : 1 - (d - PAROLE.fondu) / (PAROLE.noms - PAROLE.fondu);
        ui.nameTag(h.id, h.nom, h.metier, p.x, p.y, Math.max(0.15, Math.min(1, op)));
        vus.add(h.id);
        if (c?.h === h) bulle = { x: p.x, y: p.y - 34 };
      }
    }
    for (const id of this.tags) if (!vus.has(id)) ui.nameTag(id, null);
    this.tags = vus;
    const r = this.replique();
    if (r && bulle) ui.bubble('pnj', r.texte, bulle.x, bulle.y);
    else ui.bubble('pnj', null);
  }

  dispose() {
    for (const b of this.bourgs) if (b.liste) this.defaire(b);
  }
}
