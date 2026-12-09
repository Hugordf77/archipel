"""Ce que Guilhem porte par-dessus son manteau : demi-cape, broches et chaînettes, épaulière et sa sangle, brassards,
poignet, bracelet, ceintures, dague, cheval de bois, fermoirs, boucles des bottes.
Cape et épaulière sont dessinées dans la pose de la planche, puis ramenées en pose de liaison (gu_cotes.liaison_poids)."""
import bpy
import numpy as np

import gu_cotes as K
import gu_corps as V
import gu_outils as G
import atelier as A
import corps as C


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def rayons(sup, P, D):
    """Un rayon par point, chacun sa direction."""
    Q, N = [], []
    for p, d in zip(np.asarray(P, float), np.asarray(D, float)):
        q, _, i, _ = sup.arbre.ray_cast(p.tolist(), d.tolist())
        if q is None:
            q, _, i, _ = sup.arbre.find_nearest(p.tolist())
        Q.append(tuple(q))
        N.append(sup._lisse(q, i))
    return np.array(Q), np.array(N)


def ruban(L, N, demi, ep, couleur, nv=9, ferme=False, bord=0.0022, bombe=0.0):
    """Sangle posée : ligne L (n × 3), dehors N (n × 3), demi-largeur, épaisseur ; bords ronds, face du dessous ouverte."""
    L, N = np.asarray(L, float), unit(N)
    t = np.roll(L, -1, 0) - np.roll(L, 1, 0) if ferme else np.gradient(L, axis=0)
    b = unit(np.cross(N, unit(t)))
    demi = np.broadcast_to(np.asarray(demi, float), len(L))
    w = np.concatenate([[-1, -1], np.linspace(-1, 1, nv - 2) * 0.985, [1, 1]]) if nv > 5 else np.array([-1, -1, 0, 1, 1.0])
    h = np.ones(len(w)) * ep
    h[[0, -1]] = -0.0012
    h[[1, -2]] = ep - bord * 0.75
    h[2:-2] += bombe * (1 - w[2:-2] ** 2)
    P = L[:, None] + b[:, None] * (w[None, :, None] * demi[:, None, None]) + N[:, None] * h[None, :, None]
    n, m = P.shape[:2]
    F = C.grille_faces(m, n)
    if ferme:
        k, u = (n - 1) * m, np.arange(m - 1)
        F = np.concatenate([F, np.stack([k + u, k + u + 1, u + 1, u], 1)])
    P = P.reshape(-1, 3)
    NN = np.repeat(N, m, 0)
    return P, C.oriente(P, F, NN), couleur


def uv_ruban(n, nv=9):
    """Place en travers de chaque point d'un ruban (0 à 1) : les filets des deux bords, dans la case « Sangle »."""
    w = np.concatenate([[-1, -1], np.linspace(-1, 1, nv - 2) * 0.985, [1, 1]])
    return np.column_stack([np.full(n * len(w), 0.5), np.tile((w + 1) / 2, n)])


def unie(m):
    """Morceau sans filet."""
    return np.full((len(m[0]), 2), 0.5)


# ---- demi-cape (pose de la planche, sur son épaule gauche, x > 0) -------------------------------------------------------
BROCHE_AV, BROCHE_AR = np.array([0.1130, 1.2050, 0.1130]), np.array([0.0866, 1.2055, -0.1200])
CU = [0, .12, .24, .38, .50, .62, .75, .88, 1.0]
CAPE_T = [(.113, 1.207, .118), (.114, 1.246, .098), (.110, 1.277, .066), (.106, 1.297, .030), (.104, 1.304, -.005), (.102, 1.306, -.035), (.098, 1.303, -.060), (.093, 1.297, -.078), (.086, 1.288, -.090)]
CAPE_S = [(.113, 1.205, .119), (.138, 1.202, .112), (.175, 1.205, .085), (.220, 1.214, .045), (.244, 1.212, -.018), (.228, 1.203, -.085), (.176, 1.190, -.128), (.121, 1.185, -.140), (.066, 1.190, -.112)]
CAPE_M = [(.113, 1.204, .119), (.140, 1.165, .112), (.188, 1.142, .082), (.248, 1.128, .035), (.280, 1.110, -.035), (.250, 1.085, -.118), (.188, 1.065, -.162), (.122, 1.045, -.168), (.044, 1.035, -.118)]
CAPE_H = [(.113, 1.202, .119), (.139, 1.122, .100), (.186, 1.073, .068), (.268, 1.036, .016), (.312, 1.006, -.062), (.264, .962, -.148), (.190, .930, -.190), (.112, .898, -.188), (.019, .874, -.125)]
EP_CAPE = 0.0062


def cape_surface(u, v):
    c = [np.stack([A.pchip(CU, np.array(L)[:, k])(u) for k in range(3)], 1).astype(float) for L in (CAPE_T, CAPE_S, CAPE_M, CAPE_H)]
    # lisse en travers aussi : Catmull-Rom sur quatre lignes, aux places 0, 0,3, 0,65, 1
    s = np.interp(v, [0, 0.30, 0.65, 1.0], [0, 1, 2, 3])
    q = [2 * c[0] - c[1], *c, 2 * c[3] - c[2]]
    q = np.stack(q)
    i = np.minimum(s.astype(int), 2)
    f = (s - i)[:, None]
    j = np.arange(len(u))
    a, b, cc, d = q[i, j], q[i + 1, j], q[i + 2, j], q[i + 3, j]
    return 0.5 * (2 * b + (cc - a) * f + (2 * a - 5 * b + 4 * cc - d) * f ** 2 + (3 * b - a - 3 * cc + d) * f ** 3)


def plis_cape(u, v):
    """Gros plis tombants dans le dos, rouleaux tirés d'une broche à l'autre sur l'épaule, tension autour de la broche."""
    # places des crêtes dans le dos
    # quatre gros rouleaux ronds, séparés par des creux étroits, qui s'ouvrent vers le bas
    c = np.interp(u + 0.030 * (1 - v), [0.560, 0.700, 0.800, 0.915, 1.0], [0, 1, 2, 3, 4.0])
    h = (np.abs(np.sin(np.pi * c)) ** 0.95 - 0.60) * 0.0290 * A.lisse(0.06, 0.95, v) * A.lisse(0.550, 0.640, u)
    # bord du dos : retombe contre le manteau
    h = h * (1 - 0.6 * A.lisse(0.97, 1.0, u))
    # rouleaux du haut
    r = v + 0.05 * np.sin(u * 5)
    h = h + 0.0085 * (np.abs(np.sin(np.pi * np.clip(r, 0, 0.36) / 0.12)) ** 0.8 - 0.4) * A.lisse(0.36, 0.26, v) * A.lisse(0.08, 0.30, u) * A.lisse(1.0, 0.86, u)
    # tirés depuis la broche de devant
    an = np.arctan2(v * 0.9, u + 0.02)
    h = h + 0.0042 * np.sin(an * 11 + 0.5) * A.lisse(0.50, 0.10, u) * A.lisse(0.0, 0.08, u) * A.lisse(0.05, 0.25, v)
    return h + 0.0040 * np.sin(u * 21 + 2 * v) * A.lisse(0.3, 1.0, v) * A.lisse(0.15, 0.3, u) * A.lisse(0.62, 0.5, u)


def cape(nu=241, nv=141):
    u = np.linspace(0, 1, nu) ** 1.0
    u = np.concatenate([[0], np.linspace(0.012, 1, nu - 1)])
    S = G.surface(cape_surface, nu, nv, u)
    N = unit(np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0)))
    N *= np.sign((N * (S - [0.10, 1.05, -0.03])).sum())
    U, W = np.meshgrid(u, np.linspace(0, 1, nv))
    h = plis_cape(U.ravel(), W.ravel()).reshape(nv, nu)
    S = S + N * h[..., None]
    n2 = np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0))
    cote = int(np.sign((n2 * (S - [0.10, 1.05, -0.03])).sum()))
    P, F, c = G.feuille(S, EP_CAPE, K.CAPE, "#a8722f", rond=4, cote=cote)
    o = G.objet("GCape", [(P, F, c)])
    A.lisser(o.data, 1)
    P = A.vers_jeu(A.sommets(o.data)).astype(float)
    a = o.data.attributes.new("uv", "FLOAT2", "POINT")
    a.data.foreach_set("vector", G.uv_feuille(nu, nv, 4, u).astype(np.float32).ravel())
    A.pose_sommets(o.data, A.vers_blender(K.liaison_poids(P, "GCape")))
    return o


# ---- broches en hirondelle et chaînettes ------------------------------------------------------------------------------
def champ_hirondelle(g):
    """Hirondelle de laiton, ailes ouvertes, queue en fourche (plan x, y ; z : dehors)."""
    f = g.ellipsoide((0.0, 0.0, 0.0), (0.0062, 0.0115, 0.0058))
    f = A.union(f, g.ellipsoide((0.0, -0.0110, 0.0012), (0.0052, 0.0056, 0.0052)), 0.0030)
    f = A.union(f, g.capsule((0, -0.0150, 0.001), (0, -0.0200, -0.0004), 0.0020, 0.0007), 0.0015)
    for s in (-1, 1):
        ail = [(0.002, -0.0030), (0.0120, -0.0075), (0.0210, -0.0030), (0.0270, 0.0075), (0.0290, 0.0175)]
        r = [0.0058, 0.0056, 0.0046, 0.0030, 0.0010]
        for k in range(4):
            a, b = ail[k], ail[k + 1]
            f = A.union(f, g.capsule((s * a[0], a[1], 0.0), (s * b[0], b[1], -0.0010), r[k], r[k + 1], (1, 1, 1.5)), 0.0025)
        f = A.union(f, g.capsule((s * 0.0015, 0.0080, 0), (s * 0.0060, 0.0190, 0.0004), 0.0036, 0.0026, (1, 1, 1.3)), 0.0025)
        f = A.union(f, g.capsule((s * 0.0060, 0.0190, 0.0004), (s * 0.0125, 0.0310, 0.0), 0.0026, 0.0007, (1, 1, 1.2)), 0.0015)
        # plumes gravées
        for t in (0.35, 0.60, 0.82):
            q = G.spline(ail, np.array([t]))[0]
            f = f + 0.0006 * A.cloche((g.X * s - q[0]) * 0.7 + (g.Y - q[1]) * 0.7, 0.0009) * (g.Z > 0) * A.lisse(0.006, 0.010, g.X * s)
    return f


def hirondelle(c, n, haut, ech=1.0, pas=0.0007):
    g = A.Grille((-0.034, -0.024, -0.009), (0.034, 0.035, 0.010), pas)
    P, F = G.brut(g.maille(champ_hirondelle(g).astype(A.F32), "Tmp", 1))
    A.retire("Tmp")
    n = unit(n)
    h = unit(np.asarray(haut, float) - (np.asarray(haut, float) @ n) * n)
    R = np.stack([np.cross(h, n), h, n])
    return P * ech @ R + c, F, K.LAITON


def chaine(a, b, creux, sup, dessus, maillon=0.0072, cotes=8):
    """Chaînette pendante de a à b : un boudin renflé à chaque maillon (relief simple)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 60)
    L = a + (b - a) * t[:, None] - np.array([0, 1, 0]) * (creux * 4 * t * (1 - t))[:, None]
    d = np.array([0, 0, -1.0 if dessus > 0 else 1.0])
    Q, N = sup.rayon(L * [1, 1, 0] + [0, 0, 0.4 * dessus], d.tolist())
    z = (Q + N * 0.0042)[:, 2]
    k = np.minimum(t, 1 - t) * 12
    z = np.where(k < 1, L[:, 2] * (1 - A.lisse(0, 1, k)) + z * A.lisse(0, 1, k), z)
    L = np.column_stack([L[:, :2], z])
    n = int(np.linalg.norm(np.diff(L, axis=0), axis=1).sum() / maillon)
    L = C.courbe(L, n * 8 + 1)
    ph = np.linspace(0, n, len(L))
    r = 0.0016 + 0.0016 * np.abs(np.sin(np.pi * ph)) ** 0.7
    return *C.tube(None, L, r, cotes), K.LAITON


def broches():
    """Une broche devant, une dans le dos, chacune reliée à l'épaulière."""
    cap, man = bpy.data.objects["GCape"], bpy.data.objects["GManteau"]
    sup = C.Support(cap, man, bpy.data.objects["GRevers"], bpy.data.objects["GCorail"], bpy.data.objects["GChemise"], bpy.data.objects["GTete"])
    Q, N = sup.rayon([(0.1160, 1.2030, 0.4)], (0, 0, -1))
    n1 = unit(N[0] * [0.6, 0.4, 1] + [0, 0, 0.6])
    c1 = Q[0] + n1 * 0.0050
    Q, N = sup.rayon([(0.0866, 1.2055, -0.4)], (0, 0, 1))
    n2 = unit(N[0] * [0.5, 0.4, 1] - [0, 0, 0.5])
    c2 = Q[0] + n2 * 0.0050
    G.objet("GBroches", [hirondelle(c1, n1, (0.55, 0.85, 0)), hirondelle(c2, n2, (0.75, 0.80, 0))])
    G.objet("GChaines", [chaine(c1 + [-0.008, -0.010, 0.002], (-0.1010, 1.2050, 0.1060), 0.052, sup, 1), chaine(c2 + [-0.008, -0.010, -0.002], (-0.0960, 1.2000, -0.1010), 0.040, sup, -1)])


# ---- épaulière (pose de la planche ; dessinée à x > 0 puis reflétée : il la porte à droite) ------------------------------
EU = [-1, -0.5, 0, 0.5, 1]
BORDS = [  # de devant à derrière : bord du cou, bout de la plaque, puis de chacune des trois lames
    [(.0950, 1.2300, .1080), (.1160, 1.2780, .0620), (.1230, 1.2960, -.0060), (.1100, 1.2740, -.0700), (.0820, 1.2100, -.1080)],
    [(.1620, 1.1620, .0760), (.2120, 1.2180, .0480), (.2330, 1.2460, -.0140), (.2080, 1.2180, -.0780), (.1520, 1.1620, -.0960)],
    [(.1800, 1.1440, .0660), (.2360, 1.1740, .0440), (.2590, 1.1930, -.0180), (.2320, 1.1740, -.0820), (.1740, 1.1480, -.0960)],
    [(.1920, 1.1140, .0600), (.2510, 1.1320, .0400), (.2750, 1.1440, -.0210), (.2470, 1.1320, -.0820), (.1880, 1.1180, -.0940)],
    [(.2020, 1.0880, .0520), (.2570, 1.0880, .0350), (.2790, 1.0890, -.0230), (.2520, 1.0880, -.0790), (.2060, 1.0880, -.0880)],
]
EP_CUIR = 0.0050


def lame(k):
    """Surface de la plaque k (0 : la grande ; 1 à 3 : les lames, dont le haut passe sous la précédente)."""
    e0, e1 = np.array(BORDS[k]), np.array(BORDS[k + 1])
    if k:
        e0 = e0 + (np.array(BORDS[max(k - 1, 0)]) - e0) * (0.42 if k == 1 else 0.75) - np.array([0.0120, 0.0040, 0])

    def f(u, v):
        s = (u * 1.0)
        a, b = G.spline(e0, s), G.spline(e1, s)
        q = a + (b - a) * v[:, None]
        o = unit(q - [0.145, 1.145, -0.015])
        # galbe, et bout qui se relève
        return q + o * (0.0075 * np.sin(np.pi * np.clip(v, 0, 1)) + 0.0020 * (k > 0) * v ** 3)[:, None]
    return f


def epauliere(nu=73, nv=33):
    cuir, bord, uv = [], [], []
    for k in range(4):
        f = lame(k)
        uv.append(G.uv_feuille(nu, nv if k == 0 else 25, 4) + [2.0 * (k > 0), 0])
        # coins arrondis : la largeur se resserre aux deux bouts
        def g(u, v, f=f):
            return f(u, v)
        S = G.surface(g, nu, nv if k == 0 else 25)
        n2 = np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0))
        cote = int(np.sign((n2 * (S - [0.145, 1.10, -0.015])).sum()))
        cuir.append(G.feuille(S, EP_CUIR, K.CUIR, "#5f3626", rond=4, cote=cote))
        # bourrelet du bord
        m, n = S.shape[:2]
        t = np.concatenate([S[0], S[1:, -1], S[-1, -2::-1], S[-2:0:-1, 0]]) if k == 0 else np.concatenate([S[m // 3:, -1], S[-1, -2::-1], S[-2:m // 3 - 1:-1, 0]])
        nn = unit(t - [0.145, 1.145, -0.015])
        L = C.courbe((t + nn * 0.0006)[::4], 150 if k == 0 else 120, ferme=(k == 0))
        bord.append((*C.tube(None, L, 0.0036, 8, ferme=(k == 0)), "#8a5038"))
    sup = None
    riv = []
    for u, v in ((0.07, 0.16), (0.07, 0.80), (0.93, 0.16), (0.93, 0.80)):
        p = lame(0)(np.array([u]), np.array([v]))[0]
        n = unit(p - [0.130, 1.160, -0.012])
        riv.append((*C.tourne_bouton(p + n * 0.0004, n, [(0.0046, -0.001), (0.0047, 0.0010), (0.0038, 0.0024), (0.0020, 0.0031), (0.0002, 0.0033)], 12)[:2], "#8f6a44"))
    for nom, L in (("GEpauliere", cuir), ("GBourrelets", bord), ("GRivets", riv)):
        L = [G.miroir(m) for m in L]
        P = np.concatenate([m[0] for m in L])
        Q = K.liaison_poids(P, nom)
        i, out = 0, []
        for p, f, c in L:
            out.append((Q[i:i + len(p)], f, c))
            i += len(p)
        o = G.objet(nom, out)
        if nom == "GEpauliere":
            import gu_decor as D
            D.pose_uv(o, np.concatenate(uv))


def sangle():
    """Sangle de l'épaulière, en diagonale dans le dos, qui passe sous la cape."""
    sup = C.Support(bpy.data.objects["GManteau"])
    xy = np.array([(-0.1020, 1.2060), (-0.0500, 1.1560), (0.0000, 1.1080), (0.0450, 1.0640), (0.0950, 1.0150), (0.1300, 0.9700)])
    L = C.courbe(np.column_stack([xy, np.zeros(len(xy))]), 60)
    Q, N = sup.rayon(L * [1, 1, 0] + [0, 0, -0.4], (0, 0, 1))
    import gu_decor as D
    D.pose_uv(G.objet("GSangle", [ruban(Q, N, 0.0150, 0.0042, K.CUIR)]), uv_ruban(60))


# ---- brassards, poignet de chemise, bracelet (pose de liaison) -----------------------------------------------------------
BY = [0.7860, 0.8200, 0.8700, 0.9200, 0.9520]
B_RX = A.pchip(BY, [0.0385, 0.0435, 0.0530, 0.0600, 0.0620])
B_RZ = A.pchip(BY, [0.0455, 0.0500, 0.0565, 0.0620, 0.0640])
LACAGES = (np.radians(40), np.radians(180))  # azimut depuis l'avant, + vers le corps


def sur_brassard(az, y, e=0.0):
    """Point du brassard gauche (x > 0) ; az : 0 devant, + vers le dedans."""
    return np.stack([V.SX - (B_RX(y) + e) * np.sin(az), y, V.SZ + (B_RZ(y) + e) * np.cos(az)], -1).astype(float)


def brassards():
    nu, nv = 145, 61
    az = np.linspace(0, 2 * np.pi, nu)[:-1]
    y = np.concatenate([[0.7860] * 3, np.linspace(0.7870, 0.9510, nv), [0.9520] * 3])
    e = np.concatenate([[-0.0060, -0.0030, -0.0006], np.full(nv, 0.0), [-0.0006, -0.0030, -0.0060]])
    Az, Y = np.meshgrid(az, y)
    E = np.repeat(e[:, None], len(az), 1)
    # bourrelets des deux bords, creux de la surpiqûre ; fente sous chaque laçage, bords relevés
    b = np.minimum(Y - 0.7860, 0.9520 - Y)
    E = E + 0.0018 * A.cloche(b - 0.0040, 0.0032) - 0.0009 * A.cloche(b - 0.0105, 0.0014)
    for a in LACAGES:
        d = np.abs((Az - a + np.pi) % (2 * np.pi) - np.pi) * B_RZ(Y)
        E = E - 0.0030 * A.lisse(0.0046, 0.0022, d) + 0.0010 * A.cloche(d - 0.0075, 0.0030)
    Y = Y - 0.0080 * A.cloche(((Az - LACAGES[0] + np.pi) % (2 * np.pi) - np.pi) * 0.06, 0.008) * A.lisse(0.93, 0.952, Y)
    P = sur_brassard(Az.ravel(), Y.ravel(), E.ravel())
    F = C.grille_faces(len(az), len(y), True)
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if (n * (P[F[:, 0]] - [V.SX, 0, V.SZ]) * [1, 0, 1]).sum() < 0:
        F = F[:, ::-1]
    th = C.bruit(P, 16, 21)
    k = np.clip(0.5 + 0.5 * th, 0, 1)[:, None] * 0.35
    c = A.hexa(K.CUIR) * (1 - k) + A.hexa("#935a3d") * k
    k = (0.5 * A.cloche(np.minimum(P[:, 1] - 0.786, 0.952 - P[:, 1]) - 0.004, 0.004))[:, None]
    c = c * (1 - k) + A.hexa("#96603f") * k
    G.objet("GBrassards", [(P, F, c), G.miroir((P, F, c))])
    L = []
    for a0 in LACAGES:
        rangs = np.linspace(0.805, 0.934, 6)
        for i in range(5):
            for s in (-1, 1):
                t = np.linspace(0, 1, 7)
                d = (2 * t - 1) * s * 0.0100
                yy = rangs[i] + (rangs[i + 1] - rangs[i]) * t
                h = 0.0026 * np.sin(np.pi * t) ** 0.5 + 0.0012 * (s > 0) * np.sin(np.pi * t) - 0.0006
                L.append((*C.tube(None, sur_brassard(a0 + d / B_RZ(yy), yy, h), 0.0017, 6), "#8d5b3c"))
    G.objet("GLacages", L + [G.miroir(m) for m in L])


def poignets():
    """À sa droite (x < 0) le poignet crème de la chemise ; à sa gauche le bracelet corail, tresse à trois brins."""
    g = A.Grille((0.105, 0.752, -0.085), (0.225, 0.800, 0.045), 0.0015)
    f = C.bande(g, V.SX, V.SZ, 0.0345, 0.0420, 0.7750, 0.0140, 0.0042, 0.0036)
    P, F = G.brut(g.maille(f, "Tmp", 1))
    A.retire("Tmp")
    G.objet("GPoignet", [G.miroir((P, F, K.CHEMISE))])
    n, tours = 360, 13
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    L = []
    for k in range(3):
        ph = a * tours + 2 * np.pi * k / 3
        r, dy = 0.0035 * np.sin(2 * ph), 0.0072 * np.sin(ph)
        Q = np.stack([V.SX + (0.0365 + r) * np.sin(a), 0.7730 + dy, V.SZ + (0.0440 + r) * np.cos(a)], 1)
        L.append((*C.tube(None, Q, 0.0056, 8, ferme=True), K.BRACELET))
    G.objet("GBracelet", L)


# ---- ceintures --------------------------------------------------------------------------------------------------------
def tour_taille(a, y, e=0.0):
    """Point du manteau à l'azimut a (0 devant, + vers x > 0), hauteur y, à e de la surface."""
    w, f, b = (A.pchip(V.MANTEAU[:, 0], V.MANTEAU[:, k])(y) for k in (1, 2, 3))
    c, d = (f + b) / 2, (f - b) / 2
    s, k = np.sin(a), np.cos(a)
    q = 2 / 2.25
    e = e - 0.0030 * A.cloche(np.asarray(y) - 0.895, 0.022)
    return np.stack([(w + e) * np.sign(s) * np.abs(s) ** q, np.broadcast_to(y, np.shape(a)) + 0.0, c + (d + e) * np.sign(k) * np.abs(k) ** q], -1).astype(float)


def pose_taille(deg, y, e, n=200, ferme=False):
    a = np.linspace(deg[0], deg[-1], n, endpoint=not ferme)
    yy = A.pchip(deg, y)(a).astype(float)
    ee = np.interp(a, deg, e) if np.ndim(e) else np.full(n, e)
    r = np.radians(a)
    P = tour_taille(r, yy, ee)
    h = 1e-3
    N = unit(np.cross(tour_taille(r + h, yy, ee) - tour_taille(r - h, yy, ee), tour_taille(r, yy + h, ee) * 1.0 - tour_taille(r, yy - h, ee)))
    N *= np.sign((N * (P - [0, 0, 0.03]) * [1, 0, 1]).sum(1))[:, None]
    return P, N


CEINT = 0.0178  # demi-largeur
BOUCLE = np.array([-0.0090, 0.8800])


def ceintures():
    P1, N1 = pose_taille([-180, -135, -90, -45, -10, 12, 45, 90, 135, 180], [0.8990, 0.9010, 0.9070, 0.9010, 0.8860, 0.8850, 0.8990, 0.9130, 0.9080, 0.8990], 0.0042, 220, True)
    d2 = [-172, -130, -90, -45, -12, 12, 45, 90, 135, 172, 225, 262]
    P2, N2 = pose_taille(d2, [0.8660, 0.8430, 0.8230, 0.8330, 0.8540, 0.8560, 0.8400, 0.8220, 0.8380, 0.8640, 0.8900, 0.9010],
                         [0.0014, 0.0014, 0.0014, 0.0024, 0.0040, 0.0040, 0.0030, 0.0014, 0.0030, 0.0084, 0.0092, 0.0090], 240)
    tour1 = ruban(P1, N1, CEINT, 0.0046, K.CUIR, ferme=True)
    tour2 = ruban(P2, N2, CEINT, 0.0046, "#75422d")
    import gu_decor as D
    D.pose_uv(G.objet("GCeintures", [tour1, tour2]), np.concatenate([uv_ruban(220), uv_ruban(240)]))
    sup = C.Support(bpy.data.objects["GCeintures"], bpy.data.objects["GManteau"])

    # bout de la ceinture, rabattu vers sa gauche (x > 0), en pente douce ; passant
    def bout(u, v):
        x = -0.0160 + u * 0.1060
        k = np.clip((x - 0.0740) / 0.0165, 0, 1)
        return x, 0.8825 - 0.0300 * u ** 1.1 + (2 * v - 1) * (CEINT - 0.0012) * np.sqrt(max(1 - k ** 2.2, 0.02))
    L = [(*C.plaque(sup, bout, 34, 12, 0.0052, 0.0026), "#834b34")]
    L.append((*C.plaque(sup, lambda u, v: (0.0640 + u * 0.0110 + 0.006 * (v - 0.5), 0.8985 + (2 * v - 1) * (CEINT + 0.0036)), 10, 16, 0.0062, 0.0030), K.CUIR))
    q = L[0][0]
    u = np.clip((q[:, 0] + 0.0160) / 0.1060, 0, 1)
    uv = np.column_stack([0 * u + 0.5, (q[:, 1] - 0.8825 + 0.0300 * u ** 1.1) / (2 * CEINT - 0.0024) + 0.5])
    D.pose_uv(G.objet("GLanieres", L), np.concatenate([uv, unie(L[1])]))
    # boucle ronde en laiton, ardillon
    s2 = C.Support(bpy.data.objects["GLanieres"], bpy.data.objects["GCeintures"], bpy.data.objects["GManteau"])
    an = np.linspace(0, 2 * np.pi, 56, endpoint=False)
    X, Y = BOUCLE[0] + 0.0240 * np.sign(np.cos(an)) * np.abs(np.cos(an)) ** 0.85, BOUCLE[1] + 0.0275 * np.sign(np.sin(an)) * np.abs(np.sin(an)) ** 0.9
    z0 = s2.rayon([(BOUCLE[0] - 0.012, BOUCLE[1], 0.4)], (0, 0, -1))[0][0, 2]
    L = np.column_stack([X, Y, np.full(56, z0 + 0.0052) - 0.0060 * A.lisse(0.006, 0.024, X - BOUCLE[0]) * A.lisse(0.022, 0.012, np.abs(Y - BOUCLE[1]))])
    M = [(*C.tube(None, L, 0.0043, 10, ferme=True), K.LAITON)]
    q = C.courbe([(BOUCLE[0] - 0.0230, BOUCLE[1] + 0.001, z0 + 0.0085), (BOUCLE[0] - 0.008, BOUCLE[1], z0 + 0.0115), (BOUCLE[0] + 0.0080, BOUCLE[1] - 0.001, z0 + 0.0080)], 12)
    M.append((*C.tube(None, q, np.linspace(0.0034, 0.0024, 12), 8), K.LAITON))
    G.objet("GBoucle", M)


# ---- fermoirs du manteau --------------------------------------------------------------------------------------------------
def fermoirs():
    sup = C.Support(bpy.data.objects["GManteau"])
    M = []
    for y in V.FERMOIRS:
        Q, N = sup.rayon([(x, y, 0.4) for x in (-0.0400, -0.0560, -0.0720, -0.0840)], (0, 0, -1))
        n = unit(N.mean(0))
        g = A.Grille(Q.min(0) - 0.016, Q.max(0) + 0.018, 0.0008)
        f = g.ellipsoide(Q[0] + n * 0.0056, (0.0088, 0.0088, 0.0082))
        f = A.union(f, g.capsule(Q[0] + n * 0.0046, Q[2] + n * 0.0040, 0.0030, 0.0030), 0.0020)
        f = A.union(f, g.ellipsoide(Q[2] + n * 0.0040, (0.0046, 0.0064, 0.0052)), 0.0015)
        for dy in (-0.0052, 0.0052):
            f = A.union(f, g.ellipsoide(Q[3] + n * 0.0030 + [0.002, dy, 0], (0.0046, 0.0046, 0.0044)), 0.0014)
        f = A.union(f, g.ellipsoide(Q[3] + n * 0.0030 - [0.0030, 0, 0], (0.0044, 0.0044, 0.0042)), 0.0014)
        M.append((*G.brut(g.maille(f.astype(A.F32), "Tmp", 1)), K.LAITON))
    A.retire("Tmp")
    G.objet("GFermoirs", M)


# ---- dague (à sa droite, x < 0) ---------------------------------------------------------------------------------------
DAGUE = (np.array([-0.1400, 0.9390, 0.1100]), np.array([-0.2400, 0.5640, -0.0200]))


def dague():
    a, b = DAGUE
    T = unit(b - a)
    n = unit(np.array([-0.78, 0, 0.62]) - (np.array([-0.78, 0, 0.62]) @ T) * T)
    w = np.cross(T, n)
    L = np.linalg.norm(b - a)

    def tour(prof, cotes=28, teinte=K.LAITON):
        """prof : place le long de l'axe (m), demi-largeur, demi-épaisseur."""
        an = np.linspace(0, 2 * np.pi, cotes, endpoint=False)
        P = np.concatenate([a + T * s + np.cos(an)[:, None] * w * r + np.sin(an)[:, None] * n * e for s, r, e in prof])
        F = C.grille_faces(cotes, len(prof), True)
        return P, F, teinte
    laiton, cuir = [], []
    laiton.append(tour([(0, .0002, .0002), (.0010, .0050, .0050), (.0060, .0100, .0100), (.0140, .0122, .0122), (.0220, .0104, .0104), (.0270, .0074, .0074), (.0300, .0082, .0082), (.0330, .0078, .0078), (.0340, .0002, .0002)]))
    g = [(.0320, .0072, .0066)]
    for i in range(9):  # fusée gainée de cuir, en spires
        s = .0350 + i * .0078
        g += [(s, .0078 + .0010 * np.sin(i / 8 * np.pi), .0070 + .0008 * np.sin(i / 8 * np.pi)), (s + .0060, .0080 + .0010 * np.sin(i / 8 * np.pi), .0072 + .0008 * np.sin(i / 8 * np.pi)), (s + .0070, .0072 + .0008 * np.sin(i / 8 * np.pi), .0064 + .0008 * np.sin(i / 8 * np.pi))]
    cuir.append(tour(g, 20, "#6d3c29"))
    # garde : barre courbe aux bouts ronds
    G0 = a + T * 0.1130
    gr = A.Grille(G0 - 0.045, G0 + 0.045, 0.0011)
    f = gr.ellipsoide(G0, (0.0140, 0.0100, 0.0140))
    for s in (-1, 1):
        p1, p2 = G0 + w * s * 0.0180 - T * 0.0010, G0 + w * s * 0.0290 - T * 0.0060
        f = A.union(f, gr.capsule(G0, p1, 0.0062, 0.0050), 0.004)
        f = A.union(f, gr.capsule(p1, p2, 0.0050, 0.0044), 0.003)
        f = A.union(f, gr.ellipsoide(p2, (0.0062, 0.0062, 0.0062)), 0.002)
    laiton.append((*G.brut(gr.maille(f.astype(A.F32), "Tmp", 1)), K.LAITON))
    A.retire("Tmp")
    # chape, fourreau, bouterolle
    laiton.append(tour([(.1190, .0002, .0002), (.1190, .0165, .0110), (.1215, .0178, .0122), (.1250, .0172, .0116), (.1400, .0168, .0112), (.1425, .0176, .0120), (.1450, .0170, .0114), (.1452, .0140, .0090)]))
    cuir.append(tour([(.1430, .0158, .0102), (.1800, .0152, .0098), (.2300, .0140, .0090), (.2800, .0122, .0080), (.3150, .0108, .0072), (.3300, .0100, .0068)], 28, "#8a4f34"))
    # nervure du fourreau
    for sg in (1, -1):
        Q = np.array([a + T * s + sg * n * (e - 0.0006) for s, e in ((.148, .0102), (.200, .0095), (.250, .0086), (.300, .0075), (.322, .0070))])
        cuir.append((*C.tube(None, C.courbe(Q, 30), 0.0018, 6), "#94583b"))
    laiton.append(tour([(.3180, .0090, .0060), (.3185, .0116, .0080), (.3210, .0122, .0086), (.3240, .0114, .0078), (.3450, .0094, .0068), (.3700, .0058, .0046), (L - .006, .0030, .0028), (L - .0010, .0012, .0012), (L, .0001, .0001)]))
    G.objet("GDague", laiton)
    import gu_decor as D
    P = np.concatenate([m[0] for m in cuir])
    s_ = (P - a) @ T
    D.pose_uv(G.objet("GFourreau", cuir), np.column_stack([np.arctan2((P - a) @ n, (P - a) @ w) / (2 * np.pi) + 0.5, np.where(s_ > 0.142, (s_ - 0.142) / 0.190, 0.0)]))
    # attache à la ceinture
    sup = C.Support(bpy.data.objects["GCeintures"])
    Q, N = sup.proche([a + T * 0.052])
    p = a + T * 0.050
    G.objet("GAttache", [(*C.tube(None, C.courbe([Q[0] - N[0] * 0.002 + [0, .010, 0], p + n * 0.011 + [0, .004, 0], p + n * 0.011 - [0, .004, 0], Q[0] - N[0] * 0.002 - [0, .012, 0]], 24), 0.0044, 8), "#6d3c29")])


# ---- cheval de bois (à sa gauche, x > 0) --------------------------------------------------------------------------------
# silhouette de la face, relevée sur le trois-quarts agrandi (pixels de l'agrandissement, hauteur vers le bas)
CHEVAL_XY = np.array([(96, 222), (100, 196), (112, 168), (126, 138), (136, 108), (146, 82), (156, 98), (178, 110), (204, 134), (234, 180), (258, 220), (284, 238), (320, 236), (350, 226), (384, 222), (414, 236), (440, 272), (455, 336), (457, 392), (463, 440), (470, 520),
                      (466, 526), (422, 526), (416, 520), (402, 448), (376, 396), (346, 370), (306, 374), (284, 398), (277, 446), (282, 520), (277, 526), (236, 526), (231, 520), (236, 440), (226, 386), (202, 346), (184, 304), (180, 258), (164, 218), (150, 238), (130, 256), (108, 250)], float)
CH_O = np.array([0.1370, 0.0, 0.1660])
CH_U, CH_N = unit([0.665, 0, -0.747]), unit([0.747, 0, 0.665])


def cheval_uv(q):
    return np.column_stack([(q[:, 0] - 96) * 0.000394, 0.7360 + (526 - q[:, 1]) * 0.000362])


def champ_cheval(g, d):
    """Repère du cheval : X le long, Y la hauteur, Z le dehors ; d : distance au contour."""
    rond = 0.0040
    e = 0.0135
    qx, qz = d + rond, np.abs(g.Z) - (e - rond)
    f = np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - rond
    face = A.lisse(0.006, 0.010, np.abs(g.Z))

    def trait(pts, large=0.0011, prof=0.0014):
        nonlocal f
        l, _ = G.segment(g.X, g.Y, cheval_uv(np.array(pts, float)))
        f = f + prof * A.cloche(l, large) * face
    # crinière : une gorge le long de l'encolure, des mèches gravées ; queue, bouche
    trait([(150, 112), (170, 128), (194, 152), (220, 194), (244, 232), (262, 244)], 0.0011, 0.0016)
    for a, b in (((168, 106), (162, 121)), ((188, 120), (178, 136)), ((207, 140), (195, 154)), ((222, 163), (209, 175)), ((237, 187), (224, 200)), ((252, 211), (239, 223))):
        trait([a, b], 0.0009, 0.0012)
    trait([(404, 232), (426, 262), (438, 306), (444, 360), (456, 398)], 0.0011, 0.0016)
    trait([(98, 236), (118, 238)], 0.0007, 0.0009)
    for c, r in (((143, 166), 0.0031), ((106, 214), 0.0012)):
        u = cheval_uv(np.array([c], float))[0]
        f = f + 0.0016 * A.lisse(r + 0.0006, r - 0.0006, np.hypot(g.X - u[0], g.Y - u[1])) * face
    return f


def cheval(pas=0.0011):
    xy = cheval_uv(CHEVAL_XY)
    lis = C.courbe(np.column_stack([xy, np.zeros(len(xy))]), 150, ferme=True)[:, :2]
    g = A.Grille((-0.010, 0.726, -0.018), (0.160, 0.908, 0.018), pas)
    d = G.poly(g.X, g.Y, lis)
    P, F = G.brut(g.maille(champ_cheval(g, d).astype(A.F32), "Tmp", 1))
    monde = lambda q: CH_O + q[:, :1] * CH_U + q[:, 1:2] * [0, 1, 0] + q[:, 2:3] * CH_N
    # fil du bois dans la longueur des pattes
    v = 0.5 + 0.5 * C.bruit(P * [1, 0.10, 0.6], 55, 7, 9)
    c = A.hexa(K.CHEVAL) * (1 - 0.30 * v[:, None]) + A.hexa("#9a5d30") * 0.30 * v[:, None]
    o = cheval_uv(np.array([(143, 166)], float))[0]
    k = A.lisse(0.0034, 0.0026, np.hypot(P[:, 0] - o[0], P[:, 1] - o[1]))[:, None]
    # crinière et queue plus foncées
    d1, _ = G.segment(P[:, 0], P[:, 1], cheval_uv(np.array([(160, 100), (186, 120), (212, 148), (232, 182), (256, 222)], float)))
    d2, _ = G.segment(P[:, 0], P[:, 1], cheval_uv(np.array([(420, 238), (446, 280), (456, 340), (458, 385)], float)))
    f_ = 0.55 * np.maximum(A.lisse(0.0062, 0.0040, d1), A.lisse(0.0050, 0.0030, d2))[:, None]
    c = c * (1 - f_) + A.hexa("#7d4a28") * f_
    G.objet("GCheval", [(monde(P), F, c * (1 - k) + A.hexa("#4a2d20") * k)])
    # selle de cuir : un quartier rond de chaque côté, et le siège
    s = cheval_uv(np.array([(322, 262)], float))[0]
    q = np.hypot((g.X - s[0]) / 1.0, np.where(g.Y < s[1], (g.Y - s[1]) / 1.35, (g.Y - s[1]) / 1.2)) - 0.0155
    f = np.maximum(np.maximum(np.hypot(np.maximum(d, 0), 0) - 0.0030 + 0 * d, np.abs(g.Z) - 0.0166), q)
    f = np.maximum(f, -np.maximum(d + 0.001, np.abs(g.Z) - 0.0130))
    P, F = G.brut(g.maille(f.astype(A.F32), "Tmp", 2))
    A.retire("Tmp")
    L = [(monde(P), F, "#8a4a30")]
    # lanière : de la selle à la ceinture
    sup = C.Support(bpy.data.objects["GCeintures"])
    h = monde(np.array([[s[0] - 0.004, s[1] + 0.006, 0.0]]))[0]
    Q, N = sup.proche([h + [-0.006, 0.062, -0.004]])
    top = Q[0] + N[0] * 0.0030
    for e in (0.0155, -0.0150):
        q = C.courbe([h + CH_N * e, h + CH_N * e * 0.9 + [0, 0.020, 0], (h + top) / 2 + CH_N * e * 0.35 + [0, 0.010, 0], top + [0, 0.006, 0]], 24)
        tn = np.tile(CH_N * np.sign(e), (24, 1))
        L.append(ruban(q, tn, 0.0052, 0.0022, "#7a432d", 7))
    G.objet("GSelle", L)


# ---- sangles et boucles des bottes -------------------------------------------------------------------------------------
def sangles_bottes():
    cuir, laiton = [], []
    sup = C.Support(bpy.data.objects["GBottes"])

    def autour(deg, y, c, n=90):
        """Ligne posée sur la botte gauche (x > 0) : azimut (0 devant, 90 dehors), hauteur ; c : axe visé (x, z)."""
        a = np.linspace(deg[0], deg[-1], n)
        yy = A.pchip(deg, y)(a).astype(float)
        d = np.stack([np.sin(np.radians(a)), 0 * a, np.cos(np.radians(a))], 1)
        o = np.column_stack([np.full(n, c[0]), yy, np.full(n, c[1])])
        # la première surface vue du dehors, assez près pour ne pas toucher l'autre botte
        return rayons(sup, o + d * 0.115, -d)

    def boucle(P, N, t, l, h, r=0.0022):
        t = unit(t - (t @ N) * N)
        b = np.cross(N, t)
        an = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        sg = lambda q: np.sign(q) * np.abs(q) ** 0.45
        L = P + N * 0.0062 + sg(np.cos(an))[:, None] * t * l + sg(np.sin(an))[:, None] * b * h
        laiton.append((*C.tube(None, L, r, 8, ferme=True), K.LAITON))
        laiton.append((*C.tube(None, np.array([P + N * 0.0070 - t * l, P + N * 0.0086, P + N * 0.0070 + t * l * 0.9]), 0.0015, 6), K.LAITON))
    # cheville : fait le tour, boucle dehors
    c = (0.1300, -0.0300)
    P, N = autour([-180, -120, -60, 0, 30, 70, 110, 180], [0.0930, 0.1080, 0.1280, 0.1380, 0.1330, 0.1160, 0.0990, 0.0930], c, 130)
    N = unit(N * [1, 0.5, 1])
    cuir.append(ruban(P, N, 0.0108, 0.0034, "#8a4d27", 9))
    P, N = autour([56, 120], [0.1220, 0.0960], c, 40)
    cuir.append(ruban(P, unit(N * [1, 0.5, 1]), np.sqrt(np.clip(1 - (np.clip(np.linspace(-0.2, 1, 40), 0.75, 1) - 0.75) ** 2 * 15.8, 0.02, 1)) * 0.0102, 0.0060, "#8f512a", 9))
    boucle(P[14], unit(N[14]), P[18] - P[10], 0.0115, 0.0135)
    # haut du mollet : courte patte et boucle, dehors
    c = (0.1230, -0.0280)
    P, N = autour([52, 128], [0.2640, 0.2720], c, 50)
    s = np.linspace(0, 1, 50)
    cuir.append(ruban(P, N, np.sqrt(np.clip(1 - (np.clip(0.22 - s, 0, 1) / 0.22) ** 2.2, 0.02, 1)) * 0.0092, 0.0042, "#8a4d27", 9))
    boucle(P[27], unit(N[27]), P[31] - P[23], 0.0115, 0.0125)
    import gu_decor as D
    for nom, L in (("GSanglesBottes", cuir), ("GBouclesBottes", laiton)):
        o = G.objet(nom, L + [G.miroir(m) for m in L])
        if nom == "GSanglesBottes":
            D.pose_uv(o, np.tile(np.concatenate([uv_ruban(len(m[0]) // 11) for m in L]), (2, 1)))


def construit(fin=1.0):
    cape()
    epauliere()
    sangle()
    brassards()
    poignets()
    ceintures()
    fermoirs()
    dague()
    cheval(0.0011 * max(fin, 1))
    broches()
    sangles_bottes()
