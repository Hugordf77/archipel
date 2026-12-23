"""Pièce témoin du sous-bois : carré de 3 × 3 m (docs/foret-sapins/PROMPT.md, étape 1). Litière de vraies aiguilles, coussins de
mousse feuille à feuille, une fougère, des racines fondues dans un pied de sapin, trois cèpes d'âges différents.

Usage (sousbois.sh) : blender --background --factory-startup --python temoin.py -- <dossier> <vue,vue…> <échantillons> <taille %>
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *

dossier, vues, ech, pct = sys.argv[sys.argv.index('--') + 1:][:4]
dossier, vues, ech, pct = os.path.abspath(dossier), vues.split(','), int(ech), int(pct)

# ------------------------------------------------------------------------------------------------ pied de sapin et racines
zt = float(X.sol(*X.TRONC)) - .10
place = np.array([X.TRONC[0], X.TRONC[1], zt])


def fut(z, na):
    S = R.tronc(z, na); nz = len(z)
    i = np.arange(nz - 1)[:, None] * na; c = np.arange(na)[None]
    Q = np.stack([i + c, i + (c + 1) % na, i + na + (c + 1) % na, i + na + c], 2).reshape(-1, 4)
    k = nz * na
    T = np.concatenate([[(k, (j + 1) % na, j) for j in range(na)], [(k + 1, k - na + j, k - na + (j + 1) % na) for j in range(na)]])
    return dict(S=np.concatenate([S.reshape(-1, 3), S[0].mean(0)[None], S[-1].mean(0)[None]]) + place, Q=Q, T=T)


RACINES = [
    ([(-.66, 1.00, .10), (-.30, .58, .055), (.06, .10, .040), (.40, -.18, .034), (.86, -.24, .006), (1.30, -.02, -.06)], .088, .022),
    ([(.00, .16, .030), (.09, -.18, .024), (-.03, -.60, .012), (-.16, -1.02, -.05)], .046, .013),
    ([(-1.00, .92, .08), (-1.34, .50, .045), (-1.52, .02, .018), (-1.95, -.32, -.06)], .074, .020),
    ([(-.62, 1.25, .08), (-.10, 1.30, .04), (.45, 1.52, .010), (.95, 1.50, -.06)], .070, .020),
]
l = [fut(np.linspace(-.30, 1.55, 170), 110)] + [X.racine(*r)[0] for r in RACINES]
o = objet('SB_racines', X.joindre(l), ECO)
m = o.modifiers.new('fondre', 'REMESH'); m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', .0075, True
m = o.modifiers.new('user', 'SMOOTH'); m.factor, m.iterations = .5, 5
m = o.modifiers.new('fin', 'SUBSURF'); m.levels = m.render_levels = 1
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
if not len(me.materials):
    me.materials.append(ECO)
VR = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', VR); VR = VR.reshape(-1, 3)
NR = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('normal', NR); NR = NR.reshape(-1, 3)
dT = np.hypot(VR[:, 0] - X.TRONC[0], VR[:, 1] - X.TRONC[1])
me.attributes.new('racine', 'FLOAT', 'POINT').data.foreach_set('value', (fond(.36, .62, dT) * fond(.55, .25, VR[:, 2])).astype(F))
objet('SB_fut', fut(np.linspace(1.50, 9., 900), 200), ECO)
dit('racines', len(VR), 'sommets')

# ------------------------------------------------------------------------------------------------ sol et mousse
x, y, Q = X.grille(45., 760, 5.2)
ep, pr = X.mousse(x, y)
objet('SB_sol', dict(S=np.stack([x, y, X.sol(x, y) + ep - .004], 1), Q=Q, mousse=pr), HUM)

mods = [objet(f'SB_pousse_{k:02d}', X.pousse_mousse(g, g.uniform(.016, .023)), MOU, False) for k in range(9)]
P, N, E, T = [], [], [], []
for cx, cy, rx, ry, h in X.COUSSINS:
    n = int(rx * ry * 5 * 36000)
    x, y = cx + g.uniform(-1.25, 1.25, n) * rx, cy + g.uniform(-1.25, 1.25, n) * ry
    e, p = X.mousse(x, y)
    k = g.random(n) < p
    x, y, e, p = x[k], y[k], e[k], p[k]
    P.append(np.stack([x, y, X.sol(x, y) + e - .006], 1)); N.append(X.normales(x, y))
    b = np.sqrt(X.bosses(x, y, .135, int(cx * 100) % 97))
    E.append((.72 + .42 * b) * g.uniform(.8, 1.2, len(x)) * (.7 + .3 * p)); T.append(np.clip(.15 + .55 * b + .35 * X.bruit(x, y, .22, 61, 2) + g.normal(0, .14, len(x)), 0, 1))
# manchons de mousse sur les racines : flancs et départs, jamais sur le dos usé
q = X.bruit(VR[:, 0], VR[:, 1], .24, 71, 3)
masque = fond(-.02, .28, q) * fond(.02, .45, NR[:, 2]) * fond(.62, .30, VR[:, 2]) * (VR[:, 2] > X.terrain(VR[:, 0], VR[:, 1]) - .004)
k = np.flatnonzero(g.random(len(VR)) < masque * .42)
P.append(VR[k] - NR[k] * .003); N.append(uni(NR[k] + [0, 0, .5])); E.append(g.uniform(.55, .95, len(k))); T.append(np.clip(.35 + .4 * q[k] + g.normal(0, .15, len(k)), 0, 1))
P, N, E, T = (np.concatenate(v) for v in (P, N, E, T))
semer('SB_mousse', mods, P, N, E, T, .28)
dit('mousse', len(P), 'pousses')

# ------------------------------------------------------------------------------------------------ cèpes : place, puis litière autour
CEPES = [(.36, -.62, dict(H=.112, R=.070, bulbe=.030, col=.021, age=.75)), (.49, -.545, dict(H=.074, R=.037, bulbe=.031, col=.024, age=.1)), (.245, -.72, dict(H=.050, R=.024, bulbe=.022, col=.017, age=0.))]
for k, (cx, cy, d) in enumerate(CEPES):
    ch, pd = X.cepe(np.random.default_rng(40 + k), **d)
    for nom, f, mat in (('chapeau', ch, CHA), ('pied', pd, PIE)):
        o = objet(f'SB_cepe_{nom}_{k}', f, mat); o.location = (cx, cy, float(X.terrain(cx, cy)) - .004); o.rotation_euler[2] = 2.1 * k
        if nom == 'chapeau':
            j = np.flatnonzero((f['ray'] < .82) & (f['dessous'] == 0)); j = g.choice(j, (6, 2, 2)[k])
            c_, s_ = math.cos(2.1 * k), math.sin(2.1 * k)
            SUR = globals().setdefault('SUR', []); SUR.append(f['S'][j] @ np.array([[c_, s_, 0], [-s_, c_, 0], [0, 0, 1]]) + np.array(o.location))

# ------------------------------------------------------------------------------------------------ litière
pel = [objet(f'SB_pelote_{k:02d}', X.pelote(g, 90, .05, .007), AIG, False) for k in range(14)]
rares = [objet(f'SB_rares_{k:02d}', X.pelote(g, 7, .05, .0022), AIG, False) for k in range(10)]


def couche(n, demi, trou=0., e0=1.):
    x, y = g.uniform(-demi, demi, n), g.uniform(-demi, demi, n)
    if trou:
        k = np.maximum(np.abs(x), np.abs(y)) > trou; x, y = x[k], y[k]
    e, p = X.mousse(x, y)
    dens = .30 + .70 * fond(-.42, .02, X.bruit(x, y, .42, 81, 3))  # la pluie laisse des plaques d'humus
    k = g.random(len(x)) < dens * (1 - .97 * p)
    for cx, cy, _ in CEPES:
        k &= np.hypot(x - cx, y - cy) > .034
    x, y = x[k], y[k]
    tas = np.maximum(X.bruit(x, y, .13, 83, 2), 0) * .008
    return np.stack([x, y, X.terrain(x, y) + g.uniform(-.002, .006, len(x)) + tas], 1), X.normales(x, y), e0 * g.uniform(.85, 1.15, len(x)), np.clip(.5 + .5 * X.bruit(x, y, .5, 85, 2) + g.normal(0, .2, len(x)), 0, 1)


for nom, l in (('SB_litiere', couche(34000, 2.2)), ('SB_litiere_large', couche(34000, 4.6, 2.2, 1.5)), ('SB_litiere_loin', couche(11000, 9., 4.6, 3.))):
    semer(nom, pel, *l, .06)
    dit(nom, len(l[0]), 'poignées')
# aiguilles isolées sur la mousse et le dos des racines
x, y = g.uniform(-1.7, 1.7, 5200), g.uniform(-1.6, 1.6, 5200)
k = X.mousse(x, y)[1] > .5; k &= g.random(len(k)) < .75
x, y = x[k], y[k]
P, N = np.stack([x, y, X.terrain(x, y) + .017], 1), X.normales(x, y)
k = np.flatnonzero((NR[:, 2] > .72) & (VR[:, 2] < .45) & (g.random(len(VR)) < .012))
P, N = np.concatenate([P, VR[k] + NR[k] * .002]), np.concatenate([N, NR[k]])
semer('SB_aiguilles_isolees', rares, P, N, g.uniform(.8, 1.1, len(P)), g.random(len(P)), .10)
SUR = np.concatenate(SUR)
semer('SB_aiguilles_chapeaux', [objet(f'SB_une_{k}', X.pelote(g, 1, .001, .0009), AIG, False) for k in range(5)], SUR, np.tile([0, 0, 1.], (len(SUR), 1)), 1., g.random(len(SUR)), .1)
# débris : brindilles, écailles, bouts de rameaux
deb = [objet(f'SB_debris_{k:02d}', X.brindille(g, g.uniform(.03, .09), g.uniform(.0008, .0016), int(g.integers(0, 3))), BOI, False) for k in range(12)]
for k in range(3):
    f = X.ecaille(); f['S'] = f['S'] * (.62, .55, .8)[k]; deb.append(objet(f'SB_debris_e{k}', f, ECA, False))
P, N, E, T = couche(6000, 2.6)
E = E * g.uniform(.5, 1.7, len(E)); P[:, 2] += .006
semer('SB_debris', deb, P, N, E, T, .22)
for k, (cx, cy, L, r, a) in enumerate(((-.30, -.98, .62, .0065, .5), (.98, .02, .46, .0050, 2.2), (-1.35, -.20, .75, .0080, 1.2), (.62, -1.22, .38, .0045, -.4), (-.95, -1.25, .30, .004, 2.9))):
    d = X.brindille(g, L, r, 4); c, s = math.cos(a), math.sin(a)
    S = d['S'] @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + [cx, cy, 0]
    S[:, 2] += X.terrain(S[:, 0], S[:, 1]) * .7 + float(X.terrain(cx, cy)) * .3 + .010
    objet(f'SB_branche_{k}', dict(d, S=S), BOI)
S, Tc, age = R.cone(.125, .019, 110)
CO = objet('SB_cone', dict(S=S, T=Tc, s=age), ECA)
CO.location, CO.rotation_euler = (-.02, -.86, float(X.terrain(-.02, -.86)) + .024), (1.50, .2, 1.1)
for k, (cx, cy) in enumerate(((.78, -1.02), (-1.02, -.98), (1.52, -.86), (.52, .10), (-1.75, -1.1), (1.9, .1), (-.35, -1.55), (1.15, 1.6))):
    q = CO.copy(); q.location = (cx, cy, float(X.terrain(cx, cy)) + .020); q.rotation_euler = (1.45 + .1 * (k % 3), .3 * k, 2.3 * k); q.scale = (.8 + .07 * (k % 5),) * 3; sc.collection.objects.link(q)

# ------------------------------------------------------------------------------------------------ fougère
FX, FY = .98, .74


def touffe(nom, graine, x, y, L0=.84, n=14):
    r = np.random.default_rng(graine)
    ti, fo, po = [], [], []
    for k in range(n):
        jeune = k % 3 == 0
        t, f = X.fronde(r, 6.283 * k / n * 1.0 + r.normal(0, .16), L0 * r.uniform(.72, 1.06) * (.82 if jeune else 1), r.uniform(70, 82) if jeune else r.uniform(56, 70), r.uniform(58, 74) if jeune else r.uniform(74, 98), 1. if k == 4 else float(r.random() < .3) * .25)
        ti.append(t); fo.append(f)
        l = np.linspace(0, .16, 14)[:, None] * uni(f['S'].mean(0) * [.5, .5, 1])
        po.append(X.poils(r, l + uni(f['S'].mean(0) * [1, 1, 0]) * .016, np.full(14, .0036), 60, .009))
    objs = [objet(nom + '_tiges', X.joindre(ti), TIG), objet(nom + '_folioles', X.joindre(fo), FOU)]
    cr = [X.crosse(r, a, h) for a, h in ((.4, .15), (2.6, .11), (4.4, .085))]
    objs.append(objet(nom + '_crosses', X.joindre([c[0] for c in cr]), CRO))
    objs.append(objet(nom + '_poils', X.joindre(po + [X.poils(r, c[1], c[2], 420, .006) for c in cr]), POI))
    for o in objs:
        o.location = (x, y, float(X.sol(x, y)) - .012)
    return objs


pied = touffe('SB_fougere', 5, FX, FY)
dit('fougère', sum(len(o.data.polygons) for o in pied), 'faces')
# décor de fond, hors du carré : la même fougère, tournée, et des fûts
for k, (x, y, a, e) in enumerate(((-2.7, 2.6, 1., .95), (3.1, 2.9, 2.2, 1.1), (1.2, 4.2, 4., .9), (-1.2, 4.6, 5.1, 1.05), (4.6, 4.8, .5, 1.), (-4.4, 4.2, 3., 1.1))):
    for o in pied:
        q = o.copy(); q.location = (x, y, float(X.sol(x, y)) - .012); q.rotation_euler[2] = a; q.scale = (e, e, e); sc.collection.objects.link(q)
F2 = objet('SB_fut_loin', fut(np.linspace(-.2, 13., 900), 120), ECO)
F2.location = (2.9 + .8, 5.4 - 1.12, -.1)
for k, (x, y, e) in enumerate(((-3.4, 4.6, 1.1), (.9, 7.2, .9), (5.6, 6.6, 1.2), (-6.2, 7.4, 1.), (-1.6, 8.4, 1.15), (3.4, 8.8, .8), (-4.4, 8.8, .75), (7.6, 4., 1.))):
    q = F2.copy(); q.scale = (e, e, 1); q.rotation_euler[2] = 1.3 * k
    c, s = math.cos(1.3 * k) * e, math.sin(1.3 * k) * e
    q.location = (x - (c * X.TRONC[0] - s * X.TRONC[1]), y - (s * X.TRONC[0] + c * X.TRONC[1]), -.1); sc.collection.objects.link(q)

r_ = np.random.default_rng(77)
for k in range(75):
    x, y, e = r_.uniform(-19, 19), r_.uniform(9.5, 34), r_.uniform(.7, 1.3)
    q = F2.copy(); q.scale = (e, e, 1.5); q.rotation_euler[2] = k
    c, s = math.cos(k) * e, math.sin(k) * e
    q.location = (x - (c * X.TRONC[0] - s * X.TRONC[1]), y - (s * X.TRONC[0] + c * X.TRONC[1]), -.15); sc.collection.objects.link(q)

eclairer((((.36, -.60), .75, .15), ((.95, .75), .8, .2), ((-.55, .05), .8, .2)))  # percées voulues : cèpes, fougère, mousse
VUES = {  # position, point visé, focale, ouverture, image
    'pres': ((.02, -1.14, .27), (.36, -.60, .055), 38, 9., (1300, 1000)),
    'enfant': ((.20, -2.40, 1.20), (.08, .16, .12), 33, 0, (1300, 1000)),
    'jeu': ((1.2, -8., 2.4), (.05, .5, .75), 48, 0, (1300, 1000)),
}
moteur(ech, pct)
rendre(VUES, vues, dossier, 'temoin')
