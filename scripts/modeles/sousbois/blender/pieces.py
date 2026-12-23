"""Sous-bois, famille A : les vingt-huit pièces du sol, à l'échelle, chacune debout à l'origine sur un sol plat (z = 0).

PIECES : nom → fabrique ; chaque fabrique rend ses objets Blender. Un nom, une graine : deux lancements donnent la même pièce.
Usage (sousbois.sh pieces) : blender --background --factory-startup --python pieces.py -- <dossier> <vue,vue…> <échantillons> <taille %>
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *
from mesures import *

plat = lambda x, y: np.zeros(np.shape(x))

def mousse(i):
    nom, l = f'mousse{i}', MOUSSES[i]
    r = gr(nom); gra = 3 * i + 1
    b = [max(abs(c[k]) + c[k + 2] for c in l) * 1.45 for k in (0, 1)]
    n = int(max(b) * 2 / .008); t = np.linspace(-max(b), max(b), n); x, y = np.meshgrid(t, t); x, y = x.ravel(), y.ravel()
    e, p = X.mousse(x, y, l, gra); k = np.arange(n * n).reshape(n, n)
    Q = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4); Q = Q[p[Q].min(1) > .35]
    out = [objet(nom + '_socle', dict(S=np.stack([x, y, e - .006], 1), Q=Q, mousse=p), HUM)]
    global MODS
    if 'MODS' not in globals():
        MODS = [objet(f'SB_pousse_{j:02d}', X.pousse_mousse(np.random.default_rng(j), .015 + .0008 * j), MOU, False) for j in range(9)]
    m = int(4 * b[0] * b[1] * 36000); x, y = r.uniform(-b[0], b[0], m), r.uniform(-b[1], b[1], m)
    e, p = X.mousse(x, y, l, gra); k = r.random(m) < p; x, y, e, p = x[k], y[k], e[k], p[k]
    N = X.normales(x, y, lambda u, v: X.mousse(u, v, l, gra)[0])
    h = fond(0, .06, e)
    out.append(semer(nom + '_pousses', MODS, np.stack([x, y, e - .006], 1), N, (.70 + .42 * h) * r.uniform(.8, 1.2, len(x)) * (.65 + .35 * p), np.clip(.15 + .5 * h + .35 * X.bruit(x, y, .22, 61, 2) + r.normal(0, .14, len(x)), 0, 1), .28))
    return out


def racine(i):
    nom = f'racine{i}'
    o = objet(nom, X.joindre([X.racine(*l, base=plat)[0] for l in RACINES[i]]), ECO)
    m = o.modifiers.new('fondre', 'REMESH'); m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', .0055, True
    m = o.modifiers.new('user', 'SMOOTH'); m.factor, m.iterations = .5, 5
    m = o.modifiers.new('fin', 'SUBSURF'); m.levels = m.render_levels = 1
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
    if not len(me.materials):
        me.materials.append(ECO)
    me.attributes.new('racine', 'FLOAT', 'POINT').data.foreach_set('value', np.ones(len(me.vertices), F))
    return [o]


def fougere(i):
    L, n, fanee = FOUGERES[i]; nom = f'fougere{i}'; r = gr(nom)
    ti, fo, po = [], [], []
    for k in range(n):
        jeune = k % 3 == 0
        age = r.uniform(.75, 1.) if fanee and k % 4 else 1. if k == 4 else float(r.random() < .3) * .25
        t, f = X.fronde(r, 6.283 * k / n + r.normal(0, .16), L * r.uniform(.74, 1.06) * (.82 if jeune else 1), r.uniform(72, 83) if jeune else r.uniform(58, 72), (r.uniform(58, 74) if jeune else r.uniform(74, 98)) + (35 if fanee and k % 4 else 0), age)
        ti.append(t); fo.append(f)
        d = uni(f['S'].mean(0) * [1, 1, 0])
        po.append(X.poils(r, np.linspace(0, .16 * L, 14)[:, None] * uni(f['S'].mean(0) * [.5, .5, 1]) + d * .016, np.full(14, .0036), 60, .009))
    out = [objet(nom + '_tiges', X.joindre(ti), TIG), objet(nom + '_folioles', X.joindre(fo), FOU)]
    if not fanee:
        cr = [X.crosse(r, a, h * L / .8) for a, h in ((.4, .15), (2.6, .11), (4.4, .085))]
        out.append(objet(nom + '_crosses', X.joindre([c[0] for c in cr]), CRO)); po += [X.poils(r, c[1], c[2], 420, .006) for c in cr]
    return out + [objet(nom + '_poils', X.joindre(po), POI)]


def myrtille(i):
    H, n, large = MYRTILLES[i]; nom = f'myrtille{i}'
    t, f, b = X.myrtillier(gr(nom), H, n, large)
    v = t.pop('v')
    return [objet(nom + '_tiges', t, VER), objet(nom + '_feuilles', f, MYR)] + ([objet(nom + '_baies', b, BAI)] if b else [])


def groupe(nom, l, un):
    r, out = gr(nom), []
    for k, (x, y, d) in enumerate(l):
        for o in un(f'{nom}_{k}', r, d):
            o.location = (x, y, -.004); o.rotation_euler[2] = 2.1 * k; out.append(o)
    return out


def _cepe(nom, r, d):
    ch, pd = X.cepe(r, **d); return [objet(nom + '_chapeau', ch, CHA), objet(nom + '_pied', pd, PIE)]


def _girolle(nom, r, d):
    return [objet(nom, X.girolle(r, **d), GIR)]


def _amanite(nom, r, d):
    ch, la, pd, an, fl = X.amanite(r, **d)
    return [objet(nom + s, m, mat) for s, m, mat in (('_chapeau', ch, AMA), ('_lamelles', la, BLA), ('_pied', pd, PIE), ('_anneau', an, BLA), ('_flocons', fl, FLO)) if m]


def cone(nom):
    d = CONES[nom]; o = objet('cone_' + nom, X.cone(gr(nom), **d), ECA)
    o.location[2] = d['R'] * (.95 if nom != 'ronge' else .55); return [o]


def branche(i):
    b, _, a = X.branche(gr(f'branche{i}'), **BRANCHES[i])
    return [objet(f'branche{i}', b, BOI)] + ([objet(f'branche{i}_aiguilles', a, AIG)] if a else [])


PIECES = {**{f'mousse{i}': (lambda i=i: mousse(i)) for i in range(5)}, **{f'racine{i}': (lambda i=i: racine(i)) for i in range(4)},
          **{f'fougere{i}': (lambda i=i: fougere(i)) for i in range(4)}, **{f'myrtille{i}': (lambda i=i: myrtille(i)) for i in range(3)},
          'cepe': lambda: groupe('cepe', CEPES, _cepe), 'girolle': lambda: groupe('girolle', GIROLLES, _girolle), 'amanite': lambda: groupe('amanite', AMANITES, _amanite),
          **{f'cone_{n}': (lambda n=n: cone(n)) for n in CONES}, **{f'branche{i}': (lambda i=i: branche(i)) for i in range(5)}}


def litiere(cx, cy, dx, dy, sauf=()):
    """Tapis d'aiguilles autour des pièces, sans les recouvrir ; sauf : disques (x, y, rayon)."""
    global PEL
    if 'PEL' not in globals():
        PEL = [objet(f'SB_pelote_{k:02d}', X.pelote(np.random.default_rng(100 + k), 90, .05, .007), AIG, False) for k in range(14)]
    n = int(4 * dx * dy * 1400); x, y = cx + g.uniform(-dx, dx, n), cy + g.uniform(-dy, dy, n)
    k = g.random(n) < .3 + .7 * fond(-.42, .02, X.bruit(x, y, .42, 81, 3))
    for a, b, r in sauf:
        k &= np.hypot(x - a, y - b) > r
    x, y = x[k], y[k]
    semer(f'litiere_{cx}_{cy}', PEL, np.stack([x, y, g.uniform(-.003, .004, len(x))], 1), np.tile([0, 0, 1.], (len(x), 1)), g.uniform(.85, 1.15, len(x)), np.clip(.5 + .5 * X.bruit(x, y, .5, 85, 2) + g.normal(0, .2, len(x)), 0, 1), .06)


if __name__ == '__main__':
    dossier, vues, ech, pct = sys.argv[sys.argv.index('--') + 1:][:4]
    dossier, vues = os.path.abspath(dossier), vues.split(',')
    # une planche par vue : [(pièce, x, y, cap)], demi-étendue du tapis, caméra
    PLANCHES = {
        'mousses': ([('mousse0', -.95, -.35, 0), ('mousse1', -.50, -.42, .4), ('mousse2', .15, -.40, .1), ('mousse3', -.72, .25, 0), ('mousse4', .42, .28, 0)], (1.6, 1.2), ((0, -2.0, 1.15), (-.12, .0, 0), 32)),
        'racines': ([('racine0', -1.15, -.85, 0), ('racine1', -1.15, -.35, 0), ('racine2', -1.15, .25, 0), ('racine3', -1.15, 1.05, 0)], (1.9, 1.7), ((-.3, -2.8, 1.5), (-.25, .05, 0), 36)),
        'fougeres': ([('fougere0', -1.45, -.45, 0), ('fougere1', -.45, -.10, 0), ('fougere3', .75, -.35, 0), ('fougere2', .55, 1.35, 0)], (2.6, 2.4), ((-.1, -3.5, 1.45), (-.1, .2, .30), 36)),
        'myrtilles': ([('myrtille0', -.52, -.10, 0), ('myrtille1', -.02, .0, .8), ('myrtille2', .60, .10, 2.)], (1.3, 1.1), ((0, -1.85, .62), (.04, .0, .20), 36)),
        'champignons': ([('cepe', -.30, 0, 0), ('girolle', 0, -.04, .3), ('amanite', .28, .02, 0)], (.7, .6), ((0, -.80, .24), (0, 0, .070), 34)),
        'cones': ([('cone_ferme', -.13, -.02, .5), ('cone_ouvert', .02, .03, -.4), ('cone_ronge', .16, -.02, .9)], (.5, .4), ((0, -.45, .24), (.01, .0, .012), 38)),
        'branches': ([('branche0', -.75, -.60, .2), ('branche1', -.02, -.62, -.2), ('branche2', -.35, -.12, .15), ('branche4', .80, -.35, .3), ('branche3', .10, .50, -.08)], (1.7, 1.3), ((0, -2.05, 1.35), (.02, -.04, 0), 36)),
    }
    VUES = {}
    for k, nom in enumerate(vues):
        pieces, (dx, dy), (pos, vise, foc) = PLANCHES[nom]
        ox = 14. * k
        t = np.linspace(-1, 1, 220); x, y = np.meshgrid(ox + t * dx * 2.4, t * dy * 2.4); i = np.arange(220 * 220).reshape(220, 220)
        objet(f'sol{k}', dict(S=np.stack([x.ravel(), y.ravel(), -.006 + .004 * X.bruit(x.ravel(), y.ravel(), .1, 4, 3)], 1), Q=np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), mousse=np.zeros(220 * 220)), HUM)
        sauf = []
        for p, px, py, cap in pieces:
            c, s = math.cos(cap), math.sin(cap)
            for o in PIECES[p]():
                lx, ly, lz = o.location; o.location = (ox + px + c * lx - s * ly, py + s * lx + c * ly, lz); o.rotation_euler[2] += cap
            if p.startswith('mousse'):
                sauf += [(ox + px + c * q[0] - s * q[1], py + s * q[0] + c * q[1], min(q[2], q[3]) * .9) for q in MOUSSES[int(p[-1])]]
            dit(p)
        litiere(ox, 0, dx, dy, sauf)
        VUES[nom] = ((ox + pos[0], pos[1], pos[2]), (ox + vise[0], vise[1], vise[2]), foc, 0, (1300, 900))
    eclairer(couvert=False)
    bpy.data.lights['Soleil'].energy = 4.2
    moteur(int(ech), int(pct))
    rendre(VUES, vues, dossier, 'pieces')
