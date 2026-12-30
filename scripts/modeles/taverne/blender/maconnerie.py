"""Maçonnerie du dehors (demande de Hugo, 25/12/2026 : « essaye de mettre au meme niveau l'architecture mon jeu de base ») : les moellons ajustés du
manoir et du château (src/models/kit/maison/appareil.js, pierresAjustees et pierreAjustee), taillés ici dans Blender, des blocs aux arêtes usées pour les
angles, les marches et les cheminées, et l'enduit tombé par plaques, dont le bord a une épaisseur.
Repère d'un mur (with a(...)) : x le long, y vers le haut, z vers dehors."""
from maillage import *  # noqa: F403

hz = random.Random(31)  # son propre hasard : le reste de la maison ne bouge pas quand on ajoute une pierre
TEINTES_P = [(0.94, 0.91, 0.86), (0.99, 0.94, 0.84), (0.80, 0.79, 0.77), (0.95, 0.87, 0.75), (0.84, 0.86, 0.88), (0.70, 0.68, 0.65), (1.0, 0.98, 0.93), (0.86, 0.81, 0.73)]
MORTIER = (0.94, 0.87, 0.73)  # sable clair, comme au manoir : c'est lui qui dessine les pierres


def teinte(k=1.0):
    """Chaque pierre a la sienne : ocre, grise, blonde ou brune."""
    return np.clip(np.array(hz.choice(TEINTES_P)) * hz.uniform(0.80, 1.02) * k, 0, 1)


# ---------------------------------------------------------------- polygones convexes
def couper(p, a_, b, c):
    """Partie du polygone où a x + b y ≤ c."""
    r = []
    for i, P in enumerate(p):
        Q = p[(i + 1) % len(p)]
        u, v = a_ * P[0] + b * P[1] - c, a_ * Q[0] + b * Q[1] - c
        if u <= 0:
            r.append(P)
        if u * v < 0:
            t = u / (u - v)
            r.append((P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t))
    return r


def aire(p):
    return abs(sum(x * p[(i + 1) % len(p)][1] - y * p[(i + 1) % len(p)][0] for i, (x, y) in enumerate(p))) / 2


def aretes(p):
    o = []
    for i, (x, y) in enumerate(p):
        u, v = p[(i + 1) % len(p)]
        l = math.hypot(u - x, v - y) or 1
        n = ((v - y) / l, -(u - x) / l)
        o.append((*n, n[0] * x + n[1] * y))
    return o


def soustraire(polys, trou):
    E, out = aretes(trou), []
    for p in polys:
        morceaux, dedans = [], p
        for a_, b, c in E:
            if len(dedans) < 3:
                break
            m = couper(dedans, -a_, -b, -c)
            if len(m) > 2 and aire(m) > 1e-4:
                morceaux.append(m)
            dedans = couper(dedans, a_, b, c)
        out += [p] if len(dedans) < 3 or aire(dedans) < 1e-4 else morceaux
    return out


rect = lambda x0, x1, y0, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
cintre = lambda x, y0, yc, r, n=9: [(x - r, y0), (x + r, y0)] + [(x + r * math.cos(i / n * math.pi), yc + r * math.sin(i / n * math.pi)) for i in range(n + 1)]


def moellons(x0, x1, y0, y1, trous=(), l=0.58, h=0.38, joint=0.030, mini=0.016):
    """Découpe d'un mur : une cellule par pierre, en rangs décalés ; lits presque plats, joints montants presque droits."""
    G, y = [], y0
    while y < y1 - 0.02:
        hr = h * hz.uniform(0.70, 1.34)
        hr = y1 - y if y1 - y - hr < h * 0.5 else hr
        lr = l * hz.uniform(0.85, 1.20)
        x = x0 - lr * hz.uniform(0.2, 0.8)
        while x < x1 + lr:
            w = lr * hz.uniform(0.55, 1.50)
            if hz.random() > 0.07:
                G.append((x + w / 2, y + hr * (0.5 + hz.uniform(-0.17, 0.17))))
            x += w
        y += hr
    K, R, out = 3.2, 2.6 * l, []
    for i, (sx, sy) in enumerate(G):
        p = rect(x0, x1, y0, y1)
        for j, (qx, qy) in enumerate(G):
            dx, dy = qx - sx, qy - sy
            if j == i or abs(dx) > R or abs(dy) > R:
                continue
            p = couper(p, dx, K * dy, (dx * (qx + sx) + K * dy * (qy + sy)) / 2)
            if len(p) < 3:
                break
        if len(p) < 3:
            continue
        P = [p]
        for t in trous:
            P = soustraire(P, t)
        for q in P:
            for a_, b, c in aretes(q):
                q = couper(q, a_, b, c - joint / 2)
            q = [v for k, v in enumerate(q) if math.hypot(q[(k + 1) % len(q)][0] - v[0], q[(k + 1) % len(q)][1] - v[1]) > 0.03]
            if len(q) > 2 and aire(q) > mini:
                out.append(q)
    return out


def moellon(poly, d, z0=0.05, c=0.030, penche=0.12, col=None):
    """Une pierre : elle sort du mortier (z0), s'arrondit au bord, bombe et penche un peu ; d : sa saillie."""
    p = []
    for i, (x, y) in enumerate(poly):  # coins vifs rognés
        A, B = poly[i - 1], poly[(i + 1) % len(poly)]
        u, v = (A[0] - x, A[1] - y), (B[0] - x, B[1] - y)
        lu, lv = math.hypot(*u), math.hypot(*v)
        if (u[0] * v[0] + u[1] * v[1]) / (lu * lv) < -0.2 or min(lu, lv) < 0.1:
            p.append((x, y))
            continue
        ku, kv = min(0.075, lu * 0.26) / lu, min(0.075, lv * 0.26) / lv
        p += [(x + u[0] * ku, y + u[1] * ku), (x + v[0] * kv, y + v[1] * kv)]
    n = len(p)
    cx, cy = sum(q[0] for q in p) / n, sum(q[1] for q in p) / n
    tx, ty = hz.uniform(-penche, penche), hz.uniform(-penche, penche)
    E = aretes(p)
    P, N, C = [], [], []
    col = teinte() if col is None else np.array(col)
    haut = lambda x, y: max(z0 + 0.014, d + tx * (x - cx) + ty * (y - cy) + hz.uniform(-0.008, 0.008))
    for i, (x, y) in enumerate(p):
        e, f = E[i - 1], E[i]
        l = math.hypot(e[0] + f[0], e[1] + f[1]) or 1
        nx, ny = (e[0] + f[0]) / l, (e[1] + f[1]) / l
        h = haut(x, y)
        P += [(x, y, z0), (x - nx * c * 0.45, y - ny * c * 0.45, z0 + (h - z0) * 0.68), (x - nx * c * 1.8, y - ny * c * 1.8, h)]
        N += [(nx, ny, 0.15), (nx * 0.8, ny * 0.8, 0.7), (nx * 0.22 - tx, ny * 0.22 - ty, 1)]
        C += [col * 0.80, col * 0.98, col]
    P.append((cx, cy, d + hz.uniform(0.006, 0.020)))
    N.append((-tx, -ty, 1))
    C.append(col)
    F = []
    for i in range(n):
        j = (i + 1) % n
        for k in (0, 1):
            F += [(i * 3 + k, j * 3 + k, j * 3 + k + 1), (i * 3 + k, j * 3 + k + 1, i * 3 + k + 1)]
        F.append((i * 3 + 2, j * 3 + 2, n * 3))
    ou, ov = hz.random(), hz.random()
    S.ajoute("pierre", P, N, [(ou + v[0], ov + v[1] + v[2] * 0.7) for v in P], np.clip(C, 0, 1), F)


def fond_mortier(polys, z, pas=0.8, c=MORTIER):
    P, F = [], []
    for q in polys:
        X, H = [v[0] for v in q], [v[1] for v in q]
        nx, ny = max(1, math.ceil((max(X) - min(X)) / pas)), max(1, math.ceil((max(H) - min(H)) / pas))
        g, b, dx, dy = min(X), min(H), (max(X) - min(X)) / nx, (max(H) - min(H)) / ny
        for i in range(nx):
            for j in range(ny):
                m = couper(couper(couper(couper(q, -1, 0, -(g + dx * i)), 1, 0, g + dx * (i + 1)), 0, -1, -(b + dy * j)), 0, 1, b + dy * (j + 1))
                if len(m) > 2 and aire(m) > 1e-4:
                    k = len(P)
                    P += [(x, y, z) for x, y in m]
                    F += [(k, k + t, k + t + 1) for t in range(1, len(m) - 1)]
    S.ajoute("enduit", P, [(0, 0, 1)] * len(P), [(p[0] / 1.8, p[1] / 1.8) for p in P], c, F)


def mur_de_pierre(x0, x1, y0, y1, trous=(), z0=0.05, d=(0.115, 0.185), **k):
    """Pan de moellons sur son lit de mortier."""
    P = [rect(x0, x1, y0, y1)]
    for t in trous:
        P = soustraire(P, t)
    fond_mortier(P, z0 + 0.004)
    for q in moellons(x0, x1, y0, y1, trous, **k):
        moellon(q, hz.uniform(*d), z0)


# ---------------------------------------------------------------- blocs : angles, marches, cheminées
def bloc(x0, x1, y0, y1, z0, z1, c=None, sauf=("bas",), use=0.030, bouge=0.014):
    """Pierre taillée puis usée : huit coins qui ne tombent pas droit, arêtes rondes."""
    m = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    D = V(x1 - x0, y1 - y0, z1 - z0) / 2
    e = min(use, *(D * 0.55))
    b = min(bouge, *(D * 0.25))
    Q = {s: m + D * V(*s) - V(*s) * V(hz.uniform(0, b), hz.uniform(0, b), hz.uniform(0, b)) for s in [(i, j, k) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]}
    c = teinte() if c is None else np.clip(np.array(c) * hz.uniform(0.82, 1.06) * V(1 + hz.uniform(-0.05, 0.05), 1, 1 + hz.uniform(-0.07, 0.05)), 0, 1)
    ou, ov = hz.random(), hz.random()
    P, N, UV, C, F = [], [], [], [], []
    for ax in range(3):
        for s in (-1, 1):
            if ax == 1 and ("bas" if s < 0 else "haut") in sauf:
                continue
            u, w = [t for t in range(3) if t != ax]
            coins = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = [0, 0, 0]
                q[ax], q[u], q[w] = s, i, j
                coins.append(tuple(q))
            n0 = np.eye(3)[ax] * s
            k = len(P)
            for q in coins:
                v = V(*q)
                P.append(Q[q] - (v - n0) * e * 1.15)
                N.append(n0 + (v - n0) * 0.13)
                C.append(c)
            for q in coins:
                v = V(*q)
                P.append(Q[q] - v * e * 0.36)
                N.append(n0 + (v - n0) * 0.85)
                C.append(c * 0.94)
            UV += [(ou + p[2] - m[2], ov + p[1] - m[1]) if ax == 0 else (ou + p[u] - m[u], ov + p[w] - m[w]) for p in P[k:]]
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)] + [t for i in range(4) for t in ((k + i, k + (i + 1) % 4, k + 4 + (i + 1) % 4), (k + i, k + 4 + (i + 1) % 4, k + 4 + i))]
    S.ajoute("pierre", P, N, UV, np.clip(C, 0, 1), F)


# ---------------------------------------------------------------- enduit
def bosse(u, y):
    """Relief d'un enduit posé à la main : larges vagues, puis coups de taloche."""
    return 0.020 * math.sin(u * 1.17 + 1.3 * math.sin(y * 0.71)) * math.sin(y * 1.05 + 0.6 * math.sin(u * 0.9)) + 0.007 * math.sin(u * 4.3 + y * 1.9) * math.sin(y * 3.7 - u * 1.1)


def pente(u, y, e=0.05):
    return (-(bosse(u + e, y) - bosse(u - e, y)) / (2 * e), -(bosse(u, y + e) - bosse(u, y - e)) / (2 * e), 1)


SOUS_ENDUIT = (0.84, 0.72, 0.55)


def boite_eclat(u, y, l, h):
    """Le carré de mur qu'une plaque tombée remplace (crepi le laisse ouvert)."""
    return rect(u - l * 0.74, u + l * 0.74, y - h * 0.74, y + h * 0.74)


def eclat(u, y, l, h, teint):
    """Enduit tombé : un vrai creux. Cassure de l'enduit blanc, sous-couche de sable qui dépasse, moellons au fond. teint(u, y) : couleur du mur."""
    f = [hz.uniform(0, 6) for _ in range(4)]
    L, H = l * 0.74, h * 0.74
    T = sorted([i / 40 * math.tau + 0.01 for i in range(40)] + [math.atan2(b * H, a_ * L) % math.tau for a_ in (-1, 1) for b in (-1, 1)])
    z = bosse(u, y)
    fond_mortier([boite_eclat(u, y, l, h)], z - 0.050, 0.6)
    for q in moellons(u - l * 0.62, u + l * 0.62, y - h * 0.62, y + h * 0.62, l=0.40, h=0.25, joint=0.024, mini=0.006):
        moellon(q, z + hz.uniform(-0.034, -0.012), z - 0.052, 0.018, 0.05)
    P, N, C, F = [], [], [], []
    m = 6
    for t in T:
        c, s_ = math.cos(t), math.sin(t)
        k = 1 + 0.13 * math.sin(2 * t + f[0]) + 0.10 * math.sin(3 * t + f[1]) + 0.06 * math.sin(7 * t + f[2]) + 0.04 * math.sin(13 * t + f[3]) + hz.uniform(-0.05, 0.05)
        e = min(L / max(1e-6, abs(c)), H / max(1e-6, abs(s_)))
        x, v = u + c * k * l / 2, y + s_ * k * h / 2
        w = hz.uniform(0.012, 0.030) + 0.035 * max(0, math.sin(4 * t + f[1]))
        g, leve = bosse(x, v), hz.uniform(0.002, 0.010)
        for (px, py), pz, no, co in (((u + c * e, y + s_ * e), bosse(u + c * e, y + s_ * e), pente(u + c * e, y + s_ * e), teint(u + c * e, y + s_ * e)),
                                     ((x, v), g + leve, pente(x, v), teint(x, v)),
                                     ((x, v), g + leve, (-c, -s_, 0.35), np.array(teint(x, v)) * 0.95),
                                     ((x - c * 0.004, v - s_ * 0.004), g - 0.016, (-c * 0.5, -s_ * 0.5, 1), SOUS_ENDUIT),
                                     ((x - c * w, v - s_ * w), g - 0.019, (-c * 0.6, -s_ * 0.6, 0.8), np.array(SOUS_ENDUIT) * 0.96),
                                     ((x - c * (w + 0.008), v - s_ * (w + 0.008)), g - 0.056, (-c, -s_, 0.15), np.array(SOUS_ENDUIT) * 0.80)):
            P.append((px, py, pz))
            N.append(no)
            C.append(co)
    n = len(T)
    for i in range(n):
        j = (i + 1) % n
        for k in (0, 2, 3, 4):
            F += [(i * m + k, i * m + k + 1, j * m + k + 1), (i * m + k, j * m + k + 1, j * m + k)]
    F = [(a_, c, b) for a_, b, c in F]
    S.ajoute("enduit", P, N, [(p[0] / 1.8, p[1] / 1.8) for p in P], np.clip(C, 0, 1), F)
