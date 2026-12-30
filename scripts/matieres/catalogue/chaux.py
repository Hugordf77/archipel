"""Enduit à la chaux de la taverne, dehors (25/12/2026) : gros grain de sable jeté puis serré à la taloche, bosses de la main, faïençage, éclats où
le corps d'enduit apparaît, auréoles grises de la pluie. Blanc cassé froid : c'est le soleil qui le dore."""
TUILE = (1.8, 1.8)
GRAINE = 211.0
PX = 1536


def matiere(n):
    u, v = n.gauchi(0.03, 5, 4.0)
    onde = n.bruit(5, 7, 4.0, 0.55, u, v)
    t1, t2 = n.bruit(60, 14, 4.0, 0.62, u, v), n.bruit(16, 56, 4.0, 0.62, u, v)
    sens = n.pas(n.bruit(6, detail=3.0), 0.44, 0.56)
    tal = n.plus(n.fois(t1, sens), n.fois(t2, n.m("SUBTRACT", 1.0, sens)))
    arete = n.veine(10, 8, 0.022, 0.48, 2.0, 0.4)
    moyen = n.bruit(40, detail=7.0, rude=0.7)
    sable = n.bruit(330, detail=3.0, rude=0.75)
    # grains : petits cailloux du sable, sortis où la chaux est lavée
    lave = n.pas(n.bruit(6, detail=7.0, rude=0.66), 0.46, 0.62)
    grain = n.fois(n.pas(n.cellules(200, None, "F1", u, v), 0.36, 0.12), n.plus(0.25, n.fois(lave, 0.75)))
    trous = n.fois(n.pas(n.cellules(120, None, "F1", u, v), 0.32, 0.10), n.pas(n.bruit(12, detail=4.0), 0.50, 0.60))
    f1 = n.veine(4, 5, 0.0042, 0.50, 4.0, 0.5)
    f2 = n.fois(n.veine(13, 14, 0.008, 0.52, 3.0, 0.45), 0.6)
    bord = n.bruit(4, detail=9.0, rude=0.64)
    manque = n.pas(bord, 0.610, 0.617)
    pres = n.pas(bord, 0.555, 0.611)
    corps = n.bruit(80, detail=6.0, rude=0.78)
    h = n.plus(
        n.centre(onde, 30.0), n.centre(tal, 12.0), n.fois(arete, 1.6), n.centre(moyen, 8.0), n.centre(sable, 4.2), n.fois(grain, 1.5), n.fois(trous, -2.2),
        n.fois(f1, -2.8), n.fois(f2, -1.4), n.fois(pres, 1.3), n.fois(manque, n.plus(-7.5, n.fois(corps, 7.0))),
    )
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.34, 0.66), "#c3b9a5", "#e2dac8")
    c = n.mele(n.fois(n.pas(tal, 0.52, 0.7), 0.45), c, "#f1ece0")
    c = n.mele(n.fois(n.pas(tal, 0.48, 0.32), 0.35), c, "#aea38f")
    c = n.mele(n.fois(n.pas(moyen, 0.47, 0.30), 0.42), c, "#978b77")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=8.0, rude=0.68), 0.50, 0.68), 0.55), c, "#a39c8e")  # auréoles grises
    c = n.mele(n.fois(n.pas(n.bruit(7, detail=6.0), 0.56, 0.72), 0.35), c, "#bfa27c")  # ocre du sable
    c = n.mele(n.fois(n.pas(n.bruit(24, 2.2, 6.0, 0.62), 0.54, 0.74), 0.42), c, "#8d8371")  # coulures
    c = n.mele(n.fois(grain, 0.5), c, n.mele(n.pas(n.bruit(150, detail=1.0), 0.42, 0.58), "#8c7a60", "#d9cfb9"))
    c = n.mele(n.fois(n.pas(sable, 0.46, 0.3), 0.45), c, "#8b806c")
    c = n.mele(n.fois(pres, 0.35), c, "#9c8f7a")
    c = n.mele(n.fois(manque, 0.92), c, n.mele(n.pas(corps, 0.36, 0.64), "#7e6b4f", "#b59d76"))
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(f1, f2, n.fois(trous, 0.7)), 0.8), 0.85), c, "#564a3a")
    return h, c, n.plus(0.94, n.centre(sable, 0.14))
