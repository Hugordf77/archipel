# blender -b -P exporter_iles.py -- pres:cite <dossier de sortie> : les autres îles de l'archipel céleste, en décor léger (archipel.bin)
# Mêmes sculptures et même composition que l'image (archipel.py) ; chaque forme existe en deux versions (de près, de loin), arbres compris.
import os
ICI = os.path.dirname(os.path.abspath(__file__)); E_ = open(ICI + '/exporter.py').read()
exec(E_[:E_.index("col = sculpture('cite'")]); dit = lambda *a: print('EXP', f'{time.time() - t0:5.1f}s', *a, flush=True)
exec(E_[E_.index("def alleger(ratio):"):E_.index("R0 = alleger(")]); exec(E_[E_.index("MAT = dict("):E_.index("tout = fusion(")]); exec(E_[E_.index("DIR = "):E_.index("MORCEAUX = []")]); MORCEAUX = []
# --- composition : mêmes tirages que l'image
AR = open(ICI + '/archipel.py').read(); exec(AR[:AR.index("COL = {")]); dit('îles', len(POSE))
OEIL = np.array([620., 62., -840.]); CAPI0 = np.array([1300., 500., -2950.]); CAPI = np.array([2248., 1250., -5568.]); RECUL = CAPI - CAPI0  # joueur au Plateau venté ; capitale
c0 = np.array(ecran(1405, 700, 2300)[:]); BOUTS = [np.array(ecran(*q)[:]) for q in ((955, 800, 2380), (1838, 812, 2420))]; az = math.atan2(CAPI[0] - OEIL[0], -(CAPI[2] - OEIL[2])) - math.atan2(c0[0], c0[1])
ILES = []
TYPES = sorted(PETITS + ['cite', 'cite2', 'maitresse']); CH_T = {}; DEJA = set(bpy.data.objects.keys())
# arbres : boules de feuillage bosselées
def boule(sub):
    import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=.5); V = np.array([q.co[:] for q in b.verts]); F = np.array([[q.index for q in f.verts] for f in b.faces]); b.free(); return V, F
BOULES = (boule(2), boule(1)); ab = np.random.default_rng(17)
TEINTES = {0: (.30, .44, .16), 1: (.86, .50, .60), 2: (.17, .31, .17)}
def feuillages(A, lod):
    Vb, Fb = BOULES[lod]; P, N, CO, F = [], [], [], []; k = 0
    for x, y, z, h, t in A:
        bos = 1 + .22 * np.sin(Vb @ ab.normal(size=3) * 9 + ab.uniform(0, 6)); l = h * (.42 if t == 2 else .95) * ab.uniform(.85, 1.15); v = Vb * bos[:, None] * [l, l, h * .85]
        if t == 2: v[:, :2] *= (1 - .75 * (v[:, 2:] / (h * .85) + .5))
        n = Vb / .5; P.append(v + [x, y, z + h * .5]); N.append(n); g = .62 + .5 * (Vb[:, 2:] + .5); CO.append(np.c_[np.clip(np.array(TEINTES[int(t)]) * g * ab.uniform(.85, 1.15), 0, 1), np.zeros(len(v))]); F.append(Fb + k); k += len(v)
    return [np.concatenate(q) for q in (P, N, CO, F)]
UNI = dict(pierre=(.80, .75, .64), toit=(.30, .47, .60), or_=(.86, .66, .30), or2=(.86, .66, .30), pierre2=(.80, .75, .64), toit2=(.30, .47, .60))
def annexes(obs):
    P, N, CO, F = [], [], [], []; k = 0
    for o in obs:
        me_ = o.data; me_.calc_loop_triangles(); v = np.array([(o.matrix_world @ q.co)[:] for q in me_.vertices]); f = np.array([q.vertices[:] for q in me_.loop_triangles]);
        if not len(f): continue
        c_ = UNI.get(me_.materials[0].name.split('.')[0] if me_.materials else 'pierre', (.8, .75, .64)); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        P.append(v[f].reshape(-1, 3)); N.append(np.repeat(g, 3, 0)); CO.append(np.c_[np.tile(c_, (len(f) * 3, 1)), np.full(len(f) * 3, .02)]); F.append(np.arange(len(f) * 3).reshape(-1, 3) + k); k += len(f) * 3
    return [np.concatenate(q) for q in (P, N, CO, F)] if P else None
def rassembler(L):
    k, out = 0, []
    for P, N, CO, F in L: out.append((P, N, CO, F + k)); k += len(P)
    return [np.concatenate(q) for q in zip(*out)]
import pickle
for t in TYPES:
    RES = f'{ICI}/reserve/{t}.pkl'
    if os.path.exists(RES): m_, CH_T[t] = pickle.load(open(RES, 'rb')); MORCEAUX += m_; continue
    m0 = len(MORCEAUX)
    ville_ = t in ('cite', 'cite2'); ARBRES.clear(); CHUTES.clear(); NF = 0; avant = set(bpy.data.objects)
    col = sculpture(t, dens=.8, sanct=t == 'maitresse', cascades=5 if t in ('maitresse', 'cite') else 3 if t == 'cite2' else 2); C = CHANTIER if ville_ else None
    ob = next(o for o in col.objects if o.name.split('.')[0] == t); me = ob.data; n = len(me.vertices); W = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', W); W = W.reshape(-1, 3).astype(float); cc = np.empty(n * 4, 'f4'); me.color_attributes['c'].data.foreach_get('color', cc); cc = cc.reshape(-1, 4); N0 = np.empty(n * 3, 'f4'); me.vertices.foreach_get('normal', N0); N0 = N0.reshape(-1, 3)
    if ville_: PC = cites.PLANS[t]; xc, yc = W[:, 0] - PC['c'][0], (W[:, 1] - PC['c'][1]) / PC['y']; Z0 = float(np.load(f'{DOS}/{t}.npz')['z0']); W[(np.hypot(xc, yc) < cites.rayon(PC, 0, np.arctan2(yc, xc)) + 1.2) & (W[:, 2] > Z0 + 3), 2] = Z0 - 1.5; me.vertices.foreach_set('co', W.astype('f4').ravel()); me.update()
    else: PC = dict(c=(1e6, 1e6), y=1); Z0 = -1e6  # aucune ville à dégager
    kd = KDTree(n); [kd.insert(p, i) for i, p in enumerate(W.tolist())]; kd.balance(); S.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; nf = len(me.polygons) * 2
    but = dict(maitresse=(16000, 4500), cite=(22000, 9000), cite2=(9000, 2200)).get(t, (3600, 800)); A = np.array(ARBRES[:NF] if ville_ and NF else ARBRES)
    # arbres : les plus hauts d'abord, espacés
    A = A[np.argsort(-A[:, 3])]; pris = []; e_ = 11 if t == 'maitresse' else 8
    for a in A:
        if all(math.dist(a[:3], b[:3]) > e_ for b in pris): pris.append(a)
        if len(pris) >= (330 if t == 'maitresse' else 150 if ville_ else 70): break
    ext = None if ville_ else annexes([o for o in col.objects if o.type == 'MESH' and o is not ob and o.data is not None and o.instance_type == 'NONE'])
    for lod in (0, 1):
        V, F, nn, co = alleger(min(1, but[lod] / nf)); f_ = pris if lod == 0 else pris[::2]
        L = [(V, nn, co, F)] + [tuple(feuillages(f_, lod if not ville_ else 1))] + ([tuple(ext)] if ext and (lod == 0 or t == 'maitresse') else []); P, N, CO, F = rassembler(L); ranger(f'{t}_{lod}', jeu(P) if False else np.c_[P[:, 0], P[:, 2], -P[:, 1]], np.c_[N[:, 0], N[:, 2], -N[:, 1]], CO, F)
    S.collection.objects.unlink(ob)
    if ville_:
        gros = lambda q, m: np.linalg.norm(np.ptp(q[1], axis=0)) > m; tous = C.p; V_, F_, k_ = [], [], 0
        for q in tous: V_.append(q[1]); F_.append(np.concatenate([q[2][:, [0, 1, 2]], q[2][:, [0, 2, 3]]]) + k_); k_ += len(q[1])
        V_, F_ = np.concatenate(V_), np.concatenate(F_); aire = np.linalg.norm(np.cross(V_[F_[:, 1]] - V_[F_[:, 0]], V_[F_[:, 2]] - V_[F_[:, 0]]), axis=1); B_tout = BVHTree.FromPolygons(np.c_[V_[:, 0], V_[:, 2], -V_[:, 1]].tolist(), F_[aire > 1e-7].tolist())
        for lod, lot, m in ((0, (0, 2), 3.5), (1, (0, 2), 18 if t == 'cite' else 11)):
            if t == 'cite' and lod == 0: continue
            C.p = [q for q in tous if gros(q, m) and q[0] != ('creux' if lod else '')]; P, L_, NN, CO, MA, TI = ville_jeu(lot); P, NN = (np.c_[q[:, 0], q[:, 2], -q[:, 1]] for q in (P, NN)); OC = occlusion(P, NN); ranger(f'{t}_v{lod}', P, NN, np.c_[CO * (.62 + .38 * OC[:, None]), np.where(TI < 0, 1., .02)])  # alpha 1 : fenêtre, allumée la nuit
        C.p = tous
    CH_T[t] = [[round(c[0], 1), round(c[2], 1), round(-c[1], 1), round(-c[3], 3), round(c[4], 1), round(c[5], 1)] for c in CHUTES if c[6] > 0 or t == 'maitresse']; pickle.dump((MORCEAUX[m0:], CH_T[t]), open(RES, 'wb')); dit(t, len(pris), 'arbres', len(CHUTES), 'chutes')
# --- familles (demande de l'utilisateur : « les tailles des îles et les regroupements plus riches et cohérents ») : une mère,
# ses filles proches, puis des éclats de plus en plus petits, tous emportés dans le même sens (le vent), et des tombés sous elle.
# Repère : a à droite, b vers le fond, h au-dessus de la capitale, vus du Plateau venté
B = {}
for m_ in MORCEAUX:
    g_ = m_[0]; t_ = g_['nom'].rsplit('_', 1)[0]; lo, hi = np.array(g_['min']), np.array(g_['min']) + g_['ecart']; a_ = B.setdefault(t_, [lo, hi]); a_[0], a_[1] = np.minimum(a_[0], lo), np.maximum(a_[1], hi)
BO = {t: (max(abs(q[0][[0, 2]]).max(), q[1][[0, 2]].max()), q[0][1], q[1][1]) for t, q in B.items()}  # rayon, bas, haut à l'échelle 1
fr = np.random.default_rng(GRAINE := 12); AV = CAPI - np.array([OEIL[0], CAPI[1], OEIL[2]]); D0 = np.linalg.norm(AV); AV /= D0; DR = np.array([-AV[2], 0, AV[0]]); VENT = np.array([-.80, .58, -.10])  # vers la gauche et le fond, à peine vers le bas
mon = lambda a, b, h: CAPI + DR * a + AV * b + np.array([0, h, 0]); OCC = [(CAPI, 345., -420., 380.)]
def tient(p, t, e, marge=1.12):
    r, lo, hi = (v * e for v in BO[t])
    return p[1] + lo > 480 and all(math.hypot(p[0] - q[0], p[2] - q[2]) > (r + R_) * marge or p[1] + hi * marge < q[1] + l_ or p[1] + lo * marge > q[1] + h_ for q, R_, l_, h_ in OCC)
def cache(p, t, e):  # ne pas passer devant la ville de la capitale
    v = p - OEIL; b = v @ AV
    if b > D0 + 80: return False
    k = D0 / b; x, y = (v @ DR) * k, OEIL[1] + v[1] * k - CAPI[1]; r = BO[t][0] * e * k; return abs(x) < 300 + r and -120 < y < 420
def mettre(t, p, e, cap=None): r, lo, hi = (v * e for v in BO[t]); OCC.append((p, r, lo, hi)); ILES.append([t, *p, e, fr.uniform(0, 6.28) if cap is None else cap])
def famille(mere, a, b, h, e, filles, eclats, tombes, cap=None, portee=1.):
    p = mon(a, b, h); mettre(mere, p, e, cap); r0, bas0 = BO[mere][0] * e, BO[mere][1] * e; semer(p, r0, bas0, filles, eclats, tombes, portee)
def semer(p, r0, bas0, filles, eclats, tombes, portee=1.):
    v = DR * VENT[0] + AV * VENT[1] + np.array([0, VENT[2], 0]); tr = np.array([-v[2], 0, v[0]]); tr /= np.linalg.norm(tr)
    for t, e in filles:  # serrées contre la mère, surtout sous le vent
        for k in range(900):
            r = r0 + BO[t][0] * e; d = r * fr.uniform(1.0, 1.25 + k / 900); an = fr.normal(0, 1.15); w = v * math.cos(an) + tr * math.sin(an); q = p + w * d; q[1] = p[1] + fr.normal(-.12, .30) * r0
            if tient(q, t, e, 1.06) and not cache(q, t, e): mettre(t, q, e); break
    for k_ in range(eclats):  # traîne : la taille baisse avec la distance
        u = (k_ + fr.uniform(.2, .9)) / eclats
        for k in range(900):
            t = PETITS[fr.integers(12)]; e = r0 / 330 * (.36 * (1 - u) ** 1.4 + .085) * fr.uniform(.8, 1.3); d = r0 * (1.35 + 2.1 * u * portee); q = p + v * d + tr * fr.normal(0, .30 + .25 * u) * r0; q[1] += fr.normal(0, .22 + .2 * u) * r0
            if tient(q, t, e) and not cache(q, t, e): mettre(t, q, e); break
    for k_ in range(tombes):  # éclats détachés sous la racine
        for k in range(300):
            t = ('aiguille', 'aiguille2', 'grappe2', 'aiguille3')[fr.integers(4)]; e = r0 / 330 * fr.uniform(.09, .19); q = p + np.array([fr.normal(0, .30) * r0, 0, fr.normal(0, .30) * r0]); q[1] = p[1] + bas0 * fr.uniform(1.05, 1.45)
            if tient(q, t, e): mettre(t, q, e); break
face = -az
# la capitale : ses deux îles à pont, ses filles et sa traîne
for t, q_, e in (('dalle2', BOUTS[0], .72 / .95), ('arche2', BOUTS[1], .60 / .95)): p = CAPI + jeu(((q_ - c0) / .95)[None])[0]; mettre(t, p, e, CAP)
for t, a, b, h, e in (('cite2', 760, 420, 520, 1.25), ('cite2', 60, 1050, 1080, 1.05), ('cite', -800, 950, 500, .95), ('maitresse', -1230, 260, -150, 1.), ('dalle3', 960, 560, -110, 1.75), ('arche2', 110, 650, -510, 1.7)):  # les mères réservent leur place
    OCC.append((mon(a, b, h), *(v * e for v in BO[t])))
semer(CAPI, 345., -416., [('grappe2', .62), ('dalle', .48), ('aiguille2', .50), ('arche', .36)], 8, 4)
# un seul amas au nord-est, en étages autour de la capitale (demande de l'utilisateur : « plus regrouper vers la même zone »)
famille('cite2', 760, 420, 520, 1.25, [('dalle2', .55), ('grappe3', .48), ('aiguille3', .42)], 5, 3, face, .6)  # la Cité haute, à droite
famille('cite2', 60, 1050, 1080, 1.05, [('aiguille2', .75), ('dalle3', .52), ('grappe', .40)], 5, 2, face + 1.2, .6)  # le Sanctuaire, au sommet de l'amas
famille('cite', -800, 950, 500, .95, [('dalle2', .72), ('arche', .55)], 5, 3, face + .3, .6)  # le Royaume, derrière à gauche
famille('maitresse', -1230, 260, -150, 1.0, [('dalle3', .75), ('aiguille', .65), ('grappe2', .52), ('dalle', .38)], 6, 3, face, .6)  # la Montagne, à gauche
famille('dalle3', 960, 560, -110, 1.75, [('aiguille2', .95), ('arche3', .75), ('grappe', .60)], 5, 2, None, .6)  # la Grande Table, à droite
famille('arche2', 110, 650, -510, 1.7, [('dalle', .70), ('grappe3', .58)], 4, 0, face, .6)  # l'Arche, juste sous la capitale
dit('familles', len(ILES), 'îles', 'échelles', sorted({round(q[4], 1) for q in ILES}, reverse=True))
# --- ponts : de la capitale à ses deux îles
b4 = set(bpy.data.objects); v1, v2 = BOUTS; z = Vector((0, 0, 0)); d1, d2 = (Vector((v - c0) / .95) for v in (v1, v2)); k = 1 / .95
pont(d1 + Vector((88, -8, 14)) * k, Vector((-268, -30, -4)) * k, 15 * k, .07, 8); pont(Vector((282, 10, -4)) * k, d2 + Vector((-78, 0, 12)) * k, 15 * k, .05, 8); bpy.context.view_layer.update()
P, N, CO, F = annexes([o for o in bpy.data.objects if o not in b4]); ranger('ponts', jeu(P), jeu(N), CO, F)
j = json.dumps(dict(pieces=[m[0] for m in MORCEAUX], chutes=CH_T, capitale=CAPI.tolist(), iles=[[q[0], *[round(float(v), 3) for v in q[1:]]] for q in ILES])).encode(); j += b' ' * (-(len(j) + 4) % 4)
with gzip.open(SORTIE + '/archipel.bin', 'wb', 9) as f:
    f.write(np.uint32(len(j)).tobytes()); f.write(j)
    for m, a in MORCEAUX:
        for q in a: b = q.tobytes(); f.write(b); f.write(b'\0' * (-len(b) % 4))
par = {m[0]['nom']: m[0]['tri'] for m in MORCEAUX}; dit('fini', os.path.getsize(SORTIE + '/archipel.bin') // 1024, 'Ko')
for q in ILES: print('ILE', q[0], *[round(float(v), 2) for v in q[1:]])
