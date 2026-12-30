"""Chênes tirés au sort : une graine, un arbre, toujours le même. Le hasard choisit, des règles de sculpteur tiennent l'ensemble.

1. Un seul geste : le tronc suit une ligne en S qui tourne dans l'espace, ample en bas, calme en haut, et revient au-dessus du pied.
2. Un contrepoids : la branche la plus longue part à l'extérieur de la première courbe ; les autres l'équilibrent.
   Six élans se mélangent dans des proportions tirées au sort : la danse (S), le vent, l'arche, la spirale, l'étreinte (plusieurs
   troncs) et l'étendue (bas et large). Aucun arbre n'est d'un type : chacun est un dosage.
3. Des vides : le feuillage tient en nuages aplatis, séparés, qui laissent voir la ligne du bois.
"""
import math
import numpy as np


def tire(graine):
    g = np.random.default_rng(1000 + graine)
    u, oui = g.uniform, lambda p: g.random() < p
    danse, vent, arche, spirale, etreinte, etendue = g.dirichlet([.45] * 6)
    H = u(9.0, 12.4) * (1 - .20 * etendue)
    gros = u(.42, 1.0) * (1 + .45 * etendue)
    # 1. la ligne du tronc
    sens, cap = g.choice([-1, 1]), g.choice([0, math.pi]) + u(-.4, .4)
    ample, tours, a0, pousse = u(.5, 1.5) + .9 * danse + .5 * spirale, (u(.45, .95) + 1.1 * spirale) * sens, cap + math.pi * (danse > .4), u(-.6, .6) + 2.6 * vent + 4.2 * arche
    t = np.linspace(0, 1, 15)
    env = np.sin(np.pi * np.clip(t, 0, 1) ** .72) ** 1.1 * (1 - .45 * t)
    an = a0 + 2 * math.pi * tours * t
    ht = H * u(.70, .90) * (1 - .25 * etendue)
    z = ht * (t ** .94 - arche * .55 * np.clip(t - .55, 0, 1) ** 1.6 / .45 ** 1.6 * .45)
    pied = np.clip(z / 1.5, 0, 1) ** 2 * (3 - 2 * np.clip(z / 1.5, 0, 1))  # le tronc sort droit de ses racines, puis part
    x = (ample * env * np.cos(an) + math.cos(cap) * pousse * t ** 1.5) * pied
    y = (ample * env * np.sin(an) * .85 + math.sin(cap) * pousse * t ** 1.5) * pied
    ray = gros * ((1 - t) ** u(.75, 1.05) * .90 + .10) * (1 + .34 * np.exp(-z / .45))
    tronc = [(0, 0, -.25, ray[0] * 1.08)] + [tuple(map(float, q)) for q in zip(x, y, z, ray)]
    # 2. les maîtresses
    bas, n = u(.26, .52) - .10 * etendue, int(g.integers(5, 10))
    port = min(1, u(0, .8) + etendue)  # 0 : parasol haut ; 1 : large du bas
    ouvert, ploie, biais, az_biais = u(3.0, 5.0) + 2.4 * etendue, u(-6, 26), u(0, .4) + .6 * vent, cap if vent > .2 else u(0, 2 * math.pi)
    branches, az = [], None
    for i in range(n):
        f = bas + (.97 - bas) * (i / (n - 1)) ** .80
        k = f * 14
        cx, cy = np.interp(k, range(15), x), np.interp(k, range(15), y)
        dehors = math.atan2(cy - np.interp(max(0, k - 3), range(15), y) * .5, cx - np.interp(max(0, k - 3), range(15), x) * .5 + 1e-6)
        az = dehors if i == 0 else az + math.radians(137.5 + u(-22, 22))
        if vent > .15:  # le vent couche les branches d'un côté
            az = az + .75 * vent * math.atan2(math.sin(cap - az), math.cos(cap - az))
        q = (f - bas) / (1 - bas)
        long = ouvert * ((1 - port) * (.62 + .50 * math.sin(math.pi * min(1, q * .9 + .12))) + port * (1.12 - .72 * q)) * u(.80, 1.18) * (1 + biais * math.cos(az - az_biais))
        long *= 1.18 if i == 0 else 1
        leve = 22 + 38 * q
        r = min(np.interp(k, range(15), ray) * u(.50, .72), .11 * long)
        branches.append(dict(nom='ABCDEFGHIJKLM'[i], t=float(f), az=math.degrees(az) % 360, long=float(long), r=float(r), el=(leve + u(6, 20), leve * .55 - ploie * .4, leve * .25 - ploie, u(4, 18), u(22, 46)),
                             coude=u(13, 21), pas=u(.9, 1.4), doux=.16, fils=int(np.clip(round(long * 1.25), 3, 7)), ratio=u(.36, .46), angle=u(44, 58), de=u(.34, .48), petits=1 if long > 2.6 else 0, force=.9))
    # second tronc qui répond au premier, bois mort sculptural
    for j in range(int(oui(.2)) + int(etreinte > .22) + int(etreinte > .5)):
        f = u(.06, .22)
        branches.insert(j, dict(nom=f'T{j}', t=float(f), az=math.degrees(cap + math.pi + j * 2.3) + u(-30, 30), long=float(H * u(.55, .80)), r=float(np.interp(f * 14, range(15), ray) * u(.60, .82)),
                                el=(u(28, 50), u(52, 74), u(64, 88), u(44, 70)), coude=u(14, 24), pas=u(1.4, 2.0), doux=.28, fils=7, ratio=u(.32, .42), angle=54, de=.45, petits=1, force=.75))
    if oui(.22):
        branches.append(dict(nom='x', t=float(u(.55, .8)), az=u(0, 360), long=u(2.2, 3.6), r=gros * .24, el=(50, 78, 62, 84), coude=18, pas=.9, doux=.12, fils=3, ratio=.36, de=.4, a=.85, mort=True, bout=.16))
    # 3. racines inégales, vrille, nuages
    nr, a, pieds = int(g.integers(5, 9)), u(0, 360), []
    for i in range(nr):
        pieds.append((a % 360, float(gros * 1.15 + u(.45, 1.9) * (.55 + gros * .6)), float(gros * u(.24, .36)), float(u(18, 30)) if oui(.4) else 0))
        a += 360 / nr * u(.75, 1.25)
    return dict(
        titre=f'Tirage {graine}', graine=graine, leve=0, densite=1.05, plein=.84, doux=.10, nuage_partout=True, coude_fils=u(16, 24),
        cotes=dict(ondes=((int(g.integers(3, 6)), u(.04, .11), u(0, 6)), (int(g.integers(6, 10)), u(.03, .07), u(0, 6))), vrille=u(.15, .75) * float(np.sign(tours))),
        loupes=[], creux=[], tronc=tronc, branches=branches, racines=dict(contreforts=pieds, rayon=gros * 1.12, haut=float(u(.7, 1.0) * (.55 + gros))),
        masses=dict(rayon=u(.82, 1.18), plat=u(.42, .60), ecart=u(.98, 1.22), niveaux=(2,), de=.68, monte=.30, z_min=2.9))
