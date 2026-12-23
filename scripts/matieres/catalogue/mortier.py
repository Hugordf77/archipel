"""Mortier de chaux : gros sable apparent, petits graviers de toutes teintes, trous d'air, bords qui s'effritent."""
TUILE = (0.6, 0.6)
GRAINE = 20.0


def matiere(n):
    u, v = n.gauchi(0.012, 12, 4.0)
    gros = n.bruit(5, detail=7.0, rude=0.62)
    moyen = n.bruit(26, detail=6.0, rude=0.7)
    sable = n.bruit(170, detail=3.0, rude=0.7)
    # graviers : chaque cellule un caillou rond, présent une fois sur trois, sa teinte à lui
    d = n.cellules(60, None, "F1", u, v)
    g0 = n.graine
    n.graine = g0 - 7.31  # même semis de cellules que ci-dessus
    t = n.cellules(60, None, "F1", u, v, "Color")
    la = n.pas(n.canal(t, 0), 0.6, 0.64)
    cail = n.fois(n.pas(d, 0.36, 0.22), la)
    dome = n.fois(n.m("SQRT", n.m("SUBTRACT", 1.0, n.m("MULTIPLY", d, 2.6), borne=True)), la)
    trous = n.fois(n.pas(n.cellules(38, None, "F1", u, v), 0.34, 0.12), n.pas(n.bruit(9, detail=4.0), 0.5, 0.6))
    ronge = n.pas(n.bruit(7, detail=8.0, rude=0.68), 0.56, 0.6)
    h = n.plus(n.centre(gros, 14.0), n.centre(moyen, 5.0), n.centre(sable, 2.4), n.fois(dome, 1.7), n.fois(trous, -2.8), n.fois(ronge, -2.2))
    c = n.mele(n.pas(gros, 0.36, 0.64), "#a79a82", "#c5b99f")
    c = n.mele(n.fois(n.pas(n.bruit(4, detail=6.0), 0.5, 0.7), 0.5), c, "#8f8675")
    c = n.mele(n.fois(ronge, 0.4), c, "#9c8767")
    c = n.mele(n.fois(n.pas(sable, 0.54, 0.7), 0.5), c, "#ddd3bd")
    c = n.mele(n.fois(n.pas(sable, 0.46, 0.32), 0.55), c, "#6f6350")
    ton = n.mele(n.pas(n.canal(t, 1), 0.35, 0.4), "#6d655a", "#a88a62")
    ton = n.mele(n.pas(n.canal(t, 1), 0.68, 0.72), ton, "#cfc8b8")
    c = n.mele(n.fois(cail, 0.7), c, ton)
    c = n.mele(n.fois(trous, 0.65), c, "#4f4638")
    return h, c, n.plus(0.93, n.centre(sable, 0.14), n.fois(cail, -0.14))
