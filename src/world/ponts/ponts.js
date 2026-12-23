// Les ponts du monde (23/12/2026). Données et calculs purs (Worker, jeu, tests) : où ils sont, la ligne de leur tablier,
// leurs arches, ce qui arrête le joueur et les bateaux. Le dessin est dans pierre.js et bois.js ; PontsEnJeu.js les pose.
//
// Trois tailles : le Grand Pont laisse passer les navires médiévaux toutes voiles dehors (grand mât à 21 m au-dessus de
// l'eau) ; le pont de pierre franchit une rivière ; la passerelle de bois est un simple passage.
//
// Repère d'un pont : u le long du pont (m), 0 au sommet du dos d'âne ; v en travers ; y : hauteur du monde.
// A, B : les deux bouts [x, z, y] ; clef : [x, z] du sommet, haut : sa hauteur ; rond : arrondi du sommet (m).
// arches : { u, r, yc, yn } centre, rayon, hauteur du centre et de la naissance de l'arc ; oeil : ouverture ronde.
// piles : { u, l, bec } milieu, largeur, hauteur du haut des avant-becs ; fond : sol sous le pont [u, y].

export const PONTS = [
  {
    id: 'grand-pont', nom: 'Le Grand Pont', type: 'pierre',
    A: [-75, -160, 4.6], B: [-93.5, 77, 7.6], clef: [-84, -45], haut: 28.5, rond: 35,
    larg: 7, // m, entre les nus des murs
    eau: 0,
    bloc: [1.35, 0.64], // m : pierre moyenne
    anneau: 1.35, // m : hauteur des claveaux de la grande arche (moins aux petites)
    arches: [
      { u: 0, r: 22, yc: 4.2, yn: 4.2 },
      { u: -42, r: 12.6, yc: 7.4, yn: 7.4 }, { u: 42, r: 12.6, yc: 7.8, yn: 7.8 },
      { u: -69.2, r: 9, yc: 4.8, yn: 4.8 }, { u: 69.2, r: 9, yc: 6, yn: 6 },
      { u: -88.7, r: 5.6, yc: 3.4, yn: 3.4 }, { u: 88.7, r: 5.8, yc: 5.2, yn: 5.2 },
      { u: -101, r: 3.2, yc: 3.1, yn: 3.1 }, { u: 101.6, r: 3.6, yc: 5, yn: 5 },
    ],
    piles: [
      { u: -25.7, l: 7.4, bec: 6 }, { u: 25.7, l: 7.4, bec: 6 },
      { u: -57.4, l: 5.6, bec: 4.6 }, { u: 57.4, l: 5.6, bec: 5 },
      { u: -80.65, l: 4.9, bec: 4 }, { u: 80.55, l: 4.7, bec: 4.6 },
      { u: -96.05, l: 3.4, bec: 2.9 }, { u: 96.25, l: 3.4, bec: 4 },
    ],
    // ornements (ornements.js) : u, r rayon, sort : avancée du centre devant le mur, y0 : départ sur l'avant-bec, h : du tablier au tambour
    royal: {
      portes: [{ u: -25.7, r: 2.5, sort: 1.5, y0: 5.6, h: 7.6 }, { u: 25.7, r: 2.5, sort: 1.5, y0: 5.6, h: 7.6 }],
      guets: [{ u: -57.4, r: 1.7, sort: 0.95, y0: 4.2 }, { u: 57.4, r: 1.7, sort: 0.95, y0: 4.6 }],
      contreforts: [{ u: -80.65, r: 1.2, sort: 0.7, y0: 3.6 }, { u: 80.55, r: 1.2, sort: 0.7, y0: 4.2 }],
    },
    // relevé au mètre sur le relief du 23/12/2026
    fond: [[-116, 4.6], [-108, 4.2], [-104, 2.8], [-100, 1.6], [-96, 0.7], [-88, -0.7], [-72, -1.8], [-60, -2.7], [-50, -4], [-38, -5], [-24, -6.6], [-8, -7.5], [8, -6.8], [40, -7.3], [52, -6], [66, -4.2], [78, -2.2], [86, -1], [90, -0.2], [94, 0.7], [104, 1.5], [110, 2.4], [114, 3.8], [118, 5.6], [124, 8]],
  },
  {
    id: 'pont-de-pierre', nom: 'Le pont de pierre', type: 'pierre',
    A: [361, -502, 10.35], B: [409, -513.5, 7.65], clef: [385.5, -507.9], haut: 11.9, rond: 9,
    larg: 3.6, eau: 7.6, bloc: [0.72, 0.36], anneau: 0.62,
    arches: [{ u: 0.4, r: 7.6, yc: 3.35, yn: 6.9 }, { u: 11.4, r: 2.5, yc: 6.1, yn: 6.5 }],
    piles: [{ u: 8.03, l: 1.82, bec: 8.5 }],
    fond: [[-26, 10.3], [-20, 9.9], [-15, 8.6], [-11, 7.6], [-8, 7.3], [0, 7], [8, 7.2], [12, 7.7], [16, 7.8], [22, 7.6], [26, 7.4]],
  },
  {
    id: 'passerelle', nom: 'La passerelle du torrent', type: 'bois',
    A: [77.6, 262.6, 28.05], B: [102, 281.8, 27.95], clef: [89.8, 272.2], haut: 29.55, rond: 14,
    larg: 2.3, eau: 27.75, bloc: [0.5, 0.27],
    piles: [{ u: -5.1, l: 0.3 }, { u: 5.1, l: 0.3 }],
    culees: 12.4, // m : du sommet à la face des deux culées de pierre
    fond: [[-16, 28], [-10, 27.9], [-5, 26.8], [0, 26.4], [5, 27.2], [10, 27.4], [16, 27.8]],
  },
];

// --- calculs ---------------------------------------------------------------------------------------------------
const lire = (T, u) => {
  if (u <= T[0][0]) return T[0][1];
  for (let k = 1; k < T.length; k++) if (u <= T[k][0]) return T[k - 1][1] + ((T[k][1] - T[k - 1][1]) * (u - T[k - 1][0])) / (T[k][0] - T[k - 1][0]);
  return T.at(-1)[1];
};

// repère et ligne du tablier d'un pont ; gardés sur un objet à part, les données restent pures
const PRETS = new WeakMap();
export function repere(P) {
  let R = PRETS.get(P);
  if (R) return R;
  const [dx, dz] = [P.B[0] - P.A[0], P.B[1] - P.A[1]];
  const long = Math.hypot(dx, dz);
  const [ex, ez] = [dx / long, dz / long];
  const a = -((P.clef[0] - P.A[0]) * ex + (P.clef[1] - P.A[1]) * ez); // u du bout A
  const b = a + long;
  const [ox, oz] = [P.A[0] - ex * a, P.A[1] - ez * a]; // le sommet, sur l'axe
  // dos d'âne : une bosse arrondie, puis deux pentes presque droites jusqu'aux bouts
  const bosse = (u) => Math.sqrt(u * u + P.rond * P.rond) - P.rond;
  const [sa, sb] = [(P.haut - P.A[2]) / bosse(a), (P.haut - P.B[2]) / bosse(b)];
  R = {
    a, b, long, ox, oz, ex, ez,
    rot: Math.atan2(-ez, ex), // rotation autour de y du groupe dessiné
    y: (u) => P.haut - (u < 0 ? sa : sb) * bosse(u),
    pente: (u) => (-(u < 0 ? sa : sb) * u) / Math.sqrt(u * u + P.rond * P.rond),
    fond: (u) => lire(P.fond, u),
    monde: (u, v) => [ox + ex * u - ez * v, oz + ez * u + ex * v],
    local: (x, z) => [(x - ox) * ex + (z - oz) * ez, (z - oz) * ex - (x - ox) * ez],
  };
  PRETS.set(P, R);
  return R;
}

// vide d'une arche en u : [bas, haut] ou null ; bas = −∞ sous la naissance
export function vide(A, u) {
  const d = Math.abs(u - A.u);
  if (d >= demiOuverture(A)) return null;
  const h = Math.sqrt(A.r * A.r - d * d);
  return A.oeil ? [A.yc - h, A.yc + h] : [-Infinity, A.yc + h];
}
export const demiOuverture = (A) => (A.oeil ? A.r : Math.sqrt(A.r * A.r - (A.yn - A.yc) ** 2));
// avancée d'un avant-bec devant le mur
export const longueurBec = (p) => p.l * 0.62;

// (x, z) est-il sur l'emprise d'un pont, à marge mètres près ?
export const surPont = (x, z, marge = 0) => PONTS.some((P) => {
  const R = repere(P);
  const [u, v] = R.local(x, z);
  return u > R.a - marge && u < R.b + marge && Math.abs(v) < P.larg / 2 + marge;
});

// tronçons dessinés d'un pont, d'environ 8 m : toute pièce en file s'arrête à leurs bornes, deux niveaux de détail se raccordent
export const nbTroncons = (P) => Math.max(1, Math.round(repere(P).long / 8));

// plancher du tablier (navigation.addPlanchers) : une seule bande, sa hauteur suit le dos d'âne. `passage` : on marche
// dessus ou l'on passe dessous, selon la hauteur où l'on se trouve
export const PARAPET = { pierre: { ep: 0.42, haut: 0.98 }, bois: { ep: 0.16, haut: 1.05 } };
export function plancher(P) {
  const R = repere(P);
  return {
    x0: P.A[0], z0: P.A[1], x1: P.B[0], z1: P.B[1], w: P.larg, y0: P.A[2], y1: P.B[2],
    passage: true, surface: P.type === 'pierre' ? 'stone' : 'wood',
    profil: (t) => R.y(R.a + R.long * t),
  };
}

// Obstacles : les parapets n'arrêtent que celui qui est sur le pont (et moins haut qu'eux) ; les piles et les culées, que
// celui qui est dessous
export function obstacles(P) {
  const R = repere(P);
  const out = [];
  const { ep, haut } = PARAPET[P.type];
  const r = 0.34;
  const v = P.larg / 2 - ep + r;
  for (let u = R.a + 0.3; u < R.b - 0.2; u += 0.6) for (const s of [-1, 1]) {
    const [x, z] = R.monde(u, s * v);
    out.push({ x, z, r, ymin: R.y(u) - 1.2, haut: R.y(u) + haut });
  }
  // tourelles et contreforts : pleins du haut de l'avant-bec à leur toit
  if (P.royal) for (const [L, h] of [[P.royal.portes, 10], [P.royal.guets, 4], [P.royal.contreforts, 1.8]]) for (const t of L) for (const s of [-1, 1]) {
    const [x, z] = R.monde(t.u, s * (P.larg / 2 + t.sort));
    out.push({ x, z, r: t.r + 0.08, ymin: R.y(t.u) - 1.2, haut: R.y(t.u) + h });
  }
  const plein = (u0, u1, demi) => {
    const l = u1 - u0;
    const q = Math.min(l / 2, demi, 3.8);
    const nu = l - 2 * q < 0.05 ? 1 : Math.ceil((l - 2 * q) / (q * 0.8)) + 1;
    const nv = demi - q < 0.03 ? 1 : Math.ceil((2 * demi - 2 * q) / (q * 0.9)) + 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = nu > 1 ? u0 + q + ((l - 2 * q) * i) / (nu - 1) : (u0 + u1) / 2;
      const [x, z] = R.monde(u, nv > 1 ? -demi + q + ((2 * demi - 2 * q) * j) / (nv - 1) : 0);
      out.push({ x, z, r: q, ymax: Math.min(R.y(u - q), R.y(u + q)) - 1 });
    }
  };
  if (P.type === 'bois') {
    for (const p of P.piles) for (const s of [-1, 1]) {
      const [x, z] = R.monde(p.u, s * (P.larg / 2));
      out.push({ x, z, r: 0.3, ymax: R.y(p.u) - 0.9 });
    }
    return out;
  }
  for (const p of P.piles) {
    plein(p.u - p.l / 2, p.u + p.l / 2, P.larg / 2);
    for (const s of [-1, 1]) {
      const [x, z] = R.monde(p.u, s * (P.larg / 2 + p.l * 0.15));
      out.push({ x, z, r: p.l * 0.36, ymax: p.bec });
    }
  }
  // culées : du dernier arc jusqu'où le mur ne dépasse plus du sol
  for (const [u0, s] of culees(P)) for (let u = u0; s < 0 ? u > R.a + 1 : u < R.b - 1; u += s * 3) {
    const [m, n] = s < 0 ? [Math.max(R.a, u - 3), u] : [u, Math.min(R.b, u + 3)];
    if (R.y((m + n) / 2) - R.fond((m + n) / 2) < 1.1) break;
    plein(m, n, P.larg / 2);
  }
  return out;
}
// départ des deux culées (après la dernière arche) : [[u, sens], [u, sens]]
export function culees(P) {
  const L = P.arches.filter((A) => !A.oeil);
  return [[Math.min(...L.map((A) => A.u - demiOuverture(A))), -1], [Math.max(...L.map((A) => A.u + demiOuverture(A))), 1]];
}

// Une pile ou une culée barre-t-elle l'eau en (x, z) ? Arrête le bateau du joueur (Sailing.js)
export function dansPile(x, z, marge = 0.3) {
  for (const P of PONTS) {
    if (P.type !== 'pierre') continue;
    const R = repere(P);
    const [u, v] = R.local(x, z);
    const bec = Math.abs(v) - P.larg / 2;
    if (u < R.a || u > R.b || bec > 6) continue;
    for (const p of P.piles) {
      const d = Math.abs(u - p.u) / (p.l / 2 + marge);
      if (d < 1 && bec < Math.max(0, longueurBec(p) * (1 - d)) + marge) return true;
    }
    if (bec < marge && culees(P).some(([c, s]) => (u - c) * s > -marge)) return true;
  }
  return false;
}
