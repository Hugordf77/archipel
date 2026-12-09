"""Cape à capuche, broche, ceinture, sacoche, pièce cousue du vieux villageois (pose de liaison)."""
import numpy as np

import vv_cotes as K
import vv_corps as V
import atelier as A
import corps as C

# ---- cape --------------------------------------------------------------------------------------------------------
CAPE = np.array([
    [0.7300, 0.2520, 0.2270, -0.1480],
    [0.7600, 0.2500, 0.2180, -0.1480],
    [0.7900, 0.2480, 0.2060, -0.1480],
    [0.8400, 0.2420, 0.1790, -0.1450],
    [0.8860, 0.2270, 0.1520, -0.1400],
    [0.9300, 0.2020, 0.1250, -0.1290],
    [0.9650, 0.1620, 0.1040, -0.1120],
    [0.9950, 0.1120, 0.0820, -0.0880],
    [1.0200, 0.0720, 0.0580, -0.0700],
])
EP_CAPE = 0.0032
# bord gauche (du personnage) posé sur le droit, sous la broche ; l'ouverture en V descend vers la poitrine
BROCHE = (-0.0645, 0.8745)
POINTE_V = (-0.0390, 0.8350)
# entailles du bord : azimut depuis l'avant (degrés, + vers x > 0), profondeur, demi-ouverture, biais
ENTAILLES = [(-77, 0.012, 0.0030, 0.0), (-62, 0.014, 0.0030, 0.2), (-53, 0.026, 0.0042, -0.12), (-35, 0.026, 0.0042, 0.10), (-27, 0.009, 0.0022, 0.1), (-19.5, 0.011, 0.0022, 0),
             (4, 0.025, 0.0048, -0.25), (9, 0.008, 0.0022, 0), (17, 0.007, 0.0024, 0.3), (31, 0.026, 0.0050, -0.28), (47, 0.018, 0.0036, -0.1), (53, 0.010, 0.0024, 0.1), (63, 0.018, 0.0034, -0.15), (79, 0.012, 0.0026, 0),
             (97, 0.017, 0.0034, 0.1), (116, 0.016, 0.0036, -0.1), (131, 0.027, 0.0046, 0.15), (143, 0.013, 0.0028, 0), (155, 0.026, 0.0044, -0.12), (166, 0.013, 0.0034, 0.2),
             (189, 0.016, 0.0036, -0.15), (199, 0.025, 0.0044, 0.12), (211, 0.016, 0.0030, 0), (228, 0.028, 0.0048, -0.15), (247, 0.014, 0.0030, 0.1), (263, 0.018, 0.0034, 0)]


def bas_cape(x, z):
    """Hauteur du bord : 0,78 devant, remonte à 0,838 sur les épaules, retombe à 0,76 dans le dos."""
    ax = np.abs(x)
    av = 0.7780 + 0.0600 * np.clip(ax / 0.245, 0, 1) ** 2.3
    ar = 0.7600 + 0.0780 * np.clip(ax / 0.245, 0, 1) ** 1.9
    return av + (ar - av) * A.lisse(0.03, -0.06, z)


def plis_cape(x, y, z):
    """Le feutre tombe en larges vagues molles, qui s'ouvrent vers le bord ; petits plis au dos."""
    th = np.arctan2(x, z - 0.02)
    k = A.lisse(0.95, 0.80, y)
    return 0.0042 * k * np.sin(th * 7 + 0.9 * np.sin(th * 2 + 0.5)) + 0.0018 * k * np.sin(th * 15 + 1.7)


def champ_cape(g):
    d = V.solide(g, CAPE, 2.1) - plis_cape(g.X, g.Y, g.Z)
    # pan gauche (x > bord) par-dessus le pan droit : une épaisseur de plus, bord net
    bord = POINTE_V[0] - 0.22 * (g.Y - POINTE_V[1])
    dessus = A.lisse(-0.0012, 0.0012, g.X - bord) * A.lisse(0.17, 0.14, g.X) * A.lisse(0.02, 0.06, g.Z)
    d = d - 0.0034 * dessus
    f = np.abs(d + EP_CAPE) - EP_CAPE
    b = bas_cape(g.X, g.Z)
    f = A.inter(f.astype(A.F32), (b - g.Y).astype(A.F32), 0.0034)
    th = np.arctan2(g.X, g.Z - 0.02)
    r = np.hypot(g.X, g.Z - 0.02)
    for a, prof, demi, biais in ENTAILLES:
        da = (th - np.radians(a) + np.pi) % (2 * np.pi) - np.pi
        h = g.Y - b
        coin = np.abs(da * r - biais * h) - demi * np.clip(1 - h / prof, -0.5, 1.35)
        f = A.creuse(f, np.maximum(coin, np.abs(da) * 0.2 - 0.1).astype(A.F32), 0.0012)
    # ouverture en V devant
    g0 = g.X - (POINTE_V[0] + (POINTE_V[1] - g.Y) * -0.46)
    g1 = (POINTE_V[0] + (POINTE_V[1] - g.Y) * 0.60) - g.X
    v = np.maximum(np.maximum(-g0, -g1) * 0.88, 0.03 - g.Z)
    return A.creuse(f, np.maximum(v, g.Y - POINTE_V[1]).astype(A.F32), 0.0022)


def capuche_coupe(th):
    """th : azimut depuis le dos (0) vers l'avant (π). Haut, bas, rayon du dehors, demi-épaisseur du bourrelet."""
    a = np.abs(th)
    q = np.radians([0, 30, 60, 90, 120, 150, 180])
    haut = A.pchip(q, [1.0480, 1.0480, 1.0400, 1.0180, 0.9800, 0.9280, 0.8980])(a)
    bas = A.pchip(q, [0.8620, 0.8780, 0.9180, 0.9600, 0.9420, 0.8930, 0.8640])(a)
    ep = A.pchip(q, [0.0400, 0.0390, 0.0330, 0.0250, 0.0220, 0.0180, 0.0160])(a)
    return haut, bas, ep


def champ_capuche(g):
    zc = -0.0200
    x, z = g.X, g.Z - zc
    th = np.arctan2(np.abs(x), -z)
    r = np.hypot(x, z)
    haut, bas, ep = capuche_coupe(th)
    rz = np.where(z < 0, 0.1480, 0.1640)
    Re = 1 / np.sqrt((np.sin(th) / 0.1700) ** 2 + (np.cos(th) / rz) ** 2)
    ym, hh = (haut + bas) / 2, (haut - bas) / 2
    dos = A.lisse(1.75, 0.5, th)
    s = (g.Y - ym) / np.maximum(hh, 1e-3)
    # devant, le bourrelet suit la pente de la cape ; derrière, le bas déborde plus que le haut
    Rc = Re - ep - 0.0130 * dos * s + 0.0160 * (1 - dos) * 0
    U, W = (r - Rc) / ep, s
    n = 2.35
    rho = (np.maximum(np.abs(U), 1e-5) ** n + np.maximum(np.abs(W), 1e-5) ** n) ** (1 / n)
    f = (rho - 1) * np.minimum(ep, hh)
    f = g.normalise(np.clip(np.broadcast_to(f, g.n), -0.03, 0.03).astype(A.F32))
    # grand pli couché dans le dos (deux étages), plis secondaires qui filent vers les épaules
    yp = 0.9560 + 0.0180 * (th / 1.2) ** 2
    dehors = A.lisse(-0.2, 0.5, U)
    f = f + dehors * dos * (0.0090 * A.cloche(g.Y - yp, 0.0100) - 0.0030 * A.cloche(g.Y - yp + 0.024, 0.016))
    f = f + dehors * 0.0034 * A.cloche(g.Y - (0.9020 + 0.055 * (th / 1.1) ** 2 + 0.004 * np.sin(x * 40)), 0.0065) * dos
    f = f + dehors * 0.0030 * A.cloche(g.Y - (1.0080 - 0.018 * (th / 1.2) ** 2), 0.0070) * A.lisse(0.15, 0.6, th) * A.lisse(1.9, 1.2, th)
    # creux de la capuche, ouvert vers la nuque
    trou = g.ellipsoide((0, 1.0620, -0.0420), (0.1180, 0.0600, 0.0820))
    return A.creuse(f.astype(A.F32), trou, 0.014)


def cape(pas=0.0019):
    def grain(p):
        return 0.0012 * C.bruit(p, 16, 21) + 0.0004 * C.bruit(p, 45, 22)
    for nom, champ, boite in (("VCape", champ_cape, ((-0.262, 0.735, -0.165), (0.262, 1.025, 0.235))), ("VCapuche", champ_capuche, ((-0.19, 0.845, -0.195), (0.19, 1.065, 0.165)))):
        g = A.Grille(*boite, pas)
        o = g.maille(champ(g), nom, 1)
        p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
        A.pose_sommets(o.data, A.vers_blender(p + n * grain(p)[:, None]))
        A.peint(o, K.CAPE)


def broche(n=40):
    import bpy
    sup = C.Support(bpy.data.objects["VCape"])
    P, N = sup.rayon([(*BROCHE, 0.4)], (0, 0, -1))
    N = N[0] * [0.6, 1, 1]
    N /= np.linalg.norm(N)
    # anneau rond, gorge, dôme
    prof = [(0.0240, -0.0030), (0.0282, 0.0000), (0.0288, 0.0040), (0.0270, 0.0074), (0.0242, 0.0080), (0.0222, 0.0060), (0.0212, 0.0038), (0.0198, 0.0046), (0.0160, 0.0078), (0.0100, 0.0102), (0.0045, 0.0112), (0.0, 0.0114)]
    return C.assemble("VBroche", [C.tourne_bouton(P[0] + N * 0.0005, N, prof, n, K.LAITON)], K.LAITON)


# ---- ceinture ----------------------------------------------------------------------------------------------------
Y_CEINT, H_CEINT = 0.6300, 0.0250


def tour_taille(a, y, e):
    """Point de la taille à l'angle a (0 : devant, + vers x > 0), à e de la tunique."""
    w, f, b = (np.interp(0.5 * y + 0.5 * Y_CEINT, V.TUNIQUE[:, 0], V.TUNIQUE[:, k]) for k in (1, 2, 3))
    c, d = (f + b) / 2, (f - b) / 2
    q = 2 / 2.2
    s, k = np.sin(a), np.cos(a)
    return np.stack([(w + e) * np.sign(s) * np.abs(s) ** q, np.broadcast_to(y, np.shape(a)) + 0.0, c + (d + e) * np.sign(k) * np.abs(k) ** q], -1)


BOUCLE = dict(x0=-0.0580, x1=0.0230, h=0.0365)


def ceinture():
    n = 144
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    yb, yh = Y_CEINT - H_CEINT, Y_CEINT + H_CEINT
    prof = [(yb + 0.0005, -0.0060), (yb, 0.0005), (yb + 0.0016, 0.0032), (yb + 0.0045, 0.0042), (yb + 0.0062, 0.0035), (Y_CEINT, 0.0040), (yh - 0.0062, 0.0035), (yh - 0.0045, 0.0042), (yh - 0.0016, 0.0032), (yh, 0.0005), (yh - 0.0005, -0.0060)]
    P = np.concatenate([tour_taille(a, y, e) for y, e in prof])
    sangle = [(P, C.grille_faces(n, len(prof), True), K.CUIR)]
    sup = C.Support(C.assemble("TmpV", sangle, K.CUIR))
    # support plus haut que la sangle, pour la boucle et le passant
    hs = [(y, 0.0036) for y in (0.570, 0.600, 0.630, 0.660, 0.690)]
    sh = C.Support(C.assemble("TmpV2", [(np.concatenate([tour_taille(a, Y_CEINT, e) * [1, 0, 1] + [0, y, 0] for y, e in hs]), C.grille_faces(n, len(hs), True), K.CUIR)], K.CUIR))

    # bout de la ceinture, en pointe vers sa gauche (x > 0), par-dessus la sangle et le montant droit de la boucle
    def bout(u, v):
        x = -0.0440 + u * (0.1310 + 0.0440)
        k = np.clip((x - 0.1080) / 0.0230, 0, 1)
        return x, Y_CEINT + (2 * v - 1) * (H_CEINT - 0.0012) * np.sqrt(max(1 - k ** 2.2, 0.02)) - 0.0012 * u
    lanieres = [(*C.plaque(sup, bout, 34, 12, 0.0062, 0.0030), K.CUIR)]
    passant = lambda u, v: (0.0265 + u * 0.0110, Y_CEINT + (2 * v - 1) * (H_CEINT + 0.0040))
    lanieres.append((*C.plaque(sh, passant, 10, 16, 0.0122, 0.0034), K.CUIR))
    C.assemble("VLanieres", lanieres, K.CUIR)
    # trous : pastilles sombres à peine en creux, bord relevé
    trous = []
    for x in (-0.1120, -0.0830):
        Q, N = sup.rayon([(x, Y_CEINT, 0.4)], (0, 0, -1))
        trous.append(C.tourne_bouton(Q[0], N[0], [(0.0052, -0.0010), (0.0048, 0.0007), (0.0036, 0.0007), (0.0028, 0.0002), (0.0, 0.0001)], 14, "#4b2f25"))
    o = C.assemble("VCeinture", sangle, K.CUIR)
    C.assemble("VTrous", trous, "#4b2f25")
    # boucle : cadre aux coins ronds, section ovale épaisse, qui suit la courbe du ventre ; ardillon
    an = np.linspace(0, 2 * np.pi, 56, endpoint=False)
    sg = lambda t: np.sign(t) * np.abs(t) ** 0.42
    xm, dx = (BOUCLE["x0"] + BOUCLE["x1"]) / 2, (BOUCLE["x1"] - BOUCLE["x0"]) / 2 - 0.0045
    X, Y = xm + dx * sg(np.cos(an)), Y_CEINT - 0.0005 + (BOUCLE["h"] - 0.0045) * sg(np.sin(an))
    Q, N = sh.rayon(np.column_stack([X, Y, np.full(56, 0.4)]), (0, 0, -1))
    # le montant droit passe sous le bout de la ceinture
    sous = A.lisse(xm + 0.012, xm + dx * 0.95, X)
    L = Q + N * (0.0078 - 0.0100 * sous * A.lisse(H_CEINT + 0.006, H_CEINT - 0.004, np.abs(Y - Y_CEINT)))[:, None]
    metal = [(*C.tube(None, L, 0.0052, 10, ferme=True), K.LAITON)]
    Q, N = sh.rayon([(x, Y_CEINT, 0.4) for x in (BOUCLE["x0"] + 0.003, -0.044, -0.034, -0.026)], (0, 0, -1))
    metal.append((*C.tube(None, C.courbe(Q + N * np.array([0.0105, 0.0140, 0.0125, 0.0070])[:, None], 14), np.linspace(0.0042, 0.0030, 14), 8), K.LAITON))
    C.assemble("VBoucle", metal, K.LAITON)
    A.retire("TmpV")
    A.retire("TmpV2")
    return o


# ---- sacoche -----------------------------------------------------------------------------------------------------
SAC = dict(c=np.array([-0.1930, 0.6080, 0.0900]), n=np.array([-0.880, 0.02, 0.475]))


def repere_sac():
    n = SAC["n"] / np.linalg.norm(SAC["n"])
    u = np.cross([0, 1.0, 0], n)
    u /= np.linalg.norm(u)
    return u, np.cross(n, u), n


def champ_sacoche(g):
    """Repère de la sacoche : u travers, v haut, n dehors. Poche ventrue, plus large en bas ; rabat arrondi dessus."""
    u, v, n = g.X, g.Y, g.Z
    l = 0.0440 + 0.0160 * A.lisse(0.050, -0.030, v)
    ra = np.where(v > 0, 0.0120, 0.0340)
    qx, qy = np.abs(u) - l + ra, np.abs(v + 0.002) - 0.0580 + ra
    plan = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - ra
    ventre = 0.0190 + 0.0110 * A.lisse(0.050, -0.020, v)
    f = A.inter(plan.astype(A.F32), (np.abs(n) - ventre).astype(A.F32), 0.024)
    # couture du tour : gorge entre la face et le soufflet
    f = f + 0.0022 * A.cloche(n - 0.0100, 0.0024)
    # rabat : une épaisseur de plus, bord du bas en demi-lune, ourlet
    bord = -0.0030 + 0.0420 * np.clip(np.abs(u) / 0.050, 0, 1.2) ** 2.6 - v
    r = np.where(n > -0.004, A.lisse(0.0011, -0.0011, bord), 0)
    f = f - 0.0044 * r - 0.0011 * r * A.cloche(bord + 0.0050, 0.0022)
    return f.astype(A.F32)


def sacoche(pas=0.0016):
    g = A.Grille((-0.075, -0.075, -0.040), (0.075, 0.070, 0.048), pas)
    o = g.maille(champ_sacoche(g), "TmpS", 1)
    p, nn = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    F = np.array([list(q.vertices) for q in o.data.polygons])
    p = p + nn * (0.0014 * C.bruit(p, 15, 31))[:, None]
    R = np.stack(repere_sac())
    monde = lambda q: np.asarray(q) @ R + SAC["c"]
    sup = C.Support(o)
    # patte de fermeture et bouton de laiton
    tab = (*C.plaque(sup, lambda a, b: ((2 * a - 1) * (0.0066 + 0.0024 * np.sin(np.pi * min(b * 1.2, 1))), -0.0260 + b * 0.0270), 10, 14, 0.0058, 0.0024), K.CUIR)
    A.retire("TmpS")
    C.assemble("VSacoche", [(monde(p), F, K.CUIR), (monde(tab[0]), tab[1], K.CUIR)], K.CUIR)
    Q, N = sup.rayon([(0, 0.0030, 0.1)], (0, 0, -1))
    b = C.tourne_bouton(Q[0] + N[0] * 0.0035, N[0], [(0.0052, -0.0030), (0.0058, 0.0004), (0.0050, 0.0026), (0.0028, 0.0042), (0.0, 0.0046)], 14, K.LAITON)
    C.assemble("VBouton", [(monde(b[0]), b[1], K.LAITON)], K.LAITON)


# ---- pièce cousue au-dessus du genou gauche -------------------------------------------------------------------------
PIECE = dict(x=0.1130, y=0.3580, l=0.0300, h=0.0315)
FIL = "#b98f72"


def piece():
    import bpy
    sup = C.Support(bpy.data.objects["VPantalon"])
    c = PIECE

    def bord(u, v):
        # carré de cuir coupé à la main : côtés un peu de travers
        x, y = 2 * u - 1, 2 * v - 1
        dx = 0.0016 * np.sin(y * 5 + 1) + 0.0014 * np.sin(y * 11)
        dy = 0.0016 * np.sin(x * 6 + 2) + 0.0012 * np.sin(x * 13 + 1)
        return c["x"] + x * c["l"] + dx * abs(x) + 0.0015 * y, c["y"] + y * c["h"] + dy * abs(y) - 0.0015 * x
    q = C.plaque(sup, bord, 20, 20, 0.0034, 0.0022)
    C.assemble("VPiece", [(*q, "#80503a")], "#80503a")
    s2 = C.Support(bpy.data.objects["VPiece"], bpy.data.objects["VPantalon"])
    fil = []
    # gros points en travers du bord : [côté, place le long du côté, penchant]
    for cote, places in (("h", (-0.45, -0.12, 0.10, 0.38)), ("b", (-0.40, 0.02, 0.42)), ("g", (-0.35, 0.0, 0.36)), ("d", (-0.42, -0.05, 0.32))):
        for i, t in enumerate(places):
            inc = 0.0022 * np.sin(i * 2.4 + len(cote) + t * 9)
            s = 1 if cote in "hd" else -1
            if cote in "hb":
                a = [(c["x"] + t * c["l"] + inc * k, c["y"] + s * (c["h"] + d)) for k, d in ((-1, -0.0065), (0, 0.0), (1, 0.0085))]
            else:
                a = [(c["x"] + s * (c["l"] + d), c["y"] + t * c["h"] + inc * k) for k, d in ((-1, -0.0065), (0, 0.0), (1, 0.0085))]
            Q, N = s2.rayon([(*p, 0.4) for p in a], (0, 0, -1))
            L = C.courbe(Q + N * np.array([0.0004, 0.0026, 0.0002])[:, None], 7)
            fil.append((*C.tube(None, L, np.array([0.5, 0.95, 1.1, 1.15, 1.05, 0.8, 0.35]) * 0.0016, 6), FIL))
    C.assemble("VFil", fil, FIL)


def construit(pas=0.0019):
    cape(pas)
    broche()
    ceinture()
    sacoche()
    piece()
