"""CHÂTEAU-CITÉ, étape 3 : cuit les deux feuilles d'images du jeu à partir des pièces sculptées du morceau témoin.
  Blender --background --factory-startup --python cite_matieres.py -- <travaux> [échantillons]
Chaque bande ou case est bâtie à plat, vue de face sans perspective, et rendue en une fois : couleur, relief, creux, lueur.
Écrit <travaux>/f0.npz et f1.npz (couleur sRVB, normale +Y, creux, rugosité, métal, lueur)."""
import math
import os
import sys

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cite_temoin as C  # noqa: E402
from cite_plan import BANDES, BORD, CASES, DENS, LARGE, MARGE, PASTILLES, PX  # noqa: E402

M, T = C.M, C.T
rng = C.rng
TRAV = C.DOS
SPP = int(C.ARGS[1]) if len(C.ARGS) > 1 else 32
RUG = dict(pave=.8, pierre=.86, taille=.84, ardoise=.62, tuile=.8, crepi=.92, poutre=.78)
sc, cam = C.E3.scene()
for o in list(bpy.data.objects):
    if o.type == 'LIGHT':
        bpy.data.objects.remove(o)
sc.cycles.samples = SPP
sc.cycles.use_denoising = False
sc.view_settings.view_transform = 'Raw'
sc.world.light_settings.distance = .5
vl = sc.view_layers[0]
vl.use_pass_normal = vl.use_pass_diffuse_color = vl.use_pass_ambient_occlusion = vl.use_pass_emit = vl.use_pass_glossy_color = True
vl.use_pass_combined = True
im = sc.render.image_settings
if hasattr(im, 'media_type'):
    im.media_type = 'MULTI_LAYER_IMAGE'
im.file_format, im.color_depth = 'OPEN_EXR_MULTILAYER', '16'
sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
mats = C.matieres(patine=False)
C.ECLATS = .36  # épaufrures moins profondes que les joints
for nd in bpy.data.materials['CHA_ardoise'].node_tree.nodes:
    if nd.type == 'VALTORGB':
        nd.color_ramp.interpolation = 'LINEAR'  # chaque ardoise sa nuance
sc.render.use_persistent_data = False


def cliche(lot, x0, x1, z0, z1, px, biseau=.014):
    """Rend la pièce vue de face (x vers la droite, z vers le haut) : dictionnaire d'images, ligne 0 en haut."""
    ob = C.E3.objet(sc.collection, 'plat', lot.maillage('plat'), mats, biseau, 2)
    cam.data.type = 'ORTHO'
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.ortho_scale = x1 - x0
    cam.data.clip_start, cam.data.clip_end = .1, 40
    cam.location = ((x0 + x1) / 2, -12, (z0 + z1) / 2)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.resolution_x, sc.render.resolution_y = px
    sc.render.pixel_aspect_y = ((z1 - z0) / px[1]) / ((x1 - x0) / px[0])
    f = os.path.join(TRAV, 'plat.exr')
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ob)
    src, out, k = oiio.ImageInput.open(f), {}, 0
    while src.seek_subimage(k, 0):
        sp = src.spec()
        a = src.read_image(k, 0, 0, sp.nchannels, 'float')
        for i, n in enumerate(sp.channelnames):
            out[n] = a[..., i]
        k += 1
    src.close()
    os.remove(f)

    def passe(cle, c):
        for n, a in out.items():
            q = n.split('.')
            if cle in n.replace(' ', '') and q[-1] in c:
                yield c.index(q[-1]), a
    lire = lambda cle, c: np.stack([a for _, a in sorted(passe(cle, c), key=lambda t: t[0])], -1)
    try:
        coul, nor, occ, emi = lire('DiffuseColor', 'RGB'), lire('Normal', 'XYZ'), lire('AmbientOcclusion', 'RGB')[..., 0], lire('Emission', 'RGB')
    except ValueError:
        print('CITE3 passes trouvées', sorted(out), flush=True)
        raise
    return dict(coul=coul, nor=np.stack([nor[..., 0], nor[..., 2], -nor[..., 1]], -1), occ=np.clip(occ, 0, 1), emi=emi)


def fondre(a, bord, axe):
    """Sans raccord : la pièce se répète exactement, seul le grain change ; le bord est fondu avec son double."""
    n = a.shape[axe] - bord
    corps = np.take(a, range(bord, bord + n), axe)
    avant = np.take(a, range(0, bord), axe)  # ce qui précède = ce qui finit la bande
    t = np.linspace(0, 1, bord)
    t = (t * t * (3 - 2 * t)).reshape([-1 if i == axe else 1 for i in range(a.ndim)])
    fin = np.take(corps, range(n - bord, n), axe) * (1 - t) + avant * t
    return np.concatenate([np.take(corps, range(0, n - bord), axe), fin], axe)


def copies(lot, dx, dz):
    """La pièce et ses voisines, à l'identique."""
    V, Co = np.concatenate(lot.V), np.concatenate(lot.C)
    F = (np.concatenate(lot.tailles), np.concatenate(lot.boucles))
    ma = np.concatenate(lot.mats)
    out = T.Lot()
    for i in dx:
        for k in dz:
            out.ajoute(V + (i[0], 0, k), F, ma, Co)
    return out


def inegal(lot, e):
    """Chaque pierre un peu en avant, en retrait ou de travers : le relief n'est plus une grille."""
    for v in lot.V:
        v = np.asarray(v)
        c = v.mean(0)
        v[:, 1] += rng.normal(0, e) + (v[:, 0] - c[0]) * rng.normal(0, e * 1.6) + (v[:, 2] - c[2]) * rng.normal(0, e * 2.5)


def bande(nom, h):
    lot, fond = T.Lot(), T.Lot()
    L = LARGE
    if nom == 'pierre':
        hs = np.array([.36, .30, .40, .33, .38, .29, .36, .34, .24])
        hs *= h / hs.sum()
        z = 0
        for e in hs:
            o = rng.uniform(0, 1.0)
            C.mur(lot, o, o + L, z, z + e, h=(e, e), lg=(.42, 1.3), humide=-99)
            z += e
        inegal(lot, .012)
        C.plein(fond, -2, L + 2, 0, .1, -2, h + 2)
    elif nom == 'pave':
        z = 0
        for e in np.array([.23, .2, .235, .21]):
            o = rng.uniform(0, .3)
            C.mur(lot, o, o + L, z, z + e, h=(e, e), lg=(.2, .42), humide=-99)
            z += e
        inegal(lot, .024)
        C.plein(fond, -2, L + 2, .02, .1, -2, h + 2)
    elif nom == 'taille':
        o = .3
        C.mur(lot, o, o + L, 0, h, h=(h, h), lg=(.7, 1.15), humide=-99)
        C.plein(fond, -2, L + 2, 0, .1, -2, h + 2)
    elif nom in ('ardoise', 'tuile'):
        tu = nom == 'tuile'
        n, larg = (40, .2) if tu else (28, L / 28)
        r_, lon = (8, .34) if tu else (6, .44)
        pu = h / r_
        bout = [(-.5, .3), (-.38, .1), (-.15, 0), (.15, 0), (.38, .1), (.5, .3), (.5, 1), (-.5, 1)] if tu else [(-.5, .08), (-.4, 0), (.4, 0), (.5, .08), (.5, 1), (-.5, 1)]
        for r in range(r_):
            for i in range(n):
                x, w, rot = (i + .5 * (r % 2)) * larg, larg * rng.uniform(.93, .98), rng.normal(0, .02)
                dz, lv, t = rng.normal(0, .008), rng.uniform(0, .008), rng.beta(2, 2)
                q = [(x + u * w + rot * (v - .5) * lon, -(.012 + .055 * (1 - v) + lv + ep), r * pu + dz + v * lon) for ep in (.018, 0) for u, v in bout]
                k = len(bout)
                F = [list(range(k)), [2 * k - 1 - j for j in range(k)]] + [[(j + 1) % k, j, k + j, k + (j + 1) % k] for j in range(k)]
                lot.ajoute(q, ([len(f) for f in F], sum(F, [])), C.TU if tu else C.A, (0, 0, t, 1))
        C.plein(fond, -2, L + 2, 0, .1, -2, h + 2, mat=C.PO, c=(0, 0, 0, 1))
    elif nom == 'crepi':
        C.plein(fond, -2, L + 2, 0, .1, -2, h + 2, mat=C.CR, c=(0, 0, .5, 1))
    elif nom == 'poutre':
        x = .2
        for l in (2.6, 3.1, 2.3):
            C.bloc(lot, [(x + .004, -.05, .004), (x + l - .004, -.05, .004), (x + l - .004, -.05, h - .004), (x + .004, -.05, h - .004)],
                   [(x + .004, .05, .004), (x + l - .004, .05, .004), (x + l - .004, .05, h - .004), (x + .004, .05, h - .004)], C.PO, casse=2)
            x += l
        C.plein(fond, -2, L + 2, .04, .1, -2, h + 2, mat=C.PO, c=(0, 0, 0, 1))
    if lot.V:
        lot = copies(lot, [(-L,), (0,), (L,)], (-h, 0, h))
    tout = C.E3.fusion_lots(lot, fond) if lot.V else fond
    b, bz = 1.0, min(.4, h * .5)
    pb, pz = round(b * DENS), round(bz * DENS)
    im = cliche(tout, -b, L, 0, h + bz, (PX + pb, round(h * DENS) + pz))
    out = {}
    for k, a in im.items():
        a = fondre(a, pb, 1)
        # ligne 0 en haut : la reprise verticale (au-dessus de h) précède la bande
        out[k] = fondre(a, pz, 0)
    return out


def case(nom, l, h):
    lot = T.Lot()
    m = Matrix.Translation((l / 2, 0, 0))
    if nom == 'etage1':
        C.facade(lot, l, 0, h, m, [(-.62, .95, 1.2, 1.3)], [1.0])
    elif nom == 'etage2':
        C.facade(lot, l, 0, h, m, [(0, .9, 1.7, 1.3)], [])
    elif nom.startswith('rdc'):
        p = nom.endswith('porte')
        trous = [C.trou_ogive(0, .62, 0, 1.7)] if p else [lambda a, b: (l / 2 - .85, l / 2 + .85) if b > 1.05 and a < 2.35 else None]
        if p:
            f0 = C.trou_ogive(l / 2, .62, 0, 1.7)
            trous = [f0]
        C.mur(lot, 0, l, 0, h, h=(.24, .36), lg=(.35, .8), trous=trous, humide=-.6)
        if p:  # la porte touche le bas : un seul contour, qui la suit
            cont = [[(-l / 2, 0)] + M.ouverture(.63, 1.7, 0) + [(l / 2, 0), (l / 2, h), (-l / 2, h)]]
        else:
            cont = [[(-l / 2, 0), (l / 2, 0), (l / 2, h), (-l / 2, h)], [(-.8, 1.1), (.8, 1.1), (.8, 2.3), (-.8, 2.3)]]
        C.pose(lot, M.plaque(cont, .3, C.P, 0), m, C.MORT)
        if p:
            C.claveaux(lot, 0, .62, 0, 1.7, 0, .3, .32, .05, m)
            for k in range(6):
                u = -.62 + k * 1.24 / 6
                C.plein(lot, u + .004, u + 1.24 / 6 - .004, .16, .22, 0, 2.9, m, C.PO, (.3, 0, float(rng.random()), 1))
            for z in (.45, 1.75):
                C.plein(lot, -.6, .45, .135, .16, z, z + .09, m, C.B, (0, 0, .2, 1))
            C.pose(lot, M.sphere((.42, .12, 1.1), .05, C.B), m)
        else:
            C.fenetre(lot, 0, 1.12, 1.55, 1.15, m @ Matrix.Translation((0, .1, 0)), volets=False)
    elif nom == 'pignon':
        d = l / 2
        C.plein(lot, 0, l, .02, .16, 0, h, mat=C.CR, c=(0, 0, .5, 1))
        for q in (-1, 1):
            C.poutre(lot, (q * d, .02), (0, h - .06), .30, .1, m)
        for f in (.03, .40, .72):
            C.poutre(lot, (-d * (1 - f), h * f + .06), (d * (1 - f), h * f + .06), .24, .08, m)
        C.poutre(lot, (0, h * .43), (0, h - .2), .22, .07, m)
        for q in (-1, 1):
            C.poutre(lot, (q * d * .62, .1), (q * d * .3, h * .40), .2, .06, m)
        C.fenetre(lot, 0, h * .11, 1.0, 1.2, m)
    elif nom == 'lancette':
        w, zs = .5, 3.35
        C.mur(lot, 0, l, 0, h, trous=[C.trou_ogive(l / 2, w, .25, zs)], humide=-99)
        C.pose(lot, M.plaque([[(-l / 2, 0), (l / 2, 0), (l / 2, h), (-l / 2, h)], M.ouverture(w + .01, zs, .25)], .1, C.P, 0), m, C.MORT)
        C.claveaux(lot, 0, w, .25, zs, 0, .12, .22, .06, m)
        C.pose(lot, M.plaque([M.ouverture(w, zs, .25)], .04, C.V, .08), m, (0, 0, .5, 1))
        C.plein(lot, -w - .2, w + .2, -.14, .1, .1, .27, m, c=C.LISSE)
        for zz in (1.2, 2.2, 3.2):
            C.plein(lot, -w, w, .03, .08, zz, zz + .05, m, C.B, (0, 0, .3, 1))
        C.plein(lot, -.03, .03, .02, .08, .25, zs + .8, m, C.B, (0, 0, .3, 1))
    return lot


def vide():
    return dict(coul=np.zeros((PX, PX, 3), 'f4'), nor=np.zeros((PX, PX, 3), 'f4') + np.array([0, 0, 1], 'f4'), occ=np.ones((PX, PX), 'f4'), emi=np.zeros((PX, PX, 3), 'f4'), rug=np.full((PX, PX), .85, 'f4'), met=np.zeros((PX, PX), 'f4'))


def ecrire(f, nom):
    l = np.array([.2126, .7152, .0722])
    print('CITE3', nom, 'couleur', f['coul'].mean((0, 1)).round(3), 'creux', round(float(f['occ'].mean()), 3), 'lueur', round(float((f['emi'] @ l).mean()), 3), flush=True)
    np.savez_compressed(os.path.join(TRAV, nom + '.npz'), **{k: v.astype('f2') for k, v in f.items()})


f = vide()
for nom, h in BANDES:
    y, ph = BORD[nom]
    if nom == 'pastilles':
        cs = dict(tissu=((.36, .016, .022), .85, 0), or_=((.95, .60, .22), .35, 1), fer=((.045, .042, .042), .5, .7), verre=((.04, .05, .05), .15, 0),
                  bois=((.17, .098, .052), .78, 0), volet=((.06, .16, .22), .8, 0), neutre=((.6, .6, .6), .85, 0), pot=((.22, .082, .042), .8, 0))
        w = PX // len(PASTILLES)
        for i, p in enumerate(PASTILLES):
            c, ru, me = cs['or_' if p == 'or' else p]
            z = np.s_[y - MARGE:y + ph + MARGE, i * w:(i + 1) * w]
            f['coul'][z], f['rug'][z], f['met'][z] = c, ru, me
        continue
    b = bande(nom, h)
    for k, a in b.items():
        f[k][y - MARGE:y + ph + MARGE] = np.concatenate([a[-MARGE:], a, a[:MARGE]])
    f['rug'][y - MARGE:y + ph + MARGE] = RUG[nom]
    C.note('bande ' + nom)
ecrire(f, 'f0')
f = vide()
for nom, (x, y, w, h, l, hm, tour) in CASES.items():
    # case tournée : l'objet est debout au rendu (hm de large, l de haut), couché dans l'image, son haut à droite
    lm, hh = (hm, l) if tour else (l, hm)
    b = cliche(case(nom, lm, hh), 0, lm, 0, hh, (h, w) if tour else (w, h), .012)
    for k, a in b.items():
        if tour:
            a = np.rot90(a, -1).copy()
            if k == 'nor':  # la droite de l'image est le haut de l'objet ; le haut de l'image, sa gauche
                a = np.stack([a[..., 1], -a[..., 0], a[..., 2]], -1)
        f[k][y:y + h, x:x + w] = a
    C.note('case ' + nom)
ecrire(f, 'f1')
