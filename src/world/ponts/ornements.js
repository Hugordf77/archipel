// Ornements du Grand Pont (données : ponts.js, champ `royal`) : parapet crénelé sur consoles, tourelles à huit pans
// coiffées d'ardoise bleue, portes au-dessus de la chaussée, échauguettes, bannières, lanternes. Même repère, mêmes pièces
// et mêmes trois niveaux que pierre.js, qui l'appelle avec son atelier.
import * as THREE from 'three';
import { C, ARDOISES, FAITIERE, T0, nuance } from '../../models/kit/maison/matiere.js';
import { aplat, baieArc } from '../../models/kit/maison/appareil.js';
import { ardoiseFendue, bloc } from '../../models/kit/maison/pieces.js';
import { assises, cadrer, couper, milieu, rect, sensDe } from './pierre.js';
import { nbTroncons, repere, PARAPET } from './ponts.js';

const ROUGE = '#8c2026';
const OR = '#c79a3c';
const T8 = Math.tan(Math.PI / 8);
const C8 = Math.cos(Math.PI / 8);
const COUCHE = { loc: (x, y, z) => [y, z, x] };
const V3 = (v) => new THREE.Vector3(...v);

// cadre d'un pan vertical de normale (nx, nz), posé à o ; x vers la droite vu du dehors, y vers le haut
const pan = ([ox, oz], [nx, nz], r) => [[ox + nx * r, 0, oz + nz * r], [nz, 0, -nx], [0, 1, 0], [nx, 0, nz]];
const PANS = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);

export function orner(P, A, tons) {
  const R = repere(P);
  const D = P.larg / 2;
  const { ep } = PARAPET.pierre;
  const { add, pierre, fond, tirer, tacher, surPierre, rnd } = A;
  const { murs, taille } = tons;
  const GROS = [1.5, 0.76]; // pierres des tourelles
  const nu = { ...surPierre, mousse: 0 };

  // mur d'un pan : pierres et mortier, de y0 à y1, sur w
  const mur = (F, w, y0, y1, blocs = GROS, T = murs) => {
    for (const [q] of assises(-w / 2, w / 2, y0, y1, blocs, rnd)) pierre(F[0][0], q, F, tirer(T), 0.05);
    const m = w / 2 + 0.012; // un peu plus large que le pan : aucun jour à l'angle
    fond(F[0][0], [[[-m, y0], [m, y0], [m, y1], [-m, y1]]], 0.012, F);
  };
  // moulure couchée sur un pan : h de haut, d de saillie, centrée à y
  const moulure = (F, w, y, h, d, c = 0.04, vu = 2) => {
    const col = tirer(taille);
    const [O, ex, ey, n] = F;
    add(O[0], (b, niv) => {
      if (niv > vu) return;
      const g = niv ? new THREE.BoxGeometry(d, w, h).toNonIndexed() : bloc(rect(d, h), w, c, COUCHE);
      b.add(cadrer(g, [O[0] + (n[0] * d) / 2, y, O[2] + (n[2] * d) / 2], n, ex, ey), col, nu);
    });
  };
  const ceinture = (o, r, y, h, d) => { for (const n of PANS) moulure(pan(o, n, r), 2 * (r + d) * T8, y, h, d); };
  // console sous une saillie : deux ressauts
  const console_ = (F, x, y, l, h, d) => {
    const [O, ex, ey, n] = F;
    const col = tirer(taille);
    add(O[0], (b, niv) => {
      if (niv > 1) return;
      for (const [k, m] of niv ? [[1, 0.5]] : [[1, 0.25], [0.55, 0.75]]) {
        const [dd, hh] = [d * k, niv ? h : h / 2];
        const g = niv ? new THREE.BoxGeometry(dd, l, hh).toNonIndexed() : bloc(rect(dd, hh), l, 0.03, COUCHE);
        b.add(cadrer(g, [O[0] + ex[0] * x + (n[0] * dd) / 2, y - h * m, O[2] + ex[2] * x + (n[2] * dd) / 2], n, ex, ey), col, nu);
      }
    });
  };

  // --- fenêtre en plein cintre, éclairée la nuit --------------------------------------------------------------------
  const fenetre = (F, y0, l, h) => {
    const r = l / 2;
    const yc = y0 + h - r;
    add(F[0][0], (b, niv) => b.add(cadrer(aplat([baieArc(0, y0, yc, r, niv ? 4 : 9)], 0.1, 99), ...F), C.LUEUR, { tint: -2 }));
    const e = 0.2;
    const pose = (q) => pierre(F[0][0], q, F, tirer(taille), 0.17);
    for (const s of [-1, 1]) for (const [a, c] of [[y0, (y0 + yc) / 2], [(y0 + yc) / 2, yc]]) pose([[Math.min(s * r, s * (r + e)), a], [Math.max(s * r, s * (r + e)), a], [Math.max(s * r, s * (r + e)), c - 0.015], [Math.min(s * r, s * (r + e)), c - 0.015]]);
    for (let k = 0; k < 5; k++) {
      const [a, c] = [(k * Math.PI) / 5 + 0.02, ((k + 1) * Math.PI) / 5 - 0.02];
      const p = (t, q) => [Math.cos(t) * q, yc + Math.sin(t) * q];
      pose([p(a, r), p(a, r + e), p(c, r + e), p(c, r)]);
    }
    moulure([[F[0][0], 0, F[0][2]], ...F.slice(1)], l + 0.6, y0 - 0.09, 0.18, 0.26, 0.03, 1);
  };

  // --- toit à huit pans d'ardoises, évasé au bas ; prof : [rayon, hauteur] du bas vers la pointe ----------------------
  const toit = (o, y, prof, taillePl) => {
    for (const n of PANS) {
      const u = o[0] + n[0] * prof[0][0] * 0.5;
      const ex = [n[1], 0, -n[0]];
      for (let k = 0; k + 1 < prof.length; k++) {
        const [[r0, h0], [r1, h1]] = [prof[k], prof[k + 1]];
        const L = Math.hypot(r1 - r0, h1 - h0);
        const m = [(n[0] * (r1 - r0)) / L, (h1 - h0) / L, (n[1] * (r1 - r0)) / L]; // vers la pointe
        const N = V3(ex).cross(V3(m)).toArray();
        const O = [o[0] + n[0] * r0, y + h0, o[1] + n[1] * r0];
        const w = (s) => (r0 + ((r1 - r0) * s) / L) * T8;
        add(u, (b, niv) => b.add(cadrer(aplat([[[-w(0), 0], [w(0), 0], [w(L), L], [-w(L), L]]], 0, 99), O, ex, m, N), niv ? ARDOISES[k ? 1 : 2] : ARDOISES[2], T0));
        const [l, p] = taillePl;
        const rangs = Math.max(1, Math.round(L / (p * 0.66)));
        for (let i = 0; i < rangs; i++) {
          const s = (L * i) / rangs;
          const large = w(s + 0.04) * 2;
          const nb = Math.max(1, Math.round(large / l + (i % 2 ? 0.5 : 0)));
          const cols = Array.from({ length: nb }, () => nuance(ARDOISES[Math.floor(rnd() * ARDOISES.length)], rnd, 0.01, 0.04, 0.03));
          add(u, (b, niv, hasard) => {
            if (niv) return;
            for (let j = 0; j < nb; j++) {
              const x = -large / 2 + (large * (j + 0.5)) / nb;
              const g = ardoiseFendue(large / nb - 0.012, p, 0.05, hasard).rotateX(0.055);
              const z = s - 0.05 + p; // tête de l'ardoise
              b.add(cadrer(g, [0, 1, 2].map((q) => O[q] + ex[q] * x + m[q] * z + N[q] * 0.03), ex, N, m.map((q) => -q)), cols[j], T0);
            }
          });
        }
        // arêtier entre ce pan et le suivant
        const t = Math.atan2(n[1], n[0]) + Math.PI / 8;
        const d = [Math.cos(t), Math.sin(t)];
        const [a, c] = [[o[0] + (d[0] * r0) / C8, y + h0, o[1] + (d[1] * r0) / C8], [o[0] + (d[0] * r1) / C8, y + h1, o[1] + (d[1] * r1) / C8]];
        const lg = V3(c).sub(V3(a));
        const la = lg.length();
        const long = lg.normalize().toArray();
        const cote = [-d[1], 0, d[0]];
        const haut = V3(cote).cross(V3(long)).toArray();
        add(u, (b, niv) => { if (niv < 2) b.add(cadrer(new THREE.BoxGeometry(0.17, la + 0.05, 0.13).toNonIndexed(), a.map((q, i) => (q + c[i]) / 2), cote, long, haut), FAITIERE, T0); });
      }
    }
    // dessous de l'égout
    add(o[0], (b) => b.add(new THREE.CylinderGeometry(prof[0][0] / C8, (prof[0][0] - 0.5) / C8, 0.3, 8, 1).rotateY(Math.PI / 8).translate(o[0], y + prof[0][1] - 0.16, o[1]), C.RIVE, T0));
  };

  // --- épi doré et flamme au vent --------------------------------------------------------------------------------------
  const epi = (o, y, h, flamme) => add(o[0], (b, niv) => {
    const k = niv ? 6 : 12;
    b.add(new THREE.CylinderGeometry(0.035, 0.07, h, k).translate(o[0], y + h / 2 - 0.3, o[1]), OR, { mat: 'laiton', ...T0 });
    if (niv < 2) for (const [r, t] of [[0.2, 0.05], [0.12, 0.42]]) b.add(new THREE.SphereGeometry(r, k, k / 2 + 1).translate(o[0], y + t, o[1]), OR, { mat: 'laiton', ...T0 });
    if (!flamme) return;
    const n = niv ? 3 : 10;
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n;
      return [s * flamme, 0.42 * (1 - s * 0.72) , Math.sin(s * 7) * 0.16 * s, -0.25 * s * s];
    });
    etoffe(b, pts.map(([x, l, z, dy]) => [[o[0] + x * 0.35 + z, y + h - 0.35 + dy + l, o[1] + x * 0.94], [o[0] + x * 0.35 + z, y + h - 0.35 + dy - l * 0.6, o[1] + x * 0.94]]), ROUGE);
  });
  // bande d'étoffe vue des deux côtés : L, suite de [point haut, point bas]
  const etoffe = (b, L, col) => {
    const T = [];
    for (let i = 0; i + 1 < L.length; i++) {
      const [[p, q], [r, s]] = [L[i], L[i + 1]];
      T.push(p, q, s, p, s, r, p, s, q, p, r, s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(T.flat(), 3));
    g.computeVertexNormals();
    b.add(g, col, T0);
  };

  // --- bannière pendue sur un pan : rouge, bordée d'or, fendue au bas, un écu d'or au milieu -------------------------------
  const banniere = (F, y, l, h) => add(F[0][0], (b, niv) => {
    const n = niv ? 2 : 9;
    const onde = (x, t) => 0.16 + 0.05 * Math.sin(t * 6 + x * 1.5) * t + 0.03 * Math.sin(x * 5);
    const feuille = (x0, x1, dz, col, pointe, y0 = 0, y1 = 1) => {
      const nx = niv ? 2 : 6;
      const q = [];
      const pt = (i, j) => {
        const x = x0 + ((x1 - x0) * i) / nx;
        const t = y0 + ((y1 - y0) * j) / n;
        const f = pointe ? 0.13 * (1 - Math.abs(x) / (l / 2)) * h * (t - y0) / (y1 - y0) : 0;
        return [x, y - t * h + f, onde(x, t) + dz];
      };
      for (let i = 0; i < nx; i++) for (let j = 0; j < n; j++) q.push(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i, j), pt(i + 1, j + 1), pt(i + 1, j));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3));
      g.computeVertexNormals();
      b.add(cadrer(g, ...F), col, T0);
    };
    feuille(-l / 2, l / 2, 0, ROUGE, true);
    if (niv < 2) {
      for (const s of [-1, 1]) feuille(Math.min(s * (l / 2 - 0.13), (s * l) / 2 - s * 0.04), Math.max(s * (l / 2 - 0.13), (s * l) / 2 - s * 0.04), 0.012, OR, false, 0.02, 0.97);
      feuille(-l / 2 + 0.05, l / 2 - 0.05, 0.014, OR, false, 0.02, 0.05);
      ecu(b, F, y - h * 0.42, l * 0.29, onde(0, 0.42) + 0.09, OR, niv);
      ecu(b, F, y - h * 0.42, l * 0.2, onde(0, 0.42) + 0.11, ROUGE, niv);
    }
    b.add(cadrer(new THREE.CylinderGeometry(0.045, 0.045, l + 0.3, 8).rotateZ(Math.PI / 2).toNonIndexed(), [F[0][0] + F[3][0] * 0.17, y + 0.03, F[0][2] + F[3][2] * 0.17], F[1], F[2], F[3]), C.FER, T0);
  });
  const ecu = (b, F, y, r, z, col, niv) => {
    const n = niv ? 3 : 8;
    const q = [[-r, y + r], [-r, y]];
    for (let i = 1; i < n; i++) { const t = i / n; q.push([-r * Math.cos((t * Math.PI) / 2), y - r * 1.5 * Math.sin((t * Math.PI) / 2)]); }
    q.push([0, y - r * 1.5]);
    for (let i = n - 1; i > 0; i--) { const t = i / n; q.push([r * Math.cos((t * Math.PI) / 2), y - r * 1.5 * Math.sin((t * Math.PI) / 2)]); }
    q.push([r, y], [r, y + r]);
    b.add(cadrer(aplat([q], z, 99), ...F), col, T0);
  };

  // --- lanterne sur un pilier --------------------------------------------------------------------------------------------
  const lanterne = ([x, y, z], k = 1) => add(x, (b, niv) => {
    if (niv > 1) return;
    b.add(new THREE.CylinderGeometry(0.05 * k, 0.09 * k, 0.3 * k, 8).translate(x, y + 0.15 * k, z), C.FER, T0);
    b.add(new THREE.CylinderGeometry(0.2 * k, 0.14 * k, 0.46 * k, 6).translate(x, y + 0.53 * k, z), C.LUEUR, { tint: -2 });
    b.add(new THREE.ConeGeometry(0.3 * k, 0.3 * k, 6).translate(x, y + 0.91 * k, z), C.FER, T0);
    if (!niv) for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3;
      b.add(new THREE.BoxGeometry(0.035 * k, 0.48 * k, 0.035 * k).translate(x + Math.sin(t) * 0.18 * k, y + 0.53 * k, z + Math.cos(t) * 0.18 * k), C.FER, T0);
    }
  });

  // --- tourelle à huit pans : fût depuis l'avant-bec, tambour en surplomb, toit ----------------------------------------------
  const tourelle = (o, { r, y0, yt, h, tambour, deb, prof, ard, flamme, etages = [], ban }) => {
    const w = 2 * r * T8;
    const sg = Math.sign(o[1]);
    for (const n of PANS) {
      const cache = n[1] * sg < -0.9; // pan tourné vers l'axe : caché par le pont jusqu'au tablier
      const F = pan(o, n, r);
      if (!cache) mur(F, w, y0, yt - 0.6, [2, 0.96]);
      mur(F, w, yt - 0.6, yt + h);
      const Fh = pan(o, n, r + deb);
      const wh = 2 * (r + deb) * T8;
      for (const x of [-0.31, 0.31]) console_(F, x * w, yt + h, w * 0.2, 0.7, deb);
      mur(Fh, wh, yt + h + 0.28, yt + h + tambour, [1.1, 0.5]);
      moulure(pan(o, n, r), wh + 0.16, yt + h + 0.14, 0.28, deb + 0.1);
      moulure(Fh, wh + 0.1, yt + h + tambour - 0.13, 0.26, 0.14);
      const dehors = Math.abs(n[1]) > 0.9 ? n[1] * sg > 0 : Math.abs(n[0]) > 0.9;
      if (dehors && tambour > 1.6) fenetre(Fh, yt + h + 0.75, w * 0.36, tambour - 1.25);
      for (const [y, l, hf] of etages) if (n[1] * sg > 0.9) fenetre(F, y, l, hf);
      if (ban && n[1] * sg > 0.9) banniere(F, yt + h - 0.75, w * 0.74, ban);
    }
    ceinture(o, r, yt - 0.15, 0.34, 0.16); // au niveau du tablier
    ceinture(o, r, y0 + 0.2, 0.4, 0.2);
    toit(o, yt + h + tambour + 0.02, prof, ard);
    epi(o, yt + h + tambour + prof.at(-1)[1], flamme ? 2.6 : 1.1, flamme);
  };

  // --- portes : deux tourelles, un mur percé d'un arc entre elles, au-dessus de la chaussée ------------------------------------
  for (const t of P.royal.portes) {
    const Y = R.y(t.u);
    const v = D + t.sort;
    for (const sg of [1, -1]) {
      tourelle([t.u, sg * v], {
        r: t.r, y0: t.y0, yt: Y, h: t.h, tambour: 2.7, deb: 0.45, ard: [0.66, 0.9], flamme: 2.9, ban: 4.6,
        prof: [[t.r + 1.05, 0], [t.r + 0.25, 1.15], [t.r * 0.52, 4.6], [0.06, 8.8]], etages: [[Y - 6.2, 0.62, 1.7], [Y - 12.4, 0.5, 1.5]],
      });
    }
    const [e, ys, demi, ym] = [2.15, Y + 2.7, v - t.r + 0.3, Y + 7.1];
    const E = 1.15; // demi-épaisseur
    for (const s of [1, -1]) {
      const F = pan([t.u, 0], [s, 0], E);
      for (const [q] of assises(-demi, demi, Y - 0.4, ym, [0.95, 0.46], rnd)) {
        let p = q;
        const [x, y] = milieu(p);
        if (y < ys) {
          if (Math.abs(x) < e && Math.min(...p.map((c) => Math.abs(c[0]))) < e && Math.max(...p.map((c) => Math.abs(c[0]))) <= e) continue;
          p = x > 0 ? couper(p, -1, 0, -e) : couper(p, 1, 0, -e);
        } else {
          const l = Math.hypot(x, y - ys);
          if (l < 2.62 + 1.3) p = l < 0.3 ? [] : couper(p, -x / l, -(y - ys) / l, -(((y - ys) * ys) / l + 2.62));
        }
        if (p.length > 2 && Math.max(...p.map((c) => c[0])) - Math.min(...p.map((c) => c[0])) > 0.12 && Math.max(...p.map((c) => c[1])) - Math.min(...p.map((c) => c[1])) > 0.08) pierre(F[0][0], p, F, tirer(murs), 0.05);
      }
      // mortier : bandes autour de l'arc
      const N = 14;
      const polys = [[[-demi, Y - 0.4], [-e, Y - 0.4], [-e, ym], [-demi, ym]], [[e, Y - 0.4], [demi, Y - 0.4], [demi, ym], [e, ym]]];
      for (let k = 0; k < N; k++) {
        const [a, c] = [Math.PI - (Math.PI * k) / N, Math.PI - (Math.PI * (k + 1)) / N].map((q) => [Math.cos(q) * e, ys + Math.sin(q) * e]);
        polys.push([a, c, [c[0], ym], [a[0], ym]]);
      }
      fond(F[0][0], polys, 0.012, F);
      for (let k = 0; k < 13; k++) {
        const [a, c] = [(Math.PI * k) / 13 + 0.006, (Math.PI * (k + 1)) / 13 - 0.006];
        const p = (q, l) => [Math.cos(q) * l, ys + Math.sin(q) * l];
        pierre(F[0][0], [p(a, e - 0.02), p(a, k === 6 ? 2.78 : 2.6), p(c, k === 6 ? 2.78 : 2.6), p(c, e - 0.02)], F, tirer(taille), k === 6 ? 0.24 : 0.14);
      }
      add(F[0][0], (b, niv) => { if (niv < 2) { ecu(b, F, ys + 3.45, 0.52, 0.16, OR, niv); ecu(b, F, ys + 3.45, 0.42, 0.18, ROUGE, niv); } });
      moulure(F, 2 * demi, ym + 0.12, 0.26, 0.24);
      for (let k = 0; k < 7; k++) console_(F, -demi + ((k + 0.5) * 2 * demi) / 7, ym, 0.26, 0.42, 0.2);
      // merlons
      for (let k = 0; k < 4; k++) {
        const x = -demi + 0.55 + (k * (2 * demi - 1.1)) / 3;
        const col = tirer(taille);
        add(F[0][0], (b, niv) => b.add(cadrer(niv ? new THREE.BoxGeometry(0.45, 0.8, 0.95).toNonIndexed() : bloc(rect(0.45, 0.95), 0.8, 0.05, COUCHE), [F[0][0], ym + 0.7, F[1][2] * x], F[3], F[1], F[2]), col, nu));
      }
    }
    // tableau de l'arc et terrasse
    const N = 16;
    for (let k = 0; k < N; k++) {
      const q = (Math.PI * (k + 0.5)) / N;
      const l = ((Math.PI * e) / N / 2) * 1.02;
      fond(t.u, [[[-E, -l], [E, -l], [E, l], [-E, l]]], 0, [[t.u, ys + Math.sin(q) * e, Math.cos(q) * e], [1, 0, 0], [0, -Math.cos(q), Math.sin(q)], [0, -Math.sin(q), -Math.cos(q)]], murs[1]);
    }
    for (const sg of [1, -1]) {
      const F = [[t.u, 0, sg * e], [sg, 0, 0].map((q) => -q || 0), [0, 1, 0], [0, 0, -sg]];
      mur(F, 2 * E, Y - 0.4, ys, [0.95, 0.46]);
    }
    add(t.u, (b) => b.add(new THREE.BoxGeometry(2 * E + 0.4, 0.2, 2 * demi).translate(t.u, ym + 0.2, 0), murs[2], nu));
  }

  // --- échauguettes et contreforts des autres piles ---------------------------------------------------------------------------
  for (const t of P.royal.guets) for (const sg of [1, -1]) tourelle([t.u, sg * (D + t.sort)], {
    r: t.r, y0: t.y0, yt: R.y(t.u), h: 2.5, tambour: 1.5, deb: 0.3, ard: [0.56, 0.72], prof: [[t.r + 0.7, 0], [t.r + 0.1, 0.75], [0.05, 4.9]],
  });
  const pilier = (o, r, y0, y1) => {
    for (const n of PANS) mur(pan(o, n, r), 2 * r * T8, y0, y1);
    ceinture(o, r, y1 - 1.62, 0.3, 0.13);
    ceinture(o, r, y1, 0.26, 0.17);
    add(o[0], (b) => b.add(new THREE.CylinderGeometry(0.34, (r + 0.13) / C8, 0.62, 8, 1).rotateY(Math.PI / 8).translate(o[0], y1 + 0.42, o[1]), taille[1], nu));
    lanterne([o[0], y1 + 0.72, o[1]], 1.55);
  };
  for (const t of P.royal.contreforts) for (const sg of [1, -1]) pilier([t.u, sg * (D + t.sort)], t.r, t.y0, R.y(t.u) + 1.62);
  for (const u of [R.a + 0.7, R.b - 0.7]) for (const sg of [1, -1]) pilier([u, sg * (D + 0.15)], 0.72, R.fond(u) - 0.8, R.y(u) + 2.1);

  // --- parapet crénelé sur consoles ------------------------------------------------------------------------------------------------
  const libre = (u) => [...P.royal.portes, ...P.royal.guets, ...P.royal.contreforts].every((t) => Math.abs(u - t.u) > t.r + 0.1);
  const long = (n, f) => { for (let k = 0; k < n; k++) f(R.a + (R.long * (k + 0.5)) / n, R.long / n, k); };
  const barre = (u, l, h, e, y, v, col, c, vus = [0, 1, 2], mousse = 0) => {
    const { t, n, l: s } = sensDe(R, u);
    for (const sg of [1, -1]) add(u, (b, niv) => {
      if (!vus.includes(niv)) return;
      const g = niv ? new THREE.BoxGeometry(e, l * s, h).toNonIndexed() : bloc(rect(e, h), l * s - 0.02, c, COUCHE);
      b.add(cadrer(g, [u + n[0] * y, R.y(u) + n[1] * y, sg * v], [0, 0, 1], t, n), col, { ...T0, mousse, colorFn: tacher });
    });
  };
  const Tn = nbTroncons(P);
  long(Tn * 6, (u, l) => barre(u, l, 0.3, 0.62, -0.13, D + 0.06, tirer(taille), 0.05, [0])); // cordon
  long(Tn * 5, (u, l) => barre(u, l, 0.66, ep, 0.3, D - ep / 2 + 0.06, tirer(murs), 0.03, [0]));
  long(Tn * 2, (u, l) => { barre(u, l + 0.02, 0.3, 0.62, -0.13, D + 0.06, taille[1], 0, [1, 2]); barre(u, l + 0.02, 0.66, ep, 0.3, D - ep / 2 + 0.06, murs[0], 0, [1, 2]); });
  long(Tn * 4, (u, l) => { // merlons et leur chaperon
    if (!libre(u)) return;
    barre(u, l * 0.62, 0.5, ep, 0.88, D - ep / 2 + 0.06, tirer(murs), 0.04);
    barre(u, l * 0.62 + 0.12, 0.13, ep + 0.14, 1.19, D - ep / 2 + 0.06, tirer(taille), 0.035, [0, 1], 0.12);
  });
  long(Tn * 7, (u) => { // consoles sous le cordon
    if (!libre(u)) return;
    const y = R.y(u) - 0.29;
    for (const sg of [1, -1]) console_([[u, 0, sg * D], [sg, 0, 0], [0, 1, 0], [0, 0, sg]], 0, y, 0.34, 0.5, 0.36);
  });
}
