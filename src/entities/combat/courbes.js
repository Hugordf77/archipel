// Courbes de geste, pour tout ennemi animé par le calcul : des poses clés reliées sans jamais s'y arrêter. Position ET
// vitesse se raccordent (cubiques d'Hermite), y compris au départ : un geste reprend l'élan de celui qu'il coupe. Sans THREE.
//
// Tangentes : moyenne harmonique des pentes voisines. Une clé de passage est traversée à pleine vitesse, un sommet (élan,
// fin de course) ralentit seul, et la courbe ne dépasse jamais ses clés. `e` sur une clé : plus (> 1) ou moins d'élan au passage ;
// 'choc' : le geste s'écrase là (sol, corps), il y arrive à pleine vitesse et s'arrête net.
const TOUR = Math.PI * 2;

// ramène un angle au tour le plus proche de `pres` : la hampe ne fait pas un tour pour rien
export const presDe = (a, pres) => a + TOUR * Math.round((pres - a) / TOUR);

/**
 * canaux : { nom: { decale (s) : cette partie du corps passe ses clés plus tôt (−) ou plus tard (+) ; tour : angle ;
 *                    de : canal des clés dont il prend la valeur ; vMax : vitesse d'entrée acceptée (unité/s) } }
 */
export class Courbe {
  constructor(canaux, max = 16) {
    this.noms = Object.keys(canaux);
    this.canaux = this.noms.map((n) => ({ nom: n, de: canaux[n].de || n, decale: canaux[n].decale || 0, tour: !!canaux[n].tour, vMax: canaux[n].vMax ?? Infinity, i: 0, t: new Float64Array(max), y: new Float64Array(max), m: new Float64Array(max), arrive: new Float64Array(max) }));
    this.max = max;
    this.n = 0;
    this.fin = 0;
  }

  // cles : [[t, pose, e]…], pose null à la première (la pose de départ) et à la dernière (celle de retour)
  // instant(t) : où tombe ce moment du geste (préparation raccourcie, coup retenu) ; vitesse : celle du corps au départ
  partir(cles, depart, vitesse, retour, instant = (t) => t) {
    const n = (this.n = cles.length);
    if (n > this.max) throw new Error(`geste de ${n} clés, ${this.max} au plus`);
    this.fin = instant(cles[n - 1][0]);
    for (const c of this.canaux) {
      const { t, y, m, arrive } = c;
      c.i = 0;
      for (let i = 0; i < n; i++) {
        t[i] = instant(cles[i][0]);
        y[i] = i === 0 ? depart[c.nom] : (cles[i][1] || retour)[c.de];
        if (c.tour && i && !cles[i][1]) y[i] = presDe(y[i], y[i - 1]);
      }
      // une partie du corps en avance ou en retard : ses clés glissent, jamais au-delà du milieu de leur intervalle
      if (c.decale)
        for (let i = 1; i < n - 1; i++) {
          const t0 = instant(cles[i][0]);
          const place = c.decale < 0 ? t0 - instant(cles[i - 1][0]) : instant(cles[i + 1][0]) - t0;
          t[i] = t0 + Math.sign(c.decale) * Math.min(Math.abs(c.decale), place * 0.45);
        }
      // vitesse d'entrée : l'élan déborde un peu puis s'use ; bornée pour ne pas faire de boucle
      const h0 = t[1] - t[0];
      const v = Math.max(-c.vMax, Math.min(c.vMax, vitesse?.[c.nom] || 0));
      m[0] = v;
      if (h0 * Math.abs(v) > c.vMax * 0.3) m[0] = (Math.sign(v) * c.vMax * 0.3) / h0;
      m[n - 1] = 0;
      arrive[n - 1] = 0;
      for (let i = 1; i < n - 1; i++) {
        const a = t[i] - t[i - 1];
        const b = t[i + 1] - t[i];
        const d0 = (y[i] - y[i - 1]) / a;
        const d1 = (y[i + 1] - y[i]) / b;
        if (cles[i][2] === 'choc') {
          m[i] = 0;
          arrive[i] = d0 * 1.7;
          continue;
        }
        if (d0 * d1 <= 0) {
          m[i] = arrive[i] = 0;
          continue;
        }
        const w = (3 * (a + b)) / ((2 * b + a) / d0 + (b + 2 * a) / d1);
        const borne = 3 * Math.min(Math.abs(d0), Math.abs(d1));
        m[i] = arrive[i] = Math.sign(w) * Math.min(borne, Math.abs(w) * (cles[i][2] ?? 1));
      }
    }
    return this;
  }

  // pose à l'instant t, et sa vitesse
  lire(t, out, vitesse) {
    for (const c of this.canaux) {
      const T = c.t;
      if (t < T[c.i]) c.i = 0;
      while (c.i < this.n - 2 && t >= T[c.i + 1]) c.i++;
      const i = c.i;
      const h = T[i + 1] - T[i];
      const u = Math.min(1, Math.max(0, (t - T[i]) / h));
      const u2 = u * u;
      const u3 = u2 * u;
      const a = c.y[i];
      const d = c.y[i + 1] - a;
      const m0 = c.m[i] * h;
      const m1 = c.arrive[i + 1] * h;
      out[c.nom] = a + d * (3 * u2 - 2 * u3) + m0 * (u3 - 2 * u2 + u) + m1 * (u3 - u2);
      if (vitesse) vitesse[c.nom] = t > T[this.n - 1] ? 0 : (d * (6 * u - 6 * u2) + m0 * (3 * u2 - 4 * u + 1) + m1 * (3 * u2 - 2 * u)) / h;
    }
    return out;
  }

  // chemin parcouru par un canal de vitesse entre les instants a et b
  somme(nom, a, b, pas = 1 / 90) {
    const c = this.canaux.find((k) => k.nom === nom);
    const n = Math.max(1, Math.ceil((b - a) / pas));
    let s = 0;
    for (let i = 0; i < n; i++) s += this.valeur(c, a + ((i + 0.5) * (b - a)) / n);
    return b > a ? (s * (b - a)) / n : 0;
  }

  valeur(c, t) {
    let i = 0;
    while (i < this.n - 2 && t >= c.t[i + 1]) i++;
    const h = c.t[i + 1] - c.t[i];
    const u = Math.min(1, Math.max(0, (t - c.t[i]) / h));
    const u2 = u * u;
    const u3 = u2 * u;
    return c.y[i] + (c.y[i + 1] - c.y[i]) * (3 * u2 - 2 * u3) + c.m[i] * h * (u3 - 2 * u2 + u) + c.arrive[i + 1] * h * (u3 - u2);
  }
}

// retour au calme sans à-coup : ressort sans rebond, qui repart de la vitesse du geste (k : 1/s)
export function rejoindre(pose, vitesse, but, noms, k, dt) {
  const e = Math.exp(-k * dt);
  for (const n of noms) {
    const x = pose[n] - but[n];
    const j = (vitesse[n] + k * x) * dt;
    vitesse[n] = (vitesse[n] - k * j) * e;
    pose[n] = but[n] + (x + j) * e;
  }
}
