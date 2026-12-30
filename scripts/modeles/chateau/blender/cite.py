# CHÂTEAU-CITÉ, étape 1 : la silhouette (23/12/2026, choix de l'utilisateur). Volumes simples sur le vrai relief du Sommet
# givré, d'après captures/references-realisme/cible-vue-de-haut.webp : éperon de falaise, trois terrasses, donjon carré à
# flèche, tours fines, pont à grandes arches, chutes d'eau. Ne touche pas au jeu.
#   Blender --background --factory-startup --python cite.py -- <dossier> [vues]
# Repère : origine au centre du château (monde −264, −1852) ; x vers l'est, y vers le nord, z = altitude (m).
import bpy, math, random, sys
import numpy as np
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
DOS = ARGS[0]
CX, CZ = -264, -1852
Z1, Z2, Z3 = 146, 170, 194  # ville basse, palais, donjon
T1 = [(-176, 26), (-150, 72), (-66, 96), (60, 98), (146, 70), (180, 18), (168, -54), (112, -106), (30, -130), (-68, -128), (-140, -98), (-184, -38)]
T2 = [(-106, 46), (-44, 66), (58, 66), (108, 42), (122, -2), (102, -52), (42, -76), (-42, -78), (-96, -56), (-122, -8)]
T3 = [(-54, 42), (50, 44), (64, 12), (56, -28), (22, -44), (-28, -44), (-60, -24), (-64, 14)]
BUTTE = [(312, 44), (338, 74), (392, 62), (440, 84), (468, 30), (420, -6), (408, -52), (352, -34), (322, -50), (302, -4)]  # falaise d'en face, bout du grand pont
BUTTE2 = [(232, -184), (262, -176), (284, -190), (322, -184), (306, -214), (270, -218), (252, -236), (230, -222)]  # rocher du petit pont
OX = -34  # le donjon domine l'ouest ; la cité descend vers l'est et le pont
T3 = [(x + OX, y) for x, y in T3]
T1, T2, T3, BUTTE, BUTTE2 = (p[::-1] for p in (T1, T2, T3, BUTTE, BUTTE2))
random.seed(7)

# ------------------------------------------------------------------ maillages par matière
M = {}
def ajoute(mat, vs, fs):
    V, F = M.setdefault(mat, ([], []))
    n = len(V)
    V.extend(vs)
    F.extend([tuple(n + i for i in f) for f in fs])

def prisme(mat, pts, z0, z1, haut=None, bas=False):
    """pts : contour (sens direct) en bas ; haut : contour en haut (même nombre)"""
    n = len(pts)
    h = haut or pts
    fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]
    if bas: fs.append(tuple(range(n - 1, -1, -1)))
    ajoute(mat, [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in h], fs)

def rect(cx, cy, w, d, a=0.0):
    c, s = math.cos(a), math.sin(a)
    return [(cx + c * x - s * y, cy + s * x + c * y) for x, y in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]
def boite(mat, cx, cy, w, d, z0, z1, a=0.0): prisme(mat, rect(cx, cy, w, d, a), z0, z1, bas=True)
def rond(cx, cy, r, n, a=0.0): return [(cx + r * math.cos(a + 2 * math.pi * i / n), cy + r * math.sin(a + 2 * math.pi * i / n)) for i in range(n)]
def tronc(mat, cx, cy, r0, r1, z0, z1, n=14, a=0.0): prisme(mat, rond(cx, cy, r0, n, a), z0, z1, rond(cx, cy, r1, n, a))

def fleche(cx, cy, r, z, h, n=12, mat='ardoise', a=0.0, creux=.13):
    """toit pointu à égout évasé et flanc à peine creusé, épi doré"""
    pr = [(1.12, 0), (.9, .07), (.56 - creux * .5, .38), (.26 - creux * .3, .7), (.03, 1)]
    for (a0, b0), (a1, b1) in zip(pr, pr[1:]): tronc(mat, cx, cy, r * a0, r * a1, z + h * b0, z + h * b1, n, a)
    tronc('or', cx, cy, .28, .1, z + h, z + h + max(2.5, h * .1), 5)

def pignon(mat_t, mat_m, cx, cy, w, d, z0, zm, hc, a=0.0):
    """corps de bâtiment : murs jusqu'à zm, toit à deux pans (faîte le long de d)"""
    boite(mat_m, cx, cy, w, d, z0, zm, a)
    c, s = math.cos(a), math.sin(a)
    p = lambda x, y, z: (cx + c * x - s * y, cy + s * x + c * y, z)
    W, D = w / 2 + .7, d / 2 + .5
    ajoute(mat_t, [p(-W, -D, zm - .3), p(W, -D, zm - .3), p(W, D, zm - .3), p(-W, D, zm - .3), p(0, -D, zm + hc), p(0, D, zm + hc)], [(0, 4, 5, 3), (1, 2, 5, 4), (0, 3, 2, 1)])
    ajoute(mat_m, [p(-w / 2, -D - .05, zm - .3), p(w / 2, -D - .05, zm - .3), p(0, -D - .05, zm + hc * .93), p(-w / 2, D + .05, zm - .3), p(w / 2, D + .05, zm - .3), p(0, D + .05, zm + hc * .93)], [(0, 1, 2), (4, 3, 5)])

def ogive(mat, x, y, nx, ny, w, z0, h, dehors=.12):
    """baie en ogive plaquée sur un mur de normale (nx, ny)"""
    tx, ty = -ny, nx
    pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h * .62), (w * .3, h * .83), (0, h), (-w * .3, h * .83), (-w / 2, h * .62)]
    ajoute(mat, [(x + nx * dehors + tx * u, y + ny * dehors + ty * u, z0 + v) for u, v in pts], [tuple(range(len(pts)))])

def tour(cx, cy, z0, z1, r, hc, n=14, creneaux=True, baies=2, mat='pierre'):
    tronc(mat, cx, cy, r * 1.16, r, z0, z0 + (z1 - z0) * .22, n)
    tronc(mat, cx, cy, r, r * .95, z0 + (z1 - z0) * .22, z1, n)
    for k in (.45, .72): tronc('pierre2', cx, cy, r * 1.05, r * 1.05, z0 + (z1 - z0) * k, z0 + (z1 - z0) * k + .8, n)
    tronc('pierre2', cx, cy, r * .95, r * 1.24, z1, z1 + r * .4, n)
    tronc(mat, cx, cy, r * 1.24, r * 1.24, z1 + r * .4, z1 + r * .4 + 1.6, n)
    zc = z1 + r * .4 + 1.6
    if creneaux:
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n
            boite(mat, cx + math.cos(a) * r * 1.14, cy + math.sin(a) * r * 1.14, 1.0, r * .34, zc, zc + 1.5, a)
    tronc(mat, cx, cy, r * .88, r * .88, zc, zc + r * .55, n)
    if hc: fleche(cx, cy, r * .98, zc + r * .5, hc, n)
    for k in range(baies):
        for i in range(5):
            a = -math.pi * (.08 + .21 * i) + .1 * k
            ogive('vitrail' if (i + k) % 3 else 'ombre', cx + math.cos(a) * r * .97, cy + math.sin(a) * r * .97, math.cos(a), math.sin(a), r * .2, z0 + (z1 - z0) * (.52 + .24 * k), r * .62, .25)

def tour_carree(cx, cy, z0, z1, l, hc, a=0.0):
    prisme('pierre', rect(cx, cy, l * 1.14, l * 1.14, a), z0, z0 + 14, rect(cx, cy, l, l, a)); boite('pierre', cx, cy, l, l, z0 + 14, z1, a)
    for k in (.4, .7, 1): boite('pierre2', cx, cy, l * 1.08, l * 1.08, z0 + (z1 - z0) * k - 1, z0 + (z1 - z0) * k, a)
    boite('pierre', cx, cy, l * 1.16, l * 1.16, z1, z1 + 2.4, a)
    for k in range(4):
        b = a + k * math.pi / 2; c, s = math.cos(b), math.sin(b)
        for u in (-.2, .2): ogive('vitrail', cx + c * l / 2 - s * u * l, cy + s * l / 2 + c * u * l, c, s, l * .2, z0 + (z1 - z0) * .74, (z1 - z0) * .2, .2)
        ex, ey = cx + (c - s) * l * .56, cy + (s + c) * l * .56; tronc('pierre2', ex, ey, .3, l * .15, z1 - 6, z1 - 1, 8); tronc('pierre', ex, ey, l * .15, l * .15, z1 - 1, z1 + 7, 8); fleche(ex, ey, l * .16, z1 + 7, hc * .42, 8)
    prisme('ardoise', rect(cx, cy, l * 1.04, l * 1.04, a), z1 + 2.4, z1 + 2.4 + hc * .3, rect(cx, cy, l * .6, l * .6, a)); fleche(cx, cy, l * .4, z1 + 2.4 + hc * .28, hc * .8, 4, a=a + math.pi / 4)

def rempart(poly, z0, z1, pas=15.0, arcades=True, ep=4.0):
    """mur le long d'un contour direct : parapet crénelé, contreforts, arcades aveugles, corniche"""
    n = len(poly)
    for i in range(n):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
        L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = uy, -ux; a = math.atan2(uy, ux)
        mx, my = (ax + bx) / 2, (ay + by) / 2
        boite('pierre', mx - nx * ep / 2, my - ny * ep / 2, L + 1, ep, z0, z1 + 2.2, a)
        boite('pierre2', mx, my, L + 1, 1.6, z1 - .6, z1 + .4, a)
        k = int(L // 3.4)
        for j in range(k):
            t = (j + .5) / k * L
            boite('pierre', ax + ux * t - nx * .5, ay + uy * t - ny * .5, 1.9, 1.1, z1 + 2.2, z1 + 3.9, a)
        k = max(1, round(L / pas))
        for j in range(k + 1):
            t = j / k * L
            q = rect(ax + ux * t + nx * 1.2, ay + uy * t + ny * 1.2, 3.0, 5.2, a); h = rect(ax + ux * t + nx * .3, ay + uy * t + ny * .3, 2.4, 2.4, a)
            prisme('pierre2', q, z0, z1 - 9, rect(ax + ux * t + nx * .8, ay + uy * t + ny * .8, 2.8, 3.6, a)); prisme('pierre2', rect(ax + ux * t + nx * .8, ay + uy * t + ny * .8, 2.8, 3.6, a), z1 - 9, z1 - 3, h)
        if arcades:
            for j in range(k):
                t = (j + .5) / k * L
                for u in (-3.1, 3.1):
                    ogive('ombre', ax + ux * (t + u), ay + uy * (t + u), nx, ny, 4.2, z1 - 18, 13.5)

def dans(poly, x, y):
    r = False
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i], poly[i - 1]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: r = not r
    return r

def dist(poly, X, Y):
    """distance signée au contour (négative dedans), tableaux numpy"""
    D = np.full(X.shape, 1e9); I = np.zeros(X.shape, bool)
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i], poly[i - 1]
        t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
        D = np.minimum(D, np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)))
        if ay != by: I ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
    return np.where(I, -D, D)

# ------------------------------------------------------------------ relief : le vrai, puis l'éperon
def bruit(X, Y, L, g):
    rng = np.random.default_rng(g); T = rng.random((64, 64))
    u, v = X / L + 1000, Y / L + 1000; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); t = lambda p, q: T[(i + p) % 64, (j + q) % 64]
    return (t(0, 0) * (1 - a) + t(1, 0) * a) * (1 - b) + (t(0, 1) * (1 - a) + t(1, 1) * a) * b
pas = 3.0
xs, ys = np.arange(-560, 640, pas), np.arange(-640, 440, pas)
X, Y = np.meshgrid(xs, ys)
S = np.fromfile(DOS + '/site.bin', '<f4').reshape(351, 351)
fi, fj = (X + CX + 964) / 4, (CZ - Y + 2552) / 4
i, j = np.clip(np.floor(fi).astype(int), 0, 349), np.clip(np.floor(fj).astype(int), 0, 349); a, b = np.clip(fi - i, 0, 1), np.clip(fj - j, 0, 1)
H0 = (S[j, i] * (1 - a) + S[j, i + 1] * a) * (1 - b) + (S[j + 1, i] * (1 - a) + S[j + 1, i + 1] * a) * b
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
d1 = dist(T1, X, Y)
R = bruit(X, Y, 34, 1) * .6 + bruit(X, Y, 13, 2) * .28 + bruit(X, Y, 6, 3) * .12
# vallée dégagée devant (sud) et sous le pont (est) : le relief n'y dépasse plus un plafond qui descend vers la plaine
devant = sm(.15, .75, (-Y * .9 + X * .35) / np.maximum(np.hypot(X, Y), 1))
plafond = 92 - 26 * sm(20, 240, d1) + 16 * (R - .5)
part = devant * (1 - sm(230, 430, d1))
H = H0 * (1 - part) + np.minimum(H0, plafond) * part
def eperon(H, poly, z, large):
    d = dist(poly, X, Y) + (R - .5) * 26 * sm(0, 14, np.abs(dist(poly, X, Y)))
    t = np.clip(d / large, 0, 1)
    k = 1 - (.82 * sm(0, .30, t) + .18 * t ** .8)  # paroi franche, puis éboulis
    return np.where(d <= 0, z, np.maximum(H, H + (z - H) * k))
bosse = (bruit(X, Y, 60, 5) - .5) * 22 + (R - .5) * 12
H = eperon(H, BUTTE, 146 + bosse * sm(0, 40, np.hypot(X - 318, Y - 13) - 14), 52); H = eperon(H, BUTTE2, 112 + bosse * sm(0, 26, np.hypot(X - 240, Y + 204) - 10), 40); H = eperon(H, T1, Z1 - 21, 44); H = np.where(d1 < -3, Z1, H)
CHUTES = ((-126, -106, 9), (62, -120, 7), (206, 8, 10), (292, 8, 9))  # x, y, largeur : gorge taillée, l'eau tombe à pic
for x, y, l in CHUTES:
    q = math.hypot(x, y); ux, uy = (x / q, y / q) if x < 200 else (0, -1)
    lo, tr = (X - x) * ux + (Y - y) * uy, np.abs((X - x) * -uy + (Y - y) * ux)
    g = sm(l * 2.2, l * .7, tr) * sm(3, 9, lo) * (1 - sm(60, 130, lo)); H = H * (1 - g) + np.minimum(H, 58 + 8 * R) * g
H = np.where(dist(T2, X, Y) < -3, Z2, H); H = np.where(dist(T3, X, Y) < -3, Z3, H)
def sol(x, y): return float(H[int(np.clip(round((y + 640) / pas), 0, len(ys) - 1)), int(np.clip(round((x + 560) / pas), 0, len(xs) - 1))])

# ------------------------------------------------------------------ la cité
TRACE = []  # places de la cité, relues par cite_ville.py
def trace(f):
    def g(*a, **k): TRACE.append([f.__name__, [v for v in a if not isinstance(v, str)], k, [v for v in a if isinstance(v, str)]]); return f(*a, **k)
    return g
tour, tour_carree, pignon = trace(tour), trace(tour_carree), trace(pignon)
rempart(T1, Z1 - 34, Z1, 17); rempart(T2, Z1 - 2, Z2, 14); rempart(T3, Z2 - 2, Z3, 12)
for q, (x, y) in enumerate(T1): tronc('pierre', x, y, 9, 6.6, Z1 - 74, Z1 - 34, 14); tour(x, y, Z1 - 36, Z1 + (15 if q % 2 else 9), 6.4 if q % 2 else 5.2, 17 if q % 2 else 13, baies=1)
for q in (0, 2, 3, 4, 5, 6, 7, 8, 9): tour(*T2[q], Z1 - 2, Z2 + (22 if q in (5, 8) else 12), 5.6 if q in (5, 8) else 4.6, 22 if q in (5, 8) else 16, baies=1)

# donjon : trois étages carrés qui se retirent, tourelles d'angle, beffroi octogonal ajouré, flèche
DX, DY = OX, 8
def etage(l, z0, z1, rt, ht, hf, baies, gable):
    boite('pierre', DX, DY, l, l, z0, z1)
    for s in (z0 + (z1 - z0) * .3, z1 - 1.2): boite('pierre2', DX, DY, l + 1.4, l + 1.4, s, s + 1.2)
    for k in range(4):
        a = k * math.pi / 2; c, s = round(math.cos(a)), round(math.sin(a))
        ex, ey = DX + (c - s) * l / 2, DY + (s + c) * l / 2
        tronc('pierre', ex, ey, rt * 1.1, rt, z0, z1 + ht, 8, math.pi / 8); tronc('pierre2', ex, ey, rt, rt * 1.25, z1 + ht, z1 + ht + 1.6, 8, math.pi / 8)
        tronc('pierre', ex, ey, rt * .9, rt * .9, z1 + ht + 1.6, z1 + ht + 5, 8, math.pi / 8); fleche(ex, ey, rt * 1.05, z1 + ht + 5, hf, 8, a=math.pi / 8)
        for u in baies: ogive('vitrail', DX + c * l / 2 - s * u, DY + s * l / 2 + c * u, c, s, l * .13, z0 + (z1 - z0) * .36, (z1 - z0) * .5, .3)
        if gable: # pignon de façade
            w = l * .5; q = [(-w / 2, 0), (w / 2, 0), (0, gable)]
            for o in (l / 2 + .75, l / 2 - 3): ajoute('pierre', [(DX + c * o - s * u, DY + s * o + c * u, z1 + v) for u, v in q], [(0, 1, 2)] if o > l / 2 else [(2, 1, 0)])
            ajoute('ardoise', [(DX + c * o - s * u, DY + s * o + c * u, z1 + v) for o in (l / 2 + .75, 0) for u, v in q], [(0, 2, 5, 3), (1, 4, 5, 2)])
    prisme('ardoise', rect(DX, DY, l - 2, l - 2), z1, z1 + 5, rect(DX, DY, l * .7, l * .7))
etage(42, Z3, Z3 + 46, 5.0, 8, 24, (-11, 0, 11), 13)
etage(29, Z3 + 46, Z3 + 80, 3.4, 6, 18, (-6.5, 6.5), 9)
zb = Z3 + 80
tronc('pierre', DX, DY, 12.5, 12, zb, zb + 20, 8, math.pi / 8); tronc('pierre2', DX, DY, 12, 14.4, zb + 20, zb + 22, 8, math.pi / 8)
for k in range(8):
    a = k * math.pi / 4; ogive('vitrail', DX + math.cos(a) * 11.4, DY + math.sin(a) * 11.4, math.cos(a), math.sin(a), 4.6, zb + 4, 13.5, .35)
    b = a + math.pi / 8; tronc('pierre', DX + math.cos(b) * 13.2, DY + math.sin(b) * 13.2, 1.1, .9, zb + 6, zb + 26, 6); fleche(DX + math.cos(b) * 13.2, DY + math.sin(b) * 13.2, 1.3, zb + 26, 7, 6)
fleche(DX, DY, 11.6, zb + 22, 62, 8, a=math.pi / 8, creux=.1)

# palais haut : nef, logis et tours de hauteurs différentes autour du donjon
pignon('ardoise', 'pierre', OX - 39, -8, 17, 44, Z3, Z3 + 24, 17); pignon('ardoise', 'pierre', OX + 40, 4, 17, 38, Z3, Z3 + 19, 15); pignon('ardoise', 'pierre', OX + 2, -27, 14, 26, Z3, Z3 + 17, 12)
for u in range(-3, 4): ogive('vitrail', OX - 47.5, -8 + u * 6, -1, 0, 2.6, Z3 + 6, 13); ogive('vitrail', OX + 48.5, 4 + u * 5, 1, 0, 2.4, Z3 + 5, 11)
ogive('vitrail', OX - 39, -30.6, 0, -1, 5, Z3 + 9, 19); ogive('bois', OX + 2, -40.6, 0, -1, 6, Z3, 11); ogive('vitrail', OX + 40, -15.6, 0, -1, 4.4, Z3 + 6, 15)
tour(OX - 52, 30, Z3 - 4, Z3 + 76, 6.4, 31); tour(OX + 46, 32, Z3 - 4, Z3 + 50, 6.2, 26); tour(OX - 52, -34, Z3 - 4, Z3 + 36, 5.0, 22); tour(OX + 56, -20, Z3 - 4, Z3 + 28, 5.0, 20); tour(OX + 20, -40, Z3 - 4, Z3 + 20, 3.8, 15); tour(OX - 18, -40, Z3 - 4, Z3 + 20, 3.8, 15)

# palais bas : ailes le long des remparts, jardins
for x, y, w, d, h, t, an in ((-92, -46, 14, 40, 13, 11, 1.12), (62, -50, 15, 50, 17, 13, -1.12), (60, 36, 16, 66, 20, 14, 1.5), (-104, 16, 13, 34, 12, 10, -.1), (-20, 57, 13, 60, 12, 10, math.pi / 2)): pignon('ardoise', 'pierre', x, y, w, d, Z2, Z2 + h, t, an)
for k in range(-3, 4): ogive('vitrail', 60 + k * 8, 27.5 + k * .55, .07, -1, 3, Z2 + 5, 12, .5)
tour_carree(98, 10, Z2 - 4, Z2 + 44, 19, 34, .1); tour_carree(40, -8, Z2 - 4, Z2 + 26, 13, 24)
for x, y in ((62, -8), (74, 2), (70, -22), (84, -14), (-62, -58), (-108, -16)): tronc('arbre', x, y, 3.4, 4.6, Z2 + 1, Z2 + 6, 9); tronc('arbre', x, y, 4.6, 1.4, Z2 + 6, Z2 + 11, 9)
tour(-8.5, -76, Z1 - 2, Z2 + 9, 4.4, 13, baies=1); tour(12, -76, Z1 - 2, Z2 + 9, 4.4, 13, baies=1); ogive('bois', 1.8, -77, 0, -1, 8, Z1, 14, 4.2); tour_carree(-52, -124, Z1 - 30, Z1 + 26, 12, 20); tour_carree(110, 84, Z1 - 30, Z1 + 22, 12, 20)

# ville basse : maisons serrées, toits bruns ; arbres dans les vides
places = []
for _ in range(5000):
    x, y = random.uniform(-180, 178), random.uniform(-126, 94)
    if not dans([(u * .93, v * .92) for u, v in T1], x, y) or dans([(u * 1.1, v * 1.13) for u, v in T2], x, y) or (abs(x - 2) < 7 and y < 0): continue
    if any(math.hypot(x - u, y - v) < 11.5 for u, v in places): continue
    places.append((x, y))
    a = math.atan2(y, x) + random.choice((0, math.pi / 2)) + random.uniform(-.15, .15)
    if random.random() < .16: tronc('arbre', x, y, 3.6, 4.4, Z1 + 1, Z1 + 5, 8); tronc('arbre', x, y, 4.4, 1.2, Z1 + 5, Z1 + 10, 8); continue
    w, d, h = random.uniform(6.5, 8.5), random.uniform(8.5, 12), random.uniform(6, 11)
    pignon(random.choice(('tuile', 'tuile', 'tuile2', 'ardoise')), 'crepi', x, y, w, d, Z1 - .5, Z1 + h, random.uniform(5, 7), a)
    c, s = math.cos(a), math.sin(a)
    for sg in (1, -1): ogive('vitrail', x + s * (d / 2 + .5) * sg, y - c * (d / 2 + .5) * sg, s * sg, -c * sg, 1.4, Z1 + 3, 2.6, .2)
    if random.random() < .4: boite('pierre2', x + c * w * .25, y + s * w * .25, 1.1, 1.1, Z1 + h, Z1 + h + 7, a)

# ponts à grandes arches : piles fines, tablier, parapet
def pont(ax, ay, bx, by, z, n, l, zfond):
    L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L; an = math.atan2(uy, ux); nx, ny = -uy, ux; v = L / n; ep = v * .2
    boite('pierre', (ax + bx) / 2, (ay + by) / 2, L + 14, l, z - 3, z, an)
    for s in (1, -1): boite('pierre2', (ax + bx) / 2 + nx * l / 2 * s, (ay + by) / 2 + ny * l / 2 * s, L + 14, .9, z - 1, z + 1.4, an)
    for k in range(n + 1):
        t = k * v; boite('pierre', ax + ux * t, ay + uy * t, ep, l * .9, zfond, z - 3, an); prisme('pierre2', rect(ax + ux * t, ay + uy * t, ep * 1.7, l * 1.25, an), zfond, zfond + 26, rect(ax + ux * t, ay + uy * t, ep * 1.1, l, an))
    for k in range(n): # tympan : au-dessus de l'ogive
        q = 9; r = (v - ep) / 2
        for f in range(q):
            u0, u1 = -r + 2 * r * f / q, -r + 2 * r * (f + 1) / q; h0, h1 = (r * 1.25 * (1 - abs(u / r) ** 1.7) for u in (u0, u1)); m = (k + .5) * v; P = []
            for u, h in ((u0, h0), (u1, h1)):
                for s in (1, -1): P += [(ax + ux * (m + u) + nx * l * .45 * s, ay + uy * (m + u) + ny * l * .45 * s, zz) for zz in (z - 3 - r * 1.25 + h - 1, z - 3)]
            ajoute('pierre', P, [(0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2)])
pont(176, 14, 312, 12, Z1 + 1, 6, 9, 52); pont(148, -128, 240, -204, 113, 4, 7, 48)
tour(182, 26, Z1 - 30, Z1 + 20, 5, 18, baies=1); tour(182, 2, Z1 - 30, Z1 + 20, 5, 18, baies=1); tour(318, 26, Z1 - 10, Z1 + 15, 4.6, 16, baies=1); tour(318, 0, Z1 - 10, Z1 + 15, 4.6, 16, baies=1)

# chutes d'eau : au pied des remparts et sous le grand pont
for x, y, l in CHUTES:
    q = math.hypot(x, y); ux, uy = (x / q, y / q) if x < 200 else (0, -1); z = Z1 - 24 if x < 200 else 128; P = []; F = []
    for k in range(25): # parabole de départ, puis à pic
        t = k / 24; o = 1 + 11 * math.sqrt(t); zz = z + (54 - z) * t ** 1.15; w = l / 2 * (1 + .5 * t)
        P += [(x + ux * o - uy * w, y + uy * o + ux * w, zz), (x + ux * o + uy * w, y + uy * o - ux * w, zz)]
        if k: F.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    ajoute('eau', P, F)
    tronc('eau', x + ux * 14, y + uy * 14, l * 1.6, l * 1.9, 54, 62, 12); ogive('ombre', x, y, ux, uy, l * 1.2, z - 2, 9, .4)
# bannières, sapins au pied des falaises
for x, y in ((OX - 22, -48.6), (OX + 26, -47.6)): boite('tissu', x, y, 3.4, .3, Z2 + 6, Z2 + 20)
for _ in range(9000):
    x, y = random.uniform(-520, 600), random.uniform(-600, 200); h = sol(x, y)
    if h < 8 or dans([(u * 1.04, v * 1.04) for u, v in T1], x, y) or max(abs(sol(x + 6, y) - h), abs(sol(x, y + 6) - h)) > 4.5 or math.sin(x / 47) + math.sin(y / 39 + 1) + random.uniform(-.7, .7) < .35: continue
    k = random.uniform(.45, 1.1); tronc('arbre', x, y, 3.2 * k, .1, h, h + 15 * k, 6)

import json
json.dump(dict(appels=TRACE, T1=T1, T2=T2, T3=T3, BUTTE=BUTTE, BUTTE2=BUTTE2, CHUTES=CHUTES), open(DOS + '/plan.json', 'w'))

# ------------------------------------------------------------------ scène
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 3294 for i in (1, 3, 5)) + (1,)
COUL = dict(pierre='#c3a57c', pierre2='#a4875f', ombre='#54442f', ardoise='#3d4d68', or_='#e0ac3c', vitrail='#e79a3a', bois='#5a3a22', crepi='#cdb48c', tuile='#8b4c33', tuile2='#6f4030', eau='#eaf6fb', tissu='#b2242c', arbre='#35552b')
def matiere(nom):
    m = bpy.data.materials.new(nom); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c = lin(COUL['or_' if nom == 'or' else nom])
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = .85
    if nom in ('pierre', 'pierre2', 'crepi', 'ardoise', 'tuile', 'tuile2', 'arbre'): # coulures et assises : la couleur varie avec la hauteur et la place
        N, K = m.node_tree.nodes, m.node_tree.links; g = N.new('ShaderNodeNewGeometry'); z = N.new('ShaderNodeVectorMath'); z.operation = 'MULTIPLY'; z.inputs[1].default_value = (.35, .35, .09) if nom != 'arbre' else (.05, .05, .05)
        t = N.new('ShaderNodeTexNoise'); t.inputs['Detail'].default_value = 6; q = N.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = .32; q.color_ramp.elements[1].position = .7
        q.color_ramp.elements[0].color = tuple(v * .58 for v in c[:3]) + (1,); q.color_ramp.elements[1].color = tuple(min(1, v * 1.28) for v in c[:3]) + (1,)
        K.new(g.outputs['Position'], z.inputs[0]); K.new(z.outputs[0], t.inputs['Vector']); K.new(t.outputs[0], q.inputs[0]); K.new(q.outputs[0], b.inputs['Base Color'])
    if nom in ('vitrail', 'eau'): b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = (.55 if nom == 'vitrail' else .3)
    return m
nt = 0
for nom, (V, F) in M.items():
    me = bpy.data.meshes.new(nom); me.from_pydata(V, [], F); me.validate(); me.materials.append(matiere(nom)); nt += len(me.polygons); sc.collection.objects.link(bpy.data.objects.new(nom, me))
gy, gx = np.gradient(H, pas); pente = np.hypot(gx, gy)
herbe = 1 - sm(.55, 1.0, pente + (R - .5) * .5); neige = sm(150, 200, H + (R - .5) * 60) * (1 - sm(.5, .9, pente)) * (dist(T1, X, Y) > 0)
roc = np.array(lin('#a89a86'))[:3] * (.62 + .62 * R)[..., None]; roc = roc * (1 - .22 * (np.sin(H / 3.1 + R * 9) > .55))[..., None]
C = roc * (1 - herbe[..., None]) + np.array(lin('#6f9440'))[:3] * (.75 + .5 * R)[..., None] * herbe[..., None]; pave = dist(T1, X, Y) < 0
C = np.where(pave[..., None], np.array(lin('#b5a688'))[:3], C); C = C * (1 - neige[..., None]) + .85 * neige[..., None]; C[H < 1] = lin('#2f6d94')[:3]
np.savez_compressed(DOS + '/relief.npz', H=np.maximum(np.where(d1 < -9, Z1 - 1, np.where(d1 < 4, np.minimum(H, Z1 - 23), H)), 0).astype('f4'), C=C.astype('f4'), xs=xs, ys=ys)
nx, ny = len(xs), len(ys); idx = np.arange(nx * ny).reshape(ny, nx)
me = bpy.data.meshes.new('relief'); me.from_pydata(np.stack([X, Y, np.maximum(H, 0)], -1).reshape(-1, 3).tolist(), [], np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4).tolist())
at = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([C, np.ones(C.shape[:2] + (1,))], -1).astype('f4').ravel())
m = bpy.data.materials.new('relief'); m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'teinte'; m.node_tree.links.new(n.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
me.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('relief', me))
so = bpy.data.lights.new('soleil', 'SUN'); so.energy = 4.6; so.color = (1, .82, .58); so.angle = .01; o = bpy.data.objects.new('soleil', so); o.rotation_euler = Vector((.62, .5, -.55)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
w = bpy.data.worlds.new('ciel'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .6, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in type(sc.render).bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.eevee.use_shadows = True if hasattr(sc.eevee, 'use_shadows') else None
sc.view_settings.view_transform = 'Standard'; sc.eevee.taa_render_samples = 24
sc.render.resolution_x, sc.render.resolution_y = 1100, 700; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
VUES = dict(face=((60, -640, 190), (10, 0, 190), 30), troisquarts=((-430, -470, 260), (30, -6, 180), 34), pont=((470, -400, 200), (110, -10, 170), 36), village=((264, -1200, 62), (40, 0, 170), 38), oiseau=((-210, -330, 420), (10, 0, 170), 38))
cam = bpy.data.cameras.new('c'); cam.clip_end = 5000; cam.sensor_fit = 'VERTICAL'; oc = bpy.data.objects.new('c', cam); sc.collection.objects.link(oc); sc.camera = oc
for nom in ([v for v in ARGS[1].split(',') if v != 'plan'] if len(ARGS) > 1 else VUES):
    p, q, f = VUES[nom]; oc.location = p; oc.rotation_euler = (Vector(q) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(f)
    sc.render.filepath = f'{DOS}/{nom}.jpg'; bpy.ops.render.render(write_still=True)
print('CITE faces', nt, 'maisons', len(places))
