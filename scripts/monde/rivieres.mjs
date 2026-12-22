// Cours d'eau du monde (22/12/2026, demande de l'utilisateur : « fais les fleuves et rivières, même leur placement, je
// veux un truc vraiment réaliste »). La pluie tombe sur le relief, l'eau descend et se rassemble : le réseau, ses largeurs
// et ses confluents viennent de ce débit, pas d'un dessin. Puis méandres dans les plaines, lacs dans les creux.
// Module pur : construire-rivieres.mjs le lance et écrit les « eaux » de terrain.json.
import { MinHeap } from '../../src/world/islands/gen/grid.js';
import { makeNoise, fbm } from '../../src/core/noise.js';

export const REGLAGES = {
  pas: 8, // m : grille de l'écoulement
  lissage: 3, // passes de flou : l'eau suit les vallées, pas les bosses
  aireMin: 0.075, // km² de pluie pour qu'un cours d'eau naisse
  longMin: 220, // m : plus court, il n'est pas gardé
  coursMax: 60,
};
// largeur (m) d'un cours d'eau qui draine A km² : comme dans la nature, selon la racine du débit
export const largeurDe = (A) => Math.min(52, 3 + 21 * Math.sqrt(A));

const DI = [1, -1, 0, 0, 1, 1, -1, -1];
const DJ = [0, 0, 1, -1, 1, -1, 1, -1];
const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Écoulement : sol(x, z) (m) ; mer : sous 0 ; gene(x, z) : 0 libre à 1 interdit ; pluie(x, z, h) : relative
export function ecoulement({ boite: [x0, z0, x1, z1], sol, gene = () => 0, pluie = () => 1 }, R = REGLAGES) {
  const s = R.pas;
  const w = Math.floor((x1 - x0) / s) + 1;
  const h = Math.floor((z1 - z0) / s) + 1;
  const N = w * h;
  const H = new Float32Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = sol(x0 + i * s, z0 + j * s);
  const mer = Uint8Array.from(H, (v) => (v < -0.3 ? 1 : 0));
  let B = H.slice();
  for (let p = 0; p < R.lissage; p++) {
    const T = B.slice();
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      if (!mer[k]) B[k] = (T[k] * 4 + (T[k - 1] + T[k + 1] + T[k - w] + T[k + w]) * 2 + T[k - w - 1] + T[k - w + 1] + T[k + w - 1] + T[k + w + 1]) / 16;
    }
  }
  const bruit = makeNoise(0x71e5);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (mer[k]) continue;
    const x = x0 + i * s;
    const z = z0 + j * s;
    // terrain plat : de petites inégalités décident du chemin ; lieux habités : surélevés, l'eau les contourne
    B[k] += 3 * fbm(bruit, x / 110, z / 110, 3) + 60 * gene(x, z);
  }
  // inondation par priorité depuis la mer (chaque case a une sortie), puis pluie cumulée de l'amont à l'aval
  const vers = new Int32Array(N).fill(-2);
  const F = new Float32Array(N);
  const ordre = new Int32Array(N);
  let n = 0;
  const tas = new MinHeap(N);
  for (let k = 0; k < N; k++) {
    const i = k % w;
    const j = (k - i) / w;
    if (!mer[k] && i && j && i < w - 1 && j < h - 1) continue;
    vers[k] = -1;
    F[k] = Math.max(0, B[k]);
    tas.push(F[k], k);
  }
  while (tas.size) {
    const k = tas.pop();
    ordre[n++] = k;
    const i = k % w;
    const j = (k - i) / w;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d];
      const b = j + DJ[d];
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const q = b * w + a;
      if (vers[q] !== -2) continue;
      vers[q] = k;
      F[q] = Math.max(B[q], F[k] + 1e-3 * (d < 4 ? 1 : 1.41));
      tas.push(F[q], q);
    }
  }
  // plus forte pente sur le relief inondé (l'inondation seule ferait des lignes droites)
  for (let o = 0; o < n; o++) {
    const k = ordre[o];
    if (vers[k] < 0) continue;
    const i = k % w;
    const j = (k - i) / w;
    let best = 0;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d];
      const b = j + DJ[d];
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const g = (F[k] - F[b * w + a]) / (d < 4 ? 1 : 1.41);
      if (g > best) {
        best = g;
        vers[k] = b * w + a;
      }
    }
  }
  const A = new Float32Array(N); // km²
  for (let k = 0; k < N; k++) if (!mer[k]) A[k] = ((s * s) / 1e6) * pluie(x0 + (k % w) * s, z0 + Math.floor(k / w) * s, H[k]);
  for (let o = n - 1; o >= 0; o--) if (vers[ordre[o]] >= 0) A[vers[ordre[o]]] += A[ordre[o]];
  return { x0, z0, w, h, s, H, B, F, mer, vers, A, ordre: ordre.subarray(0, n) };
}

// Cours d'eau : de chaque embouchure on remonte le plus gros débit ; chaque affluent assez long devient un cours.
// Rend [{ pts: [[x, z]], aires: [km²], dans: indice du cours reçu (-1 : la mer), mer: bool }], de l'amont à l'aval
export function reseau(E, R = REGLAGES) {
  const { w, h, s, x0, z0, vers, A, mer } = E;
  const amont = new Map();
  const bouches = [];
  for (let k = 0; k < A.length; k++) {
    if (mer[k] || A[k] < R.aireMin || vers[k] < 0) continue;
    // à la mer, ou hors du monde
    if (mer[vers[k]] || vers[vers[k]] === -1) bouches.push(k);
    else {
      const l = amont.get(vers[k]);
      if (l) l.push(k);
      else amont.set(vers[k], [k]);
    }
  }
  bouches.sort((a, b) => A[b] - A[a]);
  const cours = [];
  const file = bouches.map((k) => [k, -1]);
  while (file.length) {
    // le plus gros d'abord : les petits cours sont ceux que l'on sacrifie
    file.sort((a, b) => A[b[0]] - A[a[0]]);
    const [k0, dans] = file.shift();
    const chemin = [];
    const branches = [];
    for (let k = k0; ; ) {
      chemin.push(k);
      const l = (amont.get(k) || []).sort((a, b) => A[b] - A[a]);
      if (!l.length) break;
      for (const q of l.slice(1)) branches.push(q);
      k = l[0];
    }
    const fin = vers[k0];
    let long = 0;
    for (let q = 1; q < chemin.length; q++) long += (Math.abs(chemin[q] - chemin[q - 1]) === 1 || Math.abs(chemin[q] - chemin[q - 1]) === w ? 1 : 1.41) * s;
    if (long < R.longMin || cours.length >= R.coursMax) continue;
    const id = cours.length;
    chemin.reverse();
    chemin.push(fin);
    cours.push({ pts: chemin.map((k) => [x0 + (k % w) * s, z0 + Math.floor(k / w) * s]), aires: chemin.map((k, q) => (q === chemin.length - 1 ? A[k0] : A[k])), dans, long, mer: !!mer[fin] });
    for (const b of branches) file.push([b, id]);
  }
  return cours;
}

// ligne reprise à pas régulier ; v : valeurs portées par les points
function regulier(P, v, pas) {
  const c = [0];
  for (let k = 1; k < P.length; k++) c.push(c[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const L = c.at(-1);
  const n = Math.max(2, Math.round(L / pas));
  const Q = [];
  const V = [];
  for (let i = 0, k = 0; i <= n; i++) {
    const d = (L * i) / n;
    while (k < P.length - 2 && c[k + 1] < d) k++;
    const t = (d - c[k]) / (c[k + 1] - c[k] || 1);
    Q.push([0, 1].map((q) => P[k][q] + (P[k + 1][q] - P[k][q]) * t));
    V.push(v[k] + (v[k + 1] - v[k]) * t);
  }
  return [Q, V];
}
const lisser = (P, tours) => {
  for (let t = 0; t < tours; t++) P = P.map((q, k) => (!k || k === P.length - 1 ? q : [0, 1].map((c) => q[c] * 0.5 + (P[k - 1][c] + P[k + 1][c]) * 0.25)));
  return P;
};

// MÉANDRES : dans une plaine, une rivière serpente ; une boucle fait environ onze fois sa largeur et penche vers l'aval.
// Dans une vallée serrée ou une pente forte elle reste au fond. sol, gene : comme plus haut
export function meandrer(c, { sol, gene = () => 0, graine = 1, force = 1 }) {
  const larg = largeurDe(c.aires.at(-1));
  const pas = Math.max(6, Math.min(14, larg * 0.5));
  let [P, A] = regulier(lisser(c.pts, 6), c.aires, pas);
  P = lisser(P, 10);
  const n = P.length;
  const bruit = makeNoise(graine * 7919 + 13);
  const Q = [];
  let phase = bruit(graine * 0.37, 0.5) * 6.28;
  let reste = 0; // amplitude lissée
  const h = P.map(([x, z]) => sol(x, z));
  for (let k = 0; k < n; k++) {
    const l = largeurDe(A[k]);
    const a = P[Math.max(0, k - 2)];
    const b = P[Math.min(n - 1, k + 2)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    const N = [-t[1], t[0]];
    phase += (6.283 * pas) / (l * 11) * (0.72 + 0.56 * bruit(k * pas / (l * 14), graine + 0.3));
    const p0 = Math.max(0, k - 12);
    const p1 = Math.min(n - 1, k + 12);
    const pente = Math.abs(h[p0] - h[p1]) / ((p1 - p0) * pas || 1);
    // place : jusqu'où le terrain reste bas de chaque côté
    const place = (sens) => {
      let r = 0;
      for (let u = l * 0.5; u <= l * 3; u += l * 0.5) {
        const x = P[k][0] + N[0] * u * sens;
        const z = P[k][1] + N[1] * u * sens;
        if (sol(x, z) - h[k] > 5 || sol(x, z) < 0 || gene(x, z) > 0.05) break;
        r = u;
      }
      return r;
    };
    const s = Math.sin(phase);
    const but = Math.min(l * 2.1, place(Math.sign(s) || 1) * 0.8) * (1 - doux(0.03, 0.1, pente)) * (0.45 + 0.55 * bruit(k * pas / (l * 30), graine + 7)) * 1.35 * force;
    reste += (but - reste) * Math.min(1, pas / (l * 1.6));
    const bouts = doux(0, l * 5, Math.min(k, n - 1 - k) * pas);
    const m = reste * bouts;
    // sinus penché : le côté aval de la boucle est plus raide, comme les vrais méandres
    Q.push([P[k][0] + N[0] * m * s - t[0] * m * 0.42 * Math.sin(phase * 2), P[k][1] + N[1] * m * s - t[1] * m * 0.42 * Math.sin(phase * 2)]);
  }
  const [R, V] = regulier(lisser(Q, 3), A, pas);
  return { ...c, pts: R, aires: V, l: larg, l0: Math.max(2.5, largeurDe(A[0]) * 0.55) };
}

// Le tout : réseau, lacs, confluents, niveaux. lacs : [{ x, z, r, a, rot }] voulus ; niveauBas(x, z) : eau douce déjà là
// (lacs d'origine des îles). Rend la liste des « eaux » de terrain.json
export function tracerTout({ boite, sol, gene, pluie, lacs = [], eauxLa = () => 0 }, outils, R = REGLAGES) {
  const { niveler, niveauLac, niveauEaux, creerEau, eauSous, solEaux } = outils;
  const E = ecoulement({ boite, sol, gene, pluie }, R);
  const C = reseau(E, R);
  const eaux = [];
  const rapport = [];
  for (const [i, L] of lacs.entries()) {
    const e = creerEau({ id: `lac-${i + 1}`, t: 'lac', a: 1.4, rot: 0, p: 6, y: 1, graine: 40 + i, ...L });
    eaux.push(creerEau({ ...e, y: niveauLac(e, sol) }));
  }
  const eau = (x, z) => Math.max(eauxLa(x, z), eaux.length ? niveauEaux(eaux, x, z) : 0);
  const solEau = (x, z) => (eaux.length ? solEaux(eaux, x, z, sol(x, z)) : sol(x, z));
  // pose un cours sur ses points, niveaux compris
  const poser = (id, pts, l, l0) => {
    const T = niveler(pts, { l, sol: solEau, eau });
    eaux.push(creerEau({ id, t: 'cours', l, l0: Math.min(l, l0), plein: T.plein, pts: T.pts }));
    rapport.push({ id, l: Math.round(l), fin: T.fin, gorge: Math.round(T.gorge * 10) / 10, y0: T.pts[0][2], n: T.pts.length });
  };
  const sortis = new Set(); // lacs qui ont un exutoire
  const faits = [];
  for (const [q, c] of C.entries()) {
    let brut = c;
    const mere = c.dans >= 0 ? faits[c.dans] : null;
    if (c.dans >= 0 && !mere) {
      faits.push(null);
      continue;
    }
    if (mere) {
      // confluent : on coupe là où l'on touche la mère, puis on entre en biais, vers l'aval
      const pres = (p, P = mere.pts) => {
        let b = 0;
        let d = Infinity;
        P.forEach(([x, z], k) => {
          const e = Math.hypot(x - p[0], z - p[1]);
          if (e < d) [d, b] = [e, k];
        });
        return [d, b];
      };
      let fin = c.pts.findIndex((p) => pres(p)[0] < mere.l * 1.4);
      if (fin < 0) fin = c.pts.length - 1;
      if (fin < 12) {
        faits.push(null);
        continue;
      }
      const [, k] = pres(c.pts[fin]);
      const aval = Math.min(mere.pts.length - 1, k + Math.max(1, Math.round((mere.l * 1.6) / 12)));
      brut = { ...c, pts: [...c.pts.slice(0, fin), mere.pts[aval]], aires: [...c.aires.slice(0, fin), c.aires[fin]] };
    }
    const r = meandrer(brut, { sol, gene, graine: q + 1 });
    if (r.mer && !mere) {
      // en mer, le lit s'éteint au large
      const [a, b] = [r.pts.at(-4), r.pts.at(-1)];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (let u = 10; u <= r.l + 30; u += 10) {
        r.pts.push([b[0] + ((b[0] - a[0]) / d) * u, b[1] + ((b[1] - a[1]) / d) * u]);
        r.aires.push(r.aires.at(-1));
      }
    }
    faits.push(r);
    // lacs traversés : le cours s'arrête dans le lac, un autre en sort
    const bouts = [];
    let debut = 0;
    let dedans = -1;
    r.pts.forEach(([x, z], k) => {
      const ici = eaux.findIndex((e) => e.t === 'lac' && eauSous([e], x, z));
      if (ici >= 0 && dedans < 0) {
        if (k - debut > 5) bouts.push([debut, Math.min(r.pts.length - 1, k + 2)]);
        dedans = ici;
      } else if (ici < 0 && dedans >= 0) {
        debut = Math.max(0, k - 3);
        sortis.add(dedans);
        dedans = -1;
      }
    });
    if (dedans < 0 && r.pts.length - debut > 5) bouts.push([debut, r.pts.length - 1]);
    bouts.forEach(([a, b], n) => {
      const pts = r.pts.slice(a, b + 1);
      const l = Math.max(3, largeurDe(r.aires[b]));
      poser(`riv-${q + 1}${bouts.length > 1 ? 'abcdef'[n] : ''}`, pts, l, a ? largeurDe(r.aires[a]) : r.l0);
    });
  }
  // un lac que rien ne traverse se déverse : son trop-plein suit la pente jusqu'à la première eau
  lacs.forEach((_, i) => {
    if (sortis.has(i)) return;
    const L = eaux[i];
    let k = Math.round((L.z - E.z0) / E.s) * E.w + Math.round((L.x - E.x0) / E.s);
    const P = [];
    for (let t = 0; t < 4000 && k >= 0; t++, k = E.vers[k]) {
      const p = [E.x0 + (k % E.w) * E.s, E.z0 + Math.floor(k / E.w) * E.s];
      const ici = eauSous(eaux, ...p);
      if (ici === L) P.length = Math.max(0, P.length - 3); // on ne garde que le bord du lac
      P.push(p);
      if ((ici && ici !== L) || E.mer[k]) break;
    }
    const aires = P.map(() => 0.05);
    if (P.length < 8) return;
    const r = meandrer({ pts: P, aires, dans: -1 }, { sol, gene, graine: 90 + i, force: 0.7 });
    poser(`exutoire-${i + 1}`, r.pts, 9, 6);
  });
  return { eaux, rapport, E, C: faits };
}
