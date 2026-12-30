// La taverne « Au Lys Couronné » dans le monde ouvert (25/12/2026, demande de l'utilisateur : « implémente la v1 de tout le bar dans le vrai
// jeu »). Tout vient de la page d'essai (src/essais/taverne, src/essais/bar), qui marche toujours seule : maison, salle, jardin, terrasses,
// habitants, porte à enfoncer, sons. Ces modules parlent dans le repère de la maison (façade vers +z, cour à y = 0) ; ce fichier la pose à LIEU,
// leur donne un joueur dans ce repère, charge le tout à l'approche et mêle la lumière de la salle à celle du jeu.
// Le terrain plat, le nom et le sol sans herbe : archipel.js, pose « taverne ».
import { corpsServeuse, PORTE, RUE, S, SOL, volumesHabitants } from '../../essais/taverne/plan.js'; // en premier : il donne ses places au reste
import * as THREE from 'three';
import { HEURE as FORCE, ORIGIN, U } from '../../core/globals.js';
import { setBati, addObstacle, removeObstacle } from '../navigation.js';
import { REALISTE } from '../../render/Pipeline.js';
import { soleilDir } from './daycycle.js';
import { BatisseTaverne, volumes } from '../../essais/taverne/bati.js';
import { TETE, VueInterieure } from '../../essais/bar/batisse.js';
import { Porte, volumePorte, volumesVantail } from '../../essais/bar/porte.js';
import { corpsMobiles } from '../../essais/bar/mobilier.js';
import { volumesEchecs } from '../../essais/bar/plan.js';
import { brancherLueurs, L, vaciller } from '../../essais/taverne/lueurs.js';
import { uRayons } from '../../essais/taverne/feux.js';

export const LIEU = { x: 74, y: 21.96, z: -838 }; // la cour est aplanie à 21,90 m
export const PORTEES = { charge: 420, vue: 420, jardin: 150, gens: 75, son: 48, oublie: 160 }; // m
const LAYER_SALLE = 4; // porte fermée, seuls la taverne et l'enfant se dessinent quand l'œil est dans la salle
const EMPRISE = { x0: -28, x1: 25, z0: -27, z1: 42 }; // boîtes de collision
const PRES = { x0: -20, x1: 16, z0: -20, z1: 14 }; // la caméra tient compte des murs
const CENTRE = new THREE.Vector3(-4.2, 2, -4.85); // ombres de la salle
const DEMI = 14.5;
const RECUL = 3.4; // m : caméra dans la salle
// lumière de la salle, celle de la page d'essai ; dehors, celle du jeu
const AIR = { exposition: 1, brume: 0, faisceaux: 0, eclats: 0, halo: 0.4 };
const tourne = (h, cap) => {
  const d = soleilDir(h);
  return d.applyAxisAngle(new THREE.Vector3(0, 1, 0), cap - Math.atan2(d.x, d.z)).normalize();
};
const SOLEIL = tourne(17.2, Math.atan2(-0.04, -1)); // il vient du mur du comptoir
const SOLEIL_RAYONS = tourne(15.4, -0.62);
const JARDIN = /^(geranium|retombante|lierre|rosier|ramure|glycine|tremiere|hortensia|lavande|tournesol|buis|pre_|rameau|vivant|papillons|abeilles)/;
const { lerp } = THREE.MathUtils;
const dansBoite = (B, x, z) => x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1;

// murs et sols de la maison, vus par la navigation du monde (coordonnées absolues)
export class BatiTaverne {
  constructor(batisse, lieu = LIEU) {
    this.b = batisse;
    this.t = lieu;
  }

  sol(x, z, pieds) {
    const { b, t } = this;
    if (!dansBoite(EMPRISE, x - t.x, z - t.z)) return null;
    const y = b.sol(x - t.x, z - t.z, pieds - t.y);
    return y > 0.001 ? y + t.y : null;
  }

  mur(x, z, rayon, pieds) {
    const { b, t } = this;
    if (!dansBoite(EMPRISE, x - t.x, z - t.z)) return null;
    const o = b.mur(x - t.x, z - t.z, rayon, pieds - t.y);
    if (!o) return null;
    o.x += t.x;
    o.z += t.z;
    return o;
  }

  pousser(pos, rayon, pieds) {
    for (let i = 0; i < 3; i++) {
      const o = this.mur(pos.x, pos.z, rayon, pieds);
      if (!o) break;
      pos.x += o.gx * (rayon - o.d + 1e-5);
      pos.z += o.gz * (rayon - o.d + 1e-5);
    }
  }
}

export function batirTaverne() {
  const corps = { ...corpsMobiles(), serveuse: corpsServeuse() };
  const [ferme, vantail] = [volumePorte(), volumesVantail()];
  const batisse = new BatisseTaverne([...volumes().filter((v) => !v.invisible), ferme, ...vantail, ...volumesEchecs(), ...volumesHabitants(), ...Object.values(corps)]);
  return { corps, ferme, vantail, batisse };
}

export class Taverne {
  constructor(game) {
    this.game = game;
    this.racine = Object.assign(new THREE.Group(), { name: 'taverne-du-monde', visible: false });
    this.racine.position.set(LIEU.x, LIEU.y, LIEU.z);
    game.world.root.add(this.racine);
    const { corps, ferme, vantail, batisse } = batirTaverne();
    Object.assign(this, { corps, batisse, bati: new BatiTaverne(batisse), d: Infinity, k: 0, dedans: false, clos: false, t: 0 });
    setBati(this.bati, 2);
    this.porte = new Porte({ scene: this.racine, ferme, vantail });

    // l'enfant dans le repère de la maison
    const joueur = game.player;
    this.J = {
      pos: new THREE.Vector3(),
      character: joueur.character,
      get actualSpeed() { return joueur.actualSpeed; },
      get facing() { return joueur.facing; },
      playAction: (...a) => joueur.playAction(...a),
      faceTowards: (x, z) => joueur.faceTowards(x + LIEU.x, z + LIEU.z),
    };

    // caméra d'intérieur (CameraRig.salle)
    this.vueInt = new VueInterieure(batisse);
    const [V, f] = [this.vueInt, new THREE.Vector3()];
    this.salleCam = {
      angle: (yaw, pitch) => {
        const F = game.rig.focus;
        f.copy(F).sub(this.racine.position);
        const a = V.angle(f, yaw, pitch);
        F.copy(f).add(this.racine.position);
        return a;
      },
      distance: (yaw, pitch) => Math.min(V.distance(yaw, pitch), V.voulu + 0.4),
    };

    game.interactions.add({
      id: 'taverne-porte',
      pos: new THREE.Vector3(LIEU.x + PORTE.x, LIEU.y + SOL + 1.2, LIEU.z + S.z1),
      approach: { x: LIEU.x + PORTE.x, z: LIEU.z + RUE + 0.6 },
      radius: 2.6,
      priority: 1,
      label: () => (this.porte.coups ? 'Encore un coup !' : 'Enfoncer la porte'),
      enabled: () => !!this.salle && this.porte.aPortee(this.local()),
      action: () => { this.local(); this.porte.frapper(this.J); },
    });
    this.veille = setInterval(() => { // jeu en pause, carte ouverte, onglet caché : la salle se tait
      if (this.sons?.ctx?.state === 'running' && performance.now() - this.entendu > 400) this.sons.ctx.suspend();
    }, 300);
  }

  local() {
    return this.J.pos.copy(this.game.player.pos).sub(this.racine.position);
  }

  // -------------------------------------------------------------------------
  // chargement par étapes ; un fichier illisible laisse le jeu tourner
  async charger() {
    const { racine, game } = this;
    const etape = async (nom, faire) => {
      try {
        await faire();
        this.calques();
      } catch (e) {
        console.warn(`[taverne] ${nom}`, e);
      }
      await new Promise((r) => setTimeout(r, 60));
    };
    const cache = async (o) => { // matières préparées avant d'être montrées
      o.visible = false;
      await game.renderer.compileAsync(o, game.camera, game.world.scene).catch(() => {});
    };
    await etape('salle', async () => {
      const { monterSalle } = await import('../../essais/taverne/salle.js');
      const s = await monterSalle(racine, SOLEIL_RAYONS);
      await cache(s.groupe);
      this.salle = s;
    });
    if (!this.salle) return;
    await etape('maison', async () => {
      const { monterMaison } = await import('../../essais/taverne/maison.js');
      const m = await monterMaison(racine, this.salle, { pays: false });
      this.jardin = m.groupe.children.filter((o) => JARDIN.test(o.name));
      await cache(m.groupe);
      m.ombre(!this.dedans);
      this.maison = m;
    });
    let objets = null;
    await etape('objets', async () => {
      const { chargerObjets } = await import('../../essais/bar/objets.js');
      objets = await chargerObjets();
      this.porte.habiller(objets);
    });
    await etape('habitants', async () => {
      const [{ VieTaverne }, { Terrasses }, { durees, SonsBar }] = await Promise.all([
        import('../../essais/taverne/vie.js'), import('../../essais/taverne/terrasses.js'), import('../../essais/bar/sons.js'),
      ]);
      const vie = new VieTaverne(racine, this.corps, objets);
      vie.durees = durees;
      const terrasses = new Terrasses(racine, vie, this.corps.serveuse, objets);
      brancherLueurs(racine);
      await cache(vie.groupe);
      await cache(terrasses.groupe);
      Object.assign(this, { vie, terrasses });
      this.sons = new SonsBar();
    });
    await etape('Guilhem et Barnabé', async () => {
      const { Discussion } = await import('../../essais/bar/discussion.js');
      const D = new Discussion(racine);
      const _c = new THREE.Vector3();
      for (const g of D.gens) {
        // leur regard se calcule dans la scène, le reste dans le repère de la maison
        const regarder = g.pnj.regarder.bind(g.pnj);
        g.pnj.regarder = (c) => regarder(c && _c.copy(c).add(L.uTaverne.value));
        removeObstacle(g.obstacle);
        g.obstacle = addObstacle({ x: g.x + LIEU.x, z: g.z + LIEU.z, r: g.r });
      }
      this.discussion = D;
    });
    brancherLueurs(racine);
    this.calques();
    game.pipeline.forceShadow = true;
  }

  // la salle éclaire aussi l'enfant, même s'il a changé d'habits
  calques() {
    const c = this.game.character.root;
    brancherLueurs(this.racine);
    brancherLueurs(c);
    const F = this.game.islands.fauna;
    const cochon = F?.betes.vues.get(F.compagnon)?.objet; // il entre avec l'enfant
    for (const r of [this.racine, c, cochon]) r?.traverse((o) => { if (o.layers.isEnabled(0)) o.layers.enable(LAYER_SALLE); });
  }

  // -------------------------------------------------------------------------
  // l'image, dans l'ordre de Game.frame
  rythme(brut) {
    return this.salle ? this.porte.rythme(brut) : 1;
  }

  libre() {
    const g = this.game;
    return !g.titre?.actif && !g.airRide.riding && !g.sailing.aboard && !g.creation?.actif;
  }

  avant(dt) {
    const P = this.game.player.pos;
    this.d = Math.hypot(P.x - LIEU.x, P.z - LIEU.z);
    if (this.d < PORTEES.charge && !this.demande && !this.game.titre?.actif) this.demande = this.charger();
    this.pres = this.d < 60 && !!this.salle && this.libre();
    if (!this.pres) return;
    const p = this.local();
    const [x, y, z] = [p.x, p.y, p.z];
    this.porte.avant(dt, this.J, { rig: this.game.rig, vie: this.vie, discussion: this.discussion });
    if (p.x !== x || p.y !== y || p.z !== z) P.copy(p).add(this.racine.position);
  }

  apres(dt) {
    const g = this.game;
    if (this.salle && this.d > PORTEES.oublie && this.porte.coups) this.porte.refermer(); // parti loin : la porte est réparée
    if (!this.pres) return;
    this.porte.apres(this.J);
    if (this.porte.update(dt)) g.pipeline.forceShadow = true;
    L.uPorteT.value = this.porte.enfoncee ? Math.min(1, this.porte.angle / 1.1) : 0;
    this.cogner(g.player);
  }

  // le moteur ne connaît pas les plafonds : la tête touche, l'enfant redescend
  cogner(j) {
    const m = j.motor;
    if (m.grounded || !dansBoite(PRES, m.x - LIEU.x, m.z - LIEU.z)) return;
    const y = this.batisse.plafond(m.x - LIEU.x, m.z - LIEU.z, j.radius, m.y - LIEU.y) - TETE + LIEU.y;
    if (m.y <= y) return;
    m.y = y;
    if (m.py !== undefined) m.py = Math.min(m.py, y);
    m.vy = Math.min(m.vy, 0);
    j.pos.y = Math.min(j.pos.y, y);
    j.sync();
  }

  // sur les planches et les pierres de la maison, les pas sont ceux de la salle
  surPlanches() {
    return !!this.pres && !!this.sons?.ready && this.game.player.pos.y - LIEU.y > 0.1 && dansBoite(PRES, this.J.pos.x, this.J.pos.z);
  }

  evenement(e) {
    if (e.type === 'step' && this.surPlanches()) this.sons.pas({ ...e, x: e.x - LIEU.x, y: e.y - LIEU.y, z: e.z - LIEU.z });
  }

  // plancher de la caméra (CameraRig.groundFn)
  dessus(x, z) {
    return this.pres && this.entre ? this.bati.sol(x, z, this.game.player.pos.y) ?? -Infinity : -Infinity;
  }

  // à donner à CameraRig.salle, ou null
  camera(dt) {
    const g = this.game;
    const p = this.local();
    const pres = this.pres && dansBoite(PRES, p.x, p.z);
    const entre = pres && p.z < (this.entre ? RUE : S.z1) && this.batisse.dedans(p.x, p.y + 1, Math.min(p.z, S.z1 - 0.01));
    if (entre && !this.entre) g.rig.pitch = Math.max(g.rig.pitch, 0.27); // l'œil passe au-dessus des chaises
    this.entre = entre;
    if (!pres) return null;
    const V = this.vueInt;
    Object.assign(V.pieds, { x: p.x, y: p.y, z: p.z });
    V.dt = dt;
    const veut = g.rig.cur.distance;
    V.voulu = entre ? THREE.MathUtils.clamp((RECUL * veut) / g.defaultCam.dist, 2.4, 7) : veut;
    return this.salleCam;
  }

  // après le ciel et le soleil de l'image (World.update)
  update(dt) {
    const g = this.game;
    L.uTaverne.value.set(LIEU.x - ORIGIN.x, LIEU.y, LIEU.z - ORIGIN.z);
    const c = g.camera;
    const loin = Math.hypot(c.position.x - L.uTaverne.value.x, c.position.z - L.uTaverne.value.z);
    this.racine.visible = !!this.salle && loin < PORTEES.vue;
    this.clos = false;
    if (!this.racine.visible) {
      this.quitter();
      return;
    }
    const p = this.local();
    const o = (this._o ||= new THREE.Vector3()).copy(c.position).sub(L.uTaverne.value);
    const dedans = this.batisse.dedans(o.x, o.y, o.z);
    const ouverte = this.porte.angle > 0.02;
    this.clos = dedans && !(ouverte && this.voitPorte(c));
    // ce qui se dessine dépend de l'œil : la salle, la maison, ou les deux quand la porte est ouverte
    const salle = dedans || (ouverte && loin < 60);
    this.salle.groupe.visible = salle;
    if (this.vie) this.vie.groupe.visible = salle;
    if (this.maison) {
      this.maison.groupe.visible = !this.clos;
      for (const j of this.jardin) j.visible = loin < PORTEES.jardin;
    }
    if (this.terrasses) this.terrasses.groupe.visible = !this.clos && loin < PORTEES.gens;
    if (this.discussion) for (const q of this.discussion.gens) q.pnj.root.visible = !this.clos && loin < PORTEES.gens;
    if (dedans !== this.dedans) {
      this.dedans = dedans;
      this.maison?.ombre(!dedans);
      this.cadre(dedans ? DEMI : 34);
    }

    // habitants : à portée d'yeux ou d'oreille
    const joueur = this.pres ? p : null;
    if (this.vie && (salle || this.d < 30)) this.vie.update(dt, joueur);
    if (this.terrasses?.groupe.visible) this.terrasses.update(dt, joueur);
    if (this.discussion && !this.clos && loin < PORTEES.gens) this.discussion.update(dt, joueur);
    vaciller(U.uTime.value);
    this.t += dt;
    if (this.t > 1.5 && this.d < 40) {
      this.t = 0;
      this.calques();
    }

    this.eclairer(dt);
    c.layers.set(this.clos ? LAYER_SALLE : 0);
    if (dedans) g.pipeline.shadowCenter.copy(CENTRE).add(L.uTaverne.value);

    // l'enfant s'efface quand la caméra entre dans son corps
    const cache = this.pres && dansBoite(PRES, p.x, p.z) && this.vueInt.dansLeCorps(o);
    if (cache !== !!this.cache) {
      this.cache = cache;
      g.character.root.visible = !cache;
    }
    this.sonner(dt, p);
    this.parole();
  }

  quitter() {
    if (this.dedans) {
      this.dedans = false;
      this.maison?.ombre(true);
      this.cadre(34);
    }
    this.k = 0;
    this.game.camera.layers.set(0);
    if (this.cache) {
      this.cache = false;
      this.game.character.root.visible = true;
    }
    this.mixer(0);
    this.parole(true);
  }

  cadre(r) {
    const { pipeline } = this.game;
    const c = pipeline.shadow.cam;
    [c.left, c.bottom, c.right, c.top] = [-r, -r, r, r];
    c.updateProjectionMatrix();
    pipeline.forceShadow = true;
  }

  voitPorte(c) {
    this._f ||= new THREE.Frustum();
    this._m ||= new THREE.Matrix4();
    this._b ||= new THREE.Sphere(new THREE.Vector3(), 1.7);
    c.updateMatrixWorld();
    this._f.setFromProjectionMatrix(this._m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this._b.center.set(PORTE.x, SOL + 1.2, S.z1).add(L.uTaverne.value);
    return this._f.intersectsSphere(this._b);
  }

  // l'œil entre : la lumière de la salle prend la place de celle du jeu en 0,7 s
  eclairer(dt) {
    const but = this.dedans ? 1 : 0;
    if (this.k !== but) {
      const pas = dt / 0.7;
      this.k = Math.abs(but - this.k) <= pas ? but : this.k + Math.sign(but - this.k) * pas;
      this.game.pipeline.forceShadow = true;
    }
    const n = U.uNight.value;
    this.ciel ||= L.uCiel.value.clone();
    L.uCiel.value.copy(this.ciel).multiplyScalar(lerp(1, 0.07, n)); // la nuit, seuls les feux éclairent
    uRayons.value = 1 - n;
    const { k } = this;
    if (!k) return;
    U.uSunColor.value.multiplyScalar(lerp(1, 1.7, k));
    FORCE.soleil = lerp(FORCE.soleil, 1.6 * (1 - 0.7 * n), k);
    FORCE.ciel = lerp(FORCE.ciel, 0.74, k);
    U.uSunDir.value.lerp(SOLEIL, k * (1 - n)).normalize();
  }

  // réglages de l'image, le temps de la dessiner : ceux du joueur ne changent pas
  dessiner(faire) {
    const s = this.game.pipeline.settings;
    const { k } = this;
    if (!k) return faire();
    const [a, b] = REALISTE.exposition;
    const garde = {};
    for (const nom of Object.keys(AIR)) {
      garde[nom] = s[nom];
      s[nom] = lerp(s[nom] ?? (nom === 'exposition' ? lerp(a, b, U.uNight.value) : 1), AIR[nom], k);
    }
    try {
      return faire();
    } finally {
      Object.assign(s, garde);
    }
  }

  // sons de la salle, au volume du jeu ; la musique du jeu s'efface à l'approche
  sonner(dt, p) {
    const { audio } = this.game;
    const s = this.sons;
    const oui = !!s && this.pres && this.d < PORTEES.son && !!audio.ready;
    this.mixer(oui ? (this.entre ? 1 : THREE.MathUtils.clamp((34 - this.d) / 18, 0, 1) * 0.8) : 0);
    if (!oui) return;
    this.entendu = performance.now();
    if (!s.ready) {
      s.resume();
      return;
    }
    const v = JSON.stringify([audio.volumes, audio.muted]);
    if (v !== this.volumes) {
      this.volumes = v;
      Object.assign(s.volumes, audio.volumes);
      s.setMuted(audio.muted);
    }
    s.oiseaux = 9; // les oiseaux sont déjà ceux du jeu
    s.update(dt, { joueur: { pos: p }, camera: this.game.camera, vie: this.vie, porte: this.porte, discussion: this.discussion });
    if (this.terrasses?.groupe.visible) this.terrasses.entendre(s);
  }

  mixer(k) {
    const { audio } = this.game;
    if (!audio.ready || !audio.bus?.music || Math.abs(k - (this.fondu ?? 0)) < 0.02) return;
    this.fondu = k;
    audio.bus.music.gain.setTargetAtTime(audio.vol('music') * (1 - k), audio.ctx.currentTime, 0.4);
  }

  // la blague du client qui rompt le silence, sous-titrée
  parole(fin = false) {
    const r = fin ? null : this.vie?.silence?.replique ?? null;
    if (r === (this.dite ?? null)) return;
    this.dite = r;
    const t = this.game.ui?.sousTitre;
    if (r) t?.montrer({ ja: '', fr: `« ${r.texte} »` });
    else t?.cacher();
  }
}
