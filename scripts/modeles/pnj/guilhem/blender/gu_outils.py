"""Outils de forme de Guilhem, en plus de ceux du héros (atelier.py, corps.py) : sections ovales, contours plans,
feuilles épaisses (cape, col, lames de cuir), rubans."""
import numpy as np

import gu_cotes as K  # noqa: F401 (chemins)
import atelier as A
import corps as C

F32 = A.F32


def solide(g, prof, n=2.2, marge=0.0):
    """Solide de sections ovales ; prof : [hauteur, demi-largeur, devant, derrière]."""
    W, F, B = (A.pchip(prof[:, 0], prof[:, k]) for k in (1, 2, 3))
    w, f, b = W(g.Y) + marge, F(g.Y) + marge, B(g.Y) - marge
    c, d = (f + b) / 2, np.maximum((f - b) / 2, 1e-3)
    n = n(g) if callable(n) else n
    rho = (np.maximum(np.abs(g.X) / np.maximum(w, 1e-3), 1e-5) ** n + np.maximum(np.abs(g.Z - c) / d, 1e-5) ** n) ** (1 / n)
    q = (rho - 1) * np.minimum(w, d)
    q = g.normalise(np.clip(np.broadcast_to(q, g.n), -0.06, 0.06).astype(F32))
    return np.maximum(q, np.maximum(prof[0, 0] - g.Y, g.Y - prof[-1, 0])).astype(F32)


def tube(g, xc, zc, rx, rz):
    """Tube vertical : axe (xc(y), zc(y)), demi-axes rx(y), rz(y) (fonctions ou nombres)."""
    v = lambda q: q(g.Y) if callable(q) else q
    x, z, a, b = g.X - v(xc), g.Z - v(zc), v(rx), v(rz)
    rho = np.sqrt((x / a) ** 2 + (z / b) ** 2)
    return ((rho - 1) * np.sqrt(x * x + z * z) / np.maximum(rho, 1e-5)).astype(F32)


def poly(x, y, pts):
    """Distance signée (< 0 dedans) au polygone fermé pts ; x, y : tableaux compatibles."""
    pts = np.asarray(pts, float)
    d2, s = None, None
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        ex, ey = b - a
        wx, wy = x - a[0], y - a[1]
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2
        c1, c2, c3 = y >= a[1], y < b[1], ex * wy > ey * wx
        fl = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        d2 = q if d2 is None else np.minimum(d2, q)
        s = np.where(fl, -1.0, 1.0) if s is None else np.where(fl, -s, s)
    return s * np.sqrt(d2)


def segment(x, y, pts):
    """Distance (2D) à une ligne brisée, et place le long d'elle (0 à 1)."""
    pts = np.asarray(pts, float)
    L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    d, s = None, None
    for i in range(len(pts) - 1):
        a, ab = pts[i], pts[i + 1] - pts[i]
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / (ab @ ab), 0, 1)
        q = np.hypot(x - a[0] - t * ab[0], y - a[1] - t * ab[1])
        l = (L[i] + t * (L[i + 1] - L[i])) / L[-1]
        if d is None:
            d, s = q, l
        else:
            s = np.where(q < d, l, s)
            d = np.minimum(d, q)
    return d, s


def feuille(G, ep, couleur="#ffffff", dessous=None, rond=4, cote=1):
    """Feuille épaisse bâtie sur la grille de points G [v][u][3] (sa face du dehors) : dehors, dedans à ep, chant rond.
    cote : 1 ou −1 selon le sens du dehors. Rend les morceaux (points, faces, couleur) pour corps.assemble : un seul si
    dessous n'est pas donné."""
    G = np.asarray(G, float)
    nv, nu = G.shape[:2]
    du = np.gradient(G, axis=1)
    dv = np.gradient(G, axis=0)
    N = np.cross(du, dv) * cote
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    # tour de la feuille, dans l'ordre
    tour = [(0, u) for u in range(nu)] + [(v, nu - 1) for v in range(1, nv)] + [(nv - 1, u) for u in range(nu - 2, -1, -1)] + [(v, 0) for v in range(nv - 2, 0, -1)]
    iv, iu = np.array(tour).T
    P, Nt = G[iv, iu], N[iv, iu]
    # vers le dehors de la feuille, dans son plan
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    o = np.cross(t, Nt)
    o /= np.linalg.norm(o, axis=1)[:, None] + 1e-12
    m = G.reshape(-1, 3).mean(0)
    prof = []
    centre = P - G[np.clip(iv, 1, nv - 2), np.clip(iu, 1, nu - 2)]
    o *= np.sign((o * centre).sum(1))[:, None] + (np.abs((o * centre).sum(1)) < 1e-12)[:, None]
    for k in range(1, rond):
        a = np.pi * k / rond
        prof.append(P + o * np.sin(a) * ep * 0.5 - Nt * (1 - np.cos(a)) * ep * 0.5)
    n = nu * nv
    V = np.concatenate([G.reshape(-1, 3), (G - N * ep).reshape(-1, 3), *prof])
    F = [C.grille_faces(nu, nv), C.grille_faces(nu, nv)[:, ::-1] + n]
    b = iv * nu + iu
    rangs = [b] + [2 * n + k * len(b) + np.arange(len(b)) for k in range(rond - 1)] + [b + n]
    for r0, r1 in zip(rangs[:-1], rangs[1:]):
        F.append(np.stack([r0, np.roll(r0, -1), np.roll(r1, -1), r1], 1))
    F = np.concatenate(F)
    if cote < 0:
        F = F[:, ::-1]
    col = np.tile(A.hexa(couleur), (len(V), 1))
    if dessous:
        col[n:2 * n] = A.hexa(dessous)
        col[2 * n + (rond // 2) * len(b):] = A.hexa(dessous)
    return V, F, col


def uv_feuille(nu, nv, rond=4, u=None):
    """(u, v) des points de feuille(), dans le même ordre : dehors, dedans, chant."""
    U, V = np.meshgrid(np.linspace(0, 1, nu) if u is None else u, np.linspace(0, 1, nv))
    uv = np.column_stack([U.ravel(), V.ravel()])
    tour = [(0, k) for k in range(nu)] + [(v, nu - 1) for v in range(1, nv)] + [(nv - 1, k) for k in range(nu - 2, -1, -1)] + [(v, 0) for v in range(nv - 2, 0, -1)]
    b = np.array([v * nu + k for v, k in tour])
    return np.concatenate([uv, uv] + [uv[b]] * (rond - 1))


def surface(f, nu, nv, u=None, v=None):
    """Grille [v][u] d'une surface f(u, v) → (n, 3), u et v de 0 à 1."""
    u = np.linspace(0, 1, nu) if u is None else np.asarray(u, float)
    v = np.linspace(0, 1, nv) if v is None else np.asarray(v, float)
    U, V = np.meshgrid(u, v)
    return f(U.ravel(), V.ravel()).reshape(len(v), len(u), 3)


def objet(nom, morceaux):
    """Un objet de plusieurs morceaux (points, faces, couleurs par sommet ou teinte)."""
    o = C.assemble(nom, [(p, f, "#ffffff") for p, f, _ in morceaux], "#ffffff")
    A.peint(o, np.concatenate([np.tile(A.hexa(c), (len(p), 1)) if isinstance(c, str) else c for p, _, c in morceaux]))
    return o


def miroir(m):
    p, f, c = m
    return np.asarray(p) * [-1, 1, 1], np.asarray(f)[:, ::-1], c


def brut(o):
    """Points (jeu) et faces d'un objet de quadrilatères."""
    F = np.empty(len(o.data.polygons) * 4, np.int32)
    o.data.polygons.foreach_get("vertices", F)
    return A.vers_jeu(A.sommets(o.data)).astype(float), F.reshape(-1, 4)


def nappe(pts, n):
    """Courbe lisse par des points de n'importe quelle dimension, aux places s (0 à 1, parts égales de la corde)."""
    p = np.asarray(pts, float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    L /= L[-1]
    f = [A.pchip(L, p[:, k]) for k in range(p.shape[1])]
    s = np.linspace(0, 1, n) if np.isscalar(n) else np.asarray(n, float)
    return np.stack([q(s) for q in f], -1).astype(float)


def spline(pts, s):
    """Catmull-Rom par les points, aux places s (0 à 1, uniformes en nombre de points)."""
    p = np.asarray(pts, float)
    q = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    m = len(p) - 1
    t = np.clip(np.asarray(s, float), 0, 1) * m
    i = np.minimum(t.astype(int), m - 1)
    f = (t - i)[..., None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
