"""Enduit à la chaux ancien : passes de taloche, sable, faïençage fin, manques où le corps d'enduit apparaît, taches
d'humidité et coulures ; crème, jamais blanc uni."""
TUILE = (1.8, 1.8)
GRAINE = 30.0


def matiere(n):
    u, v = n.gauchi(0.03, 5, 4.0)
    onde = n.bruit(6, 9, 3.0, 0.5, u, v)
    # passes de taloche : longues traînées un peu courbes, dans deux sens
    t1 = n.bruit(70, 16, 4.0, 0.6, u, v)
    t2 = n.bruit(18, 64, 4.0, 0.6, u, v)
    sens = n.pas(n.bruit(7, detail=3.0), 0.44, 0.56)
    tal = n.plus(n.fois(t1, sens), n.fois(t2, n.m("SUBTRACT", 1.0, sens)))
    # arêtes laissées par le bord de l'outil
    arete = n.fois(n.veine(9, 7, 0.02, 0.5, 2.0, 0.4), 0.8)
    moyen = n.bruit(44, detail=7.0, rude=0.68)
    sable = n.bruit(280, detail=3.0, rude=0.75)
    pores = n.fois(n.pas(n.cellules(170, None, "F1"), 0.3, 0.1), n.pas(n.bruit(14, detail=3.0), 0.48, 0.58))
    f1 = n.veine(4, 5, 0.0036, 0.53, 4.0, 0.5)
    f2 = n.fois(n.veine(12, 13, 0.007, 0.54, 3.0, 0.45), 0.6)
    bord = n.bruit(4, detail=9.0, rude=0.64)
    manque = n.pas(bord, 0.605, 0.613)
    pres = n.pas(bord, 0.55, 0.606)  # la couche se soulève et se salit autour
    corps = n.bruit(90, detail=5.0, rude=0.75)
    h = n.plus(
        n.centre(onde, 24.0), n.centre(tal, 9.0), n.fois(arete, 1.1), n.centre(moyen, 5.5), n.centre(sable, 3.2), n.fois(pores, -1.2),
        n.fois(f1, -2.0), n.fois(f2, -1.0), n.fois(pres, 1.0), n.fois(manque, n.plus(-5.2, n.fois(corps, 5.0))),
    )
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.34, 0.66), "#c2b291", "#ddd0b2")
    c = n.mele(n.fois(n.pas(tal, 0.52, 0.7), 0.45), c, "#f0e7d0")
    c = n.mele(n.fois(n.pas(tal, 0.48, 0.32), 0.35), c, "#b9a784")
    c = n.mele(n.fois(n.pas(moyen, 0.47, 0.32), 0.3), c, "#a8966f")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=8.0, rude=0.66), 0.52, 0.68), 0.6), c, "#a59779")  # humidité
    c = n.mele(n.fois(n.pas(n.bruit(22, 2.4, 6.0, 0.62), 0.53, 0.72), 0.5), c, "#94835f")  # coulures
    c = n.mele(n.fois(n.pas(sable, 0.46, 0.3), 0.35), c, "#9a8866")
    c = n.mele(n.fois(pres, 0.3), c, "#a99470")
    c = n.mele(n.fois(manque, 0.9), c, n.mele(n.pas(corps, 0.36, 0.64), "#8f7a57", "#bfa678"))
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(f1, f2, n.fois(pores, 0.5)), 0.7), 0.8), c, "#6f5f45")
    return h, c, n.plus(0.93, n.centre(sable, 0.16))
