// PETITE FAUNE DES PRÉS (22/12/2026, demande de l'utilisateur : « des sauterelles, des moucherons, des oiseaux pour rendre
// le gameplay dans l'herbe plus réaliste ») : ce qui vit dans l'herbe autour du joueur et réagit à son passage.
// Ici, la seule logique, sans THREE : places, états, trajectoires. Dessin et sons : PetiteFaune.js.
//   - sauterelles : posées dans l'herbe, elles sautent quand on approche (de plus loin si l'on court), parfois en deux
//     bonds, et de temps en temps toutes seules ;
//   - volées d'oiseaux : ils picorent dans le pré, seuls la tête et le dos dépassent ; on approche, ils s'envolent
//     l'un après l'autre, tournent et vont se reposer plus loin ;
//   - essaims de moucherons : nuées à hauteur de buste, qui s'ouvrent quand on les traverse (mouvement dans le shader).
// monde : { sol(x, z) → altitude, herbe(x, z) → { d : densité 0 à 1, h : hauteur (m) } } ; coordonnées absolues.
// qui : { x, z, v (m/s), dx, dz (sens de la marche, unitaire) }. Les sons à jouer s'ajoutent à `sons`.

const TAU = Math.PI * 2;
const entre = (r, a, b) => a + (b - a) * r();
const adouci = (k, dt) => 1 - Math.exp(-k * dt);
const ecartAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// une place dans l'herbe autour du joueur, de rMin à rMax m, plutôt devant lui ; null si aucune en quelques essais
export function placeHerbe(monde, qui, rMin, rMax, r, { dMin = 0.35, essais = 4 } = {}) {
  const devant = Math.atan2(qui.dx || 0, qui.dz || 0);
  for (let i = 0; i < essais; i++) {
    // en marche, un demi-cercle devant ; à l'arrêt, tout autour
    const a = devant + (r() - 0.5) * (qui.v > 0.6 ? Math.PI * 1.1 : TAU);
    const d = Math.sqrt(entre(r, rMin * rMin, rMax * rMax));
    const x = qui.x + Math.sin(a) * d;
    const z = qui.z + Math.cos(a) * d;
    const h = monde.herbe(x, z);
    if (h.d < dMin) continue;
    const y = monde.sol(x, z);
    if (Number.isFinite(y) && y > 0.6) return { x, y, z, h: h.h };
  }
  return null;
}

// --------------------------------------------------------------------------------------------- sauterelles
export const SAUTERELLES = 16;
// 22/12, demande de l'utilisateur (« un peu plus grosses, pour que ce soit plus explicite ») : environ 18 cm au lieu de 8,
// et perchées en haut des brins : à mi-hauteur, elles restaient invisibles à la distance de la caméra
export const TAILLE_S = 2.2;
const PERCHE_S = 0.85; // part de la hauteur d'herbe
const PORTEE_S = 19; // m : au-delà, reprise ailleurs

export class Sauterelles {
  constructor(r = Math.random, n = SAUTERELLES) {
    this.r = r;
    this.liste = Array.from({ length: n }, () => ({
      etat: 'absente', attente: r() * 1.5, x: 0, y: 0, z: 0, cap: r() * TAU, tangage: 0, taille: TAILLE_S * entre(r, 0.85, 1.25), robe: r(),
      peur: entre(r, 0.75, 1.3), t: 0, duree: 1, haut: 0, de: [0, 0, 0], a: [0, 0, 0], bonds: 0, ailes: false,
    }));
    this.neuf = true; // premier semis : tout près permis
  }

  sauter(s, cap, dist, haut, monde, sons, fuite) {
    // arrivée : au sec, et dans l'herbe si possible
    let but = null;
    for (let i = 0; i < 4 && !but; i++) {
      const c = cap + (this.r() - 0.5) * (0.5 + i * 0.8);
      const x = s.x + Math.sin(c) * dist;
      const z = s.z + Math.cos(c) * dist;
      const y = monde.sol(x, z);
      if (!Number.isFinite(y) || y < 0.6 || Math.abs(y - s.y) > 1.6) continue;
      const h = monde.herbe(x, z);
      if (h.d > 0.15 || i === 3) but = { x, y: y + h.h * PERCHE_S * Math.min(1, h.d * 2) + 0.02, z, c };
    }
    if (!but) return false;
    s.etat = 'saut';
    s.t = 0;
    s.haut = haut;
    // un bond suit la pesanteur ; ailes ouvertes, elle plane un peu plus longtemps
    s.ailes = dist > 1.2;
    s.duree = 2 * Math.sqrt((2 * haut) / 9.8) * (s.ailes ? 1.25 : 1);
    s.de[0] = s.x;
    s.de[1] = s.y;
    s.de[2] = s.z;
    s.a[0] = but.x;
    s.a[1] = but.y;
    s.a[2] = but.z;
    s.cap = but.c;
    sons.push({ type: 'saut', x: s.x, z: s.z, force: fuite ? 1 : 0.35 });
    return true;
  }

  update(dt, qui, monde, sons, active = true) {
    const { r } = this;
    for (const s of this.liste) {
      const ex = s.x - qui.x;
      const ez = s.z - qui.z;
      const d = Math.hypot(ex, ez);
      if (s.etat === 'absente' || (s.etat === 'pose' && (d > PORTEE_S || !active))) {
        s.etat = 'absente';
        s.attente -= dt;
        if (!active || s.attente > 0) continue;
        s.attente = entre(r, 0.3, 1.2);
        const p = placeHerbe(monde, qui, this.neuf ? 2.5 : 6, 16, r);
        if (!p) continue;
        s.x = p.x;
        s.z = p.z;
        s.y = p.y + p.h * PERCHE_S + 0.02;
        s.etat = 'pose';
        s.cap = r() * TAU;
        s.tangage = entre(r, -0.15, 0.4);
        s.attente = entre(r, 4, 18);
        s.bonds = 0;
        continue;
      }
      if (s.etat === 'pose') {
        s.attente -= dt;
        const seuil = (1.15 + 0.24 * Math.min(9, qui.v)) * s.peur;
        if (d < seuil || (s.bonds > 0 && s.attente <= 0)) {
          // fuite : loin du joueur, un peu de côté
          if (d < seuil) s.bonds = r() < 0.4 ? 2 : 1;
          s.bonds--;
          const loin = Math.atan2(ex, ez) + (r() - 0.5) * 1.3;
          if (!this.sauter(s, loin, entre(r, 1.5, 3.8), entre(r, 0.5, 1.15), monde, sons, true)) s.attente = 0.4;
        } else if (s.attente <= 0) {
          s.attente = entre(r, 5, 18);
          this.sauter(s, r() * TAU, entre(r, 0.4, 1.1), entre(r, 0.2, 0.45), monde, sons, false);
        }
        continue;
      }
      // en l'air
      s.t = Math.min(1, s.t + dt / s.duree);
      const t = s.t;
      s.x = s.de[0] + (s.a[0] - s.de[0]) * t;
      s.z = s.de[2] + (s.a[2] - s.de[2]) * t;
      s.y = s.de[1] + (s.a[1] - s.de[1]) * t + 4 * s.haut * t * (1 - t);
      s.tangage = -0.75 * (1 - 2 * t); // nez levé au départ, baissé à l'arrivée
      if (t >= 1) {
        s.etat = 'pose';
        s.tangage = entre(r, -0.15, 0.3);
        s.attente = s.bonds > 0 ? entre(r, 0.12, 0.4) : entre(r, 5, 18);
      }
    }
    this.neuf = false;
  }

  // coup d'épée, chute : celles du disque sautent
  effrayer(x, z, rayon, monde, sons) {
    for (const s of this.liste) {
      if (s.etat !== 'pose' || Math.hypot(s.x - x, s.z - z) > rayon) continue;
      this.sauter(s, Math.atan2(s.x - x, s.z - z), entre(this.r, 1.6, 3.6), entre(this.r, 0.5, 1.1), monde, sons, true);
    }
  }
}

// ------------------------------------------------------------------------------------------------- oiseaux
export const VOLEES = 2;
export const PAR_VOLEE = 7;
const PORTEE_O = 95;

export class Volees {
  constructor(r = Math.random, volees = VOLEES, par = PAR_VOLEE) {
    this.r = r;
    this.volees = Array.from({ length: volees }, (_, k) => ({
      etat: 'absente', attente: 1 + k * 7, x: 0, y: 0, z: 0, cap: 0, t: 0, dureeVol: 6, tourne: 1, but: null,
      oiseaux: Array.from({ length: par }, () => ({
        etat: 'absent', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, cap: 0, tangage: 0, roulis: 0, aile: r() * TAU, battement: 0, attente: 0,
        ox: 0, oy: 0, oz: 0, taille: entre(r, 0.9, 1.12), robe: r(), hop: 0, pique: 0, seuil: 0,
      })),
    }));
  }

  // hauteur où se tient un oiseau posé : la tête et le dos dépassent de l'herbe
  static perche(monde, x, z) {
    const h = monde.herbe(x, z);
    return monde.sol(x, z) + Math.max(0, h.h * Math.min(1, h.d * 1.6) - 0.1);
  }

  poser(v, p) {
    const { r } = this;
    Object.assign(v, { etat: 'sol', x: p.x, y: p.y, z: p.z, t: 0, but: null });
    for (const o of v.oiseaux) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * 2.6;
      o.x = p.x + Math.sin(a) * d;
      o.z = p.z + Math.cos(a) * d;
      o.y = Volees.perche(this.monde, o.x, o.z);
      if (!Number.isFinite(o.y)) o.y = p.y;
      Object.assign(o, { etat: 'sol', vx: 0, vy: 0, vz: 0, cap: r() * TAU, tangage: 0, roulis: 0, battement: 0, hop: 0, pique: 0, attente: entre(r, 0.4, 3) });
    }
  }

  envoler(v, qui, sons) {
    const { r } = this;
    v.etat = 'vol';
    v.t = 0;
    v.but = null;
    v.dureeVol = entre(r, 5, 9);
    v.tourne = r() < 0.5 ? -1 : 1;
    v.cap = Math.atan2(v.x - qui.x, v.z - qui.z) + (r() - 0.5) * 0.7;
    for (const o of v.oiseaux) {
      // les plus proches du danger partent les premiers
      o.etat = 'depart';
      o.attente = Math.max(0, Math.hypot(o.x - qui.x, o.z - qui.z) - Math.hypot(v.x - qui.x, v.z - qui.z) + 2.6) * 0.07 + r() * 0.16;
      o.ox = (r() - 0.5) * 5;
      o.oy = (r() - 0.5) * 2.2;
      o.oz = (r() - 0.5) * 5;
    }
    sons.push({ type: 'envolee', x: v.x, z: v.z, force: 1 });
  }

  update(dt, qui, monde, sons, active = true) {
    this.monde = monde;
    const { r } = this;
    for (const v of this.volees) {
      const d = Math.hypot(v.x - qui.x, v.z - qui.z);
      if (v.etat === 'absente') {
        v.attente -= dt;
        if (!active || v.attente > 0) continue;
        v.attente = entre(r, 1.5, 4);
        const p = placeHerbe(monde, qui, 24, 46, r, { dMin: 0.3 });
        // deux volées ne se posent pas au même endroit
        if (p && !this.volees.some((w) => w !== v && w.etat === 'sol' && Math.hypot(w.x - p.x, w.z - p.z) < 16)) this.poser(v, p);
        continue;
      }
      if (d > PORTEE_O) {
        v.etat = 'absente';
        v.attente = entre(r, 4, 12);
        for (const o of v.oiseaux) o.etat = 'absent';
        continue;
      }
      if (v.etat === 'sol') {
        if (d < 5.5 + 0.75 * Math.min(9, qui.v) || !active) this.envoler(v, qui, sons);
        else for (const o of v.oiseaux) this.picorer(o, dt, v, monde);
        continue;
      }
      this.voler(v, dt, qui, monde, active);
    }
  }

  // au sol : coups de bec, petits sauts, tête qui se relève
  picorer(o, dt, v, monde) {
    const { r } = this;
    o.attente -= dt;
    if (o.hop > 0) {
      o.hop = Math.max(0, o.hop - dt / 0.22);
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      const y = Volees.perche(monde, o.x, o.z);
      if (Number.isFinite(y)) o.y += (y - o.y) * adouci(14, dt);
    }
    o.pique = Math.max(0, o.pique - dt / 0.45);
    if (o.attente > 0) return;
    o.attente = entre(r, 0.25, 2.2);
    if (r() < 0.55) o.pique = 1;
    else {
      // petit saut, qui ramène vers la volée quand il s'en écarte
      const loin = Math.hypot(o.x - v.x, o.z - v.z) > 3;
      o.cap = loin ? Math.atan2(v.x - o.x, v.z - o.z) : o.cap + (r() - 0.5) * 2;
      o.vx = Math.sin(o.cap) * 1.1;
      o.vz = Math.cos(o.cap) * 1.1;
      o.hop = 1;
    }
  }

  voler(v, dt, qui, monde, active) {
    const { r } = this;
    v.t += dt;
    // meneur invisible : s'éloigne, puis tourne au large et cherche où se poser
    if (!v.but) {
      const large = Math.hypot(v.x - qui.x, v.z - qui.z);
      v.cap += v.tourne * dt * (large > 45 ? 0.75 : v.t > 1.5 ? 0.35 : 0.05);
      v.x += Math.sin(v.cap) * 8.5 * dt;
      v.z += Math.cos(v.cap) * 8.5 * dt;
      const sol = monde.sol(v.x, v.z);
      const haut = (Number.isFinite(sol) ? Math.max(0, sol) : v.y - 8) + 5 + 5 * Math.min(1, v.t / 3);
      v.y += (haut - v.y) * adouci(0.9, dt);
      if (active && v.t > v.dureeVol) {
        const p = placeHerbe(monde, { x: v.x, z: v.z, v: 1, dx: Math.sin(v.cap), dz: Math.cos(v.cap) }, 8, 22, r, { dMin: 0.3, essais: 2 });
        if (p && Math.hypot(p.x - qui.x, p.z - qui.z) > 24) v.but = p;
        else v.dureeVol = v.t + 0.5;
      }
    } else if (Math.hypot(v.but.x - qui.x, v.but.z - qui.z) < 9 + 0.7 * qui.v || !active) {
      // quelqu'un à l'arrivée : on renonce
      Object.assign(v, { x: v.but.x, z: v.but.z, but: null, t: 1, dureeVol: entre(r, 4, 7), cap: Math.atan2(v.but.x - qui.x, v.but.z - qui.z) });
      for (const o of v.oiseaux) if (o.etat === 'sol') Object.assign(o, { etat: 'depart', attente: r() * 0.25 });
    }
    let poses = 0;
    for (const o of v.oiseaux) {
      if (o.etat === 'depart') {
        o.attente -= dt;
        if (o.attente > 0) continue;
        o.etat = 'vol';
        const a = v.cap + (r() - 0.5) * 1.1;
        Object.assign(o, { vx: Math.sin(a) * 3.5, vz: Math.cos(a) * 3.5, vy: entre(r, 3.4, 4.8), cap: a, hop: 0, pique: 0 });
      }
      if (o.etat === 'sol') {
        poses++;
        this.picorer(o, dt, v.but || v, monde);
        continue;
      }
      if (o.etat !== 'vol') continue;
      const B = v.but;
      const cx = B ? B.x + o.ox * 0.5 : v.x + o.ox + Math.sin(v.t * 1.3 + o.robe * 20) * 0.9;
      const cz = B ? B.z + o.oz * 0.5 : v.z + o.oz + Math.cos(v.t * 1.1 + o.robe * 31) * 0.9;
      const ex = cx - o.x;
      const ez = cz - o.z;
      const plat = Math.hypot(ex, ez);
      const but = B ? Volees.perche(monde, cx, cz) : v.y + o.oy;
      const cy = B ? (Number.isFinite(but) ? but : B.y) + Math.min(9, plat * 0.42) : but;
      if (B && plat < 0.45 && Math.abs(cy - o.y) < 0.6) {
        Object.assign(o, { etat: 'sol', x: cx, z: cz, y: cy - Math.min(9, plat * 0.42), vx: 0, vy: 0, vz: 0, tangage: 0, roulis: 0, battement: 0, attente: entre(r, 0.4, 2) });
        poses++;
        continue;
      }
      // vitesse voulue : vers sa place dans la volée, en freinant à l'arrivée
      const vit = B ? Math.min(9, 1.2 + plat * 0.9) : Math.min(12, 5 + plat * 0.9);
      const k = adouci(B ? 3.2 : 2, dt);
      o.vx += ((ex / (plat || 1)) * vit - o.vx) * k;
      o.vz += ((ez / (plat || 1)) * vit - o.vz) * k;
      o.vy += (Math.max(-5, Math.min(5, (cy - o.y) * 1.5)) - o.vy) * k;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      const sol = monde.sol(o.x, o.z);
      if (!B && Number.isFinite(sol) && o.y < sol + 0.4) o.y = sol + 0.4;
      const cap = Math.atan2(o.vx, o.vz);
      const vire = ecartAngle(cap, o.cap);
      o.cap += vire * adouci(9, dt);
      o.roulis += (Math.max(-0.9, Math.min(0.9, -vire * 5)) - o.roulis) * adouci(5, dt);
      const v2 = Math.hypot(o.vx, o.vz);
      o.tangage += (-Math.atan2(o.vy, Math.max(2, v2)) * 0.8 - (B && plat < 3 ? 0.5 : 0) - o.tangage) * adouci(7, dt);
      // petit passereau : rafales de battements, puis ailes serrées un instant ; en montée ou à l'arrivée, il bat sans arrêt
      const serre = !B && o.vy < 1 && Math.sin(v.t * 5.5 + o.robe * 40) > 0.55;
      o.battement += ((serre ? 0 : 1) - o.battement) * adouci(18, dt);
      o.aile += dt * TAU * (o.vy > 1.5 || (B && plat < 4) ? 13 : 10);
    }
    if (v.but && poses === v.oiseaux.length) Object.assign(v, { etat: 'sol', x: v.but.x, y: v.but.y, z: v.but.z, but: null, t: 0 });
  }

  effrayer(x, z, rayon, sons) {
    for (const v of this.volees) if (v.etat === 'sol' && Math.hypot(v.x - x, v.z - z) < rayon + 3) this.envoler(v, { x, z, v: 0 }, sons);
  }
}

// ---------------------------------------------------------------------------------------------- moucherons
export const ESSAIMS = 5;

export class Essaims {
  constructor(r = Math.random, n = ESSAIMS) {
    this.r = r;
    this.liste = Array.from({ length: n }, () => ({ etat: 'absent', attente: r() * 2, x: 0, y: 0, z: 0, force: 0, ouvert: 0, rayon: 0.5, phase: r() * 100, son: 0 }));
  }

  update(dt, qui, monde, sons, presence = 1) {
    const { r } = this;
    for (const e of this.liste) {
      if (e.etat === 'absent') {
        e.attente -= dt;
        if (e.attente > 0 || presence < 0.05) continue;
        e.attente = entre(r, 0.8, 2);
        const p = placeHerbe(monde, qui, 5, 18, r);
        if (!p || this.liste.some((f) => f !== e && f.etat === 'la' && Math.hypot(f.x - p.x, f.z - p.z) < 4)) continue;
        Object.assign(e, { etat: 'la', x: p.x, z: p.z, y: p.y + entre(r, 1, 1.7), force: 0, ouvert: 0, rayon: entre(r, 0.35, 0.6) });
      }
      const d = Math.hypot(e.x - qui.x, e.z - qui.z);
      const reste = d < 22 && presence >= 0.05;
      // naît et s'éteint en fondu : jamais d'apparition d'un coup
      e.force += ((reste ? presence : 0) - e.force) * adouci(reste ? 0.8 : 2.5, dt);
      if (!reste && e.force < 0.02) {
        e.etat = 'absent';
        e.force = 0;
        continue;
      }
      // traversé : la nuée s'ouvre d'un coup, puis se referme en quelques secondes
      const voulu = d < 1.3 ? 1 : 0;
      e.ouvert += (voulu - e.ouvert) * adouci(voulu ? 7 : 0.7, dt);
      e.son -= dt;
      if (voulu && e.son <= 0) {
        e.son = entre(r, 2.5, 5);
        sons.push({ type: 'moucherons', x: e.x, z: e.z, force: e.force });
      }
    }
  }
}
