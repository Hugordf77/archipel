// Guerrier buffle à la hache : premier ennemi. Sculpté sous Blender (scripts/modeles/buffle/blender, d'après la planche de
// l'utilisateur), allégé et cuit par jeu.py, articulé par rig.py en public/modeles/buffle.glb. Face à +Z, 2,95 m au crâne.
//
// Il décide dans cerveau.js, pose ses pieds avec foulee.js, frappe selon gestes.js, dont combat/courbes.js relie les clés ; ici,
// le corps : angles des os, hache tenue au poing (la main va où le geste le veut, le coude suit), contacts (lame, hampe,
// épaule, cornes, main, sabots, onde au sol), coups d'épée reçus. La hache n'est pas toujours au poing : elle glisse et tourne
// entre ses doigts, fait le tour de sa taille, se plante pour qu'il pivote autour, ou s'envole et revient (tirs.js).
// Maillages : buffle_corps, buffle_tete et buffle_cri (gueule ouverte, montrée pendant le cri), buffle_loin (vue lointaine, ombre).
import * as THREE from 'three';
import { Coude, Os } from '../combat/membre.js';
import { tourA } from '../locomotion/figures.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Encaisse } from '../combat/encaisse.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { groundAt, solCharge, addObstacle, removeObstacle, obstacleAt, canStand } from '../../world/navigation.js';
import { arcLame, ciblesTouchees, reserveArc } from '../locomotion/arcLame.js';
import { chocEpee } from '../combat/choc.js';
import { Cerveau, BUFFLE, DEGATS_EPEE, ecartAngle } from './cerveau.js';
import { CANAUX, FIER, MENACE, NOMS, TECHNIQUES, TENUE, TRAINE, enCanaux } from './gestes.js';
import { Foulee } from './foulee.js';
import { HACHE, Tirs, VolHache } from './tirs.js';
import { Courbe, presDe, rejoindre } from '../combat/courbes.js';

const LOIN = 60; // m : au-delà, la silhouette seule
const PORTEE = 420; // m : au-delà, rien
const RAYON = 0.62; // m : encombrement
const _qCap = new THREE.Quaternion();
const _tour = new THREE.Vector3();
const PIVOT = 1.5; // m : autour de quoi il bascule en salto
// sa résistance à tourner au cours d'un bond : au départ, au milieu, à l'arrivée
const VOL_GROUPE = { inertie: [3.2, 0.72, 1.6] }; // (au départ, la jambe pousse encore)
const VOL_DOUBLE = { inertie: [2.4, 0.95, 1.3] };
const VOL_TENDU = { inertie: [3.4, 0.95, 1.3] };
const FENTE = 1.45; // × : de combien il peut encore rallonger son pas pour atteindre sa proie
const TEND = { hanche: 0.24, bras: 0.38, penche: 0.17, tourne: 0.2, plie: 0.07 }; // m, m, rad, rad, m : corps et bras tendus vers elle
const FORCE_COUP = [0.55, 0.6, 0.72, 1.05, 1.25]; // ce que son corps encaisse de chaque coup d'épée
const ORTEILS = 0.3; // m : des chevilles aux orteils, sur quoi le pied bascule
const COTES = ['D', 'G'];
const HAUT = new THREE.Vector3(0, 1, 0);
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const [_a, _b, _c, _d, _f] = Array.from({ length: 5 }, V);
const [_q, _r, _s] = Array.from({ length: 3 }, Q);
// réserves des membres : rien n'est créé d'une image à l'autre
const [_but, _axe, _main, _coude, _poignet, _p, _pli, _genou, _g, _trouG, _axeG, _pA, _prise] = Array.from({ length: 13 }, V);
const [_q1, _q2, _q3, _qMain, _qPied, _qHache, _qA] = Array.from({ length: 7 }, Q);
const _r2 = Q();
const TOURS = NOMS.filter((n) => CANAUX[n].tour);
// l'onde du séisme (m/s, m) : elle naît à `debut` de l'impact. Plus près, seule la lame compte ; plus loin, on la saute
export const ONDE = { vitesse: 8, debut: 2.6, fin: 7.5, epais: 0.45, haut: 0.35 };
// parties du corps qui blessent, et leur rayon (m)
const PARTIES = { talon: 0.3, epaule: 0.5, tete: 0.5, main: 0.4, piedD: 0.42, piedG: 0.42 };
const FRAPPENT = { pieds: ['piedD', 'piedG'], talon: ['talon'], epaule: ['epaule'], tete: ['tete'], main: ['main'], piedD: ['piedD'] };
const AXES = { cote: new THREE.Vector3(1, 0, 0), face: new THREE.Vector3(0, 0, 1), haut: new THREE.Vector3(0, 1, 0) }; // plans de moulinet
const PERCHE = { rayon: 0.96, couche: 1.25, biais: 0.85, haut: 0.66 }; // m, rad, rad, m : le corps autour de la hache plantée
const borne = THREE.MathUtils.clamp;
const TAU = Math.PI * 2;
const amorti = (k, dt) => 1 - Math.exp(-k * dt);
const lisse = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// un tour qui se lance, file à plein régime, puis s'amortit
const filer = (u, a = 0.2) => (u <= 0 ? 0 : u >= 1 ? 1 : u < a ? (u * u) / (2 * a * (1 - a)) : u < 1 - a ? (u - a / 2) / (1 - a) : 1 - ((1 - u) * (1 - u)) / (2 * a * (1 - a)));
const bosse = (u, a = 0.25) => lisse(0, a, u) * (1 - lisse(1 - a, 1, u));
const euler = (x, y, z, out) => out.setFromEuler(_e.set(x, y, z, 'YXZ'));

// articulation du milieu d'un membre (a puis b) entre deux points, pliée vers `sens` ; rapproche `fin` si elle est trop loin
// ce que chaque membre retient de l'image précédente (combat/membre.js) ; D, G : tour de la main sur la hampe
const paire = (F) => ({ D: new F(), G: new F() });
const memoires = () => ({ D: 0, G: 0, coude: paire(Coude), bras: paire(Os), avant: paire(Os), genou: paire(Coude), cuisse: paire(Os), tibia: paire(Os) });
const _cote = new THREE.Vector3();
const _dirBras = new THREE.Vector3();
const _dir1 = new THREE.Vector3();
const _dir2 = new THREE.Vector3();

export function plier(debut, fin, a, b, sens, out) {
  const d = _d.subVectors(fin, debut);
  const l = borne(d.length(), Math.abs(a - b) + 1e-3, (a + b) * 0.998);
  d.normalize();
  fin.copy(debut).addScaledVector(d, l);
  const le = (a * a - b * b + l * l) / (2 * l);
  out.copy(sens).addScaledVector(d, -d.dot(sens)).normalize().multiplyScalar(Math.sqrt(Math.max(0, a * a - le * le)));
  return out.addScaledVector(d, le).add(debut);
}

// orientation de la hache : hampe (cap dy, montée dp) et tranchant (er)
export function repereHache(dy, dp, er, out = new THREE.Matrix4()) {
  const cp = Math.cos(dp);
  const d = _a.set(Math.sin(dy) * cp, Math.sin(dp), Math.cos(dy) * cp);
  const cote = _b.set(Math.cos(dy), 0, -Math.sin(dy));
  const haut = _c.set(-Math.sin(dy) * Math.sin(dp), cp, -Math.cos(dy) * Math.sin(dp));
  const t = haut.multiplyScalar(Math.cos(er)).addScaledVector(cote, Math.sin(er));
  return out.makeBasis(d, t, _d.crossVectors(d, t));
}

// sur la hampe, comptés de sa main : où elle entre dans le fer, où sont ses poings, et l'épaisseur du bois (m)
const HAMPE = { fer: 1.75, poing: 0.38, epais: 0.05 };

export class Buffle {
  constructor({ root = null } = {}) {
    this.root = root;
    this.objet = new THREE.Group();
    this.objet.name = 'buffle';
    this.objet.visible = false;
    this.charge = false;
    this.evenements = [];
    this.cible = { x: 0, y: 0, z: 0, r: 0.72, h: 2.7, onCoup: (c) => this.recevoir(c) }; // pour l'épée du joueur (gameplay/Combat.js)
    this.obstacle = null;
    this.arc = reserveArc();
    this.temps = 0;
    this.tirs = new Tirs(); // ce qu'il a lancé et qui court encore
    this.vol = new VolHache();
  }

  get enCombat() {
    return this.charge && !!this.cerveau?.enCombat;
  }

  // camp : { x, z, rot, rayon } ; sol : hauteur, non finie si le relief n'est pas chargé
  poser(camp, sol = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : NaN)) {
    this.camp = camp;
    this.sol = sol;
    this.cerveau = new Cerveau(camp);
    this.revenir();
    return this;
  }

  revenir() {
    Object.assign(this, { x: this.camp.x, z: this.camp.z, cap: this.camp.rot || 0, v: 0, vx: 0, vz: 0, y: null, foulee: null, mur: false });
    this.tenue = enCanaux(TENUE);
    this.elan = Object.fromEntries(NOMS.map((n) => [n, 0])); // vitesse de chaque canal de la tenue
    this.courbe ||= new Courbe(CANAUX);
    this.jeu = null; // coup que suit la courbe
    this.allonge = 1; // de combien son pas s'ajuste à la distance
    this.vire = 0; // part du pivot d'une volte
    this.culbute = 0; // salto : bascule de tout le corps (rad)
    this.bascule = Q(); // … et son orientation complète, dans son repère
    this.cherche = 0; // il se fend et tend le bras vers sa proie (0 à 1)
    this.racle = { k: 0, v: 0, x: 0, y: 0, z: 0, ux: 0, uz: 0 }; // le fer dans la terre : force, vitesse, place, sens
    this.reste = null; // pirouette : ce qu'il lui reste à tourner (rad)
    this.axe = 0; // et vers où il avance pendant qu'il tourne
    this.gel = 0; // s d'arrêt sur image
    this.fremit = { x: 0, z: 0, k: 0, s: 1, a: 0 }; // sens, ampleur (m), décalage en cours
    this.onde = null;
    this.coup = (this.coup || new Encaisse());
    this.coup.vider();
    this.mal = 0; // 0 à 1 : blessé, il se tient le flanc
    this.chute = 0;
    this.regard = { lacet: 0, tangage: 0 };
    this.cape = { x: 0, z: 0, vx: 0, vz: 0 };
    this.tablier = { x: 0, v: 0 };
    this.allure = 0;
    this.vCorps = 0;
    this.lame = null;
    this.vTour = 0;
    this.bascule0 = false; // tout le corps est basculé
    this.survole = false; // il passe par-dessus le joueur
    this.perche = null; // la hache plantée autour de laquelle il tourne
    this.ancre ||= { p: V(), q: Q() }; // hache hors de la main : sa place dans le monde…
    this.tombe = this.hautAvant = 0;
    this.tenueHache = 1; // … et de combien la main l'a reprise (0 à 1)
    this.reprise = 0.16; // s
    this.tirs.vider();
    this.vol.vif = false;
  }

  async charger(url = `${import.meta.env.BASE_URL}modeles/buffle.glb`) {
    this.installer(await new GLTFLoader().loadAsync(url));
    return this;
  }

  installer(gltf) {
    const M = {};
    gltf.scene.traverse((o) => {
      if (o.isMesh) M[o.name] = o;
    });
    const { buffle_corps: corps, buffle_tete: tete, buffle_cri: cri, buffle_loin: loin } = M;
    const m = corps.material;
    const cartes = { couleur: m.map, relief: m.normalMap, masques: m.roughnessMap, lumiere: m.emissiveMap };
    for (const t of Object.values(cartes)) {
      if (!t) continue;
      t.colorSpace = THREE.NoColorSpace; // le toonMaterial lit les valeurs sRVB telles quelles
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    const mat = toonMaterial({ cartes, color: new THREE.Color(1.12, 1.18, 1.18), outline: 0.3, rim: 0.7, pigment: 0.15, rough: 0.85 });
    const sq = corps.skeleton;
    for (const o of [corps, tete, cri, loin]) {
      o.material = mat;
      if (o !== corps) o.bind(sq, o.bindMatrix);
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 4.2);
    }
    const ombre = new THREE.SkinnedMesh(loin.geometry, mat);
    ombre.name = 'buffle_ombre';
    ombre.layers.set(LAYER_SHADOW);
    ombre.bind(sq, loin.bindMatrix);
    ombre.boundingSphere = loin.boundingSphere;
    loin.parent.add(ombre);
    cri.visible = false;
    Object.assign(this, { corps, tete, cri, loin, ombre });

    // os au repos, repère du buffle : places et orientations
    const armature = corps.parent;
    armature.updateMatrixWorld(true);
    const inv = armature.matrixWorld.clone().invert();
    this.os = {};
    this.repos = {};
    this.ordre = [];
    for (const b of sq.bones) {
      this.os[b.name] = b;
      const parent = b.parent.isBone ? b.parent.name : null;
      const qp = Q();
      _m.multiplyMatrices(inv, b.parent.matrixWorld).decompose(_a, qp, _b);
      this.repos[b.name] = {
        parent,
        p: V().setFromMatrixPosition(_m.multiplyMatrices(inv, b.matrixWorld)),
        avant: qp.clone().invert(),
        apres: qp.clone().multiply(b.quaternion),
        local: b.position.clone(),
      };
      this.ordre.push(b.name);
    }
    // place et orientation courantes de chaque os, tenues à jour par tourner()
    this.P = Object.fromEntries(this.ordre.map((n) => [n, V()]));
    this.Q = Object.fromEntries(this.ordre.map((n) => [n, Q()]));
    const R = (n) => this.repos[n].p;
    this.membres = {};
    for (const c of COTES) {
      const seg = (n1, n2) => V().subVectors(R(n2), R(n1));
      const bras = seg(`bras_${c}`, `avantbras_${c}`);
      const avant = seg(`avantbras_${c}`, `main_${c}`);
      const cuisse = seg(`cuisse_${c}`, `tibia_${c}`);
      const tibia = seg(`tibia_${c}`, `pied_${c}`);
      this.membres[c] = {
        lb: bras.length(), la: avant.length(), lc: cuisse.length(), lt: tibia.length(),
        bras: bras.normalize(), avant: avant.normalize(), cuisse: cuisse.normalize(), tibia: tibia.normalize(),
      };
    }
    // hache : hampe au repos, poing, bout de la lame (le sommet le plus loin le long de la hampe)
    const poing = R('arme').clone();
    this.poing = { D: poing, G: V().set(-poing.x, poing.y, poing.z) };
    this.hampe = V().set(0.66, -0.29, 0.69).normalize();
    const dy0 = Math.atan2(this.hampe.x, this.hampe.z);
    this.repere0 = Q().setFromRotationMatrix(repereHache(dy0, Math.asin(this.hampe.y), 0)).invert();
    const pos = corps.geometry.attributes.position;
    const ix = corps.geometry.attributes.skinIndex;
    const po = corps.geometry.attributes.skinWeight;
    const arme = sq.bones.indexOf(this.os.arme);
    let loinM = 0;
    this.bout = V();
    for (let i = 0; i < pos.count; i++) {
      if (ix.getX(i) !== arme || po.getX(i) < 0.9) continue;
      const l = _a.fromBufferAttribute(pos, i).sub(poing).length();
      if (l > loinM) {
        loinM = l;
        this.bout.copy(_a);
      }
    }
    // la pose de tenue est celle de la sculpture
    Object.assign(TENUE, { ang: Math.atan2(poing.x, poing.z), r: Math.hypot(poing.x, poing.z), h: poing.y, dy: dy0, dp: Math.asin(this.hampe.y) });
    enCanaux(TENUE, this.tenue);
    // points du corps qui blessent : la lame (du col au bout), le talon de la hampe, l'épaule, le mufle, la paume
    this.col = this.hampe.clone().multiplyScalar(0.12);
    this.talon = this.hampe.clone().multiplyScalar(-0.42);
    this.objet.add(armature);
    if (this.root) this.root.add(this.objet);
    this.charge = true;
  }

  // tourne un os de q (axes du buffle, relatif à son parent) et tient à jour sa place
  tourner(nom, q, decale = null) {
    const r = this.repos[nom];
    const b = this.os[nom];
    b.quaternion.copy(r.avant).multiply(q).multiply(r.apres);
    const p = this.P[nom];
    if (r.parent) {
      const rp = this.repos[r.parent];
      p.subVectors(r.p, rp.p).applyQuaternion(this.Q[r.parent]).add(this.P[r.parent]);
      this.Q[nom].copy(this.Q[r.parent]).multiply(q);
    } else {
      p.copy(r.p);
      this.Q[nom].copy(q);
    }
    if (decale) {
      p.add(decale);
      b.position.copy(_f.copy(decale).applyQuaternion(r.avant)).add(r.local);
    }
  }

  // tourne un os pour que son orientation (axes du buffle) soit `voulue`
  orienter(nom, voulue) {
    this.tourner(nom, _s.copy(this.Q[this.repos[nom].parent]).invert().multiply(voulue));
  }

  // ce que montre sa barre de vie (ui/barreEnnemi.js)
  get nom() {
    return 'Guerrier buffle';
  }

  get vie() {
    return this.cerveau ? this.cerveau.pv / BUFFLE.pv : 1;
  }

  get colere() {
    return this.cerveau?.phase === 2;
  }

  get mortDepuis() {
    return this.cerveau?.etat === 'mort' ? this.cerveau.mortT + 1e-3 : 0;
  }

  // coup d'épée (gameplay/Combat.js) : { coup (1 à 5), point, sens (vers où file la lame : [x, z], unité) }
  recevoir({ coup = 1, point = null, sens = null, fort = 1 } = {}) {
    if (!this.charge || this.cerveau.etat === 'mort') return;
    // la lame l'emporte dans sa course, et le chasse loin de celui qui frappe
    const J = this._cibleVol || this;
    const l = Math.hypot(this.x - J.x, this.z - J.z) || 1;
    let px = ((this.x - J.x) / l) * 0.75 + (sens ? sens[0] : 0);
    let pz = ((this.z - J.z) / l) * 0.75 + (sens ? sens[1] : 0);
    const n = Math.hypot(px, pz) || 1;
    px /= n;
    pz /= n;
    const cote = px * Math.cos(this.cap) - pz * Math.sin(this.cap);
    const avant = px * Math.sin(this.cap) + pz * Math.cos(this.cap);
    const r = this.cerveau.recevoir(coup, (this._f ||= []), cote, fort);
    this._f.length = 0;
    // un coup qu'il encaisse sans broncher se voit : le corps ne plie pas
    const force = (FORCE_COUP[coup - 1] ?? 0.6) * (r === 'tient' ? 0.4 : r === 'touche' ? 1 : 0.65);
    this.coup.frapper(force, cote, avant, coup === 5 ? 1 : 0);
    this.gel = Math.max(this.gel, r === 'rompu' ? 0.12 : chocEpee(coup, r).gel); // les deux corps s'arrêtent ensemble
    Object.assign(this.fremit, { x: px, z: pz, k: r === 'tient' ? 0 : 0.022 * force, a: 0 });
    this.dire(r === 'touche' ? 'blesse' : r, { ...(point && { x: point[0], y: point[1], z: point[2] }), coup, force, dx: px, dz: pz });
    return r;
  }

  // peut-on passer entre ses jambes, ou prendre appui sur lui ?
  get ouvert() {
    return !!this.cerveau && this.cerveau.etat !== 'charge' && this.cerveau.etat !== 'mort' && !this.survole;
  }

  // sa hache plantée devant lui : du fer à ses mains, puis son épaule. Un chemin (gameplay/moments.js) ; null sinon
  pont() {
    const C = this.cerveau;
    const g = C?.geste;
    if (!this.lame || C.etat !== 'geste' || !g.G.actif || g.G.par !== 'lame' || !g.sol || g.nom === 'arrache') return null;
    if ((g.t < g.actif[1] && !(g.coince > 0)) || g.t > (g.a ?? g.fin) || this.survole || this.vol.vif || this.tenueHache < 1) return null;
    const f = this.lame.pointe;
    if (f[1] - this.y > 0.75) return null;
    return this.hampeMonde();
  }

  // le dessus de la hampe telle qu'elle est à cette image, du fer à ses poings : le chemin sous les pieds du joueur. debut : part déjà
  // passée quand il saute dessus de côté
  hampeMonde(debut = 0) {
    const axe = _axe.copy(this.hampe).applyQuaternion(this.Q.arme);
    const a = this.monde(_a.copy(this.P.arme).addScaledVector(axe, HAMPE.fer + (HAMPE.poing - HAMPE.fer) * debut), (this._pa ||= [0, 0, 0]));
    const m = this.monde(_a.copy(this.P.arme).addScaledVector(axe, HAMPE.poing), (this._pm ||= [0, 0, 0]));
    const e = this.monde(this.P.bras_D, (this._pe ||= [0, 0, 0]));
    const q = (this._pont ||= {});
    [q.xa, q.ha, q.za] = [a[0], Math.max(0.05, a[1] - this.y + HAMPE.epais), a[2]];
    [q.xb, q.hb, q.zb] = [m[0], m[1] - this.y + HAMPE.epais + 0.04, m[2]];
    [q.xe, q.he, q.ze] = [e[0], e[1] - this.y + 0.16, e[2]];
    return q;
  }

  // temps (s) avant que sa hache en vol ne passe sur j
  arriveHache(j) {
    const o = (this._ma ||= [0, 0, 0]);
    this.monde(this.P.arme, o);
    return this.vol.arrive(j, o[0], o[1], o[2], (x, z) => {
      const y = this.sol(x, z);
      return Number.isFinite(y) ? y : this.y;
    });
  }

  // le joueur l'attrape : lui reste la main tendue, à l'attendre
  saisir() {
    const g = this.cerveau.geste;
    if (g?.G.lance) {
      g.coinceA = Math.max(g.t, g.instant(1.6));
      g.coince = 6;
    }
    (this.p0 ||= new THREE.Vector3()).copy(this.ancre.p);
    (this.q0 ||= Q()).copy(this.ancre.q);
    this.saisieT = 0;
  }

  lacherSaisie(duree) {
    this.saisie = null;
    if (this.cerveau.geste) this.cerveau.geste.coince = 0;
    this.lacherVol(duree);
  }

  // … et la lui renvoie : droit au poitrail, en tournoyant
  renvoyer(cap) {
    const S = this.saisie;
    if (!S) return;
    this.saisie = null;
    const d = Math.hypot(this.x - S.x, this.z - S.z);
    this.renvoi = { t: 0, duree: borne(d / 24, 0.12, 0.5), x: S.x, y: S.y, z: S.z, tour: S.tour, cap, fini: false };
  }

  finRenvoi() {
    this.renvoi = null;
    if (this.cerveau.geste) this.cerveau.geste.coince = 0;
    this.lacherVol(0.42);
  }

  // un pied s'appuie sur lui de tout son élan : son buste recule, ses jambes tiennent
  bousculer(dx, dz, force = 0.6) {
    if (!this.charge || this.cerveau.etat === 'mort') return;
    this.coup.frapper(force, dx * Math.cos(this.cap) - dz * Math.sin(this.cap), dx * Math.sin(this.cap) + dz * Math.cos(this.cap), 0);
    this.gel = Math.max(this.gel, 0.045);
  }

  dire(type, plus = {}) {
    this.evenements.push({ type, x: this.x, y: this.y, z: this.z, ...plus });
  }

  // un coup part de la pose et de l'élan du moment, jamais d'une pose de départ
  debutGeste(g) {
    this.jeu = g;
    this.lame = null;
    this.allonge = 1;
    this.vire = 0;
    this.reste = null;
    this.axe = this.cap;
    this.perche = null;
    // coupé dans son geste, il rappelle sa hache
    if (this.vol.vif && !this.saisie && !this.renvoi) this.lacherVol(0.34);
    const premiere = g.G.cles[1][1];
    for (const n of TOURS) this.tenue[n] = presDe(this.tenue[n], premiere[n]);
    this.courbe.partir(g.G.cles, this.tenue, this.elan, this.cerveau.enCombat ? MENACE : TENUE, g.instant);
  }

  // joueur { x, y, z } ; touchable : il peut recevoir un coup ; garde : { cap } s'il lève son bouclier ; etat : ce que fait son
  // corps (combat/decision.js), tel qu'on le voit ; intouchable : une esquive bien placée, le coup passe sans compter
  update(joueur, dt = 0, touchable = false, garde = null, etat = 'libre', intouchable = false) {
    if (!this.charge || !this.camp) return;
    const d = Math.hypot(joueur.x - this.x, joueur.z - this.z);
    if (d > PORTEE) {
      this.objet.visible = false;
      return;
    }
    if (!this.foulee) {
      const y = this.sol(this.x, this.z);
      if (!Number.isFinite(y)) return;
      this.y = y;
      this.foulee = new Foulee((x, z) => {
        const h = this.sol(x, z);
        return Number.isFinite(h) ? h : this.y;
      });
      this.foulee.poser(this.x, this.z, this.cap);
    }
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    // arrêt sur image : le choc se lit
    if (this.gel > 0) {
      this.gel -= dt;
      this.objet.visible = true;
      // la lame s'enfonce : tout son corps vibre dans le sens du coup
      const f = this.fremit;
      if (f.k > 0) {
        f.s = -f.s;
        const a = f.s * f.k * Math.min(1, Math.max(0, this.gel) / 0.06);
        this.objet.position.x += f.x * (a - f.a);
        this.objet.position.z += f.z * (a - f.a);
        f.a = a;
      }
      return;
    }
    this.temps += dt;
    // vitesse à laquelle le joueur s'éloigne, adoucie
    const recul = this.dAvant === undefined ? 0 : borne((d - this.dAvant) / dt, -9, 9);
    this.dAvant = d;
    this.recul = (this.recul || 0) + (recul - (this.recul || 0)) * amorti(6, dt);
    this.decider(joueur, d, dt, touchable, etat);
    if (!this.foulee) return; // il vient de renaître à son camp
    if (this.cerveau.etat === 'mort' && this.cerveau.mortT > 9) {
      this.objet.visible = false;
      return;
    }
    this.objet.visible = true;
    const pres = d < LOIN;
    const t = this.cerveau.geste?.t ?? 0;
    const g = this.cerveau.geste?.gueule;
    const gueule = this.cerveau.etat === 'charge' || (this.cerveau.etat === 'mort' && this.cerveau.mortT < 0.8) || (!!g && t > g[0] && t < g[1]);
    this.corps.visible = pres;
    this.tete.visible = pres && !gueule;
    this.cri.visible = pres && gueule;
    this.loin.visible = !pres;
    // la hache peut être loin de lui : ne pas l'effacer quand lui sort de l'image
    if (this.corps.frustumCulled === this.vol.vif) for (const o of [this.corps, this.tete, this.cri, this.ombre]) o.frustumCulled = !this.vol.vif;
    this.pasT = dt;
    this.composer(joueur, d, dt);
    this.traverser(joueur, touchable, garde, touchable && intouchable);
    Object.assign(this.cible, { x: this.x, y: this.y, z: this.z, h: 2.7 - 0.9 * this.tenue.accroupi - 0.7 * this.tenue.genou });
  }

  libre(x, z, r = RAYON) {
    const o = obstacleAt(x, z, r, this.obstacle, this.y);
    return !o && canStand(x, z, this.y, 0.4);
  }

  decider(joueur, d, dt, touchable, etat) {
    const C = this.cerveau;
    const vers = Math.atan2(joueur.x - this.x, joueur.z - this.z);
    // rien entre eux : sondé trois fois par seconde
    this.sonde = (this.sonde ?? 0) - dt;
    if (this.sonde <= 0) {
      this.sonde = 0.33;
      this.voie = true;
      // la place de retomber derrière le joueur, et de tourner autour de sa hache
      this.derriere = this.libre(joueur.x + Math.sin(vers) * 1.8, joueur.z + Math.cos(vers) * 1.8, 0.8);
      this.large = true;
      for (let i = 0; i < 6; i++) if (!this.libre(this.x + Math.sin(vers) * 1.5 + Math.sin(i * 1.05) * 2.2, this.z + Math.cos(vers) * 1.5 + Math.cos(i * 1.05) * 2.2, 0.3)) this.large = false;
      for (let l = 1.5; l < Math.min(d - 1, 18); l += 1.2) if (obstacleAt(this.x + Math.sin(vers) * l, this.z + Math.cos(vers) * l, 0.3, this.obstacle, this.y)) this.voie = false;
    }
    this._cibleVol = joueur;
    const vu = (this._vu ||= {});
    vu.x = this.x;
    vu.z = this.z;
    vu.cap = this.cap;
    vu.d = d;
    vu.ang = ecartAngle(vers, this.cap);
    vu.dy = (joueur.y ?? this.y) - this.y;
    vu.touchable = touchable;
    vu.libre = this.voie;
    vu.mur = this.mur;
    vu.etat = etat;
    vu.recul = this.recul;
    vu.derriere = this.derriere;
    vu.large = this.large;
    const ordre = C.penser(vu, dt);
    if (!C.geste) this.jeu = null;
    else if (C.geste !== this.jeu) {
      this.debutGeste(C.geste);
      C.geste.t = dt; // il a déjà bougé dans cette image : aucun temps mort entre deux coups
    }
    for (const f of ordre.faits) {
      if (f === 'revient') this.revenir();
      if (f === 'onde') {
        this.monde(_a.copy(this.bout).applyQuaternion(this.Q.arme).add(this.P.arme), (this._o ||= [0, 0, 0]));
        this.onde = { x: this._o[0], z: this._o[2], y: this.y, r: ONDE.debut, touche: false };
      }
      if (f === 'sol') this.dire(f, { geste: C.geste?.nom, ...this.boutAuSol() });
      else this.dire(f, { geste: C.geste?.nom, lourd: !!C.geste?.G.lourd });
    }
    if (!this.foulee) return;
    if (C.geste) for (const q of C.geste.tirs) if (!q.parti && C.geste.t >= q.t) this.tirer(q, d);
    if (C.etat === 'mort') {
      if (this.vol.vif) this.lacherVol(0.5);
      this.chute = Math.min(1, this.chute + dt / 1.5);
      this.retirer();
      this.v = this.vx = this.vz = 0;
      this.foulee.avancer(dt, this.x, this.z, this.cap, 0, 0);
      return;
    }
    // rotation : lourde, qui prend son élan
    const G = C.geste;
    this.survole = !!G?.G.passe && G.t > G.saute[0] && G.t < G.saute[1];
    if (G?.plante && G.t >= G.plante[0] && G.t < G.plante[1]) return this.tournerPerche(G, dt);
    const e = ecartAngle(ordre.cap, this.cap);
    const w = borne(e * (G ? 9 : 5), -ordre.tour, ordre.tour);
    this.vTour += (w - this.vTour) * amorti(ordre.tour ? 9 : 16, dt);
    this.cap += (this.vTour + (G ? this.tenue.tourne * this.vire : 0)) * dt;
    // vitesse voulue, et élan du geste
    if (G) this.ajuster(G, vu);
    const pousse = G ? this.tenue.avance * G.presse * (this.tenue.avance > 0 ? this.allonge : 1) : 0;
    const cote = G ? this.tenue.derive * G.presse * C.sensTour : 0;
    const route = G?.G.pirouette ? this.axe : this.cap;
    const sc = Math.sin(route);
    const cc = Math.cos(route);
    const vx = Math.sin(ordre.dir) * ordre.v + sc * pousse + cc * cote;
    const vz = Math.cos(ordre.dir) * ordre.v + cc * pousse - sc * cote;
    const k = G ? 1 - Math.exp(-dt * (G.t < 0.12 ? 14 : 40)) : amorti(C.etat === 'charge' ? 4.2 : 7, dt);
    this.vx += (vx - this.vx) * k;
    this.vz += (vz - this.vz) * k;
    this.v = Math.hypot(this.vx, this.vz);
    this.mur = false;
    if (this.v > 0.02) {
      let nx = this.x + this.vx * dt;
      let nz = this.z + this.vz * dt;
      // il ne traverse pas sa proie
      const j = Math.hypot(joueur.x - nx, joueur.z - nz);
      if (this.survole) {
        // par-dessus sa proie
      } else if (j < 1.15 && j < d && C.etat !== 'charge') {
        // il glisse jusqu'au contact et s'y tient, sans avancer une image sur deux
        const l = borne((d - 1.15) / (d - j), 0, 1);
        nx = this.x + this.vx * dt * l;
        nz = this.z + this.vz * dt * l;
      } else if (!this.libre(nx, nz)) {
        this.mur = true;
        // longe l'obstacle
        const cap = Math.atan2(this.vx, this.vz);
        const l = this.v * dt;
        const a = C.etat === 'charge' ? null : [0.6, -0.6, 1.2, -1.2, 1.6, -1.6].find((o) => this.libre(this.x + Math.sin(cap + o) * l, this.z + Math.cos(cap + o) * l));
        nx = a == null ? this.x : this.x + Math.sin(cap + a) * l;
        nz = a == null ? this.z : this.z + Math.cos(cap + a) * l;
      }
      // vitesse réelle : contre un mur, il ne pédale pas sur place
      if (this.mur || (nx === this.x && nz === this.z)) {
        this.vx = (nx - this.x) / dt;
        this.vz = (nz - this.z) / dt;
        this.v = Math.hypot(this.vx, this.vz);
      }
      this.x = nx;
      this.z = nz;
    }
    // allure que suit le corps : jamais d'à-coup, et nulle pendant un coup, qui a ses propres appuis
    this.vCorps += ((G && G.t < G.libre && (G.pas.length || G.saute) ? 0 : this.v) - this.vCorps) * amorti(12, dt);
    this.appuis(G, dt);
    for (const p of this.foulee.evenements.splice(0)) this.evenements.push(p);
    // le joueur ne le traverse pas non plus, sauf quand il charge
    // … ou qu'il lui passe entre les jambes (dessous, dit par app/Game.js) ; le temps de comprendre où il est passé, il ne lance rien
    if (this.dessous && !C.geste && C.etat === 'combat') C.repit = Math.max(C.repit, 0.28);
    if (C.etat === 'charge' || this.survole || this.dessous) this.retirer();
    else if (!this.obstacle || Math.hypot(this.obstacle.x - this.x, this.obstacle.z - this.z) > 0.12) {
      this.retirer();
      this.obstacle = addObstacle({ x: this.x, z: this.z, r: 0.55, bas: this.y - 3, haut: this.y + 2.6 });
    }
  }

  // tant qu'il vise, il règle la longueur de son pas (ou l'angle de sa volte) sur la distance ; ensuite, plus rien ne bouge
  ajuster(g, vu) {
    if (g.G.pirouette) this.tourbillon(g, vu);
    if (g.t >= g.vise && (this.vire || !g.G.tour)) return;
    if (g.G.tour) {
      // la volte décide de son angle d'un coup, au moment de partir
      if (g.t >= g.vise * 0.6 && !this.vire) {
        const S = this.courbe.somme('tourne', g.t, g.fin);
        const but = Math.sign(g.G.tour) * borne(Math.abs(vu.ang), 1.2, Math.PI);
        this.vire = borne(but / S, 0.3, 1.8);
      }
      return;
    }
    if (g.G.passe) {
      // il se reçoit derrière elle
      const S = this.courbe.somme('avance', g.t, g.saute[1]) * g.presse;
      if (S > 0.3) this.allonge = borne((vu.d + g.G.passe) / S, 0.3, 2.2);
      return;
    }
    if (!g.actif || !g.G.allonge) return;
    const porte = (g.actif[0] + g.actif[1]) / 2;
    const S = this.courbe.somme('avance', g.t, porte) * g.presse;
    // reculer ne suffit pas : il vise la place où sa proie sera, et se jette dessus
    const d = vu.d + borne(this.recul || 0, -2, 5) * Math.max(0, porte - g.t) * 0.75;
    if (S > 0.15) this.allonge = borne((d - g.G.juste) / S, g.G.allonge[0], g.G.allonge[1] * (g.G.onde ? 1 : FENTE));
  }

  // pirouette : un tour entier, puis face à sa proie quand le fer porte. Il la retrouve à chaque image, jusqu'à l'engagement
  tourbillon(g, vu) {
    const porte = (g.actif[0] + g.actif[1]) / 2;
    if (this.reste === null) this.reste = vu.ang + TAU * g.G.pirouette;
    else this.reste -= this.cap - this.capAvant;
    this.capAvant = this.cap;
    if (g.t >= g.vise) return;
    this.reste = vu.ang + TAU * Math.round((this.reste - vu.ang) / TAU);
    this.axe = this.cap + vu.ang;
    const S = this.courbe.somme('tourne', g.t, porte);
    if (S > 0.6) this.vire = borne(this.reste / S, 0.5, 2);
  }

  // pieds : ceux du geste quand il en veut, sinon la marche
  appuis(g, dt) {
    const F = this.foulee;
    F.saut = 0;
    const pose = !!g && g.t < g.libre && (g.pas.length > 0 || !!g.saute);
    if (!pose) {
      const gr = g?.nom === 'gratte' || g?.nom === 'recharge' ? borne(g.t / g.fin, 0, 1) : 0;
      F.avancer(dt, this.x, this.z, this.cap, this.vx, this.vz, gr);
      return;
    }
    if (g.saute) {
      const [a, b] = g.saute;
      const u = borne((g.t - a) / (b - a), 0, 1);
      F.saut = 4 * g.G.saut * u * (1 - u);
      if (u > 0 && u < 1 && !g.decolle) {
        g.decolle = true;
        for (const c of COTES) F.enjamber(c, b - g.t, 0);
      }
      if (g.decolle && u >= 1 && !g.atterri) {
        g.atterri = true;
        this.dire('atterrit', { x: this.x, y: this.y, z: this.z, geste: g.nom });
      }
      if (g.decolle && u < 1) for (const c of COTES) this.viserPied(c, b, c === 'D' ? -0.5 : 0.48, c === 'D' ? -0.2 : 0.35, g.t);
    }
    for (const p of g.pas) {
      if (!p.parti && g.t >= p.t[0]) {
        p.parti = true;
        F.enjamber(p.c, Math.max(0.1, p.t[1] - g.t), g.G.pirouette ? 0.1 : 0.16);
      }
      if (p.parti && g.t < p.t[1]) this.viserPied(p.c, p.t[1], p.x, p.z, g.t);
    }
    F.tenir(dt, this.x, this.z, this.cap, !!g.G.pirouette);
  }

  // autour de la hache plantée : le corps suit son cercle, couché, les sabots vers le dehors ; il revient d'où il est parti
  tournerPerche(g, dt) {
    const F = this.foulee;
    const K = (this.perche ||= this.planter(g));
    const u = borne((g.t - g.plante[0]) / (g.plante[1] - g.plante[0]), 0, 1);
    const s = filer(u, 0.3);
    const b = bosse(u, 0.3);
    const r = K.r + (PERCHE.rayon - K.r) * b;
    const phi = K.phi + TAU * s * K.sens;
    this.x = K.x + Math.sin(phi) * r;
    this.z = K.z + Math.cos(phi) * r;
    const cap = phi + Math.PI - PERCHE.biais * b * K.sens;
    this.vTour = 0;
    this.cap = K.cap0 + (phi - K.phi) - PERCHE.biais * b * K.sens + ecartAngle(K.phi + Math.PI, K.cap0) * lisse(0, 0.2, u) * (1 - lisse(0.8, 1, u));
    this.perche.cap = cap;
    this.perche.couche = PERCHE.couche * b * K.sens;
    this.vx = this.vz = this.v = 0;
    if (!g.decolle) {
      g.decolle = true;
      for (const c of COTES) F.enjamber(c, Math.max(0.1, g.plante[1] - g.t), 0);
    }
    F.saut = PERCHE.haut * b;
    // les pieds retrouvent leur place du départ
    for (const c of COTES) {
      const x = c === 'D' ? -0.5 : 0.48;
      const z = c === 'D' ? -0.2 : 0.3;
      const [si, co] = [Math.sin(K.cap0), Math.cos(K.cap0)];
      F.viser(c, K.x0 + si * z + co * x, K.z0 + co * z - si * x, K.cap0);
    }
    F.tenir(dt, this.x, this.z, this.cap);
    for (const p of F.evenements.splice(0)) this.evenements.push(p);
    this.mur = false;
    this.vCorps += (0 - this.vCorps) * amorti(12, dt);
    this.retirer();
  }

  planter(g) {
    // la hache telle qu'elle est à cet instant, laissée dans la terre
    this.ancrer();
    const o = this.monde(_a.copy(this.bout).applyQuaternion(this.Q.arme).add(this.P.arme), [0, 0, 0]);
    this.dire('plante', { x: o[0], y: this.sol(o[0], o[2]), z: o[2], geste: g.nom });
    const x = (o[0] + this.ancre.p.x) / 2;
    const z = (o[2] + this.ancre.p.z) / 2;
    return { x, z, x0: this.x, z0: this.z, cap0: this.cap, r: Math.hypot(this.x - x, this.z - z), phi: Math.atan2(this.x - x, this.z - z), sens: 1, couche: 0 };
  }

  // la hache quitte la main : sa place dans le monde
  ancrer() {
    const o = this.monde(_a.copy(this.P.arme), (this._o ||= [0, 0, 0]));
    this.ancre.p.set(o[0], o[1], o[2]);
    this.ancre.q.copy(this.objet.quaternion).multiply(this.Q.arme);
    this.tenueHache = 0;
  }

  lacherVol(duree) {
    this.vol.vif = false;
    this.reprise = duree;
  }

  // il lance : lames de feu, faille, bloc de terre, hache
  tirer(q, d) {
    q.parti = true;
    const g = this.cerveau.geste;
    const o = this.monde(_a.copy(this.bout).applyQuaternion(this.Q.arme).add(this.P.arme), (this._o ||= [0, 0, 0]));
    const vers = this.versG === g ? this.vers : this.cap;
    if (q.forme === 'hache') {
      this.ancrer();
      const n = _b.copy(this.hampe).applyQuaternion(this.ancre.q);
      const c = _c.copy(n).multiplyScalar(HACHE.centre).add(this.ancre.p);
      // jusqu'où : au-delà du joueur, sans traverser un mur
      const loin = this.loinG ?? d;
      const but = Math.atan2(this.x + Math.sin(vers) * loin - c.x, this.z + Math.cos(vers) * loin - c.z);
      let l = borne(loin + 3.5, 8, 17);
      for (let k = 2; k < l; k += 0.7) if (!this.libre(c.x + Math.sin(but) * k, c.z + Math.cos(but) * k, 0.4)) l = Math.max(3, k - 1);
      const T = g.lance[1] - g.t;
      const dy = this.vol.dyFin = this.courbe.valeur(this.courbe.canaux.find((k) => k.nom === 'dy'), g.lance[1]);
      this.vol.partir(c.x, c.y, c.z, but, Math.atan2(n.x, n.z), T, l, dy + this.cap);
      this.vol.montee = Math.asin(borne(n.y, -1, 1));
      this.vol.g = g;
      this.dire('lance', { x: o[0], y: o[1], z: o[2] });
      return;
    }
    const sol = this.sol(this.x, this.z);
    const y0 = Number.isFinite(sol) ? sol : this.y;
    const [a, b] = [Math.sin(vers), Math.cos(vers)];
    const devant = q.devant ?? 1.6;
    const y = q.forme === 'roc' ? y0 + (q.haut ?? 1.5) : q.forme === 'faille' ? y0 : Math.min(o[1], y0 + 1.8);
    const n = q.forme === 'faille' && this.cerveau.phase === 2 ? 1 : 0; // passé la mi-vie, la terre s'ouvre en trois
    for (let i = -n; i <= n; i++) {
      const cap = vers + i * 0.36;
      const t = this.tirs.naitre(q.forme, this.x + Math.sin(cap) * devant, y, this.z + Math.cos(cap) * devant, cap, { incl: q.incl || 0, d: Math.max(3, (this.loinG ?? d) - devant), sol: y0 });
      this.dire('tir', { forme: q.forme, x: this.x + a * devant, y, z: this.z + b * devant, t });
    }
  }

  // où poser le pied pour qu'il soit en (x, z) sous le corps à l'instant `quand`
  viserPied(c, quand, x, z, t) {
    const K = this.courbe;
    const cap = this.cap + (this.vire ? K.somme('tourne', t, quand) * this.vire : 0);
    const s = Math.sin(cap);
    const o = Math.cos(cap);
    const presse = this.cerveau.geste?.presse ?? 1;
    const av = K.somme('avance', t, quand) * presse;
    let l = av * (av > 0 ? this.allonge : 1);
    // sa proie l'arrête : le pied ne se pose pas au-delà
    const vu = this._vu;
    const pirouette = !!this.cerveau.geste?.G.pirouette;
    if (l > 0 && !this.cerveau.geste?.G.passe && (pirouette || Math.abs(vu.ang) < 0.7)) l = Math.min(l, Math.max(0, vu.d - 1.15));
    const der = K.somme('derive', t, quand) * presse * this.cerveau.sensTour;
    if (pirouette) {
      // le corps avance vers sa proie pendant que les pieds tournent autour de lui
      const cx = this.x + Math.sin(this.axe) * l;
      const cz = this.z + Math.cos(this.axe) * l;
      this.foulee.viser(c, cx + s * z + o * x, cz + o * z - s * x, cap, cx, cz);
      return;
    }
    this.foulee.viser(c, this.x + s * (l + z) + o * (x + der), this.z + o * (l + z) - s * (x + der), cap);
  }

  retirer() {
    if (this.obstacle) removeObstacle(this.obstacle);
    this.obstacle = null;
  }

  // toute la pose de l'image
  composer(joueur, d, dt) {
    const C = this.cerveau;
    const F = this.foulee;
    const t = this.temps;
    const course = lisse(2.2, 5, this.vCorps);
    const marche = lisse(0.2, 1.2, this.vCorps) * (1 - course);
    this.allure += (course - this.allure) * amorti(6, dt);
    this.mal += ((C.enCombat ? 1 - lisse(0.12, 0.4, C.pv / BUFFLE.pv) : 0) - this.mal) * amorti(2, dt);
    // tenue de la hache et du buste : la courbe du geste, sinon un ressort qui part de l'élan laissé
    if (this.jeu) this.courbe.lire(this.jeu.t, this.tenue, this.elan);
    else {
      const repos = C.etat === 'combat' ? (C.fier ? FIER : MENACE) : TENUE;
      const f = C.etat === 'combat' ? C.fatigue : 0;
      const base = (this._base ||= {});
      const u = C.etat === 'charge' ? 1 : this.allure;
      for (const n of NOMS) {
        const s = CANAUX[n].de || n;
        const x = presDe(TRAINE[s], CANAUX[n].tour ? repos[s] : TRAINE[s]);
        base[n] = repos[s] + (x - repos[s]) * u;
      }
      base.pencheB = base.pencheT = base.pencheP = base.pencheP + 0.14 * f * (1 - u);
      base.h -= 0.06 * f;
      base.tete += 0.08 * f;
      // blessé : le buste se casse, sa main libre se plaque au flanc dès qu'il ne court plus
      const m = this.mal * (1 - u);
      if (m > 0.01) {
        base.pencheB = base.pencheT = base.pencheP = base.pencheP + 0.13 * m;
        base.accroupi += 0.05 * m;
        base.roule += 0.07 * m;
        base.ga = 0.85 * m;
        base.gang = 0.5;
        base.gr = 0.4;
        base.gh = 1.12;
      }
      if (C.etat === 'charge') {
        base.pencheB = base.pencheT = base.pencheP = 0.72;
        base.tete = 0.42;
        base.accroupi = 0.2;
      }
      for (const n of TOURS) this.tenue[n] = presDe(this.tenue[n], base[n]);
      rejoindre(this.tenue, this.elan, base, NOMS, C.etat === 'charge' ? 11 : 7, dt);
    }
    const T = this.tenue;
    this.coup.avancer(dt);
    const X = this.coup.x;
    const sur = Math.max(0, X.bras);
    const mort = this.chute;
    const genoux = Math.max(lisse(0, 0.45, mort), T.genou);
    const tombe = lisse(0.4, 1, mort) ** 1.5;

    // sol sous lui, adouci
    const P = F.pieds;
    const sol = (P.D.y - P.D.leve + P.G.y - P.G.leve) / 2;
    this.y += ((Number.isFinite(sol) ? sol : this.y) - this.y) * amorti(12, dt);
    // au moment où le fer part, tout le corps va chercher sa proie : hanches, épaule, bras. La direction est celle de
    // l'engagement, elle ne se corrige plus ensuite
    const gA = C.geste?.actif ? C.geste : null;
    let but = 0;
    if (gA && !gA.G.tour) {
      const [a, z] = gA.actif;
      if (gA.t < gA.vise || this.versG !== gA) {
        this.versG = gA;
        this.vers = Math.atan2(joueur.x - this.x, joueur.z - this.z);
        this.loinG = d;
      }
      if (gA.G.par === 'lame' ? !gA.G.onde : gA.G.par !== 'tir' && !FRAPPENT[gA.G.par]?.[0].startsWith('pied')) but = lisse(a - 0.16, a + (z - a) * 0.4, gA.t) * (1 - lisse(z, z + 0.3, gA.t)) * lisse(1.3, 2.2, this.loinG);
    }
    this.cherche += (but - this.cherche) * amorti(26, dt);
    const ch = this.cherche;
    // salto : tout le corps bascule autour du bassin, le temps du saut
    const S = C.geste?.salto;
    this.culbute = 0;
    this.groupe = 0;
    // coupé en plein vol, il se redresse et retombe au lieu de sauter d'une pose à l'autre
    if (this.bascule0) this.bascule.slerp(_q.identity(), amorti(13, dt));
    if (Math.abs(this.bascule.w) > 0.9999) this.bascule.identity();
    const uS = S ? (C.geste.t - S[0]) / (S[1] - S[0]) : 0;
    if (uS > 0 && uS < 1) {
      const { salto, vrilleAir = 0, biais = 0, couche = 0, toupie = 0, tendu, lateral } = C.geste.G;
      // quitté le sol, l'élan ne change plus : il part déjà en tournant, vite quand il est groupé, moins quand il s'ouvre
      const s = tourA(tendu ? VOL_TENDU : Math.abs(salto[2]) > 1 ? VOL_DOUBLE : VOL_GROUPE, uS);
      const haut = Math.sin(Math.PI * uS);
      const b = biais * (lateral ? C.sensTour : 1);
      this.culbute = TAU * salto[2] * s + couche * haut * haut;
      this.bascule.setFromAxisAngle(HAUT, TAU * toupie * s)
        .multiply(_q.setFromAxisAngle(_a.set(Math.cos(b), 0, -Math.sin(b)), this.culbute))
        .multiply(_q.setFromAxisAngle(HAUT, TAU * vrilleAir * s));
      this.groupe = lisse(0.04, 0.32, uS) * (1 - lisse(0.6, 0.94, uS)) * (tendu ? 0.25 : 1); // genoux ramenés, puis il s'ouvre
    }
    const K = this.perche;
    if (K && gA?.plante && gA.t < gA.plante[1]) this.bascule.setFromAxisAngle(_a.set(0, 0, 1), -K.couche);
    this.bascule0 = Math.abs(this.bascule.w) < 0.99999;
    const gS = C.geste;
    const air = !!gS && ((gS.saute && gS.t > gS.saute[0] && gS.t < gS.saute[1]) || (gS.plante && gS.t < gS.plante[1]));
    if (!air && this.airAvant && this.hautAvant > 0.35) {
      this.tombe = this.hautAvant;
      this.chuteV = 0;
    }
    if (!air && this.tombe > 0) F.saut = this.tombe = Math.max(0, this.tombe - (this.chuteV += 26 * dt) * dt);
    this.airAvant = air;
    this.hautAvant = F.saut;
        // il tourne autour de son bassin, pas de ses pieds
    _qCap.setFromAxisAngle(HAUT, this.cap);
    _a.set(0, PIVOT, 0).applyQuaternion(this.bascule).multiplyScalar(-1);
    _a.y += PIVOT;
    this.objet.position.copy(_a.applyQuaternion(_qCap)).add(_b.set(this.x, this.y + F.saut, this.z));
    this.objet.quaternion.copy(_qCap).multiply(this.bascule);

    const reb = F.rebond(this.vCorps);
    // souffle : plus court et plus ample quand il s'est dépensé
    const fatigue = C.etat === 'mort' ? 0 : C.geste?.nom === 'essouffle' ? 1 : Math.max(C.fatigue, 0.75 * this.mal);
    this.effort = (this.effort || 0) + (fatigue - (this.effort || 0)) * amorti(1.5, dt);
    this.souffleT = (this.souffleT || 0) + dt * (1.7 + 4 * this.effort);
    const souffle = Math.sin(this.souffleT) * (mort > 0.6 ? 0 : 1 + 2.6 * this.effort);
    // élan retenu : tout le corps tremble de l'effort
    const g = C.geste;
    const tendu = g?.retard && g.t > g.vise - g.retard && g.t < g.vise ? 0.012 * Math.sin(t * 47) : 0;
    const oscille = F.rebond(Math.max(this.vCorps, 0.31)).cote * Math.min(1, this.vCorps); // −1 : appui droit… 1 : appui gauche
    // foulée : avance du pied gauche sur le droit
    const c0 = Math.cos(this.cap);
    const s0 = Math.sin(this.cap);
    const av = (f) => (f.x - this.x) * s0 + (f.z - this.z) * c0;
    const pas = borne((av(P.G) - av(P.D)) / 1.6, -1, 1);
    const bas = -T.accroupi - TEND.plie * ch - 0.02 - 0.05 * marche - 0.13 * course + reb.y * (this.jeu ? 0 : 1) - Math.max(-0.02, X.plie) - 0.62 * genoux - 0.12 * tombe;
    const dB = T.pencheB - T.pencheP; // le bassin part avant les épaules
    const dT = T.pencheT - T.pencheP;
    const penche = T.pencheP + 0.05 * marche + 0.26 * course * (C.etat === 'charge' ? 0 : 1) + X.penche + 0.2 * genoux + TEND.penche * ch;

    this.tourner('racine', _q.identity());
    euler((penche + dB) * 0.3 + tombe * 1.15 + tendu, T.vrilleB * 0.3 - 0.14 * pas * (marche + course) + X.vrille * 0.2, 0.035 * oscille + (T.roule + X.roule) * 0.3, _q);
    const milieu = _a.set((((P.D.x + P.G.x) / 2 - this.x) * c0 - ((P.D.z + P.G.z) / 2 - this.z) * s0) * 0.5 + 0.045 * oscille, bas, -0.1 * T.accroupi - 0.12 * penche + 0.35 * tombe + TEND.hanche * ch + X.recul);
    this.tourner('bassin', _q, milieu);
    this.tourner('torse', euler((penche + dT) * 0.35 + 0.012 * souffle + 0.1 * tombe, T.vrilleT * 0.32 + 0.12 * pas * (marche + course) + X.vrille * 0.35, -0.03 * oscille + (T.roule + X.roule) * 0.35, _q));
    this.tourner('poitrine', euler(penche * 0.35 - 0.02 * souffle + tendu, TEND.tourne * ch + T.vrilleP * 0.38 + 0.14 * pas * (marche + course) + X.vrille * 0.45, -0.02 * oscille + (T.roule + X.roule) * 0.35, _q));

    // tête : regarde le joueur, reste droite quand le buste penche
    const vu = C.etat !== 'mort' && d < 30 && C.etat !== 'charge';
    const ang = ecartAngle(Math.atan2(joueur.x - this.x, joueur.z - this.z), this.cap);
    const lac = vu && Math.abs(ang) < 1.9 ? borne(ang, -0.85, 0.85) - T.vrilleP * 0.8 : 0;
    const tan = vu ? borne(Math.atan2(this.y + 2.5 - ((joueur.y ?? this.y) + 1.1), Math.max(1.2, d)), -0.3, 0.5) : 0;
    this.regard.lacet += (borne(lac, -0.9, 0.9) - this.regard.lacet) * amorti(5, dt);
    this.regard.tangage += (tan * 0.7 - this.regard.tangage) * amorti(5, dt);
    this.tourner('tete', euler(-penche * 0.8 + T.tete + this.regard.tangage * (1 - 0.7 * Math.min(1, Math.abs(T.tete) * 3)) + X.teteP - 0.2 * X.penche + 0.35 * tombe - 0.5 * genoux * (1 - tombe), this.regard.lacet + X.teteL - X.vrille, 0.02 * Math.sin(t * 0.7) - T.roule * 0.7 + X.teteR - X.roule, _q));

    this.jambes(genoux, tombe);
    this.bras(T, pas, marche, course, souffle, sur, mort);
    this.etoffes(dt, T, penche);
  }

  jambes(genoux, tombe) {
    const P = this.foulee.pieds;
    _r.setFromAxisAngle(HAUT, -this.cap);
    for (const c of COTES) {
      const j = this.membres[c];
      const f = P[c];
      const rac = c === 'D' ? this.foulee.racle : null;
      const rp = this.repos[`pied_${c}`].p;
      // cheville : le pied bascule sur ses orteils quand le talon se lève
      const plat = f.plat + 1.1 * genoux;
      const qPied = euler(plat, ecartAngle(f.cap, this.cap), 0, _qPied);
      const but = _but.set(f.x - this.x, f.y - this.y - this.foulee.saut, f.z - this.z).applyQuaternion(_r);
      if (rac) {
        but.z += rac.avance;
        but.y += rac.leve;
      }
      // d'aplomb au repos : la cheville est à sa hauteur au-dessus de la semelle
      const pivot = plat > 0 ? ORTEILS : -0.12;
      but.add(_a.set(0, 0, pivot).applyAxisAngle(HAUT, ecartAngle(f.cap, this.cap)));
      but.add(_a.set(0, rp.y, -pivot).applyQuaternion(qPied));
      but.z -= 0.5 * genoux;
      but.y -= 0.12 * genoux;
      if (this.groupe) {
        but.y += 0.62 * this.groupe;
        but.z += 0.3 * this.groupe;
      }
      // jambe lancée par le geste : un coup de sabot, un écart en l'air
      const T = this.tenue;
      const k = borne(c === 'D' ? T.kd : T.kg, 0, 1);
      if (k > 0.001) {
        but.lerp(c === 'D' ? _a.set(T.kdx, T.kdh - 0.5 * T.accroupi, T.kdz) : _a.set(T.kgx, T.kgh - 0.5 * T.accroupi, T.kgz), k);
      }
      this.tourner(`cuisse_${c}`, _q.identity());
      const hanche = this.P[`cuisse_${c}`];
      const sens = _b.set(c === 'D' ? -0.28 : 0.28, 0, 1);
      const M = (this.tours ||= memoires());
      const dt = this.pasT || 0;
      M.genou[c].suivre(_dirBras.subVectors(but, hanche).normalize(), sens, dt, _cote);
      M.genou[c].garder(_dirBras, _cote);
      const genou = plier(hanche, but, j.lc, j.lt, _cote, _genou);
      const q1 = M.cuisse[c].suivre(j.cuisse, _dir1.subVectors(genou, hanche).normalize(), dt, _q1);
      M.cuisse[c].garder(_dir1, q1);
      this.orienter(`cuisse_${c}`, q1);
      const q2 = M.tibia[c].suivre(j.tibia, _dir2.subVectors(but, this.P[`tibia_${c}`]).normalize(), dt, _q2);
      M.tibia[c].garder(_dir2, q2);
      this.orienter(`tibia_${c}`, q2);
      // le sabot d'une jambe lancée est à l'équerre du tibia, semelle devant
      if (k > 0.001) qPied.slerp(_r2.copy(q2).multiply(euler(-0.25, 0, 0, _q)), k);
      this.orienter(`pied_${c}`, qPied);
      j.avanceCuisse = Math.atan2(genou.z - hanche.z, hanche.y - genou.y);
    }
  }

  // un bras : le poing va en `but` ; ref : orientation de la main sur la hampe, qui peut encore tourner autour d'elle (trou) ;
  // part : 0 main libre, 1 main sur la hampe. Le tour de la main suit l'avant-bras avec un peu de retard : elle ne se
  // retourne jamais d'une image à l'autre
  tenir(c, but, ref, trou, pli, part = 1) {
    const j = this.membres[c];
    const epaule = this.P[`bras_${c}`];
    const main = _main.subVectors(this.poing[c], this.repos[`main_${c}`].p);
    const tours = (this.tours ||= memoires());
    const dt = this.pasT || 0;
    const qMain = _qMain;
    const q1 = _q1;
    const q2 = _q2;
    const poignet = _poignet.copy(but).sub(main);
    for (let i = 0; i < 3; i++) {
      const p = _p.copy(poignet);
      tours.coude[c].suivre(_dirBras.subVectors(p, epaule).normalize(), pli, dt, _cote);
      plier(epaule, p, j.lb, j.la, _cote, _coude);
      tours.bras[c].suivre(j.bras, _dir1.subVectors(_coude, epaule).normalize(), dt, q1);
      tours.avant[c].suivre(j.avant, _dir2.subVectors(p, _coude).normalize(), dt, q2);
      qMain.copy(ref).multiply(_r.setFromAxisAngle(trou, tours[c]));
      if (part < 1) qMain.slerpQuaternions(q2, _r.copy(qMain), part);
      poignet.copy(but).sub(_b.copy(main).applyQuaternion(qMain));
    }
    tours.coude[c].garder(_dirBras, _cote);
    tours.bras[c].garder(_dir1, q1);
    tours.avant[c].garder(_dir2, q2);
    this.orienter(`bras_${c}`, q1);
    this.orienter(`avantbras_${c}`, q2);
    this.orienter(`main_${c}`, qMain);
    // tour de la main qui plierait le moins le poignet
    _r.copy(ref).invert().multiply(q2);
    const voulu = 2 * Math.atan2(_r.x * trou.x + _r.y * trou.y + _r.z * trou.z, _r.w);
    tours[c] += ecartAngle(voulu, tours[c]) * (this.pasT ? amorti(16, this.pasT) : 1);
  }

  bras(T, pas, marche, course, souffle, sur, mort) {
    // épaules : portées un peu par le geste et le souffle
    for (const c of COTES) {
      const s = c === 'D' ? -1 : 1;
      const haut = c === 'D' ? lisse(1.6, 2.7, T.h) : lisse(1.6, 2.7, T.h) * T.deux;
      this.tourner(`epaule_${c}`, euler(0, -s * 0.12 * haut + (c === 'D' ? 0.28 : -0.2 * T.deux) * this.cherche, s * (0.02 * souffle + 0.42 * haut), _q));
    }
    // droite : la hache
    const lache = lisse(0.25, 0.7, mort);
    const but = _but.set(Math.sin(T.ang) * T.r, T.h - 0.55 * T.accroupi - 0.45 * T.genou - 1.05 * lache, Math.cos(T.ang) * T.r + 0.3 * lache);
    but.z += -0.1 * pas * marche - 0.12 * pas * course;
    but.y += 0.012 * souffle + 0.05 * Math.abs(pas) * course;
    // le poing va vers sa proie, bras déplié
    if (this.cherche > 0.001) {
      const a = ecartAngle(this.vers, this.cap);
      const devant = Math.max(0, Math.cos(ecartAngle(T.ang, a))) * this.cherche;
      but.x += Math.sin(a) * TEND.bras * devant;
      but.z += Math.cos(a) * TEND.bras * devant + TEND.hanche * this.cherche * 0.6;
    }
    let dp = T.dp + 0.03 * Math.sin(this.temps * 1.1);
    if (T.traine > 0.01) {
      // le fer dans la terre : la montée de la hampe suit le sol là où il traîne
      const l = this.bout.length();
      const a = this.cap + T.dy;
      const loin = l * Math.cos(dp);
      const y = this.sol(this.x + Math.sin(this.cap) * but.z + Math.cos(this.cap) * but.x + Math.sin(a) * loin, this.z + Math.cos(this.cap) * but.z - Math.sin(this.cap) * but.x + Math.cos(a) * loin);
      if (Number.isFinite(y)) dp += (Math.asin(borne((y - 0.03 - this.y - but.y) / l, -0.9, 0.35)) - dp) * T.traine;
    }
    const qHache = _qHache.setFromRotationMatrix(repereHache(T.dy + 0.05 * pas * marche, dp, T.er, _m)).multiply(this.repere0);
    const g0 = this.cerveau.geste;
    const plantee = !!this.perche && !!g0?.plante && g0.t < g0.plante[1];
    const inverse = _r2.copy(this.objet.quaternion).invert();
    if (plantee) {
      // les mains vont à la hache, qui ne bouge plus
      this.locale(this.ancre.p, inverse, but);
      qHache.copy(inverse).multiply(this.ancre.q);
    }
    const axe = _axe.copy(this.hampe).applyQuaternion(qHache);
    const prise = _prise.copy(but);
    // la main s'ouvre quand la hache tourne sans elle ou vole
    const O = g0?.orbite;
    const uO = O ? (g0.t - O[0]) / (O[1] - O[0]) : 0;
    const ouverte = Math.max(uO > 0 && uO < 1 ? bosse(uO, 0.2) : 0, this.vol.vif ? bosse(this.vol.t / this.vol.duree, 0.18) : 0);
    if (uO > 0 && uO < 1) but.lerp(_a.set(-1.02, 1.95 - 0.55 * T.accroupi, 0.12), ouverte);
    this.tenir('D', but, qHache, this.hampe, _pli.set(-0.75, -0.25, -0.65).normalize(), 1 - ouverte);
    this.orienter('arme', qHache);
    // la hache : au poing, la hampe plus ou moins glissée dans la main…
    const pA = _pA.copy(ouverte > 0 ? prise : this.P.arme).addScaledVector(axe, -T.gl);
    const qA = _qA.copy(qHache);
    // … qui la fait tournoyer entre ses doigts
    if (g0) for (const [a, b, n, plan] of g0.moulins) {
      const u = (g0.t - a) / (b - a);
      if (u <= 0 || u >= 1) continue;
      _q3.setFromAxisAngle(AXES[plan], TAU * n * filer(u, 0.28));
      qA.premultiply(_q3);
      pA.sub(prise).applyQuaternion(_q3).add(prise);
    }
    // … ou la laisse courir autour de sa taille, sans les mains
    if (uO > 0 && uO < 1) {
      const w = bosse(uO, 0.3);
      _q3.setFromAxisAngle(_a.set(0.1 * w, 1, 0.13 * w).normalize(), TAU * g0.G.orbite[2] * filer(uO, 0.22));
      qA.premultiply(_q3);
      pA.applyQuaternion(_q3);
    }
    // jonglée : la hache quitte la main, tourne autour de son milieu et y revient
    const J = g0?.jongle;
    const uJ = J ? (g0.t - J[0]) / (J[1] - J[0]) : 0;
    if (uJ > 0 && uJ < 1) {
      const [, , nJ, hautJ] = g0.G.jongle;
      const toursJ = nJ * (g0.G.lateral ? this.cerveau.sensTour : 1); // toujours à contresens de la roue
      const flanc = _p.set(Math.cos(T.dy), 0, -Math.sin(T.dy)); // perpendiculaire à la hampe
      const qJ = _q3.setFromAxisAngle(flanc, TAU * toursJ * lisse(0, 1, uJ));
      qA.premultiply(qJ);
      const dec = _p.copy(pA).sub(_f.set(0, PIVOT, 0)).normalize().multiplyScalar(hautJ * 4 * uJ * (1 - uJ));
      pA.add(dec).add(axe).sub(_f.copy(axe).applyQuaternion(qJ));
    }
    // … ou loin de lui : plantée, en vol, puis la main la reprend
    if (this.vol.vif) this.voler(_a.copy(pA).addScaledVector(axe, HACHE.centre));
    if (plantee) this.tenueHache = 0;
    else if (this.tenueHache < 1 && !this.vol.vif) this.tenueHache = Math.min(1, this.tenueHache + (this.pasT || 0) / this.reprise);
    if (this.tenueHache < 1) {
      const k = lisse(0, 1, this.tenueHache);
      const o = this.locale(this.ancre.p, inverse, _p);
      pA.lerp(o, 1 - k);
      qA.slerp(_q3.copy(inverse).multiply(this.ancre.q), 1 - k);
    }
    this.porter(pA, qA);

    // gauche : balance libre, ou poing sur la hampe
    const x = -0.12 - 0.35 * pas * marche - 0.75 * pas * course - 0.35 * T.vrilleP * 0.5 - 0.3 * Math.max(0, T.pencheP) - 0.3 * sur;
    const libre = this.P.bras_G;
    const g = _g.set(libre.x + 0.36 + 0.1 * course, libre.y - 0.74 + 0.3 * course, libre.z);
    g.z += -Math.sin(x) * 0.6 + 0.1 * course;
    g.y += (1 - Math.cos(x)) * 0.4;
    g.y -= 0.5 * lache;
    // menée par le geste : prête à saisir, appuyée, levée
    if (T.ga > 0.01) g.lerp(_a.set(Math.sin(T.gang) * T.gr, T.gh - 0.55 * T.accroupi - 0.45 * T.genou, Math.cos(T.gang) * T.gr), Math.min(1, T.ga));
    const trouG = _trouG.set(-this.hampe.x, this.hampe.y, this.hampe.z);
    // la seconde main prend la hampe un peu plus loin que la première
    if (T.deux > 0.01) g.lerp(_axeG.copy(plantee ? this.P.arme : prise).addScaledVector(axe, plantee ? 0.62 : 0.42), T.deux);
    _q3.copy(qHache).multiply((this.miroirG ||= Q().setFromUnitVectors(trouG, this.hampe)));
    this.tenir('G', g, _q3, trouG, _pli.set(0.8, -0.2, -0.6).normalize(), borne(T.deux, 0, 1));
  }

  // la hache en (p, q), repère du corps
  porter(p, q) {
    this.orienter('arme', q);
    const r = this.repos.arme;
    this.os.arme.position.copy(_a.copy(p).sub(this.P.arme).applyQuaternion(_s.copy(this.Q[r.parent]).invert()).applyQuaternion(r.avant)).add(r.local);
    this.P.arme.copy(p);
  }

  // point du monde → repère du corps
  locale(p, inverse, out) {
    return out.copy(p).sub(this.objet.position).applyQuaternion(inverse);
  }

  // en vol : main (repère du corps) → place et assiette de la hache dans le monde
  voler(main) {
    const v = this.vol;
    if (this.saisie || this.renvoi) return void this.portee(v.p);
    const o = this.monde(main, (this._m ||= [0, 0, 0]));
    v.t = Math.min(v.duree, v.t + (this.pasT || 0));
    const sol = (this._solVol ||= (x, z) => {
      const y = this.sol(x, z);
      return Number.isFinite(y) ? y : this.y;
    });
    if (!v.vise && v.t >= v.aller) {
      const vu = this._cibleVol;
      v.viser(vu.x, vu.z, o[0], o[2], v.dyFin + this.cap);
      this.dire('retour', { x: v.p.x, y: v.p.y, z: v.p.z });
    }
    const p = v.place(v.t, o[0], o[1], o[2], sol, v.p);
    // elle tourne à plat, un peu penchée dans son virage
    const k = lisse(0, 0.16, v.t);
    const dp = (v.montee || 0) * (1 - k) + 0.1 * Math.sin(v.t * 5) * k;
    this.ancre.q.setFromRotationMatrix(repereHache(p.tour, dp, Math.PI / 2, _m)).multiply(this.repere0);
    this.ancre.p.set(p.x, p.y, p.z).addScaledVector(_c.copy(this.hampe).applyQuaternion(this.ancre.q), -HACHE.centre);
    this.tenueHache = lisse(v.duree - 0.16, v.duree, v.t); // elle ne tourne presque plus : la main la cueille dans son sens
    if (v.t >= v.duree) {
      v.vif = false;
      this.tenueHache = 1;
      this.dire('rattrape', { x: o[0], y: o[1], z: o[2] });
    }
  }

  // la hache aux mains du joueur, ou renvoyée ; p : son milieu
  portee(p) {
    const S = this.saisie;
    const R = this.renvoi;
    let dp = 0.05;
    if (S) {
      Object.assign(p, { x: S.x, y: S.y, z: S.z, tour: S.tour });
      dp = S.dp;
      this.saisieT += this.pasT || 0;
    } else {
      R.t = Math.min(R.duree, R.t + (this.pasT || 0));
      const u = R.t / R.duree;
      const c = this.poitrail((this._pc ||= [0, 0, 0]));
      p.x = R.x + (c[0] - R.x) * u;
      p.y = R.y + (c[1] - R.y) * u + 0.5 * u * (1 - u);
      p.z = R.z + (c[2] - R.z) * u;
      p.tour = R.tour + 30 * R.t;
      if (u >= 1) R.fini = true;
    }
    this.ancre.q.setFromRotationMatrix(repereHache(p.tour, dp, Math.PI / 2, _m)).multiply(this.repere0);
    this.ancre.p.set(p.x, p.y, p.z).addScaledVector(_c.copy(this.hampe).applyQuaternion(this.ancre.q), -HACHE.centre);
    // elle passe d'un vol à l'autre sans saut
    if (S && this.saisieT < 0.12) {
      const k = lisse(0, 0.12, this.saisieT);
      this.ancre.p.lerp(this.p0, 1 - k);
      this.ancre.q.slerp(this.q0, 1 - k);
    }
    this.tenueHache = 0;
  }

  // cape et tablier : retard sur le corps, élan de la course
  etoffes(dt, T, penche) {
    const c = this.cape;
    const f = Math.min(1.1, 0.085 * this.vCorps) + 0.05 * Math.sin(this.temps * (2 + this.vCorps)) * Math.min(1, 0.3 + this.vCorps * 0.25);
    const bx = f - 0.55 * penche + borne(-0.04 * this.elan.pencheP + 0.4 * this.foulee.saut, -0.3, 0.5);
    const bz = borne(-this.vTour * 0.12 - this.elan.vrilleP * 0.05 - T.tourne * this.vire * 0.05, -0.6, 0.6);
    c.vx += ((bx - c.x) * 42 - c.vx * 7.5) * dt;
    c.vz += ((bz - c.z) * 34 - c.vz * 6.5) * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    for (const k of COTES) {
      const s = k === 'D' ? 0 : 0.7;
      for (let i = 0; i < 4; i++) {
        const onde = Math.sin(this.temps * (2.2 + 1.1 * this.vCorps) - i * 0.9 - s) * (0.015 + 0.012 * this.vCorps) * (0.4 + i * 0.3);
        // jamais à travers le dos
        const x = (i === 0 ? Math.max(c.x * 0.7, -0.35) : Math.max(c.x * 0.16, -0.1)) + onde;
        this.tourner(`cape${i}_${k}`, euler(x, 0, c.z * (i ? 0.25 : 0.4), _q));
      }
    }
    // le tablier passe devant la cuisse la plus avancée
    const devant = Math.max(this.membres.D.avanceCuisse, this.membres.G.avanceCuisse, 0);
    const bt = -devant * 0.75 - penche * 0.3 + 0.03 * Math.sin(this.temps * 2.3);
    const b = this.tablier;
    b.v += ((bt - b.x) * 60 - b.v * 10) * dt;
    b.x += b.v * dt;
    b.x = Math.min(b.x, -devant * 0.55 - penche * 0.25);
    this.tourner('tablier0', euler(b.x, 0, 0, _q));
    this.tourner('tablier1', euler(-b.x * 0.35, 0, 0, _q));
    this.tourner('tablier2', euler(-b.x * 0.3 + 0.05 * Math.sin(this.temps * 3), 0, 0, _q));
  }

  // point du repère du buffle → monde, en tableau
  monde(p, out) {
    const c = Math.cos(this.cap);
    const s = Math.sin(this.cap);
    let { x, y, z } = p;
    if (this.bascule0) {
      _tour.set(x, y - PIVOT, z).applyQuaternion(this.bascule);
      ({ x, z } = _tour);
      y = _tour.y + PIVOT;
    }
    out[0] = this.x + x * c + z * s;
    out[1] = this.y + (this.foulee?.saut || 0) + y;
    out[2] = this.z - x * s + z * c;
    return out;
  }

  // bout de la hache, ramené au sol
  boutAuSol() {
    const o = this.monde(_a.copy(this.bout).applyQuaternion(this.Q.arme).add(this.P.arme), (this._o ||= [0, 0, 0]));
    const y = this.sol(o[0], o[2]);
    return { x: o[0], y: Number.isFinite(y) ? y : this.y, z: o[2] };
  }

  // centre d'une partie du corps qui blesse, dans le monde
  partie(nom, out) {
    if (nom === 'talon') _a.copy(this.talon).applyQuaternion(this.Q.arme).add(this.P.arme);
    else if (nom === 'epaule') _a.set(0.12, -0.12, 0.16).applyQuaternion(this.Q.poitrine).add(this.P.bras_G);
    else if (nom === 'piedD' || nom === 'piedG') {
      const c = nom === 'piedD' ? 'D' : 'G';
      _a.copy(this.membres[c].tibia).multiplyScalar(0.16).applyQuaternion(this.Q[`tibia_${c}`]).add(this.P[`pied_${c}`]);
    } else if (nom === 'tete') _a.set(0, 0.12, 0.42).applyQuaternion(this.Q.tete).add(this.P.tete);
    else _a.subVectors(this.poing.G, this.repos.main_G.p).applyQuaternion(this.Q.main_G).add(this.P.main_G);
    return this.monde(_a, out);
  }

  // un de ses yeux (cote : ±1), dans le monde ; mesuré sur la sculpture, à fleur de paupière
  oeil(cote, out) {
    _a.set(0.096 * cote, 0.148, 0.385).applyQuaternion(this.Q.tete).add(this.P.tete);
    return this.monde(_a, out);
  }

  // le milieu de son poitrail (le point du verrouillage, gameplay/Verrou.js)
  poitrail(out) {
    _a.set(0, 0.05, 0.42).applyQuaternion(this.Q.poitrine).add(this.P.poitrine);
    return this.monde(_a, out);
  }

  // le bout de son mufle (son haleine)
  mufle(out) {
    _a.set(0, -0.02, 0.5).applyQuaternion(this.Q.tete).add(this.P.tete);
    return this.monde(_a, out);
  }

  // intouchable : le coup passe au travers sans compter ; s'il l'aurait touché, c'est une esquive parfaite (une par coup)
  traverser(joueur, touchable, garde, intouchable) {
    const C = this.cerveau;
    const g = C.geste;
    const v = this.vol;
    if (!intouchable) return void this.frapper(joueur, touchable, garde);
    const avant = [g?.touche, C.chargeTouche, v.touche];
    this.fantome = true;
    this.frapper(joueur, true, garde);
    this.fantome = false;
    if (g) g.touche = avant[0];
    C.chargeTouche = avant[1];
    v.touche = avant[2];
  }

  frapper(joueur, touchable, garde) {
    const C = this.cerveau;
    const j = (this._j ||= { x: 0, y: 0, z: 0, r: 0.34, h: 1.35 });
    j.x = joueur.x;
    j.y = joueur.y ?? this.y;
    j.z = joueur.z;
    this.avancerOnde(j, touchable && !this.fantome);
    this.garde = garde;
    this.tirs.avancer(this.pasT, j, touchable, (this._solT ||= (x, z) => this.sol(x, z)), (this._libreT ||= (x, z) => !obstacleAt(x, z, 0.3, this.obstacle, this.y)),
      (this._direT ||= (type, o) => this.dire(type, { forme: o.forme, x: o.x, y: type === 'jaillit' ? o.sol : o.y, z: o.z, sol: o.sol })),
      (this._toucheT ||= (o, F) => this.toucher(this._j, F, 0, this.garde, { x: this._j.x - o.dx, z: this._j.z - o.dz, tir: o })));
    if (C.etat === 'charge') {
      if (!touchable || C.chargeTouche || this.v < 4) return;
      const dx = j.x - this.x;
      const dz = j.z - this.z;
      const devant = dx * Math.sin(this.cap) + dz * Math.cos(this.cap);
      if (Math.hypot(dx, dz) > BUFFLE.chargeRayon + 0.55 || devant < -0.2 || Math.abs(j.y - this.y) > 1.9) return;
      C.chargeTouche = true;
      this.toucher(j, BUFFLE.chargeCoup, Math.sign(dx * Math.cos(this.cap) - dz * Math.sin(this.cap)) * 0.35, garde);
      return;
    }
    const g = C.geste;
    // la lame telle qu'on la voit, du col de la hampe au bout du fer : collé à lui, c'est la hampe qui frappe
    const e = (this._seg ||= [0, 1].map(() => ({ base: [0, 0, 0], pointe: [0, 0, 0], centre: [0, 0, 0] })));
    const s = this.lame === e[0] ? e[1] : e[0];
    this.monde(_a.copy(this.col).applyQuaternion(this.Q.arme).add(this.P.arme), s.base);
    this.monde(_a.copy(this.bout).applyQuaternion(this.Q.arme).add(this.P.arme), s.pointe);
    s.centre[0] = this.x;
    s.centre[1] = this.y + 1.7 + this.foulee.saut;
    s.centre[2] = this.z;
    if (this.tenueHache < 1 || g?.moulins.length) {
      // elle tourne sur elle-même, plus autour de lui
      const m = this.monde(_a.copy(this.hampe).multiplyScalar(this.vol.vif ? HACHE.centre : Math.max(0, this.tenue.gl)).applyQuaternion(this.Q.arme).add(this.P.arme), (this._o ||= [0, 0, 0]));
      [s.centre[0], s.centre[1], s.centre[2]] = m;
    }
    this.balaye = this.brule = false;
    // le fer qui laboure (étincelles, terre et bruit : gameplay/effetsBuffle.js)
    const R = this.racle;
    R.k = this.lame && this.foulee.saut < 0.05 && C.etat !== 'mort' ? Math.max(0, this.tenue.traine * 2 - 1) : 0;
    if (R.k > 0) {
      const dx = s.pointe[0] - this.lame.pointe[0];
      const dz = s.pointe[2] - this.lame.pointe[2];
      const l = Math.hypot(dx, dz);
      R.v = l / this.pasT;
      R.ux = l > 1e-5 ? dx / l : 0;
      R.uz = l > 1e-5 ? dz / l : 0;
      [R.x, R.y, R.z] = s.pointe;
    }
    if (this.vol.vif && touchable && !this.saisie && !this.renvoi) {
      const v = this.vol;
      const passe = v.t < v.aller ? 1 : 2; // à l'aller, puis au retour
      const p = v.p;
      if (v.touche < passe && v.t > 0.05 && Math.hypot(p.x - j.x, p.z - j.z) < HACHE.rayon + j.r * 0.5 && p.y > j.y - 0.2 && p.y < j.y + j.h + 0.25) {
        v.touche = passe;
        if (v.g) v.g.touche = true;
        const s1 = v.p0 || p;
        const l = Math.hypot(p.x - s1.x, p.z - s1.z) || 1;
        this.toucher(j, HACHE, 0, garde, { x: j.x - (p.x - s1.x) / l, z: j.z - (p.z - s1.z) / l });
      }
      Object.assign((v.p0 ||= {}), p);
    }
    if (g?.actif && g.t >= g.actif[0] && g.t <= g.actif[1] && g.G.par !== 'tir') {
      if (g.G.par === 'lame') {
        if (this.lame) {
          arcLame(this.lame, s, this.arc);
          this.balaye = true; // la traînée, l'herbe et la poussière suivent (gameplay/effetsBuffle.js)
          if (touchable && !g.touche) {
            this._cibles ||= [j];
            (this._deja ||= new Set()).clear();
            if (ciblesTouchees(this.arc.liste, this._cibles, this._deja, 0.16).length) {
              g.touche = true;
              this.toucher(j, g.G, g.G.sens, garde);
            }
          }
        }
      } else if (touchable && !g.touche) {
        for (const n of FRAPPENT[g.G.par]) {
          const o = this.partie(n, (this._o ||= [0, 0, 0]));
          const dy = o[1] < j.y ? j.y - o[1] : Math.max(0, o[1] - j.y - j.h);
          if (g.touche || Math.hypot(o[0] - j.x, dy, o[2] - j.z) >= PARTIES[n] + j.r) continue;
          g.touche = true;
          this.toucher(j, g.G, g.G.sens, garde);
        }
      }
    }
    // l'élan d'un tour ou d'un salto : le fer flambe déjà, sans blesser encore
    if (!this.balaye && this.lame && ((g?.sillage && g.t >= g.sillage[0] && g.t <= g.sillage[1]) || this.vol.vif)) {
      arcLame(this.lame, s, this.arc);
      this.brule = true;
    }
    // la lame est passée tout près : il a senti le vent
    if (g?.actif && g.G.par !== 'tir' && !g.passe && g.t > g.actif[1]) {
      g.passe = true;
      if (!g.touche && Math.hypot(j.x - this.x, j.z - this.z) < 4.6) this.dire('frole', { geste: g.nom, lourd: !!g.G.lourd });
    }
    this.lame = s;
  }

  // l'onde du séisme : un anneau qui court au sol ; il passe sous celui qui saute
  avancerOnde(j, touchable) {
    const o = this.onde;
    if (!o) return;
    const dt = this.temps - (o.t ?? this.temps);
    o.t = this.temps;
    const avant = o.r;
    o.r += ONDE.vitesse * dt;
    if (o.r > ONDE.fin) {
      this.onde = null;
      return;
    }
    const d = Math.hypot(j.x - o.x, j.z - o.z);
    if (touchable && !o.touche && d > Math.max(ONDE.debut, avant - ONDE.epais) && d < o.r + 0.2 && j.y - this.sol(j.x, j.z) < ONDE.haut) {
      o.touche = true;
      this.evenements.push({ type: 'touche', x: j.x, y: j.y, z: j.z, dirX: (j.x - o.x) / (d || 1), dirZ: (j.z - o.z) / (d || 1), degats: 1, vol: 3, envol: 4.5, lourd: false });
    }
  }

  // le coup porte : au joueur, ou à son bouclier s'il le tient face à lui et que le coup s'y arrête
  // d'où : ce qui frappe de loin (lui, sinon)
  toucher(j, G, cote, garde, dou = null) {
    if (this.fantome) {
      const source = dou?.tir || (this.vol.vif && G === HACHE ? this.vol : this.cerveau.geste || this.cerveau);
      const n = G === HACHE ? this.vol.t : source.n ?? 0;
      if (source.traverse === n && n !== undefined && !(G === HACHE && n > 0)) return false;
      if (G === HACHE && this.temps - (source.traverseT ?? -9) < 0.5) return false;
      source.traverse = n;
      source.traverseT = this.temps;
      this.evenements.push({ type: 'traverse', x: j.x, y: j.y, z: j.z, lourd: !!G.lourd });
      return false;
    }
    // un seul coup par image : les trois fentes de la faille, tout près, ne comptent pas trois fois
    if (this.coupA === this.temps) return true;
    this.coupA = this.temps;
    let dx = j.x - (dou || this).x;
    let dz = j.z - (dou || this).z;
    // d'où il part est sur le joueur même, ou inconnu : le coup le chasse devant le buffle
    if (!(Math.hypot(dx, dz) > 1e-3)) {
      dx = Math.sin(this.cap);
      dz = Math.cos(this.cap);
    }
    const n = Math.hypot(dx, dz);
    const x = dx / n + (dz / n) * cote;
    const z = dz / n - (dx / n) * cote;
    const l = Math.hypot(x, z);
    const face = !!garde && G.garde !== 'ignore' && Math.abs(ecartAngle(Math.atan2(-dx, -dz), garde.cap)) < 1;
    const arrete = face && G.garde === 'arrete';
    if (this.cerveau.geste) this.cerveau.geste.pare = face; // le bouclier n'arrête pas la série
    if (!dou) this.gel = Math.max(this.gel, G.lourd ? 0.12 : 0.07);
    this.evenements.push({
      type: arrete ? 'pare' : 'touche', x: j.x, y: j.y, z: j.z, dirX: x / l, dirZ: z / l,
      // à travers le bouclier : moitié moins fort, et moins longtemps au sol
      degats: face ? Math.ceil(G.degats / 2) : G.degats, vol: G.vol * 1.2, envol: G.envol, lourd: !!G.lourd && !face, ecrase: face && !arrete,
      prise: !!G.signe, // il l'a attrapé
    });
  }
}
