"""Emblème de la taverne, tracé une seule fois en courbes de Bézier d'après docs/taverne/reference.webp : un lys à trois pétales,
une tige en lame, un pied en pointe de flèche. Hauteur 1, pied en (0, 0), pointe en (0, 1), x de −0,43 à 0,43.
Sans Blender : python3 embleme.py écrit docs/taverne/embleme.svg."""
import os

import numpy as np

# contours de droite : point de départ, puis courbes (deux poignées, arrivée) ou points seuls (droite)
PETALE = [(0, 1.0), ((0.030, 0.925), (0.130, 0.865), (0.135, 0.785)), ((0.138, 0.720), (0.090, 0.670), (0.056, 0.585)), ((0.068, 0.680), (0.045, 0.775), (0, 0.850))]
TIGE = [(0, 0.785), ((0.028, 0.700), (0.034, 0.500), (0.042, 0.262)), ((0.055, 0.212), (0.084, 0.212), (0.096, 0.288)), ((0.130, 0.275), (0.160, 0.268), (0.188, 0.250)), ((0.130, 0.190), (0.070, 0.120), (0, 0))]
COTE = [(0.085, 0.488), ((0.078, 0.600), (0.140, 0.655), (0.250, 0.680)), ((0.320, 0.695), (0.375, 0.710), (0.430, 0.752)), ((0.398, 0.660), (0.425, 0.560), (0.388, 0.470)),
        ((0.350, 0.392), (0.240, 0.345), (0.128, 0.325)), ((0.215, 0.380), (0.285, 0.440), (0.288, 0.500)), ((0.290, 0.552), (0.262, 0.566), (0.222, 0.560)), ((0.165, 0.552), (0.118, 0.530), (0.085, 0.488))]


def ligne(trace, n=14):
    """Tracé -> points."""
    P = [trace[0]]
    for s in trace[1:]:
        if not isinstance(s[0], tuple):
            P.append(s)
            continue
        a, (b, c, d) = P[-1], s
        for k in range(1, n + 1):
            t, u = k / n, 1 - k / n
            P.append(tuple(u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i] for i in (0, 1)))
    return P


def miroir(P):
    return [(-x, y) for x, y in reversed(P)]


def contours(n=14):
    """Les quatre pièces de l'emblème, chacune un polygone fermé."""
    p, t, c = ligne(PETALE, n), ligne(TIGE, n), ligne(COTE, n)[:-1]
    return [p + miroir(p)[1:-1], t + miroir(t)[1:-1], c, miroir(c)]


def distance(X, Y, polys):
    """Distance signée (positive dedans) des points X, Y à un ensemble de polygones."""
    d, dedans = np.full(X.shape, 1e9), np.zeros(X.shape, bool)
    for P in polys:
        ici = np.zeros(X.shape, bool)
        for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
            ex, ey = x1 - x0, y1 - y0
            t = np.clip(((X - x0) * ex + (Y - y0) * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
            d = np.minimum(d, np.hypot(X - x0 - t * ex, Y - y0 - t * ey))
            if y0 != y1:
                ici ^= ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0)
        dedans |= ici
    return np.where(dedans, d, -d)


def svg(fichier):
    def chemin(trace, s):
        q = lambda p: f"{500 + s * p[0] * 1000:.0f} {1060 - p[1] * 1000:.0f}"
        return f"M{q(trace[0])}" + "".join(f"C{q(c[0])} {q(c[1])} {q(c[2])}" if isinstance(c[0], tuple) else f"L{q(c)}" for c in trace[1:]) + "Z"
    d = "".join(chemin(t, s) for t in (PETALE, TIGE, COTE) for s in (1, -1))
    with open(fichier, "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1120" role="img" aria-label="Emblème de la taverne"><rect width="1000" height="1120" fill="#8e1f24"/><path fill="#e8c794" d="{d}"/></svg>\n')


if __name__ == "__main__":
    svg(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../docs/taverne/embleme.svg"))
