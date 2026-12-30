"""Bois de l'intérieur du bar (24/12/2026) : le fil commun au plancher, au lambris et aux poutres. Fil le long de v.
u et v sont ceux d'une planche (décalés par planche) : aucune ne ressemble à sa voisine."""


def fil(n, u, v, L, H, dense=1.0):
    """Grain d'une planche ; L, H : taille de la tuile en mètres. Rend un dictionnaire de parts de 0 à 1."""
    a, b = L / 0.6, H / 2.4  # les fréquences suivent la taille de la tuile
    F = lambda x: max(1.0, x * a)
    G = lambda x: max(1.0, x * b)
    # nœuds rares, que le fil contourne
    kn = n.cellules(F(1.9), G(2.1), "F1", u, v)
    noeud, halo = n.pas(kn, 0.13, 0.07), n.pas(kn, 0.42, 0.08)
    w = n.plus(u, n.fois(n.centre(n.bruit(F(2.2), G(1.4), 3.0, 0.45, u, v), 0.10), 1 / a), n.fois(halo, 0.045 / a))
    ph = n.plus(n.fois(n.bruit(F(2.4), G(0.8), 2.0, 0.35, w, v), 120.0 * dense), n.fois(n.bruit(F(11), G(0.7), 2.0, 0.4, w, v), 5.0))
    s = n.m("FRACT", ph)
    dur = n.fois(n.pas(s, 0.0, 0.55), n.pas(s, 1.0, 0.86))
    fib = n.bruit(F(170), G(15), 5.0, 0.7, w, v)
    brin = n.bruit(F(320), G(60), 3.0, 0.65, w, v)
    large = n.bruit(F(12), G(1.8), 5.0, 0.6, w, v)
    pores = n.fois(n.pas(n.bruit(F(260), G(45), 2.0, 0.5, w, v), 0.56, 0.66), n.m("SUBTRACT", 1.0, dur))
    gu = n.plus(w, n.fois(n.centre(n.bruit(F(20), G(12), 5.0, 0.7), 0.012), 1 / a))
    ger = n.fois(n.pas(n.cellules(F(9), G(1.6), "DISTANCE_TO_EDGE", gu, v), 0.030, 0.0), n.pas(n.bruit(F(6), G(3), 3.0), 0.56, 0.66))
    ger2 = n.fois(n.pas(n.cellules(F(42), G(5), "DISTANCE_TO_EDGE", gu, v), 0.08, 0.0), n.pas(n.bruit(F(14), G(6), 3.0), 0.52, 0.62))
    # gravure (24/12/2026, demande de l'utilisateur : « pas de profondeur de gravure ») : bois brossé. Le bois tendre est creusé entre les
    # cernes, à bord franc d'un côté ; des rainures longues et fines courent dans le fil, interrompues
    force = n.plus(0.35, n.fois(n.pas(n.bruit(F(7), G(3), 4.0, 0.55, w, v), 0.36, 0.60), 0.65))
    veine = n.fois(n.pas(s, 0.62, 0.30), n.pas(s, 0.0, 0.07), force)
    rain = n.fois(n.pas(n.bruit(F(95), G(4.5), 3.0, 0.5, w, v), 0.55, 0.66), n.pas(n.bruit(F(16), G(5), 3.0), 0.40, 0.56))
    return dict(veine=veine, rain=rain, noeud=noeud, halo=halo, dur=dur, fib=fib, brin=brin, large=large, pores=pores, ger=ger, ger2=ger2)


def teinte(n, g, clair, moyen, sombre, noir, ton):
    """Couleur du fil ; ton : 0 à 1, propre à la planche"""
    c = n.mele(n.pas(n.plus(g["large"], n.centre(ton, 0.30)), 0.32, 0.68), sombre, moyen)
    c = n.mele(n.fois(n.pas(g["fib"], 0.50, 0.70), 0.55), c, clair)
    c = n.mele(n.fois(g["dur"], 0.34), c, sombre)
    c = n.mele(n.fois(n.pas(g["fib"], 0.48, 0.32), 0.5), c, sombre)
    c = n.mele(n.fois(n.pas(g["brin"], 0.52, 0.74), 0.28), c, clair)
    c = n.mele(n.fois(g["pores"], 0.55), c, noir)
    c = n.mele(n.fois(g["halo"], 0.35), c, sombre)
    c = n.mele(n.fois(g["noeud"], 0.85), c, noir)
    c = n.mele(n.fois(g["veine"], 0.50), c, noir)  # l'ombre et la crasse au fond du trait
    c = n.mele(n.fois(g["rain"], 0.62), c, noir)
    return n.mele(n.m("MINIMUM", n.fois(n.plus(g["ger"], n.fois(g["ger2"], 0.5)), 0.92), 0.94), c, noir)


def relief(n, g, k=1.0):
    """hauteur en mm ; k : bois poli par l'usage (moins de 1) ou laissé brut"""
    return n.fois(n.plus(n.fois(g["veine"], -2.1), n.fois(g["rain"], -1.7), n.fois(g["dur"], 0.5), n.centre(g["large"], 2.4), n.centre(g["fib"], 2.4), n.centre(g["brin"], 0.9),
                         n.fois(g["pores"], -0.6), n.fois(g["ger"], -6.0), n.fois(g["ger2"], -2.0), n.fois(g["noeud"], 1.4)), k)


def rangs(n, N, joints):
    """N planches en travers de la tuile ; joints : abouts par rang (0 : planche d'une pièce).
    Rend (distance au bord en part de demi-planche, distance à l'about en part de tuile, hasard(i), u, v propres à la pièce)"""
    k = n.m("FLOOR", n.fois(n.u, float(N)))
    f = n.m("FRACT", n.fois(n.u, float(N)))
    bord = n.m("MULTIPLY", n.m("MINIMUM", f, n.m("SUBTRACT", 1.0, f)), 2.0)
    if joints:
        w = n.m("FRACT", n.plus(n.v, n.hasard(k, 3.0, 9)))
        t = n.fois(w, float(joints))
        rang, q = n.m("FLOOR", t), n.m("FRACT", t)
        about = n.m("DIVIDE", n.m("MINIMUM", q, n.m("SUBTRACT", 1.0, q)), float(joints))
    else:
        rang, about = 0.0, 1.0
    tir = lambda i: n.hasard(k, rang, i)
    return bord, about, tir, n.plus(n.u, n.fois(tir(1), 3.0)), n.plus(n.v, n.fois(tir(2), 5.0))
