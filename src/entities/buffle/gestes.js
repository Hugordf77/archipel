// Techniques du buffle, sans THREE : chaque fiche dit ce que fait le corps (cles), quand et par quoi il blesse, ce que le
// joueur peut y répondre et ce qui peut suivre. combat/courbes.js relie les clés sans s'y arrêter ; cerveau.js choisit ;
// Buffle.js en tire les angles. Tableau lisible et règles d'équité : docs/combat-buffle.md. Repère du buffle : +Z devant, +X à
// sa gauche, m.
//
// ang : direction du poing autour de lui (0 devant, + vers sa gauche) ; r : distance à l'axe ; h : hauteur
// dy, dp : cap et montée de la hampe ; er : tranchant autour d'elle (0 en haut, π/2 vers sa gauche, π en bas)
// deux : part de la main gauche sur la hampe ; ga : part de la main gauche menée ailleurs, en (gang, gr, gh)
// penche, vrille (+ vers sa gauche), roule : buste ; accroupi (m) ; genou : à genoux (0 à 1) ; tete : tangage
// traine : le fer laboure le sol (0 à 1), dp est alors réglé sur le relief
// gl (m) : la hampe glisse dans la main, le fer se rapproche (0 : tenue au bout) ; il manie alors sa hache comme un bâton
// kd, kg : part de la jambe droite, gauche, lancée par le geste ; sa cheville va en (kdx, kdh, kdz)
// avance, derive (m/s, + vers sa gauche), tourne (rad/s) : ce que le geste fait faire aux pieds
const PI = Math.PI;
export const TENUE = {
  ang: -1.45, r: 0.8, h: 1.38, dy: 0.76, dp: -0.3, er: 0, deux: 0, ga: 0, gang: 0.9, gr: 0.75, gh: 1.5,
  penche: 0.04, vrille: 0, roule: 0, accroupi: 0.02, genou: 0, tete: 0, traine: 0, avance: 0, derive: 0, tourne: 0,
  gl: 0, kd: 0, kdx: -0.3, kdh: 0.7, kdz: 0.6, kg: 0, kgx: 0.3, kgh: 0.7, kgz: 0.6,
};
// la hache traîne derrière lui, le fer dans la terre : en course, et quand il vient à toi sans se presser
export const TRAINE = { ...TENUE, ang: -1.95, r: 0.86, h: 1.36, dy: -2.55, dp: -0.6, er: PI - 0.2, traine: 1 };
// sûr de lui : le buste droit, le menton haut, il ne se protège même pas
export const FIER = { ...TRAINE, ang: -1.8, r: 0.92, h: 1.3, dy: -2.15, penche: -0.07, vrille: -0.16, roule: 0.03, accroupi: 0, tete: -0.13 };
const LEVEE = { ...TRAINE, traine: 0, h: 1.42, dp: -0.12, er: 0.2 };
// face à sa proie : de profil, genoux souples, le fer bas devant lui ; il occupe l'espace
export const MENACE = { ...TENUE, ang: -1.2, r: 0.78, h: 1.44, dy: 0.42, dp: -0.2, penche: 0.12, vrille: -0.22, accroupi: 0.1, tete: 0.06 };

// Ce que suivent les courbes. Le mouvement part des pieds : le bassin passe ses clés avant le torse, le torse avant les
// épaules, et le fer arrive après le poing (decale, s).
export const CANAUX = {
  ang: { tour: true, vMax: 9 }, r: { vMax: 4 }, h: { vMax: 8 },
  dy: { tour: true, vMax: 13, decale: 0.025 }, dp: { vMax: 11, decale: 0.025 }, er: { tour: true, vMax: 12 },
  deux: { vMax: 6 }, ga: { vMax: 6 }, gang: { vMax: 9 }, gr: { vMax: 4 }, gh: { vMax: 8 },
  pencheB: { de: 'penche', decale: -0.06, vMax: 4 }, pencheT: { de: 'penche', decale: -0.03, vMax: 4 }, pencheP: { de: 'penche', vMax: 4 },
  vrilleB: { de: 'vrille', decale: -0.08, vMax: 6 }, vrilleT: { de: 'vrille', decale: -0.04, vMax: 6 }, vrilleP: { de: 'vrille', vMax: 6 },
  roule: { decale: -0.03, vMax: 4 }, accroupi: { decale: -0.07, vMax: 3 }, genou: { vMax: 4 }, tete: { decale: 0.05, vMax: 6 }, traine: { vMax: 7 },
  gl: { vMax: 14 }, kd: { vMax: 14 }, kdx: { vMax: 14 }, kdh: { vMax: 14 }, kdz: { vMax: 20 }, kg: { vMax: 14 }, kgx: { vMax: 14 }, kgh: { vMax: 14 }, kgz: { vMax: 20 },
  avance: { decale: -0.04, vMax: 40 }, derive: { vMax: 40 }, tourne: { vMax: 60 },
};
export const NOMS = Object.keys(CANAUX);
// pose écrite → pose suivie (un canal par partie du buste)
export const enCanaux = (p, out = {}) => {
  for (const n of NOMS) out[n] = p[CANAUX[n].de || n];
  return out;
};

const D = PI / 2; // tranchant vers sa gauche : coups qui vont de sa droite à sa gauche
const G = -PI / 2;
const p = (o) => ({ ...TENUE, vrille: 0, penche: 0, accroupi: 0, ...o });

/**
 * portee [m, m] : il l'ouvre à cette distance ; cote : angle max vers la proie (rad), ou dos : elle est derrière lui
 * poids, delai (s), phase : choix (cerveau.js) ; souffle : ce qu'elle lui coûte (sur 100)
 * actif [s, s] : ça blesse ; par : lame, talon (de la hampe), epaule, tete, main ; vise (s) : après, il ne corrige plus
 * juste (m) : distance à laquelle le coup tombe le mieux ; allonge [×, ×] : de combien son pas s'y ajuste
 * degats en demi-cœurs ; vol, envol (m/s), sens (+ vers sa gauche) : projection ; lourd : il reste longtemps au sol
 * garde : 'arrete' (bouclier tenu face à lui), 'ecrase' (passe, moitié moins fort), 'ignore'
 * a (s) : là, il peut enchaîner ; suites : { nom, poids, phase, vite } ; aFeinte, feintes : l'élan est retenu, un autre coup part
 * tenu (s) : instant où l'élan peut être retenu plus longtemps (coup retardé) ; tenace : les petits coups ne le dérangent pas
 * pirouette : le corps fait d'abord ce nombre de tours sur lui-même (par sa gauche) et finit face à sa proie
 * salto [s, s, tours] : en l'air, tout le corps bascule (+ vers l'avant) ; sillage [s, s] : le fer laisse déjà son feu, sans blesser
 * vrilleAir : tours autour de sa propre taille pendant le salto ; biais (rad) : axe du salto, 0 devant, π/2 sur le côté
 * couche (rad), toupie (tours) : en l'air il se couche et tourne à plat ; tendu : jambes allongées
 * jongle [s, s, tours, m] : la hache quitte sa main, tourne sur elle-même et y revient
 * moulins [[s, s, tours, plan]] : la hache tournoie dans sa main ; plan : cote (roue le long du corps), face (hélice devant lui),
 *   haut (au-dessus de la tête) ; orbite [s, s, tours] : elle fait le tour de sa taille, sans les mains
 * plante [s, s] : le fer dans la terre, il tourne une fois autour de la hampe ; passe (m) : il saute par-dessus et retombe là, derrière
 * arriere : il frappe dans son dos ; lance [lâche, rattrape] : la hache part et revient ; tirs [{ t, forme… }] : tirs.js
 * libre (s) : au-delà, les pieds marchent d'eux-mêmes
 * saute [s, s], saut (m) : il quitte le sol ; onde (s) : onde au sol ; pas : appuis { c, t: [départ, pose], x, z } au sol, où sera le corps
 */
export const TECHNIQUES = {
  // 1. Fauche : large, de sa droite à sa gauche. Ouvre la plupart des enchaînements
  fauche: {
    portee: [1.9, 4.2], cote: 0.6, poids: 10, delai: 0, souffle: 16, tenu: 0.7,
    actif: [0.82, 1.08], par: 'lame', vise: 0.7, juste: 2.7, allonge: [0.2, 1.9], degats: 3, vol: 7, envol: 5, sens: 0.8, garde: 'arrete', siffle: 0.78,
    moulins: [[0.06, 0.5, -1, 'cote']],
    a: 1.22, suites: [{ nom: 'moulin', poids: 7 }, { nom: 'tornade', poids: 7 }, { nom: 'couronne', poids: 5, pres: 2.4 }, { nom: 'revers', poids: 10 }, { nom: 'moulinet', poids: 5, vite: 0.85 }, { nom: 'epaule', poids: 3, pres: 1.9 }, { nom: 'fend', poids: 5, vite: 0.72 }, { nom: 'papillon', poids: 5 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    aFeinte: 0.66, feintes: [{ nom: 'fend', poids: 6, vite: 0.8 }, { nom: 'epaule', poids: 4 }],
    pas: [{ c: 'D', t: [0.06, 0.4], x: -0.6, z: -0.32 }, { c: 'G', t: [0.58, 0.88], x: 0.36, z: 0.5 }, { c: 'D', t: [0.96, 1.26], x: -0.5, z: 0.1 }],
    cles: [
      [0, null],
      [0.46, p({ ang: -2.0, r: 0.72, h: 1.82, dy: -2.3, dp: 0.16, er: D, vrille: -0.75, roule: 0.08, accroupi: 0.1, avance: -0.25 })],
      [0.72, p({ ang: -2.12, r: 0.7, h: 1.88, dy: -2.55, dp: 0.2, er: D, penche: -0.04, vrille: -0.95, roule: 0.12, accroupi: 0.18, tete: 0.05 })],
      [0.94, p({ ang: -0.42, r: 0.82, h: 1.5, dy: -0.05, dp: -0.2, er: D, penche: 0.34, vrille: 0.05, roule: -0.08, accroupi: 0.22, tete: 0.05, avance: 3.2 }), 1.6],
      [1.12, p({ ang: 0.42, r: 0.7, h: 1.56, dy: 1.6, dp: -0.02, er: D, penche: 0.24, vrille: 0.72, roule: -0.1, accroupi: 0.18, avance: 0.9 }), 1.1],
      [1.36, p({ ang: 0.6, r: 0.62, h: 1.64, dy: 2.1, dp: 0.1, er: D, penche: 0.14, vrille: 0.92, roule: -0.05, accroupi: 0.14 })],
      [2.15, null],
    ],
  },
  // 2. Revers : la lame revient par où elle est passée
  revers: {
    portee: [1.5, 4.4], cote: 1.2, souffle: 14, tenu: 0.28,
    actif: [0.46, 0.72], par: 'lame', vise: 0.34, juste: 2.8, allonge: [0.2, 2], degats: 2, vol: 6.5, envol: 4.5, sens: -0.8, garde: 'arrete', siffle: 0.42,
    a: 0.86, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'estoc', poids: 8 }, { nom: 'sabot', poids: 7, pres: 2.2 }, { nom: 'moulin', poids: 5 }, { nom: 'fauche', poids: 6, vite: 0.72 }, { nom: 'fend', poids: 6, vite: 0.7 }, { nom: 'moulinet', poids: 5, vite: 0.85 }, { nom: 'manche', poids: 4, pres: 1.9 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.2, 0.5], x: -0.36, z: 0.5 }, { c: 'G', t: [0.58, 0.88], x: 0.5, z: 0.1 }],
    cles: [
      [0, null],
      [0.3, p({ ang: 0.72, r: 0.6, h: 1.76, dy: 2.45, dp: 0.18, er: G, penche: 0.04, vrille: 1.08, roule: -0.1, accroupi: 0.18 })],
      [0.56, p({ ang: -0.5, r: 0.84, h: 1.5, dy: 0.1, dp: -0.2, er: G, penche: 0.32, vrille: 0.05, roule: 0.06, accroupi: 0.22, tete: 0.05, avance: 3.1 }), 1.5],
      [0.76, p({ ang: -1.45, r: 0.86, h: 1.58, dy: -1.45, dp: 0, er: G, penche: 0.18, vrille: -0.62, roule: 0.1, accroupi: 0.16, avance: 0.6 }), 1.1],
      [1.0, p({ ang: -1.78, r: 0.8, h: 1.66, dy: -2.05, dp: 0.1, er: G, penche: 0.08, vrille: -0.86, accroupi: 0.12 })],
      [1.85, null],
    ],
  },
  // 3. Fend : à deux mains, du ciel au sol ; le fer y reste planté
  fend: {
    portee: [1.6, 3.7], cote: 0.45, poids: 8, delai: 3, souffle: 20, tenu: 0.86, tenace: true,
    actif: [0.98, 1.2], par: 'lame', vise: 0.88, juste: 2.75, allonge: [0, 1.7], degats: 4, vol: 5, envol: 8, sens: 0, lourd: true, garde: 'ecrase', siffle: 0.96, sol: 1.15,
    a: 1.55, suites: [{ nom: 'arrache', poids: 9 }, { nom: 'perche', poids: 6 }, { nom: 'cornes', poids: 4, pres: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    aFeinte: 0.84, feintes: [{ nom: 'cornes', poids: 6, pres: 2.2 }, { nom: 'moulinet', poids: 5, phase: 2 }],
    pas: [{ c: 'D', t: [0.1, 0.42], x: -0.52, z: -0.3 }, { c: 'G', t: [0.78, 1.08], x: 0.4, z: 0.55 }],
    cles: [
      [0, null],
      [0.42, p({ ang: -0.62, r: 0.5, h: 2.05, dy: 0.1, dp: 1.15, er: PI, deux: 0.75, penche: -0.06, vrille: -0.2, accroupi: 0.14, tete: -0.05, avance: -0.2 })],
      [0.72, p({ ang: -0.4, r: 0.3, h: 2.66, dy: 0, dp: 2.2, er: PI, deux: 1, penche: -0.22, accroupi: 0.02, tete: -0.02, avance: 0.4 })],
      [0.9, p({ ang: -0.4, r: 0.27, h: 2.72, dy: 0, dp: 2.45, er: PI, deux: 1, penche: -0.3, accroupi: 0.04, tete: 0.05, avance: 1.2 })],
      [1.15, p({ ang: -0.14, r: 0.86, h: 1.16, dy: 0, dp: -0.42, er: PI, deux: 1, penche: 0.72, accroupi: 0.34, tete: -0.3, avance: 1.6 }), 'choc'],
      [1.3, p({ ang: -0.14, r: 0.85, h: 1.12, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.68, accroupi: 0.38, tete: -0.25 })],
      [1.95, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.6, accroupi: 0.34, tete: -0.35 })],
      [2.8, null],
    ],
  },
  // 4. Arrache : il extirpe le fer du sol, vers le haut, sur celui qui s'est approché trop vite
  arrache: {
    portee: [0, 3.8], cote: 0.7, souffle: 14, tenace: true,
    actif: [0.5, 0.74], par: 'lame', vise: 0.4, juste: 2.4, allonge: [0, 1.6], degats: 3, vol: 4, envol: 9, sens: -0.15, garde: 'arrete', siffle: 0.46, sol: 0.42,
    a: 1.0, suites: [{ nom: 'couronne', poids: 6, pres: 2.6 }, { nom: 'tornade', poids: 6 }, { nom: 'vrillon', poids: 7 }, { nom: 'fend', poids: 5, vite: 0.62 }, { nom: 'fauche', poids: 5, vite: 0.8 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.36, 0.64], x: -0.4, z: 0.4 }],
    cles: [
      [0, null],
      [0.34, p({ ang: -0.16, r: 0.72, h: 0.98, dy: 0.02, dp: -0.4, er: 0, deux: 1, penche: 0.8, vrille: -0.12, accroupi: 0.46, tete: -0.45, avance: -0.2 })],
      [0.6, p({ ang: -0.3, r: 0.86, h: 1.66, dy: 0, dp: 0.42, er: 0, deux: 1, penche: 0.24, accroupi: 0.1, avance: 2.2 }), 1.6],
      [0.78, p({ ang: -0.42, r: 0.5, h: 2.46, dy: 0, dp: 1.7, er: 0, deux: 1, penche: -0.14, accroupi: 0, tete: -0.1, avance: 0.5 })],
      [1.02, p({ ang: -0.45, r: 0.36, h: 2.56, dy: 0, dp: 2.0, er: 0, deux: 0.9, penche: -0.22, accroupi: 0.04 })],
      [1.9, null],
    ],
  },
  // 5. Moulinet : il se love, puis tout son corps tourne sur lui-même, la hache portée haut derrière lui ; elle passe au-dessus de
  // sa proie, prend tout l'élan du tour et redescend faucher plus loin que tout le reste. Pressé, il repart pour un second tour
  moulinet: {
    portee: [2.2, 5.6], cote: 0.7, poids: 9, delai: 6, souffle: 22, tenace: true,
    actif: [1.34, 1.64], par: 'lame', vise: 1.18, juste: 2.9, allonge: [0.2, 1.8], degats: 4, vol: 10, envol: 6, sens: 0.8, lourd: true, garde: 'ecrase', siffle: 1.24, pirouette: 1, sillage: [0.62, 1.34],
    a: 1.8, suites: [{ nom: 'estoc', poids: 6 }, { nom: 'tornade', poids: 6 }, { nom: 'papillon', poids: 5 }, { nom: 'rase', poids: 5 }, { nom: 'revers', poids: 6 }, { nom: 'moulinet', poids: 6, phase: 2, vite: 0.85 }, { nom: 'fend', poids: 4, vite: 0.8 }, { nom: 'epaule', poids: 3 }, { nom: 'volteD', poids: 6, dos: true }],
    pas: [
      { c: 'D', t: [0.1, 0.32], x: -0.55, z: -0.25 }, { c: 'D', t: [0.46, 0.66], x: -0.46, z: 0.3 }, { c: 'G', t: [0.62, 0.82], x: 0.46, z: -0.28 },
      { c: 'D', t: [0.8, 0.99], x: -0.46, z: 0.3 }, { c: 'G', t: [0.96, 1.14], x: 0.46, z: -0.25 }, { c: 'D', t: [1.12, 1.29], x: -0.5, z: 0.1 },
      { c: 'G', t: [1.27, 1.45], x: 0.42, z: 0.45 }, { c: 'D', t: [1.5, 1.78], x: -0.5, z: 0.1 },
    ],
    cles: [
      [0, null],
      [0.32, p({ ang: -1.8, r: 0.76, h: 1.86, dy: -2.35, dp: 0.1, er: D, penche: 0.16, vrille: -0.85, roule: 0.1, accroupi: 0.34, tete: 0.1, avance: -0.3, tourne: -1.6 })],
      [0.6, p({ ang: -1.7, r: 0.86, h: 2.2, dy: -2.2, dp: 0.14, er: D, penche: 0.04, vrille: -0.7, roule: 0.16, accroupi: 0.16, tete: 0.05, avance: 1, tourne: 5 })],
      [0.9, p({ ang: -1.68, r: 0.88, h: 2.26, dy: -2.15, dp: 0.14, er: D, penche: 0.06, vrille: -0.7, roule: 0.2, accroupi: 0.12, tete: 0.05, avance: 2, tourne: 9 })],
      [1.2, p({ ang: -2.0, r: 0.78, h: 2.02, dy: -2.45, dp: 0.16, er: D, penche: 0.08, vrille: -0.95, roule: 0.14, accroupi: 0.24, avance: 2.4, tourne: 9 })],
      [1.47, p({ ang: -0.42, r: 0.88, h: 1.42, dy: 0, dp: -0.2, er: D, penche: 0.42, vrille: 0.05, roule: -0.1, accroupi: 0.32, avance: 3.6, tourne: 4.2 }), 1.6],
      [1.68, p({ ang: 0.45, r: 0.7, h: 1.52, dy: 1.7, dp: 0, er: D, penche: 0.28, vrille: 0.8, accroupi: 0.22, avance: 1, tourne: 0.2 }), 1.1],
      [1.96, p({ ang: 0.62, r: 0.62, h: 1.62, dy: 2.25, dp: 0.08, er: D, penche: 0.2, vrille: 0.98, accroupi: 0.16 })],
      [3.0, null],
    ],
  },
  // 6. Coup de manche : bref ; il chasse celui qui se colle ou qui attend
  manche: {
    portee: [0, 2.0], cote: 0.8, poids: 7, delai: 2.5, souffle: 8,
    actif: [0.5, 0.66], par: 'talon', vise: 0.42, juste: 1.5, allonge: [0.3, 2.2], degats: 1, vol: 3.6, envol: 3.2, sens: 0, garde: 'arrete', siffle: 0.44,
    a: 0.84, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'sabot', poids: 8, pres: 2.2 }, { nom: 'couronne', poids: 5, pres: 2.4 }, { nom: 'fauche', poids: 6, vite: 0.8 }, { nom: 'epaule', poids: 3, phase: 2 }, { nom: 'recul', poids: 2 }, { nom: 'rebours', poids: 4 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.3, 0.54], x: -0.34, z: 0.42 }],
    cles: [
      [0, null],
      [0.34, p({ ang: -1.75, r: 0.7, h: 1.62, dy: -2.6, dp: 0.24, er: 0, penche: 0.02, vrille: -0.62, accroupi: 0.16, avance: -0.2 })],
      [0.55, p({ ang: -0.35, r: 0.96, h: 1.5, dy: -2.95, dp: 0.42, er: 0, penche: 0.36, vrille: 0.42, accroupi: 0.16, avance: 3.4 }), 1.5],
      [0.7, p({ ang: -0.2, r: 0.98, h: 1.5, dy: -3.0, dp: 0.44, er: 0, penche: 0.38, vrille: 0.55, accroupi: 0.18, avance: 0.6 })],
      [1.6, null],
    ],
  },
  // 7. Épaule : tout son poids, sur trois pas
  epaule: {
    portee: [0.8, 3.4], cote: 0.6, poids: 6, delai: 5, souffle: 14, tenace: true,
    actif: [0.54, 0.84], par: 'epaule', vise: 0.46, juste: 1.0, allonge: [0.4, 1.5], degats: 2, vol: 7.5, envol: 3.6, sens: 0.2, garde: 'arrete', siffle: 0.5,
    a: 1.12, suites: [{ nom: 'voltige', poids: 6 }, { nom: 'sabot', poids: 5, pres: 2.2 }, { nom: 'fauche', poids: 5, vite: 0.85 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'manche', poids: 3, pres: 1.9 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.08, 0.34], x: -0.42, z: -0.4 }, { c: 'G', t: [0.44, 0.68], x: 0.3, z: 0.6 }, { c: 'D', t: [0.7, 0.98], x: -0.42, z: 0.15 }],
    cles: [
      [0, null],
      [0.42, p({ ...TRAINE, penche: 0.12, vrille: -0.3, roule: 0.1, accroupi: 0.32, tete: 0.25, ga: 1, gang: 0.55, gr: 0.42, gh: 1.5, avance: -0.7 })],
      [0.64, p({ ...TRAINE, penche: 0.5, vrille: -0.92, roule: 0.18, accroupi: 0.24, tete: 0.1, ga: 1, gang: 0.3, gr: 0.4, gh: 1.45, avance: 7.5 }), 1.5],
      [0.82, p({ ...TRAINE, penche: 0.46, vrille: -0.8, roule: 0.14, accroupi: 0.2, tete: 0, ga: 0.8, gang: 0.4, gr: 0.45, gh: 1.4, avance: 2.6 })],
      [1.12, p({ ...TRAINE, penche: 0.26, vrille: -0.5, accroupi: 0.16, avance: 0.2 })],
      [1.95, null],
    ],
  },
  // 8. Cornes : il plonge la tête, puis la relève d'un coup
  cornes: {
    portee: [0, 2.0], cote: 0.7, poids: 5, delai: 6, souffle: 12, tenu: 0.6,
    actif: [0.72, 0.94], par: 'tete', vise: 0.62, juste: 1.45, allonge: [0.2, 2.4], degats: 2, vol: 3, envol: 9, sens: 0, garde: 'ecrase', siffle: 0.68,
    a: 1.2, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'fend', poids: 4, vite: 0.75 }, { nom: 'fauche', poids: 5, vite: 0.85 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'G', t: [0.56, 0.82], x: 0.38, z: 0.42 }],
    cles: [
      [0, null],
      [0.46, p({ penche: 0.8, tete: 0.55, accroupi: 0.4, ang: -1.8, r: 0.84, h: 1.3, dy: -0.6, dp: -0.2, avance: -0.3 })],
      [0.74, p({ penche: 1.12, tete: 0.6, accroupi: 0.52, ang: -1.9, r: 0.84, h: 1.26, dy: -0.8, dp: -0.2, avance: 1.8 })],
      [0.92, p({ penche: 0.4, tete: -0.5, accroupi: 0.1, ang: -1.75, r: 0.86, h: 1.5, dy: -0.5, dp: 0, avance: 3 }), 1.4],
      [1.1, p({ penche: -0.22, tete: -0.85, accroupi: 0, ang: -1.7, r: 0.86, h: 1.6, dy: -0.3, dp: 0.05, avance: 0.3 })],
      [1.95, null],
    ],
  },
  // 9. Volte : on tourne dans son dos ? Le fer y arrive avec lui. Vers sa gauche ou, `miroir`, vers sa droite
  volte: {
    portee: [0, 3.4], dos: 1.5, poids: 11, delai: 3.5, souffle: 16, miroir: 'volteD', tenace: true,
    actif: [0.62, 0.92], par: 'lame', vise: 0.5, juste: 2.6, allonge: [0, 1], degats: 3, vol: 7, envol: 5, sens: 0.8, garde: 'arrete', siffle: 0.56, tour: 2.75,
    a: 1.1, suites: [{ nom: 'revers', poids: 6 }, { nom: 'fend', poids: 4, vite: 0.75 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'volteD', poids: 6, dos: true }],
    pas: [{ c: 'G', t: [0.3, 0.62], x: 0.46, z: 0.1 }, { c: 'D', t: [0.6, 0.94], x: -0.48, z: 0.12 }],
    cles: [
      [0, null],
      [0.42, p({ ang: -1.9, r: 0.74, h: 1.7, dy: -2.2, dp: 0.02, er: D, penche: 0.14, vrille: -0.75, accroupi: 0.28, tete: 0.05, tourne: 0.4 })],
      [0.7, p({ ang: -0.7, r: 0.84, h: 1.45, dy: -0.5, dp: -0.2, er: D, penche: 0.3, vrille: 0.1, roule: -0.1, accroupi: 0.3, tourne: 10 }), 1.3],
      [0.94, p({ ang: 0.42, r: 0.72, h: 1.55, dy: 1.55, dp: 0, er: D, penche: 0.22, vrille: 0.72, accroupi: 0.2, tourne: 0.8 }), 1.1],
      [1.16, p({ ang: 0.58, r: 0.64, h: 1.62, dy: 2.0, dp: 0.06, er: D, penche: 0.14, vrille: 0.88, accroupi: 0.15 })],
      [2.0, null],
    ],
  },
  volteD: {
    portee: [0, 3.4], dos: 1.5, poids: 0, delai: 3.5, souffle: 16, alias: 'volte', tenace: true,
    actif: [0.62, 0.92], par: 'lame', vise: 0.5, juste: 2.6, allonge: [0, 1], degats: 3, vol: 7, envol: 5, sens: -0.8, garde: 'arrete', siffle: 0.56, tour: -2.75,
    a: 1.1, suites: [{ nom: 'fauche', poids: 6, vite: 0.72 }, { nom: 'fend', poids: 4, vite: 0.75 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.3, 0.62], x: -0.46, z: 0.1 }, { c: 'G', t: [0.6, 0.94], x: 0.48, z: 0.12 }],
    cles: [
      [0, null],
      [0.42, p({ ang: 0.68, r: 0.6, h: 1.66, dy: 2.35, dp: 0.04, er: G, penche: 0.16, vrille: 0.95, accroupi: 0.28, tourne: -0.4 })],
      [0.7, p({ ang: -0.35, r: 0.82, h: 1.45, dy: 0.5, dp: -0.2, er: G, penche: 0.3, vrille: 0.2, roule: 0.08, accroupi: 0.3, tourne: -10 }), 1.3],
      [0.94, p({ ang: -1.4, r: 0.86, h: 1.55, dy: -1.35, dp: 0, er: G, penche: 0.2, vrille: -0.55, accroupi: 0.2, tourne: -0.8 }), 1.1],
      [1.16, p({ ang: -1.75, r: 0.8, h: 1.62, dy: -1.95, dp: 0.06, er: G, penche: 0.12, vrille: -0.8, accroupi: 0.15 })],
      [2.0, null],
    ],
  },
  // 10. Bond : il s'arrache du sol et retombe, le fer devant
  bond: {
    portee: [4.4, 9], cote: 0.4, poids: 9, delai: 9, souffle: 26, tenace: true, saute: [0.68, 1.26], saut: 1.0,
    actif: [1.08, 1.3], par: 'lame', vise: 0.7, juste: 2.75, allonge: [0.35, 1.75], degats: 4, vol: 6, envol: 9, sens: 0, lourd: true, garde: 'ecrase', siffle: 1.02, sol: 1.26,
    a: 1.66, suites: [{ nom: 'sillon', poids: 6 }, { nom: 'arrache', poids: 7 }, { nom: 'cornes', poids: 4, pres: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.1, 0.4], x: -0.5, z: -0.28 }],
    cles: [
      [0, null],
      [0.44, p({ ...TRAINE, penche: 0.42, accroupi: 0.44, tete: -0.25, vrille: -0.3, avance: -0.3 })],
      [0.62, p({ ang: -1.6, r: 0.8, h: 1.5, dy: -1.6, dp: 0.3, er: 1.2, deux: 0.1, penche: 0.46, accroupi: 0.48, tete: -0.3, avance: 1.5 })],
      [0.86, p({ ang: -0.5, r: 0.4, h: 2.5, dy: -0.1, dp: 1.9, er: PI, deux: 1, penche: -0.12, accroupi: -0.02, avance: 9 })],
      [1.02, p({ ang: -0.4, r: 0.3, h: 2.72, dy: 0, dp: 2.45, er: PI, deux: 1, penche: -0.3, accroupi: 0.02, avance: 9 })],
      [1.26, p({ ang: -0.14, r: 0.86, h: 1.16, dy: 0, dp: -0.42, er: PI, deux: 1, penche: 0.74, accroupi: 0.46, tete: -0.3, avance: 4 }), 'choc'],
      [1.4, p({ ang: -0.14, r: 0.85, h: 1.1, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.7, accroupi: 0.52, tete: -0.25 })],
      [2.0, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.62, accroupi: 0.38, tete: -0.35 })],
      [2.9, null],
    ],
  },
  // 10 bis. Salto : il s'arrache du sol, bascule tout entier par-dessus sa hache et l'abat avec le poids du tour
  salto: {
    portee: [3.2, 8.5], cote: 0.45, poids: 9, delai: 6, souffle: 22, tenace: true, saute: [0.6, 1.3], saut: 1.45, salto: [0.64, 1.25, 1], sillage: [0.78, 1.22],
    actif: [1.22, 1.42], par: 'lame', vise: 0.72, juste: 2.7, allonge: [0.3, 1.75], degats: 4, vol: 7, envol: 9, sens: 0, lourd: true, garde: 'ecrase', siffle: 0.95, sol: 1.36,
    a: 1.76, suites: [{ nom: 'perche', poids: 6 }, { nom: 'papillon', poids: 7 }, { nom: 'sillon', poids: 5 }, { nom: 'arrache', poids: 6 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'cornes', poids: 4, pres: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.1, 0.38], x: -0.5, z: -0.3 }],
    cles: [
      [0, null],
      [0.42, p({ ...TRAINE, penche: 0.5, accroupi: 0.52, tete: -0.3, vrille: -0.25, avance: -0.4 })],
      [0.6, p({ ang: -1.5, r: 0.8, h: 1.6, dy: -1.5, dp: 0.4, er: 1.4, deux: 0.2, penche: 0.3, accroupi: 0.3, tete: -0.3, avance: 2.5 })],
      [0.86, p({ ang: -0.5, r: 0.5, h: 2.3, dy: -0.1, dp: 1.5, er: PI, deux: 1, penche: 0.62, accroupi: 0.42, tete: 0.35, avance: 8 })],
      [1.12, p({ ang: -0.4, r: 0.32, h: 2.68, dy: 0, dp: 2.3, er: PI, deux: 1, penche: 0.02, accroupi: 0.12, avance: 8 })],
      [1.36, p({ ang: -0.14, r: 0.86, h: 1.14, dy: 0, dp: -0.42, er: PI, deux: 1, penche: 0.78, accroupi: 0.52, tete: -0.3, avance: 3.5 }), 'choc'],
      [1.52, p({ ang: -0.14, r: 0.85, h: 1.08, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.74, accroupi: 0.58, tete: -0.25 })],
      [2.1, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.62, accroupi: 0.4, tete: -0.35 })],
      [2.95, null],
    ],
  },
  // 10 ter. Salto vrillé : il arrive la hache au sol, s'arrache de biais et tourne sur lui-même en même temps qu'il bascule ;
  // le fer dessine une hélice de feu, puis s'abat
  vrillon: {
    portee: [2.7, 8.5], cote: 0.45, poids: 17, delai: 5, souffle: 22, tenace: true, saute: [0.62, 1.38], saut: 1.7, salto: [0.65, 1.33, 1], vrilleAir: 1, biais: 0.5, sillage: [0.7, 1.3],
    actif: [1.3, 1.5], par: 'lame', vise: 0.76, juste: 2.7, allonge: [0.3, 1.75], degats: 4, vol: 7, envol: 9, sens: 0, lourd: true, garde: 'ecrase', siffle: 0.95, sol: 1.44,
    a: 1.84, suites: [{ nom: 'papillon', poids: 7 }, { nom: 'arrache', poids: 6 }, { nom: 'rase', poids: 5 }, { nom: 'sillon', poids: 6 }, { nom: 'cornes', poids: 4, pres: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.06, 0.28], x: -0.42, z: 0.4 }, { c: 'G', t: [0.3, 0.52], x: 0.42, z: 0.35 }],
    cles: [
      [0, null],
      [0.24, p({ ...TRAINE, penche: 0.06, vrille: -0.3, accroupi: 0.1, tete: -0.1, avance: 2.4 })],
      [0.5, p({ ...TRAINE, penche: 0.42, vrille: -0.6, accroupi: 0.5, tete: -0.25, avance: 2.4 })],
      [0.68, p({ ang: -1.6, r: 0.84, h: 1.6, dy: -1.7, dp: 0.1, er: D, penche: 0.1, vrille: -0.2, accroupi: 0.1, tete: -0.2, avance: 5 })],
      [0.96, p({ ang: -1.3, r: 0.86, h: 1.7, dy: -1.1, dp: 0.35, er: 2.2, penche: 0.42, accroupi: 0.34, tete: 0.3, avance: 7.5 })],
      [1.2, p({ ang: -0.4, r: 0.34, h: 2.66, dy: 0, dp: 2.2, er: PI, deux: 1, penche: 0.02, accroupi: 0.12, avance: 7.5 })],
      [1.44, p({ ang: -0.14, r: 0.86, h: 1.14, dy: 0, dp: -0.42, er: PI, deux: 1, penche: 0.78, accroupi: 0.52, tete: -0.3, avance: 3.2 }), 'choc'],
      [1.6, p({ ang: -0.14, r: 0.85, h: 1.08, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.74, accroupi: 0.58, tete: -0.25 })],
      [2.16, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.62, accroupi: 0.4, tete: -0.35 })],
      [3.0, null],
    ],
  },
  // 10 quater. Papillon : couché en l'air, il tourne à plat, la hache au bout du bras ; il retombe dans son élan et fauche
  papillon: {
    portee: [2.2, 6.2], cote: 0.6, poids: 12, delai: 5, souffle: 18, tenace: true, saute: [0.5, 1.14], saut: 1.12, salto: [0.52, 1.12, 0], couche: 1.15, toupie: 1, tendu: true, sillage: [0.58, 1.12],
    actif: [1.12, 1.4], par: 'lame', vise: 0.72, juste: 2.7, allonge: [0.2, 1.8], degats: 3, vol: 8, envol: 6, sens: 0.8, garde: 'arrete', siffle: 0.92,
    a: 1.56, suites: [{ nom: 'moulin', poids: 6 }, { nom: 'estoc', poids: 6 }, { nom: 'revers', poids: 7 }, { nom: 'sillon', poids: 6 }, { nom: 'vrillon', poids: 7 }, { nom: 'fend', poids: 5, vite: 0.72 }, { nom: 'moulinet', poids: 4, vite: 0.85 }, { nom: 'volteD', poids: 7, dos: true }],
    pas: [{ c: 'D', t: [0.08, 0.34], x: -0.55, z: -0.25 }, { c: 'D', t: [1.24, 1.5], x: -0.5, z: 0.15 }],
    cles: [
      [0, null],
      [0.36, p({ ...TRAINE, ang: -2.0, penche: 0.34, vrille: -0.8, accroupi: 0.48, tete: -0.1, avance: -0.3 })],
      [0.56, p({ ang: -1.7, r: 0.88, h: 1.7, dy: -2.0, dp: 0.05, er: D, penche: 0.05, vrille: -0.5, roule: 0.1, accroupi: 0.08, avance: 4.5 })],
      [0.86, p({ ang: -1.6, r: 0.92, h: 1.62, dy: -1.8, dp: 0.05, er: D, penche: 0.05, vrille: -0.5, roule: 0.1, accroupi: 0, avance: 6 })],
      [1.08, p({ ang: -1.9, r: 0.84, h: 1.66, dy: -2.1, dp: 0.06, er: D, penche: 0.12, vrille: -0.7, accroupi: 0.22, avance: 5 })],
      [1.27, p({ ang: -0.42, r: 0.86, h: 1.42, dy: 0, dp: -0.2, er: D, penche: 0.44, vrille: 0.05, roule: -0.1, accroupi: 0.44, avance: 2.6 }), 1.6],
      [1.44, p({ ang: 0.45, r: 0.7, h: 1.5, dy: 1.7, dp: 0, er: D, penche: 0.3, vrille: 0.8, accroupi: 0.32, avance: 0.8 }), 1.1],
      [1.68, p({ ang: 0.6, r: 0.62, h: 1.6, dy: 2.15, dp: 0.08, er: D, penche: 0.18, vrille: 0.95, accroupi: 0.18 })],
      [2.5, null],
    ],
  },
  // 10 quinquies. Double salto vrillé, passé la mi-vie : deux tours, très haut, et tout son poids au bout du fer
  double: {
    portee: [3.2, 10], cote: 0.45, poids: 22, delai: 9, souffle: 28, phase: 2, tenace: true, saute: [0.68, 1.6], saut: 2.4, salto: [0.7, 1.57, 2], vrilleAir: 1, sillage: [0.76, 1.52],
    actif: [1.52, 1.72], par: 'lame', vise: 0.95, juste: 2.7, allonge: [0.3, 1.8], degats: 4, vol: 8, envol: 9, sens: 0, lourd: true, garde: 'ecrase', siffle: 1.15, sol: 1.66,
    a: 2.1, suites: [{ nom: 'arrache', poids: 7 }, { nom: 'rase', poids: 7 }, { nom: 'papillon', poids: 6 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'D', t: [0.06, 0.3], x: -0.45, z: 0.4 }, { c: 'G', t: [0.32, 0.56], x: 0.42, z: 0.35 }],
    cles: [
      [0, null],
      [0.26, p({ ...TRAINE, penche: 0.06, vrille: -0.3, accroupi: 0.1, tete: -0.1, avance: 2.6 })],
      [0.56, p({ ...TRAINE, penche: 0.5, vrille: -0.4, accroupi: 0.56, tete: -0.3, avance: 2 })],
      [0.76, p({ ang: -1.5, r: 0.8, h: 1.7, dy: -1.5, dp: 0.4, er: 1.6, deux: 0, penche: 0.1, accroupi: 0.05, tete: -0.2, avance: 6 })],
      [1.1, p({ ang: -0.6, r: 0.47, h: 2.1, dy: -0.4, dp: 1.2, er: 2.8, deux: 0.8, penche: 0.66, accroupi: 0.44, tete: 0.35, avance: 7 })],
      [1.42, p({ ang: -0.4, r: 0.32, h: 2.68, dy: 0, dp: 2.3, er: PI, deux: 1, penche: 0.02, accroupi: 0.12, avance: 7 })],
      [1.66, p({ ang: -0.14, r: 0.83, h: 1.14, dy: 0, dp: -0.4, er: PI, deux: 1, penche: 0.8, accroupi: 0.56, tete: -0.3, avance: 3 }), 'choc'],
      [1.84, p({ ang: -0.14, r: 0.85, h: 1.06, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.76, accroupi: 0.62, tete: -0.25 })],
      [2.5, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.62, accroupi: 0.4, tete: -0.35 })],
      [3.4, null],
    ],
  },
  // 10 sexies. Sillon : il marche droit sur toi, menton haut, la hache qui laboure derrière lui ; puis il l'arrache de la terre
  sillon: {
    portee: [2.2, 6.6], cote: 0.6, poids: 14, delai: 3.5, souffle: 15, tenace: true, tenu: 0.86,
    actif: [1.02, 1.26], par: 'lame', vise: 0.86, juste: 2.7, allonge: [0.2, 1.8], degats: 3, vol: 5, envol: 9, sens: 0.5, garde: 'arrete', siffle: 0.94,
    a: 1.42, suites: [{ nom: 'tornade', poids: 6 }, { nom: 'vrillon', poids: 8 }, { nom: 'papillon', poids: 7 }, { nom: 'fend', poids: 6, vite: 0.72 }, { nom: 'revers', poids: 5 }, { nom: 'double', poids: 7, phase: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    aFeinte: 0.84, feintes: [{ nom: 'papillon', poids: 5 }, { nom: 'epaule', poids: 3 }],
    pas: [{ c: 'G', t: [0.04, 0.32], x: 0.32, z: 0.42 }, { c: 'D', t: [0.36, 0.64], x: -0.36, z: 0.4 }, { c: 'G', t: [0.72, 1.0], x: 0.4, z: 0.5 }, { c: 'D', t: [1.14, 1.42], x: -0.46, z: 0.1 }],
    cles: [
      [0, null],
      [0.3, p({ ...FIER, avance: 2.4 })],
      [0.62, p({ ...FIER, vrille: -0.35, avance: 2.8 })],
      [0.88, p({ ...TRAINE, ang: -2.15, r: 0.8, h: 1.24, dy: -2.65, er: D, penche: 0.3, vrille: -0.95, roule: 0.12, accroupi: 0.36, tete: -0.1, avance: 2 })],
      [1.12, p({ ang: -0.45, r: 0.86, h: 1.34, dy: -0.1, dp: -0.24, er: D - 0.3, penche: 0.26, vrille: 0, roule: -0.06, accroupi: 0.24, avance: 4 }), 1.6],
      [1.3, p({ ang: 0.2, r: 0.72, h: 2.12, dy: 1.0, dp: 0.7, er: D - 0.5, penche: -0.02, vrille: 0.7, roule: -0.14, accroupi: 0.02, tete: -0.1, avance: 0.8 }), 1.1],
      [1.54, p({ ang: 0.35, r: 0.56, h: 2.34, dy: 1.5, dp: 0.95, er: D - 0.5, penche: -0.08, vrille: 0.92, roule: -0.12, accroupi: 0.04, tete: -0.1 })],
      [2.35, null],
    ],
  },
  // 10 septies. Ras de terre : un tour complet, accroupi, le fer dans l'herbe ; on le saute
  rase: {
    portee: [2.9, 5.6], cote: 0.7, poids: 9, delai: 6, souffle: 18, tenace: true,
    actif: [1.34, 1.64], par: 'lame', vise: 1.18, juste: 2.8, allonge: [0.2, 1.8], degats: 2, vol: 5, envol: 6.5, sens: 0.8, garde: 'ecrase', siffle: 1.2, pirouette: 1, sillage: [0.62, 1.34],
    a: 1.76, suites: [{ nom: 'sillon', poids: 7 }, { nom: 'vrillon', poids: 7 }, { nom: 'arrache', poids: 5 }, { nom: 'double', poids: 7, phase: 2 }, { nom: 'volteD', poids: 6, dos: true }],
    pas: [
      { c: 'D', t: [0.1, 0.32], x: -0.55, z: -0.25 }, { c: 'D', t: [0.46, 0.66], x: -0.5, z: 0.3 }, { c: 'G', t: [0.62, 0.82], x: 0.5, z: -0.28 },
      { c: 'D', t: [0.8, 0.99], x: -0.5, z: 0.3 }, { c: 'G', t: [0.96, 1.14], x: 0.5, z: -0.25 }, { c: 'D', t: [1.12, 1.29], x: -0.52, z: 0.1 },
      { c: 'G', t: [1.27, 1.45], x: 0.46, z: 0.45 }, { c: 'D', t: [1.5, 1.78], x: -0.52, z: 0.1 },
    ],
    cles: [
      [0, null],
      [0.32, p({ ...TRAINE, ang: -2.0, h: 1.3, dy: -2.5, er: D, penche: 0.36, vrille: -0.85, accroupi: 0.44, tete: -0.1, avance: -0.3, tourne: -1.6 })],
      [0.6, p({ ...TRAINE, ang: -1.75, r: 0.9, h: 1.3, dy: -2.25, er: D, penche: 0.3, vrille: -0.7, accroupi: 0.5, tete: -0.1, avance: 1, tourne: 5 })],
      [0.9, p({ ...TRAINE, ang: -1.72, r: 0.92, h: 1.3, dy: -2.2, er: D, penche: 0.3, vrille: -0.7, accroupi: 0.52, tete: -0.1, avance: 2, tourne: 9 })],
      [1.2, p({ ...TRAINE, ang: -2.0, r: 0.84, h: 1.3, dy: -2.45, er: D, penche: 0.34, vrille: -0.95, accroupi: 0.54, tete: -0.1, avance: 2.4, tourne: 9 })],
      [1.47, p({ ...TRAINE, ang: -0.42, r: 0.9, h: 1.26, dy: 0, dp: -0.45, er: D, penche: 0.5, vrille: 0.05, accroupi: 0.56, avance: 3.4, tourne: 4.2 }), 1.6],
      [1.68, p({ ...TRAINE, ang: 0.45, r: 0.74, h: 1.3, dy: 1.7, dp: -0.4, er: D, penche: 0.36, vrille: 0.8, accroupi: 0.44, avance: 1, tourne: 0.2, traine: 0.7 }), 1.1],
      [1.94, p({ ang: 0.62, r: 0.64, h: 1.46, dy: 2.2, dp: -0.1, er: D, penche: 0.24, vrille: 0.96, accroupi: 0.26 })],
      [2.8, null],
    ],
  },
  // 11. Séisme : le fer à plat, tenu en travers au-dessus de lui, écrase le sol ; l'onde court dans l'herbe, on la saute
  seisme: {
    portee: [0, 5.5], cote: 1.2, poids: 7, grand: true, delai: 12, souffle: 24, phase: 2, tenace: true,
    actif: [1.02, 1.24], par: 'lame', vise: 0.8, juste: 2.2, allonge: [0, 1], degats: 3, vol: 5, envol: 8, sens: 0, lourd: true, garde: 'ecrase', siffle: 1.0, sol: 1.2, onde: 1.2,
    a: 1.7, suites: [{ nom: 'arrache', poids: 8 }, { nom: 'cornes', poids: 4, pres: 2 }, { nom: 'volte', poids: 6, dos: true }, { nom: 'ruade', poids: 7, dos: true, pres: 2.6 }],
    pas: [{ c: 'G', t: [0.1, 0.4], x: 0.62, z: 0.05 }, { c: 'D', t: [0.42, 0.7], x: -0.62, z: 0.05 }],
    cles: [
      [0, null],
      [0.46, p({ ang: -0.7, r: 0.45, h: 2.3, dy: 1.3, dp: 0.1, er: PI, deux: 0.8, penche: -0.1, accroupi: 0.1, tete: -0.1 })],
      [0.78, p({ ang: -0.75, r: 0.38, h: 2.72, dy: 1.45, dp: 0.14, er: PI, deux: 1, penche: -0.24, accroupi: -0.03, tete: -0.3 })],
      [0.98, p({ ang: -0.75, r: 0.36, h: 2.76, dy: 1.5, dp: 0.18, er: PI, deux: 1, penche: -0.3, accroupi: -0.03, tete: -0.35 })],
      [1.07, p({ ang: -0.42, r: 0.95, h: 2.42, dy: 1.05, dp: 0.1, er: PI, deux: 1, penche: 0.12, accroupi: 0.16, tete: -0.32 })],
      [1.2, p({ ang: -0.6, r: 0.74, h: 0.98, dy: 0.12, dp: -0.3, er: PI, deux: 1, penche: 0.86, accroupi: 0.56, tete: -0.3 }), 'choc'],
      [1.4, p({ ang: -0.6, r: 0.73, h: 0.9, dy: 0.12, dp: -0.3, er: PI, deux: 1, penche: 0.84, accroupi: 0.6, tete: -0.2 })],
      [2.05, p({ ang: -0.6, r: 0.72, h: 0.95, dy: 0.12, dp: -0.3, er: PI, deux: 1, penche: 0.74, accroupi: 0.5, tete: -0.35 })],
      [2.95, null],
    ],
  },
  // 12. Empoigne : la seule que rien n'arrête ; ses yeux s'allument, la main gauche s'ouvre haut
  empoigne: {
    portee: [1.2, 3.8], cote: 0.4, poids: 10, grand: true, delai: 18, souffle: 18, tenace: true, signe: 0.12,
    actif: [1.06, 1.3], par: 'main', vise: 0.94, juste: 1.15, allonge: [0.2, 1.7], degats: 4, vol: 5, envol: 11, sens: -0.6, lourd: true, garde: 'ignore', siffle: 1.02,
    pas: [{ c: 'G', t: [0.1, 0.42], x: 0.5, z: -0.3 }, { c: 'D', t: [0.62, 0.9], x: -0.42, z: 0.3 }, { c: 'G', t: [0.96, 1.2], x: 0.36, z: 0.6 }],
    cles: [
      [0, null],
      [0.46, p({ ...TRAINE, penche: -0.02, vrille: 0.5, accroupi: 0.12, tete: 0.15, ga: 1, gang: 1.15, gr: 0.85, gh: 2.25 })],
      [0.94, p({ ...TRAINE, penche: 0.02, vrille: 0.72, accroupi: 0.24, tete: 0.22, ga: 1, gang: 1.3, gr: 0.82, gh: 2.35, avance: 0.5 })],
      [1.16, p({ ...TRAINE, penche: 0.5, vrille: -0.4, accroupi: 0.32, tete: -0.1, ga: 1, gang: 0.05, gr: 1.15, gh: 1.25, avance: 6.5 }), 1.5],
      [1.34, p({ ...TRAINE, penche: 0.42, vrille: -0.7, accroupi: 0.26, tete: -0.1, ga: 1, gang: -0.4, gr: 0.85, gh: 1.45, avance: 0.8 })],
      [1.7, p({ ...TRAINE, penche: 0.2, vrille: -0.6, accroupi: 0.18, ga: 0.7, gang: 0.1, gr: 0.75, gh: 1.5 })],
      [2.75, null],
    ],
  },
  // --- façon bâton : la hampe glisse, tourne, et tout le corps frappe -----------------------------------------------------------
  // 15. Estoc : la hampe ramenée contre lui, puis dardée à travers ses mains ; elle s'allonge d'un mètre
  estoc: {
    portee: [2.2, 5.2], cote: 0.5, poids: 9, delai: 3, souffle: 12, tenu: 0.44,
    actif: [0.56, 0.74], par: 'lame', vise: 0.46, juste: 2.9, allonge: [0, 2], degats: 2, vol: 7, envol: 3.6, sens: 0.1, garde: 'arrete', siffle: 0.52,
    a: 0.92, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'moulin', poids: 9 }, { nom: 'tornade', poids: 7 }, { nom: 'revers', poids: 5 }, { nom: 'sabot', poids: 6, pres: 2.2 }, { nom: 'perche', poids: 6 }, { nom: 'fend', poids: 4, vite: 0.7 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.06, 0.34], x: -0.5, z: -0.45 }, { c: 'G', t: [0.4, 0.64], x: 0.34, z: 0.7 }, { c: 'D', t: [0.74, 1.0], x: -0.46, z: -0.05 }],
    cles: [
      [0, null],
      [0.34, p({ ang: -1.75, r: 0.72, h: 1.5, dy: 0.06, dp: -0.02, er: D, deux: 1, gl: 0.95, penche: 0.02, vrille: -0.95, roule: 0.06, accroupi: 0.34, tete: 0.06, avance: -0.9 })],
      [0.46, p({ ang: -1.85, r: 0.8, h: 1.5, dy: 0.04, dp: -0.03, er: D, deux: 1, gl: 1.05, penche: 0.04, vrille: -1.1, roule: 0.08, accroupi: 0.4, tete: 0.08, avance: 0.6 })],
      [0.62, p({ ang: -0.2, r: 1.02, h: 1.5, dy: 0.06, dp: -0.1, er: D, deux: 0.25, gl: 0.05, penche: 0.46, vrille: 0.55, roule: -0.06, accroupi: 0.34, tete: -0.1, avance: 9 }), 1.7],
      [0.78, p({ ang: -0.16, r: 1.02, h: 1.48, dy: 0.1, dp: -0.12, er: D, deux: 0, gl: 0, penche: 0.44, vrille: 0.66, accroupi: 0.32, tete: -0.1, avance: 1 })],
      [0.98, p({ ang: -0.8, r: 0.8, h: 1.46, dy: 0.1, dp: -0.05, er: D, gl: 0.7, penche: 0.2, vrille: -0.1, accroupi: 0.2 })],
      [1.6, null],
    ],
  },
  // 16. Moulin : la hache tenue par le milieu tourne devant lui comme une hélice, et il marche dedans ; puis la hampe file entre
  // ses doigts et le fer jaillit de toute sa longueur (taille)
  moulin: {
    portee: [0.8, 4.2], cote: 0.6, poids: 9, delai: 6, souffle: 16, tenace: true, moulins: [[0.14, 1.24, 5, 'face']], sillage: [0.4, 0.64],
    actif: [0.64, 1.16], par: 'lame', vise: 0.62, juste: 1.5, allonge: [0.2, 1.9], degats: 2, vol: 8, envol: 5, sens: 0.6, garde: 'arrete', siffle: 0.5,
    a: 1.22, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'taille', poids: 20 }, { nom: 'estoc', poids: 8 }, { nom: 'sabot', poids: 6, pres: 2.2 }, { nom: 'couronne', poids: 5, pres: 2.4 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'G', t: [0.16, 0.42], x: 0.36, z: 0.35 }, { c: 'D', t: [0.44, 0.7], x: -0.36, z: 0.45 }, { c: 'G', t: [0.74, 0.98], x: 0.36, z: 0.45 }, { c: 'D', t: [1.0, 1.24], x: -0.4, z: 0.3 }],
    cles: [
      [0, null],
      [0.28, p({ ang: -0.35, r: 0.78, h: 1.62, dy: -PI / 2, dp: 0.1, er: 0, gl: 1.0, penche: 0.02, vrille: 0.25, accroupi: 0.16, tete: -0.06, ga: 0.9, gang: 1.3, gr: 0.85, gh: 1.75, avance: 0.4 })],
      [0.62, p({ ang: -0.12, r: 0.94, h: 1.66, dy: -PI / 2, dp: 0, er: 0, gl: 1.0, penche: 0.1, vrille: 0.4, accroupi: 0.16, tete: -0.06, ga: 0.9, gang: 1.6, gr: 0.9, gh: 1.8, avance: 3 })],
      [1.02, p({ ang: -0.05, r: 1.0, h: 1.62, dy: -PI / 2, dp: 0, er: 0, gl: 1.0, penche: 0.16, vrille: 0.45, accroupi: 0.2, tete: -0.06, ga: 0.9, gang: 1.7, gr: 0.9, gh: 1.75, avance: 3 })],
      [1.24, p({ ang: -0.9, r: 0.85, h: 1.7, dy: -1.9, dp: 0.05, er: 0.4, gl: 0.95, penche: 0.12, vrille: -0.3, accroupi: 0.24, avance: 0.8 })],
      [2.05, null],
    ],
  },
  taille: {
    portee: [0.8, 5.2], cote: 1.1, souffle: 14, tenace: true,
    actif: [0.48, 0.72], par: 'lame', vise: 0.36, juste: 3.0, allonge: [0, 2], degats: 3, vol: 9, envol: 5.5, sens: 0.8, garde: 'arrete', siffle: 0.42, sillage: [0.34, 0.48],
    a: 0.88, suites: [{ nom: 'tornade', poids: 7 }, { nom: 'perche', poids: 7 }, { nom: 'revers', poids: 5 }, { nom: 'vrillon', poids: 6 }, { nom: 'sillon', poids: 5 }, { nom: 'volteD', poids: 6, dos: true }],
    pas: [{ c: 'G', t: [0.3, 0.56], x: 0.42, z: 0.55 }, { c: 'D', t: [0.66, 0.94], x: -0.5, z: 0.1 }],
    cles: [
      [0, null],
      [0.3, p({ ang: -2.05, r: 0.74, h: 1.78, dy: -2.6, dp: 0.1, er: D, gl: 1.05, penche: 0.06, vrille: -1.05, roule: 0.1, accroupi: 0.34, tete: 0.05, avance: 0.4 })],
      [0.6, p({ ang: -0.42, r: 0.94, h: 1.42, dy: -0.1, dp: -0.16, er: D, gl: 0.05, penche: 0.42, vrille: 0.1, roule: -0.1, accroupi: 0.36, tete: 0.02, avance: 4.2 }), 1.7],
      [0.78, p({ ang: 0.5, r: 0.72, h: 1.54, dy: 1.75, dp: 0.02, er: D, gl: 0, penche: 0.28, vrille: 0.85, roule: -0.1, accroupi: 0.24, avance: 0.8 }), 1.1],
      [1.02, p({ ang: 0.64, r: 0.62, h: 1.66, dy: 2.25, dp: 0.1, er: D, penche: 0.14, vrille: 1, accroupi: 0.16 })],
      [1.8, null],
    ],
  },
  // 17. Sabot : un coup de pied droit devant ; il repousse, et ce qui suit vient de loin
  sabot: {
    portee: [0, 2.3], cote: 0.7, poids: 8, delai: 3, souffle: 8,
    actif: [0.5, 0.68], par: 'piedD', vise: 0.4, juste: 1.55, allonge: [0.2, 2], degats: 1, vol: 10.5, envol: 3.4, sens: 0, garde: 'arrete', siffle: 0.46,
    a: 0.9, suites: [{ nom: 'empoigne', poids: 3 }, { nom: 'estoc', poids: 8 }, { nom: 'papillon', poids: 7 }, { nom: 'tornade', poids: 7 }, { nom: 'taille', poids: 6 }, { nom: 'rebours', poids: 5 }, { nom: 'couronne', poids: 5, pres: 2.4 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'G', t: [0.04, 0.26], x: 0.2, z: 0.3 }, { c: 'D', t: [0.2, 0.92], x: -0.4, z: 0.5 }],
    cles: [
      [0, null],
      [0.36, p({ ...LEVEE, ang: -1.75, r: 0.9, h: 1.6, dy: -1.9, dp: 0.1, penche: 0.12, vrille: -0.35, accroupi: 0.1, tete: 0.05, kd: 1, kdx: -0.16, kdh: 1.05, kdz: 0.32, ga: 0.7, gang: 0.9, gr: 0.75, gh: 1.7, avance: 0.6 })],
      [0.56, p({ ...LEVEE, ang: -2.0, r: 0.95, h: 1.55, dy: -2.3, dp: 0.05, penche: -0.52, vrille: 0.5, roule: -0.06, accroupi: 0.02, tete: 0.3, kd: 1, kdx: -0.02, kdh: 1.3, kdz: 1.6, ga: 0.7, gang: 1.6, gr: 0.9, gh: 1.6, avance: 5.5 }), 1.6],
      [0.7, p({ ...LEVEE, ang: -2.0, r: 0.92, h: 1.55, dy: -2.3, dp: 0.05, penche: -0.36, vrille: 0.45, accroupi: 0.04, tete: 0.25, kd: 1, kdx: -0.04, kdh: 1.22, kdz: 1.3, avance: 1.4 })],
      [0.86, p({ ...TRAINE, traine: 0, penche: 0.12, vrille: -0.1, accroupi: 0.2, kd: 0.2, kdx: -0.3, kdh: 0.5, kdz: 0.6, avance: 1.2 })],
      [1.5, null],
    ],
  },
  // 18. Ruade : tu passes dans son dos ? Il plante le fer devant lui, s'y appuie, et rue des deux sabots
  ruade: {
    portee: [0, 2.6], dos: 1.7, poids: 13, delai: 5, souffle: 12, tenace: true, arriere: true, saute: [0.44, 0.94], saut: 0.42, salto: [0.44, 0.94, 0], couche: 0.5, tendu: true,
    actif: [0.6, 0.82], par: 'pieds', vise: 0.46, juste: 1.5, degats: 3, vol: 12, envol: 5, sens: 0, garde: 'arrete', siffle: 0.54, sol: 0.42,
    a: 1.16, suites: [{ nom: 'volte', poids: 9, dos: true }, { nom: 'volteD', poids: 5, dos: true }],
    pas: [{ c: 'G', t: [0.08, 0.34], x: 0.42, z: 0.15 }],
    cles: [
      [0, null],
      [0.42, p({ ang: -0.35, r: 0.8, h: 1.15, dy: 0.05, dp: -0.42, er: PI, deux: 1, penche: 0.78, accroupi: 0.44, tete: -0.1, avance: -2.4 })],
      [0.56, p({ ang: -0.3, r: 0.82, h: 1.0, dy: 0.05, dp: -0.42, er: PI, deux: 1, penche: 0.95, accroupi: 0.3, tete: 0.1, kd: 1, kdx: -0.24, kdh: 0.95, kdz: 0.1, kg: 1, kgx: 0.24, kgh: 0.95, kgz: 0.1 })],
      [0.7, p({ ang: -0.3, r: 0.82, h: 1.0, dy: 0.05, dp: -0.42, er: PI, deux: 1, penche: 0.85, accroupi: 0, tete: 0.2, kd: 1, kdx: -0.2, kdh: 1.0, kdz: -1.35, kg: 1, kgx: 0.2, kgh: 1.0, kgz: -1.35 }), 1.7],
      [0.84, p({ ang: -0.3, r: 0.82, h: 1.02, dy: 0.05, dp: -0.42, er: PI, deux: 1, penche: 0.8, accroupi: 0.1, tete: 0.1, kd: 0.9, kdx: -0.3, kdh: 0.8, kdz: -0.9, kg: 0.9, kgx: 0.3, kgh: 0.8, kgz: -0.9 })],
      [0.98, p({ ang: -0.4, r: 0.8, h: 1.15, dy: 0.1, dp: -0.4, er: PI, deux: 0.8, penche: 0.6, accroupi: 0.44, tete: -0.1 })],
      [1.9, null],
    ],
  },
  // 19. Couronne : les bras écartés, il laisse la hache courir deux fois autour de sa taille en marchant sur toi
  couronne: {
    portee: [0, 3.0], cote: 1.2, poids: 8, delai: 8, souffle: 12, tenace: true, orbite: [0.34, 1.3, 2], sillage: [0.42, 0.56],
    actif: [0.56, 1.18], par: 'lame', vise: 0.5, juste: 1.4, allonge: [0, 1.6], degats: 2, vol: 7, envol: 5, sens: 0.8, garde: 'arrete', siffle: 0.46,
    a: 1.36, suites: [{ nom: 'taille', poids: 12 }, { nom: 'fend', poids: 5, vite: 0.72 }, { nom: 'tornade', poids: 7 }, { nom: 'sabot', poids: 6, pres: 2.2 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.1, 0.36], x: -0.36, z: 0.3 }, { c: 'G', t: [0.44, 0.74], x: 0.34, z: 0.42 }, { c: 'D', t: [0.8, 1.1], x: -0.34, z: 0.42 }, { c: 'G', t: [1.14, 1.4], x: 0.44, z: 0.2 }],
    cles: [
      [0, null],
      [0.34, p({ ang: -1.5, r: 0.8, h: 1.3, dy: -0.1, dp: 0, er: -PI / 2, gl: 1.15, penche: 0.04, vrille: -0.3, accroupi: 0.12, tete: -0.05, avance: 0.4 })],
      [0.6, p({ ang: -1.5, r: 0.78, h: 1.24, dy: -0.05, dp: 0, er: -PI / 2, gl: 1.15, penche: -0.1, vrille: 0, accroupi: 0.04, tete: -0.16, ga: 1, gang: 1.35, gr: 1.0, gh: 1.95, avance: 1.8 })],
      [1.05, p({ ang: -1.5, r: 0.78, h: 1.24, dy: -0.05, dp: 0, er: -PI / 2, gl: 1.15, penche: -0.1, vrille: 0, accroupi: 0.04, tete: -0.16, ga: 1, gang: 1.35, gr: 1.0, gh: 1.95, avance: 1.8 })],
      [1.34, p({ ang: -1.7, r: 0.82, h: 1.42, dy: -1.1, dp: 0, er: -PI / 2, gl: 1.0, penche: 0.12, vrille: -0.5, accroupi: 0.26, avance: 0.4 })],
      [2.2, null],
    ],
  },
  // 20. Perche : le fer dans la terre, il s'enroule autour de la hampe, le corps à l'horizontale, et fauche à coups de sabots
  perche: {
    portee: [2.3, 5], cote: 0.5, poids: 11, delai: 7, souffle: 20, tenace: true, plante: [0.62, 1.54],
    actif: [0.86, 1.32], par: 'pieds', vise: 0.56, juste: 2.9, allonge: [0, 1.9], degats: 3, vol: 11, envol: 6, sens: 0.8, garde: 'ecrase', siffle: 0.84,
    a: 1.66, suites: [{ nom: 'arrache', poids: 14 }, { nom: 'papillon', poids: 5 }, { nom: 'sabot', poids: 5, pres: 2.2 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.06, 0.28], x: -0.36, z: 0.4 }, { c: 'G', t: [0.32, 0.56], x: 0.36, z: 0.3 }],
    cles: [
      [0, null],
      [0.3, p({ ang: -0.7, r: 0.7, h: 2.3, dy: 0.1, dp: 0.7, er: PI, deux: 0.7, penche: 0, vrille: -0.25, accroupi: 0.1, tete: -0.1, avance: 2.6 })],
      [0.62, p({ ang: -0.1, r: 0.98, h: 2.3, dy: 0, dp: -1.36, er: PI, deux: 0.9, penche: 0.2, vrille: 0, accroupi: 0.12, tete: 0, avance: 3 })],
      [0.8, p({ ang: -0.1, r: 0.98, h: 2.3, dy: 0, dp: -1.36, er: PI, deux: 1, penche: 0.1, accroupi: 0, tete: 0.1, roule: 0.1, kd: 1, kdx: -0.3, kdh: 0.55, kdz: 0.75, kg: 1, kgx: 0.12, kgh: 0.5, kgz: 0.2 })],
      [1.0, p({ ang: -0.1, r: 0.98, h: 2.3, dy: 0, dp: -1.36, er: PI, deux: 1, penche: 0.02, accroupi: 0, tete: 0.1, roule: 0.1, kd: 1, kdx: -0.2, kdh: 0.02, kdz: 0.45, kg: 1, kgx: 0.2, kgh: 0.45, kgz: -0.15 })],
      [1.26, p({ ang: -0.1, r: 0.98, h: 2.3, dy: 0, dp: -1.36, er: PI, deux: 1, penche: 0.06, accroupi: 0, tete: 0.1, roule: 0.1, kd: 1, kdx: -0.2, kdh: 0.02, kdz: 0.4, kg: 1, kgx: 0.2, kgh: 0.5, kgz: -0.1 })],
      [1.54, p({ ang: -0.16, r: 0.9, h: 1.8, dy: 0, dp: -0.8, er: PI, deux: 1, penche: 0.34, accroupi: 0.36, tete: -0.1, kd: 0, kg: 0 })],
      [2.4, null],
    ],
  },
  // 21. Tornade : il décolle, tourne sur lui-même la jambe tendue, retombe et la hache arrive derrière (taille)
  tornade: {
    portee: [1.6, 4.6], cote: 0.6, poids: 10, delai: 6, souffle: 16, tenace: true, saute: [0.46, 1.08], saut: 0.8, salto: [0.46, 0.98, 0], toupie: 1, couche: 0.28, tendu: true, sillage: [0.5, 1.0],
    actif: [0.78, 1.0], par: 'piedD', vise: 0.56, juste: 1.7, allonge: [0.2, 1.9], degats: 2, vol: 9, envol: 6, sens: 0.8, garde: 'arrete', siffle: 0.62,
    a: 1.2, suites: [{ nom: 'taille', poids: 14 }, { nom: 'fend', poids: 6, vite: 0.7 }, { nom: 'perche', poids: 5 }, { nom: 'estoc', poids: 6 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'G', t: [0.06, 0.3], x: 0.42, z: 0.35 }],
    cles: [
      [0, null],
      [0.34, p({ ...TRAINE, traine: 0, ang: -1.9, h: 1.4, dy: -2.2, dp: -0.1, gl: 0.8, penche: 0.24, vrille: -0.9, accroupi: 0.46, tete: 0, avance: 1.2 })],
      [0.54, p({ ang: -1.6, r: 0.9, h: 1.75, dy: -1.9, dp: 0.05, er: D, gl: 0.8, penche: 0.05, vrille: -0.2, accroupi: 0.02, kd: 1, kdx: -0.35, kdh: 1.05, kdz: 0.35, kg: 0.8, kgx: 0.2, kgh: 0.55, kgz: -0.15, avance: 4.5 })],
      [0.76, p({ ang: -1.6, r: 0.94, h: 1.85, dy: -1.9, dp: 0.1, er: D, gl: 0.8, penche: -0.18, vrille: 0.45, roule: -0.1, accroupi: 0, tete: 0.1, kd: 1, kdx: -0.6, kdh: 1.1, kdz: 1.35, kg: 0.8, kgx: 0.18, kgh: 0.6, kgz: -0.2, avance: 5 }), 1.4],
      [0.97, p({ ang: -1.7, r: 0.9, h: 1.75, dy: -2.05, dp: 0.05, er: D, gl: 0.8, penche: -0.14, vrille: 0.4, accroupi: 0.02, kd: 1, kdx: -0.2, kdh: 0.95, kdz: 1.4, kg: 0.4, kgx: 0.3, kgh: 0.4, kgz: 0, avance: 4 })],
      [1.14, p({ ang: -1.95, r: 0.8, h: 1.6, dy: -2.4, dp: 0.05, er: D, gl: 0.9, penche: 0.26, vrille: -0.6, accroupi: 0.46, avance: 1 })],
      [1.9, null],
    ],
  },
  // 22. Voltige : il passe par-dessus toi en vrille et retombe dans ton dos ; retourne-toi
  voltige: {
    portee: [1.2, 4.2], cote: 0.6, poids: 12, delai: 9, souffle: 10, vise: 0.3, passe: 1.75, saute: [0.36, 1.16], saut: 2.1, salto: [0.38, 1.12, 1], vrilleAir: 1, biais: 0.2, sillage: [0.42, 1.0],
    a: 1.2, suites: [{ nom: 'ruade', poids: 10, dos: true, pres: 2.8 }, { nom: 'volte', poids: 9, dos: true }],
    cles: [
      [0, null],
      [0.28, p({ ...TRAINE, penche: 0.44, accroupi: 0.54, tete: -0.35, vrille: -0.2, avance: 0.4 })],
      [0.52, p({ ...LEVEE, ang: -1.6, h: 1.8, dy: -1.4, dp: 0.3, gl: 0.6, penche: 0.05, accroupi: 0, tete: -0.1, avance: 6, kd: 0.7, kdx: -0.3, kdh: 0.5, kdz: -0.5, kg: 0.6, kgx: 0.3, kgh: 0.8, kgz: 0.5 })],
      [0.78, p({ ...LEVEE, ang: -1.7, h: 1.7, dy: -1.7, dp: 0.1, gl: 0.6, penche: 0.4, accroupi: 0.3, tete: 0.3, avance: 6 })],
      [1.14, p({ ...TRAINE, penche: 0.36, accroupi: 0.52, tete: -0.1, avance: 2.4 })],
      [1.68, null],
    ],
  },
  // --- de loin ------------------------------------------------------------------------------------------------------------------
  // 23. Lames de feu : sur place, chaque coup de hache jette une lame de feu ; deux en croix, puis une debout
  lamefeu: {
    portee: [3.8, 17], cote: 0.5, poids: 13, delai: 7, souffle: 12, tenace: true, sillage: [0.62, 0.98], moulins: [[0.08, 0.5, 1, 'cote']],
    actif: [0.8, 0.86], par: 'tir', vise: 0.72, degats: 2, garde: 'arrete', siffle: 0.68, tirs: [{ t: 0.8, forme: 'lame', incl: 0.42 }],
    a: 1.06, suites: [{ nom: 'lamefeuR', poids: 20 }, { nom: 'vrillon', poids: 4 }, { nom: 'taille', poids: 6, pres: 4 }],
    pas: [{ c: 'D', t: [0.06, 0.36], x: -0.58, z: -0.3 }, { c: 'G', t: [0.54, 0.8], x: 0.4, z: 0.5 }],
    cles: [
      [0, null],
      [0.44, p({ ang: -2.0, r: 0.74, h: 1.9, dy: -2.3, dp: 0.25, er: D, penche: 0, vrille: -0.85, roule: 0.1, accroupi: 0.24, avance: -0.5 })],
      [0.6, p({ ang: -2.1, r: 0.72, h: 1.98, dy: -2.5, dp: 0.34, er: D, penche: -0.04, vrille: -1.05, roule: 0.14, accroupi: 0.3 })],
      [0.8, p({ ang: -0.4, r: 0.92, h: 1.44, dy: 0, dp: -0.18, er: D, penche: 0.36, vrille: 0.1, roule: -0.1, accroupi: 0.3, avance: 1.8 }), 1.5],
      [0.98, p({ ang: 0.5, r: 0.7, h: 1.46, dy: 1.8, dp: -0.1, er: D, penche: 0.28, vrille: 0.9, accroupi: 0.24, avance: 0.5 }), 1.1],
      [1.2, p({ ang: 0.64, r: 0.62, h: 1.56, dy: 2.3, dp: 0, er: D, penche: 0.16, vrille: 1.05, accroupi: 0.18 })],
      [2.1, null],
    ],
  },
  lamefeuR: {
    portee: [3, 19], cote: 1.2, souffle: 10, tenace: true, sillage: [0.38, 0.76],
    actif: [0.56, 0.62], par: 'tir', vise: 0.48, degats: 2, garde: 'arrete', siffle: 0.46, tirs: [{ t: 0.56, forme: 'lame', incl: -0.42 }],
    a: 0.84, suites: [{ nom: 'lamefeuV', poids: 14 }, { nom: 'lamefeuV', poids: 14, phase: 2 }, { nom: 'lance', poids: 5 }, { nom: 'vrillon', poids: 5 }, { nom: 'double', poids: 8, phase: 2 }],
    pas: [{ c: 'D', t: [0.3, 0.58], x: -0.4, z: 0.5 }, { c: 'G', t: [0.66, 0.94], x: 0.5, z: 0.1 }],
    cles: [
      [0, null],
      [0.36, p({ ang: 0.74, r: 0.6, h: 1.9, dy: 2.45, dp: 0.3, er: G, penche: 0.02, vrille: 1.1, roule: -0.12, accroupi: 0.26 })],
      [0.56, p({ ang: -0.45, r: 0.92, h: 1.44, dy: 0.05, dp: -0.18, er: G, penche: 0.36, vrille: 0.05, roule: 0.08, accroupi: 0.3, avance: 1.8 }), 1.6],
      [0.76, p({ ang: -1.5, r: 0.86, h: 1.5, dy: -1.55, dp: -0.1, er: G, penche: 0.22, vrille: -0.7, roule: 0.1, accroupi: 0.24, avance: 0.5 }), 1.1],
      [1.0, p({ ang: -1.8, r: 0.8, h: 1.62, dy: -2.1, dp: 0.05, er: G, penche: 0.1, vrille: -0.9, accroupi: 0.16 })],
      [1.9, null],
    ],
  },
  lamefeuV: {
    portee: [3, 20], cote: 1.2, souffle: 14, tenace: true, sillage: [0.62, 0.96], moulins: [[0.1, 0.66, -1, 'haut']],
    actif: [0.9, 0.96], par: 'tir', vise: 0.8, degats: 3, lourd: true, garde: 'ecrase', siffle: 0.78, sol: 0.96, tirs: [{ t: 0.9, forme: 'fend' }],
    a: 1.4, suites: [{ nom: 'arrache', poids: 6 }, { nom: 'double', poids: 9, phase: 2 }, { nom: 'vrillon', poids: 5 }],
    pas: [{ c: 'G', t: [0.66, 0.92], x: 0.4, z: 0.55 }],
    cles: [
      [0, null],
      [0.4, p({ ang: -0.7, r: 0.4, h: 2.62, dy: -1.2, dp: 0.1, er: 0, gl: 0.9, penche: -0.08, vrille: -0.2, accroupi: 0.1, tete: -0.15 })],
      [0.76, p({ ang: -0.4, r: 0.28, h: 2.72, dy: 0, dp: 2.4, er: PI, deux: 1, gl: 0, penche: -0.3, accroupi: 0.02, tete: 0.02 })],
      [0.96, p({ ang: -0.14, r: 0.86, h: 1.16, dy: 0, dp: -0.42, er: PI, deux: 1, penche: 0.74, accroupi: 0.4, tete: -0.3, avance: 1.4 }), 'choc'],
      [1.14, p({ ang: -0.14, r: 0.85, h: 1.1, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.7, accroupi: 0.44, tete: -0.25 })],
      [1.6, p({ ang: -0.14, r: 0.84, h: 1.14, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.6, accroupi: 0.34, tete: -0.35 })],
      [2.4, null],
    ],
  },
  // 24. Hache lancée : elle tournoie jusqu'à toi, s'attarde, et revient dans sa main par là où tu te trouves
  lance: {
    portee: [4.5, 15], cote: 0.4, poids: 13, delai: 12, souffle: 14, tenace: true, lance: [0.9, 2.62], libre: 1.2, moulins: [[0.1, 0.66, 1.0, 'haut']], sillage: [0.3, 0.9],
    actif: [0.9, 0.98], par: 'tir', vise: 0.84, degats: 3, garde: 'arrete', siffle: 0.8, tirs: [{ t: 0.9, forme: 'hache' }],
    a: 2.72, suites: [{ nom: 'taille', poids: 9 }, { nom: 'vrillon', poids: 7 }, { nom: 'papillon', poids: 6 }, { nom: 'perche', poids: 6 }, { nom: 'lamefeu', poids: 5 }, { nom: 'volte', poids: 6, dos: true }],
    pas: [{ c: 'D', t: [0.1, 0.4], x: -0.6, z: -0.4 }, { c: 'G', t: [0.62, 0.9], x: 0.42, z: 0.6 }],
    cles: [
      [0, null],
      [0.36, p({ ang: -0.9, r: 0.45, h: 2.6, dy: -1.5, dp: 0.08, er: D, gl: 0.95, penche: -0.06, vrille: -0.4, accroupi: 0.1, tete: -0.06, ga: 0.9, gang: 0.4, gr: 0.95, gh: 1.7, avance: -0.6 })],
      [0.7, p({ ang: -2.15, r: 0.78, h: 1.95, dy: -2.7, dp: 0.14, er: D, gl: 0.3, penche: 0, vrille: -1.15, roule: 0.14, accroupi: 0.36, tete: 0.05, ga: 1, gang: 0.1, gr: 1.05, gh: 1.65 })],
      [0.9, p({ ang: -0.5, r: 1.0, h: 1.62, dy: -0.35, dp: 0, er: D, gl: 0, penche: 0.4, vrille: 0.4, roule: -0.1, accroupi: 0.3, avance: 3 }), 1.6],
      [1.12, p({ ang: 0.3, r: 0.85, h: 1.5, dy: 0.9, dp: 0, er: D, penche: 0.36, vrille: 0.95, accroupi: 0.26, avance: 1 }), 1.1],
      [1.6, p({ ang: -1.0, r: 0.72, h: 1.3, dy: -0.4, dp: 0, er: D, penche: -0.02, vrille: 0.05, accroupi: 0.05, tete: -0.14, avance: 1.5 })],
      [2.3, p({ ang: -0.95, r: 0.95, h: 1.95, dy: -0.2, dp: 0, er: D, gl: 0, penche: -0.05, vrille: -0.1, accroupi: 0.08, tete: -0.1, avance: 1.2 })],
      [2.62, p({ ang: -1.3, r: 0.95, h: 1.8, dy: -0.9, dp: 0.02, er: D, gl: 0, penche: -0.02, vrille: -0.45, accroupi: 0.16, avance: 0 })],
      [2.84, p({ ang: -1.9, r: 0.84, h: 1.7, dy: -2.1, dp: 0.02, er: D, penche: 0.08, vrille: -0.8, accroupi: 0.24 })],
      [3.5, null],
    ],
  },
  // 25. Faille : le fer s'enfonce, la terre s'ouvre et crache le feu tout droit vers toi ; en trois branches passé la mi-vie
  faille: {
    portee: [4.5, 16], cote: 0.5, poids: 12, delai: 10, souffle: 20, tenace: true, sillage: [0.86, 1.14],
    actif: [1.12, 1.2], par: 'tir', vise: 0.98, degats: 3, lourd: true, garde: 'ecrase', siffle: 0.98, sol: 1.12, tirs: [{ t: 1.12, forme: 'faille', devant: 2.6 }],
    a: 1.74, suites: [{ nom: 'double', poids: 9, phase: 2 }, { nom: 'arrache', poids: 6 }, { nom: 'lance', poids: 6 }, { nom: 'vrillon', poids: 7 }, { nom: 'bond', poids: 5 }],
    pas: [{ c: 'G', t: [0.1, 0.4], x: 0.6, z: 0.05 }, { c: 'D', t: [0.44, 0.7], x: -0.6, z: 0.05 }],
    cles: [
      [0, null],
      [0.4, p({ ang: -0.6, r: 0.5, h: 2.1, dy: 0.1, dp: 1.2, er: PI, deux: 0.8, penche: -0.06, vrille: -0.3, accroupi: 0.16, tete: -0.05 })],
      [0.8, p({ ang: -0.4, r: 0.28, h: 2.78, dy: 0, dp: 1.75, er: PI, deux: 1, penche: -0.24, accroupi: -0.04, tete: -0.3 })],
      [0.95, p({ ang: -0.4, r: 0.27, h: 2.8, dy: 0, dp: 2.05, er: PI, deux: 1, penche: -0.32, accroupi: -0.03, tete: -0.25 })],
      [1.12, p({ ang: -0.14, r: 0.84, h: 0.98, dy: 0, dp: -0.4, er: PI, deux: 1, penche: 0.86, accroupi: 0.56, tete: -0.4 }), 'choc'],
      [1.4, p({ ang: -0.14, r: 0.84, h: 0.94, dy: 0, dp: -0.4, er: PI, deux: 1, penche: 0.84, accroupi: 0.6, tete: -0.4 })],
      [1.9, p({ ang: -0.14, r: 0.84, h: 1.0, dy: 0, dp: -0.4, er: PI, deux: 1, penche: 0.7, accroupi: 0.44, tete: -0.4 })],
      [2.7, null],
    ],
  },
  // 26. Roc : il arrache un bloc de terre, le laisse monter, tourne sur lui-même et le frappe d'un coup de sabot
  roc: {
    portee: [4.2, 17], cote: 0.5, poids: 12, delai: 11, souffle: 18, tenace: true, bloc: [0.5, 1.28], salto: [0.78, 1.2, 0], saute: [0.78, 1.42], saut: 0.55, toupie: 1, tendu: true,
    actif: [1.28, 1.34], par: 'tir', vise: 1.14, degats: 3, garde: 'ecrase', siffle: 1.16, sol: 0.46, tirs: [{ t: 1.28, forme: 'roc', haut: 1.75, devant: 1.9 }],
    a: 1.66, suites: [{ nom: 'lamefeu', poids: 7 }, { nom: 'vrillon', poids: 7 }, { nom: 'tornade', poids: 5 }, { nom: 'taille', poids: 5 }, { nom: 'double', poids: 8, phase: 2 }],
    pas: [{ c: 'D', t: [0.08, 0.34], x: -0.55, z: -0.1 }, { c: 'G', t: [0.4, 0.66], x: 0.42, z: 0.4 }],
    cles: [
      [0, null],
      [0.4, p({ ...TRAINE, ang: -1.5, r: 0.86, h: 1.05, dy: -1.0, dp: -0.45, er: 0.3, penche: 0.6, vrille: -0.7, accroupi: 0.5, tete: -0.2, traine: 0.6 })],
      [0.58, p({ ang: -0.4, r: 0.9, h: 1.25, dy: -0.05, dp: -0.1, er: 0, deux: 0.7, penche: 0.3, vrille: 0, accroupi: 0.3, tete: -0.3 }), 1.5],
      [0.74, p({ ang: -0.7, r: 0.75, h: 2.1, dy: -0.4, dp: 0.9, er: 0, gl: 0.4, penche: -0.05, vrille: -0.3, accroupi: 0.3, tete: -0.35 })],
      [0.98, p({ ang: -1.7, r: 0.9, h: 1.8, dy: -1.9, dp: 0.1, er: 0, gl: 0.8, penche: 0.05, vrille: -0.4, accroupi: 0.04, kd: 1, kdx: -0.3, kdh: 1.05, kdz: 0.3, kg: 0.6, kgx: 0.2, kgh: 0.5, kgz: 0 })],
      [1.28, p({ ang: -1.9, r: 0.92, h: 1.7, dy: -2.2, dp: 0.05, er: 0, gl: 0.8, penche: -0.36, vrille: 0.6, accroupi: 0, tete: 0.2, kd: 1, kdx: -0.15, kdh: 1.35, kdz: 1.35, kg: 0.5, kgx: 0.2, kgh: 0.35, kgz: -0.1 }), 1.5],
      [1.46, p({ ...TRAINE, traine: 0, penche: 0.2, vrille: 0.2, accroupi: 0.4, kd: 0.2, kdx: -0.3, kdh: 0.5, kdz: 0.6 })],
      [2.3, null],
    ],
  },
  // 13. Charge : il gratte le sol, tête basse ; la course est menée par cerveau.js, puis il dérape
  gratte: {
    portee: [6.5, 16], cote: 0.35, poids: 12, delai: 10, souffle: 24, vise: 0.85, tenace: true,
    cles: [
      [0, null],
      [0.4, p({ ...TRAINE, penche: 0.5, accroupi: 0.22, tete: 0.42 })],
      [1.0, p({ ...TRAINE, penche: 0.6, accroupi: 0.28, tete: 0.5 })],
      [1.05, p({ ...TRAINE, penche: 0.6, accroupi: 0.26, tete: 0.48, avance: 1 })],
    ],
  },
  derape: {
    souffle: 0, vise: 0.1, a: 0.62, suites: [{ nom: 'volte', poids: 8, dos: true }, { nom: 'fauche', poids: 6, vite: 0.8 }, { nom: 'recharge', poids: 9, phase: 2, loin: 4 }],
    pas: [{ c: 'G', t: [0.02, 0.24], x: 0.55, z: 0.55 }, { c: 'D', t: [0.3, 0.6], x: -0.55, z: -0.1 }],
    cles: [
      [0, null],
      [0.24, p({ ...TRAINE, penche: -0.12, vrille: -0.3, roule: 0.1, accroupi: 0.4, tete: 0.1, avance: 4 })],
      [0.6, p({ ...TRAINE, penche: 0.16, vrille: -0.2, accroupi: 0.3, avance: 0.2 })],
      [1.5, null],
    ],
  },
  // seconde charge, une seule fois : il pivote et repart
  recharge: {
    portee: [3.5, 18], cote: 4, souffle: 16, vise: 0.62, tenace: true,
    cles: [
      [0, null],
      [0.4, p({ ...TRAINE, penche: 0.36, accroupi: 0.34, tete: 0.3 })],
      [0.78, p({ ...TRAINE, penche: 0.62, accroupi: 0.28, tete: 0.48, avance: 1 })],
      [0.8, p({ ...TRAINE, penche: 0.62, accroupi: 0.28, tete: 0.48, avance: 1 })],
    ],
  },
  // 14. Déplacements de combat : bond en arrière, pas de côté
  recul: {
    portee: [0, 2.2], cote: 1.5, poids: 3, delai: 7, souffle: 6, vise: 0.6, saute: [0.16, 0.46], saut: 0.22,
    cles: [
      [0, null],
      [0.14, p({ ...MENACE, penche: 0.2, accroupi: 0.3 })],
      [0.3, p({ ...MENACE, penche: 0.24, accroupi: 0.08, avance: -7.5 })],
      [0.48, p({ ...MENACE, penche: 0.3, accroupi: 0.36, avance: -2 })],
      [0.85, null],
    ],
  },
  // salto arrière : serré de près, il se rend de la place d'un seul bond… et repart aussitôt
  rebours: {
    portee: [0, 4], cote: 1.5, poids: 8, delai: 8, souffle: 8, vise: 0.5, saute: [0.3, 0.92], saut: 1.1, salto: [0.34, 0.9, -1], jongle: [0.36, 0.84, 1, 0.55],
    a: 1.12, suites: [{ nom: 'lamefeu', poids: 11 }, { nom: 'lance', poids: 11 }, { nom: 'roc', poids: 10 }, { nom: 'faille', poids: 10 }, { nom: 'vrillon', poids: 8 }, { nom: 'salto', poids: 5 }, { nom: 'sillon', poids: 7 }, { nom: 'papillon', poids: 6 }, { nom: 'rase', poids: 5 }, { nom: 'double', poids: 8, phase: 2 }],
    cles: [
      [0, null],
      [0.24, p({ ...MENACE, penche: 0.42, accroupi: 0.46, tete: 0.1, avance: 0.3 })],
      [0.44, p({ ...LEVEE, ang: -1.5, dy: -0.9, penche: -0.2, accroupi: 0.06, tete: -0.35, avance: -8.5 })],
      [0.68, p({ ...LEVEE, dy: -2.1, penche: 0.5, accroupi: 0.4, tete: 0.2, avance: -8.5 })],
      [0.88, p({ ...LEVEE, penche: 0.42, accroupi: 0.5, tete: -0.1, avance: -4 })],
      [1.08, p({ ...TRAINE, penche: 0.5, accroupi: 0.46, tete: -0.15, avance: -0.6 })],
      [1.5, null],
    ],
  },
  // roue : une roue sans les mains, de côté, la hache qui tournoie au-dessus de lui ; il se replace en se moquant du danger
  roue: {
    portee: [1.4, 5], cote: 1, poids: 9, delai: 8, souffle: 8, vise: 0.6, lateral: true, saute: [0.28, 0.9], saut: 1.1, salto: [0.31, 0.88, 1], biais: PI / 2, jongle: [0.36, 0.82, 1, 0.6],
    a: 1.1, suites: [{ nom: 'lamefeu', poids: 5 }, { nom: 'tornade', poids: 7 }, { nom: 'papillon', poids: 7 }, { nom: 'sillon', poids: 7 }, { nom: 'fauche', poids: 5 }, { nom: 'rase', poids: 5 }, { nom: 'vrillon', poids: 5 }],
    cles: [
      [0, null],
      [0.24, p({ ...MENACE, penche: 0.3, roule: -0.2, accroupi: 0.44, tete: 0.1, derive: 0.8 })],
      [0.44, p({ ...LEVEE, ang: -1.5, dy: -1.2, dp: 0.2, penche: 0, accroupi: 0.04, derive: 7.5 })],
      [0.68, p({ ...LEVEE, ang: -1.7, dy: -1.8, penche: 0.2, accroupi: 0.2, derive: 7.5 })],
      [0.88, p({ ...LEVEE, penche: 0.34, accroupi: 0.46, tete: -0.1, derive: 3 })],
      [1.08, p({ ...TRAINE, penche: 0.2, accroupi: 0.3, tete: -0.15, derive: 0.4 })],
      [1.5, null],
    ],
  },
  ecart: {
    portee: [2, 5], cote: 1, poids: 0, souffle: 5, vise: 0.6, saute: [0.12, 0.4], saut: 0.14, lateral: true,
    cles: [
      [0, null],
      [0.12, p({ ...MENACE, accroupi: 0.28 })],
      [0.26, p({ ...MENACE, accroupi: 0.1, derive: 6 })],
      [0.42, p({ ...MENACE, accroupi: 0.3, derive: 1.5 })],
      [0.7, null],
    ],
  },
  cri: {
    portee: [0, 26], vise: 0.4, gueule: [0.42, 1.55],
    cles: [
      [0, null],
      [0.38, p({ penche: 0.34, accroupi: 0.18, tete: 0.42 })],
      [0.66, p({ ang: -1.75, r: 0.9, h: 1.72, dy: -0.5, dp: 0.15, penche: -0.2, accroupi: 0.12, tete: -0.45, ga: 0.7, gang: 1.4, gr: 0.9, gh: 1.55 })],
      [1.45, p({ ang: -1.75, r: 0.9, h: 1.76, dy: -0.5, dp: 0.2, penche: -0.24, accroupi: 0.1, tete: -0.52, ga: 0.7, gang: 1.45, gr: 0.92, gh: 1.6 })],
      [2.0, null],
    ],
  },
  // à mi-vie : il plante un genou, se redresse, le fer au ciel, et ne se bat plus pareil
  rage: {
    vise: 1.6, gueule: [1.3, 2.55], tenace: true, sol: 0.42,
    cles: [
      [0, null],
      [0.42, p({ ang: -0.5, r: 0.7, h: 1.36, dy: 0.1, dp: -0.5, er: PI, deux: 0, penche: 0.62, accroupi: 0.5, genou: 0.55, tete: 0.4 })],
      [1.05, p({ ang: -0.5, r: 0.68, h: 1.3, dy: 0.1, dp: -0.5, er: PI, penche: 0.7, accroupi: 0.54, genou: 0.6, tete: 0.55 })],
      [1.42, p({ ang: -1.0, r: 0.6, h: 2.5, dy: 0.2, dp: 1.25, er: PI, penche: -0.26, accroupi: 0, tete: -0.5, ga: 1, gang: 1.2, gr: 0.9, gh: 1.85 })],
      [2.45, p({ ang: -1.05, r: 0.62, h: 2.56, dy: 0.2, dp: 1.4, er: PI, penche: -0.32, accroupi: 0.02, tete: -0.58, ga: 1, gang: 1.3, gr: 0.92, gh: 1.95 })],
      [3.2, null],
    ],
  },
  // charge finie dans un mur : il titube
  chancelle: {
    vise: 0,
    cles: [
      [0, null],
      [0.22, p({ ang: -1.8, r: 0.85, h: 1.25, dy: 0.5, dp: -0.4, penche: -0.3, vrille: 0.3, roule: 0.14, accroupi: 0.2, tete: -0.3, avance: -2.2 })],
      [0.8, p({ penche: 0.42, vrille: -0.15, roule: -0.1, accroupi: 0.34, tete: 0.4, avance: -0.4 })],
      [1.6, p({ penche: 0.36, vrille: 0.1, roule: 0.05, accroupi: 0.3, tete: 0.34 })],
      [2.2, null],
    ],
  },
  // un coup fort l'ébranle : le buste part avec la lame, un pas en arrière pour se rattraper, puis il refait face
  flechitG: {
    vise: 0, alias: 'flechit', delai: 3.2,
    cles: [
      [0, null],
      [0.13, p({ ...MENACE, ang: -1.5, h: 1.3, penche: -0.16, vrille: 0.42, roule: -0.16, accroupi: 0.2, tete: -0.16, avance: -3.4 })],
      [0.36, p({ ...MENACE, h: 1.3, penche: 0.32, vrille: 0.14, roule: -0.08, accroupi: 0.34, tete: 0.3, avance: -0.9, ga: 0.8, gang: 0.45, gr: 0.42, gh: 1.45 })],
      [0.74, null],
    ],
  },
  flechitD: {
    vise: 0, alias: 'flechit', delai: 3.2,
    cles: [
      [0, null],
      [0.13, p({ ...MENACE, ang: -1.7, h: 1.32, penche: -0.16, vrille: -0.62, roule: 0.18, accroupi: 0.2, tete: -0.16, avance: -3.4 })],
      [0.36, p({ ...MENACE, h: 1.3, penche: 0.32, vrille: -0.36, roule: 0.08, accroupi: 0.34, tete: 0.3, avance: -0.9, ga: 0.8, gang: 0.45, gr: 0.42, gh: 1.45 })],
      [0.74, null],
    ],
  },
  // frappé d'en haut : il ploie, un genou manque de toucher terre
  flechit: {
    vise: 0, delai: 3.2,
    cles: [
      [0, null],
      [0.15, p({ ...MENACE, h: 1.24, penche: 0.56, accroupi: 0.44, genou: 0.3, tete: 0.42, avance: -1.6 })],
      [0.42, p({ ...MENACE, h: 1.26, penche: 0.46, vrille: -0.1, accroupi: 0.38, genou: 0.22, tete: 0.3, avance: -0.8, ga: 0.7, gang: 0.4, gr: 0.5, gh: 1.2 })],
      [0.86, null],
    ],
  },
  // posture brisée : il s'effondre sur les genoux, appuyé sur sa hache. La récompense
  rompu: {
    vise: 0,
    cles: [
      [0, null],
      [0.2, p({ ang: -1.8, r: 0.88, h: 1.7, dy: 0.2, dp: 0.2, penche: -0.36, vrille: 0.4, roule: 0.18, accroupi: 0.06, tete: -0.6, avance: -2.4 })],
      [0.62, p({ ang: -0.7, r: 0.72, h: 1.5, dy: 0.1, dp: -0.75, er: PI, penche: 0.5, vrille: -0.1, roule: -0.08, accroupi: 0.4, genou: 0.8, tete: 0.5 }), 'choc'],
      [1.4, p({ ang: -0.7, r: 0.7, h: 1.44, dy: 0.1, dp: -0.78, er: PI, penche: 0.6, vrille: 0.06, roule: 0.05, accroupi: 0.42, genou: 0.85, tete: 0.62 })],
      [2.6, p({ ang: -0.7, r: 0.7, h: 1.46, dy: 0.1, dp: -0.76, er: PI, penche: 0.54, vrille: -0.04, accroupi: 0.42, genou: 0.8, tete: 0.5 })],
      [3.5, null],
    ],
  },
  // sa hache est plantée et le joueur court dessus : il tient la hampe, le suit des yeux, et reste courbé quand il passe (moments.js)
  chevauche: {
    vise: 0,
    cles: [
      [0, null],
      [0.1, p({ ang: -0.14, r: 0.85, h: 1.12, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.64, accroupi: 0.38, tete: -0.4 })],
      [0.74, p({ ang: -0.14, r: 0.85, h: 1.12, dy: 0, dp: -0.43, er: PI, deux: 1, penche: 0.52, accroupi: 0.34, tete: -0.7 })],
      [1.0, p({ ang: -0.14, r: 0.85, h: 1.08, dy: 0, dp: -0.45, er: PI, deux: 1, penche: 0.86, accroupi: 0.46, tete: 0.2 })],
      [1.5, p({ ang: -0.14, r: 0.85, h: 1.1, dy: 0, dp: -0.44, er: PI, deux: 1, penche: 0.7, accroupi: 0.4, tete: -0.1 })],
      [2.25, null],
    ],
  },
  // le coup final : la hache en travers, il pèse de tout son poids sur la lame du joueur ; la lame se dérobe, il part en avant
  // sa proie pendue par les chevilles à sa main gauche (combat/fracas.js) : au sol à gauche, à droite, devant lui à toute force, et il la jette
  fracas: {
    vise: 0,
    cles: [
      [0, null],
      [0.1, p({ ...TRAINE, penche: 0.86, vrille: -0.3, accroupi: 0.46, tete: -0.1, ga: 1, gang: 0.05, gr: 1.2, gh: 0.62 }), 1.3],
      [0.18, p({ ...TRAINE, penche: 0.56, vrille: 0.25, accroupi: 0.42, tete: -0.1, ga: 1, gang: 0.12, gr: 1.0, gh: 0.78 })],
      [0.42, p({ ...TRAINE, penche: -0.14, vrille: 0.3, accroupi: 0.04, tete: -0.25, ga: 1, gang: 0.5, gr: 0.35, gh: 3.1 })],
      [0.62, p({ ...TRAINE, penche: 0.62, vrille: 0.72, roule: -0.1, accroupi: 0.46, tete: 0.1, ga: 1, gang: 1.0, gr: 1.15, gh: 0.78 }), 1.6],
      [0.73, p({ ...TRAINE, penche: 0.6, vrille: 0.7, roule: -0.1, accroupi: 0.44, tete: 0.1, ga: 1, gang: 1.0, gr: 1.13, gh: 0.78 })],
      [0.95, p({ ...TRAINE, penche: -0.14, vrille: 0.05, accroupi: 0.04, tete: -0.25, ga: 1, gang: 0.3, gr: 0.32, gh: 3.1 })],
      [1.13, p({ ...TRAINE, penche: 0.66, vrille: -0.72, roule: 0.1, accroupi: 0.46, tete: 0.1, ga: 1, gang: -0.72, gr: 1.08, gh: 0.78 }), 1.6],
      [1.24, p({ ...TRAINE, penche: 0.64, vrille: -0.7, roule: 0.1, accroupi: 0.44, tete: 0.1, ga: 1, gang: -0.72, gr: 1.06, gh: 0.78 })],
      [1.48, p({ ...TRAINE, penche: -0.26, vrille: 0, accroupi: 0, tete: -0.35, ga: 1, gang: 0.15, gr: 0.28, gh: 3.2 })],
      [1.65, p({ ...TRAINE, penche: 0.95, vrille: 0, accroupi: 0.52, tete: 0, ga: 1, gang: 0.05, gr: 1.28, gh: 0.8 }), 1.8],
      [1.86, p({ ...TRAINE, penche: 0.9, vrille: 0, accroupi: 0.5, tete: -0.1, ga: 1, gang: 0.06, gr: 1.24, gh: 0.8 })],
      [2.1, p({ ...TRAINE, penche: 0.12, vrille: 0.92, accroupi: 0.24, tete: 0.05, ga: 1, gang: 1.7, gr: 1.0, gh: 1.6 })],
      [2.26, p({ ...TRAINE, penche: 0.36, vrille: -0.5, accroupi: 0.16, tete: -0.1, ga: 1, gang: -0.05, gr: 1.2, gh: 1.75 }), 1.6],
      [2.5, p({ ...TRAINE, penche: 0.26, vrille: -0.8, accroupi: 0.14, ga: 0.9, gang: -0.7, gr: 1.0, gh: 1.45 })],
      [3.3, null],
    ],
  },
  bloque: {
    vise: 0.25,
    cles: [
      [0, null],
      [0.14, p({ ang: -0.35, r: 1.02, h: 1.4, dy: 1.4, dp: 0.02, er: PI, deux: 1, penche: 0.56, accroupi: 0.26, tete: -0.2 })],
      [0.6, p({ ang: -0.35, r: 1.05, h: 1.33, dy: 1.42, dp: 0, er: PI, deux: 1, penche: 0.68, accroupi: 0.3, tete: -0.25 })],
      [1.12, p({ ang: -0.35, r: 1.08, h: 1.22, dy: 1.4, dp: 0.02, er: PI, deux: 1, penche: 0.8, accroupi: 0.34, tete: -0.3 })],
      [1.36, p({ ang: -0.3, r: 1.0, h: 1.0, dy: 1.1, dp: -0.2, er: PI, deux: 1, penche: 0.92, accroupi: 0.36, tete: 0.2 })],
      [2.0, p({ ang: -0.5, r: 0.86, h: 1.1, dy: 0.8, dp: -0.4, er: PI, deux: 0.4, penche: 0.5, vrille: 0.1, accroupi: 0.24, tete: -0.2 })],
      [3.2, p({ ang: -0.5, r: 0.86, h: 1.08, dy: 0.8, dp: -0.42, er: PI, deux: 0.3, penche: 0.44, vrille: 0.1, accroupi: 0.24, tete: -0.3 })],
      [4, null],
    ],
  },
  // après un long enchaînement : il souffle, appuyé sur ses cuisses. Une vraie ouverture
  essouffle: {
    vise: 0,
    cles: [
      [0, null],
      [0.45, p({ ang: -1.3, r: 0.74, h: 1.2, dy: 0.7, dp: -0.42, penche: 0.46, accroupi: 0.24, tete: 0.36, ga: 0.8, gang: 0.7, gr: 0.45, gh: 1.0 })],
      [1.7, p({ ang: -1.3, r: 0.74, h: 1.18, dy: 0.7, dp: -0.42, penche: 0.5, accroupi: 0.26, tete: 0.3, ga: 0.8, gang: 0.7, gr: 0.45, gh: 0.98 })],
      [2.4, null],
    ],
  },
};
for (const [n, t] of Object.entries(TECHNIQUES)) {
  t.nom = n;
  t.fin = t.cles[t.cles.length - 1][0];
}
// Combos composés : des phrases entières, chaque coup repart de là où le précédent a laissé le fer. Il presse de coup en coup, puis
// retient le dernier (cerveau.js, poursuivre). Chaque paire figure aussi dans les suites de la fiche. phase 2 : seulement en colère.
export const COMBOS = [
  // les larges : droite, gauche, la pointe, la hache qui roule, et tout le corps qui part
  { nom: 'averse', coups: ['fauche', 'revers', 'estoc', 'moulin', 'taille', 'perche'] },
  { nom: 'mâchoire', coups: ['fauche', 'moulin', 'taille', 'tornade', 'fend'] },
  // de près : la hampe, le pied, puis la distance ouverte d'un trait
  { nom: 'meute', coups: ['manche', 'sabot', 'tornade', 'taille', 'vrillon'] },
  { nom: 'étau', coups: ['manche', 'couronne', 'taille', 'revers', 'fend'] },
  { nom: 'contre-pied', coups: ['revers', 'estoc', 'tornade', 'taille', 'sillon', 'papillon'] },
  { nom: 'pointe', coups: ['estoc', 'moulin', 'taille', 'revers', 'moulinet'] },
  { nom: 'forge', coups: ['fend', 'arrache', 'tornade', 'fend'] },
  { nom: 'sang', coups: ['cornes', 'fauche', 'revers', 'moulin', 'taille', 'perche'] },
  // en colère : le feu, les vrilles, et plus de fin
  { nom: 'brasier', phase: 2, coups: ['sillon', 'papillon', 'moulin', 'taille', 'vrillon', 'arrache', 'fend'] },
  { nom: 'cyclone', phase: 2, coups: ['tornade', 'taille', 'perche', 'papillon', 'revers', 'estoc', 'moulin', 'taille', 'vrillon'] },
  { nom: 'curée', phase: 2, coups: ['fauche', 'revers', 'sabot', 'papillon', 'moulin', 'taille', 'tornade', 'fend'] },
  { nom: 'ras de feu', phase: 2, coups: ['rase', 'sillon', 'double', 'papillon', 'revers', 'estoc', 'perche'] },
];
// Ce que son coup demande au corps d'en face, juste avant qu'il tombe : 0 rien, 1 un large (il se saute), 2 un coup qui tombe (on s'en
// arrache). Les coups courts et les feintes n'appellent rien. avance : s de geste avant le fer
const LARGES = new Set(['fauche', 'revers', 'moulin', 'taille', 'tornade', 'moulinet', 'rase', 'sillon', 'volte', 'volteD', 'couronne']);
const TOMBANTS = new Set(['fend', 'seisme', 'salto', 'double', 'bond', 'vrillon', 'perche', 'faille', 'papillon', 'arrache']);
export function menaceDe(g, avance = 0.5) {
  if (!g?.actif || g.t > g.actif[1] || g.actif[0] - g.t > avance) return 0;
  return LARGES.has(g.nom) ? 1 : TOMBANTS.has(g.nom) ? 2 : 0;
}
export const ATTAQUES = Object.keys(TECHNIQUES).filter((n) => TECHNIQUES[n].actif);
// vraie ouverture après la dernière menace d'un coup, s'il n'enchaîne pas (s)
export const ouverture = (n) => TECHNIQUES[n].fin - TECHNIQUES[n].actif[1];
