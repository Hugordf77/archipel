"""Dalles usées par les pas (25/12/2026) : calcaire dont les bosses sont polies et claires, les creux piqués, terreux ; fêlures, taches."""
TUILE = (1.0, 1.0)
GRAINE = 822.0


def matiere(n):
    u, v = n.gauchi(0.02, 7, 5.0)
    gros = n.bruit(4, detail=7.0, rude=0.58)
    f1 = n.facettes(5, 6, u, v, 0.5)
    moyen = n.bruit(26, detail=7.0, rude=0.70)
    grain = n.bruit(150, detail=5.0, rude=0.76)
    poli = n.pas(n.plus(gros, n.fois(f1, 0.18), n.centre(moyen, 0.25)), 0.44, 0.60)  # où le pied passe
    brut = n.m("SUBTRACT", 1.0, n.fois(poli, 0.75))
    trous = n.fois(n.pas(n.cellules(58, None, "F1", u, v), 0.38, 0.10), n.pas(n.bruit(6, detail=5.0), 0.45, 0.58))
    gt = n.fois(n.pas(n.cellules(17, 14, "F1", u, v), 0.36, 0.10), n.pas(n.bruit(5, detail=4.0), 0.54, 0.64))
    fis = n.veine(1.6, 2.0, 0.0032, 0.60, 3.5, 0.48)
    h = n.plus(n.centre(gros, 20.0), n.fois(f1, 6.0), n.fois(n.centre(moyen, 8.5), brut), n.fois(n.centre(grain, 4.2), brut),
               n.fois(trous, -3.0), n.fois(gt, -4.0), n.fois(fis, -4.5))
    c = n.mele(n.pas(n.bruit(3, detail=7.0, rude=0.62), 0.36, 0.64), "#9d9382", "#beb39c")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=8.0, rude=0.68), 0.50, 0.70), 0.45), c, "#a1865f")
    c = n.mele(n.fois(n.pas(n.bruit(6, detail=6.0), 0.54, 0.70), 0.45), c, "#7c7a74")
    c = n.mele(n.fois(poli, 0.42), c, "#cbc0aa")
    c = n.mele(n.fois(n.pas(moyen, 0.48, 0.30), 0.55), c, "#5e5341")
    c = n.mele(n.fois(n.pas(moyen, 0.52, 0.72), 0.25), c, "#d6ccb8")
    c = n.mele(n.fois(n.pas(grain, 0.46, 0.30), 0.55), c, "#554a3a")
    c = n.mele(n.fois(n.pas(grain, 0.55, 0.72), 0.32), c, "#ddd4c2")
    c = n.mele(n.fois(n.pas(gros, 0.46, 0.32), 0.50), c, "#64563f")  # terre des creux
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(trous, gt, n.fois(fis, 0.7)), 0.66), 0.8), c, "#43382a")
    rong = n.centre(n.bruit(40, detail=7.0, rude=0.75), 1.1)
    li = n.fois(n.pas(n.plus(n.cellules(11, None, "F1"), rong), 0.32, 0.24), n.pas(n.bruit(3.7, detail=3.0), 0.55, 0.62))
    c = n.mele(n.fois(li, 0.5), c, "#bfc0ab")
    return h, c, n.plus(0.86, n.fois(poli, -0.22), n.centre(grain, 0.26))
