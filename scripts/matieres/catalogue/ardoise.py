"""Ardoise naturelle fendue, pente le long de v : gris-bleu, feuillets en marches minces, ondulation du clivage, coulures
de calcaire, rouille des pyrites, lichens ronds."""
TUILE = (0.8, 0.8)
GRAINE = 50.0


def matiere(n):
    u, v = n.gauchi(0.04, 6, 6.0)
    nv = n.bruit(2.4, 3.4, 5.0, 0.5, u, v)
    k = n.fois(nv, 11.0)
    fr = n.m("FRACT", k)
    marche = n.plus(n.m("FLOOR", k), n.pas(fr, 0.0, 0.1))
    arete = n.pas(fr, 0.1, 0.0)
    onde = n.bruit(8, 13, 5.0, 0.58, u, v)
    strie = n.bruit(60, 12, 5.0, 0.65, u, v)
    grain = n.bruit(190, detail=3.0, rude=0.7)
    ecl = n.fois(n.pas(n.plus(n.cellules(15, 18, "F1", u, v), n.centre(onde, 0.6)), 0.3, 0.24), n.pas(n.bruit(6, detail=3.0), 0.55, 0.62))
    h = n.plus(n.fois(marche, 0.85), n.centre(onde, 8.0), n.centre(strie, 2.4), n.centre(grain, 1.0), n.fois(ecl, -1.0))
    c = n.mele(n.pas(n.bruit(3, detail=6.0, rude=0.6), 0.34, 0.66), "#4c5a69", "#6b7b8b")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=5.0), 0.52, 0.68), 0.5), c, "#5f5f70")  # veines violettes
    c = n.mele(n.fois(n.pas(n.bruit(4, detail=6.0), 0.55, 0.7), 0.4), c, "#5d6b62")  # et vertes
    c = n.mele(n.fois(n.pas(strie, 0.52, 0.7), 0.42), c, "#8494a3")
    c = n.mele(n.fois(n.pas(strie, 0.48, 0.32), 0.4), c, "#3b4652")
    c = n.mele(n.fois(arete, 0.4), c, "#94a2ae")
    c = n.mele(n.fois(ecl, 0.35), c, "#485563")
    c = n.mele(n.fois(n.pas(n.bruit(24, 2.2, 5.0, 0.6), 0.55, 0.74), 0.4), c, "#99a19f")  # coulures de calcaire
    c = n.mele(n.fois(n.pas(n.bruit(10, 3.0, 5.0), 0.58, 0.72), 0.45), c, "#7c664e")  # rouille
    c = n.mele(n.fois(n.pas(grain, 0.46, 0.3), 0.3), c, "#333d47")
    rong = n.centre(n.bruit(44, detail=6.0, rude=0.7), 0.7)
    li = n.fois(n.pas(n.plus(n.cellules(12, None, "F1"), rong), 0.28, 0.2), n.pas(n.bruit(3.6, detail=3.0), 0.54, 0.62), n.pas(grain, 0.34, 0.5))
    c = n.mele(n.fois(li, 0.65), c, "#a3a993")
    r = n.plus(0.6, n.centre(strie, 0.35), n.centre(grain, 0.2), n.fois(li, 0.3), n.fois(n.pas(n.bruit(6, detail=4.0), 0.4, 0.62), 0.12))
    return n.plus(h, n.fois(li, 0.4)), c, r
