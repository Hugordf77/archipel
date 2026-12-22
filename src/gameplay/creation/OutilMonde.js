// Mode Création, outil « 6 · Monde » (Atelier du monde, docs/atelier-monde/PLAN.md, 2.4) : pinceau de relief,
// monter, creuser, lisser ou aplanir. Il marche en vol libre et dans la carte 3D (K, carte3d/Carte3D.js), même visée, même panneau.
//
// - Bouton gauche tenu : le sol monte (ou descend) sous l'anneau, à `force` mètres par seconde au centre ; Maj tenue
//   inverse le sens. Curseur immobile : le pinceau reste sur son point (il ne grimpe pas la colline qu'il fait).
// - Lisser : le sol rejoint la moyenne de ses voisins. Aplanir : il rejoint l'altitude du point cliqué, gardée jusqu'au
//   lâcher (world/edition/pinceaux.js).
// - L'aperçu est immédiat (IslandManager.apercuCouche) ; au lâcher, la couche part au Worker, qui rend le relief
//   exact, les couleurs, les zones et la végétation (envoyerCouche), et le fichier est écrit (/__terrain).
// - Protégé (anneau rouge) : lieux posés et bords de l'eau (masque du plan), poses du mode Création, place de
//   départ et port. Les chênes, les chemins, les falaises et les objets du joueur suivent le sol (reliefPret).
// - Historique : une entrée par geste, { t: 'relief', carreaux: [{ cle, r, avant, apres }] } (couche.js,
//   extraireDiff) ou { t: 'terre', carreaux: [{ cle, avant, apres }] }, rejouée par Creation.executer.
//
// Terre et Mer (world/edition/terres.js, islands/gen/mer.js) : un pinceau de 60 m à 2 km ajoute de la terre sur l'eau,
// avec un biome et un relief au choix, ou la rend à la mer (seulement la terre ajoutée : les îles ne bougent pas).
// L'aperçu est une nappe au pas de 16 m (apercuTerre.js) ; au lâcher, le Worker rend les sections de 512 m, plages,
// montagnes, forêts comprises, et l'emprise du monde (carte, limite du large) s'agrandit si besoin.
//
// Formes (outilFormes.js, world/edition/formes.js) : montagne, chaîne, plateau, volcan… posés d'un clic et réglés en direct.
//
// Lacs et rivières (outilEaux.js, world/edition/eaux.js) : étang, lac, ruisseau, rivière, fleuve, avec leur lit et leurs berges.
import * as THREE from 'three';
import { pickGround } from '../../world/navigation.js';
import { COUCHE } from '../../world/edition/terrain.js';
import {
  creerCouche, coupDePinceau, copierCarreaux, valeur, versJSON, formaterCouche, unirBoites, extraireDiff, appliquerDiff, clesDansBoite,
} from '../../world/edition/couche.js';
import {
  peindreTerre, finirTerres, poserTerres, copierTerres, boiteTerres, terreEnTexte, terreDepuisTexte, natureDe, distanceTerre, LOIN, PAS_T,
} from '../../world/edition/terres.js';
import { lisserPinceau, aplanirPinceau } from '../../world/edition/pinceaux.js';
import { ARCHIPEL } from '../../world/archipel.js';
import { BIOMES } from '../../world/islands/biomes.js';
import { BIOME_IDS, SECTION } from '../../world/islands/gen/forme.js';
import { cleSection, merPorte, contexteMer, hauteurMerPinceau } from '../../world/islands/gen/mer.js';
import { ISLAND_BY_ID, majSectionsMer, majEmprise } from '../../world/islands/regions.js';
import { decalage } from '../../world/edition/formes.js';
import { ApercuTerre } from './apercuTerre.js';
import { OutilFormes } from './outilFormes.js';
import { OutilEaux } from './outilEaux.js';
import { solEaux, niveauEaux } from '../../world/edition/eaux.js';
import { MOBILIER, PORT } from '../../world/depart.js';

const TEXTE = '#f4ecdc';
const MENTHE = '#9fdcc8';
const CORAIL = '#f4a28c';
const N = 96;
export const RAYON = [4, 300];
export const FORCE = [1, 60];
export const RAYON_TERRE = [60, 2000];
const RELIEFS = ['plat', 'vallonné', 'collines', 'hautes collines', 'montagnes', 'hautes montagnes'];
// fondu (m) autour d'un objet protégé
const FONDU = 6;
// sol bougé de plus que cela (m) sous un objet : signalé
const SEUIL = 0.3;

const fmt = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR');
const borner = (v, [a, b]) => Math.max(a, Math.min(b, v));

const el = (tag, style = '', texte = '') => {
  const d = document.createElement(tag);
  if (style) d.style.cssText = style;
  if (texte) d.textContent = texte;
  return d;
};

export class OutilMonde {
  constructor(creation) {
    this.c = creation;
    this.g = creation.game;
    this.actif = false;
    this.mode = 'relief'; // monter ou creuser ; 'lisser', 'aplanir' ; 'terre' (gagner sur la mer) ; 'forme' (outilFormes.js) ; 'eau' (outilEaux.js)
    this.sens = 1; // 1 monter ou terre, −1 creuser ou mer
    this.rayonTerre = 250;
    this.biome = 0; // indice dans BIOME_IDS
    this.relief = 5; // 0 à 15
    this.apercu = new ApercuTerre(this.g);
    this.formes = new OutilFormes(this);
    this.eaux = new OutilEaux(this);
    this.rayon = 40;
    this.force = 10;
    this.douceur = 0.6;
    this.geste = null; // { avant: Map, boite, sens, dernier, protections }
    this.point = null; // point visé (absolu)
    this.ptr = null; // dernière visée { x, y } à l'écran
    this.touches = []; // objets touchés par le dernier geste (texte)
    this.mesures = { apercus: [], finals: [] };
    // anneau du pinceau (extérieur) et part pleine (intérieur) : segments, couleur par point (rouge : protégé)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    this.anneau = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: false }));
    this.anneau.renderOrder = 21;
    this.anneau.frustumCulled = false;
    this.anneau.visible = false;
    this.g.overlayScene.add(this.anneau);
    this._v = new THREE.Vector3();
    this._coul = { monter: new THREE.Color(0x9fdcc8), creuser: new THREE.Color(0xf6d78a), mer: new THREE.Color(0x6fc3e8), lisser: new THREE.Color(0xc9b6f2), protege: new THREE.Color(0xe2543f) };
  }

  activer(on) {
    if (!on) this.lacher();
    this.actif = on;
    this.point = null;
    this.anneau.visible = false;
    if (on) this.g.islands.onRelief = (b) => this.reliefPret(b);
  }

  lacher() {
    if (this.geste) this.finir();
    this.formes.pointeurHaut();
    this.eaux.pointeurHaut();
  }

  // outil des choses posées (formes, eaux) du mode en cours ; null : un pinceau
  get posant() {
    return this.mode === 'forme' ? this.formes : this.mode === 'eau' ? this.eaux : null;
  }

  get enCarte() {
    return !!this.g.carte3d?.actif;
  }

  // ---------------------------------------------------------------------------
  // Souris (Creation.brancher : pointerdown sur le canevas, le reste sur la fenêtre)
  pointeurBas(e) {
    if (e.button !== 0 || this.g.ui.panelOpen) return;
    if (this.enCarte && this.g.carte3d.phase !== 'carte') return;
    this.ptr = { x: e.clientX, y: e.clientY };
    this.point = this.viser(e.clientX, e.clientY);
    if (!this.point) return;
    if (this.posant) return void this.posant.pointeurBas(this.point);
    this.commencer(e.shiftKey && this.aSens ? -this.sens : this.sens);
  }

  pointeurBouge(e) {
    this.ptr = { x: e.clientX, y: e.clientY };
    this.aViser = true;
  }

  pointeurHaut() {
    this.posant?.pointeurHaut();
    if (this.geste) this.finir();
  }

  // point du sol (ou de la mer) sous l'écran
  viser(x, y) {
    if (this.enCarte) return this.g.carte3d.viserSol(x, y);
    this.c.rayon(x, y);
    return pickGround(this.c._rc);
  }

  touche(code) {
    if (this.posant) return this.posant.touche(code);
    if (code === 'KeyX') this.aSens && this.regler({ sens: -this.sens });
    else if (code === 'KeyR') this.regler({ taille: this.taille * 1.25 });
    else if (code === 'KeyF') this.regler({ taille: this.taille / 1.25 });
    else return false;
    this.g.audio?.pop?.(1.2);
    return true;
  }

  // lisser et aplanir n'ont pas de sens inverse
  get aSens() {
    return this.mode === 'relief' || this.mode === 'terre';
  }

  // rayon du pinceau en cours (chaque mode garde le sien)
  get taille() {
    return this.mode === 'terre' ? this.rayonTerre : this.rayon;
  }

  regler({ mode, sens, rayon, taille, force, douceur, biome, relief }) {
    if (this.geste) return; // un geste garde ses réglages jusqu'au lâcher
    if (mode !== undefined && mode !== this.mode) {
      this.formes.finir();
      this.eaux.finir();
      this.mode = mode;
    }
    if (taille !== undefined) {
      if (this.mode === 'terre') this.rayonTerre = borner(taille, RAYON_TERRE);
      else rayon = taille;
    }
    if (biome !== undefined) this.biome = biome;
    if (relief !== undefined) this.relief = Math.round(borner(relief, [0, 15]));
    if (sens !== undefined) this.sens = sens;
    if (rayon !== undefined) this.rayon = borner(rayon, RAYON);
    if (force !== undefined) this.force = borner(force, FORCE);
    if (douceur !== undefined) this.douceur = borner(douceur, [0, 1]);
    this.majPanneau();
  }

  // ---------------------------------------------------------------------------
  // Geste : du clic au lâcher
  commencer(sens) {
    const terre = this.mode === 'terre';
    this.geste = { avant: new Map(), boite: null, sens, dernier: this.point, protections: this.protections(), terre, fait: null, mode: this.mode };
    if (!this.aSens) {
      const { x, z } = this.point;
      Object.assign(this.geste, { etat: new Map(), large: new Map() });
      this.geste.cible = this.g.islands.lecteurSol([x, z, x, z], this.geste.large)(x, z);
    }
    // terre : un peu de large autour des objets posés, et le port reste ouvert aux bateaux
    if (terre) this.geste.protections = this.geste.protections.map(([x, z, r]) => [x, z, r + 8]).concat([[PORT.ponton.x, PORT.ponton.z1, 70]]);
    this.c.captureGlisser = true;
  }

  // objets à ne pas toucher : disques [x, z, rayon protégé]
  protections() {
    const out = [];
    for (const v of this.g.poses?.vues?.values() || []) out.push([v.x, v.z, (v.r || 1) + 2]);
    for (const m of Object.values(MOBILIER)) {
      if (Array.isArray(m)) for (const [x, z] of m) out.push([x, z, 2]);
      else out.push([m.x, m.z, 4]);
    }
    for (let z = PORT.ponton.z0; z <= PORT.ponton.z1; z += 5) out.push([PORT.ponton.x, z, 6]);
    return out;
  }

  // poids du pinceau en un point : 0 sur un objet protégé, fondu autour
  poidsDe(liste, x, z) {
    let w = 1;
    for (const [px, pz, r] of liste) {
      const d = Math.hypot(x - px, z - pz) - r;
      if (d >= FONDU) continue;
      if (d <= 0) return 0;
      const t = d / FONDU;
      w = Math.min(w, t * t * (3 - 2 * t));
    }
    return w;
  }

  // coups de pinceau de l'image : du dernier point au point visé, sans trou quand la souris va vite
  peindre(dt) {
    const G = this.geste;
    const p = this.point;
    if (!p) return;
    if (G.terre) return void this.peindreTerre(p);
    const t0 = performance.now();
    const q = G.dernier || p;
    const R = this.rayon;
    const pas = Math.min(G.mode === 'lisser' ? 4 : 12, Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / (R * 0.35))));
    const b = [Math.min(p.x, q.x) - R, Math.min(p.z, q.z) - R, Math.max(p.x, q.x) + R, Math.max(p.z, q.z) + R];
    const vieille = this.copie(clesDansBoite(b));
    const proches = G.protections.filter(([x, z, r]) => x + r + FONDU > b[0] && x - r - FONDU < b[2] && z + r + FONDU > b[1] && z - r - FONDU < b[3]);
    const poids = proches.length ? (x, z) => this.poidsDe(proches, x, z) : null;
    let boite = null;
    // lisser regarde un peu plus loin que son rayon
    const sol = G.etat && this.g.islands.lecteurSol([b[0] - R, b[1] - R, b[2] + R, b[3] + R], G.large);
    for (let k = 1; k <= pas; k++) {
      const u = k / pas;
      const o = { x: q.x + (p.x - q.x) * u, z: q.z + (p.z - q.z) * u, rayon: R, douceur: this.douceur, avant: G.avant, poids };
      const force = (this.force * dt) / pas;
      let coup = null;
      if (G.mode === 'lisser') coup = lisserPinceau(COUCHE, { ...o, part: 1 - Math.exp(-force / 5), sol, etat: G.etat });
      else if (G.mode === 'aplanir') coup = G.cible === null ? null : aplanirPinceau(COUCHE, { ...o, cible: G.cible, pas: force, sol, etat: G.etat });
      else coup = coupDePinceau(COUCHE, { ...o, force, sens: G.sens });
      if (coup) boite = unirBoites(boite, coup.boite);
    }
    G.dernier = p;
    if (!boite) return;
    G.boite = unirBoites(G.boite, boite);
    this.g.islands.apercuCouche(boite, vieille, COUCHE);
    this.salirLarge(boite);
    this.g.chenes?.reposer(boite);
    this.noter(t0);
  }

  noter(t0) {
    this.mesures.apercus.push(performance.now() - t0);
    if (this.mesures.apercus.length > 1200) this.mesures.apercus.shift();
  }

  // pinceau de relief au large, là où aucune section de la mer n'est encore chargée : aperçu en nappe
  salirLarge(boite) {
    const neuves = new Set();
    for (let z = boite[1]; z <= boite[3]; z += 32) {
      for (let x = boite[0]; x <= boite[2]; x += 32) {
        const cle = cleSection(Math.floor(x / SECTION), Math.floor(z / SECTION));
        if (!neuves.has(cle) && !this.g.islands.entries.get(cle)?.plan && merPorte(x, z)) neuves.add(cle);
      }
    }
    if (neuves.size) this.apercu.salir(boite, (cle) => neuves.has(cle));
  }

  // terre ou mer : un coup au départ, puis tous les 8 % du rayon parcourus
  peindreTerre(p) {
    const G = this.geste;
    const R = this.rayonTerre;
    const q = G.fait;
    const d = q ? Math.hypot(p.x - q.x, p.z - q.z) : 0;
    if (q && d < R * 0.08) return;
    const t0 = performance.now();
    const pas = q ? Math.min(8, Math.max(1, Math.ceil(d / (R * 0.4)))) : 1;
    const nature = natureDe(this.biome, this.relief);
    let boite = null;
    for (let k = 1; k <= pas; k++) {
      const x = q ? q.x + ((p.x - q.x) * k) / pas : p.x;
      const z = q ? q.z + ((p.z - q.z) * k) / pas : p.z;
      boite = unirBoites(boite, peindreTerre(COUCHE, { x, z, rayon: R, terre: G.sens > 0, nature, gardes: G.protections, avant: G.avant }));
    }
    G.fait = p;
    if (!boite) return;
    G.boite = unirBoites(G.boite, boite);
    this.apercu.salir(boite);
    this.noter(t0);
  }

  // état actuel des carreaux nommés, dans une couche à part (l'avant de l'aperçu)
  copie(cles) {
    const c = creerCouche();
    c.formes = COUCHE.formes;
    c.eaux = COUCHE.eaux;
    for (const [cle, a] of copierCarreaux(COUCHE, cles)) if (a) c.carreaux.set(cle, a);
    return c;
  }

  finir() {
    const G = this.geste;
    this.geste = null;
    this.c.captureGlisser = false;
    if (!G?.boite) return;
    if (G.terre) return void this.finirTerre(G);
    const carreaux = [];
    for (const [cle, avant] of G.avant) {
      const d = extraireDiff(cle, avant, COUCHE.carreaux.get(cle));
      if (d) carreaux.push(d);
    }
    const vieille = creerCouche();
    vieille.formes = COUCHE.formes;
    vieille.eaux = COUCHE.eaux;
    for (const [cle, a] of G.avant) if (a) vieille.carreaux.set(cle, a);
    this.envoyer([...G.avant.keys()], G.boite, vieille);
    const nom = { lisser: 'Lisser le sol', aplanir: 'Aplanir le sol' }[G.mode] || (G.sens > 0 ? 'Monter le sol' : 'Creuser le sol');
    if (carreaux.length) this.c.pousser(nom, [{ t: 'relief', carreaux }]);
  }

  finirTerre(G) {
    const boite = finirTerres(COUCHE, G.boite, G.avant);
    const carreaux = [];
    for (const [cle, avant] of G.avant) {
      const apres = COUCHE.terres.get(cle);
      if (boiteTerres(cle, avant, apres)) carreaux.push({ cle, avant: avant ? terreEnTexte(avant) : null, apres: apres ? terreEnTexte(apres) : null });
    }
    this.envoyerTerres([...G.avant.keys()], boite);
    if (carreaux.length) this.c.pousser(G.sens > 0 ? 'Ajouter de la terre' : 'Rendre à la mer', [{ t: 'terre', carreaux }]);
  }

  // terres changées : sections neuves, emprise du monde, Worker, chênes, fichier
  envoyerTerres(cles, boite) {
    majSectionsMer(COUCHE);
    if (majEmprise(COUCHE)) this.g.carte3d?.brume.remplir(this.g.state.explorer.fog);
    this.apercu.salir(boite);
    this.apercu.attendre(this.g.islands.envoyerCouche([], null, copierTerres(COUCHE, cles), boite));
    this.dernier = { boite, vieille: COUCHE };
    const S = this.g.sailing;
    if (S) this.degagerBateau(distanceTerre(COUCHE, S.pos.x, S.pos.z) > -15);
    this.g.chenes?.semerZone(COUCHE, boite);
    this.enregistrer();
  }

  // bateau amarré pris dans la terre nouvelle : ramené au ponton
  degagerBateau(pris) {
    const S = this.g.sailing;
    if (pris && !S.aboard) {
      const b = this.g.state.boat;
      S.mooring(b);
      S.pos.set(b.x, 0, b.z);
      S.heading = b.heading;
      this.g.ui?.toast('Ton bateau, pris par la terre nouvelle, est revenu au ponton.', { icon: 'boat' });
    }
  }

  // un coup posé (manette) : un quart de seconde de pinceau au point visé
  coup(x, y, sens = this.sens) {
    this.point = this.viser(x, y);
    if (!this.point) return;
    if (this.posant) {
      this.posant.pointeurBas(this.point);
      return void this.posant.pointeurHaut();
    }
    this.commencer(sens);
    this.peindre(0.25);
    this.finir();
  }

  // couche changée : au Worker, puis au fichier ; `dernier` sert à la liste des objets touchés
  envoyer(cles, boite, vieille, formes = false) {
    majSectionsMer(COUCHE);
    if (formes) {
      if (majEmprise(COUCHE)) this.g.carte3d?.brume.remplir(this.g.state.explorer.fog);
      const S = this.g.sailing;
      if (S && merPorte(S.pos.x, S.pos.z)) this.degagerBateau(hauteurMerPinceau(contexteMer(COUCHE), S.pos.x, S.pos.z) > -1.5);
      if (COUCHE.terres.size) this.g.chenes?.semerZone(COUCHE, boite);
    }
    this.apercu.attendre(this.g.islands.envoyerCouche(copierCarreaux(COUCHE, cles), boite));
    this.dernier = { boite, vieille };
    this.enregistrer();
  }

  // annuler ou refaire (Creation.executer) : une opération relief
  appliquerOp(op, annule) {
    if (op.t === 'forme') return void this.formes.appliquerOp(op, annule);
    if (op.t === 'eau') return void this.eaux.appliquerOp(op, annule);
    if (op.t === 'terre') {
      const liste = op.carreaux.map((d) => {
        const texte = annule ? d.avant : d.apres;
        return [d.cle, texte ? terreDepuisTexte(texte) : null];
      });
      let b = null;
      for (const [cle, t] of liste) b = unirBoites(b, boiteTerres(cle, COUCHE.terres.get(cle), t));
      if (!b) return;
      poserTerres(COUCHE, liste);
      this.envoyerTerres(liste.map(([cle]) => cle), b);
      return;
    }
    const cles = op.carreaux.map((d) => d.cle);
    // les nœuds des carreaux voisins servent à l'interpolation au bord
    const voisins = new Set(cles.flatMap((cle) => {
      const [i, j] = cle.split(',').map(Number);
      return [-1, 0, 1].flatMap((dj) => [-1, 0, 1].map((di) => `${i + di},${j + dj}`));
    }));
    const vieille = this.copie(voisins);
    let boite = null;
    for (const d of op.carreaux) boite = unirBoites(boite, appliquerDiff(COUCHE, d, annule ? 'avant' : 'apres'));
    if (!boite) return;
    this.g.islands.apercuCouche(boite, vieille, COUCHE);
    this.salirLarge(boite);
    this.g.chenes?.reposer(boite);
    this.envoyer(cles, boite, vieille);
  }

  // fichier src/world/terrain.json : une écriture à la fois, la dernière version gagne
  async enregistrer() {
    if (!import.meta.env.DEV) return;
    if (this.ecriture) {
      this.aEcrire = true;
      return;
    }
    this.ecriture = true;
    // hors de l'image du lâcher : mettre le fichier en forme prend une vingtaine de millisecondes
    await new Promise((ok) => setTimeout(ok, 120));
    try {
      const r = await fetch('/__terrain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: formaterCouche(versJSON(COUCHE)) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      this.g.ui?.toast('Relief non enregistré (serveur injoignable ou à redémarrer).', { icon: 'leaf' });
      console.warn('[atelier]', e);
    }
    this.ecriture = false;
    if (this.aEcrire) {
      this.aEcrire = false;
      this.enregistrer();
    }
  }

  // ---------------------------------------------------------------------------
  // Relief exact en place (réponse du Worker) : ce qui repose sur le sol suit, objets touchés listés
  reliefPret(boite) {
    const g = this.g;
    const b = [boite[0] - 4, boite[1] - 4, boite[2] + 4, boite[3] + 4];
    g.chenes?.reposer(b);
    g.falaises?.refaire(b);
    g.chemins?.salirZone(...b);
    for (const v of g.decor?.views?.values() || []) if (v.d.x > b[0] && v.d.x < b[2] && v.d.z > b[1] && v.d.z < b[3]) v.pose = false;
    // joueur enseveli (terre née sous lui) : remis sur le sol
    const P = g.player.pos;
    const sol = g.islands.heightAt(P.x, P.z);
    if (sol !== null && P.x > b[0] && P.x < b[2] && P.z > b[1] && P.z < b[3] && P.y < sol - 0.3) P.y = sol + 0.1;
    const ms = g.islands.stats.retoucheMs;
    if (Number.isFinite(ms)) this.mesures.finals.push(ms);
    this.listerTouches();
    this.majPanneau();
  }

  listerTouches() {
    const D = this.dernier;
    this.touches = [];
    if (!D) return;
    const isl = this.g.islands;
    const [x0, z0, x1, z1] = D.boite;
    const dedans = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
    const h = (x, z) => isl.heightAt(x, z) ?? 0;
    const noye = (x, z) => h(x, z) < 0.3 || niveauEaux(COUCHE.eaux, x, z) > 0;
    const pente = (x, z) => Math.hypot(h(x + 2, z) - h(x - 2, z), h(x, z + 2) - h(x, z - 2)) / 4;
    for (const [id, v] of this.g.poses?.vues || []) {
      if (!dedans(v.x, v.z)) continue;
      const base = isl.solDeBase(v.x, v.z) ?? 0;
      const m = isl.masqueAt(v.x, v.z) ?? 1;
      const sol = (c) => solEaux(c.eaux, v.x, v.z, base + m * decalage(c, v.x, v.z, base));
      const d = sol(COUCHE) - sol(D.vieille);
      if (Math.abs(d) > SEUIL) this.touches.push(`${v.m?.nom || v.m?.id || id} : sol ${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 1)} m`);
    }
    for (const q of this.g.habitants?.bourgs || []) {
      if (!dedans(q.x, q.z)) continue;
      if (noye(q.x, q.z)) this.touches.push(`Bourg « ${q.id} » : centre sous l’eau`);
      else if (pente(q.x, q.z) > 0.4) this.touches.push(`Bourg « ${q.id} » : centre en forte pente`);
    }
    for (const e of isl.entries.values()) {
      for (const t of e.plan?.spawners || []) {
        const x = e.desc.x + t.x;
        const z = e.desc.z + t.z;
        if (!dedans(x, z)) continue;
        if (noye(x, z)) this.touches.push(`Troupeau (${t.sp}) : sous l’eau`);
        else if (pente(x, z) > 0.22) this.touches.push(`Troupeau (${t.sp}) : pente trop forte`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Chaque image (Creation.update en vol libre, Carte3D.frame dans la carte)
  update(dt) {
    if (!this.actif) return;
    const visible = !this.g.ui.panelOpen && (!this.enCarte || this.g.carte3d.phase === 'carte');
    if (!visible) {
      if (this.geste || this.formes.ed || this.eaux.ed || this.eaux.trait) this.lacher();
      this.anneau.visible = false;
      return;
    }
    // pendant un geste, on ne revise que si la souris a bougé ; sinon la vue peut avoir bougé (vol, zoom)
    if (this.ptr && (this.aViser || !this.geste)) this.point = this.viser(this.ptr.x, this.ptr.y) || (this.geste ? this.point : null);
    this.aViser = false;
    if (this.geste) this.peindre(Math.min(dt, 0.05));
    this.posant?.update(this.ptr);
    this.dessiner();
    this.tInfo = (this.tInfo || 0) - dt;
    if (this.tInfo <= 0) {
      this.tInfo = 0.15;
      // poses ajoutées ou déplacées depuis : disques protégés à jour
      this.listeProt = this.protections();
      this.majInfo();
    }
  }

  // à chaque image, outil ouvert ou non (Creation.update, Carte3D.frame) : nappes d'aperçu
  suivre() {
    this.apercu.update(this.point);
  }

  dessiner() {
    const p = this.point;
    const contours = this.posant?.contours(p) || null;
    this.anneau.visible = contours ? contours.length > 0 : !!p;
    if (!this.anneau.visible) return;
    const isl = this.g.islands;
    const K = this.g.input.keys;
    const sens = this.geste ? this.geste.sens : K.has('ShiftLeft') || K.has('ShiftRight') ? -this.sens : this.sens;
    const terre = this.geste ? this.geste.terre : this.mode === 'terre';
    const libre = !this.aSens ? this._coul.lisser : sens > 0 ? this._coul.monter : terre ? this._coul.mer : this._coul.creuser;
    const pos = this.anneau.geometry.attributes.position;
    const col = this.anneau.geometry.attributes.color;
    const R = this.taille;
    const toutes = this.geste?.protections || (this.listeProt ||= this.protections());
    const liste = contours ? [] : toutes.filter(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < R + r + FONDU);
    let k = 0;
    // point posé sur le sol ou sur l'eau, puis segments d'un point au suivant
    const place = (x, z, coul) => {
      this.c.local(x, Math.max(isl.heightAt(x, z) ?? 0, isl.waterLevelAt(x, z)) + 0.4, z, this._v);
      return [this._v.x, this._v.y, this._v.z, coul];
    };
    const relier = (pts, ferme) => {
      for (let s = 0; s < pts.length - (ferme ? 0 : 1); s++) {
        for (const q of [pts[s], pts[(s + 1) % pts.length]]) {
          pos.setXYZ(k, q[0], q[1], q[2]);
          col.setXYZ(k++, q[3].r, q[3].g, q[3].b);
        }
      }
    };
    // ellipse de demi-axes r et l, tournée (contour d'une forme) ; cercle du pinceau : centre visé
    const cercle = (r, { x: cx, z: cz, l = r, rot = 0, coul = libre } = p) => {
      const ca = Math.cos(rot);
      const sa = Math.sin(rot);
      const pts = [];
      for (let s = 0; s < N; s++) {
        const a = (s / N) * Math.PI * 2;
        const u = Math.cos(a) * l;
        const v = Math.sin(a) * r;
        const x = cx + u * ca - v * sa;
        const z = cz + u * sa + v * ca;
        // terre : seuls les objets protégés comptent (elle ne touche pas au relief des îles)
        const m = terre ? 1 : isl.masqueAt(x, z) ?? (merPorte(x, z) ? 1 : 0);
        pts.push(place(x, z, m < 0.5 || this.poidsDe(liste, x, z) < 0.5 ? this._coul.protege : coul));
      }
      relier(pts, true);
    };
    if (this.mode === 'eau') {
      // rives : N points répartis le long du tracé
      contours.slice(0, 2).forEach(({ pts, ferme }, q) => {
        const T = ferme ? [...pts, pts[0]] : pts;
        const n = Math.min(N, T.length);
        const coul = q ? this._coul.creuser : this._coul.mer;
        if (n > 1) relier(Array.from({ length: n }, (_, s) => place(...T[Math.round((s * (T.length - 1)) / (n - 1))], coul)), false);
      });
    } else if (contours) contours.forEach((f, q) => cercle(f.r, { x: f.x, z: f.z, l: f.r * f.a, rot: f.rot, coul: q ? this._coul.creuser : this._coul.monter }));
    else cercle(R);
    const plein = R * (1 - this.douceur);
    if (!terre && !contours && plein > 1 && plein < R * 0.98) cercle(plein);
    this.anneau.geometry.setDrawRange(0, k);
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // Panneau (zone de l'outil dans CreationUI)
  zone(racine) {
    const ui = (this.ui = {});
    const boutons = el('div', 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px');
    const bouton = (texte, mode, sens, titre) => {
      const b = el('button', 'cursor:pointer;border:0;border-radius:7px;padding:6px 4px;font:inherit', texte);
      b.title = titre;
      b.addEventListener('click', () => {
        this.regler({ mode, sens });
        b.blur();
      });
      boutons.append(b);
      return [b, mode, sens];
    };
    ui.modes = [
      bouton('Monter', 'relief', 1, 'Monter le sol'), bouton('Creuser', 'relief', -1, 'Creuser le sol'), bouton('Lisser', 'lisser', 1, 'Adoucir les bosses et les marches'),
      bouton('Aplanir', 'aplanir', 1, 'Mettre le sol à l’altitude du point cliqué'),
      bouton('Terre', 'terre', 1, 'Ajouter de la terre sur la mer'), bouton('Mer', 'terre', -1, 'Rendre à la mer la terre ajoutée'),
      bouton('Formes : montagne, plateau, volcan…', 'forme', 1, 'Poser une forme toute faite et la régler'),
      bouton('Lacs et rivières', 'eau', 1, 'Poser un étang, un lac, un ruisseau, une rivière ou un fleuve'),
    ];
    for (const [b] of ui.modes.slice(-2)) b.style.gridColumn = '1 / -1';
    racine.append(boutons);
    // terre : biome, puis relief
    ui.terre = el('div');
    const puces = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:4px 0');
    ui.biomes = BIOME_IDS.map((id, k) => {
      const b = el('button', 'cursor:pointer;border:0;border-radius:7px;padding:4px 6px;font:inherit;font-size:12px;text-align:left;display:flex;align-items:center;gap:6px');
      const { name, pal } = BIOMES[id];
      b.append(el('span', `flex:none;width:12px;height:12px;border-radius:50%;background:${id === 'dunes' ? pal.sand : pal.snow || pal.grass[1]};box-shadow:0 0 0 1px rgba(0,0,0,.25)`), el('span', '', name));
      b.addEventListener('click', () => {
        this.regler({ biome: k });
        b.blur();
      });
      puces.append(b);
      return b;
    });
    ui.terre.append(puces);
    racine.append(ui.terre);
    ui.sol = el('div');
    const curseur = (nom, lire, ecrire, texte, ou = racine, fini = null) => {
      const l = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
      const r = el('input', 'flex:1;min-width:0');
      Object.assign(r, { type: 'range', min: '0', max: '1', step: '0.001' });
      const t = el('span', 'min-width:62px;text-align:right');
      r.addEventListener('input', () => ecrire(+r.value));
      r.addEventListener('change', () => {
        fini?.();
        r.blur();
      });
      const n = el('span', 'min-width:64px;opacity:.85', nom);
      l.append(n, r, t);
      ou.append(l);
      const maj = () => {
        r.value = String(lire());
        t.textContent = texte();
      };
      return Object.assign(maj, { ligne: l, nom: n });
    };
    // rayon et force : échelle logarithmique
    const log = ([a, b], v) => Math.log(v / a) / Math.log(b / a);
    const exp = ([a, b], t) => a * (b / a) ** t;
    ui.curseurs = [
      curseur('Rayon', () => log(this.bornesTaille, this.taille), (t) => this.regler({ taille: exp(this.bornesTaille, t) }), () => `${fmt(this.taille)} m`),
      curseur('Relief', () => this.relief / 15, (t) => this.regler({ relief: t * 15 }), () => RELIEFS[Math.round((this.relief / 15) * (RELIEFS.length - 1))], ui.terre),
      curseur('Force', () => log(FORCE, this.force), (t) => this.regler({ force: exp(FORCE, t) }), () => (this.mode === 'lisser' ? `${fmt(log(FORCE, this.force) * 100)} %` : `${fmt(this.force)} m/s`), ui.sol),
      curseur('Douceur', () => this.douceur, (t) => this.regler({ douceur: t }), () => `${fmt(this.douceur * 100)} %`, ui.sol),
    ];
    racine.append(ui.sol);
    this.formes.zone(racine, { el, curseur, log, exp });
    this.eaux.zone(racine, { el, curseur, log, exp });
    ui.info = el('div', 'min-height:2.8em;margin-top:6px');
    ui.touches = el('div', `margin-top:4px;color:${CORAIL}`);
    ui.aide = el('div', 'opacity:.7;font-size:12px;margin-top:4px');
    racine.append(ui.info, ui.touches, ui.aide);
    this.majPanneau();
  }

  get bornesTaille() {
    return this.mode === 'terre' ? RAYON_TERRE : RAYON;
  }

  majPanneau() {
    const ui = this.ui;
    if (!ui?.info?.isConnected) return;
    const terre = this.mode === 'terre';
    for (const [b, on] of [...ui.modes.map(([b, mode, sens]) => [b, mode === this.mode && sens === this.sens]), ...ui.biomes.map((b, k) => [b, k === this.biome])]) {
      b.style.background = on ? MENTHE : 'rgba(255,255,255,.12)';
      b.style.color = on ? '#2e3a36' : TEXTE;
    }
    ui.terre.style.display = terre && this.sens > 0 ? '' : 'none';
    const { posant } = this;
    ui.sol.style.display = terre || posant ? 'none' : '';
    ui.curseurs[0].ligne.style.display = posant ? 'none' : 'flex';
    const allumer = (b, on) => {
      b.style.background = on ? MENTHE : 'rgba(255,255,255,.12)';
      b.style.color = on ? '#2e3a36' : TEXTE;
    };
    for (const q of [this.formes, this.eaux]) q.majPanneau(q === posant, allumer);
    ui.aide.textContent = `${posant ? posant.aide : `Clic gauche tenu : pinceau${this.aSens ? ' · Maj : inverser · X : autre sens' : ''}`} · R / F : ${posant ? 'largeur' : 'rayon'} · ${
      this.enCarte ? 'Clic droit : tourner · Molette : zoom · ZQSD : se déplacer' : 'Clic droit : regarder'}`;
    for (const maj of ui.curseurs) maj();
    ui.touches.replaceChildren();
    if (this.touches.length) {
      ui.touches.append(el('div', 'font-weight:700', 'À vérifier'));
      for (const t of this.touches.slice(0, 8)) ui.touches.append(el('div', '', t));
      if (this.touches.length > 8) ui.touches.append(el('div', '', `et ${this.touches.length - 8} autres`));
    }
    this.majInfo();
  }

  majInfo() {
    const info = this.ui?.info;
    if (!info?.isConnected) return;
    const p = this.point;
    let txt = 'Vise le sol.';
    if (this.posant) txt = this.posant.info();
    else if (this.mode === 'terre') {
      const B = ARCHIPEL.bounds;
      const km = (a) => fmt(a / 1000, 1);
      if (this.aireV !== COUCHE.version && !this.geste) {
        this.aireV = COUCHE.version;
        let n = 0;
        for (const t of COUCHE.terres.values()) for (const d of t.d) if (d > 0) n++;
        this.aire = (n * PAS_T * PAS_T) / 1e6;
      }
      txt = `Terre ajoutée : ${fmt(this.aire || 0, 2)} km² · monde : ${km(B.maxX - B.minX)} × ${km(B.maxZ - B.minZ)} km.`;
      if (this.sens < 0 && p && distanceTerre(COUCHE, p.x, p.z) <= LOIN) txt += ' Rien à effacer ici : seule la terre ajoutée peut redevenir mer.';
    } else if (p) {
      const isl = this.g.islands;
      const m = isl.masqueAt(p.x, p.z) ?? (merPorte(p.x, p.z) ? 1 : null);
      const base = isl.solDeBase(p.x, p.z);
      const d = base === null ? valeur(COUCHE, p.x, p.z) : decalage(COUCHE, p.x, p.z, base);
      const protege = m !== null && (m < 0.5 || this.poidsDe(this.listeProt || [], p.x, p.z) < 0.5);
      txt = m === null
        ? 'Relief pas encore chargé ici : zoome ou attends un instant.'
        : `Altitude ${fmt(isl.heightAt(p.x, p.z) ?? 0, 1)} m${d ? ` (retouche ${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 1)} m)` : ''}${protege ? ' · protégé (lieu, pose ou bord de l’eau)' : ''}`;
      if (this.geste?.mode === 'aplanir' && this.geste.cible !== null) txt += ` · mis à ${fmt(this.geste.cible, 1)} m`;
      else if (this.mode === 'aplanir' && m !== null) txt += '. Le sol sera mis à la hauteur du point cliqué.';
    }
    if (info.textContent !== txt) info.textContent = txt;
  }
}
