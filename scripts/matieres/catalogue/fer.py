"""Fer forgé : plats du marteau, calamine noire bleutée, arêtes frottées plus claires, piqûres, rouille dans les creux."""
TUILE = (0.5, 0.5)
GRAINE = 60.0


def matiere(n):
    u, v = n.gauchi(0.02, 8, 3.0)
    mart = n.cellules(13, None, "SMOOTH_F1", u, v, lisse=0.35)
    plat = n.facettes(13, 13, u, v, 0.3)
    grain = n.bruit(110, detail=5.0, rude=0.7)
    moyen = n.bruit(24, detail=6.0, rude=0.66)
    piq = n.fois(n.pas(n.cellules(74, None, "F1"), 0.32, 0.1), n.pas(n.bruit(8, detail=4.0), 0.5, 0.62))
    cal = n.pas(n.bruit(16, detail=7.0, rude=0.7), 0.47, 0.53)  # calamine : écailles minces, bord net
    ro = n.pas(n.plus(n.bruit(6, detail=8.0, rude=0.68), n.fois(mart, 0.16), n.fois(piq, 0.1)), 0.7, 0.86)
    h = n.plus(n.fois(mart, 4.5), n.fois(plat, 1.6), n.centre(moyen, 1.6), n.centre(grain, 0.8), n.fois(piq, -0.9), n.fois(cal, 0.12), n.fois(ro, n.fois(grain, 1.4)))
    c = n.mele(cal, "#6b6864", "#5f6064")
    c = n.mele(n.fois(n.pas(moyen, 0.52, 0.72), 0.35), c, "#7f7c77")
    c = n.mele(n.fois(n.pas(plat, 0.05, 0.5), 0.3), c, "#918e88")
    rc = n.mele(n.pas(n.bruit(40, detail=5.0, rude=0.7), 0.4, 0.62), "#553b2d", "#7a5439")
    c = n.mele(n.fois(ro, 0.75), c, rc)
    c = n.mele(n.fois(piq, 0.5), c, "#3d332d")
    return h, c, n.plus(0.44, n.fois(ro, 0.44), n.centre(grain, 0.25), n.fois(cal, 0.06))
