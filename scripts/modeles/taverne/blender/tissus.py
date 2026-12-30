"""Image commune des tissus de la taverne : tapis, chemin de table, bannières bleue, petite et violette. Laine tissée, liserés et emblème brodés, tout
calculé (emblème : embleme.py). python3 tissus.py écrit public/modeles/taverne/tissus-{couleur,relief,masques}.jpg"""
import os

import numpy as np

N = 2048
# x0, y0, x1, y1 en parts de l'image, y vers le bas ; un point de marge autour
CASES = {"tapis": (0.002, 0.002, 0.998, 0.520), "bleue": (0.002, 0.526, 0.190, 0.998), "petite": (0.196, 0.526, 0.356, 0.998), "violette": (0.362, 0.526, 0.532, 0.998), "chemin": (0.538, 0.526, 0.640, 0.998)}
TAILLE = {"tapis": (4.5, 2.35), "bleue": (0.72, 1.79), "petite": (0.42, 1.24), "violette": (0.8, 2.3), "chemin": (0.44, 2.42)}
C = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def bruit(h, w, k, g):
    r = np.random.default_rng(g)
    from PIL import Image
    a = r.random((max(2, int(h * k[0])), max(2, int(w * k[1])))).astype(np.float32)
    return np.asarray(Image.fromarray(a).resize((w, h), Image.BICUBIC))


def pas(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def peindre(nom, h, w):
    import embleme
    L, H = TAILLE[nom]
    X, Z = np.meshgrid((np.arange(w) + 0.5) / w * L, (np.arange(h) + 0.5) / h * H)
    fond, ombre, fil = {"tapis": ("a01c26", "6a0f1a", "d9b184"), "bleue": ("a3b3ba", "74858f", "f0dfc2"), "petite": ("a3202a", "6c121b", "dcb07c"), "violette": ("7d2438", "4c1628", "b98a72"), "chemin": ("a81f2a", "701019", "e6c094")}[nom]
    irr = bruit(h, w, (0.05, 0.05), 3) - 0.5
    brode = np.zeros((h, w))
    emb = lambda cx, bas, t, sx=1.0: embleme.distance((X - cx) / t / sx, (bas - Z) / t, embleme.contours()) * t
    trait = lambda d, e: pas(np.abs(d) - e, 0.0025, -0.0025)
    if nom == "tapis":
        b = np.minimum(np.minimum(X, L - X), np.minimum(Z, H - Z))
        for d, e in ((0.07, 0.012), (0.115, 0.005), (0.345, 0.005), (0.385, 0.012)):
            brode = np.maximum(brode, trait(b - d, e))
        # bordure : losanges et crosses entre les deux liserés
        for P, Q, l in ((X, np.minimum(Z, H - Z), L), (Z, np.minimum(X, L - X), H)):
            n = round((l - 0.46) / 0.235)
            u = ((P - 0.23) / (l - 0.46) * n) % 1 - 0.5
            v = (Q - 0.23) / 0.235
            los = np.abs(u) * 1.1 + np.abs(v)
            m = np.maximum(pas(np.abs(los - 0.30) - 0.045, 0.02, -0.02), pas(los - 0.12, 0.02, -0.02))
            r = np.hypot(np.abs(u) - 0.40, v)
            m = np.maximum(m, pas(np.abs(r - 0.17) - 0.035, 0.02, -0.02) * (v * np.sign(u) > -0.05))
            brode = np.maximum(brode, m * (b > 0.13) * (b < 0.33) * (Q <= b + 1e-3))
        brode = np.maximum(brode, pas(emb(L / 2, H / 2 + 0.56, 1.12, 1.75), -0.003, 0.003))
        for sx in (0.86, L - 0.86):
            brode = np.maximum(brode, pas(emb(sx, H / 2 + 0.24, 0.48, 1.2), -0.003, 0.003))
        brode *= pas(bruit(h, w, (0.09, 0.09), 8), 0.02, 0.22) * 0.9
        fonce = trait(b - 0.23, 0.10) * 0.28
    else:
        bord = np.minimum(X, L - X)
        bas = {"bleue": 0.34, "petite": 0.24, "violette": 0.40, "chemin": 0.0}[nom]
        if bas:
            y = H - bas + bas * (1 - np.abs(X - L / 2) / (L / 2))
            bord = np.minimum(bord, (y - Z) * (L / 2) / np.hypot(L / 2, bas))
        else:
            bord = np.minimum(bord, np.minimum(Z, H - Z))
        brode = trait(bord - 0.050, 0.0085)
        if nom == "chemin":
            brode = np.maximum(brode, trait(bord - 0.075, 0.0025))
            for c in (H - 0.08, H - 0.75, 0.55):
                brode = np.maximum(brode, pas(emb(L / 2, c, 0.32), -0.0015, 0.0015))
        else:
            t = {"bleue": 0.56, "petite": 0.34, "violette": 0.6}[nom]
            brode = np.maximum(brode, pas(emb(L / 2, {"bleue": H - 0.34, "petite": H * 0.60, "violette": H * 0.52}[nom], t), -0.0015, 0.0015))
        fonce = pas(bord, 0.03, 0.0) * 0.25
    p = L / w  # m par point
    T = max(0.0042, p * 4.2) * 2
    trame = (np.sin(X / T * 2 * np.pi + irr * 2) * np.sin(Z / T * 2 * np.pi + irr * 2) + 1) / 2
    fils = bruit(h, w, (0.5, 0.05), 5) * 0.5 + bruit(h, w, (0.05, 0.5), 6) * 0.5
    nappe = bruit(h, w, (0.006, 0.008), 7) * 0.6 + bruit(h, w, (0.02, 0.02), 9) * 0.4
    k = np.clip(fonce + (nappe - 0.5) * 0.7 + (fils - 0.5) * 0.9 + (1 - trame) * 0.24, 0, 1)[..., None]
    c = C(fond) * (1 - k) + C(ombre) * k
    f = C(fil) * (0.80 + 0.35 * fils[..., None]) * (0.9 + 0.2 * nappe[..., None])
    b = brode[..., None]
    return np.clip(c * (1 - b) + f * b, 0, 1), trame * 0.5 + fils * 0.7 + brode * 1.8, 0.92 - brode * 0.14, p


if __name__ == "__main__":
    from PIL import Image
    col, rel, ru = np.zeros((N, N, 3)), np.zeros((N, N, 3)), np.full((N, N), 0.9)
    rel[:] = (0.5, 0.5, 1)
    for nom, (x0, y0, x1, y1) in CASES.items():
        a, b, c, d = (round(v * N) for v in (x0, y0, x1, y1))
        im, h, r, p = peindre(nom, d - b, c - a)
        gy, gx = np.gradient(h * 0.9)
        n = np.dstack([-gx, -gy, np.ones_like(h)])  # v descend : le vert aussi
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        col[b:d, a:c], rel[b:d, a:c], ru[b:d, a:c] = im, n * 0.5 + 0.5, r
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../public/modeles/taverne")
    os.makedirs(out, exist_ok=True)
    for nom, im, q, t in (("couleur", col, 80, N), ("relief", rel, 58, N), ("masques", np.dstack([np.ones((N, N)), ru, np.zeros((N, N))]), 82, N // 4)):
        i = Image.fromarray((im * 255 + 0.5).astype(np.uint8))
        if t != N:
            i = i.resize((t, t), Image.LANCZOS)
        i.save(f"{out}/tissus-{nom}.jpg", quality=q, subsampling=0)
        print(nom, os.path.getsize(f"{out}/tissus-{nom}.jpg") // 1024, "Ko")
