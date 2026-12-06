"""Atelier de sculpture du personnage (PER-001) dans Blender : champs implicites sur une grille (numpy), passés en
maillage par OpenVDB, et passage entre le repère du jeu et celui de Blender.

Tout se dessine dans le repère du jeu, en mètres affichés : x à droite de l'image, y vers le haut, avant = +z,
pieds en 0. Un champ est négatif dedans, positif dehors, proche d'une distance près de la surface.
Cotes : planche docs/personnage-2/references/planche-2026-12-06.webp, vue de face, 1 px = 1,643 mm, sol à 945 px.
"""
import bpy
import numpy as np
import openvdb

F32 = np.float32


def pchip(xs, ys):
    """Courbe cubique monotone par les points (xs croissants) ; constante au-delà des bouts."""
    xs = np.asarray(xs, float)
    ys = np.asarray(ys, float)
    h = np.diff(xs)
    d = np.diff(ys) / h
    m = np.zeros_like(ys)
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            w1 = 2 * h[i] + h[i - 1]
            w2 = h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]

    def f(x):
        x = np.clip(x, xs[0], xs[-1])
        i = np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(h) - 1)
        t = (x - xs[i]) / h[i]
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
                + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]).astype(F32)
    return f


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cloche(x, s):
    return np.exp(-(x / s) ** 2)


def union(a, b, k=0.0):
    """Réunion ; k : rayon du fondu (m)."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def inter(a, b, k=0.0):
    return -union(-a, -b, k)


def creuse(a, b, k=0.0):
    """a moins b."""
    return inter(a, -b, k)


class Grille:
    """Grille régulière de pas `pas` sur la boîte [mini, maxi] (repère du jeu)."""

    def __init__(self, mini, maxi, pas):
        self.mini = np.array(mini, float)
        self.pas = pas
        self.n = np.ceil((np.array(maxi, float) - self.mini) / pas).astype(int) + 1
        ax = [(self.mini[i] + np.arange(self.n[i]) * pas).astype(F32) for i in range(3)]
        self.X, self.Y, self.Z = np.meshgrid(*ax, indexing="ij", sparse=True)

    def sous(self, mini, maxi):
        """Partie de la grille dans la boîte [mini, maxi] : (grille, tranches)."""
        a = np.maximum(np.floor((np.array(mini) - self.mini) / self.pas).astype(int), 0)
        b = np.minimum(np.ceil((np.array(maxi) - self.mini) / self.pas).astype(int) + 1, self.n)
        g = object.__new__(Grille)
        g.pas, g.mini, g.n = self.pas, self.mini + a * self.pas, b - a
        g.X, g.Y, g.Z = self.X[a[0]:b[0]], self.Y[:, a[1]:b[1]], self.Z[:, :, a[2]:b[2]]
        return g, tuple(slice(a[i], b[i]) for i in range(3))

    # formes simples
    def ellipsoide(self, c, r, rot=None):
        x, y, z = self.X - c[0], self.Y - c[1], self.Z - c[2]
        if rot is not None:
            x, y, z = tourne(rot, x, y, z)
        k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
        k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
        return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(F32)

    def capsule(self, a, b, ra, rb=None, aplat=(1, 1, 1)):
        """Segment a → b, rayon de ra à rb ; aplat : échelle inverse des axes (aplatit la section)."""
        rb = ra if rb is None else rb
        a, b = np.array(a, float), np.array(b, float)
        ab = b - a
        p = [self.X - a[0], self.Y - a[1], self.Z - a[2]]
        t = np.clip((p[0] * ab[0] + p[1] * ab[1] + p[2] * ab[2]) / float(ab @ ab), 0, 1)
        q = [(p[i] - t * ab[i]) * aplat[i] for i in range(3)]
        return (np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) - (ra + (rb - ra) * t)).astype(F32)

    def normalise(self, f):
        """Ramène un champ quelconque à une distance près de sa surface (division par la pente)."""
        g = np.gradient(f, self.pas)
        n = np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2)
        return (f / np.maximum(n, 0.25)).astype(F32)

    def maille(self, f, nom, lissage=0):
        """Surface f = 0 en maillage Blender (quadrilatères), lissée, normales vers le dehors."""
        f = np.clip(np.broadcast_to(f, self.n), -4 * self.pas, 4 * self.pas).astype(F32)
        vdb = openvdb.FloatGrid(4 * self.pas)
        vdb.copyFromArray(f, tolerance=0.0)
        pts, quads = vdb.convertToQuads(0.0)
        pts = pts * self.pas + self.mini
        return maillage(nom, pts, quads, lissage)


def tourne(rot, x, y, z):
    """Coordonnées du point dans le repère dont les axes sont les lignes de rot."""
    return tuple(rot[i][0] * x + rot[i][1] * y + rot[i][2] * z for i in range(3))


# ---- repères et maillages ------------------------------------------------------------------------------------
def vers_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def vers_jeu(p):
    p = np.asarray(p, float)
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def collection(nom):
    c = bpy.data.collections.get(nom)
    if not c:
        c = bpy.data.collections.new(nom)
        bpy.context.scene.collection.children.link(c)
    return c


def retire(nom):
    """Retire un objet créé par l'atelier (reconstruit à chaque passe)."""
    o = bpy.data.objects.get(nom)
    if o:
        d = o.data
        bpy.data.objects.remove(o)
        if d and d.users == 0 and isinstance(d, bpy.types.Mesh):
            bpy.data.meshes.remove(d)


def maillage(nom, pts, faces, lissage=0, col="Personnage"):
    retire(nom)
    me = bpy.data.meshes.new(nom)
    pts = vers_blender(pts)
    faces = np.asarray(faces)
    k = faces.shape[1]
    me.vertices.add(len(pts))
    me.vertices.foreach_set("co", pts.astype(F32).ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    # sens des faces : volume positif
    if volume(me) < 0:
        me.flip_normals()
    if lissage:
        lisser(me, lissage)
    me.shade_smooth()
    o = bpy.data.objects.new(nom, me)
    collection(col).objects.link(o)
    return o


def sommets(me):
    a = np.empty(len(me.vertices) * 3, F32)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def pose_sommets(me, p):
    me.vertices.foreach_set("co", np.asarray(p, F32).ravel())
    me.update()


def normales(me):
    a = np.empty(len(me.vertices) * 3, F32)
    me.vertex_normals.foreach_get("vector", a)
    return a.reshape(-1, 3)


def triangles(me):
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    return t.reshape(-1, 3)


def volume(me):
    p, t = sommets(me).astype(float), triangles(me)
    return float(np.einsum("ij,ij->i", p[t[:, 0]], np.cross(p[t[:, 1]], p[t[:, 2]])).sum() / 6)


def lisser(me, n, k=0.5):
    """Lissage de Taubin (sans perte de volume)."""
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    p = sommets(me).astype(float)
    deg = np.bincount(e.ravel(), minlength=len(p))[:, None]
    for i in range(n * 2):
        s = np.stack([np.bincount(e[:, 0], p[e[:, 1], a], len(p)) + np.bincount(e[:, 1], p[e[:, 0], a], len(p)) for a in range(3)], 1)
        p += (k if i % 2 == 0 else -k * 1.06) * (s / np.maximum(deg, 1) - p)
    pose_sommets(me, p)


def peint(o, couleur, nom="Col"):
    """Couleur par sommet (linéaire), n × 3 ou une seule teinte « #rrggbb »."""
    me = o.data
    if isinstance(couleur, str):
        couleur = np.tile(hexa(couleur), (len(me.vertices), 1))
    a = me.color_attributes.get(nom) or me.color_attributes.new(nom, "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.concatenate([couleur, np.ones((len(couleur), 1))], 1).astype(F32).ravel())


def hexa(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
