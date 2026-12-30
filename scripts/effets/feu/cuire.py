"""Feu simulé, enregistré pour le jeu (render/feuCoup.js).

Un vrai calcul de fluide en 2D (gaz chaud : advection, pression, tourbillons, refroidissement, suie).
  feu-bouffee.webp : 8 × 8 images d'une explosion qui roule sur elle-même. Rouge : chaleur ; vert : suie.
  feu-voile.webp : une nappe de feu étirée en filaments, qui se répète sans raccord. Les langues de la lame, les flammes
  au sol et le ruban du fer y sont découpés, puis rongés avec l'âge.
python3 scripts/effets/feu/cuire.py [dossier] → public/textures/ (environ 1 min)
"""
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

N, IMAGES, TRANCHES, SORTIE = 224, 64, int(os.environ.get('TRANCHES', 3)), 128
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
KX = np.fft.rfftfreq(N)[None, :] * 2 * np.pi
KY = np.fft.fftfreq(N)[:, None] * 2 * np.pi
K2 = KX**2 + KY**2
K2[0, 0] = 1


def lire(f, x, y):
    x = np.clip(x, 0, N - 1.001)
    y = np.clip(y, 0, N - 1.001)
    i, j = x.astype(np.int32), y.astype(np.int32)
    u, v = x - i, y - j
    return (f[j, i] * (1 - u) + f[j, i + 1] * u) * (1 - v) + (f[j + 1, i] * (1 - u) + f[j + 1, i + 1] * u) * v


def porter(f, vx, vy, dt):
    """advection de MacCormack bornée : garde les filaments"""
    bx, by = X - vx * dt, Y - vy * dt
    a = lire(f, bx, by)
    r = lire(a, X + vx * dt, Y + vy * dt)
    c = a + 0.5 * (f - r)
    i, j = np.clip(bx, 0, N - 2).astype(np.int32), np.clip(by, 0, N - 2).astype(np.int32)
    q = np.stack([f[j, i], f[j, i + 1], f[j + 1, i], f[j + 1, i + 1]])
    return np.clip(c, q.min(0), q.max(0))


def projeter(vx, vy, source):
    """pression : le gaz ne se comprime pas, sauf là où il se dilate (source)"""
    a, b = np.fft.rfft2(vx), np.fft.rfft2(vy)
    d = 1j * KX * a + 1j * KY * b - np.fft.rfft2(source)
    p = -d / K2
    p[0, 0] = 0
    return np.fft.irfft2(a - 1j * KX * p, (N, N)).astype(np.float32), np.fft.irfft2(b - 1j * KY * p, (N, N)).astype(np.float32)


def bruit(rng, pente, coupe):
    f = np.fft.rfft2(rng.standard_normal((N, N))) * np.exp(-K2 * coupe) / (K2 + 1e-3) ** pente
    n = np.fft.irfft2(f, (N, N)).astype(np.float32)
    return (n - n.mean()) / n.std()


def simuler(graine):
    rng = np.random.default_rng(graine)
    vx, vy, t, s = (np.zeros((N, N), np.float32) for _ in range(4))
    cx = cy = N / 2
    r = np.hypot(X - cx, Y - cy)
    b = bruit(rng, 0.75, 5)
    t = np.clip(1.45 - r / (N * 0.1) + 0.85 * b * (r < N * 0.2), 0, 1.25).astype(np.float32)
    a = np.arctan2(Y - cy, X - cx)
    jets = 1 + 0.6 * np.sin(a * 3 + rng.uniform(0, 6)) + 0.45 * np.sin(a * 7 + rng.uniform(0, 6))
    f = 3.4 * np.exp(-((r / (N * 0.13)) ** 2)) * jets
    # de la turbulence dès le départ, à deux échelles
    q = 9 * bruit(rng, 1.0, 12) + 3.5 * bruit(rng, 0.8, 3)
    q *= np.exp(-((r / (N * 0.2)) ** 2))
    vx, vy = (f * np.cos(a) + np.gradient(q, axis=0)).astype(np.float32), (f * np.sin(a) - np.gradient(q, axis=1)).astype(np.float32)
    bord = np.clip(np.minimum(np.minimum(X, N - 1 - X), np.minimum(Y, N - 1 - Y)) / (N * 0.07), 0, 1)
    images = []
    pas = 2
    for k in range(IMAGES * pas):
        q = k / (IMAGES * pas)
        source = 0.045 * t * np.exp(-q * 7)
        froid = 0.0042 + 0.009 * q
        monte = 0.006
        # poussée d'Archimède (y vers le bas), et tourbillons ravivés
        vy -= monte * t
        w = np.gradient(vy, axis=1) - np.gradient(vx, axis=0)
        m = np.abs(w)
        gx, gy = np.gradient(m, axis=1), np.gradient(m, axis=0)
        l = np.hypot(gx, gy) + 1e-4
        force = 0.6
        vx += force * (gy / l) * w
        vy -= force * (gx / l) * w
        vx, vy = projeter(vx, vy, source)
        vx, vy = porter(vx, vx, vy, 1.0) * 0.994 * bord, porter(vy, vx, vy, 1.0) * 0.994 * bord
        avant = t
        t = np.clip(porter(t, vx, vy, 1.0) - froid * (0.35 + 1.1 * avant), 0, 1.3) * bord
        s = porter(s, vx, vy, 1.0) * 0.986 * bord + 0.034 * np.clip(t, 0, 1) * (t < 0.55)
        if k % pas == pas - 1:
            images.append((t.copy(), s.copy()))
    return images


def planche(couches):
    p = np.zeros((SORTIE * 8, SORTIE * 8, 3), np.float32)
    for k in range(IMAGES):
        T = np.stack([c[k][0] for c in couches])
        S = np.stack([c[k][1] for c in couches])
        # épaisseur : la tranche la plus chaude domine, les autres la nourrissent
        chaud = 1 - np.prod(1 - np.clip(T, 0, 1) * 0.72, axis=0)
        chaud = np.clip(0.55 * T.max(0) + 0.5 * chaud, 0, 1)
        suie = 1 - np.exp(-S.sum(0) * 0.9)
        for c, f in enumerate((chaud, suie)):
            im = Image.fromarray((np.clip(f, 0, 1) * 65535).astype(np.float32))
            j, i = divmod(k, 8)
            p[j * SORTIE:(j + 1) * SORTIE, i * SORTIE:(i + 1) * SORTIE, c] = np.asarray(im.resize((SORTIE, SORTIE), Image.LANCZOS)) / 65535
    return p


def tourne(f, x, y):
    """lecture sans bord : ce qui sort d'un côté rentre de l'autre"""
    i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    u, v = (x - i).astype(np.float32), (y - j).astype(np.float32)
    n = f.shape[0]
    i, j, k, l = i % n, j % n, (i + 1) % n, (j + 1) % n
    return (f[j, i] * (1 - u) + f[j, k] * u) * (1 - v) + (f[l, i] * (1 - u) + f[l, k] * u) * v


def voile(graine, n=512):
    """nappe de filaments : de la chaleur portée par une turbulence, quatre fois plus longue que haute une fois posée"""
    rng = np.random.default_rng(graine)
    kx, ky = np.fft.fftfreq(n)[None, :] * 2 * np.pi, np.fft.fftfreq(n)[:, None] * 2 * np.pi
    k2 = kx**2 + ky**2
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)

    def champ(pente, coupe):
        f = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * np.exp(-k2 * coupe) / (k2 + 8e-4) ** pente).real
        return ((f - f.mean()) / f.std()).astype(np.float32)

    psi, psi2, t = champ(1.25, 6), champ(1.25, 6), np.clip(champ(0.8, 12) * 0.5 + 0.45, 0, 1.4)
    apport = t.copy()
    pas = 70
    for k in range(pas):
        a = k / pas * np.pi / 2
        p = 46 * (psi * np.cos(a) + psi2 * np.sin(a))
        vx = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / 2
        vy = -(np.roll(p, -1, 1) - np.roll(p, 1, 1)) / 2
        t = tourne(t, x - vx, y - vy) * 0.988 + apport * 0.012
    t = (t - np.percentile(t, 2)) / (np.percentile(t, 99.5) - np.percentile(t, 2))
    return np.clip(t, 0, 1)


if __name__ == '__main__':
    sortie = sys.argv[1] if len(sys.argv) > 1 else 'public/textures'
    with Pool(4) as pool:  # une tranche par cœur
        v = pool.apply_async(voile, (5,))
        p = planche(pool.map(simuler, [7 + 101 * i for i in range(TRANCHES)]))
        v = v.get()
    Image.fromarray((np.clip(p, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{sortie}/feu-bouffee.webp', quality=92, method=6, use_sharp_yuv=True)
    Image.fromarray((v * 255 + 0.5).astype(np.uint8)).save(f'{sortie}/feu-voile.webp', quality=90, method=6)
