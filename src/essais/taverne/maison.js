// La taverne vue de la rue (25/12/2026, demande de l'utilisateur : « avec l'intérieur déjà existant fait l'extérieur »), dans l'esprit de
// docs/taverne/reference-exterieur.webp. Construite dans Blender (scripts/modeles/taverne/blender/dehors.py) : dehors.glb, un maillage par matière.
// Dedans, elle ne se dessine pas ; dehors, porte fermée, c'est la salle qui ne se dessine pas : ses fenêtres sont des carreaux dorés.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { MAISON, PORTE, S, SOL } from './plan.js';
import { deplier, lecteur, poser } from './salle.js';
import { vivant } from './vivant.js';
import { peindre, sol, vieillir } from './patine.js';
import { avantBrume, brancherLueurs } from './lueurs.js';
import { monterPays } from './pays.js';

const LEGERES = new Set(['fer', 'terre', 'dalle', 'vitre']); // ne portent pas d'ombre

// Vitres transparentes (demande du 25/12/2026) : on voit à travers une pièce éclairée, calculée dans le carreau et qui glisse quand on
// marche (murs, poutres, étagère, table, lanterne, rideaux) ; par-dessus, le ciel se reflète, chaque
// carreau un peu autrement. La couleur des sommets dit la place dans la fenêtre (dehors.py, carreaux).
const FENETRE = /* glsl */ `
uniform float uTime;
float bouteille(vec2 p, float n) {
  p.x = (fract(p.x) - 0.5) * 0.15;
  float h = 0.20 + 0.10 * fract(n * 7.31);
  float l = p.y < h * 0.62 ? 0.045 : mix(0.045, 0.014, smoothstep(h * 0.62, h * 0.78, p.y));
  return smoothstep(0.006, -0.004, abs(p.x) - l) * step(0.0, p.y) * smoothstep(h + 0.006, h - 0.004, p.y);
}
vec3 piece(vec3 o, vec3 d, float s) {
  vec3 lo = vec3(-1.9 + s, -1.15, 0.0), hi = vec3(1.1 + s, 2.05, 2.7);
  vec3 t3 = (mix(lo, hi, step(0.0, d)) - o) / (d + vec3(1e-4));
  float k = min(t3.x, min(t3.y, t3.z));
  vec3 p = o + d * k;
  vec3 a, n;
  float fil = vnoise(vec2(p.x * 3.0 + p.z * 2.0, p.y * 24.0)) * 0.5 + 0.6;
  if (k == t3.z) {
    n = vec3(0.0, 0.0, -1.0);
    a = vec3(0.60, 0.42, 0.25) * (0.8 + 0.35 * vnoise(p.xy * 6.0));
    float q = abs(fract(p.x / 1.05 + s * 3.0) - 0.5) * 1.05;
    if (q < 0.075 || p.y < -0.15 || abs(p.y - 1.72) < 0.09) a = vec3(0.24, 0.12, 0.055) * fil;
    float e = p.y > 0.95 ? p.y - 0.97 : p.y - 0.42;
    float c = floor(p.x / 0.15) + (p.y > 0.95 ? 17.0 : 0.0);
    float b = bouteille(vec2(p.x / 0.15, e), fract(sin(c * 12.9 + s * 40.0) * 43758.5)) * step(0.22, fract(c * 0.618));
    float tb = fract(c * 0.37 + s);
    vec3 cb = tb < 0.35 ? vec3(0.05, 0.22, 0.07) : tb < 0.6 ? vec3(0.42, 0.14, 0.03) : tb < 0.8 ? vec3(0.05, 0.12, 0.26) : vec3(0.50, 0.36, 0.20);
    cb *= 0.7 + 1.6 * smoothstep(0.016, 0.0, abs((fract(p.x / 0.15) - 0.5) * 0.15 + 0.018));
    a = mix(a, cb, b);
    if (abs(p.y - 0.40) < 0.025 || abs(p.y - 0.95) < 0.025) a = vec3(0.32, 0.17, 0.08) * fil;
  } else if (k == t3.y) {
    n = vec3(0.0, -sign(d.y), 0.0);
    a = vec3(0.30, 0.16, 0.08) * (0.7 + 0.5 * vnoise(vec2(p.x * 14.0, p.z * 1.5))) * smoothstep(0.0, 0.03, abs(fract(p.x / 0.28) - 0.5) * 0.28 + 0.012);
    if (d.y > 0.0) a *= abs(fract(p.z / 0.8) - 0.5) < 0.14 ? 0.5 : 1.25;
  } else {
    n = vec3(-sign(d.x), 0.0, 0.0);
    a = vec3(0.56, 0.40, 0.25);
    if (abs(fract(p.z / 0.95) - 0.5) < 0.08 || p.y < -0.15) a = vec3(0.24, 0.12, 0.055) * fil;
  }
  float vac = 0.93 + 0.07 * sin(uTime * 7.0 + s * 30.0) * sin(uTime * 3.1 + s * 11.0);
  vec3 L1 = vec3(-0.40 + s * 0.28, 1.32, 1.45), L2 = vec3(0.36 - s * 0.22, 0.10, 1.05);
  vec3 c = vec3(0.0);
  vec3 v = L1 - p;
  c += a * (0.35 + 0.65 * max(dot(n, normalize(v)), 0.0)) * 1.55 / (dot(v, v) + 0.35);
  v = L2 - p;
  c += a * (0.35 + 0.65 * max(dot(n, normalize(v)), 0.0)) * 0.55 / (dot(v, v) + 0.25);
  c = (c * vec3(1.0, 0.60, 0.28) * 0.92 + a * vec3(0.050, 0.050, 0.060)) * vac;
  // devant le mur : une table, un pichet, une chandelle
  vec2 q = (o + d * (1.05 / d.z)).xy;
  float tb = step(abs(q.x - L2.x), 0.62) * step(abs(q.y + 0.30), 0.035);
  c = mix(c, vec3(0.30, 0.14, 0.05), tb);
  float pi_ = smoothstep(0.008, -0.008, length(max(abs(q - vec2(L2.x + 0.25, -0.16)) - vec2(0.045, 0.085), 0.0)) - 0.02);
  c = mix(c, vec3(0.26, 0.14, 0.06), pi_);
  c = mix(c, vec3(0.95, 0.86, 0.66), step(abs(q.x - L2.x), 0.020) * step(abs(q.y + 0.10), 0.165));
  // lanterne pendue : verre ambré, cage et chaîne
  q = (o + d * (L1.z / d.z)).xy - L1.xy;
  float lx = 0.085 - 0.02 * step(q.y, -0.05);
  c = mix(c, vec3(1.0, 0.42, 0.09) * 0.85, step(abs(q.x), lx) * step(abs(q.y), 0.13));
  c = mix(c, vec3(0.03, 0.02, 0.015), max(step(abs(abs(q.x) - lx + 0.008), 0.008) * step(abs(q.y), 0.13), max(step(abs(q.x), 0.11 - (q.y - 0.13) * 0.9) * step(abs(q.y - 0.17), 0.045), step(abs(q.x), 0.009) * step(0.17, q.y))));
  c = mix(c, vec3(0.03, 0.02, 0.015), step(abs(q.x), 0.08) * step(abs(q.y + 0.145), 0.018));
  // flammes et leurs halos
  for (int i = 0; i < 2; i++) {
    vec3 w = (i == 0 ? L1 : L2 + vec3(0.0, 0.02, 0.0)) - o;
    float t = dot(w, d) / dot(d, d);
    vec3 e = w - d * t;
    float r2 = e.x * e.x + e.y * e.y * 0.55 + e.z * e.z;
    c += (vec3(1.0, 0.80, 0.42) * exp(-r2 * 700.0) * 2.6 + vec3(1.0, 0.46, 0.14) * (exp(-r2 * 42.0) * 0.34 + exp(-r2 * 6.0) * 0.07)) * vac;
  }
  return c;
}
`;
const VITRE = /* glsl */ `  {
    vec3 n = normalize(vec3(N.x, 0.0, N.z)), tg = vec3(n.z, 0.0, -n.x);
    vec3 v = normalize(vWorldPos - cameraPosition);
    vec3 d = vec3(dot(v, tg), v.y, max(-dot(v, n), 0.03));
    vec3 o = vec3((vColor.r - 0.5) * 3.2, vColor.g * 3.2, 0.0);
    float s = fract(vColor.b * 7.0);
    // vieux verre : chaque carreau penche et ondule un peu
    vec2 pn = floor(vec2(o.x / 0.6 + 40.0, o.y / 0.52));
    vec2 al = vec2(fract(sin(dot(pn, vec2(12.9, 78.2)) + s * 9.0) * 43758.5), fract(sin(dot(pn, vec2(39.3, 11.1)) + s * 5.0) * 24634.6)) - 0.5;
    vec2 on = vec2(vnoise(o.xy * 7.0 + s * 20.0), vnoise(o.yx * 7.0 + 9.0)) - 0.5;
    vec3 c = piece(o, normalize(d + vec3(on * 0.008 + al * 0.012, 0.0)), s);
    // rideaux de lin, tirés sur les côtés
    vec2 q = o.xy + d.xy / d.z * 0.05;
    float bord = 0.47 - 0.15 * smoothstep(0.75, 1.75, q.y) + 0.05 * smoothstep(0.6, 0.0, q.y);
    float pli = 0.74 + 0.26 * sin(q.x * 85.0 + 2.0 * sin(q.y * 2.5));
    float rid = smoothstep(bord - 0.008, bord + 0.008, abs(q.x) + 0.012 * sin(q.y * 9.0));
    c = mix(c, vec3(0.72, 0.55, 0.36) * pli * (0.42 + 0.16 * smoothstep(0.4, 1.4, q.y)), rid * 0.96);
    // reflet du ciel
    vec3 R = reflect(v, normalize(n + tg * (al.x * 0.10 + on.x * 0.05) + vec3(0.0, al.y * 0.10 + on.y * 0.05, 0.0)));
    float nu = smoothstep(0.42, 0.70, vnoise(R.xz / (abs(R.y) + 0.35) * 2.2 + 3.0) * 0.65 + vnoise(R.xz / (abs(R.y) + 0.35) * 5.5) * 0.35);
    vec3 ci = mix(versLin(uSkyHorizon), versLin(uSkyTop), smoothstep(0.0, 0.55, R.y));
    ci = mix(ci, vec3(0.95), nu * 0.7 * step(0.0, R.y));
    ci = mix(vec3(0.16, 0.24, 0.07), ci, smoothstep(-0.12, 0.02, R.y));
    float f = 0.13 + 0.75 * pow(1.0 - d.z, 3.0);
    f += 0.10 * smoothstep(0.05, 0.0, abs(fract((o.x + o.y * 0.75) * 0.85 + al.x * 0.3) - 0.5) - 0.07);
    col = c * (1.0 - f) + ci * f;
    vec3 H = normalize(uSunDir - v);
    col += versLin(uSunColor) * pow(max(dot(H, normalize(n + vec3(al, 0.0) * 0.12)), 0.0), 900.0) * 3.0;
    gAmbiant = 0.0;
  }
`;

function matieres(base, terreSeule) {
  const { lire, tuile } = lecteur(base);
  const mate = (rough, plus = {}) => toonMaterial({ color: 0xffffff, vertexColors: true, rough, rim: 0, pigment: 0, outline: 0.2, ...plus });
  const M = {
    // matières cuites pour le dehors (scripts/matieres/catalogue), vieillies à l'échelle du mur (patine.js)
    bois: vieillir.bois(tuile('bois_dehors', [1.12, 1.20, 1.28], 1.15)),
    peint: peindre(tuile('peinture', [0.37, 0.62, 0.80], 1.1)),
    blanc: peindre(tuile('peinture', [1.10, 1.08, 1.03], 1.1)),
    pierre: vieillir.pierre(tuile('pierre_dehors', [1.22, 1.24, 1.30], 1.25)),
    dalle: vieillir.dalle(tuile('pave', [1.12, 1.14, 1.20], 1.35)),
    tuile: vieillir.tuile(tuile('ardoise_dehors', [1.42, 1.38, 1.26], 1.2)),
    enduit: vieillir.enduit(tuile('chaux', [1.24, 1.24, 1.28], 1.0)),
    fer: tuile('fer', [0.95, 0.92, 0.92]),
    uni: vieillir.uni(mate(0.45)),
    fonte: vieillir.uni(tuile('fer', [2.15, 2.15, 2.15], 1.3)), // fer forgé peint (bistrot.py) : la couleur vient des sommets
    toile: vieillir.toile(mate(0.95)),
    nappe: Object.assign(vieillir.toile(tuile('vichy', [1.10, 1.08, 1.05], 0.9)), { side: THREE.DoubleSide }),
    terre: sol(lire, terreSeule),
    feuille: vieillir.feuille(mate(0.62, { outline: 0.1, side: THREE.DoubleSide })),
    plante: vieillir.feuille(mate(0.70, { outline: 0.05, side: THREE.DoubleSide, wind: 0.13, sway: true })),
    vitre: mate(0.2, { outline: 0 }),
  };
  for (const m of Object.values(M)) m.userData.rue = true; // lumière du dehors et lanternes, jamais celle de la salle
  M.vitre.userData.lueurs = true;
  avantBrume(M.vitre, VITRE, FENETRE);
  return M;
}

// sommets d'une pièce à leur vraie taille (le fichier les range sur deux octets) : prête à être répétée
function enClair(o) {
  const P = o.geometry.attributes.position;
  const [p, v] = [new Float32Array(P.count * 3), new THREE.Vector3()];
  for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).toArray(p, i * 3);
  return new THREE.BufferAttribute(p, 3);
}

// tables, chaises et galettes de fer forgé : une pièce de chaque dans le fichier, posées aux places de dehors.json
function bistrot(s, M) {
  s.updateMatrixWorld(true);
  return Object.fromEntries(s.children.map((o) => {
    deplier(o);
    o.geometry.setAttribute('position', enClair(o));
    return [o.name, { geo: o.geometry, mat: o.name.startsWith('coussin') ? M.nappe : M.fonte }];
  }));
}

// plantes de jardin.glb, semées aux places de dehors.json ; ce qui est derrière l'œil ne se dessine pas (deux moitiés de jardin)
const PORTENT = /^(rameau|hortensia|rosier|ramure|buis|tremiere|tournesol|retombante|lierre)/;
function jardin(s, mat) {
  const [q, m, Y] = [new THREE.Quaternion(), new THREE.Matrix4(), new THREE.Vector3(0, 1, 0)];
  const lots = [];
  s.updateMatrixWorld(true);
  for (const [nom, places] of Object.entries(MAISON.plantes)) {
    const o = s.getObjectByName(`${nom}-feuille`);
    if (!o) throw new Error(`taverne : plante « ${nom} » absente de jardin.glb`);
    const g = new THREE.BufferGeometry().setIndex(o.geometry.index);
    const P = enClair(o);
    const [p, v] = [P.array, new THREE.Vector3()];
    g.setAttribute('position', P);
    g.setAttribute('normal', o.geometry.attributes.normal);
    g.setAttribute('color', o.geometry.attributes.color);
    g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(P.count).map((_, i) => Math.min(1, Math.abs(p[i * 3 + 1]))), 1));
    const [devant, derriere] = [[], []];
    for (const l of places) (l[2] > S.z1 ? devant : derriere).push(l);
    for (const l of [devant, derriere]) {
      if (!l.length) continue;
      const i = new THREE.InstancedMesh(g, mat, l.length);
      l.forEach(([x, y, z, cap, k], n) => i.setMatrixAt(n, m.compose(v.set(x, y, z), q.setFromAxisAngle(Y, cap), new THREE.Vector3(k, k, k))));
      i.computeBoundingSphere();
      i.name = nom;
      if (PORTENT.test(nom)) i.layers.enable(LAYER_SHADOW);
      lots.push(i);
    }
  }
  return lots;
}

// pays : faux dans le vrai jeu, qui a déjà son herbe, ses chênes et ses collines ; seule la terre battue de la cour reste
export async function monterMaison(scene, salle, { base = import.meta.env.BASE_URL, pays: avecPays = true } = {}) {
  const [{ scene: s }, plantes, fers] = await Promise.all(['dehors', 'jardin', 'dehors-bistrot'].map((n) => new GLTFLoader().loadAsync(`${base}modeles/taverne/${n}.glb`)));
  const M = { ...matieres(base, !avecPays), ardoise: salle.matieres.ardoise };
  const [groupe, seuil] = ['maison', 'seuil'].map((n) => Object.assign(new THREE.Group(), { name: n }));
  for (const m of [...s.children]) {
    const auSeuil = m.name.startsWith('seuil-'); // encadrement et marches : vus aussi de la salle, porte ouverte
    const nom = m.name.replace('seuil-', '').split('~')[0];
    if (!M[nom]) throw new Error(`taverne : matière « ${m.name} » inconnue`);
    m.material = M[nom];
    m.position.y += SOL;
    deplier(m);
    if (!LEGERES.has(nom)) m.layers.enable(LAYER_SHADOW);
    (auSeuil ? seuil : groupe).add(m);
  }
  poser(groupe, { ...salle.pieces, ...bistrot(fers.scene, M) }, MAISON.poses);
  groupe.add(...jardin(plantes.scene, M.plante));
  groupe.add(vivant(MAISON.plantes, SOL));
  const pays = avecPays ? monterPays(groupe, M.terre) : null; // herbe, chênes et collines du jeu
  scene.add(groupe, seuil);
  brancherLueurs(scene);
  const porteurs = [];
  groupe.traverse((m) => m.isMesh && m.layers.isEnabled(LAYER_SHADOW) && porteurs.push(m));
  return {
    groupe, seuil, matieres: M, pays,
    // dedans, le toit de la maison ne doit pas couvrir les fenêtres : le soleil de la salle est réglé sur ses seuls murs
    ombre(oui) { for (const m of porteurs) m.layers[oui ? 'enable' : 'disable'](LAYER_SHADOW); },
  };
}
