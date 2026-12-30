// Collisions et caméra d'une structure en boîtes (plan.js). Module pur.
//   Batisse : ce que la navigation attend d'un ensemble bâti (navigation.js, setBati) : sol, mur, pousser ; plus le plafond.
//   VueInterieure : l'angle et le recul de la caméra, pour qu'elle reste du même côté des murs que le joueur.
import { DEHORS, EGOUT, sousToit } from './plan.js';

const MARCHE = 0.4; // m : ce que le joueur monte seul (tuning.js, stepUp)
const CORPS = 1.5; // m : hauteur qui se cogne aux murs et aux linteaux
export const TETE = 1.55; // m : hauteur gardée sous un plafond (le personnage mesure 1,53 m coiffé)
const BORD = 45; // m : fin du monde blanc autour de l'origine

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

const MARCHES = new Set(['escalier', 'perron', 'coin']);
const PRES = 0.6; // m : plus près du corps, la caméra ne montre plus le personnage

export class Batisse {
  constructor(volumes) {
    this.solides = volumes.filter((b) => !b.decor);
    // pour la caméra : ce qui l'arrête, et ce qu'elle voit au travers
    this.pleins = this.solides.filter((b) => !b.fin);
    this.fins = this.solides.filter((b) => b.fin && !b.invisible);
    this.bloc = { x: 0, z: 0, r: 0 }; // obstacle rendu à la navigation : toujours le même objet
  }

  // plus haute surface atteignable depuis les pieds ; le terrain blanc partout ailleurs
  sol(x, z, pieds) {
    let y = 0;
    for (const b of this.solides) if (b.y1 > y && b.y1 <= pieds + MARCHE && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) y = b.y1;
    return y;
  }

  // boîte la plus enfoncée dans le cercle, à hauteur du corps, ou null
  mur(x, z, rayon, pieds) {
    let best = rayon;
    let o = null;
    for (const b of this.solides) {
      if (b.y1 <= pieds + MARCHE || b.y0 >= pieds + CORPS) continue;
      const px = borne(x, b.x0, b.x1);
      const pz = borne(z, b.z0, b.z1);
      let dx = x - px;
      let dz = z - pz;
      let d = Math.hypot(dx, dz);
      if (d >= best) continue;
      if (d < 1e-6) {
        // dedans : on sort par la face la plus proche
        const s = [[x - b.x0, -1, 0], [b.x1 - x, 1, 0], [z - b.z0, 0, -1], [b.z1 - z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
        [d, dx, dz] = [-s[0], s[1], s[2]];
      } else {
        dx /= d;
        dz /= d;
      }
      best = d;
      o = this.bloc;
      [o.x, o.z, o.d, o.gx, o.gz] = [px, pz, d, dx, dz];
    }
    return o;
  }

  pousser(pos, rayon, pieds) {
    for (let i = 0; i < 3; i++) {
      const o = this.mur(pos.x, pos.z, rayon, pieds);
      if (!o) break;
      pos.x += o.gx * (rayon - o.d + 1e-5);
      pos.z += o.gz * (rayon - o.d + 1e-5);
    }
    pos.x = borne(pos.x, -BORD, BORD);
    pos.z = borne(pos.z, -BORD, BORD);
  }

  dedans(x, y, z) {
    return x > DEHORS.x0 && x < DEHORS.x1 && z > DEHORS.z0 && z < DEHORS.z1 && y < sousToit(z);
  }

  // dessous du plafond, de la poutre ou du toit au-dessus de la tête (Infinity dehors)
  plafond(x, z, rayon, pieds) {
    let y = this.dedans(x, pieds + 1, z) ? sousToit(z) : Infinity;
    for (const b of this.solides) {
      if (b.y0 < pieds + 1.2 || b.y0 >= y) continue;
      const dx = x - borne(x, b.x0, b.x1);
      const dz = z - borne(z, b.z0, b.z1);
      if (dx * dx + dz * dz < rayon * rayon) y = b.y0;
    }
    return y;
  }

  // Le moteur du joueur ne connaît pas les plafonds (il n'y en a pas dans la carte) : à appeler après Player.update.
  // La tête touche : le joueur redescend.
  cogner(joueur) {
    const m = joueur.motor;
    if (m.grounded) return false;
    const y = this.plafond(m.x, m.z, joueur.radius, m.y) - TETE;
    if (m.y <= y) return false;
    m.y = y;
    if (m.py !== undefined) m.py = Math.min(m.py, y);
    m.vy = Math.min(m.vy, 0);
    joueur.pos.y = Math.min(joueur.pos.y, y);
    joueur.sync();
    return true;
  }

  // Distance libre depuis o dans la direction d (unitaire), au plus max ; marge gardée autour des boîtes (réduite si o est
  // déjà plus près). Les pièces fines n'arrêtent pas le regard, mais on ne s'arrête jamais dedans.
  libre(o, d, max, marge = 0.12) {
    let t = max;
    const entree = (b, m) => {
      let a = 0;
      let z = Infinity;
      for (const [k, lo, hi] of [[0, b.x0, b.x1], [1, b.y0, b.y1], [2, b.z0, b.z1]]) {
        if (Math.abs(d[k]) < 1e-9) {
          if (o[k] <= lo - m || o[k] >= hi + m) return null;
          continue;
        }
        const p = (lo - m - o[k]) / d[k];
        const q = (hi + m - o[k]) / d[k];
        a = Math.max(a, Math.min(p, q));
        z = Math.min(z, Math.max(p, q));
      }
      return z > a + 1e-9 ? [a, z] : null;
    };
    const voir = (b) => {
      // (le plus grand écart sur un axe, pas la distance droite : sinon, en biais d'un angle, o serait dans la boîte élargie)
      const e = Math.max(Math.abs(o[0] - borne(o[0], b.x0, b.x1)), Math.abs(o[1] - borne(o[1], b.y0, b.y1)), Math.abs(o[2] - borne(o[2], b.z0, b.z1)));
      if (e < 1e-6) return;
      const s = entree(b, Math.min(marge, e * 0.6));
      if (s && s[0] < t) t = s[0];
    };
    // en plongée, le regard passe au ras des marches et du rebord que l'on monte : ils n'arrêtent que la caméra qui
    // finirait dedans
    const passants = [...this.fins];
    for (const b of this.pleins) {
      if (d[1] > 0.12 && (MARCHES.has(b.piece) || (b.y1 < o[1] + 0.2 && b.y1 > o[1] - 0.3))) passants.push(b);
      else voir(b);
    }
    if (this.dedans(o[0], o[1], o[2])) {
      // sous les deux pans du toit
      const k = (sousToit(0) - sousToit(1)) || 1e-9;
      const n = Math.hypot(1, k);
      for (const s of [-1, 1]) {
        const v = (d[1] + s * k * d[2]) / n;
        const reste = (sousToit(0) - o[1] - s * k * o[2]) / n - marge;
        if (v > 1e-9) t = Math.min(t, Math.max(0, reste) / v);
      }
    } else voir({ x0: DEHORS.x0, x1: DEHORS.x1, z0: DEHORS.z0, z1: DEHORS.z1, y0: EGOUT, y1: sousToit(0) });
    for (let i = 0; i < 4; i++) {
      let recule = false;
      for (const b of passants) {
        const s = entree(b, 0.12);
        if (s && s[0] > 1e-6 && t > s[0] && t < s[1]) {
          t = s[0];
          recule = true;
        }
      }
      if (!recule) break;
    }
    return t;
  }
}

const VISE = 0.3; // m au-dessus des pieds : point d'où part la caméra (Game.frame, rig.target)
const RECUL = 3.4; // m : près d'un mur, la caméra monte juste assez pour garder ce recul
const HAUT = 1.42; // rad : plongée la plus forte
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export class VueInterieure {
  constructor(batisse) {
    this.b = batisse;
    this.pieds = { x: 0, y: 0, z: 0 };
    this.dt = 0;
    this.voulu = 14; // m : recul choisi par le joueur (molette)
    this.p = null;
    this.d = null;
  }

  static dir(yaw, pitch) {
    const c = Math.cos(pitch);
    return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
  }

  // regard le plus plongeant sans y être obligé : bas sous un plafond bas, plus haut dans la grande salle, libre dehors
  regard() {
    const P = this.pieds;
    const h = this.b.plafond(P.x, P.z, 0.3, P.y) - P.y;
    return h === Infinity ? HAUT : borne(0.32 + (h - 3) * 0.05, 0.32, 0.48);
  }

  // le point suivi traîne derrière le joueur : il ne doit pas rester de l'autre côté d'une cloison
  ramener(focus) {
    const P = this.pieds;
    const o = [P.x, P.y + VISE, P.z];
    const v = [focus.x - o[0], focus.y - o[1], focus.z - o[2]];
    const L = Math.hypot(...v);
    if (L < 1e-4) return;
    const t = this.b.libre(o, v.map((c) => c / L), L, 0.2);
    if (t < L) {
      focus.x = o[0] + (v[0] / L) * t;
      focus.y = o[1] + (v[1] / L) * t;
      focus.z = o[2] + (v[2] / L) * t;
    }
  }

  // plongée de la caméra (CameraRig.update) : la plus proche de celle du joueur qui laisse assez de recul
  angle(focus, yaw, pitch) {
    this.ramener(focus);
    this.f = focus;
    let but = pitch;
    // regard vers le haut : la caméra reste au ras du sol, on n'y touche pas
    if (pitch >= 0.12) {
      const base = Math.min(pitch, this.regard());
      const assez = Math.min(this.voulu, RECUL);
      let long = -1;
      for (let p = base; p <= HAUT + 0.039; p += 0.04) {
        const t = this.mesure(yaw, p, assez);
        if (t > long + 0.02) [long, but] = [t, p];
        if (t >= assez - 1e-3) break;
      }
    }
    // coincée : elle monte vite, avant de toucher le personnage
    const vif = this.p !== null && but > this.p ? (this.mesure(yaw, this.p, 1.6) < 1.5 ? 30 : 12) : 4;
    this.p = this.p === null ? but : this.p + (but - this.p) * damp(vif, this.dt);
    return this.p;
  }

  mesure(yaw, pitch, max) {
    const f = this.f;
    if (pitch < 0.12) {
      // au ras du sol (CameraRig garde alors 0,6 m sous la caméra) : ce qui compte est le recul à plat
      return this.b.libre([f.x, this.pieds.y + 0.6, f.z], VueInterieure.dir(yaw, 0), max) / Math.cos(pitch);
    }
    return this.b.libre([f.x, f.y, f.z], VueInterieure.dir(yaw, pitch), max);
  }

  // la caméra est-elle dans le corps (en travers d'une porte) ? On cache alors le personnage, le temps de passer
  dansLeCorps(c) {
    const P = this.pieds;
    return Math.hypot(c.x - P.x, c.y - borne(c.y, P.y + 0.2, P.y + 1.3), c.z - P.z) < PRES;
  }

  // recul de la caméra : jamais plus que la place libre ; elle s'éloigne en douceur
  distance(yaw, pitch) {
    const t = this.mesure(yaw, pitch, this.voulu + 2);
    this.d = this.d === null || t < this.d ? t : this.d + (t - this.d) * damp(4, this.dt);
    return this.d;
  }
}
