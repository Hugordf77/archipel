"""Navire médiéval : pièces finies, à la densité du jeu. Chaque pièce porte ses coordonnées de texture (atlas.py) et une teinte
de sommet (creux larges, bois mouillé). Repère : (x, s - 16, z), voir forme.py.
    Ouvrage(nom)       accumule des pièces ; fini() rend l'objet
    .planche .poutre .tour .boite .rivet .vitre .cordage
"""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import atlas as A

V = Vector


class Ouvrage:
    niv = 0  # 0 : de près ; 1 : moyen (faces vues seulement, ni ferrures ni chanfreins)

    def __init__(self, nom, graine=1):
        self.nom, self.r = nom, np.random.default_rng(graine)
        self.co, self.fa, self.uv, self.li, self.ma, self.to = [], [], [], [], [], []
        self.ton = 1.0  # clarté des faces ajoutées ensuite

    def _faces(self, co, faces, uvs, lisse=False, mat=0):
        b = len(self.co)
        self.co += [tuple(c) for c in co]
        for f, u in zip(faces, uvs):
            self.fa.append(tuple(b + i for i in f))
            self.uv += u
            self.li.append(lisse)
            self.ma.append(mat)
            self.to.append(self.ton)

    def _bande(self, genre, i=None):
        l = list(A.BANDES[genre])
        return A.bande(l[(self.r.integers(len(l)) if i is None else i) % len(l)])

    # --- section balayée le long d'anneaux de points
    def _anneaux(self, an, vs, us, ferme, lisse=False, bouts=False):
        """an : anneaux de points ; vs : v de chaque point de section (et du dernier bord) ; us : u de chaque anneau"""
        n, m = len(an), len(an[0])
        co = [p for a in an for p in a]
        fs, uv = [], []
        for i in range(n - 1):
            for k in range(m if ferme else m - 1):
                q = (k + 1) % m
                fs.append((i * m + k, (i + 1) * m + k, (i + 1) * m + q, i * m + q))
                v0, v1 = vs[k]
                uv.append([(us[i], v0), (us[i + 1], v0), (us[i + 1], v1), (us[i], v1)])
        if bouts:
            u0, w0, u1, w1 = A.case('bout')
            for i, sens in ((0, 1), (n - 1, -1)):
                f = [i * m + k for k in range(m)][::sens]
                e = [2 * math.pi * k / m for k in range(m)][::sens]
                fs.append(tuple(f))
                uv.append([((u0 + u1) / 2 + .42 * (u1 - u0) * math.cos(a), (w0 + w1) / 2 + .42 * (w1 - w0) * math.sin(a)) for a in e])
        self._faces(co, fs, uv, lisse)

    def planche(self, bas, haut, dehors, genre='borde', bande=None, ep=.05, chant=.014, u0=None, v=(0, 1), jeu=.003, bouts=(True, True)):
        """planche courbe : points du bord bas et du bord haut (même nombre), normale en chaque point. Face et chants abattus."""
        n = len(bas)
        va, vb = self._bande(genre, bande)
        if self.niv:
            u0 = 1.0 if u0 is None else u0
            P_ = [(V(b) + V(o) * .05, V(h) + V(o) * .05) for b, h, o in zip(bas, haut, dehors)]
            L = np.r_[0, np.cumsum([(b[0] - a[0]).length for a, b in zip(P_, P_[1:])])]
            g = lambda x: va + (vb - va) * x
            self._anneaux(P_, [(g(v[0]), g(v[1]))], [(u0 + l) / A.M for l in L], False)
            return
        L = np.r_[0, np.cumsum([(V(bas[i + 1]) - V(bas[i])).length for i in range(n - 1)])]
        u0 = .75 * self.r.integers(0, 5) if u0 is None else u0
        an, us = [], []
        lar = (V(haut[0]) - V(bas[0])).length
        k = chant * 1.2 / max(lar, .05)
        for i in range(n):
            b, h, o = V(bas[i]), V(haut[i]), V(dehors[i])
            t = (h - b).normalized()
            an.append([b + t * jeu - o * .012, b + t * (jeu + chant) + o * ep, h - t * (jeu + chant) + o * ep, h - t * jeu - o * .012])
            us.append((u0 + L[i]) / A.M)
        # abouts abattus
        for i, j, on in ((0, 1, bouts[0]), (n - 1, n - 2, bouts[1])):
            if not on:
                continue
            d = (V(bas[j]) - V(bas[i])).normalized()
            fond = [p + (d * jeu) for p in an[i]]
            fond[1], fond[2] = fond[0].lerp(fond[1], .05), fond[3].lerp(fond[2], .05)
            an[i] = [an[i][0] + d * jeu] + [p + d * (jeu + chant) for p in an[i][1:3]] + [an[i][3] + d * jeu]
            if i == 0:
                an.insert(0, fond)
                us.insert(0, us[0] - .012 / A.M)
            else:
                an.append(fond)
                us.append(us[-1] + .012 / A.M)
        g = lambda x: va + (vb - va) * (v[0] + (v[1] - v[0]) * x)
        self._anneaux(an, [(g(0), g(k)), (g(k), g(1 - k)), (g(1 - k), g(1))], us, False)

    def poutre(self, pts, dehors, l, e, genre='clair', bande=None, chanfrein=.02, u0=None, bouts=True, ferme=False, dos=False):
        """bois équarri à chanfreins le long de pts ; dos : faces arrière aussi (pièce qu'on voit des deux côtés) ; l : largeur en travers, e : épaisseur dans le sens de dehors"""
        if self.niv and l * e < .004:
            return
        n = len(pts)
        P = [V(p) for p in pts]
        D = [V(d).normalized() for d in dehors] if hasattr(dehors[0], '__len__') else [V(dehors).normalized()] * n
        fer = genre in A.NOMS  # métal : carré de la feuille au lieu d'une bande de bois
        if fer:
            q0, va, q1, vb = A.case(genre)
        else:
            va, vb = self._bande(genre, bande)
        u0 = self.r.uniform(0, 3) if u0 is None else u0
        c = min(chanfrein, l * .3, e * .3)
        an, us, s = [], [], 0
        for i in range(n):
            a, b = P[max(i - 1, 0)], P[min(i + 1, n - 1)]
            if ferme:
                a, b = P[i - 1 if i else n - 2], P[i + 1 if i < n - 1 else 1]
            t = (b - a).normalized()
            o = (D[i] - t * D[i].dot(t)).normalized()
            h = o.cross(t)
            # onglet : garde la largeur dans les angles
            if 0 < i < n - 1:
                q = (P[i + 1] - P[i]).normalized()
                h /= max(.6, (q.cross(h)).length)
            x, y = l / 2, e / 2
            sec = ((-x, -y), (-x, y), (x, y), (x, -y)) if self.niv else ((-x, y - c), (-x + c, y), (x - c, y), (x, y - c), (x, -y), (-x, -y)) if dos else ((-x, -y), (-x, y - c), (-x + c, y), (x - c, y), (x, y - c), (x, -y))
            an.append([P[i] + h * p + o * w for p, w in sec])
            s += (P[i] - P[i - 1]).length if i else 0
            us.append((u0 + s) / A.M)
        if fer:
            us = [q0 + (q1 - q0) * min(1, (u - us[0]) * A.M / (A.CH / A.PX)) for u in us]
        g = lambda x: va + (vb - va) * x
        ch = .10
        cote = (g(.95), g(.05))
        avant = [(g(0), g(ch)), (g(ch), g(1 - ch)), (g(1 - ch), g(1))]
        vs = avant + [cote, (g(1), g(0)), cote] if dos else [cote] + avant + [cote]
        if self.niv:
            vs, bouts = [cote, (g(0), g(1)), cote] + ([(g(1), g(0))] if dos else []), False
        self._anneaux(an, vs, us, dos, bouts=bouts and not ferme)

    def tour(self, prof, o, axe=(0, 0, 1), n=6, case='bronze', lisse=False, tourne=0.0, mat=0, bouts=False):
        """profil (rayon, hauteur) tourné autour de l'axe"""
        if self.niv:
            if max(r for r, _ in prof) < .2 or (case == 'fer' and len(prof) < 5):
                return
            n = min(n, 6)
            if len(prof) > 5:
                prof = [prof[0]] + prof[2:-1:2] + [prof[-1]]
        z = V(axe).normalized()
        x = V((1, 0, 0)) if abs(z.x) < .9 else V((0, 1, 0))
        x = (x - z * x.dot(z)).normalized()
        y = z.cross(x)
        o = V(o)
        if case in A.BANDES:  # bois tourné : fil autour, une tranche de bande par anneau
            va, vb = self._bande(case)
            co = [o + z * h + (x * math.cos(tourne + 2 * math.pi * k / n) + y * math.sin(tourne + 2 * math.pi * k / n)) * r for r, h in prof for k in range(n)]
            L = np.r_[0, np.cumsum([math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(prof, prof[1:])])]
            L = L / max(L[-1], .2)
            R = max(r for r, _ in prof) * 2 * math.pi / n / A.M
            fs, uv, s = [], [], self.r.uniform(0, 2)
            for i in range(len(prof) - 1):
                for k in range(n):
                    fs.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
                    f, g = va + (vb - va) * L[i], va + (vb - va) * L[i + 1]
                    uv.append([(s + k * R, f), (s + (k + 1) * R, f), (s + (k + 1) * R, g), (s + k * R, g)])
            self._faces(co, fs, uv, lisse, mat)
            return
        u0, v0, u1, v1 = A.case(case)
        T = A.CH / A.PX
        co = [o + z * h + (x * math.cos(tourne + 2 * math.pi * k / n) + y * math.sin(tourne + 2 * math.pi * k / n)) * r for r, h in prof for k in range(n)]
        fs, uv, s = [], [], 0
        for i in range(len(prof) - 1):
            (ra, ha), (rb, hb) = prof[i], prof[i + 1]
            d = math.hypot(rb - ra, hb - ha)
            a, b = (s % T) / T, ((s % T) + d) / T
            if b > 1:
                a, b = 0, min(1, d / T)
            for k in range(n):
                fs.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
                w = 2 * math.pi * max(ra, rb) / n / T
                p0 = (k * w) % max(1e-6, 1 - min(w, .999))
                p1 = min(1, p0 + w)
                uv.append([(u0 + (u1 - u0) * p, v0 + (v1 - v0) * q) for p, q in ((p0, a), (p1, a), (p1, b), (p0, b))])
            s += d
        if bouts:
            m = len(prof) - 1
            for i, sens in ((0, -1), (m, 1)):
                fs.append(tuple([i * n + k for k in range(n)][::sens]))
                uv.append([((u0 + u1) / 2 + .3 * (u1 - u0) * math.cos(2 * math.pi * k / n), (v0 + v1) / 2 + .3 * (v1 - v0) * math.sin(2 * math.pi * k / n)) for k in range(n)][::sens])
        self._faces(co, fs, uv, lisse, mat)

    def rivet(self, o, dehors, r=.028, n=5):
        if self.niv:
            return
        self.tour([(r, -.004), (r * .72, r * .5), (.0005, r * .62)] if n > 4 else [(r, -.004), (.0005, r * .7)], o, dehors, n, 'fer', True, self.r.uniform(0, 1))

    def quad(self, p, case, mat=0):
        u0, v0, u1, v1 = A.case(case)
        n = len(p)
        a = V(p[1]) - V(p[0])
        w = a.length
        a.normalize()
        nor = a.cross(V(p[2]) - V(p[1])).normalized()
        b = nor.cross(a)
        q = [((V(c) - V(p[0])).dot(a), (V(c) - V(p[0])).dot(b)) for c in p]
        lo, hi = np.min(q, 0), np.max(q, 0)
        self._faces(p, [tuple(range(n))], [[(u0 + (u1 - u0) * (x - lo[0]) / max(hi[0] - lo[0], 1e-6), v0 + (v1 - v0) * (y - lo[1]) / max(hi[1] - lo[1], 1e-6)) for x, y in q]], False, mat)

    def cordage(self, pts, r, n=4, tourne=0.0):
        """corde le long de points ; la texture se répète, sans étirement"""
        P = [V(p) for p in pts]
        if self.niv:
            if (P[-1] - P[0]).length < .7:
                return
            P, n, r = [P[0], P[len(P) // 2], P[-1]] if len(P) > 4 and r > .015 else [P[0], P[-1]], 3, max(r, .02)
        va, vb = self._bande('filin', 0)
        co, fs, uv, s = [], [], [], self.r.uniform(0, 3)
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            a = t.cross(V((0, 0, 1)) if abs(t.z) < .95 else V((0, 1, 0))).normalized()
            b = t.cross(a)
            co += [p + (a * math.cos(tourne + 2 * math.pi * k / n) + b * math.sin(tourne + 2 * math.pi * k / n)) * r for k in range(n)]
        ech = .035 / max(r, .012) / A.M  # le toron suit la grosseur de la corde
        for i in range(len(P) - 1):
            a0, a1 = s, s + (P[i + 1] - P[i]).length * ech
            s = a1
            for k in range(n):
                fs.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
                v = lambda q: va + (vb - va) * q
                uv.append([(a0, v(k / n)), (a0, v((k + 1) / n)), (a1, v((k + 1) / n)), (a1, v(k / n))])
        self._faces(co, fs, uv, True)

    def mat(self, pts, rayons, n=10, genre='clair', bande=0):
        """bois rond, fil dans la longueur ; la bande va et vient autour pour ne pas montrer de joint"""
        P = [V(p) for p in pts]
        if self.niv:
            if max(rayons) < .09:
                P, rayons, n = [P[0], P[-1]], [max(rayons) * .8] * 2, 3
            else:
                q = sorted({0, len(P) - 1, *range(0, len(P), 2)})
                P, rayons, n = [P[i] for i in q], [rayons[i] for i in q], min(n, 6)
        va, vb = self._bande(genre, bande)
        va, vb = va + (vb - va) * .14, vb - (vb - va) * .14
        co, fs, uv, s = [], [], [], self.r.uniform(0, 3)
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            a = t.cross(V((0, 1, 0)) if abs(t.y) < .9 else V((0, 0, 1))).normalized()
            b = t.cross(a)
            co += [p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * rayons[i] for k in range(n)]
        for i in range(len(P) - 1):
            a0, a1 = s, s + (P[i + 1] - P[i]).length / A.M
            s = a1
            for k in range(n):
                v0, v1 = (va, vb) if k % 2 else (vb, va)
                fs.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
                uv.append([(a0, v0), (a0, v1), (a1, v1), (a1, v0)])
        self._faces(co, fs, uv, True)

    def lame(self, p, genre='borde', bande=None, u0=None, v=(0, 1)):
        """planche plate à quatre coins : p0 -> p1 dans le fil, p3 et p2 en face"""
        va, vb = self._bande(genre, bande)
        g = lambda x: va + (vb - va) * x
        u0 = self.r.uniform(0, 3) if u0 is None else u0
        a, b = (V(p[1]) - V(p[0])).length / A.M, (V(p[2]) - V(p[3])).length / A.M
        d = (V(p[3]) - V(p[0])).dot((V(p[1]) - V(p[0])).normalized()) / A.M
        self._faces(p, [(0, 1, 2, 3)], [[(u0, g(v[0])), (u0 + a, g(v[0])), (u0 + d + b, g(v[1])), (u0 + d, g(v[1]))]])

    def fini(self, mats, col, teinte=None, rayons=28, portee=.55):
        """teinte(p, normale) -> facteur RGB ; creux larges lancés par rayons, dans la teinte des sommets"""
        me = bpy.data.meshes.new(self.nom)
        me.from_pydata(self.co, [], self.fa)
        for m in mats:
            me.materials.append(m)
        uv = me.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv', np.array(self.uv, np.float32).ravel())
        me.polygons.foreach_set('use_smooth', self.li)
        me.polygons.foreach_set('material_index', self.ma)
        me.update()
        arbre = BVHTree.FromPolygons(self.co, self.fa)
        r = np.random.default_rng(5)
        d = r.standard_normal((rayons, 3))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        att = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'CORNER')
        out = np.ones((len(me.loops), 4), np.float32)
        cache = {}
        if not rayons:  # pièce sans creux : teinte claire partout
            for p in me.polygons:
                for li in p.loop_indices:
                    out[li, :3] = self.to[p.index]
        for p in me.polygons if rayons else ():
            n = p.normal
            dirs = [V(q) if n.dot(V(q)) > 0 else -V(q) for q in d]
            c = p.center
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                cle = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if cle not in cache:
                    q = me.vertices[vi].co
                    o = q.lerp(c, min(.12, .02 / max((c - q).length, 1e-4))) + n * .006
                    s = 0
                    for w in dirs:
                        h = arbre.ray_cast(o, w, portee)
                        s += 1 if h[0] is None else (h[3] / portee) ** .7
                    ao = .32 + .68 * min(1, s / rayons * 1.12)
                    t = teinte(q, n) if teinte else (1, 1, 1)
                    cache[cle] = [ao * k for k in t]
                out[li, :3] = [k * self.to[p.index] for k in cache[cle]]
        att.data.foreach_set('color', out.ravel())
        me.validate()
        o = bpy.data.objects.new(self.nom, me)
        col.objects.link(o)
        return o


def matieres(trav, nuit=0.0):
    """les deux matières du navire : bois et métal ; vitres (celles des lanternes s'allument)"""
    def image(nom, couleur):
        im = bpy.data.images.load(f'{trav}/{nom}.png', check_existing=True)
        im.colorspace_settings.name = 'sRGB' if couleur else 'Non-Color'
        return im

    out = []
    for nom, lum in (('navire', 0), ('navire_lanterne', 1)):
        m = bpy.data.materials.new(nom)
        m.use_nodes = True
        nt = m.node_tree
        N, K = nt.nodes, nt.links.new
        b = N['Principled BSDF']
        tx = []
        for k, c in (('couleur', True), ('normale', False), ('orm', False)):
            t = N.new('ShaderNodeTexImage')
            t.image = image(k, c)
            tx.append(t)
        at = N.new('ShaderNodeVertexColor')
        at.layer_name = 'teinte'
        se = N.new('ShaderNodeSeparateColor')
        K(tx[2].outputs['Color'], se.inputs[0])
        mu = N.new('ShaderNodeMix')
        mu.data_type, mu.blend_type = 'RGBA', 'MULTIPLY'
        mu.inputs[0].default_value = 1
        K(tx[0].outputs['Color'], mu.inputs[6])
        K(at.outputs['Color'], mu.inputs[7])
        cr = N.new('ShaderNodeMix')
        cr.data_type, cr.blend_type = 'RGBA', 'MULTIPLY'
        cr.inputs[0].default_value = 1
        K(mu.outputs[2], cr.inputs[6])
        K(se.outputs[0], cr.inputs[7])
        K(cr.outputs[2], b.inputs['Base Color'])
        K(se.outputs[1], b.inputs['Roughness'])
        K(se.outputs[2], b.inputs['Metallic'])
        nm = N.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 1.0
        K(tx[1].outputs['Color'], nm.inputs['Color'])
        K(nm.outputs[0], b.inputs['Normal'])
        if lum:
            K(tx[0].outputs['Color'], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = .5 + 7 * nuit
        out.append(m)
    return out


def matieres_decor(trav):
    """toile (emblème à peine visible au dos, un peu de lumière au travers) et décor (dragon, flammes)"""
    out = []
    for nom in ('navire_toile', 'navire_decor'):
        m = bpy.data.materials.new(nom)
        m.use_nodes = True
        nt = m.node_tree
        N, K = nt.nodes, nt.links.new
        b = N['Principled BSDF']

        def tex(k, couleur, vec=None):
            t = N.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(f'{trav}/decor-{k}.png', check_existing=True)
            t.image.colorspace_settings.name = 'sRGB' if couleur else 'Non-Color'
            if vec:
                K(vec, t.inputs[0])
            return t.outputs[0]

        co, no, orm = tex('couleur', True), tex('normale', False), tex('orm', False)
        se = N.new('ShaderNodeSeparateColor')
        K(orm, se.inputs[0])

        def mix(genre, f, a, c):
            q = N.new('ShaderNodeMix')
            q.data_type, q.blend_type = 'RGBA', genre
            if isinstance(f, float):
                q.inputs[0].default_value = f
            else:
                K(f, q.inputs[0])
            K(a, q.inputs[6])
            K(c, q.inputs[7])
            return q.outputs[2]

        if nom == 'navire_toile':
            uv = N.new('ShaderNodeUVMap')
            uv.uv_map = 'UVMap'
            v = N.new('ShaderNodeVectorMath')
            v.operation = 'WRAP'  # même place dans le quart de la voile nue
            v.inputs[1].default_value, v.inputs[2].default_value = (.5, .5, 1), (0, 0, 0)
            K(uv.outputs[0], v.inputs[0])
            ge = N.new('ShaderNodeNewGeometry')
            f = N.new('ShaderNodeMath')
            f.operation = 'MULTIPLY'
            f.inputs[1].default_value = .84
            K(ge.outputs['Backfacing'], f.inputs[0])
            co = mix('MIX', f.outputs[0], co, tex('couleur', True, v.outputs[0]))
        co = mix('MULTIPLY', 1.0, co, se.outputs[0])
        K(co, b.inputs['Base Color'])
        K(se.outputs[1], b.inputs['Roughness'])
        K(se.outputs[2], b.inputs['Metallic'])
        nm = N.new('ShaderNodeNormalMap')
        K(no, nm.inputs['Color'])
        K(nm.outputs[0], b.inputs['Normal'])
        if nom == 'navire_toile':
            tr, ms = N.new('ShaderNodeBsdfTranslucent'), N.new('ShaderNodeMixShader')
            ms.inputs[0].default_value = .22
            K(co, tr.inputs['Color'])
            K(b.outputs[0], ms.inputs[1])
            K(tr.outputs[0], ms.inputs[2])
            K(ms.outputs[0], N['Material Output'].inputs[0])
        out.append(m)
    return out
