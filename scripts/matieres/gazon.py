"""Gazon vu de dessus (25/12/2026, demande de l'utilisateur : « rend les textures de l'extérieur plus réaliste ») : dessiné brin par brin, sans photo.
Écrit public/textures/matieres/interieur/gazon-{couleur,relief,masques}.jpg ; 1,2 m de côté, sans raccord. Chaque brin est une lame pliée
en deux le long de sa nervure ; ceux du dessous, à l'ombre, sont plus sombres. masques : occlusion, rugosité, hauteur.
    python3 scripts/matieres/gazon.py"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

COTE, PX, SUR = 1.2, 1024, 2
N = PX * SUR
K = N / COTE  # pixels par mètre
rd = random.Random(8)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/textures/matieres/interieur")

# le fond : terre et paille courte
r = np.random.default_rng(3)
f = np.fft.fftfreq(N)
bruit = lambda e: (lambda a: (a - a.min()) / (a.max() - a.min()))(np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * np.exp(-2 * (math.pi * e) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2)))))
b = bruit(3)[:, :, None] * 0.5 + bruit(12)[:, :, None] * 0.5
fond = np.array([46, 34, 22]) * (0.6 + 0.8 * b)
couleur = Image.fromarray(fond.astype(np.uint8))
relief = Image.new("RGB", (N, N), (128, 128, 255))
masques = Image.new("RGB", (N, N), (90, 240, 0))
D = [ImageDraw.Draw(i) for i in (couleur, relief, masques)]


def normale(nx, ny):
    z = 1 / math.sqrt(1 + nx * nx + ny * ny)
    return tuple(int(255 * (0.5 + 0.5 * v)) for v in (nx * z, -ny * z, z))  # v monte, l'image descend


def tracer(quoi, pts, c):
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if x1 + i * N > 0 and x0 + i * N < N and y1 + j * N > 0 and y0 + j * N < N:
                quoi.polygon([(x + i * N, y + j * N) for x, y in pts], fill=c)


TEINTES = [((66, 92, 28), 5), ((82, 108, 36), 5), ((96, 118, 44), 3), ((58, 84, 34), 3), ((118, 128, 58), 1.2), ((150, 136, 84), 0.9), ((134, 112, 66), 0.5)]
TOTAL = 21000
for i in range(TOTAL):
    h = i / TOTAL  # du sol vers le haut
    x, y = rd.random() * N, rd.random() * N
    if rd.random() < 0.022 and h > 0.35:  # trèfle : trois folioles
        c = np.array((74, 112, 42)) * rd.uniform(0.8, 1.15) * (0.45 + 0.65 * h)
        a0, t = rd.uniform(0, 6.28), rd.uniform(0.0055, 0.009) * K
        for k in range(3):
            a = a0 + k * 2.094
            q = [(x + math.cos(a) * t * 1.02 + math.cos(w) * t * 0.92, y + math.sin(a) * t * 1.02 + math.sin(w) * t * 0.92) for w in np.linspace(0, 6.28, 12)]
            tracer(D[0], q, tuple(int(v) for v in c * (0.92 + 0.08 * k)))
            tracer(D[1], q, normale(math.cos(a) * 0.35, math.sin(a) * 0.35))
            tracer(D[2], q, (int(120 + 135 * h), 165, int(255 * h)))
            tracer(D[0], [(x, y), (x + math.cos(a - 0.12) * t * 1.7, y + math.sin(a - 0.12) * t * 1.7), (x + math.cos(a + 0.12) * t * 1.7, y + math.sin(a + 0.12) * t * 1.7)], tuple(int(v) for v in np.clip(c * 1.35, 0, 255)))
        continue
    lon, lar = rd.uniform(0.030, 0.105) * K, rd.uniform(0.0011, 0.0023) * K
    a, courbe = rd.uniform(0, 6.283), rd.uniform(-0.9, 0.9)
    sec = h < 0.35 and rd.random() < 0.5
    c = np.array(rd.choices([t for t, _ in TEINTES], [p for _, p in TEINTES])[0], float)
    if sec:
        c = np.array((128, 108, 66)) * rd.uniform(0.7, 1.1)
    c = c * rd.uniform(0.82, 1.2) * (0.40 + 0.72 * h ** 0.8)
    pend = rd.uniform(-0.5, 0.5)
    P, n = [], 5
    px, py = x, y
    for k in range(n + 1):
        t = k / n
        w = a + courbe * t
        P.append((px, py, -math.sin(w), math.cos(w), lar * (1 - t ** 2.2) + 0.25))
        px, py = px + math.cos(w) * lon / n, py + math.sin(w) * lon / n
    for k in range(n):
        (x0, y0, u0, v0, l0), (x1, y1, u1, v1, l1) = P[k], P[k + 1]
        t = (k + 0.5) / n
        eclat = 0.72 + 0.46 * t
        for s, cl in ((1, 1.10), (-1, 0.86)):  # deux moitiés, de part et d'autre de la nervure
            q = [(x0, y0), (x1, y1), (x1 + u1 * l1 * s, y1 + v1 * l1 * s), (x0 + u0 * l0 * s, y0 + v0 * l0 * s)]
            tracer(D[0], q, tuple(int(v) for v in np.clip(c * eclat * cl, 0, 255)))
            tracer(D[1], q, normale(u0 * (s * 0.55 + pend) - v0 * 0.0, v0 * (s * 0.55 + pend)))
            tracer(D[2], q, (int(np.clip(95 + 170 * h ** 0.7 * (0.75 + 0.35 * t), 0, 255)), int(150 + 40 * rd.random()), int(255 * h)))
for nom, i, q in (("couleur", couleur, 86), ("relief", relief, 84), ("masques", masques, 78)):
    i = i.resize((PX, PX) if nom != "masques" else (PX // 2, PX // 2), Image.LANCZOS)
    i.save(f"{out}/gazon-{nom}.jpg", quality=q, subsampling=0, optimize=True)
    print(nom, os.path.getsize(f"{out}/gazon-{nom}.jpg") // 1024, "Ko", np.asarray(i).mean((0, 1)).round(1))
