"""Vitrage au plomb : losanges de verre soufflé (120 × 180 mm), chacun sa teinte, son penchant, ses ondes et ses bulles ;
plombs arrondis de 8 mm, soudures aux croisements, crasse le long des plombs. La troisième voie rend le masque du plomb."""
import math

TUILE = (0.48, 0.72)
GRAINE = 70.0
GAIN = 5.0  # les pentes du verre, très faibles, sont cuites cinq fois plus fortes (le jeu les divise)


def matiere(n):
    a = n.plus(n.fois(n.u, 4.0), n.fois(n.v, 4.0))
    b = n.plus(n.fois(n.u, 4.0), n.fois(n.v, -4.0))
    fa, fb = n.m("FRACT", a), n.m("FRACT", b)
    ia, ib = n.m("FLOOR", a), n.m("FLOOR", b)
    # numéro du losange, le même d'une tuile à l'autre
    ku = n.m("FLOORED_MODULO", n.plus(ia, ib), 8.0)
    kv = n.m("FLOORED_MODULO", n.m("SUBTRACT", ia, ib), 8.0)
    ku, kv = n.m("ROUND", ku), n.m("ROUND", kv)
    # distance aux deux familles de plombs, en mm (période de 99,8 mm)
    da = n.m("MULTIPLY", n.m("SUBTRACT", 0.5, n.m("ABSOLUTE", n.m("SUBTRACT", fa, 0.5))), 99.8)
    db = n.m("MULTIPLY", n.m("SUBTRACT", 0.5, n.m("ABSOLUTE", n.m("SUBTRACT", fb, 0.5))), 99.8)
    trem = n.centre(n.bruit(20, 30, 4.0), 1.6)
    d = n.plus(n.m("MINIMUM", da, db), trem)
    plomb = n.pas(d, 4.6, 3.7)
    rond = n.m("SQRT", n.m("SUBTRACT", 1.0, n.m("POWER", n.m("DIVIDE", n.m("MAXIMUM", d, 0.0), 4.4), 2.0), borne=True))
    soud = n.pas(n.plus(n.m("MAXIMUM", da, db), n.centre(n.bruit(30, 44, 3.0), 4.0)), 9.0, 5.0)
    # verre : penchant du losange, ondes du soufflage, bulles étirées
    px = n.fois(n.m("SUBTRACT", fa, 0.5), n.centre(n.hasard(ku, kv, 1), 9.0))
    py = n.fois(n.m("SUBTRACT", fb, 0.5), n.centre(n.hasard(ku, kv, 2), 9.0))
    onde = n.plus(n.centre(n.bruit(7, 9, 2.0, 0.4), 7.0), n.centre(n.bruit(30, 14, 2.0, 0.4), 1.6))
    bul = n.fois(n.pas(n.cellules(36, 40, "F1"), 0.17, 0.05), n.pas(n.bruit(9, 12, 2.0), 0.5, 0.56))
    hv = n.plus(px, py, onde, n.fois(bul, 1.2))
    h = n.plus(n.fois(hv, n.m("SUBTRACT", 1.0, plomb)), n.fois(plomb, n.plus(n.fois(rond, 3.2), n.fois(soud, 1.2), n.centre(n.bruit(80, 120, 4.0), 0.9))))
    # teinte propre au losange : clair, verdâtre, miel, fumé
    t = n.hasard(ku, kv, 3)
    c = n.mele(n.pas(t, 0.34, 0.36), "#e6e6d4", "#dbe2cb")
    c = n.mele(n.pas(t, 0.58, 0.6), c, "#ebdfb8")
    c = n.mele(n.pas(t, 0.84, 0.86), c, "#d3d8ca")
    c = n.mele(n.fois(n.bruit(12, 16, 4.0), 0.25), c, "#c4cbb4")
    sale = n.fois(n.pas(d, 20.0, 3.0), n.pas(n.bruit(16, 22, 6.0, 0.65), 0.36, 0.62))
    c = n.mele(n.fois(sale, 0.65), c, "#7f7454")
    pl = n.mele(n.pas(n.bruit(50, 70, 5.0), 0.38, 0.62), "#3b3e40", "#5f6263")
    pl = n.mele(n.fois(soud, 0.5), pl, "#7c7e7c")
    c = n.mele(plomb, c, pl)
    r = n.plus(n.fois(n.m("SUBTRACT", 1.0, plomb), n.plus(0.06, n.fois(sale, 0.4))), n.fois(plomb, n.plus(0.55, n.centre(n.bruit(60, 90, 4.0), 0.3))))
    return h, c, r, plomb
