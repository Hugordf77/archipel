// Coup de sifflet entre deux doigts, calculé échantillon par échantillon (pur : ni Web Audio ni DOM).
// Un jet d'air qui se brise dans la petite cavité que ferment les lèvres et les doigts : un son presque pur, très fort,
// entre 1,5 et 3 kHz. Ce qui le rend vrai : l'air part avant la note (« pf »), la note accroche en sautant vers l'aigu,
// tremble à peine, et le souffle reste autour d'elle. En plein air, il revient assourdi du relief : trois échos, puis rien.

// hauteur de la note au fil du geste : [part de la durée, Hz] ; long : « fui-uiit », court : « fuiit »
export const CHANTS = {
  long: [[0, 1320], [0.06, 1700], [0.2, 2420], [0.31, 2440], [0.36, 2080], [0.42, 2150], [0.66, 2830], [0.86, 2900], [1, 3080]],
  court: [[0, 1450], [0.14, 1850], [0.6, 2700], [0.88, 2880], [1, 3000]],
};
export const COUPE = 0.335; // appel long : coup de langue entre les deux notes (part de la durée)
const AIR = 0.035; // s : souffle avant la note
// retours : retard (s), niveau, côté (−1 à gauche), étalement (s), aigus gardés (Hz)
const ECHOS = [[0.29, 0.13, -0.55, 0.03, 2600], [0.47, 0.075, 0.6, 0.05, 2100], [0.81, 0.04, -0.15, 0.09, 1700]];

const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function hasard(graine) {
  let s = (graine * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 2147483648 - 1;
  };
}
// passe-bas à un pôle ; passe-bande à fréquence mobile (filtre d'état)
const bas = (f, fe) => { const k = 1 - Math.exp((-2 * Math.PI * f) / fe); let y = 0; return (x) => (y += (x - y) * k); };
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

/** Hauteur de la note (Hz) à la part u (0 à 1) du coup de sifflet. */
export function hauteur(u, chant = CHANTS.long) {
  let i = 1;
  while (i < chant.length - 1 && u > chant[i][0]) i++;
  const [[a, fa], [b, fb]] = [chant[i - 1], chant[i]];
  return fa * (fb / fa) ** lisse(a, b, u);
}

/**
 * tenue : durée du coup (s) ; graine : deux graines donnent deux coups voisins, jamais le même.
 * Rend { gauche, droite, note } : échantillons, crête à `niveau` ; note : s, la durée sans les échos.
 */
export function sonSifflet(tenue = 0.7, graine = 1, fe = 48000, niveau = 0.13) {
  const chant = tenue > 0.42 ? CHANTS.long : CHANTS.court;
  const duree = Math.max(0.16, tenue);
  const r = hasard(graine * 31 + 7);
  const n = Math.round((AIR + duree + 1.15) * fe);
  const nNote = Math.round((AIR + duree + 0.05) * fe);
  const sec = new Float32Array(n);
  const ton = 1 + 0.018 * r(); // d'un coup à l'autre, un peu plus haut ou plus bas
  const lent = bas(7, fe);
  const vif = bas(140, fe);
  const force = bas(45, fe);
  const autour = bande();
  const large = bas(2600, fe);
  const large2 = bas(9000, fe);
  let phase = 0;
  for (let i = 0; i < nNote; i++) {
    const t = i / fe - AIR;
    const u = t / duree;
    const w = r();
    // note : attaque franche, coup de langue, fin coupée net
    let a = lisse(0, 0.022, t) * (1 - lisse(duree - 0.035, duree, t));
    if (chant === CHANTS.long) a *= 1 - 0.93 * Math.exp(-(((u - COUPE) / 0.026) ** 2));
    a *= 0.8 + 0.2 * lisse(0.4, 0.75, u);
    a *= 1 + 0.9 * force(w) * 6;
    // elle accroche en glissant et tremble : l'air n'est jamais régulier
    const accroche = 1 - 0.09 * Math.exp(-Math.max(0, t) / 0.012);
    const f = hauteur(Math.max(0, u), chant) * ton * accroche * (1 + 0.16 * lent(r()) + 0.022 * vif(w) + 0.004 * Math.sin(2 * Math.PI * 6.2 * t) * lisse(0.5, 0.8, u));
    phase += (2 * Math.PI * f) / fe;
    const son = Math.sin(phase) + 0.075 * Math.sin(2 * phase + 0.6) + 0.028 * Math.sin(3 * phase + 1.1);
    // souffle : serré autour de la note, et large et clair à l'attaque et au relâché
    const g = Math.tan((Math.PI * Math.min(f, fe * 0.4)) / fe);
    const serre = autour(w, g, 0.16) * 0.75 * Math.max(a, 0.25 * lisse(-AIR, -0.01, t) * (1 - lisse(duree, duree + 0.04, t)));
    const clair = large2(w - large(w));
    const pf = lisse(-AIR, -AIR + 0.012, t) * Math.exp(-Math.max(0, t + 0.012) / 0.03) + 0.13 * a + 0.35 * Math.exp(-(((t - duree) / 0.022) ** 2));
    sec[i] = a * son + serre + 0.2 * clair * pf;
  }
  let crete = 1e-6;
  for (let i = 0; i < nNote; i++) crete = Math.max(crete, Math.abs(sec[i]));
  const k = niveau / crete;
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  for (let i = 0; i < nNote; i++) gauche[i] = droite[i] = sec[i] * k;
  for (const [retard, part, cote, etale, aigus] of ECHOS) {
    // le relief renvoie le son par morceaux : une dizaine de retours serrés, assourdis
    const doux = new Float32Array(nNote);
    const f1 = bas(aigus, fe);
    const f2 = bas(aigus, fe);
    for (let i = 0; i < nNote; i++) doux[i] = f2(f1(sec[i]));
    const N = 9;
    for (let j = 0; j < N; j++) {
      const d = Math.round((retard + etale * (j / N) + 0.004 * r()) * fe);
      const v = (part * k * 2.1 * (1 - (0.6 * j) / N) * (r() > 0 ? 1 : -1)) / Math.sqrt(N);
      const [vg, vd] = [v * Math.sqrt((1 - cote) / 2 + 0.12), v * Math.sqrt((1 + cote) / 2 + 0.12)];
      for (let i = 0; i < nNote && i + d < n; i++) {
        gauche[i + d] += doux[i] * vg;
        droite[i + d] += doux[i] * vd;
      }
    }
  }
  // dernier écho éteint en douceur
  const q = Math.round(0.12 * fe);
  for (let i = 0; i < q; i++) {
    gauche[n - 1 - i] *= i / q;
    droite[n - 1 - i] *= i / q;
  }
  return { gauche, droite, note: AIR + duree };
}
