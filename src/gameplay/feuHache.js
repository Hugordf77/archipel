// Le feu et les étincelles de la hache du buffle : ce qui naît, où, et combien. Ne connaît ni le buffle ni le monde : on lui donne
// des places et des vitesses (gameplay/effetsBuffle.js dans le jeu, captures/blender/buffle/jeu/feu.html au banc).
import { FEU, FeuCoup, RUBAN_FEU, TEX_FEU, VIE_RUBAN } from '../render/feuCoup.js';
import { Etincelles } from '../render/etincelles.js';
import { TraineeLame } from '../entities/character/traineeLame.js';

const alea = (a, b) => a + Math.random() * (b - a);
// sortes d'étincelles : fine (le gros de la gerbe), longue (rare, vive, elle éclate), poussière (tout près du choc)
const FINE = { large: 0.006, pose: 0.055, eclat: 0.05, poids: 13, frottement: 1.5 };
const LONGUE = { large: 0.011, pose: 0.08, eclat: 0.4, poids: 11, frottement: 0.9 };
const POUDRE = { large: 0.004, pose: 0.03, eclat: 0, poids: 5, frottement: 5 };
const MEULE = { large: 0.0055, pose: 0.06, eclat: 0.12, poids: 12, frottement: 1.6 };

export class FeuHache {
  constructor() {
    this.uT = { value: 0 };
    this.ruban = new TraineeLame({ fragment: RUBAN_FEU, vie: VIE_RUBAN, n: 170, uniforms: { ...TEX_FEU, uT: this.uT } });
    this.feu = new FeuCoup();
    this.fils = new Etincelles();
    this.maillages = [this.ruban.mesh, this.feu.mesh, this.fils.mesh];
    this.bout = null; // place du fer à l'image d'avant
    this.reste = this.resteE = this.lueurT = this.sillon = this.gicle = 0;
  }

  update(dt, pipeline, camera, origine) {
    this.uT.value = (this.uT.value + dt) % 200;
    this.feu.update(dt, pipeline, camera, origine);
    this.fils.update(dt, pipeline, camera, origine);
  }

  // une étincelle au hasard des trois sortes ; v : l'élan du lot
  etincelle(x, y, z, vx, vy, vz, chaleur, sol) {
    const q = Math.random();
    if (q < 0.12) this.fils.naitre(x, y, z, vx * 1.25, vy * 1.2, vz * 1.25, alea(0.55, 1.25), chaleur, sol, LONGUE);
    else if (q < 0.75) this.fils.naitre(x, y, z, vx, vy, vz, alea(0.3, 0.9), chaleur * alea(0.8, 1), sol, FINE);
    else this.fils.naitre(x, y, z, vx * 1.4, vy * 1.3, vz * 1.4, alea(0.12, 0.35), chaleur, sol, POUDRE);
  }

  /** Gerbe d'un choc : la plupart filent près du sol en éventail, quelques-unes montent très haut. (dx, dz) : le sens du coup. */
  gerbe(x, y, z, n, force = 1, dx = 0, dz = 0, sol = -1e6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const haut = Math.random() ** 1.6;
      const v = (3 + 12 * Math.random() ** 1.8) * force;
      const h = Math.cos(haut * 1.35);
      this.etincelle(x, y, z, Math.cos(a) * v * h + dx * 5, Math.sin(haut * 1.35) * v + 0.8, Math.sin(a) * v * h + dz * 5, alea(0.66, 1.02), sol);
    }
  }

  /** Le fer a balayé `arc` (arcLame.js) pendant dt : des langues partent avec lui, des étincelles s'en arrachent. Rend le bout du fer. */
  passage(arc, dt, fort) {
    const F = this.feu;
    for (const s of arc) {
      const p = s.pointe;
      const a = this.bout;
      if (a) {
        const d = Math.min(1.5, Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]));
        const k = d > 1e-4 ? 1 / d : 0;
        const [ux, uy, uz] = [(p[0] - a[0]) * k, (p[1] - a[1]) * k, (p[2] - a[2]) * k];
        for (this.reste += d * 7 * fort; this.reste >= 1; this.reste--) {
          const u = Math.random();
          const w = 1 - 0.42 * Math.random() ** 1.5; // le long du fer, surtout au bout
          const v = alea(2.5, 8);
          F.naitre(FEU.langue, s.base[0] + (p[0] - s.base[0]) * w - ux * d * u, s.base[1] + (p[1] - s.base[1]) * w - uy * d * u, s.base[2] + (p[2] - s.base[2]) * w - uz * d * u,
            ux * v + alea(-0.7, 0.7), uy * v + alea(-0.2, 1), uz * v + alea(-0.7, 0.7), alea(0.24, 0.55), -3.2, 2.6, alea(0.18, 0.42) * (0.7 + 0.4 * fort), alea(0.08, 0.26), alea(0.6, 1.1));
        }
        for (this.resteE += d * 16 * fort; this.resteE >= 1; this.resteE--) {
          const u = Math.random();
          const v = alea(4, 17);
          // elles partent en tangente, un peu vers l'extérieur du cercle
          const o = alea(0, 4);
          const l = Math.hypot(p[0] - s.base[0], p[1] - s.base[1], p[2] - s.base[2]) || 1;
          this.etincelle(p[0] - ux * d * u, p[1] - uy * d * u, p[2] - uz * d * u, ux * v + ((p[0] - s.base[0]) / l) * o + alea(-1.4, 1.4), uy * v + ((p[1] - s.base[1]) / l) * o + alea(-0.8, 1.8), uz * v + ((p[2] - s.base[2]) / l) * o + alea(-1.4, 1.4), alea(0.62, 0.98), this.solBas ?? -1e6);
        }
      } else this.bout = [0, 0, 0];
      this.bout[0] = p[0];
      this.bout[1] = p[1];
      this.bout[2] = p[2];
    }
    const p = this.bout;
    if (p && (this.lueurT -= dt) <= 0) {
      this.lueurT = 0.035;
      F.naitre(FEU.lueur, p[0], p[1], p[2], 0, 0, 0, 0.2, 0, 1, 1.2 * fort, 0.5, 0.4);
    }
    return p;
  }

  /** Le fer s'écrase au sol : l'éclair, l'explosion, les langues jetées en couronne, la gerbe, puis la terre qui couve et fume. */
  brasier(x, y, z, grand = 1) {
    const F = this.feu;
    F.naitre(FEU.brulure, x, y + 0.05, z, 0, 0, 0, 7, 0, 1, 1.25 * grand, 0.35, 1, y);
    F.naitre(FEU.lueur, x, y + 0.5, z, 0, 0, 0, 0.13, 0, 1, 2.2 * grand, 1, 1.5); // l'éclair
    F.naitre(FEU.lueur, x, y + 0.7, z, 0, 0.6, 0, 0.6, 0, 1, 2.8 * grand, 1.4, 0.8);
    for (let i = 0; i < 4; i++) F.naitre(FEU.fumee, x + alea(-0.4, 0.4), y + 0.6, z + alea(-0.4, 0.4), alea(-0.5, 0.5), alea(1.1, 2.4), alea(-0.5, 0.5), alea(1.1, 1.9), -0.5, 1.6, alea(0.6, 0.9) * grand, alea(0.8, 1.4), 0, y);
    for (let i = 0; i < 5; i++) F.naitre(FEU.bouffee, x + alea(-0.25, 0.25), y + alea(0.25, 0.6), z + alea(-0.25, 0.25), alea(-0.9, 0.9), alea(1.6, 4.2), alea(-0.9, 0.9), alea(0.4, 0.75), -2, 2.8, alea(0.45, 0.75) * grand, alea(0.5, 1), alea(0.9, 1.1), y);
    // jets : bas et longs, quelques-uns vers le ciel
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + alea(-0.25, 0.25);
      const e = Math.random() ** 1.7 * 1.25;
      const v = alea(5, 13) * grand;
      F.naitre(FEU.langue, x + Math.cos(a) * 0.25, y + 0.15, z + Math.sin(a) * 0.25, Math.cos(a) * v * Math.cos(e), Math.sin(e) * v + 0.6, Math.sin(a) * v * Math.cos(e), alea(0.3, 0.65), 2, 3.6, alea(0.16, 0.36) * grand, alea(0.1, 0.3), alea(0.62, 1.1), y);
    }
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = alea(0.1, 0.9) * grand;
      F.naitre(FEU.flamme, x + Math.cos(a) * r, y - 0.03, z + Math.sin(a) * r, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8, alea(0.5, 1.3), 0, 3, alea(0.25, 0.62) * grand, 0.1, alea(0.9, 1.1), y - 0.06);
    }
    this.gerbe(x, y + 0.1, z, 260, 1.2, 0, 0, y);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = alea(0.3, 2.2);
      F.naitre(FEU.braise, x, y + 0.3, z, Math.cos(a) * v, alea(1.2, 4.2), Math.sin(a) * v, alea(1.2, 2.8), -0.7, 0.8, alea(0.012, 0.024), 0, alea(0.6, 0.95), y);
    }
  }

  /** Il touche (chair ou bouclier) : court, sec, dans le sens du coup. */
  touche(x, y, z, dx, dz, lourd) {
    const F = this.feu;
    F.naitre(FEU.lueur, x, y, z, 0, 0, 0, 0.12, 0, 1, 1.3, 0.8, 1.2);
    for (let i = lourd ? 9 : 5; i > 0; i--) F.naitre(FEU.langue, x, y, z, dx * 5 + alea(-3, 3), alea(-0.5, 4), dz * 5 + alea(-3, 3), alea(0.18, 0.38), -2, 3.4, alea(0.12, 0.24), alea(0.05, 0.2), alea(0.9, 1.1));
    this.gerbe(x, y, z, lourd ? 90 : 50, lourd ? 1 : 0.75, dx, dz);
  }

  /** Le fer traîné : la meule. Une queue de coq d'étincelles, un sillon de braises, des flammes quand il va vite. Rend vrai quand il faut une motte. */
  racle(R, y, dt, flammes) {
    const vite = Math.min(1, R.v / 9);
    const l = Math.min(1.2, R.v * dt);
    for (this.gicle += l * R.k * (44 + 34 * vite) + dt * 40 * vite; this.gicle >= 1; this.gicle--) {
      const v = alea(0.35, 1.1) * Math.min(R.v, 13) + 1;
      const e = alea(0.15, 0.95);
      const c = alea(-0.35, 0.35);
      const u = Math.random() * l;
      this.fils.naitre(R.x - R.ux * u, y + 0.03, R.z - R.uz * u, -(R.ux + R.uz * c) * v * Math.cos(e), Math.sin(e) * v + 0.4, -(R.uz - R.ux * c) * v * Math.cos(e), alea(0.25, 0.95), alea(0.6, 0.98), y, Math.random() < 0.15 ? LONGUE : MEULE);
    }
    if ((this.sillon += l * R.k) < 0.22) return false;
    this.sillon = 0;
    const F = this.feu;
    F.naitre(FEU.braise, R.x, y + 0.04, R.z, 0, 0, 0, alea(0.9, 1.7), 0, 1, alea(0.016, 0.03), 0, alea(0.55, 0.85), y);
    F.naitre(FEU.lueur, R.x, y + 0.12, R.z, 0, 0, 0, 0.16, 0, 1, 0.5 + 0.5 * vite, 0.2, 0.45);
    if (flammes || vite > 0.7) F.naitre(FEU.flamme, R.x, y - 0.03, R.z, 0, 0, 0, alea(0.5, 1.1), 0, 1, alea(0.16, 0.36), 0.08, alea(0.85, 1.05), y - 0.06);
    return true;
  }
}
