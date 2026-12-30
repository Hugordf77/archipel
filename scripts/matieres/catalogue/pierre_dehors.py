"""Pierre de la taverne, dehors (25/12/2026) : calcaire dressé au marteau puis rongé par cent hivers. Éclats plans émoussés, lits, alvéoles, croûte
grise, crasse au fond des creux, lichens blancs et orangés, un peu de mousse."""
TUILE = (1.0, 1.0)
GRAINE = 615.0


def matiere(n):
    u, v = n.gauchi(0.02, 8, 5.0)
    f1 = n.facettes(6, 8, u, v, 0.38)
    f2 = n.facettes(15, 19, u, v, 0.26)
    use = n.pas(n.bruit(4, detail=4.0), 0.4, 0.6)
    dur = n.m("MULTIPLY_ADD", use, -0.6, 1.0)
    lit = n.bruit(2.0, 22, 7.0, 0.66, u, v)
    gros = n.bruit(5, detail=8.0, rude=0.62)
    moyen = n.bruit(30, detail=7.0, rude=0.72)
    grain = n.bruit(130, detail=5.0, rude=0.78)
    trous = n.fois(n.pas(n.cellules(46, None, "F1", u, v), 0.40, 0.10), n.pas(n.bruit(7, detail=4.0), 0.47, 0.60))
    alv = n.fois(n.pas(n.cellules(15, 19, "F1", u, v), 0.44, 0.08), n.pas(n.bruit(4, detail=5.0), 0.53, 0.63))
    fis = n.veine(2.4, 3, 0.005, 0.60, 3.0, 0.45)
    h = n.plus(
        n.centre(gros, 26.0), n.fois(f1, 9.0), n.fois(f2, 6.5, dur), n.centre(lit, 7.0), n.centre(moyen, 7.5), n.centre(grain, 3.6),
        n.fois(trous, -3.4), n.fois(alv, -6.5), n.fois(fis, -4.5),
    )
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.36, 0.64), "#958b7a", "#bdb19a")
    c = n.mele(n.fois(n.pas(n.bruit(6, detail=8.0, rude=0.68), 0.50, 0.70), 0.42), c, "#b0946c")
    c = n.mele(n.fois(n.pas(lit, 0.52, 0.66), 0.42), c, "#87837b")
    c = n.mele(n.fois(n.pas(f2, -0.35, 0.4), 0.30), c, "#cfc4ae")
    c = n.mele(n.fois(n.pas(moyen, 0.5, 0.7), 0.38), c, "#d3c9b3")
    c = n.mele(n.fois(n.pas(moyen, 0.48, 0.30), 0.48), c, "#6a6152")
    c = n.mele(n.fois(n.pas(grain, 0.54, 0.7), 0.45), c, "#e0d8c6")
    c = n.mele(n.fois(n.pas(grain, 0.46, 0.32), 0.52), c, "#5e5547")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=8.0, rude=0.66), 0.54, 0.70), 0.50), c, "#6f6c66")  # croûte grise
    creux = n.pas(n.plus(gros, n.fois(f1, 0.22), n.fois(f2, 0.2)), 0.5, 0.3)
    c = n.mele(n.fois(creux, 0.5), c, "#574c3e")
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(trous, n.fois(alv, 0.75), fis), 0.72), 0.85), c, "#3a3128")
    rong = n.centre(n.bruit(38, detail=7.0, rude=0.75), 1.2)
    li = n.fois(n.pas(n.plus(n.cellules(9, None, "F1"), rong), 0.38, 0.29), n.pas(n.bruit(3.4, detail=3.0), 0.50, 0.58), n.pas(grain, 0.36, 0.52))
    c = n.mele(n.fois(li, 0.6), c, "#c6c8b6")
    lo = n.fois(n.pas(n.plus(n.cellules(26, None, "F1"), rong), 0.27, 0.18), n.pas(n.bruit(4.3, detail=2.0), 0.55, 0.62))
    c = n.mele(n.fois(lo, 0.55), c, "#b98a42")
    r = n.plus(0.87, n.centre(grain, 0.32), n.fois(use, -0.10))
    return n.plus(h, n.fois(li, 0.6), n.fois(lo, 0.5)), c, r
