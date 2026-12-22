"""Textures du château, calculées en numpy puis enregistrées en images (aucun nœud procédural ne reste).

Chaque matière a sa couleur de base, son relief (normal map, convention OpenGL comme le glTF) et son ORM
(occlusion, rugosité, métal). Tout est périodique : les textures se répètent sans couture.
La pierre et l'ardoise sont claires et presque neutres : leur teinte vient de la couleur de sommet (crème rosé,
bleu ardoise), qui porte aussi la mousse, les coulures, la neige et le givre (voir jeu.py).
Lignes du tableau = V croissant (rangée 0 en bas), comme les pixels de Blender.
"""
import math

import bpy
import numpy as np

F = np.float32
TUILE = {"pierre": 4.0, "ardoise": 2.0, "verre": 1.0}  # mètres couverts par une répétition


def _bruit(n, m, pente, al, oct_min=1.0):
    """Bruit périodique de spectre 1/f^pente, normé dans [−1, 1]."""
    b = al.normal(size=(n, m))
    fy, fx = np.fft.fftfreq(n)[:, None] * n, np.fft.fftfreq(m)[None, :] * m
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    filtre = 1 / np.maximum(f, oct_min) ** pente
    filtre[0, 0] = 0
    r = np.real(np.fft.ifft2(np.fft.fft2(b) * filtre))
    return (r / (np.abs(r).max() + 1e-9)).astype(F)


def _flou(a, s):
    """Flou gaussien périodique (écart type s en pixels)."""
    n, m = a.shape
    fy, fx = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(m)[None, :]
    g = np.exp(-2 * (math.pi * s) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g)).astype(F)


def _normale(h, px_par_m, force=1.0):
    """Relief h (mètres) vers normal map tangente (OpenGL : vert = +V)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * px_par_m / 2 * force
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * px_par_m / 2 * force
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def _occlusion(h, rayon, force):
    return np.clip(1 - force * np.maximum(_flou(h, rayon) - h, 0), 0, 1)


def pierre(t=2048, graine=7):
    """Appareil de pierre de taille : 16 assises de 25 cm sur 4 m, blocs de 35 à 85 cm, joints de 1 cm,
    arêtes chanfreinées de 1,5 cm, quelques blocs érodés aux angles, teinte variable bloc à bloc."""
    al = np.random.default_rng(graine)
    ppm = t / TUILE["pierre"]
    assises = 16
    ha = t // assises
    yy, xx = np.mgrid[0:t, 0:t].astype(F)
    rang = (yy // ha).astype(int)
    vy = yy - rang * ha
    bloc_id = np.zeros((t, t), int)
    dx = np.zeros((t, t), F)
    nb = 0
    for r in range(assises):
        L = []
        while sum(L) < t:
            L.append(al.uniform(.35, .85) * ppm)
        L = np.array(L) * t / sum(L)
        bords = np.concatenate([[0], np.cumsum(L)])
        dec = al.uniform(0, t)
        lig = slice(r * ha, (r + 1) * ha)
        x = (xx[lig] + dec) % t
        k = np.clip(np.searchsorted(bords, x, side="right") - 1, 0, len(L) - 1)
        bloc_id[lig] = nb + k
        dx[lig] = np.minimum(x - bords[k], bords[k + 1] - x)
        nb += len(L)
    dy = np.minimum(vy, ha - vy)
    d = np.minimum(dx, dy)                                    # distance au joint le plus proche (px)
    teinte = al.normal(0, 1, (nb, 3)).astype(F)
    erode = al.uniform(0, 1, nb) < .16
    gros = _bruit(t, t, 1.6, al, 3)
    fin = _bruit(t, t, .6, al, 40)
    # chanfrein : 1,5 cm, élargi en épaufrures irrégulières sur les blocs érodés (surtout aux angles)
    coin = np.sqrt(np.minimum(dx, 60) ** 2 + np.minimum(dy, 60) ** 2) / 60
    ch = .015 * ppm * (1 + erode[bloc_id] * np.clip(3.5 * (gros * .5 + .7) * (1.4 - coin), 0, 4))
    joint = .005 * ppm
    prof = np.sin(np.clip((d - joint) / ch, 0, 1) * math.pi / 2)
    h = .015 * prof + .004 * gros + .0012 * fin               # mètres
    h = np.where(d < joint, .002 + .0015 * fin, h)            # mortier en retrait
    # couleur : neutre clair, variations bloc à bloc (plus rosé, plus lavande, plus ocre), grain, mortier
    var = teinte[bloc_id]
    # un seul axe de teinte, de l'ocre rosé (var > 0) au lavande gris (var < 0), plus la clarté
    tt = np.clip(var[..., 1], -2, 2)
    col = np.stack([.93 * (1 + .04 * var[..., 0]) + .010 * tt,
                    .92 * (1 + .04 * var[..., 0]) - .004 * np.abs(tt),
                    .91 * (1 + .04 * var[..., 0]) - .008 * tt], -1)
    col *= (1 + .05 * fin + .04 * gros)[..., None]
    col *= (.9 + .1 * prof)[..., None]                        # chanfrein et épaufrures un peu plus sombres
    mortier = np.array([.86, .84, .80], F) * (1 + .04 * fin)[..., None]
    col = np.where((d < joint)[..., None], mortier, col)
    ao = _occlusion(h / .015, 6, 1.2) * _occlusion(h / .015, 24, .5)
    rug = np.clip(.86 + .06 * fin - .04 * prof, 0, 1)
    orm = np.stack([ao, rug, np.zeros_like(ao)], -1)
    return np.clip(col, 0, 1), _normale(h, ppm), orm


def ardoise(t=1024, graine=11):
    """Ardoises de 25 × 15 cm (pureau), rangs décalés d'une demi-ardoise, bord bas épais, teintes variées."""
    al = np.random.default_rng(graine)
    ppm = t / TUILE["ardoise"]
    rangs, cols = 14, 8
    hr, lc = t / rangs, t / cols
    yy, xx = np.mgrid[0:t, 0:t].astype(F)
    r = np.minimum((yy // hr).astype(int), rangs - 1)
    vy = (yy - r * hr) / hr                                   # 0 en bas du rang (bord visible), 1 en haut
    x = (xx + (r % 2) * lc / 2 + al.uniform(-6, 6, rangs)[r]) % t
    c = np.minimum((x // lc).astype(int), cols - 1)
    vx = (x - c * lc) / lc
    ida = r * cols + c
    teinte = al.normal(0, 1, (rangs * cols, 3)).astype(F)[ida]
    fin = _bruit(t, t, .7, al, 30)
    bord = .05 + .03 * _bruit(t, t, 1.2, al, 8)               # bord bas un peu irrégulier
    h = .008 * (1 - vy) + .0006 * fin                         # ardoise épaisse de 8 mm qui recouvre la suivante
    fente = np.minimum(vx, 1 - vx) * lc < 2.5
    h = np.where(vy < bord, 0, h)
    h = np.where(fente, h - .004, h)
    col = np.stack([.70 * (1 + .07 * teinte[..., 0]) + .02 * teinte[..., 1],
                    .74 * (1 + .07 * teinte[..., 0]) + .015 * teinte[..., 2],
                    .82 * (1 + .07 * teinte[..., 0]) + .03 * teinte[..., 2]], -1)
    col *= (1 + .05 * fin)[..., None]
    col = np.where(((vy < bord) | fente)[..., None], col * .55, col)
    ao = _occlusion(h / .008, 4, 1.0)
    rug = np.clip(.62 + .08 * fin + .03 * teinte[..., 0], 0, 1)
    orm = np.stack([ao, rug, np.zeros_like(ao)], -1)
    return np.clip(col, 0, 1), _normale(h, ppm), orm


def _dedans(xs, ys, poly):
    """Masque pair-impair d'un polygone (liste de (x, y)) sur une grille."""
    m = np.zeros(xs.shape, bool)
    n = len(poly)
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        if y1 == y2:
            continue
        m ^= (ys >= min(y1, y2)) & (ys < max(y1, y2)) & (xs < x1 + (ys - y1) * (x2 - x1) / (y2 - y1))
    return m


def embleme(xs, ys):
    """Étoile à huit branches au-dessus d'une montagne. Coordonnées de la bannière : x de −1 à 1 sur la largeur,
    y de 0 (pointe basse) à 4 (haut). Renvoie les masques étoile, montagne et neige du sommet."""
    etoile = []
    for k in range(16):
        a = math.pi / 2 + k * math.pi / 8
        r = .62 if k % 2 == 0 else .25
        etoile.append((r * math.cos(a), 2.6 + r * math.sin(a)))
    mont = [(-.8, 1.1), (-.34, 1.85), (-.13, 1.62), (.2, 2.08), (.8, 1.1)]
    neige = [(-.34, 1.85), (-.24, 1.69), (-.14, 1.74), (-.13, 1.62), (.2, 2.08), (.33, 1.87), (.17, 1.8), (.05, 1.86)]
    return _dedans(xs, ys, etoile), _dedans(xs, ys, mont), _dedans(xs, ys, neige)


def tissu(t=1024, graine=3):
    """Atlas du tissu. Moitié gauche : la bannière (rouge profond, liseré or, étoile et montagne brodées).
    Moitié droite : le rouge des fanions, un galon d'or près de la hampe."""
    al = np.random.default_rng(graine)
    yy, xx = np.mgrid[0:t, 0:t].astype(F)
    trame = .5 + .5 * np.sin(xx * math.pi / 1.5) * np.sin(yy * math.pi / 1.5)
    fin = _bruit(t, t, .9, al, 20)
    col = np.array([.55, .05, .06], F) * (1 + .08 * fin + .06 * (trame - .5))[..., None]
    or_ = np.array([.86, .63, .22], F) * (1 + .1 * fin)[..., None]
    h = .0003 * trame
    metal = np.zeros((t, t), F)
    w = t // 2
    gauche = xx < w
    bx = (xx - w / 2) / (w / 2)                               # −1..1
    by = yy / t * 4                                           # 0..4
    liser = gauche & (((np.abs(bx) > .8) & (np.abs(bx) < .9)) | ((by > 3.7) & (by < 3.8)))
    e, mo, ne = embleme(bx, by)
    brode = gauche & (e | liser)
    col = np.where((gauche & mo)[..., None], np.array([.30, .05, .10], F) * (1 + .1 * fin)[..., None], col)
    col = np.where((gauche & ne)[..., None], np.array([.92, .9, .86], F), col)
    col = np.where(brode[..., None], or_, col)
    h = np.where(brode | (gauche & ne), h + .0012, h)
    metal = np.where(brode, .55, metal)
    galon = ~gauche & (xx < w + t * .04)
    col = np.where(galon[..., None], or_, col)
    metal = np.where(galon, .5, metal)
    ao = _occlusion(h / .0012, 3, .6)
    rug = np.where(brode | galon, .45, .88).astype(F)
    return np.clip(col, 0, 1), _normale(h, t / 2.0), np.stack([ao, rug, metal], -1)


def bois_fer(t=1024, graine=5):
    """Atlas bois et fer. Trois quarts gauches : la porte à double battant (planches verticales, pentures
    à volutes, clous, anneaux). Quart droit : fer forgé seul (archères, grilles)."""
    al = np.random.default_rng(graine)
    yy, xx = np.mgrid[0:t, 0:t].astype(F)
    w = int(t * .75)
    u, v = xx / w, yy / t                                     # porte : u 0..1, v 0..1
    planches = 8
    k = np.clip(np.floor(u * planches), 0, planches).astype(int)
    fu = u * planches - k
    teinte = al.normal(0, 1, planches + 1).astype(F)[k]
    fibre = _bruit(t, t, 1.0, al, 2)
    ondule = _flou(al.normal(size=(t, t)).astype(F), 20)
    ondule /= np.abs(ondule).max()
    veines = np.sin(xx * .35 + 6 * ondule) * .5 + .5
    brun = np.array([.42, .25, .13], F)
    col = brun * (1 + .12 * teinte + .12 * (veines - .5) + .06 * fibre)[..., None]
    h = .004 * np.sin(np.clip(np.minimum(fu, 1 - fu) * 6, 0, 1) * math.pi / 2) + .001 * veines
    h = np.where(np.abs(u - .5) < .006, -.004, h)             # joint entre les deux battants
    fer = np.zeros((t, t), bool)
    for vb in (.16, .5, .82):
        bande = np.abs(v - vb) < .022
        for c0, sens in ((.04, 1), (.96, -1)):
            long = (u - c0) * sens
            fer |= bande & (long > 0) & (long < .36)
            dx, dy = (u - (c0 + sens * .38)) * w / t, v - vb
            rr = np.sqrt(dx * dx + dy * dy)
            fer |= (rr < .045) & (rr > .028)
    clou = np.zeros((t, t), bool)
    for vb in (.16, .5, .82):
        for uc in np.linspace(.06, .94, 16):
            clou |= ((u - uc) * w) ** 2 + ((v - vb) * t) ** 2 < 25
    anneaux = np.zeros((t, t), bool)
    for uc in (.44, .56):
        rr = np.sqrt(((u - uc) * w) ** 2 + ((v - .42) * t) ** 2)
        anneaux |= (rr > 18) & (rr < 25)
    mm = fer | clou | anneaux
    gris = np.array([.16, .16, .17], F) * (1 + .15 * fibre)[..., None]
    col = np.where(mm[..., None], gris, col)
    h = np.where(mm, h + .006, h)
    porte = xx < w
    col = np.where(porte[..., None], col, gris)
    h = np.where(porte, h, .0008 * fibre)
    metal = np.where(mm | ~porte, .75, 0).astype(F)
    rug = np.where(mm | ~porte, .55, .78).astype(F)
    ao = _occlusion(h / .006, 4, .8)
    return np.clip(col, 0, 1), _normale(h, t / 5.0), np.stack([ao, rug, metal], -1)


def verre(t=512, graine=9):
    """Vitrail ambré : losanges de 12,5 cm sertis de plomb, verres de teintes voisines (miel, ambre, quelques
    rubis). Renvoie aussi l'émission (le verre seul, le plomb éteint)."""
    al = np.random.default_rng(graine)
    ppm = t / TUILE["verre"]
    yy, xx = np.mgrid[0:t, 0:t].astype(F) / ppm
    p = .125
    a, b = (xx + yy) / p, (xx - yy) / p
    fa, fb = a - np.floor(a), b - np.floor(b)
    plomb = (np.minimum(fa, 1 - fa) < .07) | (np.minimum(fb, 1 - fb) < .07)
    ida = (np.floor(a).astype(int) * 131 + np.floor(b).astype(int) * 71) % 997
    choix = al.uniform(0, 1, 997)[ida]
    col = np.where((choix < .45)[..., None], np.array([1.0, .62, .18], F), np.array([.95, .42, .08], F))
    col = np.where((choix > .92)[..., None], np.array([.75, .12, .08], F), col)
    col = col * (.85 + .15 * _bruit(t, t, 1.0, al, 4)[..., None])
    emis = np.where(plomb[..., None], 0, col)
    col = np.where(plomb[..., None], np.array([.12, .11, .12], F), col * .55)
    h = np.where(plomb, .002, 0).astype(F)
    rug = np.where(plomb, .6, .12).astype(F)
    met = np.where(plomb, .6, 0).astype(F)
    return np.clip(col, 0, 1), _normale(_flou(h, 1.2), ppm), np.stack([np.ones_like(rug), rug, met], -1), np.clip(emis, 0, 1)


def image(nom, arr, chemin, donnees=False):
    """Enregistre un tableau (lignes = V croissant) en JPEG (qualité 90) et le recharge dans Blender."""
    hgt, wid = arr.shape[:2]
    im = bpy.data.images.new(nom, wid, hgt, alpha=False)
    im.pixels.foreach_set(np.concatenate([arr.astype(F), np.ones((hgt, wid, 1), F)], -1).ravel())
    im.filepath_raw = chemin
    im.file_format = "JPEG"
    try:
        im.save(quality=90)
    except TypeError:
        im.save()
    im.source = "FILE"
    im.reload()
    im.colorspace_settings.name = "Non-Color" if donnees else "sRGB"
    return im
