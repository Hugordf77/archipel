// Structure d'essai du futur bar (24/12/2026) : l'architecture seule, en volumes blancs, sans aucun objet. Elle ne va pas
// dans la carte du jeu ; on la visite dans le monde blanc (/monde-blanc.html). Module pur : ni THREE ni DOM.
// Repère : x vers l'est, z vers le sud (la rue), y vers le haut ; mètres. Terrain à y = 0.

// ---------------------------------------------------------------------------
// COTES : tout se règle ici. Les volumes, les collisions, la caméra, le plan coté et les tests en découlent.
// Hauteurs « h » et « allege » comptées depuis le plancher du bar (SOL), sauf mention.
// ---------------------------------------------------------------------------
export const COTES = {
  marche: { h: 0.17, giron: 0.28 }, // le joueur monte seul jusqu'à 0,40 m
  perron: 2, // marches entre la rue et le plancher
  salle: { x0: -7.5, x1: 7.5, z0: -5.5, z1: 5.5 }, // nu intérieur des murs : 15 × 11 m
  mur: 0.4, // épaisseur des murs extérieurs
  cloison: 0.25,
  egout: 5.2, // haut des murs
  faitage: 8, // sous la pointe du toit
  toit: 0.22, // épaisseur
  debord: 0.55,
  // axes des deux rangs de poteaux (x) et des deux files (z)
  axes: { x: [-3.3, 2.78], z: [-0.3, 2.9] },
  poteau: 0.28,
  // tambour d'entrée : plafond bas, puis la grande salle s'ouvre
  entree: { x: -0.5, l: 3.2, p: 2.2, h: 2.75 },
  mezzanine: { x1: -3.3, z1: -0.3, marches: 17, dalle: 0.18, gardeCorps: 1 },
  escalier: { l: 1.3 },
  // coin bas, sous la mezzanine : une marche plus haut que la salle
  coin: { marches: 1 },
  arriere: { x0: 2.9, z1: -0.42, h: 2.9 },
  // futur comptoir : réservé au plan, jamais construit
  comptoir: { x0: 4.6, x1: 5.3, z0: 1, z1: 4.8 },
  // face du mur percé, centre le long du mur, largeur, hauteur
  portes: {
    entree: { mur: 'sud', a: -0.5, l: 1.7, h: 2.4 },
    salle: { mur: 'cloisonOuest', a: -3.4, l: 1.25, h: 2.2 }, // salle ↔ arrière-salle
    service: { mur: 'cloisonSud', a: 6.5, l: 1.15, h: 2.2 }, // derrière le comptoir ↔ arrière-salle
    cour: { mur: 'nord', a: 5.2, l: 1.25, h: 2.2 }, // arrière-salle ↔ dehors
  },
  fenetres: {
    rueOuest: { mur: 'sud', a: -4.7, l: 1.4, allege: 0.95, h: 1.5 },
    rueEst: { mur: 'sud', a: 4.3, l: 1.4, allege: 0.95, h: 1.5 },
    fond: { mur: 'nord', a: -0.3, l: 2.4, allege: 0.8, h: 3 },
    coin: { mur: 'ouest', a: -2.9, l: 1.3, allege: 1.05, h: 1.1 },
    mezzanine: { mur: 'ouest', a: -2.9, l: 1.3, allege: 3.7, h: 1.1 },
    comptoir1: { mur: 'est', a: 1.6, l: 0.9, allege: 1.7, h: 1.2 },
    comptoir2: { mur: 'est', a: 4.1, l: 0.9, allege: 1.7, h: 1.2 },
    arriere: { mur: 'est', a: -2.9, l: 1.2, allege: 1.05, h: 1.2 },
  },
};

const C = COTES;
const S = C.salle;
export const SOL = C.perron * C.marche.h; // plancher du bar
export const MEZZ = SOL + C.mezzanine.marches * C.marche.h; // plancher de la mezzanine
export const COIN = SOL + C.coin.marches * C.marche.h; // plancher du coin bas
export const EGOUT = SOL + C.egout;
const DEMI = S.z1 - S.z0; // le faîtage court d'est en ouest, au milieu
export const PENTE = (C.faitage - C.egout) / (DEMI / 2);
const ZF = (S.z0 + S.z1) / 2;
// dessous du toit au-dessus de z (absolu)
export const sousToit = (z) => SOL + C.faitage - Math.abs(z - ZF) * PENTE;
// l'escalier longe le mur ouest et monte vers le nord : pied (sud) et tête (nord)
export const ESCALIER = (() => {
  const n = C.mezzanine.marches - 1; // la dernière marche est la mezzanine
  const tete = C.mezzanine.z1;
  return { n, x0: S.x0, x1: S.x0 + C.escalier.l, tete, pied: tete + n * C.marche.giron };
})();
// extérieur des murs
export const DEHORS = { x0: S.x0 - C.mur, x1: S.x1 + C.mur, z0: S.z0 - C.mur, z1: S.z1 + C.mur };

// ---------------------------------------------------------------------------
// Volumes : boîtes droites { x0, x1, y0, y1, z0, z1, piece }. En option :
//   fin       la caméra voit au travers (poteau, poutre, garde-corps), sans jamais s'y arrêter
//   invisible arrête le joueur et la caméra sans se dessiner (jour d'une fenêtre, garde-corps ajouré)
//   decor     se dessine sans rien arrêter
//   ombre     false : ne porte pas d'ombre (murs, toit, charpente : sinon toute la salle serait à l'ombre)
// ---------------------------------------------------------------------------
const boite = (piece, x0, x1, y0, y1, z0, z1, plus = {}) => ({ piece, x0, x1, y0, y1, z0, z1, ...plus });

// Mur percé : l'axe long est x ou z ; c0..c1 son épaisseur ; trous [{ a, l, y0, y1, vitre }]
function mur(piece, axe, [a0, a1], [c0, c1], [y0, y1], trous, plus) {
  const l = [];
  const b = (p, p0, p1, q0, q1, o) => p1 - p0 > 1e-6 && q1 - q0 > 1e-6 && l.push(axe === 'x' ? boite(p, p0, p1, q0, q1, c0, c1, o) : boite(p, c0, c1, q0, q1, p0, p1, o));
  // colonnes entre les bords des trous (deux trous peuvent être l'un au-dessus de l'autre)
  const bords = [...new Set([a0, a1, ...trous.flatMap((t) => [t.a - t.l / 2, t.a + t.l / 2])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < bords.length; i++) {
    const m = (bords[i] + bords[i + 1]) / 2;
    let y = y0;
    for (const t of trous.filter((q) => Math.abs(q.a - m) < q.l / 2).sort((p, q) => p.y0 - q.y0)) {
      b(piece, bords[i], bords[i + 1], y, t.y0, plus);
      if (t.vitre) b('fenetre', bords[i], bords[i + 1], t.y0, t.y1, { invisible: true });
      y = t.y1;
    }
    b(piece, bords[i], bords[i + 1], y, y1, plus);
  }
  return l;
}
const trousDe = (nom) => [
  ...Object.values(C.portes).filter((p) => p.mur === nom).map((p) => ({ a: p.a, l: p.l, y0: SOL, y1: SOL + p.h })),
  ...Object.values(C.fenetres).filter((f) => f.mur === nom).map((f) => ({ a: f.a, l: f.l, y0: SOL + f.allege, y1: SOL + f.allege + f.h, vitre: true })),
];

export function volumes() {
  const D = DEHORS;
  const l = [];
  const murs = { ombre: false };
  const m = C.marche;
  // sols : dalle, coin surélevé, perrons de la rue et de la cour
  l.push(boite('sol', D.x0, D.x1, 0, SOL, D.z0, D.z1));
  l.push(boite('coin', S.x0, C.mezzanine.x1, SOL, COIN, S.z0, C.mezzanine.z1));
  for (const [p, sens, z] of [[C.portes.entree, 1, D.z1], [C.portes.cour, -1, D.z0]]) {
    for (let i = 0; i < C.perron; i++) {
      // la marche du haut fait palier
      const long = 1.1 + (C.perron - 1 - i) * 0.34;
      const w = p.l / 2 + 0.45 + (C.perron - 1 - i) * 0.34;
      l.push(boite('perron', p.a - w, p.a + w, i * m.h, (i + 1) * m.h, Math.min(z, z + sens * long), Math.max(z, z + sens * long)));
    }
  }
  // murs extérieurs
  l.push(...mur('mur', 'x', [D.x0, D.x1], [S.z1, D.z1], [SOL, EGOUT], trousDe('sud'), murs));
  l.push(...mur('mur', 'x', [D.x0, D.x1], [D.z0, S.z0], [SOL, EGOUT], trousDe('nord'), murs));
  l.push(...mur('mur', 'z', [S.z0, S.z1], [D.x0, S.x0], [SOL, EGOUT], trousDe('ouest'), murs));
  l.push(...mur('mur', 'z', [S.z0, S.z1], [S.x1, D.x1], [SOL, EGOUT], trousDe('est'), murs));
  // tambour d'entrée : deux joues et un plafond bas
  const E = C.entree;
  const [ex0, ex1, ez] = [E.x - E.l / 2, E.x + E.l / 2, S.z1 - E.p];
  l.push(boite('cloison', ex0 - C.cloison, ex0, SOL, SOL + E.h, ez, S.z1));
  l.push(boite('cloison', ex1, ex1 + C.cloison, SOL, SOL + E.h, ez, S.z1));
  l.push(boite('plafond', ex0 - C.cloison, ex1 + C.cloison, SOL + E.h, SOL + E.h + 0.2, ez, S.z1));
  // arrière-salle : deux cloisons et son plafond
  const A = C.arriere;
  const c = C.cloison;
  l.push(...mur('cloison', 'z', [S.z0, A.z1 + c], [A.x0 - c, A.x0], [SOL, SOL + A.h], trousDe('cloisonOuest')));
  l.push(...mur('cloison', 'x', [A.x0, S.x1], [A.z1, A.z1 + c], [SOL, SOL + A.h], trousDe('cloisonSud')));
  l.push(boite('plafond', A.x0 - c, S.x1, SOL + A.h, SOL + A.h + 0.2, S.z0, A.z1 + c));
  // mezzanine : dalle, solives, poutres de rive
  const M = C.mezzanine;
  const sous = MEZZ - M.dalle;
  l.push(boite('mezzanine', S.x0, M.x1, sous, MEZZ, S.z0, M.z1));
  for (let i = 1; i < 6; i++) {
    const z = S.z0 + ((M.z1 - S.z0) * i) / 6;
    l.push(boite('solive', S.x0, M.x1 - 0.24, sous - 0.14, sous, z - 0.07, z + 0.07, { fin: true }));
  }
  l.push(boite('poutre', M.x1 - 0.24, M.x1, sous - 0.26, sous, S.z0, M.z1, { fin: true }));
  l.push(boite('poutre', ESCALIER.x1, M.x1 - 0.24, sous - 0.26, sous, M.z1 - 0.24, M.z1, { fin: true }));
  // escalier plein
  const Q = ESCALIER;
  for (let i = 1; i <= Q.n; i++) l.push(boite('escalier', Q.x0, Q.x1, SOL, SOL + i * m.h, Q.pied - i * m.giron, Q.pied - (i - 1) * m.giron));
  // poteaux : jusqu'à l'entrait des deux fermes (la file du fond part du coin bas, ou de l'angle des cloisons)
  const p = C.poteau / 2;
  for (const x of C.axes.x) for (const z of C.axes.z) l.push(boite('poteau', x - p, x + p, SOL, EGOUT - 0.3, z - p, z + p, { fin: true }));
  l.push(boite('poteau', C.axes.x[0] - p, C.axes.x[0] + p, COIN, sous - 0.26, (S.z0 + M.z1) / 2 - p, (S.z0 + M.z1) / 2 + p, { fin: true }));
  // charpente : entraits, poinçons, faîtière et pannes (les arbalétriers sont en biais : pieces inclinées)
  const haut = { fin: true, ombre: false }; // ses ombres raieraient tout le sol
  for (const x of C.axes.x) {
    l.push(boite('charpente', x - 0.13, x + 0.13, EGOUT - 0.3, EGOUT, S.z0, S.z1, haut));
    l.push(boite('charpente', x - 0.1, x + 0.1, EGOUT, sousToit(ZF) - 0.3, ZF - 0.1, ZF + 0.1, haut));
  }
  l.push(boite('charpente', S.x0, S.x1, sousToit(ZF) - 0.3, sousToit(ZF) - 0.05, ZF - 0.1, ZF + 0.1, haut));
  // garde-corps : lisses et poteaux dessinés (decor) ; un panneau invisible arrête le joueur
  l.push(...gardeCorps());
  return l;
}

// Garde-corps de la mezzanine et du côté ouvert de l'escalier
function gardeCorps() {
  const l = [];
  const M = C.mezzanine;
  const h = M.gardeCorps;
  const e = 0.035;
  const trait = { decor: true, fin: true };
  const plein = { invisible: true, fin: true };
  const xr = M.x1 - 0.12;
  const zr = M.z1 - 0.12;
  const xe = ESCALIER.x1 - 0.06; // rive de l'escalier
  const pot = (x, z, y) => l.push(boite('garde-corps', x - e, x + e, y, y + h, z - e, z + e, trait));
  for (const k of [0.5, 1]) {
    const y = MEZZ + h * k;
    l.push(boite('garde-corps', xr - e, xr + e, y - 0.06, y, S.z0, zr, trait));
    l.push(boite('garde-corps', xe, xr, y - 0.06, y, zr - e, zr + e, trait));
  }
  const nz = 4;
  for (let i = 0; i <= nz; i++) pot(xr, S.z0 + 0.1 + ((zr - S.z0 - 0.1) * i) / nz, MEZZ);
  for (let i = 1; i < 3; i++) pot(xe + ((xr - xe) * i) / 3, zr, MEZZ);
  l.push(boite('garde-corps', xr - 0.05, xr + 0.05, MEZZ, MEZZ + h, S.z0, zr + 0.05, plein));
  l.push(boite('garde-corps', xe - 0.05, xr, MEZZ, MEZZ + h, zr - 0.05, zr + 0.05, plein));
  for (let i = 1; i <= ESCALIER.n; i++) {
    const z1 = ESCALIER.pied - (i - 1) * C.marche.giron;
    const y = SOL + i * C.marche.h;
    if (i % 4 === 1) pot(xe, z1 - C.marche.giron / 2, y);
    l.push(boite('garde-corps', xe - 0.05, xe + 0.05, y, y + h, z1 - C.marche.giron, z1, plein));
  }
  pot(xe, zr, MEZZ);
  return l;
}

// Pièces en biais, dans le plan (y, z) : { x0, x1, a: [y, z], b: [y, z], e } ; e : épaisseur vers le haut
export function inclines() {
  const l = [];
  const D = DEHORS;
  const bas = (z) => sousToit(z);
  for (const s of [-1, 1]) {
    const zb = s > 0 ? D.z1 + C.debord : D.z0 - C.debord;
    l.push({ piece: 'toit', x0: D.x0 - C.debord, x1: D.x1 + C.debord, a: [bas(ZF), ZF], b: [bas(zb), zb], e: C.toit, ombre: false });
    const ze = s > 0 ? S.z1 : S.z0;
    for (const x of C.axes.x) l.push({ piece: 'charpente', x0: x - 0.11, x1: x + 0.11, a: [bas(ZF) - 0.45, ZF], b: [bas(ze) - 0.45, ze], e: 0.24, ombre: false });
    // panne à mi-pente
    const zp = ZF + s * (DEMI / 4);
    l.push({ piece: 'charpente', x0: S.x0, x1: S.x1, a: [bas(zp - 0.1 * s) - 0.21, zp - 0.1 * s], b: [bas(zp + 0.1 * s) - 0.21, zp + 0.1 * s], e: 0.2, ombre: false });
  }
  // main courante de l'escalier : elle suit le nez des marches
  const E = ESCALIER;
  const xe = E.x1 - 0.06;
  for (const k of [0.5, 1]) {
    const y = C.mezzanine.gardeCorps * k - 0.06;
    l.push({ piece: 'garde-corps', x0: xe - 0.035, x1: xe + 0.035, a: [SOL + C.marche.h + y, E.pied - 0.1], b: [MEZZ + y, E.tete - 0.12], e: 0.06 });
  }
  return l;
}

// Pignons au-dessus de l'égout (triangles) : x0..x1, base et pointe
export const pignons = () => [[DEHORS.x0, S.x0], [S.x1, DEHORS.x1]].map(([x0, x1]) => ({ x0, x1, zb0: DEHORS.z0, zb1: DEHORS.z1, y0: EGOUT, ym: sousToit(ZF), yb: Math.max(EGOUT, sousToit(DEHORS.z1)), zm: ZF }));

// Pièces du plan : pour les noms, les surfaces et la visite (tests)
const M = C.mezzanine;
export const PIECES = {
  entree: { nom: 'Entrée', x0: C.entree.x - C.entree.l / 2, x1: C.entree.x + C.entree.l / 2, z0: S.z1 - C.entree.p, z1: S.z1, y: SOL, plafond: C.entree.h },
  salle: { nom: 'Grande salle', x0: M.x1, x1: C.arriere.x0 - C.cloison, z0: S.z0, z1: S.z1 - C.entree.p, y: SOL, plafond: C.faitage },
  comptoir: { nom: 'Zone du futur comptoir', x0: C.axes.x[1], x1: S.x1, z0: C.arriere.z1 + C.cloison, z1: S.z1, y: SOL, plafond: C.egout },
  coin: { nom: 'Coin bas', x0: S.x0, x1: M.x1, z0: S.z0, z1: M.z1, y: COIN, plafond: MEZZ - M.dalle - COIN },
  mezzanine: { nom: 'Mezzanine', x0: S.x0, x1: M.x1, z0: S.z0, z1: M.z1, y: MEZZ, plafond: EGOUT - MEZZ },
  arriere: { nom: 'Arrière-salle', x0: C.arriere.x0, x1: S.x1, z0: S.z0, z1: C.arriere.z1, y: SOL, plafond: C.arriere.h },
};
// le joueur arrive dans la rue, face à la porte
export const DEPART = { x: C.portes.entree.a, z: DEHORS.z1 + 5, cap: Math.PI };
// deux habitants en discussion dans la rue, à droite du perron (discussion.js) : place (m), rayon qui arrête le joueur,
// ouvert : part du corps tournée vers la rue (rad), main : bras qui parle le plus
export const PLACES = [
  { nom: 'Guilhem', x: 2.15, z: 8.2, r: 0.4, ouvert: 0.3, main: 1 },
  { nom: 'Barnabé', x: 3.45, z: 8.3, r: 0.4, ouvert: 0.3, main: -1 },
];
// partie d'échecs dans le coin bas, contre la fenêtre (echecs.js, demande de l'utilisateur du 24/12/2026) : centre de la
// table, demi-côté et hauteur du plateau, recul et hauteur des assises de part et d'autre (le long de z)
export const ECHECS = { x: -6.75, z: -2.9, y: COIN, table: 0.36, plateau: 0.72, recul: 0.66, assise: 0.44 };
// ce qui arrête le joueur : la table et chaque joueur assis ; la caméra voit au travers
export function volumesEchecs() {
  const E = ECHECS;
  const h = E.y + 1.3;
  const b = (z0, z1, w) => boite('echecs', E.x - w, E.x + w, E.y, h, z0, z1, { fin: true });
  return [
    b(E.z - E.table, E.z + E.table, E.table),
    b(E.z - E.recul - 0.24, E.z - E.table, 0.26),
    b(E.z + E.table, E.z + E.recul + 0.24, 0.26),
  ];
}
