# Dentelle d'écume et bruit doux, cuits par Blender (ecume.sh) : carreau sans raccord. Cellules de Voronoï déformées, à trois tailles : bords
# épais (filets d'écume), petites bulles entre eux. Une seule valeur (0 à 1), que le jeu seuille selon la quantité d'écume.
import sys
import bpy
import numpy as np

sortie = sys.argv[sys.argv.index('--') + 1]
N = 512
rng = np.random.default_rng(11)
x = (np.arange(N) + 0.5) / N
X, Y = np.meshgrid(x, x)


def bruit(per, graine):  # bruit doux périodique
    g = np.random.default_rng(graine).random((per, per))
    u, v = X * per, Y * per
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - i, v - j
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    a = g[j % per, i % per] * (1 - fu) + g[j % per, (i + 1) % per] * fu
    b = g[(j + 1) % per, i % per] * (1 - fu) + g[(j + 1) % per, (i + 1) % per] * fu
    return a * (1 - fv) + b * fv


def bords(per, graine, force):  # distance au bord des cellules (0 sur le bord), en part de cellule
    p = np.random.default_rng(graine).random((per, per, 2))
    u = (X + force * (bruit(6, graine + 1) - 0.5) + force * 0.4 * (bruit(17, graine + 2) - 0.5)) * per
    v = (Y + force * (bruit(6, graine + 3) - 0.5) + force * 0.4 * (bruit(17, graine + 4) - 0.5)) * per
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    d = []
    for dj in range(-2, 3):
        for di in range(-2, 3):
            q = p[(j + dj) % per, (i + di) % per]
            d.append(np.hypot(i + di + q[..., 0] - u, j + dj + q[..., 1] - v))
    d = np.sort(np.array(d), 0)
    return d[1] - d[0]


filet = lambda e, l: np.clip(1 - e / l, 0, 1) ** 1.5
grand, moyen, fin = filet(bords(7, 1, 0.12), 0.42), filet(bords(17, 21, 0.07), 0.5), filet(bords(44, 41, 0.03), 0.7)
plaques = 0.55 * bruit(4, 61) + 0.45 * bruit(9, 62)
a = 0.62 * grand + 0.36 * moyen * (0.4 + 0.6 * grand) + 0.2 * fin * (0.35 + moyen) + 0.35 * (plaques - 0.5)
# valeurs étalées de 0 à 1 à parts égales : un seuil à 0,7 couvre 30 % de la surface
rang = np.argsort(np.argsort(a.ravel())) / (N * N - 1)
a = rang.reshape(N, N)


def ecrire(a, chemin, qualite):
    n = a.shape[0]
    im = bpy.data.images.new('eau', n, n, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    p = np.ones((n, n, 4), np.float32)
    p[..., :3] = a[::-1, :, None]
    im.pixels.foreach_set(p.ravel())
    s = bpy.context.scene
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = 'WEBP'
    s.render.image_settings.color_mode = 'RGB'  # le WebP de Blender n'a pas de gris
    s.render.image_settings.quality = qualite
    im.save_render(chemin, scene=s)
    print('ETAT raccord', abs(a[:, 0] - a[:, -1]).mean(), abs(a[0] - a[-1]).mean(), 'voisins', abs(np.diff(a, axis=1)).mean())
    print('ECRIT', chemin)


ecrire(a, sortie + '/ecume.webp', 82)
# bruit doux à quatre tailles, valeurs étalées elles aussi : herbiers, roches, risées. Lu à plusieurs échelles, il remplace le
# bruit calculé à chaque pixel (1 ms par image)
b = sum(0.55 ** k * bruit(6 * 2 ** k, 80 + k) for k in range(4))[::2, ::2]
b = (np.argsort(np.argsort(b.ravel())) / (b.size - 1)).reshape(b.shape)
ecrire(b, sortie + '/bruit.webp', 85)
