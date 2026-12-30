// Ce que le buffle envoie au loin, sans THREE : les lames de feu que sa hache jette, la faille qui court dans la terre, le bloc
// qu'il arrache et frappe, et le vol de sa hache, qui revient dans sa main. Ici, la place de chaque chose et qui elle touche ;
// ce qu'on en voit : gameplay/effetsTirs.js. Rien n'est créé d'une image à l'autre.
//
// Règle d'équité : une chose lancée part droit vers la place qu'avait le joueur à l'engagement, et ne la corrige plus.
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const lisse = (u) => u * u * (3 - 2 * u);
export const TIRS = {
  // v : m/s ; demi : demi-largeur (m) ; epais : demi-épaisseur (m) ; haut : milieu au-dessus du sol (m) ; loin : portée (m)
  lame: { v: 17, demi: 1.75, epais: 0.32, haut: 1.0, loin: 19, degats: 2, vol: 7, envol: 5, garde: 'arrete' },
  fend: { v: 21, demi: 0.42, epais: 0.4, haut: 1.3, loin: 22, degats: 3, vol: 6, envol: 7, garde: 'ecrase' },
  faille: { v: 15, demi: 0.85, epais: 0.55, haut: 0, loin: 17, degats: 3, vol: 4, envol: 10, garde: 'ecrase' },
  roc: { v: 21, demi: 0.7, epais: 0.7, haut: 1, loin: 30, souffle: 1.75, degats: 3, vol: 8, envol: 7, garde: 'ecrase', poids: 9 },
};
export const HACHE = { rayon: 1.3, haut: 1.1, centre: 1.35, degats: 3, vol: 7, envol: 6, garde: 'arrete' };
const N = 10;

export class Tirs {
  constructor() {
    this.liste = Array.from({ length: N }, () => ({ vif: false, forme: '', x: 0, y: 0, z: 0, x0: 0, z0: 0, dx: 0, dz: 0, l: 0, t: 0, incl: 0, vy: 0, v: 0, sol: 0, touche: false, fait: 0, n: 0 }));
    this.n = 0;
  }

  vider() {
    for (const o of this.liste) o.vif = false;
  }

  get actifs() {
    let n = 0;
    for (const o of this.liste) if (o.vif) n++;
    return n;
  }

  // cap : vers où ; incl (rad) : la lame de feu penche ; d (m) : distance visée (roc)
  naitre(forme, x, y, z, cap, { incl = 0, d = 8, sol = 0 } = {}) {
    const F = TIRS[forme];
    const o = this.liste.find((k) => !k.vif) || this.liste[0];
    Object.assign(o, { vif: true, forme, x, y, z, x0: x, z0: z, dx: Math.sin(cap), dz: Math.cos(cap), l: 0, t: 0, incl, v: F.v, vy: 0, sol, touche: false, fait: 0, n: ++this.n });
    if (forme === 'roc') {
      // tir tendu : il retombe là où était sa proie, à hauteur de poitrine
      const T = Math.max(0.2, d / F.v);
      o.vy = (sol + 0.9 - y) / T + (F.poids * T) / 2;
    }
    return o;
  }

  // temps avant qu'une chose lancée n'arrive sur j s'il ne bouge pas (Infinity : elle passera à côté). Pour les joueurs simulés
  arrive(o, j) {
    const F = TIRS[o.forme];
    const ex = j.x - o.x;
    const ez = j.z - o.z;
    const av = ex * o.dx + ez * o.dz;
    if (av < -0.5 || Math.abs(ex * o.dz - ez * o.dx) > F.demi + 0.6) return Infinity;
    return Math.max(0, av - F.epais) / o.v;
  }

  /**
   * j : { x, y, z, r, h } ; sol(x, z) : hauteur ; libre(x, z, y) : rien ne barre la route
   * dire(type, o) : ce qui arrive (jaillit, eclate, meurt) ; touche(o, F) : elle atteint le joueur
   */
  avancer(dt, j, touchable, sol, libre, dire, touche) {
    for (const o of this.liste) {
      if (!o.vif) continue;
      const F = TIRS[o.forme];
      const pas = o.v * dt;
      o.t += dt;
      o.l += pas;
      o.x += o.dx * pas;
      o.z += o.dz * pas;
      const s = sol(o.x, o.z);
      const chute = o.sol - s;
      if (o.forme === 'roc') {
        o.y += o.vy * dt - (F.poids * dt * dt) / 2;
        o.vy -= F.poids * dt;
      } else {
        o.sol += (s - o.sol) * (1 - Math.exp(-18 * dt));
        o.y += (o.sol + F.haut - o.y) * (1 - Math.exp(-9 * dt));
      }
      const mur = !Number.isFinite(s) || (o.l > 1 && !libre(o.x, o.z, o.y));
      const fini = mur || o.l > F.loin || (o.forme === 'roc' ? o.y < s + 0.3 : Math.abs(chute) > 2.2);
      // il court sous terre et perce tous les mètres
      if (o.forme === 'faille' && !mur) for (; o.fait < o.l; o.fait += 1.05) dire('jaillit', o);
      if (touchable && !o.touche) {
        const ex = j.x - o.x;
        const ez = j.z - o.z;
        const av = ex * o.dx + ez * o.dz;
        const cote = ex * o.dz - ez * o.dx;
        let porte = av < F.epais + j.r && av > -pas - F.epais - j.r && Math.abs(cote) < F.demi + j.r * 0.6;
        if (porte && o.forme === 'lame') {
          const y = o.y + cote * Math.tan(o.incl); // la lame penche : d'un côté elle passe plus haut
          porte = y > j.y - 0.35 && y < j.y + j.h + 0.35;
        } else if (porte && o.forme === 'faille') porte = j.y - sol(j.x, j.z) < 1.5;
        else if (porte && o.forme === 'roc') porte = o.y > j.y - 0.7 && o.y < j.y + j.h + 0.7;
        if (!porte && o.forme === 'roc' && fini) porte = Math.hypot(ex, ez) < F.souffle + j.r;
        if (porte) {
          // au travers d'une esquive : il poursuit sa course
          if (touche(o, F) === false) continue;
          o.touche = true;
          if (o.forme === 'roc') {
            o.vif = false;
            dire('eclate', o);
            continue;
          }
        }
      }
      if (fini) {
        o.vif = false;
        dire(o.forme === 'roc' ? 'eclate' : 'meurt', o);
      }
    }
  }
}

/**
 * Le vol de la hache : elle file droit à travers la place qu'avait le joueur, s'attarde un battement en tournoyant au bout de sa
 * course, puis revient à la main par là où le joueur se trouve à cet instant. Deux passages, deux esquives.
 */
const FREIN = 0.24; // s : sa rotation meurt avant la main
export class VolHache {
  constructor() {
    this.vif = false;
    this.p = { x: 0, y: 0, z: 0, tour: 0 };
    this._q = { x: 0, y: 0, z: 0, tour: 0 };
  }

  // (x, y, z) : milieu de la hache au départ ; tour : cap de la hampe ; duree : jusqu'à la main ; longueur : jusqu'au bout de sa course
  partir(x, y, z, cap, tour, duree, longueur, finTour) {
    Object.assign(this, { vif: true, t: 0, x0: x, y0: y, z0: z, cap, tour0: tour, duree, longueur, aller: duree * 0.43, touche: 0 });
    this.x1 = x + Math.sin(cap) * longueur;
    this.z1 = z + Math.cos(cap) * longueur;
    this.xk = this.x1;
    this.zk = this.z1;
    this.vise = false;
    // un nombre de tours tel qu'elle arrive dans le bon sens
    const n = Math.round((duree * 27 + tour - finTour) / (Math.PI * 2));
    this.w = this.w1 = (finTour + Math.PI * 2 * n - tour) / duree;
  }

  // au bout de sa course : elle reviendra par (x, z), vers la main (mx, mz)
  viser(x, z, mx, mz, finTour) {
    this.vise = true;
    // il a pu se tourner entre-temps : elle se recale sur sa main
    const ici = this.tour0 + this.w * this.aller;
    // elle ralentit sur la fin : la main la cueille presque arrêtée
    const reste = this.duree - this.aller - FREIN / 2;
    const n = Math.round((this.w * reste + ici - finTour) / (Math.PI * 2));
    this.w1 = (finTour + Math.PI * 2 * n - ici) / reste;
    const w = 0.5;
    const k = 1 / (2 * w * (1 - w));
    let kx = (x - (1 - w) ** 2 * this.x1 - w * w * mx) * k;
    let kz = (z - (1 - w) ** 2 * this.z1 - w * w * mz) * k;
    const cx = (this.x1 + mx) / 2;
    const cz = (this.z1 + mz) / 2;
    const l = Math.hypot(kx - cx, kz - cz);
    if (l > 11) {
      kx = cx + ((kx - cx) / l) * 11;
      kz = cz + ((kz - cz) / l) * 11;
    }
    this.xk = kx;
    this.zk = kz;
  }

  // place à l'instant t du vol, la main étant en (mx, my, mz)
  place(t, mx, my, mz, sol, out) {
    let y;
    if (t < this.aller) {
      const s = 1 - (1 - t / this.aller) ** 1.9;
      out.x = this.x0 + (this.x1 - this.x0) * s;
      out.z = this.z0 + (this.z1 - this.z0) * s;
      y = sol(out.x, out.z) + HACHE.haut;
      const k = lisse(borne(t / 0.2, 0, 1));
      out.y = this.y0 + (y - this.y0) * k;
    } else {
      const u = borne((t - this.aller) / (this.duree - this.aller), 0, 1) ** 1.75;
      const a = (1 - u) * (1 - u);
      const b = 2 * u * (1 - u);
      out.x = a * this.x1 + b * this.xk + u * u * mx;
      out.z = a * this.z1 + b * this.zk + u * u * mz;
      y = sol(out.x, out.z) + HACHE.haut;
      out.y = y + (my - y) * lisse(borne((u - 0.6) / 0.4, 0, 1));
    }
    const f = this.vise ? borne(t - this.duree + FREIN, 0, FREIN) : 0;
    out.tour = this.tour0 + this.w * Math.min(t, this.aller) + this.w1 * (Math.max(0, Math.min(t, this.duree) - this.aller) - (f * f) / (2 * FREIN));
    return out;
  }

  // temps avant qu'elle ne passe sur j (joueurs simulés)
  arrive(j, mx, my, mz, sol) {
    if (!this.vif) return Infinity;
    for (let k = 0; k < 0.7 && this.t + k < this.duree; k += 0.02) {
      const p = this.place(this.t + k, mx, my, mz, sol, this._q);
      if (Math.hypot(p.x - j.x, p.z - j.z) < HACHE.rayon + 0.2) return k;
    }
    return Infinity;
  }
}
