# Maquettes du biome céleste : blender -b -P iles.py -- <A|B|C> <sortie.png> [échelle %] [échantillons]
import bpy, sys, math, random
import numpy as np
from mathutils import Vector, Matrix
nom, sortie, *r = sys.argv[sys.argv.index('--') + 1:]
ECH = int(r[0]) if r else 50; SPP = int(r[1]) if len(r) > 1 else 24
W, H, F = 1941, 1125, 2386.0
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
rng = np.random.default_rng(7); random.seed(7)
perm = np.random.default_rng(3).permutation(256); perm = np.concatenate([perm, perm, perm])
G = np.random.default_rng(4).normal(size=(256, 3)); G /= np.linalg.norm(G, axis=1, keepdims=True)
def bruit(p):
    i = np.floor(p).astype(int); f = p - i; i &= 255; u = f * f * f * (f * (f * 6 - 15) + 10); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = perm[perm[perm[(i[..., 0] + a) & 255] + ((i[..., 1] + b) & 255)] + ((i[..., 2] + c) & 255)]
                o = o + (G[h] * (f - [a, b, c])).sum(-1) * (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
    return o * 1.5
def fbm(p, n=5, crete=False):
    s, a, t = 0, 1., 0
    for k in range(n):
        v = bruit(p * 2 ** k + 17.3 * k); s = s + a * ((1 - 2 * np.abs(v)) if crete else v); t += a; a *= .5
    return s / t
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# point du monde pour un pixel de la capture (x, y) à la distance d
ecran = lambda x, y, d: Vector(((x - 1030) / F * d, d, (1190 - y) / F * d))
FONDU = lambda d: .10 + .50 * (1 - math.exp(-max(d - 1500, 0) / 2600))

def matiere(nm, corps):
    m = bpy.data.materials.new(nm); m.use_nodes = True; t = m.node_tree; N = t.nodes; N.clear(); L = t.links
    n = lambda typ, **k: (lambda q: ([setattr(q, a, b) for a, b in k.items()], q)[1])(N.new(typ))
    sh = corps(n, L)
    # air : la couleur glisse vers le bleu clair avec la distance
    cam = n('ShaderNodeCameraData'); mp = n('ShaderNodeMapRange'); mp.inputs[1].default_value = 1500; mp.inputs[2].default_value = 8800; mp.inputs[3].default_value = .05; mp.inputs[4].default_value = .84
    L.new(cam.outputs['View Distance'], mp.inputs[0]); air = n('ShaderNodeEmission'); air.inputs[0].default_value = (.40, .62, .93, 1)
    mx = n('ShaderNodeMixShader'); L.new(mp.outputs[0], mx.inputs[0]); L.new(sh[0], mx.inputs[1]); L.new(air.outputs[0], mx.inputs[2]); fin = mx.outputs[0]
    if len(sh) > 1:
        tr = n('ShaderNodeBsdfTransparent'); m2 = n('ShaderNodeMixShader'); L.new(sh[1], m2.inputs[0]); L.new(tr.outputs[0], m2.inputs[1]); L.new(fin, m2.inputs[2]); fin = m2.outputs[0]
    o = n('ShaderNodeOutputMaterial'); L.new(fin, o.inputs[0]); return m
def corps_roche(n, L):
    a = n('ShaderNodeVertexColor', layer_name='c'); d = n('ShaderNodeBsdfDiffuse'); L.new(a.outputs[0], d.inputs[0]); return [d.outputs[0]]
def uni(c, e=0):
    def f(n, L):
        d = n('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*c, 1); return [d.outputs[0]]
    return f
def corps_eau(n, L):
    # u : travers ; v : 0 en haut, 1 en bas
    uv = n('ShaderNodeUVMap', uv_map='uv'); sx = n('ShaderNodeSeparateXYZ'); L.new(uv.outputs[0], sx.inputs[0])
    mp = n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (5, .9, 1); L.new(uv.outputs[0], mp.inputs[0])
    nz = n('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.1; nz.inputs['Detail'].default_value = 5; L.new(mp.outputs[0], nz.inputs[0])
    def math_(op, a, b):
        q = n('ShaderNodeMath', operation=op, use_clamp=True)
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: L.new(v, q.inputs[i])
        return q.outputs[0]
    c = n('ShaderNodeMath', operation='PINGPONG'); L.new(sx.outputs[0], c.inputs[0]); c.inputs[1].default_value = .5
    bord = math_('MULTIPLY', c.outputs[0], 6)
    r1 = n('ShaderNodeMapRange'); L.new(nz.outputs[0], r1.inputs[0]); r1.inputs[1].default_value = .3; r1.inputs[2].default_value = .55; r1.inputs[3].default_value = .45
    bas = n('ShaderNodeMapRange'); L.new(sx.outputs[1], bas.inputs[0]); bas.inputs[1].default_value = .5; bas.inputs[2].default_value = 1; bas.inputs[3].default_value = 1; bas.inputs[4].default_value = 0
    al = math_('MULTIPLY', math_('MULTIPLY', bord, r1.outputs[0]), bas.outputs[0])
    e = n('ShaderNodeEmission'); e.inputs[0].default_value = (.86, .95, 1, 1); e.inputs[1].default_value = .98; return [e.outputs[0], al]
def corps_brume(n, L):
    uv = n('ShaderNodeUVMap', uv_map='uv'); v = n('ShaderNodeVectorMath', operation='DISTANCE'); L.new(uv.outputs[0], v.inputs[0]); v.inputs[1].default_value = (.5, .5, 0)
    g = n('ShaderNodeNewGeometry'); nz = n('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .03; nz.inputs['Detail'].default_value = 5; L.new(g.outputs['Position'], nz.inputs[0])
    ad = n('ShaderNodeMath', operation='MULTIPLY_ADD'); L.new(nz.outputs[0], ad.inputs[0]); ad.inputs[1].default_value = .5; L.new(v.outputs['Value'], ad.inputs[2])
    mp = n('ShaderNodeMapRange'); L.new(ad.outputs[0], mp.inputs[0]); mp.inputs[1].default_value = .28; mp.inputs[2].default_value = .68; mp.inputs[3].default_value = .30; mp.inputs[4].default_value = 0
    e = n('ShaderNodeEmission'); e.inputs[0].default_value = (.88, .94, 1, 1); return [e.outputs[0], mp.outputs[0]]
M = dict(roche=matiere('roche', corps_roche), eau=matiere('eau', corps_eau), brume=matiere('brume', corps_brume), pierre=matiere('pierre', uni((.80, .74, .62))), ombre=matiere('ombre', uni((.10, .10, .14))),
         toit=matiere('toit', uni((.05, .22, .55))), or_=matiere('or', uni((.85, .52, .12))), feuille=matiere('feuille', uni((.085, .22, .045))), feuille2=matiere('feuille2', uni((.15, .31, .06))), rose=matiere('rose', uni((.80, .33, .42))))

def objet(nm, v, f, mat, coul=None, uv=None, lisse=False):
    me = bpy.data.meshes.new(nm); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, 'f4').ravel()); f = np.asarray(f); k = f.shape[1]
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype='i4')); me.update(calc_edges=True)
    if coul is not None:
        a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[coul, np.ones(len(coul))].astype('f4').ravel())
    if uv is not None:
        u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', np.asarray(uv, 'f4')[f.ravel()].ravel())
    if lisse: me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.materials.append(M[mat]); o = bpy.data.objects.new(nm, me); S.collection.objects.link(o); return o
HERBE = np.array([[.20, .40, .07], [.33, .52, .11]]); ROC = np.array([[.60, .47, .33], [.36, .29, .25], [.74, .65, .52]])
def grille(nu, nv, boucle=True):
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv if boucle else nv - 1), indexing='ij'); j2 = (j + 1) % nv
    return np.stack([i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j2, i * nv + j2], -1).reshape(-1, 4)
def normales(P, f):
    n = np.zeros_like(P); q = np.cross(P[f[:, 2]] - P[f[:, 0]], P[f[:, 3]] - P[f[:, 1]])
    for k in range(4): np.add.at(n, f[:, k], q)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def teinter(P, N, cav, haut_ok, g, ech):
    s = g * 9.1; q = P / ech
    strate = fbm(np.c_[q[:, 0] * .4, q[:, 1] * .4, q[:, 2] * 9] + s, 3)[:, None]; t = fbm(q * 3 + s, 4)[:, None]
    roc = ROC[0] + (ROC[1] - ROC[0]) * np.clip(.5 - strate * 1.1, 0, 1) + (ROC[2] - ROC[0]) * np.clip(t * 1.4, 0, 1)
    roc = roc * np.clip(.34 + .9 * sm(-.55, .55, cav)[:, None], .3, 1.2)
    her = HERBE[0] + (HERBE[1] - HERBE[0]) * np.clip(.5 + t * 1.3, 0, 1)
    k = (sm(.50, .70, N[:, 2] + .16 * t[:, 0]) * haut_ok)[:, None]
    return roc * (1 - k) + her * k
# île : c = centre du dessus, R = rayon, pics = [(x, y, hauteur, largeur)] en fractions de R, prof = profondeur / R
def ile(c, R, g=1, pics=(), prof=1.25, plat=1.0, res=1.0, ovale=1.0, racines=5, arbres=90, eff=.82, fal=.36, vide=()):
    c = Vector(c); nv = int(760 * res); nh, nb = int(190 * res), int(330 * res); a = np.linspace(0, 2 * np.pi, nv, endpoint=False); s = g * 13.7
    cer = np.c_[np.cos(a), np.sin(a), np.zeros(nv)]
    contour = 1 + .34 * fbm(cer * 1.1 + s, 3) + .10 * fbm(cer * 5 + s, 4, True) - .04
    def haut(x, y, q):
        p = np.c_[x, y, np.zeros(len(x))]; h = .055 * fbm(p * 2.2 + s, 4) + .03 * (1 - q * q)
        for px, py, ph, pl in pics:
            d = np.hypot(x - px, y - py) / pl; w = np.maximum(0, 1 - d); cr = fbm(p * 3.2 / max(pl, .3) * .6 + s + px * 5, 6, True)
            h = h + ph * (w ** 1.45) * (.62 + .55 * cr)
        return h - .05 * sm(.86, 1.0, q)
    u = np.linspace(0, 1, nh)[:, None] ** .8; x = (u * contour * np.cos(a)).ravel() * ovale; y = (u * contour * np.sin(a)).ravel(); q = np.repeat(u, nv, 1).ravel()
    T = np.c_[x, y, haut(x, y, q)]; bord = T[-nv:, 2]
    # dessous : falaise verticale, ressauts, puis racines de roche
    t = np.linspace(0, 1, nb)[1:, None]; rr = np.where(t < .34, 1 - .13 * (t / .34) ** 1.5, .87 * np.clip(1 - (t - .34) / .66, 0, 1) ** eff); zz = np.where(t < .34, -fal * (t / .34), -fal - (prof - fal) * np.clip((t - .34) / .66, 0, 1) ** .92)
    ct = 1 + (contour - 1) * (1 - .3 * t); X = rr * ct * np.cos(a) * ovale; Y = rr * ct * np.sin(a)
    # racines : la profondeur varie selon l'angle et la place (plusieurs pointes)
    pz = np.zeros_like(X); k0 = np.random.default_rng(g + 50)
    for k in range(racines):
        an, ra = k0.uniform(0, 6.28), k0.uniform(.25, .62); w = np.exp(-(((X - ra * np.cos(an) * ovale) ** 2 + (Y - ra * np.sin(an)) ** 2) / .022)); pz += w * k0.uniform(.3, .75)
    Z = zz * 1.0 - pz * sm(.4, .8, t) + bord * (1 - sm(0, .3, t))
    B = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; q3 = B * [1, 1, .22]
    fd = min(1, max(.42, R / 260)); col = fbm(q3 * 7 * fd + s, 5 if R > 80 else 4, True); gros = fbm(B * 2.1 + s, 4); fin = fbm(B * [14, 14, 22] * fd + s, 4)
    marche = fbm(np.c_[B[:, 0] * .7, B[:, 1] * .7, B[:, 2] * 8] + s, 3); tt = np.repeat(t, nv, 1).ravel(); am = sm(0, .05, tt) * (1 - .75 * sm(.86, 1, tt))
    dr = (.10 * col + .12 * gros + .018 * fin + .045 * marche) * am; ray = np.hypot(B[:, 0], B[:, 1]); B[:, 0] += B[:, 0] / np.maximum(ray, .02) * dr; B[:, 1] += B[:, 1] / np.maximum(ray, .02) * dr
    P = np.r_[T, B]; f = grille(nh + nb - 1, nv); N = normales(P, f)
    cavT = fbm(T * [9, 9, 4] + s, 4, True) * .9; cav = np.r_[cavT, np.clip(col * 1.1 + marche * .5 + fin * .8, -1, 1)]
    ok = np.r_[np.ones(len(T)), 1 - .55 * sm(.02, .5, tt)]
    alt = np.r_[T[:, 2], np.zeros(len(B))]; ok = ok * (1 - .9 * sm(.45, .75, alt + .1 * cav))
    C = teinter(P, N, cav, ok, g, 1.); neige = (sm(.62, .80, alt + .08 * cav) * sm(.35, .6, N[:, 2]))[:, None]; C = C * (1 - neige) + np.array([.90, .93, .98]) * neige
    objet(f'ile{g}', P * R * [1, 1, plat] + np.array(c), f, 'roche', C, lisse=True)
    # arbres sur les replats
    n = N[:len(T)]; lib = np.where((n[:, 2] > .86) & (q > .12) & (q < .95) & (T[:, 2] < .33))[0]
    if len(lib) and arbres:
        poids = q[lib] * np.prod([np.hypot(T[lib, 0] - a, T[lib, 1] - b) > d for a, b, d in vide] or [np.ones(len(lib), bool)], 0) * (fbm(T[lib] * 3 + s, 3) > -.08); poids /= poids.sum(); ch = np.random.default_rng(g).choice(lib, min(arbres, int((poids > 0).sum())), False, poids)
        for i in ch: arbre(Vector(T[i] * R) + c, g)
    def au_bord(an, dedans=.97):
        j = int((an % (2 * math.pi)) / (2 * math.pi) * nv); k = int(nh * dedans ** 1.25) - 1; return Vector(T[k * nv + j] * R) + c
    def dessus(x, y):
        i = np.argmin((T[:, 0] - x) ** 2 + (T[:, 1] - y) ** 2); return Vector(T[i] * R) + c
    return dict(c=c, R=R, bord=au_bord, dessus=dessus)
MODELES = []
for k in range(4):
    vs, fs, o = [], [], 0
    for b in range(7):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2); ob = bpy.context.object; v = np.array([x.co[:] for x in ob.data.vertices]); fa = np.array([p.vertices[:] for p in ob.data.polygons]); bpy.data.objects.remove(ob)
        an = b / 6 * 6.28; ce = np.array([0, 0, .78]) if b == 6 else np.array([.34 * math.cos(an), .34 * math.sin(an), .55 + .08 * random.random()]); v = v * (.30 + .08 * random.random()) * (1 + .35 * bruit(v * 2.3 + b + k * 9))[:, None] + ce
        vs.append(v); fs.append(fa + o); o += len(v)
    a = np.linspace(0, 6.28, 6, False); vs.append(np.r_[np.c_[.06 * np.cos(a), .06 * np.sin(a), 0 * a - .1], np.c_[.05 * np.cos(a), .05 * np.sin(a), 0 * a + .6]]); fs.append(np.array([[o + i, o + (i + 1) % 6, o + 6 + i] for i in range(6)] + [[o + (i + 1) % 6, o + 6 + (i + 1) % 6, o + 6 + i] for i in range(6)]))
    m = objet(f'arbre{k}', np.concatenate(vs), np.concatenate(fs), ('feuille', 'feuille2', 'feuille', 'rose')[k]); MODELES.append(m.data); bpy.data.objects.remove(m)
ROSE = [.0]
def arbre(p, g, h=None):
    k = 3 if random.random() < ROSE[0] else random.randrange(3); o = bpy.data.objects.new('arbre', MODELES[k]); h = h or random.uniform(13, 25); o.matrix_world = Matrix.LocRotScale(p, Matrix.Rotation(random.random() * 6.28, 3, 'Z').to_quaternion(), Vector((h * 1.05, h * 1.05, h))); S.collection.objects.link(o)
def cascade(p, direction, larg, h, avance=None, sort=None, brumes=9):
    d = Vector((math.cos(direction), math.sin(direction), 0)); t = Vector((-d.y, d.x, 0)); p = p + d * (sort if sort is not None else 14); avance = avance or larg * .9; n = 40; v, uv = [], []
    for i in range(n + 1):
        u = i / n
        for j in range(9):
            s = j / 8 - .5; q = p - d * larg * .5 + d * (avance * (1 - math.exp(-u * 5)) + larg * .5) + t * s * larg * (1 + .9 * u + .10 * math.sin(i * 1.7 + larg)) + Vector((0, 0, -h * u ** 1.25 + larg * .06)); v.append(q[:]); uv.append((s + .5, u))
    objet('eau', np.array(v), grille(n + 1, 9, False), 'eau', uv=np.array(uv)); e = p + d * avance + Vector((0, 0, -h * .86)); [brume(e + Vector((random.gauss(0, 1.1) * larg, -larg * .3 - k * 2, random.uniform(-2.2, 1.6) * larg)), larg * random.uniform(1.2, 3.4)) for k in range(brumes)]
def brume(c, t):
    v = np.array([[-1, 0, -.62], [1, 0, -.62], [1, 0, .62], [-1, 0, .62]]) * t + np.array(c); objet('brume', v, np.array([[0, 1, 2, 3]]), 'brume', uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]))
def cyl(p, r0, r1, h, mat='pierre', n=20):
    a = np.linspace(0, 2 * np.pi, n, False); v = np.r_[np.c_[r0 * np.cos(a), r0 * np.sin(a), 0 * a], np.c_[r1 * np.cos(a), r1 * np.sin(a), 0 * a + h], [[0, 0, h]] * n] + np.array(p); objet('cyl', v, grille(3, n)[:, ::-1], mat)
def tour(p, r, h, toit='toit'):
    p = Vector(p); cyl(p - Vector((0, 0, r * 3)), r * 1.12, r, h + r * 3); cyl(p + Vector((0, 0, h)), r * 1.32, r * 1.32, r * .5); cyl(p + Vector((0, 0, h + r * .5)), r * 1.25, 0, r * 3.1, toit)
    for k in range(3): cyl(p + Vector((0, -r * .94, h * (.35 + .2 * k))), r * .16, r * .16, r * .5, 'ombre', 6)
def temple(p, s):
    # sanctuaire : terrasses, colonnade, coupole d'or, quatre flèches
    p = Vector(p); [cyl(p + Vector((0, 0, z * s)), a * s, b * s, h * s, m, 40) for z, a, b, h, m in ((-1.2, 2.4, 2.1, 1.3, 'pierre'), (.1, 1.75, 1.7, .22, 'pierre'), (.3, 1.05, 1.05, 1.1, 'ombre'), (1.4, 1.62, 1.62, .22, 'pierre'), (1.62, 1.1, 1.05, .55, 'pierre'))]
    for k in range(14): a = k / 14 * 6.283; cyl(p + Vector((1.42 * math.cos(a), 1.42 * math.sin(a), .3)) * 1 if False else p + Vector((1.42 * math.cos(a) * s, 1.42 * math.sin(a) * s, .3 * s)), .11 * s, .10 * s, 1.12 * s, 'pierre', 8)
    a = np.linspace(0, 1, 9); [cyl(p + Vector((0, 0, (2.17 + math.sin(a[i] * 1.57) * 1.05) * s)), math.cos(a[i] * 1.57) * 1.05 * s, math.cos(a[i + 1] * 1.57) * 1.05 * s, (math.sin(a[i + 1] * 1.57) - math.sin(a[i] * 1.57)) * 1.05 * s, 'or_', 28) for i in range(8)]; cyl(p + Vector((0, 0, 3.2 * s)), .1 * s, 0, 1.1 * s, 'or_', 8)
    for x, y in ((-1, -1), (1, -1), (-1, 1), (1, 1)): tour(p + Vector((x * 1.75 * s, y * 1.75 * s, -.2 * s)), .3 * s, 2.5 * s)
def arche(pts, ep, g, n=420, nt=150, plat=.8):
    # roche en arc le long d'une courbe passant par pts (épaisseur ep, m, plus forte aux pieds)
    P0, P1, P2, P3 = [np.array(p[:]) for p in pts]; t = np.linspace(0, 1, n)[:, None]; C = (1 - t) ** 3 * P0 + 3 * (1 - t) ** 2 * t * P1 + 3 * (1 - t) * t * t * P2 + t ** 3 * P3
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); L = np.cross(T, [0, 0, 1.]); L /= np.maximum(np.linalg.norm(L, axis=1, keepdims=True), .2); U = np.cross(L, T)
    a = np.linspace(0, 2 * np.pi, nt, False); e = ep * (1 + 1.3 * np.abs(2 * t - 1) ** 2.5); D = L[:, None] * np.cos(a)[None, :, None] + U[:, None] * np.sin(a)[None, :, None] * plat; Q = C[:, None] + D * e[:, None]; q = Q.reshape(-1, 3) / (ep * 4)
    col = fbm(q * [5, 5, 1.6] + g, 5, True); gr = fbm(q * 2 + g, 4); Q = Q + D * e[:, None] * (.34 * col + .5 * gr).reshape(n, nt, 1); Pp = Q.reshape(-1, 3); f = grille(n, nt)[:, ::-1]; N = normales(Pp, f); 
    objet('arche', Pp, f, 'roche', teinter(Pp, N, col, np.ones(len(Pp)), g, ep * 5), lisse=True); return C
def pont(a, b, larg=9, fleche=.10, piles=7):
    # pont de pierre claire : tablier en arc léger, arcades sous lui
    a, b = Vector(a), Vector(b); n = piles * 12; d = (b - a); lt = d.length; h = Vector((-d.y, d.x, 0)).normalized() * larg / 2; v, f = [], []
    for i in range(n + 1):
        u = i / n; p = a + d * u + Vector((0, 0, lt * fleche * 4 * u * (1 - u))); w = abs(((u * piles) % 1) * 2 - 1); ep = lt / piles * (.10 + .55 * (1 - math.sqrt(max(0, 1 - w ** 2 * .98)))) + 3
        for s in (-1, 1): v += [(p + h * s + Vector((0, 0, 2)))[:], (p + h * s - Vector((0, 0, ep)))[:]]
        if i: k = 4 * i; f += [[k - 4, k, k + 1, k - 3], [k - 2, k - 1, k + 3, k + 2], [k - 4, k - 2, k + 2, k], [k - 3, k + 1, k + 3, k - 1]]
    objet('pont', np.array(v), np.array(f), 'pierre')
def eclats(c, R, n, g, tmin=5, tmax=22):
    k = np.random.default_rng(g)
    for i in range(n):
        a, d = k.uniform(0, 6.28), R * k.uniform(1.05, 1.7); ile(Vector(c) + Vector((d * math.cos(a), d * math.sin(a) * .6, R * k.uniform(-.75, .12))), k.uniform(tmin, tmax), g * 31 + i, prof=k.uniform(1.2, 2.2), res=.16, arbres=2 if k.uniform() < .6 else 0, racines=1)
AVANT = -math.pi / 2  # vers le joueur

if nom == 'A':  # La Couronne : une île maîtresse immense, montagne et sanctuaire, ses satellites autour
    ROSE[0] = .07; D = 2300; c = ecran(1395, 700, D); R = 300
    m = ile(c, R, 3, pics=[(.10, .22, 1.02, .62), (-.34, .28, .62, .46), (.52, .16, .46, .40), (-.62, .02, .22, .3)], prof=1.02, res=1.5, ovale=1.16, racines=9, arbres=420, eff=1.12, fal=.24, vide=((-.20, -.55, .34), (.2, -.6, .2)))
    p = m['dessus'](-.20, -.55); [cyl(p + Vector((0, 0, z)), r0, r1, h, 'pierre', 48) for z, r0, r1, h in ((-30, 92, 86, 38), (8, 70, 66, 14))]; temple(p + Vector((0, 0, 24)), 25)
    [tour(p + Vector((82 * math.cos(a), 82 * math.sin(a), 4)), 6.5, h) for a, h in ((3.5, 44), (4.2, 26), (5.2, 26), (5.95, 44))]; [tour(m['dessus'](x, y), r, h) for x, y, r, h in ((.22, -.62, 7, 58), (.30, -.55, 5, 36), (.42, -.58, 6, 44))]
    for an, l, h in ((AVANT - .72, 26, 300), (AVANT + .16, 44, 430), (AVANT + .80, 20, 270), (AVANT - 1.12, 15, 210)): cascade(m['bord'](an), an, l, h)
    s = [(ecran(985, 610, 2700), 92, 5, .3), (ecran(1130, 420, 3000), 70, 6, .5), (ecran(1745, 560, 2800), 105, 7, .45), (ecran(1840, 815, 2100), 58, 8, 0), (ecran(1085, 850, 2000), 52, 9, 0), (ecran(1640, 345, 3500), 80, 10, .6), (ecran(840, 780, 3700), 95, 11, .5), (ecran(1890, 420, 4200), 90, 14, .3)]
    v = [ile(p, r, g, pics=[(.1, .2, h, .6)] if h else (), res=.6, arbres=45, racines=3, prof=1.35) for p, r, g, h in s]
    pont(v[0]['bord'](0.0, .9), m['bord'](math.pi, .93), 11, .05, 7); [cascade(v[i]['bord'](AVANT + .2), AVANT + .2, l, h) for i, l, h in ((0, 13, 170), (2, 15, 200), (1, 9, 150))]
    tour(v[2]['dessus'](-.2, -.3), 7, 42); tour(v[1]['dessus'](-.1, -.3), 6, 36); eclats(c, R, 16, 4)
if nom == 'B':  # L'Escalier du ciel : des îles qui montent, reliées par des ponts, l'eau tombe de l'une à l'autre
    ROSE[0] = .12
    s = [(ecran(1010, 905, 3300), 105, 21, .25), (ecran(1190, 800, 2750), 120, 22, .3), (ecran(1430, 805, 2150), 118, 23, .28), (ecran(1690, 700, 2250), 135, 24, .4), (ecran(1520, 500, 2700), 120, 25, .45), (ecran(1270, 385, 3000), 118, 26, .5), (ecran(1500, 215, 3300), 150, 27, .95)]
    v = [ile(p, r, g, pics=[(.15, .3, h, .6), (-.4, .2, h * .55, .4)], res=.95, arbres=120, racines=5, prof=1.05) for p, r, g, h in s]
    for i in range(6):
        a, b = v[i], v[i + 1]; d = b['c'] - a['c']; an = math.atan2(d.y, d.x); pont(a['bord'](an, .9), b['bord'](an + math.pi, .9), 10, .06, 6)
    for i, da, l, h in ((6, .2, 26, 330), (5, -.2, 20, 300), (4, .3, 20, 280), (3, .1, 24, 330), (2, .3, 20, 230), (1, -.2, 16, 220), (0, .2, 14, 160), (3, .8, 12, 200)): cascade(v[i]['bord'](AVANT + da), AVANT + da, l, h)
    temple(v[6]['dessus'](-.05, -.35) + Vector((0, 0, 4)), 17); [tour(v[i]['dessus'](x, y), r, h) for i, x, y, r, h in ((3, -.4, -.3, 7, 44), (3, -.2, -.45, 5, 28), (1, .3, -.3, 6, 36), (5, .3, -.3, 6, 40), (2, .4, -.35, 6, 32), (6, .4, -.3, 7, 50), (6, -.5, -.3, 7, 44))]
    [eclats(v[i]['c'], v[i]['R'], 4, 60 + i, 4, 13) for i in (1, 3, 4, 6)]
if nom == 'C':  # La Porte du ciel : deux masses, une arche de roche géante, une cascade qui tombe de la clef
    ROSE[0] = .07; D = 2300
    g1 = ile(ecran(1075, 745, D), 170, 41, pics=[(-.15, .25, .95, .62), (.38, .0, .7, .45)], prof=1.35, res=1.2, racines=6, arbres=200); d1 = ile(ecran(1745, 735, D), 195, 42, pics=[(.2, .25, 1.0, .62), (-.4, .0, .75, .45)], prof=1.3, res=1.3, racines=6, arbres=230)
    arche([ecran(1125, 730, D), ecran(1180, 300, D), ecran(1620, 270, D), ecran(1690, 715, D)], 27, 5.5); cle = ecran(1412, 418, D)
    temple(cle + Vector((0, 0, 4)), 13); cascade(cle + Vector((0, -30, -8)), AVANT, 30, 380, 14); [cascade(cle + Vector((x, -26, -14)), AVANT, l, h, 8) for x, l, h in ((-52, 9, 260), (60, 12, 300))]
    for i, da, l, h in ((g1, -.3, 22, 260), (g1, .6, 13, 210), (d1, .25, 28, 300), (d1, -.6, 14, 230)): cascade(i['bord'](AVANT + da), AVANT + da, l, h)
    [tour(i['dessus'](x, y), r, h) for i, x, y, r, h in ((g1, -.35, -.4, 7, 46), (g1, -.1, -.5, 5, 30), (d1, .3, -.45, 7, 48), (d1, .5, -.3, 6, 34), (d1, .05, -.55, 5, 26))]
    v = [ile(p, r, g, pics=[(.1, .2, h, .6)], res=.6, arbres=50, racines=3) for p, r, g, h in ((ecran(1370, 830, 3700), 135, 43, .6), (ecran(1500, 760, 4400), 110, 44, .7), (ecran(880, 560, 3000), 75, 45, .4), (ecran(1880, 420, 3200), 90, 46, .5), (ecran(905, 850, 2700), 58, 47, .2))]
    [cascade(v[i]['bord'](AVANT), AVANT, l, h) for i, l, h in ((0, 20, 230), (2, 10, 150), (3, 12, 170))]; eclats(g1['c'], 170, 8, 5); eclats(d1['c'], 195, 8, 6)

cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; co.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_width = 36; cam.lens = F / W * 36; cam.clip_end = 20000; cam.clip_start = 1
# horizon au bas de l'image ; centre optique en x = 1030 (image : 59 à 2000)
cam.shift_y = (H / 2) / W; cam.shift_x = -((1030 - 59) - W / 2) / W
so = bpy.data.lights.new('s', 'SUN'); so.energy = 5.6; so.angle = .01; so.color = (1, .94, .82); ob = bpy.data.objects.new('s', so); S.collection.objects.link(ob); ob.rotation_euler = Vector((.80, .42, -.62)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (.50, .68, 1, 1); bg.inputs[1].default_value = .50
ou = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], ou.inputs[0])
S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in pr.devices]; S.cycles.device = 'GPU'
S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.max_bounces = 3; S.cycles.transparent_max_bounces = 24; S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'
S.render.resolution_x = W; S.render.resolution_y = H; S.render.resolution_percentage = ECH; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = sortie; print('TRIS', sum(len(o.data.polygons) for o in S.objects if o.type == 'MESH') * 2)
bpy.ops.render.render(write_still=True)
