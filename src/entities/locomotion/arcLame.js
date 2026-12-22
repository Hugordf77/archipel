// Arc réel de la lame entre deux images (pur : ni THREE ni DOM). Les deux segments talon–pointe rendus sont reliés
// en tournant autour du buste, pas en ligne droite : à 30 images par seconde, un coup de 180° tient en trois images
// et la corde passerait dans le corps. Sert à la traînée, à l'herbe fauchée et aux cibles touchées.

// angle (rad) et longueur (m) entre deux échantillons, au plus
export const PAS_ARC = 0.12;
const MAX = 32;

const lerp = (a, b, t) => a + (b - a) * t;

// point entre a et b en tournant autour des centres ca → cb : direction tournée, distance mélangée
function tourner(a, b, ca, cb, t, out) {
  const ax = a[0] - ca[0], ay = a[1] - ca[1], az = a[2] - ca[2];
  const bx = b[0] - cb[0], by = b[1] - cb[1], bz = b[2] - cb[2];
  const la = Math.hypot(ax, ay, az) || 1e-6;
  const lb = Math.hypot(bx, by, bz) || 1e-6;
  const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by + az * bz) / (la * lb)));
  const om = Math.acos(cos);
  let wa = 1 - t;
  let wb = t;
  if (om > 1e-3 && om < Math.PI - 1e-2) {
    wa = Math.sin((1 - t) * om) / Math.sin(om);
    wb = Math.sin(t * om) / Math.sin(om);
  }
  const l = lerp(la, lb, t);
  out[0] = lerp(ca[0], cb[0], t) + ((ax / la) * wa + (bx / lb) * wb) * l;
  out[1] = lerp(ca[1], cb[1], t) + ((ay / la) * wa + (by / lb) * wb) * l;
  out[2] = lerp(ca[2], cb[2], t) + ((az / la) * wa + (bz / lb) * wb) * l;
  return out;
}

// réserve d'échantillons pour un appel par image sans rien allouer (arcLame, out)
export const reserveArc = () => ({ liste: [], pts: Array.from({ length: MAX }, () => ({ u: 0, base: [0, 0, 0], pointe: [0, 0, 0] })) });

/**
 * Échantillons de l'arc, de l'image précédente (exclue) à la courante (comprise). avant, apres : { base, pointe,
 * centre } en [x, y, z] absolus. Rend un tableau de { u (0 à 1), base, pointe } ; out (reserveArc) : réutilisé,
 * valable jusqu'à l'appel suivant.
 */
export function arcLame(avant, apres, out = reserveArc()) {
  const p = avant.pointe, q = apres.pointe, c = avant.centre, e = apres.centre;
  const ax = p[0] - c[0], ay = p[1] - c[1], az = p[2] - c[2];
  const bx = q[0] - e[0], by = q[1] - e[1], bz = q[2] - e[2];
  const la = Math.hypot(ax, ay, az) || 1e-6;
  const lb = Math.hypot(bx, by, bz) || 1e-6;
  const om = Math.acos(Math.min(1, Math.max(-1, (ax * bx + ay * by + az * bz) / (la * lb))));
  const depl = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const n = Math.min(MAX, Math.max(1, Math.ceil(Math.max(om, depl) / PAS_ARC)));
  out.liste.length = n;
  for (let i = 1; i <= n; i++) {
    const s = (out.liste[i - 1] = out.pts[i - 1]);
    s.u = i / n;
    tourner(avant.base, apres.base, c, e, s.u, s.base);
    tourner(p, q, c, e, s.u, s.pointe);
  }
  return out.liste;
}

// distance entre le segment p–q et le segment vertical (x, z) de y0 à y1
export function distanceVerticale(p, q, x, z, y0, y1) {
  let best = Infinity;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const px = lerp(p[0], q[0], t);
    const py = lerp(p[1], q[1], t);
    const pz = lerp(p[2], q[2], t);
    const dy = py < y0 ? y0 - py : py > y1 ? py - y1 : 0;
    best = Math.min(best, Math.hypot(px - x, dy, pz - z));
  }
  return best;
}

/**
 * Cibles touchées par l'arc. Une cible : { x, y, z (pied), r (rayon), h (hauteur) }. `deja` : cibles déjà touchées
 * par ce coup (complété) ; marge : demi-épaisseur généreuse de la lame. Rend [{ cible, point, u }].
 */
export function ciblesTouchees(arc, cibles, deja = new Set(), marge = 0.1) {
  const out = [];
  for (const c of cibles) {
    if (deja.has(c)) continue;
    for (const s of arc) {
      if (distanceVerticale(s.base, s.pointe, c.x, c.z, c.y, c.y + (c.h ?? 1)) > (c.r ?? 0.3) + marge) continue;
      deja.add(c);
      out.push({ cible: c, point: s.pointe.slice(), u: s.u });
      break;
    }
  }
  return out;
}
