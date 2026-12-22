"""Matière de roche des montagnes (shaders/roche.js) : une image sans raccord, calculée, sans photo ni téléchargement.

    python3 scripts/modeles/roche/falaise.py        # écrit public/textures/matieres/falaise.jpg

Canaux : rouge et vert, pente du relief (128 = plat ; x vers la droite, y vers le haut) ; bleu, ton de la roche
(creux et fissures sombres, éclats clairs ; moyenne ramenée à 128).
Relief : éclats (enveloppe supérieure de plans inclinés tirés au sort : des facettes à arêtes vives) à quatre tailles,
fissures le long de grandes cassures, puis grain.
"""
import os
import numpy as np
from PIL import Image, ImageFilter

N = 1024
rng = np.random.default_rng(20261217)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N


def bruit(L, graine):
    """bruit de valeur pavable, L mailles par côté"""
    g = np.random.default_rng(graine).random((L, L), dtype=np.float32)
    x, y = X * L, Y * L
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = x - i, y - j
    u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)
    i1, j1 = (i + 1) % L, (j + 1) % L
    i, j = i % L, j % L
    return (g[j, i] * (1 - u) + g[j, i1] * u) * (1 - v) + (g[j1, i] * (1 - u) + g[j1, i1] * u) * v


def fbm(L, octaves, graine, gain=0.5):
    s, a, t = 0, 1.0, 0
    for k in range(octaves):
        s = s + a * bruit(L * 2**k, graine + k)
        t += a
        a *= gain
    return s / t


def eclats(nx, ny, pente, bombe, graine, gauche):
    """enveloppe supérieure de plans inclinés, un par germe ; renvoie hauteur et écart au second plan (arêtes)"""
    r = np.random.default_rng(graine)
    px = (X + (fbm(4, 4, graine + 50) - 0.5) * gauche) % 1
    py = (Y + (fbm(4, 4, graine + 70) - 0.5) * gauche) % 1
    h1 = np.full((N, N), -1e9, np.float32)
    h2 = np.full((N, N), -1e9, np.float32)
    for j in range(ny):
        for i in range(nx):
            sx, sy = (i + r.random()) / nx, (j + r.random()) / ny
            o = r.random() * 0.55
            a = r.random() * 2 * np.pi
            m = pente * (0.35 + 0.65 * r.random())
            dx = (px - sx + 0.5) % 1 - 0.5
            dy = (py - sy + 0.5) % 1 - 0.5
            u, v = dx * nx, dy * ny
            h = (o + m * (np.cos(a) * u + np.sin(a) * v) - bombe * (u * u + v * v)).astype(np.float32)
            h2 = np.maximum(h2, np.minimum(h, h1))
            h1 = np.maximum(h1, h)
    return h1, h1 - h2


g1, e1 = eclats(5, 3, 1.0, 0.75, 11, 0.12)   # grandes dalles, plus hautes que larges
g2, e2 = eclats(11, 7, 1.05, 0.8, 23, 0.07)
g3, e3 = eclats(23, 17, 0.9, 0.85, 37, 0.03)
g4, e4 = eclats(44, 38, 0.9, 0.9, 41, 0.015)
usure = np.clip((fbm(5, 3, 90) - 0.35) * 2.6, 0, 1)  # pans lisses, pans éclatés
grain = fbm(48, 4, 120, 0.6)
H = g1 * 0.100 + g2 * 0.042 * (0.5 + 0.5 * usure) + g3 * 0.017 * (0.25 + 0.75 * usure) + g4 * 0.007 * usure + grain * 0.007
# fissures : seulement là où deux grandes dalles se touchent, par tronçons
tron = np.clip((fbm(7, 3, 140) - 0.5) * 6, 0, 1)
fis = np.exp(-(e1 / 0.022) ** 2) * tron + 0.6 * np.exp(-(e2 / 0.028) ** 2) * np.clip((fbm(9, 3, 160) - 0.5) * 6, 0, 1)
H = H - 0.009 * np.clip(fis, 0, 1)


def flou(a, r):
    """flou gaussien pavable"""
    f = np.fft.fft2(a)
    k = np.fft.fftfreq(N)[:, None] ** 2 + np.fft.fftfreq(N)[None, :] ** 2
    return np.real(np.fft.ifft2(f * np.exp(-2 * np.pi**2 * r * r * k))).astype(np.float32)


H = flou(H, 0.7)
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5 * N
gy = -(np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 0.5 * N
# occlusion à trois échelles : sous la moyenne du voisinage, on est dans un creux
creux = sum(w * np.clip((H - flou(H, r)) / s, -1, 1) for r, s, w in [(5, 0.006, 0.30), (16, 0.015, 0.40), (48, 0.035, 0.30)])
ton = 0.5 + 0.26 * creux + 0.10 * (fbm(6, 5, 200) - 0.5) + 0.10 * (grain - 0.5) - 0.15 * np.clip(fis, 0, 1)
ton += 0.5 - ton.mean()
GAIN = 0.36  # pente codée 1 : 1 / GAIN (RELIEF_FALAISE, shaders/roche.js)
code = lambda g: 0.5 + 0.5 * np.clip(g * GAIN, -1, 1)
img = np.stack([code(gx), code(gy), np.clip(ton, 0, 1)], -1)
ici = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(ici, '../../../public/textures/matieres/falaise.jpg')
Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(out, quality=90, subsampling=0)
print('pente moyenne', np.hypot(gx, gy).mean().round(2), 'écrêtés', (np.abs(gx * GAIN) > 1).mean().round(3), os.path.getsize(out) // 1024, 'Ko')

if os.environ.get('APERCU'):
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    l = np.array([-0.5, 0.65, 0.55]); l /= np.linalg.norm(l)
    c = (0.25 + 0.9 * np.clip(n @ l, 0, 1))[..., None] * np.array([0.72, 0.66, 0.6]) * (0.4 + 1.2 * ton[..., None])
    a = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8))
    b = Image.new('RGB', (2048, 1024)); b.paste(a, (0, 0)); b.paste(a, (1024, 0)); b.resize((1400, 700)).save(os.environ['APERCU'])
