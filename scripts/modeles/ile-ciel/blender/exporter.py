# blender -b -P exporter.py -- pres:cite <dossier de sortie> : la capitale céleste en version jeu (capitale.bin, sol.bin, murs.bin)
# Repère de sortie : x est, y haut, z sud (jeu), origine au centre de l'île, façade tournée vers le Plateau venté.
import os, gzip, json, time
t0 = time.time(); ICI = os.path.dirname(os.path.abspath(__file__)); src0 = open(ICI + '/habiller.py').read().replace('os.path.abspath(__file__)', repr(os.path.abspath(__file__)))
exec(src0[:src0.index("vue, *q = nom.split")])
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
SORTIE = os.path.abspath(sys.argv[sys.argv.index('--') + 2]); os.makedirs(SORTIE, exist_ok=True)
CAP = math.asin(-.307); CR, SR = math.cos(CAP), math.sin(CAP)
def jeu(V): x, y = V[:, 0] * CR - V[:, 1] * SR, V[:, 0] * SR + V[:, 1] * CR; return np.c_[x, V[:, 2], -y]
affiche = lambda c: np.clip(np.asarray(c, float), 0, 1) ** (1 / 2.2)
ARBRES, CHUTES = [], []
def planter(ps, coll, h0, h1, choix):
    for q in ps: c_ = kr.integers(len(choix)); ARBRES.append((q[0], q[1], q[2], kr.uniform(h0, h1), 1 if choix[c_] is CH[5] else 2 if any(choix[c_] is p for p in PI) else 0))
ville0_ = ville
def ville(*a): global NF; NF = len(ARBRES); ville0_(*a)
def cascade(p, di, larg, h, avance=None, sort=None, brumes=9):
    if sort is not None: CHUTES.append((p[0], p[1], p[2], di, larg, h, brumes))
col = sculpture('cite', cascades=5); C = CHANTIER; dit = lambda *a: print('EXP', f'{time.time() - t0:5.1f}s', *a)
dit('scène', len(ARBRES), 'arbres', len(CHUTES), 'chutes')
# --- roche : allégée deux fois ; couleur et relief repris de la sculpture au sommet le plus proche
ob = next(o for o in col.objects if o.name == 'cite'); me = ob.data; n = len(me.vertices); W = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', W); W = W.reshape(-1, 3).astype(float); cc = np.empty(n * 4, 'f4'); me.color_attributes['c'].data.foreach_get('color', cc); cc = cc.reshape(-1, 4)
N0 = np.empty(n * 3, 'f4'); me.vertices.foreach_get('normal', N0); N0 = N0.reshape(-1, 3)
PC = cites.PLANS['cite']; xc, yc = W[:, 0] - PC['c'][0], (W[:, 1] - PC['c'][1]) / PC['y']; Z0 = float(np.load(DOS + '/cite.npz')['z0']); sous_ville = (np.hypot(xc, yc) < cites.rayon(PC, 0, np.arctan2(yc, xc)) + 1.2) & (W[:, 2] > Z0 + 3)
# la montagne de terrasses est cachée sous les pavés : aplatie sous la ville
W[sous_ville, 2] = Z0 - 1.5; me.vertices.foreach_set('co', W.astype('f4').ravel()); me.update()
kd = KDTree(n); [kd.insert(p, i) for i, p in enumerate(W.tolist())]; kd.balance(); dit('repère')
S.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
def alleger(ratio):
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = ev.to_mesh(); q.calc_loop_triangles(); V = np.empty(len(q.vertices) * 3, 'f4'); q.vertices.foreach_get('co', V); F = np.empty(len(q.loop_triangles) * 3, 'i4'); q.loop_triangles.foreach_get('vertices', F); ev.to_mesh_clear(); ob.modifiers.remove(m); V, F = V.reshape(-1, 3).astype(float), F.reshape(-1, 3)
    c3 = V[F].mean(1); garde = ~((np.hypot(c3[:, 0] - PC['c'][0], (c3[:, 1] - PC['c'][1]) / PC['y']) < 200) & (abs(c3[:, 2] - Z0 + 1.5) < .3)); F = F[garde]; u, inv = np.unique(F, return_inverse=True); V, F = V[u], inv.reshape(-1, 3)
    i = np.array([kd.find(p)[1] for p in V.tolist()]); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); nn = np.zeros_like(V); [np.add.at(nn, F[:, k], g) for k in range(3)]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    nn = nn + .8 * N0[i]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); return V, F, nn, np.c_[affiche(cc[i, :3]), cc[i, 3]]
R0 = alleger(.155); dit('roche près', len(R0[1])); R1 = alleger(.026); dit('roche loin', len(R1[1]))
# --- ville : une seule géométrie, arêtes vives au-delà de 40°
MAT = dict(mur=(12, (.80, .765, .69)), clair=(12, (.93, .90, .83)), enduit=(13, (.94, .91, .84)), sol=(12, (.80, .77, .70)), jade=(15, (.21, .56, .57)), tuile=(15, (.74, .42, .31)), dore=(9, (.95, .72, .30)), creux=(12, (.40, .38, .40)), vitre=(0, (.35, .36, .42)), bois=(14, (.50, .34, .22)), filet=(0, (.80, .91, .97)))
def ville_jeu(lot):
    P, L, NN, CO, MA, TI = [], [], [], [], [], []
    for mat, v, f, loc, per, det, sol, te in C.p:
        if det not in lot or mat not in MAT: continue
        t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); ar = np.linalg.norm(g, axis=1); t, g, ar = t[ar > 1e-6], g[ar > 1e-6], ar[ar > 1e-6]
        if not len(t): continue
        gn = g / ar[:, None]; co = t.ravel(); fa = np.repeat(np.arange(len(t)), 3); lo = loc[t].copy()
        if per: d = lo[:, 1:, 0] - lo[:, :1, 0]; lo[:, 1:, 0] -= np.round(d / per) * per
        # coins : somme des faces voisines peu tournées
        o = np.argsort(co, kind='stable'); cs = co[o]; de = np.r_[0, np.nonzero(np.diff(cs))[0] + 1, len(cs)]; va = np.diff(de); rg = np.arange(len(cs)) - np.repeat(de[:-1], va); tab = np.full((len(va), va.max()), -1); li = np.repeat(np.arange(len(va)), va); tab[li, rg] = fa[o]; T = tab[li]; ok = (T >= 0) & (np.einsum('ij,ikj->ik', gn[fa[o]], gn[T]) > .766); q = (g[T] * ok[..., None]).sum(1); q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9); nc = np.empty_like(q); nc[o] = q
        code, base = MAT[mat]; P.append(v[co]); L.append(lo.reshape(-1, 3)); NN.append(nc); CO.append(np.broadcast_to(np.array(base) * te, (len(co), 3))); MA.append(np.full(len(co), code)); TI.append(np.full(len(co), -2. if mat == 'vitre' else 1.))
    return [np.concatenate(q) for q in (P, L, NN, CO, MA, TI)]
def solide(lot): V, F, k = [], [], 0; [(V.append(v), F.append(f + k2)) for v, f, k2 in lot]; return np.concatenate(V), np.concatenate(F)
def fusion(filtre, roche=True):
    V, F, k = [], [], 0
    if roche: V.append(R0[0]); F.append(R0[1]); k = len(R0[0])
    for q in C.p:
        if filtre(q): t = np.concatenate([q[2][:, [0, 1, 2]], q[2][:, [0, 2, 3]]]); V.append(q[1]); F.append(t + k); k += len(q[1])
    V, F = np.concatenate(V), np.concatenate(F); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); return jeu(V), F[a > 1e-7]
tout = fusion(lambda q: q[5] != 1); B_tout = BVHTree.FromPolygons(tout[0].tolist(), tout[1].tolist()); marche = fusion(lambda q: q[6]); B_sol = BVHTree.FromPolygons(marche[0].tolist(), marche[1].tolist()); dit('arbres de recherche', len(tout[1]))
DIR = np.random.default_rng(3).normal(size=(14, 3)); DIR /= np.linalg.norm(DIR, axis=1, keepdims=True)
def occlusion(P, N):
    cle = np.round(np.c_[P * 4, N * 3]).astype(int); u, i, inv = np.unique(cle, axis=0, return_index=True, return_inverse=True); out = np.empty(len(u)); PP, NQ = P[i] + N[i] * .12, N[i]; dd = DIR[None] * np.sign(np.einsum('kj,ij->ik', DIR, NQ))[..., None]; w = np.abs(np.einsum('kj,ij->ik', DIR, NQ))
    for a in range(len(u)):
        p, s_ = Vector(PP[a]), 0.
        for k in range(14):
            h = B_tout.ray_cast(p, Vector(dd[a, k]), 16.)[3]
            if h is not None: s_ += w[a, k] * (1 - (h / 16) ** .6)
        out[a] = 1 - s_ / w[a].sum()
    return out[inv.ravel()]
def ranger(nom, P, N, CO, F=None, L=None, OC=None, MA=None, TI=None):
    lo, hi = P.min(0), P.max(0); ec = np.maximum(hi - lo, 1e-6); a = [np.round((P - lo) / ec * 65535).astype('<u2'), np.round(np.clip(N, -1, 1) * 127).astype('i1'), np.round(np.clip(CO, 0, 1) * 255).astype('u1')]
    noms = [('position', 3, 'u2'), ('normal', 3, 'i1'), ('color', CO.shape[1], 'u1')]
    if L is not None: a += [np.round(np.c_[np.mod(L + 4000, 8000) - 4000, OC * 40] * 100).astype('<i4').astype('<f4') / 100, MA[:, None].astype('u1'), TI[:, None].astype('i1')]; noms += [('loc', 4, 'f4'), ('mat', 1, 'u1'), ('tint', 1, 'i1')]
    if F is None: b = np.concatenate([np.ascontiguousarray(q).view('u1').reshape(len(P), -1) for q in a], 1); _, i, inv = np.unique(b, axis=0, return_index=True, return_inverse=True); ordre = np.argsort(i); rang = np.empty_like(ordre); rang[ordre] = np.arange(len(i)); i = i[ordre]; F = rang[inv.ravel()].reshape(-1, 3); a = [q[i] for q in a]
    MORCEAUX.append((dict(nom=nom, n=len(a[0]), tri=len(F), min=lo.round(4).tolist(), ecart=ec.round(4).tolist(), attributs=noms), a + [F.astype('<u4')])); dit(nom, len(a[0]), 'sommets', len(F), 'triangles')
MORCEAUX = []
for nom_, R in (('roche0', R0), ('roche1', R1)): ranger(nom_, jeu(R[0]), jeu(R[2]), R[3], R[1])
for nom_, lot in (('ville0', (0, 1)), ('ville1', (0, 2))):
    P, L, NN, CO, MA, TI = ville_jeu(lot); P, NN = jeu(P), jeu(NN); OC = occlusion(P, NN); ranger(nom_, P, NN, CO * (.72 + .28 * OC[:, None]), None, L[:, [0, 2, 1]], np.clip(.25 + .75 * OC, 0, 1), MA, TI)
# --- cartes : sol (1 m), dessous (4 m), murs (0,5 m sur la ville)
bas, haut_ = tout[0].min(0), tout[0].max(0); V0 = Vector((0, -1, 0)); VH = Vector((0, 1, 0))
def rayons(B, x0, z0, w, h, pas, y, d):
    out = np.full((h, w), np.nan)
    for j in range(h):
        for i in range(w):
            p = B.ray_cast(Vector((x0 + i * pas, y, z0 + j * pas)), d)[0]
            if p is not None: out[j, i] = p.y
    return out
x0, z0 = math.floor(bas[0]), math.floor(bas[2]); w, h = math.ceil(haut_[0]) - x0 + 1, math.ceil(haut_[2]) - z0 + 1; sol = rayons(B_sol, x0, z0, w, h, 1, 700, V0); dit('sol', w, h)
des = rayons(B_tout, x0, z0, (w + 3) // 4 + 1, (h + 3) // 4 + 1, 4, -900, VH); base = float(np.floor(bas[1])) - 1
code = lambda a: np.where(np.isnan(a), 65535, np.round((np.nan_to_num(a) - base) * 50)).astype('<u2')
tete = lambda *q: json.dumps(dict(*q)).encode().ljust(256)
with gzip.open(SORTIE + '/sol.bin', 'wb', 9) as f: f.write(json.dumps(dict(x0=x0, z0=z0, w=w, h=h, pas=1, w4=des.shape[1], h4=des.shape[0], pas4=4, base=base, unite=.02)).encode().ljust(256)); f.write(code(sol).tobytes()); f.write(code(des).tobytes())
vp = jeu(np.concatenate([q[1] for q in C.p])); u0, n0 = math.floor(vp[:, 0].min()) - 2, math.floor(vp[:, 2].min()) - 2; mw, mh = int((math.ceil(vp[:, 0].max()) + 2 - u0) * 2) + 1, int((math.ceil(vp[:, 2].max()) + 2 - n0) * 2) + 1; top = rayons(B_tout, u0, n0, mw, mh, .5, 700, V0); dit('murs', mw, mh)
gi, gj = np.meshgrid(np.arange(mw) * .5 + u0 - x0, np.arange(mh) * .5 + n0 - z0); a, b = gi.astype(int).clip(0, w - 2), gj.astype(int).clip(0, h - 2); voisins = np.stack([sol[b, a], sol[b, a + 1], sol[b + 1, a], sol[b + 1, a + 1]]); proche = np.nanmax(np.where(np.isnan(voisins), -1e9, voisins), 0)
np.savez_compressed(SORTIE + '/brut.npz', top=top, sol=proche, u0=u0, n0=n0, solg=sol, x0=x0, z0=z0)
# --- arbres et chutes
A = np.array(ARBRES); foret = A[:NF]; foret = foret[foret[:, 3] >= 7]; foret = foret[np.argsort(-foret[:, 3])]; pris, grille_ = [], {}
for a in foret:  # une forêt aérée : pas deux troncs à moins de 7,5 m
    c_ = (int(a[0] // 7.5), int(a[1] // 7.5))
    if all(math.dist(a[:3], b[:3]) > 7.5 for i in (-1, 0, 1) for j in (-1, 0, 1) for b in grille_.get((c_[0] + i, c_[1] + j), ())): grille_.setdefault(c_, []).append(a); pris.append(a)
pris = np.array(pris); pris = pris[np.random.default_rng(8).permutation(len(pris))[:1050]]; jar = A[NF:]; jar = jar[jar[:, 3] >= 6.5]; A = np.r_[pris, jar[np.random.default_rng(9).permutation(len(jar))[:330]]]; dit('arbres gardés', len(pris), len(A) - len(pris)); q = jeu(A[:, :3]); entete = dict(centre=[0, 0, 0], pieces=[m[0] for m in MORCEAUX], arbres=[[round(float(x), 1), round(float(y), 1), round(float(z), 1), round(float(h_), 1), int(t)] for (x, y, z), h_, t in zip(q, A[:, 3], A[:, 4])])
dirj = lambda d: math.atan2(-(math.cos(d) * SR + math.sin(d) * CR), math.cos(d) * CR - math.sin(d) * SR)
entete['chutes'] = [[*map(lambda v: round(float(v), 2), jeu(np.array([c[:3]]))[0]), round(dirj(c[3]), 4), round(c[4], 2), round(c[5], 1), int(c[6] > 0)] for c in CHUTES]
entete['chutesVille'] = [[*map(lambda v: round(float(v), 2), jeu(np.array([c[:3]]))[0]), round(dirj(c[4]), 4), round(c[5], 2), round(c[2] - c[3], 1)] for c in CHUTES_VILLE]
j = json.dumps(entete).encode(); j += b' ' * (-(len(j) + 4) % 4)
with gzip.open(SORTIE + '/capitale.bin', 'wb', 9) as f:
    f.write(np.uint32(len(j)).tobytes()); f.write(j)
    for m, a in MORCEAUX:
        for q in a: b = q.tobytes(); f.write(b); f.write(b'\0' * (-len(b) % 4))
dit('fini', {f: os.path.getsize(SORTIE + '/' + f) // 1024 for f in os.listdir(SORTIE)}, 'boîte', bas.round(), haut_.round(), 'Z0', Z0)
