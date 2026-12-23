"""Pierre de taille : calcaire clair dressé au ciseau, traces par plages presque effacées, épaufrures, croûte grise."""
TUILE = (1.0, 1.0)
GRAINE = 10.0


def matiere(n):
    import math
    u, v = n.gauchi(0.014, 7, 4.0)
    sil = []
    for a, b in ((74, 45), (66, -50)):
        ph = n.m("MULTIPLY", n.plus(n.fois(u, float(a)), n.fois(v, float(b)), n.centre(n.bruit(18, detail=4.0), 3.4)), 2 * math.pi)
        sil.append(n.m("POWER", n.m("MULTIPLY_ADD", n.m("SINE", ph), 0.5, 0.5), 2.2))
    coup = n.mele(n.pas(n.bruit(4, detail=2.0), 0.46, 0.54), sil[0], sil[1])
    coup = n.fois(coup, n.pas(n.bruit(6, detail=6.0, rude=0.65), 0.5, 0.68), n.bruit(24, detail=3.0))
    grain = n.bruit(140, detail=4.0, rude=0.7)
    moyen = n.bruit(30, detail=6.0, rude=0.68)
    gros = n.bruit(4, detail=6.0)
    trous = n.fois(n.pas(n.cellules(64, None, "F1"), 0.32, 0.1), n.pas(n.bruit(8, detail=4.0), 0.5, 0.62))
    ecl = n.fois(n.pas(n.plus(n.cellules(8, None, "SMOOTH_F1", u, v), n.centre(moyen, 0.5)), 0.36, 0.22), n.pas(n.bruit(5, detail=3.0), 0.55, 0.62))
    fin = n.veine(3, 3, 0.004, 0.64)
    h = n.plus(n.centre(gros, 14.0), n.fois(n.facettes(9, 11, u, v, 0.4), 3.0), n.fois(coup, -1.7), n.centre(moyen, 4.0), n.centre(grain, 2.2),
               n.fois(trous, -1.8), n.fois(ecl, -3.4), n.fois(fin, -1.6))
    c = n.mele(n.pas(gros, 0.34, 0.66), "#a99d86", "#c6baa0")
    c = n.mele(n.fois(n.pas(n.bruit(6, detail=8.0, rude=0.68), 0.5, 0.7), 0.55), c, "#8d887d")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=6.0), 0.55, 0.72), 0.4), c, "#bb9767")
    c = n.mele(n.fois(coup, 0.4), c, "#83796a")
    c = n.mele(n.fois(n.pas(moyen, 0.52, 0.72), 0.35), c, "#d8ceb8")
    c = n.mele(n.fois(n.pas(moyen, 0.46, 0.3), 0.35), c, "#7a705f")
    c = n.mele(n.fois(n.pas(grain, 0.47, 0.32), 0.42), c, "#6f6557")
    c = n.mele(n.fois(ecl, 0.4), c, "#cdbf9f")  # la pierre fraîche sous la croûte
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(trous, fin), 0.6), 0.75), c, "#544a3e")
    return h, c, n.plus(0.82, n.centre(grain, 0.3), n.fois(ecl, 0.06))
