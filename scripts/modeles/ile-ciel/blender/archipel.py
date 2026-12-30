# Composition de l'archipel (exécuté dans habiller.py) : (type, x, y de la capture, distance, échelle, cap)
PETITS = [b_ + v for b_ in ('aiguille', 'dalle', 'arche', 'grappe') for v in ('', '2', '3')]; DEMI = dict(aiguille=68, dalle=165, arche=170, grappe=100, cite=330, cite2=135, maitresse=360)
HER = [('cite', 1405, 700, 2300, .95, 0), ('maitresse', 690, 690, 4200, 1.05, 0), ('cite2', 1842, 520, 2750, 1.10, 0), ('cite', 1075, 640, 6800, 1.15, .5), ('cite2', 250, 640, 5600, 1.25, .7), ('cite2', 1225, 330, 4900, .95, 2.2),
       ('dalle2', 955, 800, 2380, .72, 0), ('arche2', 1838, 812, 2420, .60, 0), ('grappe2', 985, 395, 3300, .90, .4), ('aiguille2', 1590, 300, 3500, 1.05, 1.0), ('arche3', 470, 800, 5200, 1.0, .1)]
ka = np.random.default_rng(91); demi = lambda t: DEMI[t.rstrip('23') if t != 'cite2' else t]; POSE = list(HER)
occupe = [(x, y - (60 if 'cite' in t else 20) * e / d * F, demi(t) * e / d * F, (260 if t in ('cite', 'maitresse') else 170 if t == 'cite2' else 105) * e / d * F) for t, x, y, d, e, r_ in HER]
def libre(x, y, a, b_, m): return all(((x - X) / (a + A * m)) ** 2 + ((y - Y) / (b_ + B * m)) ** 2 > 1 for X, Y, A, B in occupe)
# courants : anneau penché autour de la capitale, traîne autour de la montagne, archipel du fond au ras de l'horizon
def anneau(cx, cy, rx, ry, pen, a0, a1): a = ka.uniform(a0, a1); r = ka.normal(1, .05); return cx + rx * r * math.cos(a), cy + ry * r * math.sin(a) + pen * math.cos(a) * r
for nb, lieu, d0, d1, e0, e1, m in ((13, lambda: anneau(1405, 560, 470, 190, -95, 0, 6.28), 2100, 2700, .12, .30, 1.05), (8, lambda: anneau(690, 610, 390, 120, -60, 0, 6.28), 3300, 4300, .22, .50, 1.05), (18, lambda: (ka.uniform(80, 1990), ka.triangular(690, 890, 960)), 6000, 8800, .8, 1.7, 1.0), (5, lambda: (ka.uniform(1050, 1950), ka.uniform(170, 330)), 6500, 8800, .8, 1.3, 1.25)):
    n_ = 0
    for essai in range(6000):
        if n_ >= nb: break
        t = PETITS[ka.integers(12)]; d = ka.uniform(d0, d1); e = d0 and e0 + (e1 - e0) * ka.uniform() ** 2; x, y = lieu(); a = demi(t) * e / d * F; b_ = max(a * .6, 95 * e / d * F)
        if not (75 < x < 1985 and y > 150) or (x < 640 and y < 520) or not libre(x, y, a, b_, m): continue
        occupe.append((x, y, a, b_)); POSE.append((t, x, y, d, e, ka.uniform(-.5, .5) if t[:5] == 'arche' else ka.uniform(0, 6.28))); n_ += 1
COL = {t: sculpture(t, dens=1.5, sanct=t == 'maitresse', cascades=5 if t in ('maitresse', 'cite') else 2) for t in sorted({q[0] for q in POSE})}
for t, x, y, d, e, r_ in POSE: poser(COL[t], ecran(x, y, d), e, r_)
print('ILES', len(POSE)); c0 = ecran(1405, 700, 2300); v1 = ecran(955, 800, 2380); v2 = ecran(1838, 812, 2420)
MN = []
for i in range(5):
    def cn(n, L, i=i): te = n('ShaderNodeTexImage'); te.image = bpy.data.images.load(f'{DOS}/nuage{i}.png'); uv = n('ShaderNodeUVMap', uv_map='uv'); L.new(uv.outputs[0], te.inputs[0]); e = n('ShaderNodeEmission'); L.new(te.outputs[0], e.inputs[0]); return [e.outputs[0], te.outputs[1]]
    M[f'nuage{i}'] = matiere(f'nuage{i}', cn)
for i, x, y, d, l in ((0, 700, 915, 3700, 780), (1, 330, 850, 4800, 560), (4, 1030, 905, 5800, 620), (1, 1290, 958, 2050, 640), (4, 1600, 925, 2020, 520), (0, 1840, 905, 2100, 520), (3, 1010, 700, 6000, 210), (3, 1690, 640, 2500, 180), (1, 1060, 925, 2150, 430), (4, 560, 760, 3800, 330), (3, 1225, 415, 4500, 190), (0, 250, 742, 5100, 380), (3, 1900, 660, 2600, 230)):
    im_ = bpy.data.images.load(f'{DOS}/nuage{i}.png', check_existing=True); h = l * im_.size[1] / im_.size[0]; objet('nuage', np.array([ecran(x + sx * l / 2, y + sy * h / 2, d)[:] for sx, sy in ((-1, 1), (1, 1), (1, -1), (-1, -1))]), np.array([[0, 1, 2, 3]]), f'nuage{i}', uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]))
pont(v1 + Vector((88, -8, 14)), c0 + Vector((-268, -30, -4)), 15, .07, 8); pont(c0 + Vector((282, 10, -4)), v2 + Vector((-78, 0, 12)), 15, .05, 8)
