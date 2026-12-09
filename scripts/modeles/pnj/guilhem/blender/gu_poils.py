"""Cheveux et sourcils de Guilhem : grandes mèches sculptées, ondulées, aux pointes recourbées, posées sur une masse de
fond. Chaque mèche est une surface le long d'une courbe ; la version du jeu est la même surface, échantillonnée plus large,
avec ses normales exactes. Points relevés sur la planche (face : x et hauteur ; profil : z)."""
import numpy as np

import gu_cotes as K
import gu_outils as G
import gu_tete as T
import atelier as A
import corps as C

# masse de la chevelure : hauteur, demi-largeur, devant, derrière
MASSE = np.array([
    [1.3480, 0.0600, -0.0200, -0.0820],
    [1.3700, 0.0860, -0.0060, -0.1030],
    [1.4050, 0.0980, 0.0060, -0.1140],
    [1.4450, 0.1040, 0.0200, -0.1200],
    [1.4850, 0.1070, 0.0400, -0.1240],
    [1.5250, 0.1085, 0.0700, -0.1260],
    [1.5650, 0.1080, 0.1100, -0.1230],
    [1.6050, 0.1020, 0.1420, -0.1120],
    [1.6400, 0.0880, 0.1450, -0.0900],
    [1.6650, 0.0660, 0.1260, -0.0560],
    [1.6790, 0.0400, 0.0940, -0.0160],
    [1.6850, 0.0000, 0.0380, 0.0380],
])
CENTRE = np.array([0.0, 1.5300, 0.0100])


def _m():
    y, w, f, b = MASSE.T
    return A.pchip(y, w ** 2), A.pchip(y, (f + b) / 2), A.pchip(y, ((f - b) / 2) ** 2)


def scalp(az, y, e=0.0):
    """Point de la masse à l'azimut az (rad, 0 : derrière, + vers x > 0) et à la hauteur y, à e de la surface ; normale."""
    W2, Cc, D2 = _m()
    az, y = np.asarray(az, float), np.asarray(y, float)

    def p(a, h):
        return np.stack([np.sqrt(np.maximum(W2(h), 1e-8)) * np.sin(a), h, Cc(h) - np.sqrt(np.maximum(D2(h), 1e-8)) * np.cos(a)], -1).astype(float)
    q, d = p(az, y), 1.5e-3
    n = np.cross(p(az, y + d) - p(az, y - d), p(az + d, y) - p(az - d, y))
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    n = np.where((n * (q - CENTRE)).sum(-1, keepdims=True) < 0, -n, n)
    return q + n * np.asarray(e)[..., None], n


CREUX, FIN = 0.0021, 0.00030  # gouttières entre sous-mèches, stries (m)


class Meche:
    """axe : points de la courbe ; large, epais : demi-mesures au plus fort ; dehors : direction du dessus, par point ;
    racine : part de la largeur au départ ; ventre : place du plus large ; pointe : effilé du bout ; tour : vrille (rad) ;
    teinte : « brun » ou « gris » ; brins : nombre de sous-mèches."""

    def __init__(self, axe, dehors, large, epais, racine=0.62, ventre=0.36, pointe=0.80, tour=0.0, dos=0.7, brins=3, graine=0, mince=0.6, teinte="brun", ton=0.0, finesse=(7, 10), couchee=True, onde=0.0):
        self.__dict__.update(locals())
        self.axe, self.dehors = np.asarray(axe, float), np.asarray(dehors, float)
        if onde:  # ondulation en travers, nulle à la racine
            n = 4 * len(self.axe)
            s = np.linspace(0, 1, n)
            q, d = C.courbe(self.axe, n), G.spline(self.dehors, s)
            t = np.gradient(q, axis=0)
            b = np.cross(t, d)
            b /= np.linalg.norm(b, axis=1)[:, None] + 1e-12
            L = np.linalg.norm(np.diff(q, axis=0), axis=1).sum()
            self.axe = q + b * (onde * A.lisse(0.12, 0.55, s) * np.sin(2 * np.pi * s * L / 0.125 + 0.4 * np.sin(graine * 2.3)))[:, None]
            self.dehors = d

    def forme(self, v):
        debut = self.racine + (1 - self.racine) * A.lisse(0, self.ventre, v)
        rond = np.sqrt(np.clip(1 - (1 - np.clip(v / 0.09, 0, 1)) ** 2, 0.0, 1))
        return debut * rond * np.maximum(1 - v ** (1.6 + self.ventre * 2.6), 0) ** self.pointe

    def relief(self, ca, v):
        """0 sur les crêtes, 1 au fond des gouttières entre sous-mèches (elles convergent vers la pointe) ; stries fines."""
        g = self.graine
        x = (ca * 0.5 + 0.5) * self.brins + 0.22 * np.sin(v * 4 + g * 1.7)
        bord = np.abs((x % 1) - 0.0)
        bord = np.minimum(bord, 1 - bord)
        k = np.floor(x + 0.5)
        ouvert = A.lisse(1.02, 0.80, np.abs(ca))  # rien sur l'arête de la mèche
        gros = np.exp(-(bord / 0.125) ** 2) * (0.72 + 0.28 * np.sin(g * 2.1 + k * 2.6)) * ouvert
        fin = 0.5 + 0.5 * np.cos(ca * self.brins * 11.0 + g + 1.4 * np.sin(v * 4 + g))
        return gros, fin

    def surface(self, nu, nv, creux=0.0, fin=0.0, u=None):
        """Points [v][u], normales, (travers, long en mm), fond des gouttières (0 à 1)."""
        n = 96
        s = np.linspace(0, 1, n)
        ax = C.courbe(self.axe, n)
        t = np.gradient(ax, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        de = G.spline(self.dehors, s) if self.dehors.ndim == 2 else np.tile(self.dehors, (n, 1))
        nn = de - (de * t).sum(1)[:, None] * t
        nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-12
        b = np.cross(t, nn)
        v = np.linspace(0, 1, nv)
        v = v - 0.045 * np.sin(2 * np.pi * v)

        def at(q, v):
            return np.stack([np.interp(v, s, q[:, k]) for k in range(3)], -1)

        def pos(u, v):
            k = self.forme(v)
            ca, sa = np.cos(u), np.sin(u)
            X = self.large * k * ca
            e = self.epais * k ** 0.72 * (self.mince + (1 - self.mince) * A.lisse(0, 0.30, v)) * np.where(sa > 0, 1.0, self.dos)
            Y = e * np.sign(sa) * np.abs(sa) ** 0.92
            if creux or fin:
                g, f = self.relief(ca, v)
                Y = Y - (creux * g + fin * f) * (sa > -0.1) * np.minimum(k * 1.5, 1)
            if self.tour:
                r = self.tour * (v - 0.35)
                X, Y = X * np.cos(r) - Y * np.sin(r), X * np.sin(r) + Y * np.cos(r)
            return at(ax, v) + at(b, v) * X[..., None] + at(nn, v) * Y[..., None]
        u = np.linspace(0, 2 * np.pi, nu, endpoint=False) if u is None else np.asarray(u, float)
        V, U = np.meshgrid(v, u, indexing="ij")
        P = pos(U, V)
        h = 2e-3
        vb = np.clip(V, 0.006, 1 - 0.012)  # bouts refermés en un point : la normale se prend un peu avant, jamais nulle
        N = np.cross(pos(U, vb + h) - pos(U, vb - h), pos(U + h, vb) - pos(U - h, vb))
        l = np.linalg.norm(N, axis=-1, keepdims=True)
        N = N / np.maximum(l, 1e-15)
        m = at(ax, vb)
        if ((pos(U, vb) - m) * N).sum() < 0:
            N = -N
        mauvais = (l[..., 0] < 1e-13) | ~np.isfinite(N).all(-1)
        N = np.where(mauvais[..., None], at(nn, V), N)
        L = np.linalg.norm(np.diff(ax, axis=0), axis=1).sum()
        uv = np.stack([np.cos(U) * np.maximum(self.forme(V), 0.30) * self.large * 1000 + self.graine * 13.0, V * L * 1000], -1)
        return P, N, uv, self.relief(np.cos(U), V)[0] * (np.sin(U) > -0.1)

    def maille(self, nu, nv, creux=0.0, fin=0.0):
        P, N, uv, g = self.surface(nu, nv, creux, fin)
        F = C.grille_faces(nu, nv, True)
        P, N = P.reshape(-1, 3), N.reshape(-1, 3)
        n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        if (n * N[F[:, 0]]).sum() < 0:
            F = F[:, ::-1]
        return P, F, N, uv.reshape(-1, 2), g.ravel()

    def couleur(self, uv, g):
        """Couleur par point : ton de la mèche, gouttières plus sombres, pointe à peine éclaircie."""
        c = A.hexa(TONS[self.graine % 4] if self.teinte == "brun" else GRIS[self.graine % 3])
        L = max(uv[:, 1].max(), 1)
        k = (1 + self.ton) * (1 - 0.50 * g) * (1.06 + 0.12 * A.lisse(0.5, 1.0, uv[:, 1] / L))
        out = c[None] * k[:, None]
        if self.teinte == "mele":  # du gris à la racine, du brun à la pointe
            t = A.lisse(0.35, 0.75, uv[:, 1] / L)[:, None]
            out = (A.hexa(GRIS[self.graine % 3]) * (1 - t) + A.hexa(TONS[self.graine % 4]) * t) * k[:, None]
        return out


TONS = ("#6b4a39", "#73503d", "#644434", "#6f4c39")
GRIS = ("#958e87", "#a19a93", "#8a837b")


def meches():
    out = []
    k = [0]

    def suite(**kw):
        k[0] += 1
        return dict(graine=k[0], **kw)

    def libre(pts, large, epais, centre=(0, 1.555, 0.030), tete=False, **kw):
        p = np.asarray(pts, float)
        if tete:  # racine enfouie sous la lisière ; le sommet suit la planche
            p[0] += [0, -0.004, -0.012]
            p[:, 1] -= 0.005 * A.lisse(1.610, 1.680, p[:, 1])
        out.append(Meche(p, p - np.asarray(centre), large, epais, **suite(**kw)))

    def pose(pts, large, epais, lift, s=1, **kw):
        """pts : (azimut depuis le dos en degrés, hauteur) ; lift : écart à la masse, par point."""
        q = np.asarray(pts, float)
        P, N = scalp(np.radians(q[:, 0]) * s, q[:, 1], np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(lift)), lift))
        out.append(Meche(P, N, large, epais, **suite(**kw)))

    # ---- dos : quatre étages de larges mèches qui se recouvrent ; elles ondulent ensemble (même champ de vagues, qui
    # dérive d'un côté à l'autre), sans quoi leurs S se croisent en treillis ----------------------------------------------
    al = np.random.RandomState(11)

    def vague(az, y, e):
        return np.sin(2 * np.pi * (1.66 - y) / 0.122 + 1.5 * np.sin(np.radians(az) * 1.25 + 0.6) + e)

    def etage(azs, y0, y1, w, lift, amp, e, depart=None, dy=0.014, **kw):
        for i, az in enumerate(azs):
            az = az + al.uniform(-3, 3)
            bas = y1 + dy * (1 if i % 2 else -1) * al.uniform(0.4, 1.2) + 0.022 * (az / 90) ** 2
            t = np.linspace(0, 1, 13)
            k = np.clip((t - 0.70) / 0.30, 0, 1)
            y = y0 + (bas - y0) * (t - 0.10 * k ** 2) / 0.90
            a = az + amp * (0.30 + 0.70 * t) * vague(az, y, e)
            # pointe recourbée : elle file de côté, effilée, et se décolle un peu
            sens = np.sign(vague(az, bas, e) - vague(az, bas + 0.030, e)) or 1.0
            if abs(az) > 58:
                sens = np.sign(az)
            a = a + sens * (13 + 6 * al.uniform()) * k ** 1.7
            h = np.interp(t, np.linspace(0, 1, len(lift)), lift) + (0.005 + 0.007 * al.uniform() + 0.005 * (abs(az) > 58)) * k ** 2
            P, N = scalp(np.radians(a), y, h)
            if depart is not None:
                d = depart(az)
                P, N = np.concatenate([d[0], P[1:]]), np.concatenate([d[1], N[1:]])
            out.append(Meche(P, N, w * al.uniform(0.92, 1.10), 0.0115, **suite(racine=0.75, ventre=0.34, pointe=0.92, finesse=(6, 11), ton=al.uniform(-0.09, 0.07), **kw)))
    etage(np.linspace(-72, 72, 9), 1.465, 1.342, .0205, (.000, .010, .015, .013, .013), 11, 0.0)
    etage(np.linspace(-84, 84, 10) + 3, 1.555, 1.392, .0235, (.002, .012, .016, .018, .018), 11, 0.5, dy=0.018)
    etage(np.linspace(-80, 80, 9) - 3, 1.625, 1.452, .0245, (.004, .014, .019, .022, .022), 10, 0.2, dy=0.022)

    def sommet(az):
        r = np.radians(az)
        p = np.array([[0.016 * np.sin(r) + 0.004, 1.6800, 0.030 - 0.012 * np.cos(r)], [0.050 * np.sin(r) + 0.002, 1.6730, 0.012 - 0.040 * np.cos(r)]])
        return p, np.array([[0.3 * np.sin(r), 1, -0.1], [0.6 * np.sin(r), 1, -0.5 * np.cos(r)]])
    etage(np.linspace(-72, 72, 7) + 2, 1.645, 1.508, .0260, (.010, .017, .022, .026, .026), 9, 0.0, depart=sommet, dy=0.022)
    # ---- côtés : au-dessus et derrière l'oreille ------------------------------------------------------------------------
    for s in (1, -1):
        # mèches qui contournent l'oreille puis retombent, pointe dehors
        pose([(112, 1.512), (97, 1.517), (84, 1.500), (76, 1.455), (70, 1.428), (74, 1.416)], .0135, .0105, (.004, .011, .014, .012, .016, .028), s=s, racine=0.6, ventre=0.4, pointe=0.62)
        pose([(98, 1.500), (88, 1.492), (80, 1.455), (76, 1.410), (71, 1.378), (77, 1.364)], .0120, .0095, (.002, .004, .006, .008, .013, .020), s=s, racine=0.6, ventre=0.45, pointe=0.62)
        # tempes argentées : larges mèches couchées vers l'arrière, au-dessus de l'oreille
        g = dict(s=s, teinte="gris", racine=0.30, ventre=0.42, pointe=0.70, dos=0.8)
        pose([(133, 1.520), (120, 1.509), (107, 1.504), (95, 1.508), (86, 1.517)], .0110, .0080, (-.004, .003, .008, .013, .020), **g)
        pose([(140, 1.537), (122, 1.523), (104, 1.517), (89, 1.521), (78, 1.532)], .0125, .0090, (-.004, .006, .012, .017, .026), **g)
        pose([(144, 1.553), (124, 1.540), (104, 1.531), (88, 1.532), (76, 1.540)], .0125, .0092, (-.003, .008, .015, .019, .024), **g)
        pose([(146, 1.566), (124, 1.555), (103, 1.546), (87, 1.545), (74, 1.549)], .0125, .0092, (-.002, .009, .016, .020, .022), s=s, teinte="mele", racine=0.30, ventre=0.42, pointe=0.72, dos=0.8)
        # devant l'oreille : elles descendent jusqu'au favori
        p = dict(teinte="gris", racine=0.35, ventre=0.35, pointe=0.85, finesse=(5, 7))
        for z0, z1, y1, w in ((0.0500, 0.0390, 1.4600, .0066), (0.0420, 0.0330, 1.4560, .0070), (0.0340, 0.0275, 1.4600, .0066)):
            y = np.array([1.5260, 1.5060, 1.4840, y1])
            z = np.array([z0, z0 - 0.004, (z0 + z1) / 2 - 0.003, z1])
            x = T.visage_x(y, z) + np.array([.0005, .0020, .0018, .0000])
            q_ = np.column_stack([x * s, y, z])
            out.append(Meche(q_, np.tile([s * 1.0, 0.05, 0.15], (4, 1)), w, 0.0034, **suite(**p)))
    # ---- côté droit (x < 0) : de la raie vers l'arrière ----------------------------------------------------------------
    q = dict(racine=0.55, ventre=0.42, pointe=0.68, onde=0.0062, finesse=(7, 17), couchee=False, tete=True)
    libre([(-.068, 1.594, .112), (-.086, 1.598, .104), (-.100, 1.574, .076), (-.110, 1.553, .042), (-.121, 1.544, .000), (-.126, 1.550, -.030)], .0155, .0100, **q)
    libre([(-.058, 1.600, .122), (-.079, 1.622, .118), (-.102, 1.604, .080), (-.116, 1.574, .034), (-.126, 1.556, -.014), (-.145, 1.577, -.046)], .0185, .0115, **q)
    libre([(-.050, 1.606, .128), (-.070, 1.644, .128), (-.095, 1.642, .084), (-.113, 1.608, .030), (-.123, 1.582, -.022), (-.130, 1.580, -.056)], .0205, .0120, **q)
    libre([(-.046, 1.612, .126), (-.058, 1.664, .116), (-.076, 1.668, .062), (-.097, 1.640, .004), (-.112, 1.604, -.044), (-.118, 1.588, -.074)], .0205, .0120, **q)
    # ---- houppe : monte du front, se rejette vers la gauche et l'arrière (de l'extérieur vers la tempe) ------------------
    q = dict(racine=0.62, ventre=0.40, pointe=0.66, centre=(0.010, 1.590, 0.040), onde=0.0062, finesse=(7, 22), couchee=False, tete=True)
    libre([(.040, 1.603, .126), (.046, 1.616, .142), (.066, 1.612, .134), (.084, 1.584, .106), (.096, 1.560, .068), (.110, 1.552, .020), (.122, 1.560, -.020)], .0150, .0105, **q)
    libre([(.026, 1.600, .134), (.029, 1.624, .154), (.052, 1.635, .146), (.080, 1.616, .112), (.101, 1.584, .062), (.117, 1.562, .008), (.142, 1.583, -.046)], .0175, .0120, **q)
    libre([(.010, 1.596, .138), (.008, 1.630, .160), (.032, 1.655, .154), (.068, 1.645, .114), (.098, 1.612, .060), (.117, 1.585, .004), (.126, 1.580, -.046)], .0190, .0125, **q)
    libre([(-.006, 1.594, .140), (-.014, 1.636, .162), (.012, 1.672, .150), (.052, 1.672, .104), (.087, 1.645, .046), (.111, 1.612, -.014), (.122, 1.604, -.056)], .0195, .0125, **q)
    libre([(-.022, 1.596, .138), (-.034, 1.642, .158), (-.010, 1.682, .138), (.030, 1.687, .088), (.068, 1.672, .030), (.092, 1.646, -.024), (.112, 1.656, -.058)], .0200, .0125, **q)
    libre([(-.037, 1.600, .134), (-.051, 1.648, .148), (-.033, 1.687, .118), (.004, 1.693, .066), (.038, 1.684, .014), (.054, 1.673, -.018), (.064, 1.688, -.040)], .0200, .0120, **q)
    # mèche libre sur la tempe gauche
    libre([(.036, 1.618, .141), (.054, 1.604, .140), (.065, 1.574, .130), (.072, 1.551, .118), (.086, 1.539, .100)], .0074, .0058, racine=0.75, ventre=0.35, pointe=0.75, brins=2, finesse=(7, 10), couchee=False, centre=(0.01, 1.56, 0.05))
    return out


def visage_z(x, y):
    """Devant du crâne en (x, y)."""
    W2, Cc, D2 = T.contour()
    y = np.asarray(y, float)
    n = T.carrure(y, 0.14)
    return Cc(y) + np.sqrt(D2(y)) * np.maximum(1 - (np.abs(np.asarray(x)) / np.sqrt(W2(y))) ** n, 0.02) ** (1 / n)


# sourcil (x > 0) : ligne du milieu, demi-hauteur ; bout intérieur carré, presque droit, tombant au dehors
SOURCIL = np.array([(0.0125, 1.5330, 0.0074), (0.0165, 1.5335, 0.0088), (0.0300, 1.5350, 0.0094), (0.0450, 1.5365, 0.0094), (0.0600, 1.5348, 0.0086), (0.0740, 1.5285, 0.0066), (0.0850, 1.5175, 0.0030)])


def sourcils(nu=72, nv=19):
    """Deux volumes couchés sur l'arcade, stries en biais."""
    import bpy
    sup = C.Support(bpy.data.objects["GTete"])
    out = []
    for s in (1, -1):
        u = np.linspace(0, 1, nu)
        q = G.spline(SOURCIL, u)
        v = np.linspace(-1, 1, nv)
        X = np.repeat(q[:, 0][None], nv, 0)
        Y = q[:, 1][None] + v[:, None] * q[:, 2][None]
        Q, N = sup.rayon(np.column_stack([X.ravel() * s, Y.ravel(), np.full(X.size, 0.4)]), (0, 0, -1))
        Q, N = Q.reshape(nv, nu, 3), N.reshape(nv, nu, 3)
        bout = A.lisse(0, 0.04, u) * A.lisse(1.0, 0.90, u)
        h = -0.0012 + 0.0046 * np.sqrt(np.clip(1 - np.abs(v[:, None]) ** 2.6, 0, 1)) * bout[None] ** 0.6
        st = np.sin((X * 0.75 + Y * 1.25 * (1 - 0.6 * u[None])) * 2600 + 1.5 * np.sin(X * 300))
        h = h + 0.00028 * st * bout[None]
        P = (Q + N * h[..., None]).reshape(-1, 3)
        F = C.oriente(P, C.grille_faces(nu, nv), N.reshape(-1, 3))
        c = A.hexa(K.SOURCILS)[None] * (1 + 0.16 * st.ravel())[:, None]
        out.append((P, F, c))
    import corps
    corps.OUVERTES = tuple(set(corps.OUVERTES) | {"GSourcils"})
    G.objet("GSourcils", out)


def champ_fond(g):
    """Masse sous les mèches, arrêtée à la naissance des cheveux : aucun jour entre elles."""
    f = G.solide(g, MASSE[:-1], 2.0)
    haut = g.ellipsoide((0, 1.6250, 0.0330), (0.0930, 0.0580, 0.1100))
    f = A.union(f, haut, 0.02)
    ax = np.abs(g.X)
    # lisière : hauteur minimale des cheveux selon z (devant : le front ; côté : la tempe, l'oreille dégagée ; puis la nuque)
    bas = A.pchip([-0.130, -0.048, -0.040, -0.030, 0.024, 0.045, 0.062, 0.078, 0.100, 0.130, 0.150], [1.335, 1.350, 1.420, 1.503, 1.503, 1.505, 1.532, 1.566, 1.592, 1.600, 1.598])(g.Z)
    f = A.inter(f, (bas - g.Y).astype(A.F32), 0.012)
    return f


def construit(nu=96, nv=72, creux=CREUX, fin=FIN, pas=0.0026):
    L = []
    for m in meches():
        P, F, N, uv, g = m.maille(nu, nv, creux, fin)
        L.append((P, F, m.couleur(uv, g)))
    G.objet("GCheveux", L)
    g = A.Grille((-0.130, 1.325, -0.140), (0.125, 1.700, 0.165), pas)
    o = g.maille(champ_fond(g), "GFondCheveux", 2)
    p = A.vers_jeu(A.sommets(o.data))
    k = (A.lisse(1.535, 1.515, p[:, 1]) * A.lisse(-0.045, -0.02, p[:, 2]))[:, None]
    A.peint(o, (A.hexa("#4d3427") * (1 - k) + A.hexa("#6f6861") * k))
    sourcils()
