"""Plancher de taverne : lames de chêne de 18 cm aux abouts décalés, clouées. Refait le 24/12/2026 (demande de l'utilisateur : « du bois
plus vivant ») : chaque lame a sa teinte (miel, doré, roux, gris, brun), ses nœuds que le fil contourne, ses fentes dans le sens du
bois, ses ondes et ses mailles de chêne ; le bois est poli et clair là où l'on marche, sombre et gras dans les joints.
src/essais/bar/matieres.js (LAMES) mélange ensuite les lames : DECALE et N y sont repris, à changer ensemble."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import planches as P  # noqa: E402

TUILE = (1.26, 3.6)
GRAINE = 210.0
PX = 2048
N = 7
DECALE = (0.381, 0.13)  # about du rang k : partie entière de 2 × (v + fract(k × 0,381 + 0,13))


def lames(n, L, H):
    """comme planches.rangs, deux pièces par rang, avec un décalage d'about que le jeu sait recalculer"""
    k = n.m("FLOOR", n.fois(n.u, float(N)))
    f = n.m("FRACT", n.fois(n.u, float(N)))
    bord = n.fois(n.m("MINIMUM", f, n.m("SUBTRACT", 1.0, f)), 2.0)
    t = n.fois(n.m("FRACT", n.plus(n.v, n.m("FRACT", n.plus(n.fois(k, DECALE[0]), DECALE[1])))), 2.0)
    rang, q = n.m("FLOOR", t), n.m("FRACT", t)
    about = n.fois(n.m("MINIMUM", q, n.m("SUBTRACT", 1.0, q)), H * 500)  # mm
    tir = lambda i: n.hasard(k, rang, i)
    x, y = n.fois(n.centre(f), L / N * 1000), n.fois(q, H * 500)  # mm, dans la lame
    return bord, about, tir, x, y


def matiere(n):
    L, H = TUILE
    bord, about, tir, x, y = lames(n, L, H)
    # --- nœuds : jusqu'à trois par lame, ronds ou couchés dans le fil ; le fil s'écarte autour d'eux
    pousse, coeur, cerne, auree, anneaux = 0.0, 0.0, 0.0, 0.0, 0.0
    for i, (part, rmin, rmax) in enumerate(((0.62, 10.0, 21.0), (0.42, 6.0, 13.0), (0.55, 3.0, 6.0))):
        t = lambda j: tir(20 + 10 * i + j)
        la = n.pas(t(0), part + 0.001, part)
        R = n.plus(rmin, n.fois(t(1), rmax - rmin))
        dx = n.plus(x, n.fois(n.centre(t(2)), -120.0))
        dy = n.plus(y, n.fois(n.plus(0.08, n.fois(t(3), 0.84)), -H * 500))
        bosse = n.plus(1.0, n.fois(n.centre(n.bruit(46, 110, 4.0, 0.6)), 1.5))
        dyl = n.m("DIVIDE", dy, n.plus(1.05, n.fois(t(4), 0.7)))
        d = n.fois(n.m("DIVIDE", n.m("SQRT", n.plus(n.fois(dx, dx), n.fois(dyl, dyl))), R), bosse)  # 1 au bord du nœud
        long = n.m("DIVIDE", dy, 2.6)
        e = n.m("DIVIDE", n.plus(n.fois(dx, dx), n.fois(long, long)), n.fois(R, R, 3.4))
        pousse = n.plus(pousse, n.fois(dx, n.m("EXPONENT", n.fois(e, -1.0)), la, -0.86))
        coeur = n.m("MAXIMUM", coeur, n.fois(n.pas(d, 1.12, 0.62), la))
        cerne = n.m("MAXIMUM", cerne, n.fois(n.pas(n.m("ABSOLUTE", n.plus(d, -1.0)), 0.30, 0.02), n.pas(n.bruit(60, 140, 2.0), 0.38, 0.62), la))
        auree = n.m("MAXIMUM", auree, n.fois(n.pas(d, 2.9, 0.9), la))
        anneaux = n.plus(anneaux, n.fois(n.pas(n.m("FRACT", n.plus(n.fois(d, R, 0.22), n.fois(n.bruit(70, 160, 2.0), 0.9))), 0.30, 0.95), n.pas(d, 1.0, 0.9), la))
    u = n.plus(n.u, n.fois(tir(1), 3.0), n.fois(pousse, 1 / (L * 1000)))
    v = n.plus(n.v, n.fois(tir(2), 5.0))
    g = P.fil(n, u, v, L, H, 0.36)
    F, G = (lambda k: k * L / 0.6), (lambda k: k * H / 2.4)
    # fentes de séchage : longues, fines, dans le fil, surtout en bout de lame (celles du fil commun faisaient des V)
    fente = n.m("ABSOLUTE", n.centre(n.bruit(F(9), G(0.8), 3.0, 0.5, u, v)))
    ou = n.plus(n.fois(n.pas(n.bruit(F(5), G(2.2), 3.0, 0.5, u, v), 0.60, 0.68), 0.9), n.fois(n.pas(about, 170.0, 20.0), n.pas(tir(9), 0.45, 0.55)))
    g["ger"] = n.fois(n.pas(fente, 0.0075, 0.001), n.m("MINIMUM", ou, 1.0))
    g["ger2"] = n.fois(g["ger2"], 0.25)
    g["noeud"], g["halo"] = coeur, auree
    # --- teinte de la lame
    e = tir(4)
    ton = n.mele(n.pas(e, 0.26, 0.27), "#a9743c", "#93622f")  # miel, doré
    ton = n.mele(n.pas(e, 0.50, 0.51), ton, "#87502c")  # roux
    ton = n.mele(n.pas(e, 0.70, 0.71), ton, "#8c7052")  # gris
    ton = n.mele(n.pas(e, 0.84, 0.85), ton, "#633f25")  # brun
    clair, rouille, sombre = n.mele(0.50, ton, "#e2b678"), n.mele(0.62, ton, "#4f2611"), n.mele(0.66, ton, "#2e190d")
    c = n.mele(n.pas(n.plus(g["large"], n.centre(tir(3), 0.24)), 0.30, 0.70), n.mele(0.42, ton, sombre), ton)
    # aubier : une bande plus pâle le long d'une rive, sur une lame sur trois
    rive = n.plus(n.fois(x, 1 / 90.0), n.fois(n.centre(n.bruit(3, 5, 3.0)), 0.5))
    c = n.mele(n.fois(n.pas(rive, 0.30, 0.62), n.pas(tir(6), 0.64, 0.66), 0.55), c, "#cfa56a")
    # cernes : du bois de printemps doré au bois d'été roux
    c = n.mele(n.fois(g["dur"], 0.55), c, rouille)
    c = n.mele(n.fois(n.pas(g["fib"], 0.50, 0.72), 0.50), c, clair)
    c = n.mele(n.fois(n.pas(g["fib"], 0.46, 0.30), 0.40), c, sombre)
    c = n.mele(n.fois(n.pas(g["brin"], 0.54, 0.76), 0.30), c, clair)
    # ondes : la lumière passe en travers du fil, comme sur un bois frisé
    onde = n.fois(n.centre(n.bruit(F(3), G(17), 2.0, 0.4, u, v)), n.pas(tir(7), 0.42, 0.60))
    c = n.mele(n.fois(n.pas(onde, 0.0, 0.22), 0.42), c, clair)
    c = n.mele(n.fois(n.pas(onde, 0.0, -0.22), 0.34), c, sombre)
    # mailles : éclats satinés du chêne scié sur quartier
    maille = n.fois(n.pas(n.bruit(F(26), G(120), 2.0, 0.45, u, v), 0.56, 0.70), n.pas(tir(8), 0.60, 0.66))
    c = n.mele(n.fois(maille, 0.20), c, "#d3a56c")
    c = n.mele(n.fois(g["pores"], 0.50), c, "#2a170c")
    c = n.mele(n.fois(g["veine"], 0.42), c, "#2b160b")
    c = n.mele(n.fois(g["rain"], 0.52), c, "#26140a")
    # nœuds : auréole ambrée, cœur roux à anneaux, cerne presque noir
    c = n.mele(n.fois(auree, 0.42), c, "#73401f")
    c = n.mele(n.fois(coeur, 0.74), c, "#4e2a15")
    c = n.mele(n.fois(anneaux, 0.38), c, "#2b1409")
    c = n.mele(n.fois(cerne, 0.62), c, "#1d0f07")
    c = n.mele(n.fois(n.m("MINIMUM", n.plus(g["ger"], n.fois(g["ger2"], 0.5)), 1.0), 0.92), c, "#120a05")
    # --- assemblage, clous et usage
    mm = lambda k: k / (L / N * 500)  # millimètres -> part de demi-lame
    b = n.plus(bord, n.centre(n.bruit(30, 40, 3.0), 0.02))
    joint = n.m("MAXIMUM", n.pas(b, mm(2.6), mm(0.9)), n.pas(about, 2.2, 0.7))
    arrondi = n.m("MAXIMUM", n.pas(b, mm(9.0), mm(1.0)), n.pas(about, 7.0, 1.0))
    crasse = n.fois(n.m("MAXIMUM", n.pas(b, mm(24.0), mm(1.0)), n.pas(about, 26.0, 2.0)), n.pas(n.bruit(12, 26, 5.0, 0.6), 0.36, 0.66))
    lam = n.m("ABSOLUTE", n.centre(n.m("FRACT", n.plus(n.fois(n.v, 6.0), 0.5)), 1.0))  # lambourde tous les 60 cm
    dv = n.fois(lam, H / 6 * 1000)
    du = n.fois(n.m("ABSOLUTE", n.m("SUBTRACT", bord, mm(26.0))), L / N * 500)
    d = n.m("SQRT", n.plus(n.fois(dv, dv), n.fois(du, du)))
    dl = n.fois(dv, 0.32)
    tache = n.fois(n.pas(n.m("SQRT", n.plus(n.fois(dl, dl), n.fois(du, du))), 11.0, 3.0), n.pas(n.bruit(40, 30, 3.0), 0.34, 0.60))
    tete, creux = n.pas(d, 4.6, 3.6), n.pas(d, 9.0, 4.0)
    use = n.pas(n.bruit(2.2, 4.0, 5.0, 0.55), 0.44, 0.62)
    gras = n.pas(n.bruit(5, 11, 6.0, 0.62), 0.56, 0.72)
    trait = lambda a, k, s: n.fois(n.pas(n.m("ABSOLUTE", n.centre(n.m("FRACT", n.plus(n.fois(n.u, a), n.fois(n.v, k), n.centre(n.bruit(2, 3, 2.0), 0.5))))), 0.007, 0.002), n.pas(n.bruit(9 + s, 15 + s, 3.0), 0.60, 0.66))
    raye = n.plus(trait(3.0, 7.0, 0), trait(5.0, -4.0, 3))
    aur = n.cellules(4, 11, "F1", *n.gauchi(0.006, 9))
    anneau = n.fois(n.pas(n.m("ABSOLUTE", n.m("SUBTRACT", aur, 0.135)), 0.016, 0.004), n.pas(n.bruit(6, 14, 4.0), 0.50, 0.60))
    c = n.mele(n.fois(use, n.plus(0.06, n.fois(n.pas(g["fib"], 0.45, 0.65), 0.26))), c, "#c69a62")
    c = n.mele(n.fois(gras, 0.30), c, "#3a2415")
    c = n.mele(n.fois(anneau, 0.36), c, "#2e1a0e")
    c = n.mele(n.fois(raye, 0.32), c, "#d0a874")
    c = n.mele(n.fois(crasse, 0.50), c, "#2c1a0f")
    c = n.mele(n.fois(arrondi, 0.40), c, "#38220f")
    c = n.mele(n.fois(tache, 0.55), c, "#1f1815")  # le fer noircit le tanin du chêne
    c = n.mele(n.fois(creux, 0.45), c, "#1b1310")
    c = n.mele(n.fois(tete, 0.9), c, "#33302f")
    c = n.mele(joint, c, "#0d0805")
    h = n.plus(P.relief(n, g, 0.85), n.fois(n.centre(tir(5)), 2.6), n.fois(onde, 1.6), n.fois(cerne, -1.6), n.fois(anneaux, -0.5), n.fois(arrondi, -2.6), n.fois(joint, -9.0),
               n.fois(tete, -0.7), n.fois(raye, -0.35), n.fois(n.pas(bord, 0.0, 1.0), n.fois(use, -0.9)))
    r = n.plus(0.58, n.centre(g["fib"], 0.20), n.fois(use, -0.12), n.fois(gras, -0.10), n.fois(maille, -0.12), n.fois(onde, -0.20), n.fois(coeur, -0.12), n.fois(crasse, 0.10),
               n.fois(joint, 0.3), n.fois(g["pores"], 0.12), n.fois(tete, -0.12))
    return h, c, r
