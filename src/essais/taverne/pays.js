// Le pays autour de la taverne (25/12/2026, demande de l'utilisateur : « mettre au même niveau [que] mon jeu de base »). Rien n'est
// inventé ici : l'herbe brin par brin, les fleurs des prés, les chênes sculptés et les buissons sont ceux du monde ouvert
// (render/herbe, world/chenes), posés sur de douces collines. La cour, elle, reste plate : son sol vient de dehors.glb.
import * as THREE from 'three';
import { mulberry32 } from '../../core/random.js';
import { HerbeSystem } from '../../render/herbe/HerbeSystem.js';
import { vnoise } from '../../render/herbe/nappes.js';
import { Chenes } from '../../world/chenes/Chenes.js';
import { BUISSON, MASSES } from '../../world/chenes/buissons.js';
import { FORMES } from '../../world/chenes/formes.js';
import { paletteHerbe } from '../../world/islands/biomes.js';
import { MAISON, PORTE, S } from './plan.js';

const V = 65; // nœuds par côté d'une tuile d'herbe (HerbeSystem)
const [CX, CZ] = [-2, 6]; // milieu de la cour (dehors.py, abords)
const SOL_Y = -0.03; // m : le sol de la cour
const doux = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const [XA, XE] = [S.xr - 0.5, S.x1 + 0.5]; // murs de la maison ; à l'est, la terrasse va jusqu'à XE + 5
const [ZN, ZS] = [S.z0 - 0.5, S.z1 + PORTE.mur];

// plat autour de la maison, puis des collines larges ; elles montent assez pour fermer l'horizon
export function relief(x, z) {
  const d = Math.max(Math.abs(x - CX) - 42, Math.abs(z - CZ) - 42, 0);
  if (!d) return SOL_Y - 0.03;
  const k = doux(0, 190, d);
  const h = vnoise(x / 74 + 3.1, z / 74 + 8.4) * 0.62 + vnoise(x / 31 + 11, z / 31) * 0.26 + vnoise(x / 13, z / 13 + 5) * 0.12;
  return SOL_Y - 0.03 + k * (h * 25 - 5) + 34 * doux(170, 520, d) * (0.35 + vnoise(x / 170 + 2, z / 170 + 7));
}

// herbe [densité, hauteur (m), sécheresse] : rien sous la maison, l'allée, les chemins et les tables ; à la cheville dans la cour,
// plus haute au-delà de la clôture
export function champ(x, z) {
  const nue = [0, 0, 0];
  if (x > XA - 1.7 && x < XE + 5.6 && z > ZN - 1.9 && z < ZS + 1.9) return nue;
  const allee = Math.abs(x - PORTE.x);
  if (z > 0 && z < 35.5 && allee < 2.7) return nue;
  if (z < 8 && z > 0 && x > -15 && x < 9.3) return nue; // du perron aux marches des terrasses
  if (MAISON.tables.some((t) => Math.hypot(x - t.x, z - t.z) < 2.1)) return nue;
  if (Math.hypot(x + 9.6, z - 11.6) < 1.7) return nue; // le puits
  const bord = Math.max(XA - x, x - XE - 5, ZN - z, z - ZS);
  const dehors = Math.max(doux(19.2, 21.5, z), doux(20, 25, x), doux(-22, -27, x), doux(-20, -25, z));
  const n = vnoise(x / 5 + 2, z / 5 + 9);
  const h = 0.25 + 0.08 * n + dehors * (0.06 + 0.12 * n);
  const d = Math.min(1, (0.55 + 0.45 * doux(1.5, 5, bord)) * doux(2.6, 3.6, z < 36 && z > 0 ? allee : 9));
  return [d, h, 0.10 + 0.35 * vnoise(x / 19 + 7, z / 19) * dehors];
}

const PAL = paletteHerbe('prairie');

// une tuile de 64 m, telle que le Worker des îles la livre
function tuile(x0, z0) {
  const [P, C, H] = [new Float32Array(V * V * 3), new Float32Array(V * V * 3), new Uint8Array(V * V * 4)];
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const [k, x, z] = [j * V + i, x0 + i, z0 + j];
    const cour = Math.max(Math.abs(x - CX), Math.abs(z - CZ)) <= 42;
    P.set([x, cour ? SOL_Y : relief(x, z), z], k * 3);
    C.set(PAL.sol, k * 3);
    const [d, h, s] = champ(x, z);
    H.set([d * 235, (h / 1.2) * 255, s * 255, 0], k * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return { x0, z0, mesh: { geometry }, active: true, donnees: { positions: P, colors: C, herbe: H, biome: 'prairie' } };
}

// collines : mailles serrées près de la cour, larges au loin ; le carré de la cour reste ouvert
function collines(mat) {
  const L = [-560, -470, -390, -320, -260, -210, -170, -138, -112, -92, -76, -64, -54, -47, -42];
  const g = [...L, ...Array.from({ length: 13 }, (_, i) => -36 + i * 6), ...L.map((v) => -v).reverse()];
  const n = g.length;
  const [P, C, F] = [[], [], []];
  for (const z of g) for (const x of g) {
    P.push(CX + x, relief(CX + x, CZ + z), CZ + z);
    C.push(0.38, 0.47, 0.19);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    if (Math.abs(g[i] + g[i + 1]) < 84 && Math.abs(g[j] + g[j + 1]) < 84) continue;
    const a = j * n + i;
    F.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const geo = new THREE.BufferGeometry().setIndex(F);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.computeVertexNormals();
  return Object.assign(new THREE.Mesh(geo, mat), { name: 'collines' });
}

// chênes : quelques-uns près de la clôture, puis des bosquets sur les pentes. Jamais devant la façade, vue de l'allée
function semis() {
  const h = mulberry32(2512);
  const arbres = [
    [-37, 26, 0.86, 0], [34, 30, 0.78, 1], [-35, -14, 0.92, 2], [33, -9, 0.84, 0], [-20, -36, 0.80, 1], [16, -35, 0.95, 2],
    [-50, 4, 0.75, 1], [47, 10, 0.88, 2], [-29, 52, 0.70, 0], [27, 55, 0.80, 2],
  ].map(([x, z, sc, forme]) => ({ x, z, sc, forme }));
  while (arbres.length < 120) {
    const [a, r] = [h() * 6.283, 70 + 330 * h() ** 1.5];
    const [bx, bz] = [CX + Math.sin(a) * r, CZ + Math.cos(a) * r];
    for (let i = 3 + Math.floor(h() * 6); i > 0; i--) {
      const [q, e] = [h() * 6.283, 4 + 15 * h()];
      const [x, z] = [bx + Math.sin(q) * e, bz + Math.cos(q) * e];
      if (arbres.every((b) => Math.hypot(b.x - x, b.z - z) > 6.5)) arbres.push({ x, z, sc: 0.62 + 0.4 * h(), forme: Math.floor(h() * 3), serre: 0.3 });
    }
  }
  const buissons = [];
  const planter = (x, z, sc) => buissons.push({ x, z, sc, forme: Math.floor(h() * MASSES.length) });
  for (const b of arbres.slice(0, 40)) for (let i = 1 + Math.floor(h() * 3); i > 0; i--) {
    const q = h() * 6.283;
    planter(b.x + Math.sin(q) * 2.6, b.z + Math.cos(q) * 2.6, 0.6 + 0.5 * h());
  }
  for (let i = 0; i < 26; i++) planter(-25 + i * 1.9 + h(), -25.5 - 2.5 * h(), 0.7 + 0.6 * h()); // la haie du fond
  for (let i = 0; i < 16; i++) {
    planter(-27.5 - 2 * h(), -22 + i * 2.7, 0.7 + 0.5 * h());
    planter(24.5 + 2 * h(), -22 + i * 2.7, 0.7 + 0.5 * h());
  }
  return { arbres, buissons };
}

// pose sans la navigation des îles : le relief est connu, et personne ne va jusque-là (la cour est bornée)
const [Y, _q, _v] = [new THREE.Vector3(0, 1, 0), new THREE.Quaternion(), new THREE.Vector3()];
function poser(C) {
  for (const a of C.arbres) {
    a.y = relief(a.x, a.z) - 0.10;
    a.rot = (a.x * 7.13 + a.z * 3.7) % 6.283;
    a.pose = true;
    a.matrice = new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y, a.z), _q.setFromAxisAngle(Y, a.rot), _v.setScalar(a.sc));
    const u = (k) => Math.abs(Math.sin(a.x * 12.9898 + a.z * 78.233 + k) * 43758.5453) % 1;
    const clair = 0.88 + u(0) * 0.2;
    a.teinte = [clair * (0.94 + u(1) * 0.16), clair, clair * (0.9 + u(2) * 0.12)];
  }
}

export function monterPays(groupe, terre) {
  groupe.add(collines(terre));
  const herbe = new HerbeSystem({ id: terre.uniforms.uId.value }); // même identifiant que le sol : pas de trait entre eux
  herbe.setPreset('high');
  for (const x0 of [-66, -2]) for (const z0 of [-58, 6]) {
    const t = Object.assign(tuile(x0, z0), { group: groupe });
    herbe.addTile({ desc: { x: 0, z: 0, biome: 'prairie' } }, t, t.donnees);
    for (const f of t.herbe.fleurs || []) f.mesh.removeFromParent(); // pas de nappe blanche ici : la pelouse, puis les fleurs du jardin
    t.herbe.fleurs = t.herbe.nappes = null;
  }
  const { arbres, buissons } = semis();
  const chenes = new Chenes({ root: groupe, arbres });
  chenes.espece = { ...chenes.espece, mesures: [FORMES[0], FORMES[2], FORMES[5]], formes: 3 };
  const haies = new Chenes({ root: groupe, arbres: buissons, espece: BUISSON });
  chenes.heritiers.push(haies);
  const pret = chenes.charger().then(() => {
    for (const C of [chenes, haies]) {
      poser(C);
      C.objet.traverse((o) => { if (o.material) o.material.userData.lueurs = true; }); // la lumière du jeu seule
    }
    return true;
  }).catch((e) => console.error('chênes illisibles', e)); // sans eux, la taverne reste ouverte
  const foyer = new THREE.Vector3();
  return {
    herbe, chenes, haies, pret,
    // juste avant l'image : œil et place du joueur ; loin de lui (vues de contrôle), l'herbe se déroule devant l'œil
    suivre(oeil, joueur) {
      const pres = Math.hypot(oeil.position.x - joueur.x, oeil.position.z - joueur.z) < 14;
      foyer.copy(pres ? joueur : oeil.position).setY(0);
      herbe.camera = oeil;
      herbe.update(foyer);
      for (const C of [chenes, haies]) C.update(oeil.position, 0, oeil);
    },
    pousser(joueur) { herbe.setPushers([{ x: joueur.x, z: joueur.z, r: 0.55, s: 1 }]); },
  };
}
