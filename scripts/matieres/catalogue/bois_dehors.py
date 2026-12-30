"""Chêne de la taverne, dehors (25/12/2026, demande de l'utilisateur : « rend les textures de l'extérieur plus réaliste ») : le fil fin et
creusé du chêne vieilli (chene.py), resté brun à l'abri, grisé où la pluie et le soleil touchent. Une pièce entière, sans joint."""
TUILE = (0.8, 2.4)
GRAINE = 731.0
PX = 1536


def matiere(n):
    kn = n.cellules(2.0, 1.7, "F1")
    noeud = n.pas(kn, 0.15, 0.07)
    halo = n.pas(kn, 0.5, 0.1)
    u = n.plus(n.u, n.centre(n.bruit(2.6, 1.0, 3.0, 0.45), 0.05), n.centre(n.bruit(12, 3, 2.0), 0.006), n.fois(halo, 0.030))
    # cernes de 2 à 8 mm, serrés par endroits
    ph = n.plus(n.fois(u, 118.0), n.fois(n.bruit(3.2, 0.6, 2.0, 0.35, u), 34.0), n.fois(n.bruit(15, 0.6, 2.0, 0.4, u), 9.0))  # fil droit, qui serpente à peine
    s = n.m("FRACT", ph)
    dur = n.fois(n.pas(s, 0.0, 0.5), n.pas(s, 1.0, 0.84))
    fib = n.bruit(220, 17, 5.0, 0.7, u)
    brin = n.bruit(400, 70, 3.0, 0.65, u)
    large = n.bruit(16, 2.0, 5.0, 0.6, u)
    pores = n.fois(n.pas(n.bruit(340, 50, 2.0, 0.5, u), 0.55, 0.66), n.m("SUBTRACT", 1.0, dur))
    gu = n.plus(u, n.centre(n.bruit(28, 14, 5.0, 0.7), 0.010))
    ger = n.fois(n.pas(n.cellules(5.5, 1.0, "DISTANCE_TO_EDGE", gu), 0.020, 0.0), n.pas(n.bruit(6, 2.6, 3.0), 0.52, 0.62))
    ger2 = n.fois(n.pas(n.cellules(25, 2.6, "DISTANCE_TO_EDGE", gu), 0.045, 0.0), n.pas(n.bruit(13, 4.0, 3.0), 0.5, 0.6))
    ger3 = n.fois(n.pas(n.cellules(78, 7.0, "DISTANCE_TO_EDGE", gu), 0.1, 0.0), n.pas(n.bruit(20, 7.0, 3.0), 0.5, 0.6))
    use = n.pas(n.bruit(5, 5, 4.0), 0.4, 0.62)
    hache = n.facettes(3.2, 11, lisse=0.45)
    h = n.plus(
        n.fois(hache, 6.5), n.fois(dur, n.m("MULTIPLY_ADD", use, 1.1, 0.5)), n.centre(large, 3.6), n.centre(fib, 3.4),
        n.centre(brin, 1.1), n.fois(pores, -0.8), n.fois(ger, -8.0), n.fois(ger2, -3.4), n.fois(ger3, -1.3), n.fois(noeud, 1.4),
    )
    c = n.mele(n.pas(large, 0.34, 0.66), "#6a4730", "#926a48")
    c = n.mele(n.fois(n.pas(n.bruit(3, 1.6, 5.0), 0.42, 0.64), 0.45), c, "#a27a52")
    gris = n.pas(n.plus(n.bruit(3.4, 2.4, 6.0, 0.62), n.centre(fib, 0.40), n.fois(dur, 0.10)), 0.46, 0.72)
    c = n.mele(n.fois(gris, 0.62), c, "#a29484")
    c = n.mele(n.fois(dur, n.fois(use, 0.20)), c, "#b08d68")
    c = n.mele(n.fois(n.m("SUBTRACT", 1.0, dur), 0.10), c, "#54392a")
    c = n.mele(n.fois(n.pas(fib, 0.52, 0.68), 0.42), c, "#bfa283")
    c = n.mele(n.fois(n.pas(fib, 0.48, 0.34), 0.55), c, "#442c1e")
    c = n.mele(n.fois(n.pas(brin, 0.52, 0.72), 0.22), c, "#c9b295")
    c = n.mele(n.fois(pores, 0.5), c, "#35241a")
    c = n.mele(n.fois(halo, 0.22), c, "#573522")
    c = n.mele(n.fois(noeud, 0.8), c, "#33221a")
    c = n.mele(n.fois(n.pas(n.bruit(12, 1.3, 5.0, 0.6), 0.56, 0.74), 0.24), c, "#4a3c32")  # coulures du tanin
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(ger, n.fois(ger2, 0.8), n.fois(ger3, 0.5)), 0.9), 0.94), c, "#1b120d")
    return h, c, n.plus(0.84, n.centre(fib, 0.26), n.fois(gris, 0.08), n.fois(noeud, -0.12))
