"""Les quatre nouveaux chênes, décrits à la main : tronc, maîtresses, racines, masses. Le chêne de référence reste celui de cotes.py.

Azimuts en degrés : 0 = droite de l'image, 90 = arrière, 180 = gauche, 270 = avant. Élévations : du départ au bout de la branche.
"""
B = lambda nom, **k: dict(nom=nom, **k)

JEUNE = dict(
    titre='Jeune chêne', graine=5, leve=0, densite=1.6, plein=.60, pas_rosette=.23,
    tronc=[(0, 0, -.2, .25), (0, 0, .25, .205), (.05, .02, 1.0, .175), (.02, .06, 1.8, .16), (-.10, .04, 2.6, .145), (-.14, -.03, 3.4, .125), (-.02, -.06, 4.2, .108),
           (.12, .0, 5.0, .088), (.10, .07, 5.8, .066), (-.02, .06, 6.5, .046), (.03, 0, 7.2, .028)],
    branches=[
        B('A', z=2.25, az=195, long=2.5, r=.075, el=(38, 48, 62), coude=16, pas=.6, fils=4, ratio=.5, de=.35),
        B('B', z=2.7, az=20, long=2.75, r=.08, el=(30, 46, 64), coude=16, pas=.6, fils=4, ratio=.5, de=.35),
        B('C', z=3.15, az=285, long=2.2, r=.07, el=(36, 50, 60), coude=16, pas=.6, fils=3, ratio=.5),
        B('D', z=3.5, az=110, long=2.2, r=.07, el=(36, 50, 60), coude=16, pas=.6, fils=3, ratio=.5),
        B('E', z=4.0, az=170, long=2.0, r=.062, el=(40, 55, 66), coude=16, pas=.6, fils=3, ratio=.5),
        B('F', z=4.5, az=335, long=1.9, r=.058, el=(42, 55, 68), coude=16, pas=.6, fils=3, ratio=.5),
        B('G', z=5.05, az=235, long=1.4, r=.046, el=(45, 58, 66), coude=16, pas=.5, fils=2, ratio=.5),
        B('H', z=5.45, az=60, long=1.4, r=.044, el=(45, 60, 70), coude=16, pas=.5, fils=2, ratio=.5),
        B('I', z=6.0, az=160, long=1.0, r=.034, el=(50, 62, 70), coude=16, pas=.5, fils=2, ratio=.5)],
    racines=dict(contreforts=[(20, .46, .09, 0), (105, .42, .08, 0), (170, .48, .09, 0), (240, .42, .08, 0), (310, .45, .085, 0)], rayon=.24, haut=.42),
    masses=dict(rayon=.56, plat=.72, ecart=1.0, niveaux=(1, 2), de=.7, monte=.25))

ETALE = dict(
    titre='Vieux chêne étalé', graine=23, leve=3.6, densite=1.0, plein=.80,
    cotes=dict(ondes=((5, .075, .6), (3, .06, 2.0), (9, .04, 1.1)), vrille=.10), loupes=[(-1.12, -.62, 1.55, .36), (.95, -.98, .80, .30)],
    tronc=[(0, 0, -.25, 1.62), (0, 0, .35, 1.42), (.02, 0, .9, 1.28), (.05, 0, 1.5, 1.22), (.06, .02, 2.1, 1.20), (.0, .03, 2.7, 1.04), (-.14, .05, 3.3, .76), (-.36, .10, 3.9, .57),
           (-.46, .05, 4.6, .47), (-.24, -.08, 5.3, .39), (.10, -.14, 6.0, .31), (.12, -.02, 6.8, .24), (-.20, .10, 7.6, .17), (-.30, .1, 8.5, .10)],
    branches=[
        # six grandes branches presque couchées, à des hauteurs différentes : elles ploient sous leur poids puis se relèvent
        B('A', z=2.45, az=186, long=9.0, r=.60, el=(40, 20, -2, -12, 2, 24, 10, 40), coude=20, pas=1.1, fils=7, ratio=.38, angle=54, de=.28, petits=2, force=.9),
        B('B', z=2.35, az=-10, long=8.9, r=.56, el=(28, 20, -2, -18, -6, 22, 10, 42), coude=20, pas=1.1, fils=7, ratio=.38, angle=54, de=.28, petits=2, force=.9),
        B('C', z=2.7, az=236, long=6.8, r=.44, el=(40, 16, -4, -10, 14, 34), coude=20, pas=1.0, fils=5, ratio=.42, angle=50, de=.34, petits=2, force=.9),
        B('D', z=2.9, az=62, long=7.2, r=.46, el=(42, 20, 0, -8, 14, 34), coude=20, pas=1.0, fils=5, ratio=.42, angle=50, de=.34, petits=2, force=.9),
        B('E', z=3.2, az=304, long=6.4, r=.42, el=(46, 26, 6, 0, 20, 36), coude=20, pas=1.0, fils=5, ratio=.42, angle=50, de=.36, petits=2, force=.9),
        B('F', z=3.3, az=130, long=6.6, r=.42, el=(48, 28, 8, 0, 20, 36), coude=20, pas=1.0, fils=5, ratio=.42, angle=50, de=.36, petits=2, force=.9),
        # étage du dessus : il ferme le dôme, plus court
        B('G', z=3.9, az=16, long=6.0, r=.36, el=(58, 42, 18, 14, 34), coude=22, pas=.9, fils=5, ratio=.44, angle=48, de=.36, petits=1, force=.9),
        B('H', z=4.6, az=168, long=5.4, r=.33, el=(56, 42, 20, 14, 34), coude=22, pas=.9, fils=5, ratio=.44, angle=48, de=.36, petits=1, force=.9),
        B('I', z=5.2, az=268, long=4.2, r=.25, el=(52, 38, 24, 32), coude=22, pas=.85, fils=4, ratio=.46, angle=48, de=.36, petits=1),
        B('J', z=5.6, az=85, long=4.2, r=.24, el=(52, 38, 24, 32), coude=22, pas=.85, fils=4, ratio=.46, angle=48, de=.36, petits=1),
        B('K', z=6.4, az=340, long=3.2, r=.19, el=(58, 40, 34), coude=22, pas=.75, fils=4, ratio=.5, de=.36),
        B('L', z=6.9, az=200, long=2.9, r=.16, el=(58, 42, 34), coude=22, pas=.75, fils=4, ratio=.5, de=.36)],
    racines=dict(contreforts=[(4, 3.7, .40, 30), (50, 2.2, .30, 0), (92, 3.2, .38, 26), (138, 2.1, .30, 0), (178, 2.7, .36, 0), (206, 3.5, .40, 28), (258, 2.3, .34, 0), (292, 3.1, .36, 24), (335, 2.2, .30, 0)],
                 rayon=1.38, haut=1.15),
    masses=dict(rayon=1.0, plat=.60, ecart=.98, niveaux=(2,), de=.6, monte=.30, z_min=2.75))

BOSQUET = dict(
    titre='Chêne de bosquet', graine=31, leve=0, densite=.95, plein=.80,
    cotes=dict(ondes=((4, .035, .3), (7, .025, 1.0)), vrille=.05),
    tronc=[(0, 0, -.25, .60), (0, 0, .4, .50), (.03, 0, 1.2, .44), (.10, .06, 2.4, .41), (.14, .16, 3.8, .385), (.04, .20, 5.2, .36), (-.04, .10, 6.4, .335), (.08, 0, 7.4, .30), (.34, -.05, 8.3, .25),
           (.62, -.06, 9.1, .20), (.72, .02, 9.9, .15), (.62, .08, 10.7, .105), (.74, .04, 11.5, .06)],
    branches=[
        # la lumière vient de droite : longues branches de ce côté, courtes et hautes de l'autre
        B('A', z=6.7, az=6, long=4.6, r=.21, el=(46, 34, 28, 40), coude=20, pas=.8, fils=5, ratio=.46, de=.36, petits=1),
        B('B', z=7.3, az=305, long=3.1, r=.17, el=(48, 38, 34, 44), coude=20, pas=.8, fils=4, ratio=.46, de=.36, petits=1),
        B('C', z=7.7, az=70, long=3.0, r=.16, el=(50, 38, 34, 44), coude=20, pas=.8, fils=4, ratio=.46, de=.36, petits=1),
        B('D', z=8.3, az=182, long=2.3, r=.14, el=(56, 46, 50), coude=20, pas=.7, fils=4, ratio=.5, de=.36),
        B('E', z=8.8, az=350, long=3.4, r=.14, el=(52, 42, 46), coude=20, pas=.7, fils=4, ratio=.5, de=.36),
        B('F', z=9.3, az=240, long=1.9, r=.11, el=(56, 48, 54), coude=20, pas=.6, fils=3, ratio=.5, de=.36),
        B('G', z=9.7, az=95, long=1.9, r=.10, el=(56, 48, 54), coude=20, pas=.6, fils=3, ratio=.5, de=.36),
        B('H', z=10.4, az=20, long=1.6, r=.075, el=(58, 50, 60), coude=20, pas=.6, fils=2, ratio=.5, de=.4),
        # un seul étage bas, maigre, et des moignons : les branches de l'ombre sont mortes
        B('I', z=5.2, az=214, long=1.5, r=.07, el=(30, 24, 40), coude=22, pas=.5, fils=2, ratio=.5, de=.5),
        B('x1', z=4.4, az=4, long=1.5, r=.12, el=(34, 4, 26), coude=26, pas=.4, mort=True, bout=.35),
        B('x2', z=3.3, az=186, long=.75, r=.16, el=(30, 20), coude=8, mort=True, bout=.72),
        B('x3', z=6.0, az=172, long=2.0, r=.11, el=(28, 0, 24), coude=26, pas=.45, fils=2, ratio=.4, mort=True, bout=.22)],
    racines=dict(contreforts=[(15, 1.25, .20, 0), (75, 1.05, .16, 0), (130, 1.2, .18, 22), (192, 1.3, .20, 0), (250, 1.1, .17, 0), (308, 1.2, .18, 20)], rayon=.52, haut=.95),
    masses=dict(rayon=.80, plat=.70, ecart=.98, niveaux=(1, 2), de=.66, monte=.26, z_min=4.9))

VETERAN = dict(
    titre='Vétéran tourmenté', graine=47, leve=0, densite=1.25, plein=.84,
    cotes=dict(ondes=((4, .13, .4), (7, .085, 1.7), (11, .045, .5)), vrille=.80), loupes=[(1.00, -.40, 2.75, .34), (-1.05, -.45, 1.9, .30)],
    # tronc creux : une fente ouverte au ras du sol, étroite en haut, aux bords irréguliers
    creux=[((.22, -1.28, .35), (.46, .95, .80), 6), ((.08, -1.22, 1.15), (.27, .80, .85), 14), ((-.10, -1.12, 1.95), (.13, .62, .60), 20), ((.52, -1.25, .15), (.22, .60, .42), -18)],
    tronc=[(0, 0, -.25, 1.48), (0, 0, .4, 1.28), (-.14, .02, 1.1, 1.12), (-.12, .05, 1.9, 1.02), (.18, .04, 2.7, .96), (.46, -.04, 3.5, .86), (.44, -.12, 4.3, .72), (.08, -.08, 5.1, .58),
           (-.28, .05, 5.8, .46), (-.24, .12, 6.4, .36)],
    branches=[
        # cime morte : deux andouillers nus au-dessus du feuillage
        B('x1', z=6.2, az=165, long=5.9, r=.38, el=(62, 88, 60, 82), coude=26, pas=.75, fils=5, ratio=.36, angle=54, de=.30, a=.84, mort=True, bout=.18, force=.9),
        B('x2', z=5.7, az=350, long=5.4, r=.32, el=(52, 80, 58, 78), coude=26, pas=.75, fils=4, ratio=.36, angle=54, de=.36, a=.84, mort=True, bout=.18, force=.9),
        # la grosse branche cassée, côté gauche, laissée nue
        B('x3', z=3.2, az=192, long=2.5, r=.54, el=(26, 30, 6), coude=14, pas=.8, mort=True, bout=.62, force=1),
        *[B(f'x3{i}', sur='x3', t=.93, az=a, long=l, r=.2, el=(e, e + 6), coude=6, mort=True, bout=.08) for i, (a, l, e) in enumerate([(186, .95, 22), (214, .62, 2), (168, .7, 34), (196, .8, -14)])],
        # ce qui vit encore : un long bras à droite, un bras coudé à gauche au-dessus de la casse, un derrière, un devant
        B('A', z=3.9, az=-6, long=7.2, r=.44, el=(20, 46, 14, -20, -6, 30, 14, 40), coude=30, pas=.9, fils=6, ratio=.38, de=.46, petits=2, force=.95),
        B('B', z=4.9, az=170, long=6.0, r=.36, el=(44, 66, 16, -8, 30, 44), coude=30, pas=.85, fils=5, ratio=.42, de=.50, petits=1, force=.95),
        B('C', z=4.5, az=72, long=4.9, r=.33, el=(40, 50, 8, 34), coude=28, pas=.85, fils=4, ratio=.42, de=.50, petits=1),
        B('D', z=4.4, az=286, long=4.2, r=.29, el=(30, 54, 12, 36), coude=28, pas=.85, fils=4, ratio=.42, de=.55, petits=1),
        B('E', z=4.9, az=34, long=3.6, r=.24, el=(34, 40, 18), coude=26, pas=.75, fils=3, ratio=.44, de=.55, petits=1)],
    racines=dict(contreforts=[(352, 3.4, .38, 28), (44, 2.0, .30, 0), (92, 2.9, .36, 24), (146, 1.9, .28, 0), (184, 2.4, .34, 0), (218, 3.2, .40, 26), (318, 2.5, .34, 20)], rayon=1.18, haut=1.25),
    masses=dict(rayon=1.0, plat=.62, ecart=.95, niveaux=(2,), de=.7, monte=.28, z_min=3.0))

PORTS = {'jeune': JEUNE, 'etale': ETALE, 'bosquet': BOSQUET, 'veteran': VETERAN}
