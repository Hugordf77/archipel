"""Moellon : calcaire gris-beige cassé au marteau, usé par la pluie. Éclats plans, lits de sédiment, grain, alvéoles,
quelques fissures fines, lichens en petites taches."""
TUILE = (1.2, 1.2)
GRAINE = 0.0


def matiere(n):
    u, v = n.gauchi(0.02, 9, 5.0)
    f1 = n.facettes(5, 7, u, v, 0.35)
    f2 = n.facettes(14, 19, u, v, 0.22)
    f3 = n.facettes(40, 52, u, v, 0.2)
    use = n.pas(n.bruit(4, detail=4.0), 0.4, 0.6)  # plages polies par la pluie : les éclats fins s'y effacent
    dur = n.m("MULTIPLY_ADD", use, -0.7, 1.0)
    lit = n.bruit(2.0, 26, 7.0, 0.66, u, v)
    gros = n.bruit(5, detail=8.0, rude=0.6)
    grain = n.bruit(120, detail=5.0, rude=0.78)
    moyen = n.bruit(34, detail=6.0, rude=0.7)
    trous = n.fois(n.pas(n.cellules(52, None, "F1", u, v), 0.4, 0.12), n.pas(n.bruit(7, detail=4.0), 0.5, 0.62))
    alv = n.fois(n.pas(n.cellules(17, 23, "F1", u, v), 0.44, 0.1), n.pas(n.bruit(4, detail=5.0), 0.55, 0.65))
    fis = n.veine(3, 4, 0.006, 0.6)
    h = n.plus(
        n.centre(gros, 30.0), n.fois(f1, 13.0), n.fois(f2, 8.0, dur), n.fois(f3, 3.2, dur), n.centre(lit, 9.0),
        n.centre(moyen, 5.0), n.centre(grain, 3.0), n.fois(trous, -2.4), n.fois(alv, -5.0), n.fois(fis, -3.5),
    )
    # couleur : gris chaud, plages ocre, lits froids, chaque éclat sa valeur
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.36, 0.64), "#7f776a", "#a89b84")
    c = n.mele(n.fois(n.pas(n.bruit(6, detail=8.0, rude=0.68), 0.52, 0.7), 0.42), c, "#a08562")
    c = n.mele(n.fois(n.pas(lit, 0.52, 0.66), 0.5), c, "#757371")
    c = n.mele(n.fois(n.pas(f2, -0.35, 0.4), 0.32), c, "#beb39c")
    c = n.mele(n.fois(n.pas(moyen, 0.5, 0.7), 0.35), c, "#c4b99f")
    c = n.mele(n.fois(n.pas(moyen, 0.48, 0.32), 0.45), c, "#5f574c")
    c = n.mele(n.fois(n.pas(grain, 0.54, 0.7), 0.5), c, "#d9d0bc")
    c = n.mele(n.fois(n.pas(grain, 0.46, 0.32), 0.55), c, "#574f45")
    # crasse au fond des creux (la pluie lave les bosses)
    creux = n.pas(n.plus(gros, n.fois(f1, 0.25), n.fois(f2, 0.2)), 0.5, 0.3)
    c = n.mele(n.fois(creux, 0.45), c, "#5b5145")
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(trous, n.fois(alv, 0.7), fis), 0.65), 0.8), c, "#443b32")
    # lichens : gris-vert pâle au bord rongé, points orangés
    rong = n.centre(n.bruit(36, detail=7.0, rude=0.75), 1.2)
    li = n.fois(n.pas(n.plus(n.cellules(10, None, "F1"), rong), 0.36, 0.28), n.pas(n.bruit(3.4, detail=3.0), 0.52, 0.6), n.pas(grain, 0.38, 0.52))
    c = n.mele(n.fois(li, 0.55), c, "#b4b8a0")
    lo = n.fois(n.pas(n.plus(n.cellules(30, None, "F1"), rong), 0.26, 0.18), n.pas(n.bruit(4.3, detail=2.0), 0.57, 0.64))
    c = n.mele(n.fois(lo, 0.5), c, "#ad8244")
    r = n.plus(0.86, n.centre(grain, 0.35), n.fois(use, -0.12))
    return n.plus(h, n.fois(li, 0.5), n.fois(lo, 0.4)), c, r
