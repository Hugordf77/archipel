"""Points des rochers (numpy seul) : partagés entre Blender et le calage des silhouettes."""
import zlib

import numpy as np

from cotes import AXE, PX, SOL

SERRE = .018  # m
PAVES = ("doigt", "pouce")


def points(bloc, n=46):
    """(centre, sommets locaux n×3) d'un bloc, en mètres."""
    nom, x0, x1, y0, y1, y, hy, rot, carrure = bloc
    r = np.random.default_rng(zlib.crc32(nom.encode()))
    d = r.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    for _ in range(6):  # écarte les points trop proches, sans régulariser
        v = d[:, None] - d[None]
        q = (v ** 2).sum(2) + np.eye(n)
        d += .012 * (v / q[..., None] ** 1.5).sum(1)
        d /= np.linalg.norm(d, axis=1)[:, None]
    ray = (np.abs(d) ** carrure).sum(1) ** (-1 / carrure)
    p = d * ray[:, None] * r.uniform(.93, 1.03, n)[:, None]
    lx, lz = (x1 - x0) / PX, (y1 - y0) / PX
    b = lambda a, l: ((a - a.min()) / (a.max() - a.min()) - .5) * l  # noqa: E731
    p = np.stack([b(p[:, 0], lx), b(p[:, 1], 2 * hy), b(p[:, 2], lz)], 1)
    t = np.radians(rot)
    x, z = p[:, 0] * np.cos(t) + p[:, 2] * np.sin(t), -p[:, 0] * np.sin(t) + p[:, 2] * np.cos(t)
    p = np.stack([b(x, lx), p[:, 1], b(z, lz)], 1)  # garde l'encombrement relevé sur l'image
    return np.array([((x0 + x1) / 2 - AXE) / PX, y, (SOL - (y0 + y1) / 2) / PX]), p


# ---- étape 2 : pierres taillées, définies par leurs plans de cassure ------------------------------------------
def plans(bloc, calage=None):
    """(centre, normales k×3, distances k, sommets) : polyèdre de grands plans très inégaux, dans la boîte du bloc.

    Un plan garde le côté n·x <= d. Les mêmes plans servent au découpage (étape 2) et à la sculpture (étape 3).
    """
    if bloc[0] in ("crane", "visage", "nez"):
        import tete
        return tete.plans(bloc[0])
    nom, x0, x1, y0, y1, y, hy, rot, carrure = bloc
    r = np.random.default_rng(zlib.crc32(("taille" + nom).encode()))
    demi = np.array([(x1 - x0) / PX / 2, hy, (y1 - y0) / PX / 2])
    vraie = demi
    if nom in ("trapeze_D1", "trapeze_avant_D", "trapeze_G1"):  # dalle allongée : c'est elle qui fait la pente de la nuque à l'épaule
        demi = demi * np.array([1.15, 1, .62])
    q = carrure / (carrure - 1)
    if nom.startswith(PAVES):  # pavé : six faces un peu de travers, arêtes et coins abattus
        n = np.repeat(np.eye(3), 2, 0) * np.tile([1, -1], 3)[:, None] + r.normal(size=(6, 3)) * .09
        co = np.array([(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) if abs(i) + abs(j) + abs(k) > 1], float)
        co = co[r.random(len(co)) < .85]
        n = np.concatenate([n, co + r.normal(size=co.shape) * .22])
        n /= np.linalg.norm(n, axis=1)[:, None]
        u = np.concatenate([r.uniform(.95, 1, 6), r.uniform(.66, .82, len(co))])
        d = (np.abs(n) * demi).sum(1) * u
        d[:6] = (np.abs(np.repeat(np.eye(3), 2, 0)) * demi).sum(1) * u[:6]
    else:
        nb, n = int(r.integers(36, 47)), []
        while len(n) < nb:  # directions espacées d'au moins 17°, donc des plans de tailles inégales
            v = r.normal(size=3)
            v /= np.linalg.norm(v)
            if all(v @ w < .956 for w in n):
                n.append(v)
        n = np.array(n)
        d = ((np.abs(n) * demi) ** q).sum(1) ** (1 / q) * r.uniform(.87, 1.0, nb)
        for _ in range(8):  # rabote les pointes
            p = sommets(n, d)
            h = ((np.abs(p) / demi) ** carrure).sum(1) ** (1 / carrure)
            i = h.argmax()
            if h[i] < 1.07:
                break
            v = p[i] / demi ** 2
            v = v / np.linalg.norm(v) + r.normal(size=3) * .12
            v /= np.linalg.norm(v)
            n, d = np.vstack([n, v]), np.append(d, (p[i] @ v) * 1.0 / h[i])
        if nom in ("trapeze_D1", "trapeze_G1", "dos_haut"):  # le haut du dos s'arrondit vers l'arrière
            for v, u in (((0, .45, .89), .82), ((0, .75, .66), .72), ((0, .93, .37), .84), ((0, -.55, .83), .88)):
                v = np.array(v) + r.normal(size=3) * .04
                v /= np.linalg.norm(v)
                n, d = np.vstack([n, v]), np.append(d, ((np.abs(v) * demi) ** q).sum() ** (1 / q) * u)
        if nom.startswith("talon"):  # l'arrière du pied rentre vers la cheville
            for v, u in (((0, .80, .60), .70), ((0, .94, .34), .84)):
                v = np.array(v) + r.normal(size=3) * .04
                v /= np.linalg.norm(v)
                n, d = np.vstack([n, v]), np.append(d, ((np.abs(v) * demi) ** q).sum() ** (1 / q) * u)
        if nom.startswith("orteil"):  # dessus en pente vers l'avant
            cote = {"orteil_D1": -1, "orteil_D5": -1, "orteil_G4": 1, "orteil_G5": 1}.get(nom)
            pentes = ([] if nom[-1] == "5" else [((0, -.50, .87), .66), ((0, -.82, .57), .80)]) + ([((.72 * cote, -.15, .68), .62)] if cote else [])
            for v, u in pentes:
                v = np.array(v) + r.normal(size=3) * .05
                v /= np.linalg.norm(v)
                n, d = np.vstack([n, v]), np.append(d, (np.abs(v) * demi).sum() * u)
    t = np.radians(rot)
    n = np.stack([n[:, 0] * np.cos(t) + n[:, 2] * np.sin(t), n[:, 1], -n[:, 0] * np.sin(t) + n[:, 2] * np.cos(t)], 1)
    s = sommets(n, d)
    dep = np.array(calage or [0] * 6)
    vise = 2 * vraie * (1 + dep[3:])
    c, e = (s.min(0) + s.max(0)) / 2, vise / (s.max(0) - s.min(0))
    d = d - n @ c
    n = n / e
    l = np.linalg.norm(n, axis=1)
    centre = np.array([((x0 + x1) / 2 - AXE) / PX, y, (SOL - (y0 + y1) / 2) / PX]) + dep[:3]
    n, d = n / l[:, None], d / l + SERRE  # gonfle un peu : les blocs voisins se touchent
    return centre, n, d, sommets(n, d)


def sommets(n, d):
    """Sommets du polyèdre {x : n·x <= d} (toutes les intersections de trois plans qui restent dedans)."""
    k = len(n)
    i, j, l = np.array([(a, b, c) for a in range(k) for b in range(a + 1, k) for c in range(b + 1, k)]).T
    m = np.stack([n[i], n[j], n[l]], 1)
    det = np.linalg.det(m)
    ok = np.abs(det) > 1e-5
    p = np.linalg.solve(m[ok], np.stack([d[i], d[j], d[l]], 1)[ok][..., None])[..., 0]
    return p[(p @ n.T <= d + 1e-7).all(1)]
