// Son d'une lame qui fend l'air, calculé d'après la physique (pur : ni Web Audio ni DOM).
// Une lame qui tourne laisse derrière elle des tourbillons : chaque tranche siffle à f = 0,2 · v / épaisseur (nombre
// de Strouhal), avec une pression qui croît comme v³. La pointe, rapide et fine, donne l'aigu ; le talon, plus lent et
// épais, le médium ; la garde de racines, un souffle grave. Le son monte puis retombe donc avec le geste, sans
// balayage inventé. S'y ajoutent l'air déchiré (large bande) et un très léger tintement d'acier, une fois l'élan passé.

const STROUHAL = 0.2;
// tranches de la lame : rayon (m, depuis l'épaule qui la mène), épaisseur vue par l'air (m)
const TRANCHES = [
  [0.55, 0.0085], [0.68, 0.0074], [0.8, 0.0064], [0.92, 0.0056], [1.03, 0.0049], [1.12, 0.0043], [1.2, 0.0038],
];
const R_POINTE = 1.2;
// modes d'une barre libre : les partiels d'une lame ne sont pas harmoniques
const MODES = [[1, 1, 0.2], [2.76, 0.7, 0.14], [5.4, 0.35, 0.08]];

// par coup : vitesse de la pointe (m/s), instant du plus fort (s après le début de la frappe), retombée (s), poids du
// souffle grave, tintement, niveau
export const COUPS_LAME = {
  1: { v: 31, sommet: 0.062, chute: 0.1, grave: 0.5, acier: 0.03, niveau: 0.8 }, // diagonal, vif
  2: { v: 28, sommet: 0.072, chute: 0.12, grave: 0.55, acier: 0.028, niveau: 0.78 }, // latéral
  3: { v: 33, sommet: 0.06, chute: 0.095, grave: 0.45, acier: 0.034, niveau: 0.82 }, // diagonal inverse, plus clair
  4: { v: 27, sommet: 0.09, chute: 0.17, grave: 0.9, acier: 0.036, niveau: 1 }, // latéral ample, long et lourd
  5: { v: 36, sommet: 0.085, chute: 0.11, grave: 0.8, acier: 0.03, niveau: 1 }, // saut vertical, plongeant
};

function hasard(graine) {
  let s = (graine * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// vitesse de la pointe, de 0 à 1 : la lame accélère jusqu'au sommet, puis le bras la retient
export function allureLame(t, { sommet, chute }) {
  if (t <= 0) return 0;
  if (t < sommet) return Math.sin((t / sommet) * Math.PI * 0.5) ** 1.4;
  return Math.exp(-(((t - sommet) / chute) ** 1.5));
}

// passe-bande à fréquence mobile (filtre d'état, stable quand elle bouge vite)
function bande() {
  let a = 0;
  let b = 0;
  return (x, g, k) => {
    const v1 = (a + g * (x - b)) / (1 + g * (g + k));
    const v2 = b + g * v1;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    return v1 * k;
  };
}

// Un coup : échantillons mono, crête à `niveau`. Deux graines donnent deux sons voisins, jamais le même.
export function sonLame(coup = 1, graine = 1, frequence = 48000) {
  const C = COUPS_LAME[coup] || COUPS_LAME[1];
  const r = hasard(graine * 7 + coup);
  const n = Math.round((C.sommet + C.chute * 2.6 + 0.18) * frequence);
  const s = new Float32Array(n);
  const vite = C.v * (0.95 + r() * 0.1);
  const tanG = (f) => Math.tan(Math.PI * Math.min(f, frequence * 0.42) / frequence);
  const PAS = 16; // la vitesse et les filtres avancent par petits blocs

  const voix = TRANCHES.map(([rayon, e]) => ({
    part: rayon / R_POINTE, e: e * (0.94 + r() * 0.12), filtre: bande(), phase: r() * 6.28, trouble: 0, g: 0, gain: 0, vers: 0,
  }));
  const air = bande();
  const corps = bande();
  const corps2 = bande();
  let gAir = 0;
  let gCorps = 0;
  let aAir = 0;
  let aCorps = 0;
  for (let i = 0; i < n; i++) {
    if (i % PAS === 0) {
      const a = allureLame(i / frequence, C);
      for (const x of voix) {
        // turbulence : la hauteur et la force de chaque tranche tremblent, sans quoi on entend une flûte
        x.trouble += (r() - 0.5) * 0.09 - x.trouble * 0.04;
        const v = vite * a * x.part;
        x.g = tanG(Math.max(60, (STROUHAL * v * (1 + x.trouble)) / x.e));
        x.vers = (a * x.part) ** 3 * (1 + x.trouble * 2.5);
      }
      gAir = tanG(2500 + 4200 * a);
      aAir = a ** 4 * 0.2;
      gCorps = tanG(110 + 210 * a);
      aCorps = a ** 2 * C.grave;
    }
    const bruit = r() * 2 - 1;
    let y = 0;
    for (const x of voix) {
      x.gain += (x.vers - x.gain) * 0.02;
      // chaque tranche a son propre bruit : les tourbillons ne sont pas en phase
      y += x.filtre(r() * 2 - 1, x.g, 0.3) * x.gain;
    }
    y += air(bruit, gAir, 1.1) * aAir;
    y += corps2(corps(bruit, gCorps, 1.2), gCorps, 1.2) * aCorps * 2;
    s[i] = y;
  }

  let crete = 0;
  for (let i = 0; i < n; i++) crete = Math.max(crete, Math.abs(s[i]));
  for (let i = 0; i < n; i++) s[i] /= crete;
  // tintement : l'acier vibre encore un peu quand la lame ralentit
  const base = 1480 * (0.97 + r() * 0.06);
  const debut = Math.round(C.sommet * frequence);
  for (const [rapport, force, tenue] of MODES) {
    for (const ecart of [0.9985, 1.0015]) { // deux modes voisins : le battement du métal
      const w = (2 * Math.PI * base * rapport * ecart) / frequence;
      for (let i = debut; i < n; i++) {
        const t = (i - debut) / frequence;
        s[i] += Math.sin(w * (i - debut)) * force * C.acier * Math.min(1, t / 0.012) * Math.exp(-t / tenue);
      }
    }
  }
  // fin en fondu, crête au niveau voulu
  const fondu = Math.round(0.05 * frequence);
  crete = 0;
  for (let i = 0; i < n; i++) {
    if (i > n - fondu) s[i] *= (n - i) / fondu;
    crete = Math.max(crete, Math.abs(s[i]));
  }
  for (let i = 0; i < n; i++) s[i] *= C.niveau / crete;
  return s;
}
