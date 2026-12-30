# blender -b -P habiller.py -- <vue> <sortie> [échelle] [échantillons]   vue : pres:<type> | capture
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'iles.py')).read(); exec(src[:src.index("if nom == 'A'")])
import openvdb
DOS = os.path.dirname(os.path.abspath(__file__)); RAC = os.path.abspath(os.path.join(DOS, '../../../../public/textures/matieres/falaise.jpg'))
def corps_roche(n, L):
    # couleur des sommets × matière de roche du jeu (falaise.jpg), à deux tailles ; relief tiré de son ton ; rien sur l'herbe
    a = n('ShaderNodeVertexColor', layer_name='c'); tc = n('ShaderNodeTexCoord'); im = bpy.data.images.load(RAC, check_existing=True); im.colorspace_settings.name = 'Non-Color'; tons = []
    for t in (75, 21):
        mp = n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / t, 1 / t, 1 / t / 1.5); L.new(tc.outputs['Object'], mp.inputs[0]); te = n('ShaderNodeTexImage', projection='BOX', projection_blend=.35); te.image = im; L.new(mp.outputs[0], te.inputs[0]); se = n('ShaderNodeSeparateColor'); L.new(te.outputs[0], se.inputs[0]); tons.append(se.outputs[2])
    m = n('ShaderNodeMath', operation='MULTIPLY_ADD'); L.new(tons[0], m.inputs[0]); m.inputs[1].default_value = 1.1; L.new(tons[1], m.inputs[2]); r = n('ShaderNodeMapRange'); L.new(m.outputs[0], r.inputs[0]); r.inputs[1].default_value = .62; r.inputs[2].default_value = 1.40; r.inputs[3].default_value = .62; r.inputs[4].default_value = 1.32
    u = n('ShaderNodeMix', data_type='FLOAT'); L.new(a.outputs[1], u.inputs[0]); u.inputs[2].default_value = 1; L.new(r.outputs[0], u.inputs[3])
    v = n('ShaderNodeVectorMath', operation='SCALE'); L.new(a.outputs[0], v.inputs[0]); L.new(u.outputs[0], v.inputs['Scale']); bu = n('ShaderNodeBump'); bu.inputs['Distance'].default_value = 2.6; bu.inputs['Strength'].default_value = .85; L.new(u.outputs[0], bu.inputs['Height'])
    d = n('ShaderNodeBsdfDiffuse'); d.inputs[1].default_value = .6; L.new(v.outputs[0], d.inputs[0]); L.new(bu.outputs[0], d.inputs['Normal']); return [d.outputs[0]]
def corps_feuille(c1, c2):
    def f(n, L):
        o = n('ShaderNodeObjectInfo'); m = n('ShaderNodeMix', data_type='RGBA'); L.new(o.outputs['Random'], m.inputs[0]); m.inputs[6].default_value = (*c1, 1); m.inputs[7].default_value = (*c2, 1); d = n('ShaderNodeBsdfDiffuse'); t = n('ShaderNodeBsdfTranslucent'); x = n('ShaderNodeMixShader'); x.inputs[0].default_value = .28
        L.new(m.outputs[2], d.inputs[0]); L.new(m.outputs[2], t.inputs[0]); L.new(d.outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); return [x.outputs[0]]
    return f
M['roche'] = matiere('roche2', corps_roche); M['chene'] = matiere('chene', corps_feuille((.055, .13, .022), (.17, .27, .045))); M['pin'] = matiere('pin', corps_feuille((.025, .075, .035), (.06, .13, .045))); M['cerisier'] = matiere('cerisier', corps_feuille((.62, .22, .30), (.78, .42, .46))); M['tronc'] = matiere('tronc', uni((.10, .07, .05)))
M['pierre'] = matiere('pierre2', uni((.50, .45, .36))); M['toit'] = matiere('toit2', uni((.07, .17, .30))); M['or_'] = matiere('or2', uni((.52, .33, .10)))
kr = np.random.default_rng(5)
def feuillage(centres, rayons, n, taille, aplat=1.):
    v, f = [], []; vol = np.array(rayons) ** 2; qui = kr.choice(len(centres), n, p=vol / vol.sum()); dr = kr.normal(size=(n, 3)); dr /= np.linalg.norm(dr, axis=1, keepdims=True); pos = np.array(centres)[qui] + dr * (np.array(rayons)[qui] * kr.uniform(.78, 1.08, n))[:, None] * [1, 1, aplat]
    a = np.cross(dr + kr.normal(size=(n, 3)) * .55, kr.normal(size=(n, 3))); a /= np.linalg.norm(a, axis=1, keepdims=True); c = np.cross(a, dr); c /= np.maximum(np.linalg.norm(c, axis=1, keepdims=True), .1); t = taille * kr.uniform(.6, 1.3, (n, 1)); return np.stack([pos - a * t - c * t, pos + a * t - c * t, pos + a * t + c * t, pos - a * t + c * t], 1).reshape(-1, 3), np.arange(n * 4).reshape(-1, 4)
def modele(nm, v, f, mat, tr=None):
    o = objet(nm, v, f, mat); me = o.data; bpy.data.objects.remove(o); return me
CH, PI = [], []
for k in range(6):
    nb = kr.integers(6, 11); ce = np.c_[kr.uniform(-.42, .42, (nb, 2)), kr.uniform(.38, .86, nb)]; ce[:, :2] *= np.where(ce[:, 2:] > .7, .55, 1); CH.append(modele(f'chene{k}', *feuillage(ce, list(kr.uniform(.16, .27, nb)), 620, .058, .8), 'cerisier' if k == 5 else 'chene'))
for k in range(4):
    zc = np.linspace(.16, .95, 9); PI.append(modele(f'pin{k}', *feuillage(np.c_[kr.uniform(-.02, .02, (9, 2)), zc], list((1 - zc) * .27 + .025), 420, .042, .55), 'pin'))
def planter(ps, coll, h0, h1, choix):
    for q in ps:
        o = bpy.data.objects.new('v', choix[kr.integers(len(choix))]); h = kr.uniform(h0, h1); o.matrix_world = Matrix.LocRotScale(Vector(q) - Vector((0, 0, h * .06)), Matrix.Rotation(kr.uniform(0, 6.28), 3, 'Z').to_quaternion(), Vector((h * kr.uniform(.8, 1.15), h * kr.uniform(.8, 1.15), h))); coll.objects.link(o)
ro = lambda l: np.array(l)
def sculpture(nm, dens=1., cascades=3, sanct=False):
    # une île sculptée : collection à instancier, sommets au repère de l'île
    D = np.load(f'{DOS}/{nm}.npz'); p = float(D['p']); O = D['o'].astype(float); g = openvdb.FloatGrid(8.0); g.copyFromArray((-D['s']).astype('f4')); V, Q = g.convertToQuads(isovalue=0.0); V = V.astype('f8') * p; Q = Q[:, ::-1].astype(int)
    N = normales(V, Q); ctr = V[Q[:, 0]]; 
    if (N * (V - V.mean(0))).sum() < 0: Q = Q[:, ::-1]; N = -N
    def lire(ch, q, pas):
        u = np.clip(q / pas, 0, np.array(ch.shape) - 1.001); i = u.astype(int); f = u - i; o = 0
        for a in np.ndindex(*([2] * ch.ndim)): o = o + ch[tuple(i[:, k] + a[k] for k in range(ch.ndim))] * np.prod([f[:, k] if a[k] else 1 - f[:, k] for k in range(ch.ndim)], 0)
        return o
    occ, occ2 = lire(D['occ'], V, 2 * p), lire(D['occ2'], V, 2 * p); xy = V[:, :2]; T, A, d, eau, h = [lire(D[k], xy, p) for k in ('T', 'A', 'd', 'eau', 'h')]; W = V + O; pro = T - W[:, 2]; s = 3.7
    ech = min(1, (np.ptp(V[:, 0]) / 700) ** .5)
    cav = np.clip((.5 - occ) * 4.2, -1, 1); large = np.clip((.62 - occ2) * 2.6, 0, 1)
    t1, t2, t3 = fbm(W / (120 * ech) + s, 4), fbm(W / (22 * ech) + s, 3), fbm(W / 7 + s, 2)
    zz = W[:, 2] - lire(D['pente'], xy, p); banc = fbm(np.c_[zz / (11 * ech), zz * 0, W[:, 0] / 260] + s, 4); coul = fbm(np.c_[W[:, :2] / (9 * ech), W[:, 2] / (95 * ech)] + s, 4)
    # calcaire clair, bancs ocre et gris, creux sombres, coulures noires et rousses sous les rebords
    c = ro([.50, .42, .33]) * np.ones((len(V), 1)); mel = lambda c, q, k: c * (1 - k[:, None]) + ro(q) * k[:, None]
    c = mel(c, [.66, .57, .45], sm(-.05, .45, banc + .4 * t2)); c = mel(c, [.33, .29, .27], sm(.05, .5, -banc + .5 * t1) * .8); c = mel(c, [.56, .34, .20], sm(.10, .5, t1 + .3 * banc) * .5)
    c = mel(c, [.16, .145, .14], sm(.06, .34, coul) * .74 * sm(.55, .1, np.abs(N[:, 2]))); c = mel(c, [.74, .68, .58], sm(.12, .45, -coul + .2 * t2) * .4)
    c = c * (.30 + .78 * sm(-.55, .45, cav + .15 * t2) * (.45 + .55 * large))[:, None] * 1.42 * ro([1.05, 1., .90])
    # mousse et herbe : replats, vires, bord ; roche nue sur les fortes pentes ; éboulis ; neige en haut
    haut = sm(26, 5, pro); nz = N[:, 2] + .20 * t2 + .10 * t3; alti = h / max(D['h'].max(), 1)
    her = haut * sm(.60, .78, nz) * (1 - sm(.34, .60, alti + .20 * t1)) + (1 - haut) * sm(.62, .80, nz) * sm(-.5, -.1, t1 + .2) * .9; her = np.clip(her, 0, 1); mousse = (1 - her) * sm(.05, .5, N[:, 2] + .5 * t2) * sm(210 * ech, 10, pro) * .95
    c = mel(c, [.13, .19, .055], np.clip(mousse, 0, 1)); hc = ro([.17, .29, .045]) + (ro([.34, .42, .10]) - ro([.17, .29, .045])) * np.clip(.5 + t1 * 1.1 + .5 * t2, 0, 1)[:, None]; hc = hc * (.62 + .45 * sm(-.4, .3, cav))[:, None]; c = c * (1 - her[:, None]) + hc * her[:, None]
    if nm == 'maitresse': c = mel(c, [.86, .90, .97], sm(.66, .82, alti + .12 * t2 + .1 * cav) * sm(.38, .62, N[:, 2] + .12 * t2) * haut)
    c = mel(c, [.55, .74, .82], np.clip(eau * 1.2 - .25, 0, 1) * haut * sm(0, .3, N[:, 2])); alpha = 1 - np.clip(her + eau * haut, 0, 1)
    if nm in ('cite', 'cite2'): PC = cites.PLANS[nm]; xc, yc = W[:, 0] - PC['c'][0], (W[:, 1] - PC['c'][1]) / PC['y']; dal = ((np.hypot(xc, yc) < cites.rayon(PC, 0, np.arctan2(yc, xc)) + 3) & (haut > .3)) * (1 - .55 * sm(.0, .3, t2)); c = mel(c, [.60, .55, .43], dal); her = her * (1 - dal)
    o = objet(nm, W, Q, 'roche', c, lisse=True); a = o.data.color_attributes['c']; a.data.foreach_set('color', np.c_[c, alpha].astype('f4').ravel()); col = bpy.data.collections.new(nm); col.objects.link(o); S.collection.objects.unlink(o); print(nm, 'faces', len(Q))
    # forêts : vallons humides et replats, clairières ; sapins en altitude ; buissons sur les vires
    f = fbm(np.c_[W[:, :2] / (62 * ech), W[:, 2] * 0] + 9, 3); hum = np.clip((np.log(np.maximum(A, 1)) - 4) / 4, 0, 1); ok = haut * (nz > .72) * (d > 3 * p) * (eau < .25)
    if nm in ('cite', 'cite2'): PC = cites.PLANS[nm]; xc, yc = W[:, 0] - PC['c'][0], (W[:, 1] - PC['c'][1]) / PC['y']; ok = ok * (np.hypot(xc, yc) > cites.rayon(PC, 0, np.arctan2(yc, xc)) + 8)
    if sanct:
        for a_, b_, r_ in ((-62, -84, 39), (112, -112, 20)): ok = ok * (np.hypot(W[:, 0] - a_, W[:, 1] - b_) > r_)
        ok = ok * ~((np.abs(W[:, 0] + 62) < 22) & (W[:, 1] < -92))
    w1 = ok * sm(-.12, .12, f + .35 * hum - .10) * (alti < .30); w2 = ok * sm(-.25, .1, f + .3 * hum) * (alti > .16) * (alti < .56); w3 = (1 - haut) * (N[:, 2] > .66) * (pro < 190 * ech); air = p * p
    for w, nb, h0, h1, ch in ((w1, .016, 8, 16, CH[:5] * 2 + CH[5:] * 2), (w2, .017, 8, 17, PI), (w3, .020, 5, 11, CH[:4] * 3 + CH[5:]), (ok * (alti < .3), .003, 3, 6, CH[:5])):
        if w.sum() < 1: continue
        m = min(int(w.sum() * air * nb * dens / ech), 9000); ii = kr.choice(len(W), min(m, int((w > 0).sum())), False, w / w.sum()); gd = ech ** .4 * (1 if ech > .8 else 1.45); planter(W[ii], col, h0 * gd, h1 * gd, ch)
    w4 = (haut < .6) * (pro > 3) * (pro < 26 * ech) * (N[:, 2] < .5) * sm(-.16, .12, fbm(np.c_[W[:, :2] / 34, W[:, 2] * 0] + 3, 3)); nl = min(int((w4 > 0).sum()), int(w4.sum() * air * .030))
    if nl: ii = kr.choice(len(W), nl, False, w4 / w4.sum()); planter(W[ii] - [0, 0, 4], col, 5, 9, CH[:4])
    # cascades : aux bords où passe le plus d'eau, côté joueur
    av = set(S.collection.objects); gx, gy = np.gradient(D['d'].astype(float)); bo = np.argwhere((D['d'] > .5 * p) & (D['d'] < 3 * p)); val = D['A'][tuple(bo.T)] * np.array([1.0 if gy[i, j] > -.1 else .12 for i, j in bo]); pris = []
    for q in np.argsort(-val):
        i, j = bo[q]; P0 = ro([O[0] + i * p, O[1] + j * p]);
        if any(np.hypot(*(P0 - q2)) < 85 * ech for q2 in pris): continue
        pris.append(P0); r = len(pris) - 1; di = math.atan2(-gy[i, j], -gx[i, j]); la = (19 if nm == 'cite' else 17 if sanct else 9 * ech + 2) * (1, .72, .55, .45, .4, .35)[min(r, 5)]; ht = (300 if sanct or nm == 'cite' else 210 * ech) * (1, .8, .9, .6, .7, .5)[min(r, 5)]
        base = Vector((P0[0], P0[1], float(D['T'][i, j]) + .5)); cascade(base, di, la, ht, 9 + la * .5, 5)
        for k in (-1, 1): te = Vector((-math.sin(di), math.cos(di), 0)); cascade(base + te * la * k * random.uniform(.38, .55), di, la * random.uniform(.35, .5), ht * random.uniform(.45, .7), 7 + la * .4, 5, 0)
        if len(pris) >= cascades: break
    if sanct:
        zt = lambda x, y: float(D['T'][int((x - O[0]) / p), int((y - O[1]) / p)]); q = Vector((-62, -84, zt(-62, -84))); [cyl(q + Vector((0, 0, z_)), r0, r1, h_, 'pierre', 48) for z_, r0, r1, h_ in ((-7, 38, 36, 8), (1, 30, 29, 5))]; temple(q + Vector((0, 0, 7)), 10)
        [tour(q + Vector((35 * math.cos(a), 35 * math.sin(a), -2)), 2.9, h_ * .85) for a, h_ in ((3.5, 30), (4.2, 18), (5.2, 18), (5.95, 30))]; z2 = zt(112, -112); [tour(Vector((112 + x, -112 + y, z2)), r_, h_) for x, y, r_, h_ in ((0, 0, 6, 44), (-13, 5, 4, 24), (12, 7, 4.5, 31))]
    if nm in ('cite', 'cite2'): ville(nm, float(D['z0']), col)
    for o in set(S.collection.objects) - av: col.objects.link(o); S.collection.objects.unlink(o)
    return col
sys.path.insert(0, DOS); exec(open(DOS + '/batir.py').read())
def poser(col, c, e=1., rot=0.):
    o = bpy.data.objects.new(col.name, None); o.instance_type = 'COLLECTION'; o.instance_collection = col; o.matrix_world = Matrix.LocRotScale(Vector(c), Matrix.Rotation(rot, 3, 'Z').to_quaternion(), Vector((e, e, e))); S.collection.objects.link(o)
vue, *q = nom.split(':')
if vue == 'pres':
    t = q[0]; maitre = t in ('maitresse', 'cite'); poser(sculpture(t, sanct=t == 'maitresse', cascades=5 if maitre else 2), (0, 2300 if maitre else 1500, 330 if maitre else 260))
else:
    exec(open(DOS + '/archipel.py').read())
exec(src[src.index("cam = bpy.data.cameras.new('c')"):src.index("S.render.engine")])
if vue == 'pres':  # portrait : la caméra vise l'île, plus serrée
    cam.shift_x = cam.shift_y = 0; b_ = 860 if maitre else dict(aiguille=430, dalle=420, arche=440, grappe=390, cite2=600).get(t, 520); cible = Vector((0, 2300 if maitre else 1500, 310 if maitre else 245)); cam.lens = 36 * cible.length / (b_ * 1.18); co.rotation_euler = cible.to_track_quat('-Z', 'Y').to_euler(); S.render.film_transparent = False; W, H = 1600, 1100 if True else 0
exec(src[src.index("S.render.engine"):].replace('S.render.film_transparent = True', "S.render.film_transparent = True").replace("sum(len(o.data.polygons) for o in S.objects if o.type == 'MESH') * 2", "len(S.objects)"))
