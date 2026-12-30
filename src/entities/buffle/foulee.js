// Pas du buffle, de la marche à la charge : chaque pied se pose et ne glisse plus jusqu'à ce qu'il reparte ; il atterrit
// là où le corps sera. À l'arrêt, un pied resté trop loin de sa place fait un petit pas. Pendant un coup, les appuis sont ceux
// du geste (enjamber) : pied d'appui, fente, pivot. Sans THREE.
export const PIED = { x: 0.5, z: 0.0 }; // place au repos, de part et d'autre de l'axe (m)
const TAU = Math.PI * 2;
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const lisse = (u) => u * u * (3 - 2 * u);

// longueur d'un cycle (deux pas, m), part du cycle pied posé, levée (m) à la vitesse v
export const cycle = (v) => 1.35 + 0.42 * v;
export const appui = (v) => 0.66 - 0.3 * lisse(borne((v - 1.5) / 4, 0, 1));
export const levee = (v) => 0.13 + 0.03 * Math.min(v, 9);

export class Foulee {
  // sol(x, z) : hauteur
  constructor(sol) {
    this.sol = sol;
    this.phase = 0;
    this.evenements = [];
    this.saut = 0; // m : hauteur du corps au-dessus du sol (bond)
  }

  // appui voulu par un geste : le pied part maintenant et se pose dans `duree` s ; son but est redit à chaque image (viser)
  enjamber(c, duree, haut = 0.16) {
    const f = this.pieds[c];
    f.vol = { x: f.x, y: f.y - f.leve, z: f.z, cap: f.cap, plat: f.plat, geste: 0.0001, duree, haut, bx: f.x, bz: f.z, bcap: f.cap };
  }

  // cx, cz : où sera le corps ; le pied y va alors en tournant autour de lui, pas à travers l'autre jambe
  viser(c, x, z, cap, cx, cz) {
    const v = this.pieds[c].vol;
    if (!v?.geste) return;
    v.cx = cx;
    v.cz = cz;
    v.bx = x;
    v.bz = z;
    v.bcap = cap;
  }

  // pendant un geste : seuls bougent les pieds qu'il a fait partir ; un pas de marche entamé se pose
  // pivote : un pied au sol tourne sur place sous le corps qui vire
  tenir(dt, x, z, cap, pivote = false) {
    for (const c of ['D', 'G']) {
      const f = this.pieds[c];
      const v = f.vol;
      if (!v) {
        f.plat *= Math.max(0, 1 - dt * 12);
        if (pivote) {
          const e = Math.atan2(Math.sin(cap - f.cap), Math.cos(cap - f.cap));
          f.cap += Math.sign(e) * Math.max(0, Math.abs(e) - 0.45);
        }
        f.leve = this.saut;
        f.y = this.sol(f.x, f.z) + f.leve;
        continue;
      }
      if (!v.geste) {
        this.enjamber(c, 0.16, 0.05);
        const b = this.place(c, x, z, cap);
        this.viser(c, b.x, b.z, cap);
        continue;
      }
      v.geste += dt / v.duree;
      const u = Math.min(1, v.geste);
      const h = lisse(u);
      f.x = v.x + (v.bx - v.x) * h;
      f.z = v.z + (v.bz - v.z) * h;
      if (v.cx !== undefined) {
        v.ox ??= x;
        v.oz ??= z;
        const a0 = Math.atan2(v.x - v.ox, v.z - v.oz);
        const a1 = Math.atan2(v.bx - v.cx, v.bz - v.cz);
        let da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
        if (da < -1.2) da += TAU; // toujours dans le sens du tour
        const r0 = Math.hypot(v.x - v.ox, v.z - v.oz);
        const r = r0 + (Math.hypot(v.bx - v.cx, v.bz - v.cz) - r0) * h;
        f.x = v.ox + (v.cx - v.ox) * h + Math.sin(a0 + da * h) * r;
        f.z = v.oz + (v.cz - v.oz) * h + Math.cos(a0 + da * h) * r;
      }
      f.cap = v.cap + Math.atan2(Math.sin(v.bcap - v.cap), Math.cos(v.bcap - v.cap)) * h;
      f.leve = Math.sin(Math.PI * u) * v.haut + this.saut;
      f.y = v.y + (this.sol(f.x, f.z) - v.y) * h + f.leve;
      f.plat = v.plat * (1 - h) + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.3)) * (u < 0.77 ? 1 : 0) - 0.16 * lisse(borne((u - 0.6) / 0.4, 0, 1));
      if (u >= 1) this.atterrir(c, 2);
    }
    this.racle = null;
  }

  place(cote, x, z, cap, serre = 1) {
    const s = (cote === 'G' ? 1 : -1) * PIED.x * serre;
    const c = Math.cos(cap);
    const n = Math.sin(cap);
    return { x: x + s * c + PIED.z * n, z: z - s * n + PIED.z * c };
  }

  poser(x, z, cap) {
    this.pieds = {};
    for (const c of ['D', 'G']) {
      const p = this.place(c, x, z, cap);
      this.pieds[c] = { x: p.x, z: p.z, y: this.sol(p.x, p.z), cap, leve: 0, plat: 0, vol: null, u: 0 };
    }
  }

  // corps en (x, z), cap donné, vitesse (vx, vz) ; gratte : le pied droit racle le sol (charge)
  avancer(dt, x, z, cap, vx, vz, gratte = 0) {
    const v = Math.hypot(vx, vz);
    const P = this.pieds;
    if (v > 0.3) {
      const S = cycle(v);
      const D = appui(v);
      this.phase = (this.phase + (dt * v) / S) % 1;
      const T = S / v; // durée du cycle
      for (const c of ['D', 'G']) {
        const f = P[c];
        const p = (this.phase + (c === 'D' ? 0.5 : 0)) % 1;
        if (p < D) {
          if (f.vol) this.atterrir(c, v);
          // le talon se décolle avant de partir
          f.plat = lisse(borne((p / D - 0.55) / 0.45, 0, 1)) * (0.35 + 0.05 * Math.min(v, 8));
          f.u = p / D;
        } else {
          if (!f.vol || f.vol.court || f.vol.geste) f.vol = { x: f.x, y: f.y, z: f.z, cap: f.cap, plat: f.plat };
          const u = (p - D) / (1 - D);
          const reste = (1 - u) * (1 - D) * T;
          const avance = reste + (D * T) / 2; // le pied se pose devant : le corps passe au-dessus à mi-appui
          const but = this.place(c, x + vx * avance, z + vz * avance, cap, v > 4 ? 0.62 : 0.85);
          const h = lisse(u);
          f.x = f.vol.x + (but.x - f.vol.x) * h;
          f.z = f.vol.z + (but.z - f.vol.z) * h;
          f.cap = f.vol.cap + Math.atan2(Math.sin(cap - f.vol.cap), Math.cos(cap - f.vol.cap)) * h;
          const s = this.sol(f.x, f.z);
          f.leve = Math.sin(Math.PI * Math.min(1, u * 1.02) ** 0.85) * levee(v);
          f.y = f.vol.y + (s - f.vol.y) * h + f.leve;
          f.plat = f.vol.plat * (1 - lisse(Math.min(1, u * 1.6))) + 0.25 * Math.sin(Math.PI * u) * Math.min(1, v / 5) - 0.28 * lisse(borne((u - 0.6) / 0.4, 0, 1)) * (v < 4 ? 1 : 0.4);
          f.u = u;
        }
      }
      return;
    }
    // à l'arrêt : un pied à la fois rejoint sa place
    const enVol = ['D', 'G'].find((c) => P[c].vol);
    if (!enVol) {
      let pire = 0.22;
      let qui = null;
      for (const c of ['D', 'G']) {
        const b = this.place(c, x, z, cap);
        const e = Math.hypot(b.x - P[c].x, b.z - P[c].z) + 0.35 * Math.abs(Math.atan2(Math.sin(cap - P[c].cap), Math.cos(cap - P[c].cap)));
        if (e > pire) {
          pire = e;
          qui = c;
        }
      }
      if (qui) P[qui].vol = { x: P[qui].x, y: P[qui].y, z: P[qui].z, cap: P[qui].cap, plat: 0, court: 0.0001 };
    }
    for (const c of ['D', 'G']) {
      const f = P[c];
      if (!f.vol) {
        f.plat *= Math.max(0, 1 - dt * 12);
        continue;
      }
      if (!f.vol.court) f.vol = { x: f.x, y: f.y - f.leve, z: f.z, cap: f.cap, plat: f.plat, court: 0.0001 };
      f.vol.court += dt / 0.3;
      const u = Math.min(1, f.vol.court);
      const b = this.place(c, x, z, cap);
      const h = lisse(u);
      f.x = f.vol.x + (b.x - f.vol.x) * h;
      f.z = f.vol.z + (b.z - f.vol.z) * h;
      f.cap = f.vol.cap + Math.atan2(Math.sin(cap - f.vol.cap), Math.cos(cap - f.vol.cap)) * h;
      f.y = f.vol.y + (this.sol(f.x, f.z) - f.vol.y) * h + Math.sin(Math.PI * u) * 0.12;
      f.plat = f.vol.plat * (1 - h);
      if (u >= 1) this.atterrir(c, 1);
    }
    if (gratte > 0 && !P.D.vol) {
      // sabot qui racle, deux fois
      const w = Math.sin(gratte * TAU * 2);
      this.racle = { avance: 0.24 * w, leve: 0.1 * Math.max(0, Math.cos(gratte * TAU * 2)) };
    } else this.racle = null;
  }

  atterrir(c, v) {
    const f = this.pieds[c];
    f.vol = null;
    f.leve = 0;
    f.y = this.sol(f.x, f.z);
    this.evenements.push({ type: 'pas', cote: c, x: f.x, y: f.y, z: f.z, v });
  }

  // montée du bassin (m) et poids d'un côté à l'autre (−1 à droite, 1 à gauche), selon la phase
  rebond(v) {
    if (v <= 0.3) return { y: 0, cote: 0 };
    const m = this.phase - appui(v) / 2;
    const course = lisse(borne((v - 2) / 3, 0, 1));
    return { y: Math.cos(2 * TAU * m) * (0.025 * (1 - course) - 0.06 * course), cote: Math.cos(TAU * m) };
  }
}
