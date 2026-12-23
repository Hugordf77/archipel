"""Navire médiéval : feuille de matières partagée, 2048 x 2048 pour 4,5 m (graines fixes, aucune photo).
Fil du bois le long de u. Bandes, de haut en bas : 10 bordés, 2 ceintures, 3 moulures claires, 1 cordage ; puis des carrés : fer, bronze,
bois de bout, vitre, vitre de lanterne, noir, cordage, étoupe. Écrit couleur.png, normale.png (OpenGL), orm.png (R creux, G rugosité, B métal).
    blender --background --python atlas.py -- <travaux>
Utilisable aussi comme module : BANDES, CASES, bande(), case() donnent les coordonnées de texture.
"""
import sys

import numpy as np

N, M = 2048, 4.5
PX = N / M
_h = [122] * 10 + [136] * 2 + [96] * 3 + [60]
_y = np.r_[0, np.cumsum(_h)]
BANDES = {'borde': range(0, 10), 'ceinture': range(10, 12), 'clair': range(12, 15), 'filin': range(15, 16)}
NOMS = ['fer', 'bronze', 'bout', 'vitre', 'lanterne', 'noir', 'corde', 'etoupe']
C0, CH = int(_y[-1]), N - int(_y[-1])


def bande(i, marge=1.5):
    """v bas et v haut de la bande i (repère de Blender, v vers le haut)"""
    return 1 - (_y[i + 1] - marge) / N, 1 - (_y[i] + marge) / N


def case(nom, marge=4):
    """u0, v0, u1, v1 d'un carré"""
    k = NOMS.index(nom)
    return (k * CH + marge) / N, 1 - (N - marge) / N, ((k + 1) * CH - marge) / N, 1 - (C0 + marge) / N


FU, FV = np.meshgrid(np.fft.rfftfreq(N, 1 / PX), np.fft.fftfreq(N, 1 / PX))  # cycles par mètre


def bruit(lu, lv, graine, octaves=4, gain=.55):
    """bruit sans raccord, centré, d'écart type 1 ; lu, lv : tailles des taches (m) le long et en travers du fil"""
    r = np.random.default_rng(graine)
    f = np.fft.rfft2(r.standard_normal((N, N)).astype(np.float32))
    s = 0
    for o in range(octaves):
        a, b = lu / 2 ** o, lv / 2 ** o
        s = s + gain ** o * np.sqrt(a * b) * np.exp(-((FU * a) ** 2 + (FV * b) ** 2) * 2.2)
    s[0, 0] = 0
    x = np.fft.irfft2(f * s, (N, N)).astype(np.float32)
    return x / x.std()


def pas(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)


def mele(k, a, b):
    k = np.asarray(k, np.float32)[..., None]
    return a * (1 - k) + (lin(b) if isinstance(b, str) else b) * k


def flou(a, r):
    fu, fv = FU / PX, FV / PX
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fu ** 2 + fv ** 2)), (N, N)).astype(np.float32)


def fabrique():
    r = np.random.default_rng(77)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    u, v = xx / PX, yy / PX
    num = np.clip(np.searchsorted(_y, yy[:, 0], 'right') - 1, 0, 15)
    # chaque bande prend sa propre part du bruit : le fil ne continue pas d'une planche à l'autre
    dec = r.integers(0, N, 16)

    def B(*a, **k):
        x = bruit(*a, **k)
        for i in range(16):
            x[_y[i]:_y[i + 1]] = np.roll(x[_y[i]:_y[i + 1]], dec[i], 1)
        return x

    # --- bois : cernes, fibres, pores, gerces, nœuds
    onde = B(2.2, .16, 1, 3, .4)
    fib, fin, large = B(.22, .006, 2, 4, .7), B(.05, .0032, 3, 2, .6), B(1.1, .07, 4, 4)
    ph = (v * 26 + onde * 2.1 + B(.5, .05, 5, 2) * .25) % 1
    dur = pas(ph, 0, .55) * pas(ph, 1, .86)
    ger = pas(np.abs(B(1.5, .03, 6, 2)), .04, .0) * pas(B(.8, .09, 7, 2), .5, 1.0)
    ger2 = pas(np.abs(B(.2, .008, 8, 2)), .06, 0) * pas(B(.3, .05, 9, 2), .7, 1.2)
    herm = B(.24, .12, 10, 2)  # facettes d'herminette
    tache = B(.5, .16, 11, 4)
    # distance au bord de la planche, bord un peu ondulé
    haut, bas = _y[num].astype(np.float32)[:, None], _y[num + 1].astype(np.float32)[:, None]
    ond = B(.35, .3, 12, 3) * .0016
    d = np.minimum(yy + .5 - haut, bas - yy - .5) / PX + ond
    larg = (bas - haut) / PX
    y01 = (yy + .5 - haut) / (bas - haut)
    usure = pas(d, .036, .008) * pas(B(.25, .03, 13, 4) + .5, -.5, 1.1)
    joint = pas(d, .0065, .0015)
    h = herm * .8 + dur * .7 + large * .5 + fib * .28 + fin * .1 - ger * 4.5 - ger2 * 1.6 - 7 * pas(d, .016, 0) ** 2 - 5 * joint
    est = lambda n: np.isin(num, list(BANDES[n]))[:, None]
    teintes = ['#76492f', '#835437', '#66402a', '#8d6040', '#6f4730', '#7d4e35', '#735039', '#926544', '#69432d', '#85583c', '#4a413b', '#544a42', '#866341', '#906c48', '#7c5a38', '#9b8158']
    base = np.array([lin(t) for t in teintes])[num][:, None, :] * np.array([.94, 1.05, 1.06], np.float32)
    c = np.repeat(base, N, 1)
    bo, ce, cl = est('borde'), est('ceinture'), est('clair')
    c = c * (1 + .13 * np.clip(tache, -2, 2) + .07 * np.clip(large, -2, 2))[..., None]
    c = c * (.86 + .22 * dur)[..., None]
    c = c * (1 + .115 * np.clip(fib, -2.5, 2.5) + .035 * np.clip(fin, -2, 2))[..., None]
    gris = pas(tache * .75 + fib * .75 + large * .3, .5, 2.3)
    c = mele(gris * (.34 * bo + .4 * ce + .45 * cl), c, '#8d8071')
    c = mele(pas(B(.9, .03, 14, 3), 1.0, 2.0) * .4, c, '#3a2519')  # coulures sombres
    c = mele(np.maximum(ger, ger2 * .7) * .85, c, '#1c120c')
    c = mele(usure * (.62 * bo + .4 * ce + .7 * cl), c, '#c39a6b')
    c = mele(np.where(ce, usure * .35, 0), c, '#8b8079')
    ru = .74 + .05 * np.clip(fib, -2, 2) + .08 * gris - .12 * usure
    me = np.zeros((N, N), np.float32)
    # chevilles de bois : par deux, tous les 0,75 m
    for i in list(BANDES['borde']):
        for k in range(6):
            for q in (.27, .73):
                cu, cv = .07 + .75 * k + r.normal(0, .004), (_y[i] + q * 122) / PX + r.normal(0, .004)
                a, b = int((cu - .04) * PX), int((cv - .04) * PX)
                z = np.s_[max(b, 0):b + 38, max(a, 0):a + 38]
                dd = np.hypot(u[z] - cu, v[z] - cv)
                R = .0155 + r.normal(0, .0008)
                dis = pas(dd, R, R - .003)
                h[z] = h[z] * (1 - dis) + dis * (1.6 + fin[z] * .25) - 3.2 * pas(np.abs(dd - R - .001), .0035, 0)
                c[z] = mele(dis * .75, c[z], '#5b3a25')
                c[z] = mele(pas(np.abs(dd - R - .001), .0045, .001) * .8, c[z], '#21150e')
    c = mele(joint * .93, c, '#150d09')

    # cordage : trois torons en biais, sans fin le long de u et autour
    z = np.s_[_y[15]:_y[16], :]
    b = (yy[z] - _y[15]) / 60
    t = (u[z] * 40 / M + b * 3) % 1
    bo3 = np.sin(np.pi * t)
    fil = np.sin(2 * np.pi * (u[z] * 280 / M - b * 12)) * .5 + .5
    h[z] = bo3 * 4 + fil * .5
    c[z] = mele((1 - bo3) ** 2 * .85, np.broadcast_to(lin('#8f7750'), (*b.shape, 3)) * (.85 + .2 * fil + .05 * np.clip(tache[z], -2, 2))[..., None], '#2e2218')
    ru[z], me[z] = .9, 0

    # --- carrés du bas
    iso, gro, pt = bruit(.05, .05, 20, 5, .65), bruit(.16, .16, 21, 4), bruit(.012, .012, 22, 3)

    def carre(nom):
        k = NOMS.index(nom)
        z = np.s_[C0:N, k * CH:(k + 1) * CH]
        return z, (u[z] - u[z][0, 0]) / (CH / PX), (v[z] - v[z][0, 0]) / (CH / PX)

    plat = lambda z, t: np.broadcast_to(lin(t), (*u[z].shape, 3)).copy()
    # fer forgé, martelé, un peu de rouille
    z, a, b = carre('fer')
    ro = pas(iso[z] + gro[z] * .6, 1.1, 2.6)
    h[z] = gro[z] * .9 + iso[z] * .45 + pt[z] * .12
    c[z] = mele(ro * .55, plat(z, '#3a3633') * (1 + .16 * iso[z])[..., None], '#6b3a20')
    ru[z], me[z] = .52 + .3 * ro + .05 * pt[z], .85 - .8 * ro
    # bronze doré, sombre dans les creux
    z, a, b = carre('bronze')
    cr = pas(iso[z] + gro[z] * .5, .1, -1.5)
    h[z] = gro[z] * .7 + iso[z] * .5
    c[z] = mele(cr * .8, plat(z, '#a87f43') * (1 + .12 * pt[z])[..., None], '#40301c')
    c[z] = mele(pas(gro[z] - iso[z], 1.2, 2.4) * .3, c[z], '#6f7a5a')
    ru[z], me[z] = .4 + .3 * cr, .8 - .4 * cr
    # bois de bout : cernes et rayons
    z, a, b = carre('bout')
    q = np.hypot(a - .45, b - .62) + .02 * gro[z]
    ce2 = pas((q * 17) % 1, 0, .8)
    ray = pas(np.abs(((np.arctan2(b - .62, a - .45) * 6 + .3 * gro[z]) % 1) - .5), .05, 0) * pas(iso[z], -.3, .8)
    h[z] = ce2 * .8 - ray * 4 + pt[z] * .3
    c[z] = mele(ray * .8, plat(z, '#8a6340') * (.72 + .4 * ce2)[..., None], '#21150d')
    ru[z] = .85
    # vitre verte et trouble ; vitre de lanterne chaude ; noir ; étoupe
    z, a, b = carre('vitre')
    h[z] = gro[z] * .5
    c[z] = mele(pas(gro[z] + iso[z] * .2, -1.5, 2.5) * .4, plat(z, '#1f2a28'), '#465650')
    sale = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b))
    c[z] = mele(pas(sale + iso[z] * .012, .1, 0) * .5, c[z], '#5b5140')
    ru[z] = .12 + .25 * pas(sale, .12, 0)
    z, a, b = carre('lanterne')
    h[z] = gro[z] * .4
    sale = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b))
    c[z] = mele(pas(sale + iso[z] * .02, .16, 0) * .7, plat(z, '#f0c27a') * (1 + .06 * gro[z])[..., None], '#7a5426')
    ru[z] = .25
    z, a, b = carre('noir')
    h[z], c[z], ru[z] = 0, lin('#0b0807'), .95
    z, a, b = carre('etoupe')
    h[z] = iso[z] * 1.2
    c[z] = plat(z, '#2a1d14') * (1 + .3 * iso[z])[..., None]
    ru[z] = .95
    # cordage : trois torons en biais, sans raccord dans les deux sens ; a le long, b autour
    z, a, b = carre('corde')
    t = (a * 6 + b * 3) % 1
    bo3 = np.sin(np.pi * t)
    fil = np.sin(2 * np.pi * (a * 30 - b * 24)) * .5 + .5
    h[z] = bo3 * 5 + fil * .6 + pt[z] * .3
    c[z] = mele((1 - bo3) ** 2 * .85, plat(z, '#9b8158') * (.85 + .2 * fil + .08 * pt[z])[..., None], '#33261a')
    ru[z] = .9

    # --- pente, creux
    k = PX / 1000
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    creux = np.ones_like(h)
    for ray, f in ((3, .10), (9, .07)):
        creux -= f * np.clip(flou(h, ray) - h, 0, 6)
    creux = np.clip(creux, .25, 1)
    s = np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055)
    return np.clip(s, 0, 1), n * .5 + .5, np.stack([creux, np.clip(ru, .05, 1), np.clip(me, 0, 1)], -1)


def main(t):
    import bpy
    for nom, a in zip(('couleur', 'normale', 'orm'), fabrique()):
        im = bpy.data.images.new(nom, N, N, alpha=False)
        im.pixels.foreach_set(np.dstack([a[::-1], np.ones((N, N))]).astype(np.float32).ravel())
        im.filepath_raw, im.file_format = f'{t}/{nom}.png', 'PNG'
        im.save()
        print('ATLAS', nom, a.mean((0, 1)).round(3))


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1])
