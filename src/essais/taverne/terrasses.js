// Les gens des terrasses (demande de l'utilisateur, 25/12/2026 : « des gens sur la terrasse ») : cinq tablées qui boivent, trinquent et rient,
// trois autres qui dînent devant, au vin et à la bougie,
// quelqu'un à chaque balustrade, une serveuse qui va d'une table à l'autre. Mêmes mannequins et mêmes gestes que dans la salle
// (../bar/vie.js, ../bar/fete.js), mais un groupe à part : ils se dessinent quand on voit la rue, et le silence de la salle ne les
// concerne pas. Quand la porte saute, ils tournent la tête et rient avec les autres. Places : plan.js.
import { GUETTEURS, LISSE, PORTE, RUE, SERVICE, siege, SOL, TERRASSES } from './plan.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matiereFeu } from './feux.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { saluer } from '../bar/fete.js';
import { Formes, geometriesMannequin } from '../bar/mannequin.js';
import { suivre } from '../bar/mobilier.js';
import { matierePinte } from '../bar/pinte.js';
import { Vie } from '../bar/vie.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TETE = 1.35; // m : tête de l'enfant
const LA_PORTE = V(PORTE.x, SOL + 1.2, RUE);
const PEAU = [0xf3e6d8, 0xead8c6, 0xf6ece0, 0xe4cfbb];
const HABITS = [0x96675a, 0x7c876f, 0xbfb196, 0x71829a, 0xa99069, 0x877583, 0x8d9a98, 0x7f6b5a]; // laines et lins teints, sourds
const BAS = [0x5a4d42, 0x4c4f58, 0x6a5e4d, 0x51463f];
const CUIR = 0x3d2c22;

// verre à vin : pied, jambe, vin rouge et bord du ballon ; le ballon, transparent, est ballon()
function verreAVin() {
  const tour = (profil, teinte) => {
    const g = new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)), 16).toNonIndexed();
    const c = new THREE.Color(teinte);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  return mergeGeometries([
    tour([[0, 0], [0.032, 0], [0.032, 0.002], [0.006, 0.006], [0.0035, 0.012], [0.0035, 0.062], [0.010, 0.068]], 0xdfe8ea),
    tour([[0.004, 0.066], [0.022, 0.074], [0.032, 0.090], [0.034, 0.108], [0, 0.108]], 0x4e0503),
    tour([[0.0290, 0.1475], [0.0302, 0.1475], [0.0302, 0.1495], [0.0290, 0.1495], [0.0290, 0.1475]], 0xeef4f5),
  ]);
}

// ballon du verre : on ne voit que ses bords, l'éclat du soleil et, en bas, le vin, plus clair là où la lumière le traverse
function ballon() {
  const P = [[0.004, 0.066], [0.0232, 0.0735], [0.0335, 0.090], [0.0358, 0.108], [0.0340, 0.128], [0.0300, 0.148]];
  return { geo: new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), 18), mat: matiereFeu('verre à vin', /* glsl */ `
varying vec3 vN;
varying vec3 vVue;
varying float vY;
void main() {
  vY = position.y;
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = mat3(instanceMatrix) * normal;
  vVue = cameraPosition - p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`, /* glsl */ `
uniform vec3 uSunDir;
uniform float uNight;
varying vec3 vN;
varying vec3 vVue;
varying float vY;
void main() {
  vec3 n = normalize(vN), v = normalize(vVue);
  float bord = pow(1.0 - abs(dot(n, v)), 2.6);
  float eclat = smoothstep(0.955, 0.985, dot(reflect(-v, n * sign(dot(n, v))), normalize(uSunDir)));
  float jour = mix(1.0, 0.12, uNight);
  float vin = 1.0 - smoothstep(0.1070, 0.1085, vY);
  vec3 robe = mix(vec3(0.34, 0.006, 0.012), vec3(0.09, 0.002, 0.006), smoothstep(0.074, 0.100, vY));
  vec3 c = mix(vec3(0.90, 0.92, 0.92), robe + bord * vec3(0.30, 0.10, 0.10), vin);
  outColor = vec4((c + eclat * 2.0) * jour, clamp(mix(0.05 + 0.55 * bord, 0.94, vin) + eclat, 0.0, 1.0));
  outNormal = vec4(0.0);
}`, THREE.NormalBlending) };
}

// boit de temps en temps, quand rien d'autre ne l'occupe
function* boire(p) {
  yield* p.attendre(p.tirer(0.5, 6));
  for (;;) {
    if (!p.parle && !p.occupe && !p.retenu) {
      p.occupe = true;
      const verre = p.verre();
      const place = verre.position.clone();
      yield* p.prendre(verre);
      yield* p.gorgee();
      yield* p.deposer(place);
      p.occupe = false;
    }
    yield* p.attendre(p.tirer(3, 9));
  }
}

// à la balustrade : la pinte dans une main, l'autre sur la lisse ; elle se lève pour l'enfant qui arrive (p.signe, s)
function* guetter(p, appui) {
  const tenir = () => p.m.monde(-0.19, 1.12, 0.3);
  for (;;) {
    for (let [t, fin] = [0, p.tirer(5, 11)]; t < fin;) {
      t += yield;
      p.g.droite = { p: tenir(), ferme: true };
      p.g.gauche = p.signe > 0 ? { p: p.m.monde(0.36 + 0.1 * Math.sin(t * 9), 1.76, 0.2), ferme: false } : { p: appui, ferme: false };
    }
    yield* p.gorgee(1.1);
    yield* p.main(tenir, 0.7);
  }
}

// la serveuse : une pinte à la main, elle s'arrête à chaque table, la pose, plaisante, puis repart avec la vide
function* servir(p) {
  const devant = () => p.m.monde(-0.2, 1.12, 0.34);
  const porter = function* (geste) {
    for (let r = geste.next(); !r.done; r = geste.next(yield)) p.g.droite = { p: devant(), ferme: true };
  };
  for (;;) for (const e of SERVICE) {
    p.g.vise = null;
    for (const [x, z] of [...e.par, [e.x, e.z]]) yield* porter(p.aller(x, z, 0.85));
    yield* porter(p.faire_face(e.cap));
    const { gens } = p.vie.tables[e.table];
    p.g.vise = gens[0].m.teteMonde();
    yield* p.deposer(V(e.pose[0], SOL + TERRASSES[e.table].h, e.pose[1]));
    for (let t = 0; t < 6;) {
      t += yield;
      p.g.vise = gens[Math.floor(t / 2.1) % gens.length].m.teteMonde();
      p.parler(Math.sin(t * 1.2) > -0.3);
    }
    p.parler(false);
    yield* p.prendre(p.sonVerre);
    yield* p.main(devant, 0.5, 0);
  }
}

export class Terrasses {
  // vie : celle de la salle (vie.js) ; corps : boîte de collision de la serveuse ; objets : ceux de Blender (../bar/objets.js), ou null
  constructor(scene, vie, corps, objets = null) {
    this.salle = vie;
    this.corps = corps;
    this.joueur = null;
    this.tapes = []; // coups de paume sur les tables, à faire entendre
    this.groupe = Object.assign(new THREE.Group(), { name: 'terrasses' });
    const verre = objets?.pinte ? { geo: objets.pinte.geo, mat: matierePinte() } : new THREE.CylinderGeometry(0.04, 0.03, 0.15, 14).translate(0, 0.075, 0);
    this.formes = new Formes(this.groupe, {
      ...geometriesMannequin(), verre, vin: { geo: verreAVin(), mat: toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.4, rim: 0, pigment: 0, outline: 0.1 }) },
    }, 640); // 22 personnes, une vingtaine de boules chacune
    // le ballon suit le vin : mêmes places, dessiné après
    const vin = this.formes.lots.find((l) => l.nom === 'vin');
    const b = ballon();
    const clair = Object.assign(new THREE.InstancedMesh(b.geo, b.mat, 12), { name: 'formes-ballon', count: 0, frustumCulled: false });
    this.groupe.add(clair);
    for (const { mesh } of this.formes.lots) mesh.material.userData.rue = true; // lumière du dehors (lueurs.js)
    const Personne = vie.serveur.constructor; // la classe des habitants : ../bar/vie.js ne l'exporte pas
    let n = 0;
    const naitre = (o) => {
      n++;
      const p = new Personne(this, { y: SOL, graine: 40 + n * 3, teinte: PEAU[n % PEAU.length], buste: HABITS[(n * 3) % HABITS.length], ...o });
      // pantalon et chaussures : le mannequin de la salle n'a que deux teintes
      const { bassin, jambes } = p.m;
      this.teindre([bassin, ...jambes.flatMap(({ haut, bas }) => [haut.tige, haut.bout, bas.tige, bas.bout])], BAS[n % BAS.length]);
      this.teindre(jambes.map((j) => j.pied), CUIR);
      return p;
    };
    const servi = (p, x, y, z, nom = 'verre') => {
      p.sonVerre = this.formes.piece(nom);
      p.sonVerre.position.set(x, y, z);
      p.verre = () => p.sonVerre;
      return p;
    };
    this.tables = TERRASSES.map((t, k) => ({
      t, reste: 2 + k * 1.3, parle: 0, rire: 0, toast: t.vin ? Infinity : 6 + k * 7, tchins: 0, pres: false,
      gens: t.gens.map((a, i) => {
        const q = siege(t, a);
        const p = naitre({ ...q, y: t.y ?? SOL, assise: t.assise, vieux: (k === 1 || k === 6) && i === 0, repos: { y: t.h + 0.035, z: t.mains ?? t.verre + 0.02 } });
        const d = p.devant(t.verre);
        servi(p, q.x + d.x - Math.cos(q.cap) * 0.13, (t.y ?? SOL) + t.h + (t.vin ? 0.006 : 0), q.z + d.z + Math.sin(q.cap) * 0.13, t.vin ? 'vin' : 'verre');
        p.scenario = boire(p);
        return p;
      }),
    }));
    this.guetteurs = GUETTEURS.map((g, i) => {
      const p = servi(naitre({ ...g, vieux: i === 1 }), g.x, SOL + 1.1, g.z + 0.3);
      p.tenu = p.sonVerre;
      p.signe = 0;
      p.scenario = guetter(p, V(g.x + 0.26, LISSE.y, LISSE.z));
      return p;
    });
    const s = SERVICE[0];
    this.serveuse = servi(naitre({ x: s.x, z: s.z, cap: s.cap, buste: 0x71829a, tablier: 0xe2d8c6 }), s.x + 0.3, SOL + 1.1, s.z);
    this.serveuse.tenu = this.serveuse.sonVerre;
    this.serveuse.scenario = servir(this.serveuse);
    clair.count = vin.l.length;
    this.formes.lots.push({ nom: 'ballon', mesh: clair, l: vin.l, max: 12 });
    this.gens = [...this.tables.flatMap((t) => t.gens), ...this.guetteurs, this.serveuse];
    for (const p of this.gens) p.scenario.next();
    this.update(0, null);
    scene.add(this.groupe);
  }

  teindre(pieces, teinte) {
    const c = new THREE.Color(teinte);
    for (const { mesh, l } of this.formes.lots) for (const p of pieces) if (l.includes(p)) mesh.setColorAt(l.indexOf(p), c);
  }

  // la porte vient d'être cognée ou enfoncée : on se retourne ; la blague fait rire jusqu'ici
  alerte() {
    const { alerte, silence } = this.salle;
    return alerte > 0 || (!!silence && silence.t < 2.8);
  }

  update(dt, joueur) {
    this.joueur = joueur;
    if (this.tapes.length > 20) this.tapes.length = 0; // personne n'écoute
    const tete = joueur ? V(joueur.x, joueur.y + TETE, joueur.z) : null;
    const loin = (x, z) => (joueur ? Math.hypot(joueur.x - x, joueur.z - z) : Infinity);
    const alerte = this.alerte();
    const rire = this.salle.silence?.rire ? 1 : 0;
    for (const t of this.tables) {
      this.tablee(t, dt);
      const d = loin(t.t.x, t.t.z);
      // l'enfant est monté sur la terrasse : la tablée la plus proche lui fait signe, une fois
      if (d < 2.6 && joueur.y > (t.t.y ?? SOL) - 0.1 && !t.pres) {
        t.pres = true;
        t.accueil = 3;
        for (const p of t.gens) p.jouer(saluer(p));
      } else if (d > 6) t.pres = false;
      t.accueil = Math.max(0, (t.accueil ?? 0) - dt);
      for (const p of t.gens) {
        if (t.accueil > 0 && !p.tenu) p.g.vise = tete;
        if (rire) p.m.rire = 1;
      }
    }
    this.guetteurs.forEach((p, i) => {
      const d = loin(p.m.pos.x, p.m.pos.z);
      p.signe = Math.max(0, p.signe - dt);
      if (d < 9 && !p.vu) p.signe = 2.6;
      if (d < 9) p.vu = true;
      else if (d > 14) p.vu = false;
      const t = p.m.t * 0.23 + i * 2;
      p.g.vise = d < 9 && (p.signe > 0 || Math.sin(t * 2.1) > -0.2) ? tete : V(p.m.pos.x + 7 * Math.sin(t), SOL + 1.1, p.m.pos.z + 9);
      p.m.rire = rire || p.signe > 1 ? 0.7 : 0;
    });
    for (const p of this.gens) {
      if (alerte) p.g.vise = LA_PORTE;
      p.update(dt);
    }
    suivre(this.corps, this.serveuse.m.pos.x, this.serveuse.m.pos.z);
    this.formes.maj();
  }

  // verres, rires et tapes, en plein air : ils ne passent pas par les murs de la salle (../bar/sons.js, « hors »)
  entendre(sons) {
    const o = { hors: true, portee: 2.2 };
    const t0 = sons.ctx?.currentTime ?? 0;
    for (const [k, t] of this.tables.entries()) {
      const rit = t.rire > 0;
      if (sons.ready && t.tchins !== (t.entendus ?? 0)) sons.bruit('tchin', { x: t.t.x, y: SOL + 1.2, z: t.t.z }, { ...o, force: 0.4 });
      if (sons.ready && rit && !t.riait && t0 > (this.prochainRire ?? 0)) {
        this.prochainRire = t0 + 7;
        sons.rire(k * 2 + 1, t.gens[k % t.gens.length].m.bouche(), { ...o, force: 0.12 });
      }
      [t.entendus, t.riait] = [t.tchins, rit];
    }
    for (const q of this.tapes.splice(0)) if (sons.ready) sons.bruit('table', q, { ...o, force: 0.3 });
  }
}
// à une table, la parole tourne, on rit, on trinque : exactement comme dans la salle
Terrasses.prototype.tablee = Vie.prototype.tablee;
