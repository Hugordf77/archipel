// Carte 3D (M) : la vue d'oiseau du vrai monde. Pas de second monde : la même scène, les mêmes îles, l'eau, le
// château, le volcan, vus par une autre caméra (plan : docs/atelier-monde/PLAN.md, 2.1).
//
// États : ferme → montee (1,6 s, depuis la caméra de jeu exacte) → carte → descente (retour à la même caméra)
// → ferme. Pendant la carte, le monde est en pause (Game.frame passe la main à frame()) : joueur, PNJ, faune,
// combat ne sont plus mis à jour ; l'eau, le ciel et les nuages continuent.
//
// Réglages posés à l'entrée et rendus à la sortie (un seul objet, `avant`) : courbure du monde coupée, brume
// repoussée, flou lointain coupé, plans de la caméra, herbe coupée, découvertes coupées, niveaux de détail
// suivant la caméra (IslandManager.alt), lumière de jour si la carte s'ouvre de nuit, interface masquée.
//
// Commandes : souris (glisser : déplacer ; bouton droit : tourner ; molette : zoom ; double-clic : centrer ;
// clic : épingle), clavier (ZQSD, A / E tourner, + / − zoom, Espace : revenir à soi, M ou Échap : fermer),
// manette (stick gauche, stick droit, L2 / R2, R3 : revenir à soi, ◯ : fermer).
//
// Atelier (dev, K) : le mode Création s'ouvre sans quitter la carte, sur l'outil Monde (gameplay/creation/
// OutilMonde.js). Le bouton gauche tient le pinceau, le bouton du milieu déplace la vue ; K ou Échap : retour à la carte.
import * as THREE from 'three';
import { U, ORIGIN } from '../core/globals.js';
import { groundAt, solCharge } from '../world/navigation.js';
import { ARCHIPEL } from '../world/archipel.js';
import { fogShare } from '../world/fog.js';
import { VUE } from '../world/env/portee.js';
import { CARTE, etatInitial, poseCarte, entre, borner, deplacer, glisser, tourner, zoomer, angleCourt, recul } from './trajet.js';
import { Reperes } from './reperes.js';
import { BrumeCarte } from './brumeCarte.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const ZOOM_PLUS = ['Equal', 'NumpadAdd', 'PageUp'];
const ZOOM_MOINS = ['Minus', 'Digit6', 'NumpadSubtract', 'PageDown'];
// heure de la lumière de la carte quand elle s'ouvre de nuit
const JOUR = 10.5;
// altitude de la vue en entrant dans l'Atelier (m, au plus)
const ALTITUDE_ATELIER = 600;
const nuit = (h) => h < 6.8 || h > 19.2;

export class Carte3D {
  constructor(game) {
    this.game = game;
    this.phase = 'ferme';
    this.t = 0;
    this.etat = null; // état visé (commandes)
    this.vue = null; // état affiché (suit l'état visé, amorti)
    this.depart = null; // pose de la caméra de jeu à l'ouverture (absolue)
    this.debutDescente = null;
    this.avant = null;
    this.mesures = { images: 0, ms: [], lentes: 0 };
    this.brume = new BrumeCarte(ARCHIPEL.bounds);
    this.sol = (x, z) => {
      const y = groundAt(x, z).y;
      return Number.isFinite(y) ? y : 0;
    };
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._dir = new THREE.Vector3();
    this.construireInterface();
    // shader du brouillard compilé d'avance : sinon la première ouverture fige une image (≈ 1 s mesurée)
    try {
      game.renderer?.compile(this.brume.scene, this.brume.cam);
    } catch (err) {
      console.warn('[carte 3D] précompilation', err);
    }
    game.renderer?.domElement?.addEventListener('dblclick', (e) => this.doubleClic(e.clientX, e.clientY));
  }

  get actif() {
    return this.phase !== 'ferme';
  }

  // Atelier ouvert (la Création ne peut s'ouvrir pendant la carte que par ici)
  get atelier() {
    return this.actif && !!this.game.creation?.actif;
  }

  // emprise où la vue se promène : plus large dans l'Atelier, pour poser des terres au-delà du monde actuel
  bornes() {
    const B = ARCHIPEL.bounds;
    const l = this.atelier ? 3000 : 0;
    return { minX: B.minX - l, maxX: B.maxX + l, minZ: B.minZ - l, maxZ: B.maxZ + l };
  }

  async basculerAtelier() {
    const C = this.game.creation;
    if (!C || this.phase !== 'carte') return;
    if (C.actif) {
      C.sortir();
      if (this.outilAvant) C.outil = this.outilAvant;
    } else {
      this.outilAvant = C.outil === 'monde' ? null : C.outil;
      C.outil = 'monde';
      if (!(await C.entrer())) {
        C.outil = this.outilAvant || 'selection';
        return;
      }
      // le relief se modèle sur les îles chargées (LOD1, à moins de 1 100 m) : on s'approche si besoin
      this.etat.altitude = Math.min(this.etat.altitude, ALTITUDE_ATELIER);
    }
    this.majAide();
  }

  // la carte 3D peut-elle s'ouvrir maintenant ? (sinon : carte 2D)
  disponible() {
    const g = this.game;
    if (g.titre?.actif || g.roulette?.ouverte || g.ui.panelOpen || g.creation?.actif) return false;
    // qualité « Bas » (APK) : carte 2D de secours
    if (g.pipeline?.settings?.quality === 'low') return false;
    return true;
  }

  construireInterface() {
    const root = this.game.ui.root;
    this.dom = document.createElement('div');
    this.dom.className = 'carte3d';
    this.dom.innerHTML = `<div class="carte3d-titre"><span class="nom">Carte de l'archipel</span><span class="part"></span></div>
      <div class="carte3d-aide"></div>`;
    root.appendChild(this.dom);
    this.reperes = new Reperes(this.dom);
    this.domPart = this.dom.querySelector('.part');
    this.domAide = this.dom.querySelector('.carte3d-aide');
  }

  // ---------------------------------------------------------------------------
  ouvrir() {
    if (this.actif) return;
    const g = this.game;
    const cam = g.camera;
    // pose de jeu exacte : position de la caméra et point visé (le long du regard, à la distance de la cible)
    cam.updateMatrixWorld();
    const pos = cam.position.clone().add(ORIGIN);
    const f = g.rig.focus;
    const dist = Math.max(2, Math.hypot(pos.x - f.x, pos.y - f.y, pos.z - f.z));
    cam.getWorldDirection(this._dir);
    const vise = pos.clone().addScaledVector(this._dir, dist);
    this.depart = { pos: { x: pos.x, y: pos.y, z: pos.z }, vise: { x: vise.x, y: vise.y, z: vise.z } };
    const P = g.player.pos;
    this.etat = borner(etatInitial(P.x, P.z, g.rig.cur.yaw), ARCHIPEL.bounds);
    this.vue = { ...this.etat };
    this.poser();
    this.phase = 'montee';
    this.t = 0;
    this.mesures = { images: 0, ms: [], lentes: 0, t0: performance.now() };
    // l'interface de la carte doit être affichée pour que les repères se mesurent
    g.ui.root.dataset.carte = 'oui';
    this.reperes.construire(g, this.sol);
    this.brume.remplir(g.state.explorer.fog);
    this.domPart.textContent = `${Math.round(fogShare(g.state.explorer.fog) * 100)} % découvert`;
    this.majAide();
    g.audio?.menu?.('open');
  }

  fermer() {
    if (this.phase !== 'carte' && this.phase !== 'montee') return;
    if (this.atelier) {
      this.game.creation.sortir();
      if (this.outilAvant) this.game.creation.outil = this.outilAvant;
    }
    // descente depuis la pose affichée (même si la montée n'était pas finie)
    this.debutDescente = this.poseCourante;
    this.phase = 'descente';
    this.t = 0;
    this.game.audio?.menu?.('close');
  }

  // réglages du rendu pour la carte (rendus par rendre())
  poser() {
    const g = this.game;
    const s = g.pipeline.settings;
    const dc = g.world.dayCycle;
    this.avant = {
      courbure: U.uCurvature.value,
      brume: U.uFogRange.value.clone(),
      flou: s.flou,
      aerien: s.brume,
      near: g.camera.near,
      far: g.camera.far,
      herbe: g.islands.herbe.enabled,
      decouvrir: g.islands.decouvrir,
      override: dc.override,
      canon: dc.canon ?? 12,
    };
    U.uCurvature.value = 0;
    U.uHorizonDip.value = 0;
    s.flou = 0;
    // herbe : coupée seulement une fois la caméra haute (frame), pour que la montée parte de l'image du jeu
    this.herbeCoupee = false;
    g.islands.decouvrir = false;
    // de nuit, la carte se lit à la lumière du jour (le jour se lève pendant la montée)
    this.lumiere = nuit(this.avant.canon) ? { de: this.avant.canon, a: this.avant.canon > 12 ? JOUR + 24 : JOUR } : null;
  }

  rendre() {
    const g = this.game;
    const a = this.avant;
    if (!a) return;
    U.uCurvature.value = a.courbure;
    U.uFogRange.value.copy(a.brume);
    g.pipeline.settings.flou = a.flou;
    g.pipeline.settings.brume = a.aerien;
    g.camera.near = a.near;
    g.camera.far = a.far;
    g.camera.updateProjectionMatrix();
    if (this.herbeCoupee) g.islands.herbe.setEnabled(a.herbe);
    this.herbeCoupee = false;
    g.islands.decouvrir = a.decouvrir;
    g.islands.alt = 0;
    g.world.dayCycle.override = a.override;
    this.brume.material.uniforms.uForce.value = 0;
    g.pipeline.calqueCarte = null;
    delete g.ui.root.dataset.carte;
    this.avant = null;
  }

  // ---------------------------------------------------------------------------
  // Entrées
  touche(code, e) {
    if (this.phase === 'descente') return true;
    if (import.meta.env.DEV && code === 'KeyK' && !e?.repeat) {
      this.basculerAtelier();
      return true;
    }
    if (this.atelier) {
      if (code === 'Escape') {
        this.basculerAtelier();
        return true;
      }
      const lettre = (e?.key || '').toLowerCase();
      if ((e?.ctrlKey || e?.metaKey) && (lettre === 'z' || lettre === 'y')) return this.game.creation.touche(code, e);
      if (this.game.creation.monde.touche(code)) return true;
    }
    if (code === 'KeyM' || code === 'Escape') {
      this.fermer();
      return true;
    }
    if (code === 'Space') {
      this.revenir();
      return true;
    }
    if (code === 'KeyN') {
      // N : le nord en haut
      this.etat.azimut = 0;
      return true;
    }
    // les autres touches ne déclenchent rien du jeu (Game.handleKey s'arrête ici) ; non consommées, elles restent
    // tenues pour Input (ZQSD, A / E, + / −, lues par frame())
    return false;
  }

  revenir() {
    const P = this.game.player.pos;
    this.etat.cx = P.x;
    this.etat.cz = P.z;
  }

  glisser(dx, dy, bouton) {
    if (this.phase !== 'carte') return;
    // Atelier : bouton gauche au pinceau, bouton du milieu pour déplacer la vue
    if (this.atelier && bouton === 0) return;
    if (bouton === 2 || (bouton === 1 && !this.atelier)) tourner(this.etat, -dx * 0.006, dy * 0.004);
    else glisser(this.etat, dx, dy, window.innerHeight, this.game.camera.fov);
    borner(this.etat, this.bornes());
  }

  molette(d) {
    if (this.phase !== 'carte') return;
    zoomer(this.etat, d > 0 ? 1.15 : 1 / 1.15);
  }

  // point du sol sous l'écran (absolu) : rayon marché jusqu'au relief ou à la mer
  viserSol(x, y) {
    const cam = this.game.camera;
    this._ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this._ray.setFromCamera(this._ndc, cam);
    const o = this._ray.ray.origin.clone().add(ORIGIN);
    const d = this._ray.ray.direction;
    if (d.y > -0.01) return null;
    const pas = Math.max(2, o.y / 200);
    let prev = 0;
    for (let t = pas; t < 20000; t += pas) {
      const px = o.x + d.x * t;
      const py = o.y + d.y * t;
      const pz = o.z + d.z * t;
      if (py < Math.max(0, this.sol(px, pz))) {
        let a = prev;
        let b = t;
        for (let i = 0; i < 14; i++) {
          const m = (a + b) / 2;
          if (o.y + d.y * m < Math.max(0, this.sol(o.x + d.x * m, o.z + d.z * m))) b = m;
          else a = m;
        }
        return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    return null;
  }

  // clic : pose ou retire une épingle (comme la carte 2D)
  clic(x, y) {
    if (this.phase !== 'carte' || this.atelier) return true;
    const p = this.viserSol(x, y);
    if (!p) return true;
    const pins = this.game.state.explorer.pins;
    const rayon = Math.max(8, recul(this.vue) * 0.03);
    const i = pins.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < rayon);
    if (i >= 0) pins.splice(i, 1);
    else if (pins.length < 40) pins.push({ x: Math.round(p.x), z: Math.round(p.z) });
    else this.game.ui?.toast?.('Quarante épingles au plus.');
    this.game.markDirty?.();
    this.reperes.construire(this.game, this.sol);
    this.game.audio?.menu?.('tab');
    return true;
  }

  doubleClic(x, y) {
    if (this.phase !== 'carte' || this.atelier) return;
    const p = this.viserSol(x, y);
    if (!p) return;
    this.etat.cx = p.x;
    this.etat.cz = p.z;
    borner(this.etat, ARCHIPEL.bounds);
  }

  // manette (appelée par GamepadInput.dispatch pendant la carte)
  manette(pad, BTN, dt) {
    if (this.phase === 'descente') return;
    if (pad.pressed(BTN.CIRCLE) || pad.pressed(BTN.CREATE) || pad.pressed(BTN.TOUCHPAD)) {
      this.fermer();
      return;
    }
    if (this.phase !== 'carte') return;
    if (pad.pressed(BTN.R3) || pad.pressed(BTN.L3)) this.revenir();
    if (pad.look.x || pad.look.y) tourner(this.etat, -pad.look.x * 1.8 * dt, pad.look.y * 1.1 * dt);
    const z = (pad.trig.l || 0) - (pad.trig.r || 0);
    if (Math.abs(z) > 0.05) zoomer(this.etat, Math.exp(z * 1.6 * dt));
  }

  majAide() {
    const pad = this.game.pad?.recent;
    if (this.atelier) {
      this.domAide.textContent = 'Clic gauche : pinceau · Clic droit : tourner · Molette : zoom · ZQSD ou clic du milieu : se déplacer · Ctrl+Z : annuler · K : revenir à la carte';
      return;
    }
    this.domAide.textContent = pad
      ? 'Stick gauche : se déplacer · Stick droit : tourner · L2 / R2 : zoom · R3 : revenir à toi · ◯ : fermer'
      : 'Glisser : se déplacer · Clic droit : tourner · Molette : zoom · Clic : épingle · Espace : revenir à toi · N : nord · M : fermer' + (import.meta.env.DEV ? ' · K : Atelier' : '');
  }

  // ---------------------------------------------------------------------------
  // Une image de la carte (le jeu est en pause)
  frame(dt, rawDt) {
    const g = this.game;
    const t0 = performance.now();
    this.t += dt;
    const e = this.etat;
    if (this.phase === 'carte') {
      // clavier (et stick gauche de la manette, lu par Input.axes)
      const ax = g.input.axes();
      if (ax.x || ax.y) deplacer(e, ax.x * dt, ax.y * dt);
      const k = g.input.keys;
      if (k.has('KeyQ')) tourner(e, CARTE.rotation * dt);
      if (k.has('KeyE')) tourner(e, -CARTE.rotation * dt);
      if (ZOOM_PLUS.some((c) => k.has(c))) zoomer(e, Math.exp(-1.6 * dt));
      if (ZOOM_MOINS.some((c) => k.has(c))) zoomer(e, Math.exp(1.6 * dt));
      borner(e, this.bornes());
    }
    // état affiché : suit l'état visé, amorti (molette, clavier)
    const v = this.vue;
    const kd = damp(9, dt);
    v.cx += (e.cx - v.cx) * kd;
    v.cz += (e.cz - v.cz) * kd;
    v.azimut = angleCourt(v.azimut + angleCourt(e.azimut - v.azimut) * kd);
    v.inclinaison += (e.inclinaison - v.inclinaison) * kd;
    v.altitude = Math.exp(Math.log(v.altitude) + (Math.log(e.altitude) - Math.log(v.altitude)) * kd);

    // pose de la caméra
    const T = CARTE.montee;
    const haut = poseCarte(v, this.sol);
    let pose = haut;
    let part = 1; // part de la carte (0 : jeu, 1 : carte)
    if (this.phase === 'montee') {
      part = Math.min(1, this.t / T);
      pose = entre(this.depart, haut, part);
      if (this.t >= T) this.phase = 'carte';
    } else if (this.phase === 'descente') {
      part = 1 - Math.min(1, this.t / T);
      pose = entre(this.debutDescente, this.depart, 1 - part);
    }
    this.poseCourante = pose;
    // origine flottante : recentrée sous la caméra au-delà de 2 km
    if (Math.hypot(pose.vise.x - ORIGIN.x, pose.vise.z - ORIGIN.z) > 2000) g.recenter(pose.vise.x, pose.vise.z);

    const cam = g.camera;
    const alt = Math.max(1, pose.pos.y - pose.vise.y);
    cam.position.set(pose.pos.x - ORIGIN.x, pose.pos.y, pose.pos.z - ORIGIN.z);
    cam.lookAt(pose.vise.x - ORIGIN.x, pose.vise.y, pose.vise.z - ORIGIN.z);
    // plans : précision de la profondeur à toutes les altitudes
    cam.near = Math.max(this.avant.near, Math.min(6, pose.pos.y / 400));
    cam.far = Math.max(this.avant.far, 9000 + pose.pos.y * 2.2);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const lvx = pose.vise.x - ORIGIN.x;
    const lvz = pose.vise.z - ORIGIN.z;
    U.uCurveOrigin.value.set(lvx, pose.vise.y, lvz);
    const yaw = Math.atan2(pose.pos.x - pose.vise.x, pose.pos.z - pose.vise.z);
    U.uCurveDir.value.set(-Math.sin(yaw), -Math.cos(yaw));
    // brume repoussée selon l'altitude (en jeu : 170 → 5 200 m)
    const b = this.avant.brume;
    const loin = Math.max(b.y, 4200 + recul(v) * 2.4);
    U.uFogRange.value.set(b.x + (Math.max(b.x, 300 + alt * 0.4) - b.x) * part, b.y + (loin - b.y) * part);
    // perspective aérienne (réglage « brume » du lot lumière) : pensée pour le sol, elle délave tout vu de haut ;
    // réduite selon l'altitude (gardée à 25 % pour le relief des lointains)
    const aer = this.avant.aerien ?? 1;
    g.pipeline.settings.brume = aer * (1 - 0.75 * part * Math.min(1, alt / 500));
    // lumière de jour (carte ouverte de nuit), mêlée selon la part de la carte
    if (this.lumiere) g.world.dayCycle.override = (((this.lumiere.de + (this.lumiere.a - this.lumiere.de) * part) % 24) + 24) % 24;
    // brouillard de découverte : visible une fois en l'air
    this.brume.material.uniforms.uForce.value = this.atelier ? 0 : Math.max(0, Math.min(1, (part - 0.35) / 0.5));
    g.pipeline.calqueCarte ||= (r, camera, depth) => this.brume.rendre(r, camera, depth, ORIGIN, U.uTime.value);

    // monde : îles (niveaux suivant la caméra), mer, ciel ; ni joueur, ni PNJ, ni faune
    g.pipeline.adapt(rawDt * 1000);
    // herbe : inutile vue de haut (au-dessus de 150 m), rendue en redescendant (sous 120 m)
    if (!this.herbeCoupee && alt > 150 && this.avant.herbe) {
      g.islands.herbe.setEnabled(false);
      this.herbeCoupee = true;
    } else if (this.herbeCoupee && alt < 120) {
      g.islands.herbe.setEnabled(true);
      this.herbeCoupee = false;
    }
    g.islands.alt = alt;
    g.islands.update(dt, pose.vise.x, pose.vise.z);
    g.pipeline.shadowCenter.set(lvx, pose.vise.y, lvz);
    g.world.followOcean(lvx, lvz);
    g.ciel?.update(dt);
    g.cielPose?.update(dt);
    g.world.update(dt, cam);
    g.chenes?.update({ x: pose.vise.x, z: pose.vise.z }, dt, cam);
    g.chateau?.update(cam, g.pipeline.shadowCenter, g.renderer);
    g.lointain?.update(cam, 0);
    g.falaises?.update(cam, g.pipeline.settings.falaises);
    g.chaleurVolcan?.update(dt, cam, g.renderer, g.pipeline.sceneRT?.depthTexture);
    g.creation?.monde.suivre();
    if (this.atelier) g.creation.monde.update(dt);
    // incrustations du jeu masquées pendant la carte, sauf l'anneau du pinceau (Atelier)
    g.pipeline.render(g.world.scene, cam, this.atelier ? g.overlayScene : null);
    this.reperes.update(dt, g, cam, this.sol);
    this.dom.style.opacity = String(Math.max(0, Math.min(1, (part - 0.5) / 0.4)));

    // fin de la descente : la main revient au jeu quand le sol sous le joueur est chargé (4 s au plus)
    const P = g.player.pos;
    if (this.phase === 'descente' && this.t >= T && (solCharge(P.x, P.z) || this.t > T + 4)) {
      this.phase = 'ferme';
      this.rendre();
    }
    // mesures : durée des images (ms), images lentes pendant la montée, coût de frame() côté processeur
    const m = this.mesures;
    m.images++;
    m.ms.push(rawDt * 1000);
    if (m.ms.length > 600) m.ms.shift();
    if (rawDt > 1 / 30 && this.phase === 'montee') m.lentes++;
    m.cpu = (m.cpu || 0) * 0.95 + (performance.now() - t0) * 0.05;
  }
}
