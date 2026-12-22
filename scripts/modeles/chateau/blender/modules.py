"""Château, étape 2 : catalogue des modules en haute définition (bmesh), à l'échelle D1 du plan.

Chaque fonction rend un bmesh fermé (une ou plusieurs coques), à l'origine, en mètres. Repère du module : Z en haut,
la face visible regarde vers -Y. Un module posé sur un mur a la face du mur en y = 0 et déborde vers -Y.
Indices de matières : P pierre, A ardoise, O or, T tissu, B bois et fer, V verre.
Les biseaux de 3 cm sont posés ensuite (etape2.py), sur le module entier.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

P, A, O, T, B, V = range(6)
MATERIAUX = ('CHA_pierre', 'CHA_ardoise', 'CHA_or', 'CHA_tissu', 'CHA_bois_fer', 'CHA_verre')
PAS_MERLON = 2.2   # merlon 1,4 m et créneau 0,8 m (crénelage plus serré de l'image)
PAS_CONSOLE = 1.9


# ---------------------------------------------------------------- outils
def lin(a, b, n):
    return [a + (b - a) * i / (n - 1) for i in range(n)]


def Mz(a=0.0, t=(0, 0, 0), s=1.0):
    return Matrix.Translation(t) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Scale(s, 4)


def sur_cercle(R, a_deg, z):
    """Pose sur un fût de rayon R, à l'angle a (degrés), face du module tournée vers l'extérieur."""
    a = math.radians(a_deg)
    return Mz(a + math.pi / 2, (R * math.cos(a), R * math.sin(a), z))


def repere(z, y, t=(0, 0, 0), s=1.0):
    """Matrice qui envoie l'axe Z local sur z, l'axe Y local au plus près de y, l'origine en t."""
    z = Vector(z).normalized()
    y = Vector(y)
    y = (y - z * y.dot(z)).normalized()
    x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Scale(s, 4)
    M.translation = t
    return M


def fusion(dst, src, M=None):
    vm = {}
    for v in src.verts:
        vm[v] = dst.verts.new(M @ v.co if M is not None else v.co)
    for f in src.faces:
        nf = dst.faces.new([vm[v] for v in f.verts])
        nf.material_index = f.material_index
    return dst


def nouveau(*morceaux):
    """Réunit des bmesh, ou des couples (bmesh, matrice)."""
    bm = bmesh.new()
    for m in morceaux:
        if isinstance(m, tuple):
            fusion(bm, *m)
        else:
            fusion(bm, m)
    return bm


def matiere(bm, mat):
    for f in bm.faces:
        f.material_index = mat
    return bm


def normales(bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def oriente(bm):
    """Coque unique : faces tournées vers l'extérieur d'après le signe du volume (sûr même pour un très petit objet)."""
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def echelle(bm, s):
    if s != 1:
        bmesh.ops.scale(bm, vec=(s, s, s), verts=bm.verts)
    return bm


def revolution(profil, n, mat, phase=0.0, boucle=False, pas=None):
    """Solide de révolution autour de Z. profil : [(r, z)] ; r = 0 aux deux bouts (pôles), ou boucle fermée.
    pas : longueur maximale d'un segment du profil (anneaux ajoutés), pour les fûts qui seront percés."""
    if pas:
        fin = []
        for (r0, z0), (r1, z1) in zip(profil, profil[1:]):
            k = max(1, math.ceil(math.hypot(r1 - r0, z1 - z0) / pas)) if min(r0, r1) > 1e-6 else 1
            fin += [(r0 + (r1 - r0) * i / k, z0 + (z1 - z0) * i / k) for i in range(k)]
        profil = fin + [profil[-1]]
    bm = bmesh.new()
    ang = [phase + 2 * math.pi * i / n for i in range(n)]
    anneaux = []
    for r, z in profil:
        if r <= 1e-6:
            anneaux.append([bm.verts.new((0, 0, z))])
        else:
            anneaux.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in ang])
    paires = list(zip(anneaux, anneaux[1:])) + ([(anneaux[-1], anneaux[0])] if boucle else [])
    for a, b in paires:
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1:
                f = [a[0], b[j], b[i]]
            elif len(b) == 1:
                f = [a[i], a[j], b[0]]
            else:
                f = [a[i], a[j], b[j], b[i]]
            bm.faces.new(f).material_index = mat
    return oriente(bm)


def propre(boucle, eps=1e-5):
    out = []
    for p in boucle:
        if not out or math.dist(p, out[-1]) > eps:
            out.append(tuple(p))
    if math.dist(out[0], out[-1]) <= eps:
        out.pop()
    return out


def plaque(boucles, ep, mat, y0=None):
    """Plaque dans le plan XZ : la première boucle est le contour, les suivantes des trous ; épaisseur selon +Y,
    de y0 à y0 + ep (centrée si y0 est absent)."""
    bm = bmesh.new()
    aretes = []
    for b in boucles:
        b = propre(b)
        vs = [bm.verts.new((u, 0, w)) for u, w in b]
        aretes += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    r = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=aretes, normal=Vector((0, -1, 0)))
    faces = [g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)]
    ex = bmesh.ops.extrude_face_region(bm, geom=faces)
    bmesh.ops.translate(bm, verts=[g for g in ex['geom'] if isinstance(g, bmesh.types.BMVert)], vec=(0, ep, 0))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, -ep / 2 if y0 is None else y0, 0))
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    return oriente(matiere(bm, mat))


def prisme_x(profil_yz, L, mat):
    """Profil dans le plan YZ, étiré selon X sur la longueur L (centré)."""
    bm = plaque([profil_yz], L, mat)
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'Z'), verts=bm.verts)
    return bm


def boite(x0, x1, y0, y1, z0, z1, mat):
    return plaque([[(x0, z0), (x1, z0), (x1, z1), (x0, z1)]], y1 - y0, mat, y0)


def poutre(a, b, l, mat):
    """Barre de section carrée l entre les points a et b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = boite(-l / 2, l / 2, -l / 2, l / 2, 0, d.length, mat)
    aide = Vector((0, 0, 1)) if abs(d.normalized().z) < .9 else Vector((0, 1, 0))
    bmesh.ops.transform(bm, matrix=repere(d, aide, a), verts=bm.verts)
    return bm


def sphere(c, r, mat, n=16):
    """Sphère assez fine (pas de 22,5°) pour que le biseau ne la touche pas."""
    bm = revolution([(r * math.sin(t), -r * math.cos(t)) for t in lin(0, math.pi, 9)], n, mat)
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm


def arc(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(a), cz + r * math.sin(a)) for a in lin(a0, a1, n)]


def ogive(w, z0, k=1.0, e=0.0, n=12, cx=0.0):
    """Arc brisé de demi-ouverture w (naissance z0) ; k : rayon en ouvertures (1 : équilatéral, 0,5 : plein cintre) ;
    e : décalage concentrique (encadrement). Points de la naissance gauche à la naissance droite."""
    R = 2 * w * k
    c = -w + R
    a_top = math.acos(max(-1, min(1, (0 - c) / (R + e))))
    gauche = arc(c, z0, R + e, math.pi, a_top, n)
    droite = [(-x, z) for x, z in reversed(gauche)][1:]
    return [(x + cx, z) for x, z in gauche + droite]


def ouverture(w, z0, zb, k=1.0, e=0.0, n=12, cx=0.0):
    return [(cx - w - e, zb)] + ogive(w, z0, k, e, n, cx) + [(cx + w + e, zb)]


def lobes(nl, d, cx, cz, rho=None, n=48, phase=math.pi / 2):
    """Contour d'un polylobe : réunion de nl cercles de rayon rho centrés à la distance d."""
    rho = rho or d
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        u = (math.cos(t), math.sin(t))
        m = 0
        for k in range(nl):
            a = phase + 2 * math.pi * k / nl
            cu = d * (math.cos(a) * u[0] + math.sin(a) * u[1])
            disc = rho * rho - (d * d - cu * cu)
            if disc >= 0:
                m = max(m, cu + math.sqrt(disc))
        pts.append((cx + m * u[0], cz + m * u[1]))
    return pts


def croix(z0, z1, demi=.06, bras=.24, zc=None):
    zc = zc if zc is not None else z0 + .6 * (z1 - z0)
    h = .05
    return [(-demi, z0), (demi, z0), (demi, zc - h), (bras, zc - h), (bras, zc + h), (demi, zc + h), (demi, z1),
            (-demi, z1), (-demi, zc + h), (-bras, zc + h), (-bras, zc - h), (-demi, zc - h)]


def bande(a, b, t):
    """Bande de largeur t posée sur le côté gauche du segment a -> b (plan XZ)."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dz)
    nx, nz = -dz / L * t, dx / L * t
    return [a, b, (b[0] + nx, b[1] + nz), (a[0] + nx, a[1] + nz)]


def arcature(c):
    """Contour d'une plaque d'arcature entre deux consoles (portée 2c) : assises de 0,2 m posées sur les consoles,
    arc surbaissé à naissances verticales (pas de lame à la naissance)."""
    return ([(-c - .2, 0), (-c - .2, -.75), (-c, -.75)]
            + [(-c * math.cos(t), -.75 + .45 * math.sin(t)) for t in lin(0, math.pi, 13)][1:-1]
            + [(c, -.75), (c + .2, -.75), (c + .2, 0)])


def materiaux():
    couleurs = {'CHA_pierre': ((.80, .66, .58), 0, .78), 'CHA_ardoise': ((.17, .2, .29), 0, .42),
                'CHA_or': ((1, .7, .32), 1, .28), 'CHA_tissu': ((.5, .04, .05), 0, .85),
                'CHA_bois_fer': ((.28, .17, .1), 0, .7), 'CHA_verre': ((.25, .14, .06), 0, .15)}
    out = []
    for nom in MATERIAUX:
        m = bpy.data.materials.get(nom)
        if m is None:
            m = bpy.data.materials.new(nom)
            b = m.node_tree.nodes['Principled BSDF']
            c, met, rug = couleurs[nom]
            b.inputs['Base Color'].default_value = (*c, 1)
            b.inputs['Metallic'].default_value = met
            b.inputs['Roughness'].default_value = rug
            if nom == 'CHA_verre':
                b.inputs['Emission Color'].default_value = (1, .55, .2, 1)
                b.inputs['Emission Strength'].default_value = 1.5
        out.append(m)
    return out


def perce(bm, coupes):
    """Différence booléenne (solveur MANIFOLD, sinon EXACT) : bm moins la réunion des coupes, qui peuvent se
    chevaucher. Les faces de coupe prennent la pierre."""
    mats = materiaux()
    obs = []
    for nom, src in (('_cible', bm), ('_coupe', nouveau(*coupes))):
        me = bpy.data.meshes.new(nom)
        src.to_mesh(me)
        for m in mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(nom, me)
        bpy.context.scene.collection.objects.link(ob)
        obs.append(ob)
    for f in obs[1].data.polygons:
        f.material_index = P
    res = bmesh.new()
    for solveur in ('MANIFOLD', 'EXACT'):
        obs[0].modifiers.clear()
        mod = obs[0].modifiers.new('perce', 'BOOLEAN')
        mod.operation, mod.object, mod.solver = 'DIFFERENCE', obs[1], solveur
        if solveur == 'EXACT':
            mod.use_self = True
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        ev = obs[0].evaluated_get(dg)
        res.from_mesh(ev.to_mesh())
        ev.to_mesh_clear()
        if res.verts:
            break
    bmesh.ops.remove_doubles(res, verts=res.verts, dist=1e-4)
    # le solveur rend de grands n-gones concaves autour des trous : triangulés (BEAUTY, qui garde le maillage fermé)
    # pour que le rendu et le biseau les traitent proprement
    bmesh.ops.triangulate(res, faces=[f for f in res.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='BEAUTY')
    for ob in obs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    return normales(res)


# ---------------------------------------------------------------- ornements
def crochet(s=1.0):
    """Crochet gothique : bourgeon enroulé vers -Y, haut de 0,25 m."""
    bm = revolution([(0, -.06), (.035, -.06), (.035, .08), (0, .1)], 16, P)
    for c, r in (((0, 0, .07), .07), ((0, -.035, .15), .065), ((0, -.1, .19), .055), ((0, -.155, .155), .045),
                 ((0, -.165, .1), .033)):
        fusion(bm, sphere(c, r, P))
    return echelle(bm, s)


def fleuron(h=.5):
    k = h / .5
    bm = revolution([(0, 0), (.07 * k, 0), (.05 * k, .12 * k), (.12 * k, .22 * k), (.1 * k, .32 * k), (.03 * k, .42 * k),
                     (0, .5 * k)], 12, P)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        fusion(bm, crochet(.55 * k), repere((math.cos(a), math.sin(a), .9), (0, 0, -1),
                                            (.06 * k * math.cos(a), .06 * k * math.sin(a), .1 * k)))
    return bm


def epi(h=4.0):
    """Épi de faîtage doré (pointe des cônes) ; h : hauteur totale."""
    pro = [(0, 0), (.32, 0), (.32, .12), (.2, .2), (.12, .35), (.12, .8), (.28, .95), (.32, 1.15), (.24, 1.35), (.1, 1.5),
           (.1, 1.9), (.2, 2.0), (.22, 2.15), (.15, 2.3), (.07, 2.4), (.05, 3.4), (.12, 3.5), (.12, 3.62), (.04, 3.7), (0, 4.0)]
    return revolution([(r * h / 4, z * h / 4) for r, z in pro], 16, O)


# ---------------------------------------------------------------- modules de détail
def merlon(archere=True, l=1.4, h=1.8, ep=.6):
    """Merlon à chaperon en bâtière ; une archère en croix s'il le faut. Base en z = 0, centré sur le mur."""
    trous = [croix(.32, 1.42)] if archere else []
    bm = plaque([[(-l / 2, 0), (l / 2, 0), (l / 2, h), (-l / 2, h)]] + trous, ep, P)
    e = ep / 2 + .06
    fusion(bm, prisme_x([(-e, h), (e, h), (e, h + .07), (0, h + .3), (-e, h + .07)], l + .1, P))
    return bm


def console(s=1.0):
    """Console de mâchicoulis à trois ressauts en quart-de-rond : saillie 0,95 m, haute de 1,35 m, large de 0,55 m."""
    pts = [(0, 0), (-.15, 0)]
    prec, z = .15, 0.0
    for p in (.35, .65, .95):
        ry = p - prec
        for t in lin(0, math.pi / 2, 7)[1:]:
            pts.append((-prec - ry * math.sin(t), z + .3 - .3 * math.cos(t)))
        pts.append((-p, z + .45))
        prec, z = p, z + .45
    pts.append((0, 1.35))
    return echelle(prisme_x(pts, .55, P), s)


def contour_archere(z0=0.0, h=1.6, d=.07, bras=.3, ro=.11, cx=0.0):
    """Contour d'une archère en croix à oilletons : fente de demi-largeur d, croisillon, oilletons ronds de rayon ro
    aux deux bouts. Une seule boucle (pas de volumes qui se chevauchent)."""
    z1, zc, hb = z0 + h, z0 + .6 * h, .05
    s = math.sqrt(ro * ro - d * d)
    b = math.atan2(s, d)
    pts = [(d, z0 + s), (d, zc - hb), (bras, zc - hb), (bras, zc + hb), (d, zc + hb), (d, z1 - s)]
    pts += arc(0, z1, ro, -b, math.pi + b, 14)[1:-1]
    pts += [(-d, z1 - s), (-d, zc + hb), (-bras, zc + hb), (-bras, zc - hb), (-d, zc - hb), (-d, z0 + s)]
    pts += arc(0, z0, ro, math.pi - b, 2 * math.pi + b, 14)[1:-1]
    return [(x + cx, z) for x, z in pts]


def coupe_archere(z0=0.0, h=1.6, ep=4.0):
    """Volume à soustraire d'un mur courbe pour une archère (une seule coque)."""
    return plaque([contour_archere(z0, h)], ep, P)


def archere_sur_mur():
    """Échantillon de mur (2,4 × 3 m, 1,5 m d'épaisseur) percé d'une archère, pour le catalogue (sans booléen)."""
    return plaque([[(-1.2, 0), (1.2, 0), (1.2, 3), (-1.2, 3)], contour_archere(.7, 1.6)], 1.5, P, 0)


def baie(w=.5, z0=1.6, cadre=.22, saillie=.12):
    """Baie de tour à arc brisé : encadrement chanfreiné, appui, vitrail en retrait. Ouverture 2w × (z0 + flèche)."""
    bm = plaque([ouverture(w, z0, -cadre, e=cadre), ouverture(w, z0, 0)], .3, P, -saillie)
    fusion(bm, boite(-w - cadre - .12, w + cadre + .12, -saillie - .14, .2, -cadre - .16, -cadre, P))
    fusion(bm, plaque([ouverture(w, z0, 0)], .03, V, .25))
    return bm


def coupe_baie(w=.5, z0=1.6, ep=4.0):
    return plaque([ouverture(w, z0, 0)], ep, P)


def remplage(w=1.5, z0=4.6):
    """Grande baie du logis (3 × 7,2 m) : deux lancettes, quadrilobe, deux voussures, larmier, appui, vitrail."""
    # lancettes posées sur une traverse basse de 0,12 m (un trou qui touche le contour extérieur casse le remplissage)
    lan = [ouverture(.58, z0 - .5, .12, cx=c) for c in (-.75, .75)]
    oc = lobes(4, .27, 0, z0 + 1.35)
    bm = plaque([ouverture(w, z0, 0)] + lan + [oc], .22, P, .05)
    fusion(bm, plaque([ouverture(w, z0, -.1, e=.18), ouverture(w, z0, 0)], .4, P, -.1))
    fusion(bm, plaque([ouverture(w, z0, -.1, e=.4), ouverture(w, z0, -.1, e=.18)], .25, P, -.05))
    haut, bas = ogive(w, z0, e=.56), ogive(w, z0, e=.44)
    fusion(bm, plaque([haut + list(reversed(bas))], .35, P, -.25))
    for s in (-1, 1):
        fusion(bm, boite(s * (w + .5) - .1, s * (w + .5) + .1, -.3, .05, z0 - .45, z0 + .05, P))
    fusion(bm, prisme_x([(-.45, -.3), (.1, -.3), (.1, -.1), (-.45, -.18)], 2 * w + 1.0, P))
    fusion(bm, plaque([ouverture(w, z0, 0)], .03, V, .35))
    return bm


def coupe_remplage(w=1.5, z0=4.6, ep=4.0):
    return plaque([ouverture(w, z0, -.1, e=.4)], ep, P)


def pinacle(h=5.0, l=.6):
    """Pinacle : socle mouluré, fût carré à quatre gâblets, pyramide à crochets, fleuron. Hauteur h, côté l."""
    k = h / 5.0
    r = l / math.sqrt(2)
    zp = 2.2 * k
    pro = [(0, 0), (r * 1.3, 0), (r * 1.3, .25 * k), (r, .35 * k), (r, 2.0 * k), (r + .07, 2.06 * k), (r + .07, 2.16 * k),
           (r * 1.02, zp), (0, h - .42 * k)]
    bm = revolution(pro, 4, P, phase=math.pi / 4)
    for i in range(4):
        g = plaque([[(-l / 2, 1.5 * k), (l / 2, 1.5 * k), (l / 2, 1.95 * k), (0, 2.55 * k), (-l / 2, 1.95 * k)]], .08, P,
                   -l / 2 - .08)
        fusion(bm, g, Mz(i * math.pi / 2))
        fusion(bm, sphere((0, -l / 2 - .04, 2.6 * k), .05 * k, P), Mz(i * math.pi / 2))
    sommet = Vector((0, 0, h - .42 * k))
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        coin = Vector((r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), zp))
        arete = sommet - coin
        dehors = Vector((math.cos(a), math.sin(a), 0))
        n = (dehors - arete.normalized() * dehors.dot(arete.normalized())).normalized()
        for t in (.22, .45, .68):
            fusion(bm, crochet(.85 * k), repere(n, -arete, coin + arete * t))
    fusion(bm, fleuron(.5 * k), Matrix.Translation(sommet - Vector((0, 0, .05 * k))))
    return bm


# ---------------------------------------------------------------- modules composés
def profil_cone(re, ze, hc, coyau=.9, creux=0.0, k=24):
    """Génératrice d'un cône à coyau : égout retroussé (droit), puis flanc creusé jusqu'à la pointe. creux = 0 : flanc
    droit ; creux > 0 : rayon r = r_c (1 - s)^(1 + creux), flanc plus doux en bas et pointe en aiguille (poivrière
    élancée). Rend [(r, z)] de l'égout à la pointe."""
    pts = [(re + .05, ze - .05), (re - coyau, ze + .55 * coyau)]
    rc, zc = pts[-1]
    if creux <= 0:
        return pts + [(0.0, ze + hc)]
    for i in range(1, k + 1):
        t = i / k
        pts.append((rc * (1 - t) ** (1 + creux), zc + (ze + hc - zc) * t))
    return pts


def rayon_cone(pts, z):
    """Rayon de la génératrice à la hauteur z."""
    if z <= pts[0][1]:
        return pts[0][0]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / max(z1 - z0, 1e-9)
    return pts[-1][0]


def cone(re, ze, hc, coyau=.9, n=48, creux=0.0):
    """Cône d'ardoise à coyau (égout retroussé) : égout de rayon re à la hauteur ze, pointe à ze + hc."""
    pro = [(0, ze - .25), (re, ze - .25)] + profil_cone(re, ze, hc, coyau, creux)
    pro[-1] = (0, pro[-1][1])
    return revolution(pro, n, A)


def lucarne(s=1.0, pinacles=True, prof=3.5):
    """Lucarne gothique (3 m de large) : gâble à crochets et fleuron, baie à arc brisé, pinacles, toit d'ardoise."""
    w, zg = 1.5, 3.4
    zs = zg + w * math.tan(math.radians(60))
    bm = plaque([[(-w, 0), (w, 0), (w, zg), (0, zs), (-w, zg)], ouverture(.55, 2.3, .6)], .45, P, -.45)
    fusion(bm, plaque([ouverture(.55, 2.3, .45, e=.15), ouverture(.55, 2.3, .6)], .45, P, -.55))
    fusion(bm, plaque([ouverture(.55, 2.3, .6)], .03, V, -.08))
    fusion(bm, boite(-.85, .85, -.75, -.3, .3, .45, P))
    for a, b in (((-w - .12, zg - .07), (0, zs + .02)), ((0, zs + .02), (w + .12, zg - .07))):
        fusion(bm, plaque([bande(a, b, .26)], .6, P, -.55))
        L = math.dist(a, b)
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        nrm = (-d[1], d[0])
        monte = d if a[0] < 0 else (-d[0], -d[1])
        for t in lin(.5, L - .45, 4):
            p = (a[0] + d[0] * t + nrm[0] * .24, -.25, a[1] + d[1] * t + nrm[1] * .24)
            fusion(bm, crochet(1.4), repere((nrm[0], 0, nrm[1]), (-monte[0], 0, -monte[1]), p))
    fusion(bm, fleuron(.8), Matrix.Translation((0, -.25, zs + .2)))
    fusion(bm, plaque([[(-w - .25, zg - .15), (w + .25, zg - .15), (0, zs + .12)]], prof, A, 0))
    fusion(bm, plaque([[(-w, 0), (w, 0), (w, zg - .1), (-w, zg - .1)]], prof, P, 0))
    if pinacles:
        for c in (-1, 1):
            fusion(bm, boite(c * (w + .1) - .22, c * (w + .1) + .22, -.6, -.15, 0, 3.0, P))
            fusion(bm, pinacle(3.4, .44), Matrix.Translation((c * (w + .1), -.375, 3.0)))
    return echelle(bm, s)


DERNIER = {}


def couronnement(R, z, n_cons=None, merlons=True, garder=None, anneau=True):
    """Mâchicoulis sur consoles et parapet crénelé autour d'un fût de rayon R ; plancher du parapet en z.
    garder(x, y, z) : faux là où une console, une arcature ou un merlon serait enterré dans un autre ouvrage
    (repère du fût) ; les nombres posés sont dans DERNIER."""
    bm = bmesh.new()
    n = n_cons or max(8, round(2 * math.pi * R / PAS_CONSOLE))
    g = garder or (lambda x, y, zz: True)
    DERNIER.update(consoles=0, merlons=0)
    for i in range(n):
        a = 2 * math.pi * i / n
        if g((R + .9) * math.cos(a), (R + .9) * math.sin(a), z - .7):
            fusion(bm, console(), Mz(a + math.pi / 2, (R * math.cos(a), R * math.sin(a), z - 1.35)))
            DERNIER['consoles'] += 1
        am = a + math.pi / n
        c = (2 * (R + .82) * math.sin(math.pi / n) - .5) / 2
        rm = (R + .82) * math.cos(math.pi / n)
        if g(rm * math.cos(am), rm * math.sin(am), z + .5):
            fusion(bm, plaque([arcature(c)], .25, P), Mz(am + math.pi / 2, (rm * math.cos(am), rm * math.sin(am), z)))
    if anneau:
        fusion(bm, revolution([(R + .45, z), (R + 1.0, z), (R + 1.06, z + .08), (R + 1.06, z + .24), (R + .95, z + .3),
                               (R + .95, z + 1.1), (R + .45, z + 1.1)], 96, P, boucle=True))
    if merlons:
        nm = round(2 * math.pi * (R + .7) / PAS_MERLON)
        for i in range(nm):
            a = 2 * math.pi * (i + .5) / nm
            if not g((R + .7) * math.cos(a), (R + .7) * math.sin(a), z + 1.8):
                continue
            fusion(bm, merlon(i % 2 == 0, ep=.5), Mz(a + math.pi / 2, ((R + .7) * math.cos(a), (R + .7) * math.sin(a), z + 1.1)))
            DERNIER['merlons'] += 1
    return bm


def tour(R=9.3, H=31.0, hd=6.0, hc=20.0, lucarne_cone=True, n=128):
    """Tour d'enceinte type (tour du portail de gauche) : talus, cordons, fût percé de baies et d'archères,
    mâchicoulis et parapet crénelé, tambour à baies, cône à coyau, lucarne de cône, épi doré.
    z = 0 au pied des murs ; H : plancher du parapet ; hd : tambour ; hc : hauteur du cône."""
    Rd = R - .4
    ze = H + hd + .3
    pro = [(0, -8), (R + 2.0, -8), (R + .25, 5.6), (R + .4, 5.7), (R + .4, 6.0), (R, 6.12), (R, 18.0), (R + .28, 18.1),
           (R + .28, 18.42), (R, 18.52), (R, H - 1.4), (R + .05, H - 1.35), (R + .05, H), (Rd, H), (Rd, H + hd - .35),
           (Rd + .3, H + hd - .3), (Rd + .3, H + hd), (Rd, H + hd + .05), (0, H + hd + .05)]
    bm = revolution(pro, n, P, pas=.45)
    baies = [(-90, 10.0), (-35, 21.5), (-145, 21.5), (90, 14.0)]
    archeres = [(-60, 24.5), (-120, 24.5), (0, 8.0), (180, 8.0), (30, 24.5), (150, 24.5)]
    tambour = [-45, 45, 135, -135]
    coupes = ([(coupe_baie(.55, 1.8), sur_cercle(R, a, z)) for a, z in baies]
              + [(coupe_archere(0, 1.6), sur_cercle(R, a, z)) for a, z in archeres]
              + [(coupe_baie(.45, 1.6, 3.0), sur_cercle(Rd, a, H + 1.6)) for a in tambour])
    bm = perce(bm, coupes)
    for a, z in baies:
        fusion(bm, baie(.55, 1.8), sur_cercle(R, a, z))
    for a in tambour:
        fusion(bm, baie(.45, 1.6, .16, .1), sur_cercle(Rd, a, H + 1.6))
    fusion(bm, couronnement(R, H))
    fusion(bm, cone(Rd + 1.3, ze, hc))
    if lucarne_cone:
        zl = ze + 2.2
        rl = (Rd + 1.3) * (1 - (zl - ze) / hc) - .4
        fusion(bm, lucarne(.55, pinacles=False), Mz(0, (0, -rl, zl)))
    fusion(bm, epi(4.5), Matrix.Translation((0, 0, ze + hc - .3)))
    return bm


def courtine(L=20.0, H=27.0, E=4.0, bossages=True):
    """Courtine droite : talus et cordon, archères, bossages d'angle, mâchicoulis sur consoles, parapet crénelé.
    La face extérieure regarde -Y (y = -E/2) ; x de -L/2 à L/2 ; z = 0 au pied des murs."""
    f = -E / 2
    archeres = [contour_archere(z, 1.6, cx=x) for x, z in ((-L / 4, 13.0), (L / 4, 13.0), (0, 19.0))]
    bm = plaque([[(-L / 2, -8), (L / 2, -8), (L / 2, H), (-L / 2, H)]] + archeres, E, P, f)
    fusion(bm, prisme_x([(f, -8), (f - 2.2, -8), (f - .25, 5.6), (f - .25, 5.85), (f, 5.85)], L, P))
    fusion(bm, prisme_x([(f, 5.85), (f - .3, 5.9), (f - .34, 6.05), (f - .3, 6.2), (f, 6.25)], L, P))
    if bossages:
        for c in (-1, 1):
            z, i = 6.3, 0
            while z + .5 < H - 1.5:
                lg = .95 if i % 2 == 0 else .55
                x0 = c * L / 2
                fusion(bm, boite(min(x0, x0 - c * lg), max(x0, x0 - c * lg), f - .06, f + .02, z, z + .5, P))
                z, i = z + .55, i + 1
    n = int(L // PAS_CONSOLE)
    x_debut = -L / 2 + (L - n * PAS_CONSOLE) / 2
    for i in range(n):
        x = x_debut + PAS_CONSOLE * (i + .5)
        fusion(bm, console(), Matrix.Translation((x, f, H - 1.35)))
        if i < n - 1:
            fusion(bm, plaque([arcature((PAS_CONSOLE - .55) / 2)], .25, P), Matrix.Translation((x + PAS_CONSOLE / 2, f - .82, H)))
    fusion(bm, prisme_x([(f - .45, H), (f - 1.0, H), (f - 1.06, H + .08), (f - 1.06, H + .24), (f - .95, H + .3),
                         (f - .95, H + 1.1), (f - .45, H + 1.1)], L, P))
    nm = int(L // PAS_MERLON)
    for i in range(nm):
        x = -L / 2 + PAS_MERLON * (i + .5) + (L - nm * PAS_MERLON) / 2
        fusion(bm, merlon(i % 2 == 0, ep=.5), Matrix.Translation((x, f - .7, H + 1.1)))
    return bm


def echauguette(R=1.6, hb=3.6, k_cone=1.6, h_epi=1.6, baies=0, avec_cone=True):
    """Échauguette ou tourelle en encorbellement : cul-de-lampe à ressauts, corps percé de deux archères (et de baies
    à mi-hauteur si baies > 0), corniche, poivrière à coyau (hauteur k_cone × diamètre d'égout), épi doré.
    z = 0 au départ du corps (le cul-de-lampe pend dessous)."""
    pro = [(0, -3.4), (.18, -3.4), (.28, -3.2), (.2, -3.0), (.5, -2.5), (.62, -2.45), (.62, -2.25), (1.0, -1.65),
           (1.1, -1.6), (1.1, -1.42), (1.45, -.75), (1.55, -.7), (1.55, -.5), (R + .1, -.2), (R + .1, 0), (R, .05),
           (R, hb), (R + .14, hb + .05), (R + .14, hb + .3), (R, hb + .36), (0, hb + .36)]
    bm = revolution(pro, 64, P, pas=.2)
    bm = perce(bm, [(coupe_archere(0, 1.3, 2.0), sur_cercle(R, a, 1.0)) for a in (-90, -20)])
    for i in range(baies):
        a = -90 + (i - (baies - 1) / 2) * 70
        zb = hb * .55
        bm = perce(bm, [(coupe_baie(.32, 1.3, 2.0), sur_cercle(R, a, zb))])
        fusion(bm, baie(.32, 1.3, .14, .08), sur_cercle(R, a, zb))
    if hb > 5:
        fusion(bm, revolution([(R - .05, hb * .4), (R + .12, hb * .4 + .05), (R + .12, hb * .4 + .25), (R - .05, hb * .4 + .3)],
                              64, P, boucle=True))
    if avec_cone:
        re = R + .45
        hc = k_cone * 2 * re
        fusion(bm, cone(re, hb + .6, hc, .45, 32))
        fusion(bm, epi(h_epi), Matrix.Translation((0, 0, hb + .6 + hc - .15)))
    else:
        # plancher du cône : la poivrière d'ardoise est posée à part (ardoises en rangs)
        fusion(bm, revolution([(0, hb + .36), (R + .2, hb + .36), (R + .2, hb + .6), (0, hb + .6)], 32, P))
    return bm


def galerie(R=7.4, n=24, h_cloch=2.2, l_cloch=.3):
    """Galerie de la grande tour : table de consoles, dalle moulurée, balustrade ajourée de quadrilobes, piles à
    fleurons et clochetons. R : rayon du fût porteur ; z = 0 sous la dalle."""
    bm = bmesh.new()
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n
        fusion(bm, console(.6), Mz(a + math.pi / 2, (R * math.cos(a), R * math.sin(a), -.81)))
    fusion(bm, revolution([(R - .3, 0), (R + .72, 0), (R + .9, .12), (R + .9, .3), (R - .3, .3)], 96, P, boucle=True))
    rp = R + .75
    wp = 2 * rp * math.sin(math.pi / n) - .3
    k = max(1, int(wp // .65))
    for i in range(n):
        a = 2 * math.pi * i / n
        am = a + math.pi / n
        rm = rp * math.cos(math.pi / n)
        trous = [lobes(4, .14, -wp / 2 + wp * (j + .5) / k, .78) for j in range(k)]
        fusion(bm, plaque([[(-wp / 2, .3), (wp / 2, .3), (wp / 2, 1.26), (-wp / 2, 1.26)]] + trous, .14, P),
               Mz(am + math.pi / 2, (rm * math.cos(am), rm * math.sin(am), 0)))
        p = (rp * math.cos(a), rp * math.sin(a))
        fusion(bm, boite(-.15, .15, -.15, .15, .3, 1.5, P), Mz(a, (*p, 0)))
        if i % 3 == 0:
            fusion(bm, pinacle(h_cloch, l_cloch), Mz(a, (*p, 1.5)))
        else:
            fusion(bm, fleuron(.35), Matrix.Translation((*p, 1.5)))
    fusion(bm, revolution([(rp - .16, 1.26), (rp + .16, 1.26), (rp + .2, 1.33), (rp + .16, 1.42), (rp - .16, 1.42)],
                          96, P, boucle=True))
    return bm


def fleche(Rb=4.5, H=19.0, n=8, lucarnes=True, h_epi=3.5):
    """Flèche à huit pans : coyau, arêtiers de plomb à crochets dorés, deux bagues, lucarnes de flèche, épi."""
    ph = math.pi / n

    def r(z):
        return Rb * (1 - z / H)

    bm = revolution([(0, -.3), (Rb + .45, -.3), (Rb + .5, -.1), (Rb, .6), (0, H)], n, A, phase=ph)
    sommet = Vector((0, 0, H))
    for i in range(n):
        a = ph + 2 * math.pi * i / n
        coin = Vector(((Rb + .05) * math.cos(a), (Rb + .05) * math.sin(a), .55))
        fusion(bm, poutre(coin, sommet - Vector((0, 0, .6)), .16, A))
        arete = sommet - coin
        dehors = Vector((math.cos(a), math.sin(a), 0))
        nv = (dehors - arete.normalized() * dehors.dot(arete.normalized())).normalized()
        for t in lin(.12, .82, max(3, int(arete.length // 1.6))):
            fusion(bm, matiere(crochet(1.1), O), repere(nv, -arete, coin + arete * t + nv * .06))
    for zb in (.3 * H, .55 * H):
        rr = r(zb) / math.cos(ph)
        fusion(bm, revolution([(rr - .2, zb), (rr + .08, zb), (rr + .12, zb + .08), (rr + .08, zb + .22), (rr - .2, zb + .22)],
                              n, O, phase=ph, boucle=True))
    if lucarnes:
        zl = .1 * H
        for i in range(4):
            a = 2 * math.pi * i / 4 - math.pi / 2
            ap = r(zl + .8) - .3
            fusion(bm, lucarne(.32, pinacles=False), Mz(a + math.pi / 2, (ap * math.cos(a), ap * math.sin(a), zl)))
    fusion(bm, epi(h_epi), Matrix.Translation((0, 0, H - .5)))
    return bm


def tourelle(R=2.8, H=12.0, hf=None):
    """Tourelle d'angle du logis : fût à cordon et baies, corniche sur modillons, flèche à huit pans."""
    pro = [(0, 0), (R, 0), (R, H * .45), (R + .15, H * .45 + .05), (R + .15, H * .45 + .3), (R, H * .45 + .35), (R, H),
           (R + .35, H + .3), (R + .35, H + .7), (0, H + .7)]
    bm = revolution(pro, 72, P, pas=.3)
    pos = [(-90, H * .2), (-90, H * .62), (30, H * .62)]
    bm = perce(bm, [(coupe_baie(.4, 1.4, 2.0), sur_cercle(R, a, z)) for a, z in pos])
    for a, z in pos:
        fusion(bm, baie(.4, 1.4, .15, .08), sur_cercle(R, a, z))
    nm = round(2 * math.pi * R / .8)
    for i in range(nm):
        a = 2 * math.pi * i / nm
        fusion(bm, console(.3), Mz(a + math.pi / 2, (R * math.cos(a), R * math.sin(a), H - .1)))
    fusion(bm, fleche(R + .5, hf or 3.4 * (R + .5), lucarnes=False, h_epi=2.2), Matrix.Translation((0, 0, H + .7)))
    return bm


def banniere(l=2.4, h=6.5):
    """Bannière : drap à pointe basse, galon d'or en haut, hampe horizontale à boules dorées (objet à part)."""
    bm = plaque([[(-l / 2, 0), (0, .9), (l / 2, 0), (l / 2, h), (-l / 2, h)]], .05, T, -.15)
    fusion(bm, boite(-l / 2, l / 2, -.17, -.09, h - .35, h, O))
    fusion(bm, poutre((-l / 2 - .3, -.12, h + .1), (l / 2 + .3, -.12, h + .1), .1, O))
    for s in (-1, 1):
        fusion(bm, sphere((s * (l / 2 + .38), -.12, h + .1), .12, O))
    return bm


def fanion(hampe=3.0, l=2.6, h=.9):
    """Fanion : hampe dorée et flamme rouge triangulaire (objet à part, animable)."""
    bm = revolution([(0, 0), (.07, 0), (.05, hampe), (0, hampe + .05)], 12, O)
    fusion(bm, plaque([[(0, hampe - h - .1), (l, hampe - h / 2 - .1), (0, hampe - .1)]], .04, T, -.02))
    fusion(bm, sphere((0, 0, hampe + .1), .1, O))
    return bm
