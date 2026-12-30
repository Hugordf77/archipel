"""Ardoise du toit de la taverne (25/12/2026), pente le long de v : bleu de Trélazé, feuillets fendus en marches, éclats au bord des feuillets,
coulures claires, rouille, lichens gris et jaunes au bord rongé, mousse tenue dans les creux."""
TUILE = (1.0, 1.0)
GRAINE = 540.0


def matiere(n):
    u, v = n.gauchi(0.04, 7, 6.0)
    nv = n.bruit(3.0, 4.2, 6.0, 0.54, u, v)
    k = n.fois(nv, 15.0)
    fr = n.m("FRACT", k)
    marche = n.plus(n.m("FLOOR", k), n.pas(fr, 0.0, 0.09))
    arete = n.pas(fr, 0.10, 0.0)
    onde = n.bruit(9, 15, 5.0, 0.58, u, v)
    strie = n.bruit(75, 13, 5.0, 0.66, u, v)
    grain = n.bruit(230, detail=3.0, rude=0.72)
    ecl = n.fois(n.pas(n.plus(n.cellules(18, 22, "F1", u, v), n.centre(onde, 0.6)), 0.34, 0.26), n.pas(n.bruit(7, detail=3.0), 0.50, 0.60))
    h = n.plus(n.fois(marche, 1.5), n.centre(onde, 11.0), n.centre(strie, 3.8), n.centre(grain, 1.5), n.fois(ecl, -1.8))
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.34, 0.66), "#44546b", "#6f829c")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=5.0), 0.52, 0.68), 0.5), c, "#5c5a72")
    c = n.mele(n.fois(n.pas(n.bruit(4, detail=6.0), 0.54, 0.7), 0.45), c, "#566a69")
    c = n.mele(n.fois(n.pas(strie, 0.52, 0.7), 0.46), c, "#8d9fb4")
    c = n.mele(n.fois(n.pas(strie, 0.48, 0.32), 0.45), c, "#323d4d")
    c = n.mele(n.fois(arete, 0.5), c, "#a3b1c0")
    c = n.mele(n.fois(ecl, 0.45), c, "#3c485a")
    c = n.mele(n.fois(n.pas(n.bruit(26, 2.2, 5.0, 0.6), 0.55, 0.74), 0.38), c, "#a2aaad")
    c = n.mele(n.fois(n.pas(n.bruit(11, 3.0, 5.0), 0.58, 0.72), 0.45), c, "#7d6650")
    c = n.mele(n.fois(n.pas(grain, 0.46, 0.3), 0.38), c, "#29323e")
    rong = n.centre(n.bruit(48, detail=6.0, rude=0.72), 0.8)
    li = n.fois(n.pas(n.plus(n.cellules(13, None, "F1"), rong), 0.34, 0.26), n.pas(n.bruit(3.8, detail=3.0), 0.49, 0.58), n.pas(grain, 0.34, 0.5))
    c = n.mele(n.fois(li, 0.72), c, "#aab1a0")
    lj = n.fois(n.pas(n.plus(n.cellules(24, None, "F1"), rong), 0.28, 0.20), n.pas(n.bruit(4.6, detail=3.0), 0.54, 0.62))
    c = n.mele(n.fois(lj, 0.62), c, "#a88f45")
    mo = n.fois(n.pas(n.plus(n.bruit(5, detail=7.0, rude=0.7), n.centre(onde, -0.5)), 0.60, 0.68), n.pas(grain, 0.30, 0.5))
    c = n.mele(n.fois(mo, 0.72), c, n.mele(n.pas(grain, 0.4, 0.6), "#3f4a24", "#6e7a3a"))
    r = n.plus(0.60, n.centre(strie, 0.35), n.centre(grain, 0.22), n.fois(n.plus(li, lj, mo), 0.28))
    return n.plus(h, n.fois(li, 0.7), n.fois(lj, 0.6), n.fois(mo, 2.2)), c, r
