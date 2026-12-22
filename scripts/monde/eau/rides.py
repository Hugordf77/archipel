# Rides de l'eau, cuites par Blender (voir rides.sh) : pentes de petites vagues en boucle, sans raccord.
# Le modificateur Océan de Blender donne la surface (spectre de vent, carreau répétable) ; il ne boucle pas dans le temps.
# On en tire donc chaque onde (transformée de Fourier) et on la fait avancer à sa vitesse, arrondie pour faire un nombre
# entier de tours en BOUCLE secondes. Réglages à garder égaux à ceux de src/world/env/rides.js.
import sys
import bpy
import numpy as np

sortie, apercu, taches = sys.argv[sys.argv.index('--') + 1:][:3]
IMAGES, COLS, N, CARREAU, BOUCLE, PENTE = 32, 8, 256, 5.0, 3.2, 0.6
G, TENSION = 9.81, 7.3e-5  # pesanteur ; tension de surface / densité : les très petites ondes accélèrent

# ---- 1. surface de Blender ----
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_plane_add()
ob = bpy.context.object
m = ob.modifiers.new('ocean', 'OCEAN')
m.geometry_mode = 'GENERATE'
m.repeat_x = m.repeat_y = 1
m.resolution = m.viewport_resolution = 16  # 16² = 256 points de côté
m.spatial_size = 5
m.size = 1.0
m.depth = 200
m.wind_velocity = 2.6
m.wave_scale = 1.0
m.wave_scale_min = 0.02
m.wave_alignment = 0.35  # étalement large : le vent du jeu tourne
m.wave_direction = 0.0
m.damping = 0.6
m.choppiness = 0.0
m.random_seed = 7
m.time = 1.0
me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
co = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', co)
co = co.reshape(-1, 3)
cote = int(round(np.sqrt(len(co))))
print('ETAT maille', cote, 'x', cote, 'etendue', co[:, 0].min(), co[:, 0].max(), 'hauteur', co[:, 2].std())
ordre = np.lexsort((np.round(co[:, 0], 4), np.round(co[:, 1], 4)))
h = co[ordre, 2].reshape(cote, cote)[:N, :N].astype(np.float64)
print('ETAT raccord', abs(co[ordre, 2].reshape(cote, cote)[:, 0] - co[ordre, 2].reshape(cote, cote)[:, -1]).max() if cote > N else 'sans bord double')
h -= h.mean()

# ---- 2. chaque onde avance dans le sens du vent, en boucle ----
k1 = 2 * np.pi * np.fft.fftfreq(N, CARREAU / N)
KX, KY = np.meshgrid(k1, k1)
K = np.hypot(KX, KY)
K0 = np.where(K > 0, K, 1)
H = np.fft.fft2(h)
H[(K > 2 * np.pi / 0.12)] = 0  # plus fin que 12 cm : scintillerait
# assez de petites rides pour que l'eau vive de près
H *= np.clip(K / (2 * np.pi / 0.8), 0.35, 2.2) ** 0.45
base = 2 * np.pi / BOUCLE
W = np.maximum(1, np.round(np.sqrt(G * K + TENSION * K ** 3) / base)) * base
sens = np.where((KX > 0) | ((KX == 0) & (KY > 0)), 1.0, -1.0)
x = np.arange(N) * CARREAU / N
X, Y = np.meshgrid(x, x)


def bilin(a, u, v):
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - i, v - j
    i0, i1, j0, j1 = i % N, (i + 1) % N, j % N, (j + 1) % N
    return (a[j0, i0] * (1 - fu) + a[j0, i1] * fu) * (1 - fv) + (a[j1, i0] * (1 - fu) + a[j1, i1] * fu) * fv


champs = []
for n in range(IMAGES):
    Ht = H * np.exp(-1j * sens * W * BOUCLE * n / IMAGES)
    a = np.fft.ifft2(Ht).real
    # crêtes pincées, creux larges : les points glissent vers les crêtes (houle de Gerstner)
    dx = np.fft.ifft2(-1j * KX / K0 * Ht).real
    dy = np.fft.ifft2(-1j * KY / K0 * Ht).real
    champs.append((a, dx, dy))
pas = CARREAU / N
grad = lambda a: ((np.roll(a, -1, 1) - np.roll(a, 1, 1)) / (2 * pas), (np.roll(a, -1, 0) - np.roll(a, 1, 0)) / (2 * pas))
rms = np.sqrt(np.mean([gx ** 2 + gy ** 2 for gx, gy in (grad(c[0]) for c in champs)]))
F = 0.17 / rms  # pente visée (écart type des deux axes réunis), un vent léger
P = 0.8
out = []
for a, dx, dy in champs:
    a, dx, dy = a * F, dx * F * P, dy * F * P
    u, v = X.copy(), Y.copy()
    for _ in range(6):  # point d'origine de ce qui se trouve en (X, Y)
        u, v = X - bilin(dx, u / pas, v / pas), Y - bilin(dy, u / pas, v / pas)
    out.append(grad(bilin(a, u / pas, v / pas)))
S = np.array(out)  # images, axe, ligne, colonne
print('ETAT pentes : ecart type', S.std(), 'max', abs(S).max(), 'coupe', (abs(S) > PENTE).mean())
boucle = np.sqrt(np.mean((S[0] - S[-1]) ** 2)) / np.sqrt(np.mean((S[1] - S[0]) ** 2))
print('ETAT boucle : saut derniere / premiere image rapporte au saut courant', boucle)
q = np.clip(np.round(S / PENTE * 127) + 128, 0, 255) / 255


# ---- 3. grille grise ----
def ecrire(chemin, a, fmt, qualite):
    ht, lg = a.shape
    im = bpy.data.images.new('g', lg, ht, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    p = np.ones((ht, lg, 4), np.float32)
    p[..., :3] = a[::-1, :, None]  # Blender range les lignes de bas en haut
    im.pixels.foreach_set(p.ravel())
    s = bpy.context.scene
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = fmt
    s.render.image_settings.color_mode = 'BW' if fmt == 'PNG' else 'RGB'
    s.render.image_settings.quality = qualite
    im.save_render(chemin, scene=s)


lignes = IMAGES // COLS
atlas = np.concatenate([np.concatenate([np.concatenate([q[l * COLS + c, axe] for c in range(COLS)], 1) for l in range(lignes)], 0) for axe in (0, 1)], 0)
ecrire(sortie, atlas, 'WEBP', 90)
# aperçu : quatre carreaux côte à côte, éclairés de biais (le raccord doit être invisible)
sx, sy = np.tile(S[0, 0], (2, 2)), np.tile(S[0, 1], (2, 2))
nz = 1 / np.sqrt(1 + sx ** 2 + sy ** 2)
ecrire(apercu, np.clip(0.5 + ((-sx * 0.8 - sy * 0.6) * nz) * 1.4, 0, 1), 'PNG', 90)
np.save(apercu.replace('.png', '.npy'), q[:2].astype(np.float32))
print('ECRIT', sortie)

# ---- 4. taches de lumière au fond (caustiques), des mêmes vagues ----
# Chaque rayon de soleil est dévié par la pente de la surface (un quart de la pente, indice 1,33) et suivi jusqu'à FOND m plus
# bas ; la lumière d'un point est le nombre de rayons qui y arrivent. Valeur écrite : lumière / 4 (moyenne 1, donc 0,25).
FOND, SUR, COLS_T = 1.9, 4, 8
M = N * SUR
g = (np.arange(M) + 0.5) / SUR - 0.5
U, V = np.meshgrid(g, g)
images = []
for gx, gy in S:
    u = U - bilin(gx, U, V) * 0.25 * FOND / pas
    v = V - bilin(gy, U, V) * 0.25 * FOND / pas
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - i, v - j
    lum = np.zeros(N * N)
    for di, dj, poids in ((0, 0, (1 - fu) * (1 - fv)), (1, 0, fu * (1 - fv)), (0, 1, (1 - fu) * fv), (1, 1, fu * fv)):
        lum += np.bincount((((j + dj) % N) * N + (i + di) % N).ravel(), poids.ravel(), N * N)
    lum = lum.reshape(N, N) / SUR ** 2
    # le soleil n'est pas un point : bords un peu adoucis
    L = np.fft.fft2(lum) * np.exp(-(K * 0.017) ** 2 / 2)
    images.append(np.fft.ifft2(L).real)
T = np.array(images)
print('ETAT taches : moyenne', T.mean(), 'ecart type', T.std(), 'max', T.max(), 'coupe', (T > 4).mean())
T = np.clip(T / 4, 0, 1)
ecrire(taches, np.concatenate([np.concatenate([T[l * COLS_T + c] for c in range(COLS_T)], 1) for l in range(IMAGES // COLS_T)], 0), 'WEBP', 72)
ecrire(apercu.replace('rides', 'taches'), np.tile(T[0], (2, 2)), 'PNG', 90)
print('ECRIT', taches)
