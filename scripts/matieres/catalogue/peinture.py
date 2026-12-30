"""Bois peint, vieux (25/12/2026) : couches de peinture à la brosse, qui prennent le fil, craquelées, soulevées puis tombées par écailles ; dessous, le bois
gris. La peinture est cuite blanche : le jeu lui donne sa couleur ; la quatrième sortie dit où le bois est nu (voie bleue des masques)."""
TUILE = (0.8, 2.4)
GRAINE = 934.0
PX = 1536


def matiere(n):
    u = n.plus(n.u, n.centre(n.bruit(3, 1.3, 3.0, 0.45), 0.08))
    ph = n.plus(n.fois(u, 110.0), n.fois(n.bruit(3.2, 0.6, 2.0, 0.35, u), 30.0), n.fois(n.bruit(15, 0.6, 2.0, 0.4, u), 8.0))
    s = n.m("FRACT", ph)
    dur = n.fois(n.pas(s, 0.0, 0.5), n.pas(s, 1.0, 0.84))
    fib = n.bruit(220, 15, 5.0, 0.7, u)
    brosse = n.bruit(150, 5, 4.0, 0.62)
    large = n.bruit(10, 2.4, 5.0, 0.6, u)
    ger = n.fois(n.pas(n.cellules(9, 1.3, "DISTANCE_TO_EDGE", u), 0.022, 0.0), n.pas(n.bruit(8, 3.0, 3.0), 0.50, 0.60))
    # craquelures de la peinture : le long du fil surtout
    gu, gv = n.plus(n.u, n.centre(n.bruit(26, 20, 5.0, 0.7), 0.014)), n.plus(n.v, n.centre(n.bruit(30, 14, 5.0, 0.7), 0.010))
    crq = n.fois(n.pas(n.cellules(96, 34, "DISTANCE_TO_EDGE", gu, gv), 0.030, 0.0), n.pas(n.bruit(6, 5, 7.0, 0.65), 0.50, 0.66))
    # écailles tombées : franches, allongées dans le fil, plus nombreuses au bord des gerces
    b = n.plus(n.bruit(16, 7, 9.0, 0.68, u), n.centre(fib, 0.10), n.fois(ger, 0.10), n.fois(crq, 0.03), n.centre(n.bruit(3, 2, 4.0), 0.34))
    nu = n.pas(b, 0.602, 0.612)
    leve = n.fois(n.pas(b, 0.556, 0.602), n.m("SUBTRACT", 1.0, nu))  # la peinture se soulève au bord
    bois = n.plus(n.fois(dur, 0.9), n.centre(fib, 3.0), n.fois(ger, -4.5))
    h = n.plus(n.centre(large, 3.0), n.fois(bois, n.plus(0.42, n.fois(nu, 0.58))), n.fois(n.centre(brosse, 1.5), n.m("SUBTRACT", 1.0, nu)),
               n.fois(n.m("SUBTRACT", 1.0, nu), 1.5), n.fois(leve, 0.9), n.fois(crq, -1.1))
    p = n.mele(n.pas(n.bruit(4, 3, 6.0, 0.62), 0.36, 0.66), "#c4c4c2", "#f0f0ee")
    p = n.mele(n.fois(n.pas(brosse, 0.52, 0.70), 0.35), p, "#ffffff")
    p = n.mele(n.fois(n.pas(brosse, 0.48, 0.32), 0.35), p, "#a9a8a4")
    p = n.mele(n.fois(n.pas(fib, 0.46, 0.30), 0.30), p, "#8c8a84")
    p = n.mele(n.fois(n.pas(n.bruit(18, 1.6, 6.0, 0.62), 0.54, 0.72), 0.42), p, "#8d8a80")  # coulures
    p = n.mele(n.fois(leve, 0.45), p, "#fbfbf8")
    p = n.mele(n.fois(n.plus(n.fois(crq, 0.6), ger), 0.75), p, "#575048")
    w = n.mele(n.pas(large, 0.34, 0.66), "#6f5a47", "#94806a")
    w = n.mele(n.fois(n.pas(fib, 0.52, 0.70), 0.5), w, "#b7a78f")
    w = n.mele(n.fois(n.pas(fib, 0.48, 0.32), 0.6), w, "#43342a")
    w = n.mele(n.fois(ger, 0.9), w, "#1d1510")
    c = n.mele(nu, p, w)
    return h, c, n.plus(n.fois(nu, 0.26), 0.62, n.centre(brosse, 0.18), n.fois(crq, 0.1)), nu
