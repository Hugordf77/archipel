# EAUX des îles célestes : ruisseau, bord, chute qui suit la roche. Lit les fichiers du jeu (capitale.bin, archipel.bin) et écrit
# eaux.bin (JSON compressé). Blender -b -P eaux.py -- <dossier des .bin>. Repère du jeu : y vers le haut, centre de l'île.
import sys, json, gzip, struct, math, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D = sys.argv[sys.argv.index('--') + 1]; t0 = time.time()
TAILLE = {'u2': 2, 'i1': 1, 'u1': 1, 'f4': 4, 'u4': 4}

def lire(nom, garder):
    b = gzip.open(f'{D}/{nom}.bin').read(); l = struct.unpack('<I', b[:4])[0]; E = json.loads(b[4:4 + l]); o = 4 + l; G = {}
    for p in E['pieces']:
        pos = None
        for a, k, t in p['attributs']:
            if a == 'position': pos = np.frombuffer(b, '<u2', p['n'] * k, o).reshape(-1, 3) / 65535 * np.array(p['ecart']) + np.array(p['min'])
            o += -(-p['n'] * k * TAILLE[t] // 4) * 4
        tri = np.frombuffer(b, '<u4', p['tri'] * 3, o).reshape(-1, 3); o += p['tri'] * 12
        if garder(p['nom']): G[p['nom']] = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    assert o == len(b), (nom, o, len(b)); return E, G

COLS = 5
def eaux(roche, ville, n, larg, haut, rnd, pas_=48, plateau=(-30, 45), rmin=20):
    """n chutes : rangées de COLS points [x, y, z], choc (0 à 1), distance au bord (m, négative dans le ruisseau)"""
    bas_ = Vector((0, -1, 0))
    def sol(x, z, tout=False):
        h = roche.ray_cast(Vector((x, 500, z)), bas_)[0]
        if h is None: return None
        if ville and (v := ville.ray_cast(Vector((x, 500, z)), bas_)[0]) and v.y > h.y + .6: return None
        return h.y
    bords = []
    for i in range(pas_ * 3):  # bord du plateau : dernier point haut en allant vers le large
        a = i / (pas_ * 3) * math.tau; c, s = math.cos(a), math.sin(a); der = None
        for r in np.arange(rmin, 420, 2.5):
            y = sol(c * r, s * r)
            if y is not None and plateau[0] < y < plateau[1]: der = (r, y)
        if der: bords.append((a, *der))
    if not bords: return []
    R = {a: r for a, r, _ in bords}; ang = [q[0] for q in bords]; choix = []
    note = sorted(bords, key=lambda q: q[2] * .5 - q[1] * .05 + rnd.uniform(0, 7))  # bas du bord, avancées, un peu de hasard
    for a, r, y in note:
        if len(choix) >= n: break
        ecart = min((abs((a - b + math.pi) % math.tau - math.pi) * r for b, *_ in choix), default=1e9)
        if ecart < rmin * .9 + 9: continue
        L = larg * (1.0 if not choix else rnd.uniform(.28, .8)); f = tracer(roche, sol, a, r, L, haut * (1 if not choix else rnd.uniform(.55, .95)), rnd)
        if f: choix.append((a, f))
    return [f for _, f in choix]

def tracer(roche, sol, a, r, L, H, rnd):
    c, s = math.cos(a), math.sin(a); d = Vector((c, 0, s)); t = Vector((-s, 0, c)); W = [(j / (COLS - 1) - .5) for j in range(COLS)]; rangs = []
    # le ruisseau : de l'intérieur vers le bord, chaque point posé sur le sol, en méandres
    ph = rnd.uniform(0, 6.28); long = 0; amont = []; prec = None
    for q in np.arange(0, 64, 4.0):
        w = L * (.92 - .0055 * q); m = math.sin(q * .075 + ph) * min(q * .16, 5) - math.sin(ph) * 0; ys = [sol(*(d * (r - 1 - q) + t * (m + u * w)).xz) for u in W]
        if any(y is None for y in ys): break
        y = max(ys) if q < 6 else sum(ys) / COLS
        if prec is not None and (y - prec > 2.4 or y - prec < -1.2): break
        prec = y; amont.append(([[*(d * (r - 1 - q) + t * (m + u * w)).xz, max(yy, y - .5) + .45] for u, yy in zip(W, ys)], -q - 1))
    if not amont: return None
    y0 = max(p[2] for p in amont[0][0])
    for P, q in reversed(amont): rangs.append([[round(p[0], 1), round(p[2], 2), round(p[1], 1), 0] for p in P] + [round(q, 1)])
    # la chute : tir balistique, repoussée par la roche qu'elle rencontre
    av = [0.] * COLS; dist = 0; y = y0; vx = 2.6; touches = 0
    while dist < H:
        pas = 1.5 if dist < 6 else 3.5 if dist < 40 else 6 if dist < 120 else 9; dist += pas; y -= pas; lib = vx * math.sqrt(2 * dist / 9.8) * min(1, 30 / (30 + dist * .25)); ouvert = 1 + .55 * min(1, dist / 160) + .5 * dist / H; new = []; choc = []
        for j, u in enumerate(W):
            p = t * (u * L * ouvert); o = d * (r + 70) + p; o.y = y; h = roche.ray_cast(o, -d, 70 + r)[0]; k = max(av[j] + (lib - ancien) if dist > pas else lib, 0); ro = (h.dot(d) - r + .7) if h is not None else -1e9
            choc.append(max(0., ro - k)); new.append(max(k, ro))
        ancien = lib; new = [(new[max(0, j - 1)] + 2 * new[j] + new[min(COLS - 1, j + 1)]) / 4 if choc[j] == 0 else new[j] for j in range(COLS)]
        if max(choc) > 11: 
            if dist < 60: return None  # une corniche l'arrêterait : ailleurs
            break
        av = new; rangs.append([[*[round(v, 1) for v in (d * (r + av[j]) + t * (u * L * ouvert)).to_tuple()[:1]], round(y, 1), round((d * (r + av[j]) + t * (u * L * ouvert)).z, 1), round(min(1, choc[j] / 2.5), 2)] for j, u in enumerate(W)] + [round(dist, 1)])
    return dict(l=round(L, 1), h=round(dist, 1), dir=round(a, 3), r=rangs)

S = {}
E, G = lire('capitale', lambda n: n in ('roche0', 'ville1')); rnd = np.random.default_rng(5)
S['capitale'] = eaux(G['roche0'], G['ville1'], 15, 21, 330, rnd, rmin=60); print('EAUX capitale', len(S['capitale']), f'{time.time() - t0:.1f}s')
E, G = lire('archipel', lambda n: n.endswith(('_0', '_v1')))
for n in sorted(G):
    if not n.endswith('_0'): continue
    t = n[:-2]; rnd = np.random.default_rng(len(t) * 7 + 3); N, L, H, rm = {'cite': (10, 21, 320, 60), 'cite2': (7, 11, 210, 25), 'maitresse': (12, 19, 330, 50)}.get(t, (4, 9.5, 165, 14))
    S[t] = eaux(G[n], G.get(t + '_v1'), N, L, H, rnd, rmin=rm, plateau=(-30, 60)); print('EAUX', t, len(S[t]), [q['l'] for q in S[t]], 'rangs', sum(len(q['r']) for q in S[t]), f'{time.time() - t0:.1f}s')
j = json.dumps(S, separators=(',', ':')).encode(); open(f'{D}/eaux.bin', 'wb').write(gzip.compress(j, 9)); print('EAUX fini', len(gzip.compress(j, 9)) // 1024, 'Ko')
