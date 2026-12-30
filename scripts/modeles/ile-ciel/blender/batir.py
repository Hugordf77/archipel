# Cités célestes : exécuté dans habiller.py (Blender). Murs à arcades, maisons, tours, palais, escalier et chutes d'eau.
import cites
from collections import defaultdict
def corps_pierre(c1, c2):
    def f(n, L):
        g = n('ShaderNodeTexCoord'); z = n('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = .06; z.inputs['Detail'].default_value = 6; L.new(g.outputs['Object'], z.inputs[0]); r = n('ShaderNodeMapRange'); L.new(z.outputs[0], r.inputs[0]); r.inputs[1].default_value = .35; r.inputs[2].default_value = .65
        m = n('ShaderNodeMix', data_type='RGBA'); L.new(r.outputs[0], m.inputs[0]); m.inputs[6].default_value = (*c1, 1); m.inputs[7].default_value = (*c2, 1); d = n('ShaderNodeBsdfDiffuse'); L.new(m.outputs[2], d.inputs[0]); return [d.outputs[0]]
    return f
def corps_metal(c):
    def f(n, L):
        d = n('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*c, 1); g = n('ShaderNodeBsdfGlossy'); g.inputs[0].default_value = (*[min(1, x * 1.5) for x in c], 1); g.inputs[1].default_value = .32; x = n('ShaderNodeMixShader'); x.inputs[0].default_value = .42; L.new(d.outputs[0], x.inputs[1]); L.new(g.outputs[0], x.inputs[2]); return [x.outputs[0]]
    return f
def corps_filet(n, L): e = n('ShaderNodeEmission'); e.inputs[0].default_value = (.70, .88, .97, 1); return [e.outputs[0]]
M['mur'] = matiere('mur', corps_pierre((.56, .49, .37), (.42, .36, .27))); M['clair'] = matiere('clair', corps_pierre((.68, .62, .50), (.55, .49, .38))); M['dore'] = matiere('dore', corps_metal((.80, .50, .12))); M['jade'] = matiere('jade', corps_pierre((.045, .23, .23), (.08, .31, .29))); M['tuile'] = matiere('tuile', corps_pierre((.36, .14, .075), (.46, .21, .11))); M['nuit'] = matiere('nuit', uni((.09, .085, .11))); M['filet'] = matiere('filet', corps_filet)
M.update(vitre=M['nuit'], creux=M['nuit'], sol=M['mur'], enduit=M['clair'])
M['bois'] = M['tronc']; CHUTES_VILLE = []
class Chantier:
    # pièces : (matière, sommets, faces, repère de matière, période du repère, detail, sol, teinte) ; detail 0 : partout, 1 : de près, 2 : de loin
    def __init__(s): s.p, s.det, s.sol = [], 0, False
    def add(s, mat, v, f, loc=None, per=None, teinte=1.): v = np.asarray(v, 'f8').reshape(-1, 3); s.p.append((mat, v, np.asarray(f).reshape(-1, 4), v if loc is None else np.asarray(loc, 'f8').reshape(-1, 3), per, s.det, s.sol, teinte))
    def boite(s, mat, p, dx, dy, h, a=0, toit=None, ht=0, teinte=1.):
        # boîte posée en p, tournée de a ; toit à quatre pans
        ca, sa = math.cos(a), math.sin(a); q = np.array([[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy]]) / 2; R = lambda q, z: np.c_[p[0] + q[:, 0] * ca - q[:, 1] * sa, p[1] + q[:, 0] * sa + q[:, 1] * ca, np.full(len(q), p[2] + z)]; L = lambda q, z: np.c_[q + [p[0] * 7.3 % 5, p[1] * 3.1 % 5], np.full(len(q), z)]
        s.add(mat, np.r_[R(q, 0), R(q, h)], [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]], np.r_[L(q, 0), L(q, h)], None, teinte)
        if toit: e = q * 1.14; k = max(0, dx - dy) / 2; f = np.array([[-k, 0], [k, 0]]); s.add(toit, np.r_[R(e, h), R(f, h + ht)], [[0, 1, 5, 4], [2, 3, 4, 5], [1, 2, 5, 5], [3, 0, 4, 4]], np.r_[L(e, h), L(f, h + ht)], None, .85 + .3 * (p[0] * 1.7 % 1))
    def tourne(s, mat, p, prof, n=16):
        a = np.linspace(0, 2 * np.pi, n, False); pr = np.array(prof, float); v = np.stack([p[0] + pr[:, :1] * np.cos(a), p[1] + pr[:, :1] * np.sin(a), p[2] + np.repeat(pr[:, 1:], n, 1)], -1).reshape(-1, 3)
        rr = pr[:, 0].max(); lg = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]; s.add(mat, v, grille(len(pr), n)[:, ::-1], np.stack([np.repeat((a * rr)[None], len(pr), 0), np.zeros((len(pr), n)), np.repeat(lg[:, None], n, 1)], -1), 2 * np.pi * rr)
    def rang(s, mat, P, k, a, prof):
        # bande qui suit le contour k : prof = [(écart, altitude, ...)] ; altitude : nombre ou un par angle
        n = len(a); R_ = [np.c_[np.array(cites.bord(P, k, a, dr)).T, np.broadcast_to(z_, n)] for dr, z_ in prof]; lg = np.r_[0, np.cumsum([np.hypot(b[0] - c[0], np.mean(b[1]) - np.mean(c[1])) for b, c in zip(prof[1:], prof)])]; u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R_[0][:, :2], axis=0), axis=1))]
        s.add(mat, np.concatenate(R_), grille(len(prof), n)[:, ::-1], np.stack([np.tile(u, (len(prof), 1)), np.zeros((len(prof), n)), np.repeat(lg[:, None], n, 1)], -1), u[-1] + 5)
    def baie(s, p, a, l, h, mat='vitre'):
        # baie à arc posée sur un mur dont la normale est a ; de près, un encadrement en saillie
        t = np.array([-math.sin(a), math.cos(a), 0]); u = np.array([0, 0, 1.]); no = np.array([math.cos(a), math.sin(a), 0]); p = np.array(p) + no * .25; w = l / 2; b = h - w
        s.add(mat, [p - t * w, p + t * w, p + t * w + u * b, p - t * w + u * b, p + t * w * .7 + u * (b + w * .7), p - t * w * .7 + u * (b + w * .7), p + u * h, p + u * h], [[0, 1, 2, 3], [3, 2, 4, 5], [5, 4, 6, 7]])
        d0 = s.det
        if d0 != 0: return
        s.det = 1; e = min(.55, max(.16, l * .13)); O = np.array([[-w, 0], [-w, b], [-.7 * w, b + .7 * w], [0, h], [.7 * w, b + .7 * w], [w, b], [w, 0]]); E = np.array([[-w - e, 0], [-w - e, b], [-.7 * w - .75 * e, b + .7 * w + .75 * e], [0, h + 1.2 * e], [.7 * w + .75 * e, b + .7 * w + .75 * e], [w + e, b], [w + e, 0]])
        D3 = lambda Q, z_: p + Q[:, :1] * t + Q[:, 1:] * u + no * z_; L3 = lambda Q, z_: np.c_[Q[:, :1], np.full((7, 1), z_), Q[:, 1:]]
        s.add('clair', np.r_[D3(O, -.05), D3(O, e * .8), D3(E, e * .8), D3(E, -.3)], grille(4, 7, False), np.r_[L3(O, 0), L3(O, e), L3(E, e), L3(E, 0)]); s.det = d0
    def tour(s, p, r, h, style='dore', n=14):
        s.tourne('clair', p, [(r * 1.18, -r * 2), (r * 1.1, h * .12), (r, h * .16), (r * .92, h * .80), (r * 1.22, h * .84), (r * 1.22, h * .87), (r * .80, h * .875), (r * .78, h), (r * 1.0, h * 1.01), (0, h * 1.012)], n); s.tourne('creux', (p[0], p[1], p[2] + h * .885), [(r * .815, 0), (r * .81, h * .08)], n)
        for k in range(6): a = k / 6 * 2 * np.pi + r; s.tourne('clair', (p[0] + r * .84 * math.cos(a), p[1] + r * .84 * math.sin(a), p[2] + h * .87), [(r * .10, 0), (r * .10, h * .13)], 4)
        for z in np.arange(.26, .76, max(.12, 11 / h)):
            for a in (AVANT, AVANT - .9, AVANT + .9): s.baie((p[0] + r * .97 * math.cos(a), p[1] + r * .97 * math.sin(a), p[2] + z * h), a, r * .26, r * .8)
        if style == 'fleche': s.tourne('jade', (p[0], p[1], p[2] + h), [(r * 1.15, 0), (r * .62, r * 1.7), (r * .24, r * 3.9), (0, r * 6.4)], n); s.tourne('dore', (p[0], p[1], p[2] + h + r * 5.9), [(r * .10, 0), (r * .16, r * .3), (0, r * 1.6)], 6)
        else: s.dome(p[0], p[1], p[2] + h, r * .98, 'dore', n)
    def dome(s, x, y, z, r, mat, n=20): t = np.linspace(0, 1, 9); s.tourne(mat, (x, y, z), [(r * (math.cos(q * 1.571) ** .8) * (1 + .13 * math.sin(q * 3.14)), r * 1.25 * math.sin(q * 1.571)) for q in t[:-1]] + [(r * .07, r * 1.36), (r * .10, r * 1.5), (0, r * 2.0)], n)
    def finir(s, nm, lot=(0, 1)):
        g = defaultdict(list)
        for q in s.p:
            if q[5] in lot: g[q[0]].append(q)
        out = []
        for m, l in g.items(): n = np.r_[0, np.cumsum([len(q[1]) for q in l])]; out.append(objet(f'{nm}-{m}', np.concatenate([q[1] for q in l]), np.concatenate([q[2] + d_ for q, d_ in zip(l, n)]), m))
        return out
    def volees(s, P, k, b_, h_, large=7.1, palier=4.5, pente=1.5):
        # grand escalier double le long du rempart k : deux volées qui montent vers l'axe et s'y rejoignent sur un palier
        fin = palier + (h_ - b_ + 3) * pente; t_ = np.linspace(0, 1.2, 4000); d0, d1 = 3.4, 3.4 + large
        for sg in (-1, 1):
            x, y = cites.bord(P, k, AVANT + sg * t_, (d0 + d1) / 2); lg = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; ang = lambda q: AVANT + sg * np.interp(q, lg, t_); alt = lambda q: h_ - np.maximum(q - palier, 0) / pente
            def bande(mat, q, prof, sol=False):  # prof : [(écart, fonction d'altitude)] ; q : abscisses
                a = ang(q); n = len(q); V = np.concatenate([np.c_[np.array(cites.bord(P, k, a, dr)).T, f_(q)] for dr, f_ in prof]); lv = np.r_[0, np.cumsum([max(.4, abs(prof[i + 1][0] - prof[i][0]) + abs(float(np.mean(prof[i + 1][1](q) - prof[i][1](q))))) for i in range(len(prof) - 1)])]
                G = grille(len(prof), n, False); s.sol = sol; s.add(mat, V, G[:, ::-1] if sg > 0 else G, np.stack([np.tile(q, (len(prof), 1)), np.zeros((len(prof), n)), np.repeat(lv[:, None], n, 1)], -1)); s.sol = False
            q = np.r_[0, np.linspace(palier, fin, 26)]
            s.det = 2; bande('clair', q, [(d1, alt), (d0 - 1.4, alt)], True); s.det = 0
            bande('clair', np.r_[0, palier], [(d1, alt), (d0 - 1.4, alt)])
            bande('clair', q, [(d1 + .9, lambda q: q * 0 + b_ - 4), (d1 + .9, lambda q: alt(q) + 1.05), (d1, lambda q: alt(q) + 1.05), (d1, lambda q: alt(q) - .1)])
            # marches, de près
            s.det = 1; m = int(round((h_ - b_ + 3) / .24)); e = np.linspace(palier, fin, m + 1); q2 = np.repeat(e, 2)[1:]; zz = np.repeat(h_ - np.arange(m + 1) * (h_ - b_ + 3) / m, 2)[:-1]; bande('clair', q2, [(d1, lambda q: zz), (d0 - 1.4, lambda q: zz)]); s.det = 0
            for q_ in np.arange(palier, fin - 5, 11.): x, y = cites.bord(P, k, float(ang(q_)), d1 + .45); s.boite('clair', (x, y, float(alt(q_)) - 1), 1.7, 1.7, 3.1, float(ang(q_)), 'dore', 1.3)
        x, y = cites.bord(P, k, AVANT, d1 + .95); s.baie((x, y, b_ + .1), AVANT, 5.4, min(11, (h_ - b_) * .72), 'creux')
def ville(nm, z0, coll):
    P = cites.PLANS[nm]; k0 = np.random.default_rng(12 if nm == 'cite' else 13); C = Chantier(); nk = len(P['R']); cx, cy = P['c']; grand = nm == 'cite'; verts = []; z = lambda k: z0 + cites.niveau(P, k)
    nor = lambda k, a: (lambda p, q: math.atan2(-(q[0] - p[0]), q[1] - p[1]))(cites.bord(P, k, a - .01), cites.bord(P, k, a + .01))
    for k in range(nk):
        n = int(P['R'][k] * 1.3); g_ = 4.6 / P['R'][k]; a = np.sort(np.r_[np.linspace(0, 2 * np.pi, n), AVANT + 2 * np.pi - g_, AVANT + 2 * np.pi - g_ * .97, AVANT + 2 * np.pi + g_ * .97, AVANT + 2 * np.pi + g_]); b_, h_ = z(k) - P['H'][k], z(k); ouv = abs(a - AVANT - 2 * np.pi) < g_ * .98; par = np.where(ouv, h_ + .02, h_ + 1.25)
        C.rang('mur', P, k, a, [(3.2, b_ - 9), (2.2, h_ - 2.4)]); C.rang('clair', P, k, a, [(2.2, h_ - 2.4), (3.6, h_ - 1.8), (3.6, par), (2.6, par), (2.6, h_ - .5)])
        C.sol = True; C.add('sol', np.r_[np.c_[np.array(cites.bord(P, k, a, 2.7)).T, a * 0 + h_], np.c_[(np.array(cites.bord(P, k + 1, a, 1.5)).T if k < nk - 1 else np.tile([[cx, cy]], (len(a), 1))), a * 0 + h_]], grille(2, len(a), False)[:, ::-1]); C.sol = False; C.volees(P, k, b_, h_, 7.1 if grand else 4.6)
        pas_ = 10.5; m = int(2 * np.pi * P['R'][k] * .9 / pas_)
        for i in range(m):
            t = (i + .5) / m * 2 * np.pi; x, y = cites.bord(P, k, t, 2.9); al = nor(k, t)
            if abs((t - AVANT + math.pi) % (2 * math.pi) - math.pi) * P['R'][k] < 7: continue
            C.baie((x, y, b_ + 1.5), al, 5.4, P['H'][k] * .66, 'creux')
        # contreforts à pinacles
        for i in range(0, m, 4): t = i / m * 2 * np.pi; x, y = cites.bord(P, k, t, 3); C.boite('clair', (x, y, b_ - 3), 4, 4, P['H'][k] + 5.5, nor(k, t), 'jade', 4)
        # maisons et tours sur la terrasse
        for rg, (dr, hm) in enumerate(((-11, (7, 13)), (-23, (11, 21)))):
            if k == nk - 1 or (rg and P['R'][k] - P['R'][k + 1] < 29): continue
            t = k0.uniform(0, .1)
            while t < 2 * np.pi - .05:
                l = k0.uniform(8, 15); pr_ = k0.uniform(8, 10); x, y = cites.bord(P, k, t, dr + k0.uniform(-1, 1)); al = nor(k, t); av = abs((t - AVANT + math.pi) % (2 * math.pi) - math.pi); st = k0.uniform(1.5, 5); q = k0.uniform()
                if k < nk - 1 and av * P['R'][k + 1] < 14 + P['H'][k + 1] * 1.5: l = 4
                elif q < .74: 
                    h = k0.uniform(*hm); C.boite('enduit', (x, y, z(k) - 1), l, pr_, h, al + math.pi / 2, ('tuile', 'jade', 'tuile', 'tuile')[k0.integers(4)] if not grand or k < 4 else 'jade', k0.uniform(3.5, 6), ((1, 1, 1), (1, .95, .86), (1, .91, .86), (.93, .96, 1), (.97, .93, .82))[k0.integers(5)]); fx, fy = x + math.cos(al) * (pr_ / 2), y + math.sin(al) * (pr_ / 2)
                    for e in range(int(h / 4.2)):
                        for w in (-.3, 0, .3): porte = e == 0 and w == 0; C.baie((fx - math.sin(al) * l * w, fy + math.cos(al) * l * w, z(k) + (.02 if porte else 1.1) + e * 4.1), al, 1.7 if porte else 1.3, 3 if porte else 2.2, 'bois' if porte else 'vitre')
                elif q < .84: C.tour((x, y, z(k)), k0.uniform(3.2, 5), k0.uniform(26, 48), 'fleche' if k0.uniform() < .6 else 'dore'); l = 9
                elif q < .89 and rg == 0: C.tourne('clair', (x, y, z(k)), [(7, -1), (7, 7), (7.6, 7.2), (7.6, 8.4), (6.6, 8.6)], 18); C.dome(x, y, z(k) + 8.4, 6.6, 'jade' if k0.uniform() < .5 else 'dore'); l = 15
                else: verts += [(x + k0.uniform(-4, 4), y + k0.uniform(-3, 3), z(k)) for _ in range(3)]; l = 9
                t += (l + st) / (P['R'][k] * .92)
        # jardins suspendus au bord, escalier, chutes d'eau de part et d'autre
        for t in k0.uniform(0, 6.283, int(P['R'][k] * .55)): x, y = cites.bord(P, k, t, -3.5); verts.append((x, y, z(k)))
        for t, lg in ((AVANT - .42, 7), (AVANT + .40, 7), (AVANT + .95, 5), (AVANT - 1.0, 5)) if grand else ((AVANT + .5, 4), (AVANT - .6, 4)):
            x, y = cites.bord(P, k, t, 4.6); al = nor(k, t); tx, ty = -math.sin(al) * lg / 2, math.cos(al) * lg / 2; ox, oy = math.cos(al) * 3, math.sin(al) * 3; CHUTES_VILLE.append((x, y, h_ + .3, b_, al, lg)); C.det = 2; C.add('filet', [(x - tx, y - ty, h_ + .3), (x + tx, y + ty, h_ + .3), (x + tx * 1.2 + ox, y + ty * 1.2 + oy, b_), (x - tx * 1.2 + ox, y - ty * 1.2 + oy, b_)], [[0, 1, 2, 3]]); C.det = 0
    # palais
    e = 1 if grand else .52; zp = z(nk - 1); r = 27 * e; p = (cx, cy, zp)
    C.tourne('clair', p, [(r * 1.5, -3), (r * 1.5, 16 * e), (r * 1.58, 17 * e), (r * 1.58, 20 * e), (r * 1.4, 20 * e), (r * 1.1, 21 * e), (r * 1.1, 52 * e), (r * 1.2, 54 * e), (r * 1.2, 58 * e), (r * .98, 58 * e), (r * .95, 70 * e), (r * 1.04, 71 * e), (r * 1.04, 73 * e), (0, 73.2 * e)], 48); C.dome(cx, cy, zp + 73 * e, r * .98, 'dore', 40)
    for i in range(18):
        a = i / 18 * 2 * np.pi; 
        c_, s_ = math.cos(a), math.sin(a); C.baie((cx + r * 1.5 * c_, cy + r * 1.5 * s_, zp + 1), a, 5.5 * e, 12 * e); C.baie((cx + r * 1.1 * c_, cy + r * 1.1 * s_, zp + 25 * e), a, 5.2 * e, 24 * e); C.baie((cx + r * .97 * c_, cy + r * .97 * s_, zp + 60 * e), a, 3.4 * e, 8 * e)
    for i in range(8): a = AVANT + (i + .5) / 8 * 2 * np.pi; h = (88, 118, 96, 142)[i % 4] * e; C.tour((cx + r * 1.62 * math.cos(a), cy + r * 1.42 * math.sin(a), zp), 6.4 * e, h, ('dore', 'fleche')[i % 2], 18)
    for sg in (-1, 1): C.tour((cx + sg * 12 * e, cy - r * 1.72, zp), 4.6 * e, 60 * e, 'fleche'); C.tour((cx + sg * r * .72, cy + r * .5, zp + 40 * e), 5 * e, 128 * e, 'fleche', 16)
    C.boite('clair', (cx, cy - r * 1.62, zp - 2), 24 * e, 16 * e, 34 * e, 0, 'jade', 14 * e); C.baie((cx, cy - r * 1.62 - 8 * e, zp), AVANT, 11 * e, 26 * e, 'bois')
    global CHANTIER; CHANTIER = C
    for o in C.finir(nm): coll.objects.link(o); S.collection.objects.unlink(o)
    planter([v for v in verts if k0.uniform() < .5], coll, 6, 11, [CH[0], CH[1], CH[5], CH[5]]); planter([v for v in verts if k0.uniform() < .4], coll, 7, 13, PI); print(nm, 'bâti', sum(len(q[2]) for q in C.p))
