"""Corps et vêtements du personnage, aux cotes de la planche du 06/12/2026. Mètres affichés, repère du jeu, pose de
liaison du squelette (bras et jambes à la verticale : models/personnage/gabarit.js, REST).

Pantalon et manches : une enveloppe sculptée, puis la simulation de tissu de Blender avec un peu plus de toile que de
membre (Cloth, rétrécissement négatif) : les plis du genou, de l'entrejambe et du bas viennent du tissu.
"""
import bpy
import numpy as np

import atelier as A

EPAULE = (0.1576, 0.9168)
JAMBE = 0.0955

# torse (pull) : hauteur, demi-largeur, demi-profondeur
TORSE = np.array([
    [0.740, 0.1080, 0.0800],
    [0.775, 0.1180, 0.0880],
    [0.800, 0.1275, 0.0965],
    [0.820, 0.1270, 0.0970],
    [0.850, 0.1220, 0.0960],
    [0.895, 0.1185, 0.0930],
    [0.930, 0.1170, 0.0870],
    [0.960, 0.1060, 0.0770],
    [0.985, 0.0820, 0.0640],
    [1.005, 0.0600, 0.0530],
    [1.030, 0.0470, 0.0460],
])
# bassin (pantalon)
BASSIN = np.array([
    [0.560, 0.0700, 0.0600],
    [0.600, 0.1250, 0.0900],
    [0.630, 0.1520, 0.1030],
    [0.665, 0.1560, 0.1060],
    [0.700, 0.1500, 0.1040],
    [0.740, 0.1370, 0.0985],
    [0.775, 0.1300, 0.0945],
    [0.815, 0.1280, 0.0930],
])


def tour(g, prof, n=2.15, zc=None):
    """Solide de sections ovales : prof = [hauteur, demi-largeur, demi-profondeur]."""
    W, D = A.pchip(prof[:, 0], prof[:, 1]), A.pchip(prof[:, 0], prof[:, 2])
    z = g.Z - (zc(g.Y) if zc else 0)
    w, d = W(g.Y), D(g.Y)
    rho = (np.maximum(np.abs(g.X) / w, 1e-5) ** n + np.maximum(np.abs(z) / d, 1e-5) ** n) ** (1 / n)
    f = (rho - 1) * np.minimum(w, d)
    return np.maximum(f, np.maximum(prof[0, 0] - g.Y, g.Y - prof[-1, 0])).astype(A.F32)


# ---- tissu simulé ------------------------------------------------------------------------------------------------
def collision(o, ep=0.002):
    if not any(m.type == "COLLISION" for m in o.modifiers):
        o.modifiers.new("Collision", "COLLISION")
    o.collision.thickness_outer = ep
    o.collision.cloth_friction = 12


def simule(o, fixe, images=70, ampleur=0.06, raideur=18, pli=0.8, masse=0.35, gravite=1.0, auto=True, arrivee=None, montee=45, plus=None):
    """Fait tomber le tissu o (objet) ; fixe : poids par sommet, 1 tenu. ampleur : toile en plus (part). arrivee :
    place finale des sommets tenus (repère du jeu), atteinte en `montee` images (la toile taillée longue se tasse)."""
    s = bpy.context.scene
    if arrivee is not None:
        o.shape_key_add(name="Base")
        k = o.shape_key_add(name="Arrivee")
        k.data.foreach_set("co", A.vers_blender(arrivee).astype(A.F32).ravel())
        for im, v in ((1, 0.0), (montee, 1.0)):
            k.value = v
            k.keyframe_insert("value", frame=im)
    vg = o.vertex_groups.get("Tenu") or o.vertex_groups.new(name="Tenu")
    for i in np.nonzero(fixe > 0.001)[0]:
        vg.add([int(i)], float(fixe[i]), "REPLACE")
    m = o.modifiers.new("Tissu", "CLOTH")
    c = m.settings
    c.quality = 8
    c.mass = masse
    c.tension_stiffness = c.compression_stiffness = raideur
    c.shear_stiffness = raideur * 0.6
    c.bending_stiffness = pli
    c.tension_damping = c.compression_damping = c.shear_damping = 8
    c.air_damping = 2.0
    c.vertex_group_mass = "Tenu"
    c.pin_stiffness = 5
    c.shrink_min = -ampleur
    if plus is not None:
        # toile en plus seulement là où plus > 0 (l'ampleur y vaut plus)
        gs = o.vertex_groups.get("Ampleur") or o.vertex_groups.new(name="Ampleur")
        for i in np.nonzero(plus > 0)[0]:
            gs.add([int(i)], float(plus[i] / plus.max()), "REPLACE")
        c.vertex_group_shrink = "Ampleur"
        c.shrink_min, c.shrink_max = 0.0, -float(plus.max())
    c.effector_weights.gravity = gravite
    m.collision_settings.distance_min = 0.003
    m.collision_settings.use_self_collision = auto
    m.collision_settings.self_distance_min = 0.002
    m.collision_settings.collision_quality = 3
    m.point_cache.frame_start = 1
    m.point_cache.frame_end = images
    s.frame_start, s.frame_end = 1, images
    for i in range(1, images + 1):
        s.frame_set(i)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    p = A.sommets(me).copy()
    ev.to_mesh_clear()
    o.modifiers.remove(m)
    s.frame_set(1)
    if arrivee is not None:
        o.shape_key_clear()
    A.pose_sommets(o.data, p)
    return p


def subdivise(o, n=1):
    m = o.modifiers.new("Sub", "SUBSURF")
    m.levels = m.render_levels = n
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_apply(modifier=m.name)


def ote(o, garde):
    """Ne garde que les sommets du masque (et les faces dont tous les sommets restent)."""
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.verts[int(i)] for i in np.nonzero(~garde)[0]], context="VERTS")
    b.to_mesh(o.data)
    b.free()
    o.data.update()


# ---- pantalon ----------------------------------------------------------------------------------------------------
def rouleaux(th, y, y0, y1, pas, graine):
    """Bourrelets de toile tassée, en travers du membre : ronds, séparés par des creux nets, penchés et interrompus ;
    pleins vers y0 (bas), nuls en y1. Rend −1 (creux) à 1."""
    g = np.random.default_rng(graine)
    a, b, c, d = g.uniform(0, 2 * np.pi, 4)
    t = (y + 0.010 * np.sin(th + a) + 0.006 * np.sin(2 * th + b) + 0.003 * np.sin(5 * th + c)) / pas
    o = np.abs(np.sin(np.pi * t)) ** 0.6 * 2 - 1.25
    # un bourrelet sur deux s'éteint selon le côté
    n = np.floor(t)
    e = 0.55 + 0.45 * np.sin(th + d + n * 2.4)
    return o * e * A.lisse(y1, y0 + 0.25 * (y1 - y0), y)


BAS = 0.318   # bas de la toile, caché dans le revers


def jambe_axe(y):
    """Centre de la jambe en x : un peu vers le dehors en descendant."""
    return 0.0845 + (0.1015 - 0.0845) * A.lisse(0.62, 0.36, y)


def enveloppe_pantalon(g, marge=0.0):
    f = tour(g, BASSIN + np.array([0, -marge, -marge]), 2.2)
    fesse = g.ellipsoide((0, 0.668, -0.052), (0.118 - marge, 0.062, 0.062 - marge))
    f = A.union(f, fesse, 0.03)
    ax = np.abs(g.X)
    R = A.pchip([0.30, 0.36, 0.42, 0.50, 0.58, 0.64], [0.0785, 0.0785, 0.0755, 0.0775, 0.0835, 0.0800])
    # la jambe recule un peu en descendant (planche, profil)
    zc = -0.004 - 0.010 * A.lisse(0.60, 0.36, g.Y)
    j = np.sqrt((ax - jambe_axe(g.Y)) ** 2 + ((g.Z - zc) * 0.97) ** 2) - (R(g.Y) - marge)
    j = np.maximum(j, np.maximum(0.300 - g.Y, g.Y - 0.655)).astype(A.F32)
    return A.union(f, j, 0.022)


def pantalon(pas=0.0085, images=80, trop=0.045):
    A.retire("MancheDedans")
    g = A.Grille((-0.21, 0.28, -0.15), (0.21, 0.84, 0.15), 0.004)
    corps = g.maille(enveloppe_pantalon(g, 0.016), "PantalonDedans", 3)
    collision(corps)
    corps.hide_render = True
    h = A.Grille((-0.21, 0.28, -0.15), (0.21, 0.84, 0.15), pas)
    o = h.maille(enveloppe_pantalon(h), "Pantalon", 4)
    p = A.vers_jeu(A.sommets(o.data))
    ote(o, (p[:, 1] > BAS - pas * 0.6) & (p[:, 1] < 0.806))
    p = A.vers_jeu(A.sommets(o.data))
    y = p[:, 1]
    fixe = np.maximum(A.lisse(0.735, 0.765, y), A.lisse(BAS + 0.016, BAS + 0.006, y))
    # la jambe est taillée trop longue, puis son bas remonte à sa place
    long = p.copy()
    long[:, 1] -= trop * np.clip((0.60 - y) / (0.60 - BAS), 0, 1)
    # petite irrégularité : la toile se plie au lieu de se comprimer
    th = np.arctan2(p[:, 2] + 0.01, np.abs(p[:, 0]) - 0.098)
    roul = np.where(p[:, 0] > 0, rouleaux(th, y, 0.335, 0.475, 0.034, 5), rouleaux(th, y, 0.335, 0.470, 0.032, 9))
    long += A.vers_jeu(A.normales(o.data)) * (0.0085 * roul + 0.0016 * bruit(long * [0.5, 1, 0.5], 17, 21) * A.lisse(0.64, 0.55, y))[:, None]
    A.pose_sommets(o.data, A.vers_blender(long))
    simule(o, fixe, images, raideur=40, pli=9, masse=0.6, gravite=1.0, arrivee=p, plus=0.012 * A.lisse(0.64, 0.50, y))
    # (une enveloppe laissée dans la scène heurterait le tissu suivant)
    A.retire("PantalonDedans")
    A.lisser(o.data, 1)
    subdivise(o, 2)
    A.peint(o, JEAN)
    return o


# ---- formes communes ---------------------------------------------------------------------------------------------
def bruit(p, freq, graine=0, n=7):
    """Bruit doux en −1…1 (somme d'ondes de directions tirées au sort), p : n × 3."""
    r = np.random.default_rng(graine)
    d = r.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    ph = r.uniform(0, 2 * np.pi, n)
    f = freq * r.uniform(0.7, 1.4, n)
    return np.sin((p @ d.T) * f * 2 * np.pi + ph).sum(1) / np.sqrt(n * 0.5) / 1.6


def grille_faces(nu, nv, boucle_u=False):
    """Faces d'une grille de points rangés [v][u]."""
    u = np.arange(nu if boucle_u else nu - 1)
    v = np.arange(nv - 1)
    U, V = np.meshgrid(u, v)
    a = V * nu + U
    b = V * nu + (U + 1) % nu
    return np.stack([a, b, b + nu, a + nu], -1).reshape(-1, 4)


def tube(nom, pts, r, cotes=8, ferme=False, bouts=True, couleur="#ffffff"):
    """Boudin le long des points (n × 3), rayon r (nombre ou par point)."""
    pts = np.asarray(pts, float)
    n = len(pts)
    r = np.broadcast_to(np.asarray(r, float), n)
    t = np.roll(pts, -1, 0) - np.roll(pts, 1, 0) if ferme else np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
    ref = np.array([0.0, 1.0, 0.0]) if abs(t[0] @ [0, 1, 0]) < 0.9 else np.array([1.0, 0, 0])
    nn = np.cross(t[0], ref)
    nn /= np.linalg.norm(nn)
    N = []
    for i in range(n):
        nn = nn - (nn @ t[i]) * t[i]
        nn /= np.linalg.norm(nn)
        N.append(nn)
    N = np.array(N)
    Bn = np.cross(t, N)
    a = np.linspace(0, 2 * np.pi, cotes, endpoint=False)
    P = pts[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * Bn[:, None])
    P = P.reshape(-1, 3)
    F = grille_faces(cotes, n, True)
    if ferme:
        k = (n - 1) * cotes
        u = np.arange(cotes)
        F = np.concatenate([F, np.stack([k + u, k + (u + 1) % cotes, (u + 1) % cotes, u], -1)])
    elif bouts:
        P = np.concatenate([P, pts[:1] - t[:1] * r[0] * 0.6, pts[-1:] + t[-1:] * r[-1] * 0.6])
        u = np.arange(cotes)
        c0, c1, k = n * cotes, n * cotes + 1, (n - 1) * cotes
        F = np.concatenate([F, np.stack([(u + 1) % cotes, u, np.full(cotes, c0), np.full(cotes, c0)], -1),
                            np.stack([k + u, k + (u + 1) % cotes, np.full(cotes, c1), np.full(cotes, c1)], -1)])
    return (P, F) if nom is None else assemble(nom, [(P, F)], couleur)


def courbe(pts, n, ferme=False):
    """Courbe de Catmull-Rom par les points, n échantillons réguliers."""
    p = np.asarray(pts, float)
    q = np.concatenate([p[-1:], p, p[:2]]) if ferme else np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    m = len(p) if ferme else len(p) - 1
    t = np.linspace(0, m, m * 24 + 1)
    i = np.minimum(t.astype(int), m - 1)
    f = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    P = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s = np.linspace(0, L[-1], n + 1 if ferme else n)
    R = np.stack([np.interp(s, L, P[:, k]) for k in range(3)], 1)
    return R[:-1] if ferme else R


def assemble(nom, morceaux, couleur):
    """Un seul objet de plusieurs (points, faces[, couleur])."""
    P, F, C, k = [], [], [], 0
    import bmesh
    for m in morceaux:
        p, f = np.asarray(m[0], float), np.asarray(m[1])
        c = m[2] if len(m) > 2 else couleur
        P.append(p)
        F.append(f + k)
        C.append(np.tile(A.hexa(c), (len(p), 1)))
        k += len(p)
    A.retire(nom)
    me = bpy.data.meshes.new(nom)
    P = np.concatenate(P)
    b = [tuple(dict.fromkeys(int(i) for i in f)) for f in np.concatenate(F)]
    me.from_pydata(A.vers_blender(P).tolist(), [], b)
    bm = bmesh.new()
    bm.from_mesh(me)
    if nom not in OUVERTES and not (LEGER and nom.startswith("Fil")):  # (un tiret à plat n'a pas de dehors : son sens est déjà donné)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    o = bpy.data.objects.new(nom, me)
    A.collection("Personnage").objects.link(o)
    A.peint(o, np.concatenate(C))
    return o


class Support:
    """Surface où se posent pièces et coutures (arbre de recherche des objets donnés, repère du jeu)."""

    def __init__(self, *objets):
        from mathutils.bvhtree import BVHTree
        V, T, N, k = [], [], [], 0
        for o in objets:
            v = A.vers_jeu(A.sommets(o.data))
            T.append(A.triangles(o.data) + k)
            N.append(A.vers_jeu(A.normales(o.data)))
            V.append(v)
            k += len(v)
        self.V, self.T, self.N = np.concatenate(V), np.concatenate(T), np.concatenate(N)
        self.arbre = BVHTree.FromPolygons(self.V.tolist(), self.T.tolist())

    def _lisse(self, q, i):
        t = self.T[i]
        a, b, c = self.V[t]
        v0, v1, v2 = b - a, c - a, np.array(q) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        de = d00 * d11 - d01 * d01 + 1e-18
        v = (d11 * d20 - d01 * d21) / de
        w = (d00 * d21 - d01 * d20) / de
        n = self.N[t[0]] * (1 - v - w) + self.N[t[1]] * v + self.N[t[2]] * w
        return n / (np.linalg.norm(n) + 1e-12)

    def proche(self, P):
        """Point de la surface le plus proche et sa normale lissée."""
        Q, N = [], []
        for p in np.asarray(P, float).reshape(-1, 3):
            q, _, i, _ = self.arbre.find_nearest(p.tolist())
            Q.append(tuple(q))
            N.append(self._lisse(q, i))
        return np.array(Q), np.array(N)

    def rayon(self, P, d):
        """Premier point touché depuis P dans la direction d (à défaut, le plus proche)."""
        Q, N = [], []
        for p in np.asarray(P, float).reshape(-1, 3):
            q, _, i, _ = self.arbre.ray_cast(p.tolist(), d)
            if q is None:
                q, _, i, _ = self.arbre.find_nearest(p.tolist())
            Q.append(tuple(q))
            N.append(self._lisse(q, i))
        return np.array(Q), np.array(N)


def arrondi(d, b):
    """Profil d'un bord : 0 au bord, 1 à b du bord, quart de rond."""
    t = np.clip(d / b, 0, 1)
    return np.sqrt(np.maximum(1 - (1 - t) ** 2, 0))


def oriente(P, F, N):
    """Faces d'une nappe ouverte tournées du côté de N (normales par point)."""
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    return F if (n * N[F[:, 0]]).sum() > 0 else F[:, ::-1]


# objets faits de nappes ouvertes, déjà tournées vers le dehors (le calcul de Blender se trompe sur elles)
OUVERTES = ("Passants", "PassantsJean", "Salopette")


def plaque(sup, XY, nu, nv, ep, bord=0.003, dos=False, rentre=0.0012, proj="rayon"):
    """Pièce de toile ou de cuir posée sur le support : XY(u, v) → (x, y) vus de face (dos : vus de dos) ou points 3D
    (proj « proche »), u et v de 0 à 1 ; épaisseur ep, bords ronds qui rentrent dans le support."""
    # rangs serrés au bord pour le rond
    def rangs(n, L):
        k = min(bord / max(L, 1e-6), 0.2)
        return np.concatenate([[0, k * 0.15, k * 0.5, k], np.linspace(k, 1 - k, max(n - 6, 2))[1:-1], [1 - k, 1 - k * 0.5, 1 - k * 0.15, 1]])
    q = np.array([XY(u, v) for u, v in ((0, 0.5), (1, 0.5), (0.5, 0), (0.5, 1))], float)
    U, V = rangs(nu, np.linalg.norm(q[0] - q[1])), rangs(nv, np.linalg.norm(q[2] - q[3]))
    P = np.array([XY(u, v) for v in V for u in U], float)
    if proj == "rayon":
        z = -0.4 if dos else 0.4
        Q, N = sup.rayon(np.column_stack([P, np.full(len(P), z)]), (0, 0, 1 if dos else -1))
    else:
        Q, N = sup.proche(P)
    G = Q.reshape(len(V), len(U), 3)
    du = np.concatenate([np.zeros((len(V), 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, len(U))), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
    d = np.minimum(np.minimum(du, du[:, -1:] - du), np.minimum(dv, dv[-1:] - dv))
    h = -rentre + (ep + rentre) * arrondi(d, bord)
    P = G + N.reshape(G.shape) * h[..., None]
    N = N.reshape(G.shape)
    if LEGER:
        # même forme, moins de rangs : réguliers en longueur (ceux qui débordent du support se confondent)
        def choix(s, n):
            L = s[-1]
            t = np.concatenate([[0, bord * 0.3], np.linspace(bord, L - bord, max(round(n / 4.5), 2)), [L - bord * 0.3, L]])
            return np.unique([np.abs(s - q).argmin() for q in t])
        iu, iv = choix(np.median(du, 0), nu), choix(np.median(dv, 1), nv)
        P, N = P[iv][:, iu], N[iv][:, iu]
    nl, nc = P.shape[:2]
    P, N = P.reshape(-1, 3), N.reshape(-1, 3)
    return P, oriente(P, grille_faces(nc, nl), N)


LEGER = False  # coutures pour le jeu : un tiret = deux triangles posés sur la toile


def tiret(p, n, r):
    """Tiret de couture léger : petit rectangle posé à fleur de la toile, éclairé comme elle."""
    t = p[2] - p[0]
    c = np.cross(t, n[1])
    c = c / np.linalg.norm(c) * r * 1.15
    h = n[1] * r * 0.75
    V = np.array([p[0] - c + h, p[0] + c + h, p[2] + c + h, p[2] - c + h])
    F = np.array([[0, 1, 2, 3]])
    return (V, F) if np.cross(V[1] - V[0], V[2] - V[0]) @ n[1] > 0 else (V, F[:, ::-1])


def points(sup, L, h=0.0, pas=0.0078, trait=0.0050, r=0.00105, dos=False, proj="rayon", cotes=4, sens=None):
    """Couture : tirets de fil le long de la ligne L (x, y vus de face ou de dos ; 3D avec « proche »), à h du support."""
    L = np.asarray(L, float)
    if L.shape[1] == 2:
        L = np.column_stack([L, np.full(len(L), -0.4 if dos else 0.4)])
    Q, N = sup.rayon(L, sens or (0, 0, 1 if dos else -1)) if proj == "rayon" else sup.proche(L)
    Q = Q + N * h
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    out = []
    for k in range(int((s[-1] - trait) / pas) + 1):
        a = k * pas + (s[-1] % pas) * 0.25
        t = np.array([a, a + trait * 0.5, a + trait])
        p = np.stack([np.interp(t, s, Q[:, i]) for i in range(3)], 1)
        n = np.stack([np.interp(t, s, N[:, i]) for i in range(3)], 1)
        if LEGER:
            out.append(tiret(p, n, r))
            continue
        p = p + n * np.array([0.0002, r * 0.85, 0.0002])[:, None]
        out.append(tube(None, p, np.array([0.55, 1, 0.55]) * r, cotes, bouts=False))
    return out


def ligne(*pts, n=60):
    return courbe([(*p, 0.0) for p in pts], n)[:, :2]


# ---- pull ------------------------------------------------------------------------------------------------------------
def champ_torse(g, marge=0.0):
    f = tour(g, TORSE - np.array([0, marge, marge]), 2.2)
    for s in (-1, 1):
        f = A.union(f, g.capsule((s * 0.02, 0.944, 0), (s * 0.132, 0.934, 0), 0.054 - marge, 0.0465 - marge, (1, 1, 0.92)), 0.034)
    return f


def torse():
    g = A.Grille((-0.20, 0.73, -0.12), (0.20, 1.04, 0.12), 0.003)
    f = champ_torse(g)
    o = g.maille(f, "Torse", 4)
    p = A.vers_jeu(A.sommets(o.data))
    n = A.vers_jeu(A.normales(o.data))
    # la maille retombe sur la ceinture : deux ou trois gros plis à la taille
    q = p * np.array([0.35, 1.0, 0.35])
    h = 0.0030 * bruit(q, 22, 3) * A.lisse(0.90, 0.82, p[:, 1]) + 0.0012 * bruit(q, 12, 5)
    A.pose_sommets(o.data, A.vers_blender(p + n * h[:, None]))
    A.peint(o, rayures(p))
    return o


ROUGE, CREME = "#c03530", "#e6cfa8"
# rayures : (hauteur du bas, hauteur du haut) des bandes crème, sur le bras et sur le torse
BANDES_BRAS = ((0.8420, 0.8850), (0.7330, 0.7830))
BANDES_TORSE = ((0.8380, 0.8830), (0.9350, 0.9560))


def rayures(p, bandes=BANDES_TORSE, net=0.0008):
    k = np.zeros(len(p))
    for a, b in bandes:
        k = np.maximum(k, A.lisse(a - net, a + net, p[:, 1]) * A.lisse(b + net, b - net, p[:, 1]))
    return A.hexa(ROUGE) * (1 - k[:, None]) + A.hexa(CREME) * k[:, None]


def champ_manche(g, marge=0.0):
    ax = np.abs(g.X)
    R = A.pchip([0.62, 0.70, 0.78, 0.86, 0.92, 0.96], [0.0400, 0.0425, 0.0425, 0.0425, 0.0440, 0.0445])
    xc = 0.1576 - 0.0130 * A.lisse(0.85, 0.94, g.Y)
    y = g.Y
    dy = np.maximum(y - 0.9220, 0)
    r = np.sqrt((ax - xc) ** 2 + (g.Z * 0.86) ** 2 + dy ** 2) - (R(y) - marge)
    return np.maximum(r, 0.630 - y).astype(A.F32)


def manches(pas=0.0068, images=70, trop=0.028):
    boite = ((-0.225, 0.615, -0.075), (0.225, 0.995, 0.075))
    g = A.Grille(*boite, 0.0035)
    d = g.maille(champ_manche(g, 0.0115), "MancheDedans", 3)
    collision(d)
    d.hide_render = True
    h = A.Grille(*boite, pas)
    o = h.maille(champ_manche(h), "Manches", 4)
    p = A.vers_jeu(A.sommets(o.data))
    bas = 0.642
    ote(o, p[:, 1] > bas - pas * 0.6)
    p = A.vers_jeu(A.sommets(o.data))
    y = p[:, 1]
    fixe = np.maximum(A.lisse(0.895, 0.925, y), A.lisse(bas + 0.014, bas + 0.005, y))
    long = p.copy()
    long[:, 1] -= trop * np.clip((0.87 - y) / (0.87 - bas), 0, 1)
    th = np.arctan2(p[:, 2], np.abs(p[:, 0]) - EPAULE[0])
    roul = np.where(p[:, 0] > 0, rouleaux(th, y, 0.655, 0.850, 0.030, 3), rouleaux(th, y, 0.655, 0.845, 0.032, 7))
    long += A.vers_jeu(A.normales(o.data)) * (0.0045 * roul)[:, None]
    A.pose_sommets(o.data, A.vers_blender(long))
    h0 = o.data.attributes.new("hauteur", "FLOAT", "POINT")
    h0.data.foreach_set("value", y.astype(A.F32))
    simule(o, fixe, images, raideur=35, pli=6, masse=0.5, gravite=0.7, arrivee=p, plus=0.012 * A.lisse(0.88, 0.82, y), auto=False)
    A.retire("MancheDedans")
    A.lisser(o.data, 1)
    subdivise(o, 2)
    A.peint(o, rayures(np.column_stack([hauteur(o)] * 3), BANDES_BRAS))
    return o


def hauteur(o):
    """Hauteur de chaque sommet avant que la toile ne se tasse (à défaut, la sienne)."""
    a = o.data.attributes.get("hauteur")
    if not a:
        return A.vers_jeu(A.sommets(o.data))[:, 1]
    v = np.empty(len(o.data.vertices), A.F32)
    a.data.foreach_get("value", v)
    return v


def bande(g, xc, zc, rx, rz, ym, demi, ep, rond):
    """Anneau ovale épais : rayon moyen rx × rz, de ym − demi à ym + demi."""
    x, z = g.X - xc, g.Z - zc
    rho = np.sqrt((x / rx) ** 2 + (z / rz) ** 2)
    d = (rho - 1) * np.sqrt(x * x + z * z) / np.maximum(rho, 1e-5)
    qx, qy = np.abs(d) - (ep - rond), np.abs(g.Y - ym) - (demi - rond)
    return (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rond).astype(A.F32)


def poignets():
    g = A.Grille((0.095, 0.605, -0.072), (0.222, 0.690, 0.072), 0.0016)
    f = bande(g, 0.1576, 0, 0.0425, 0.0500, 0.6460, 0.0215, 0.0068, 0.0060)
    o = g.maille(f, "Poignets", 2)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    a = np.arctan2(p[:, 2], p[:, 0] - 0.1576)
    h = 0.0009 * np.cos(a * 34) + 0.0016 * bruit(p, 18, 8)
    return symetrie(o, p + n * h[:, None], CREME)


def symetrie(o, p, couleur):
    """Pièce de droite (x > 0) posée, et son reflet à gauche, dans le même objet."""
    nom = o.name
    F = np.array([list(q.vertices) for q in o.data.polygons])
    r = assemble(nom, [(p, F), (p * [-1, 1, 1], F[:, ::-1])], couleur if isinstance(couleur, str) else "#ffffff")
    if not isinstance(couleur, str):
        A.peint(r, np.concatenate([couleur, couleur]))
    return r


# ---- mains -------------------------------------------------------------------------------------------------------------
def champ_main(g):
    """Poing de droite (x > 0), fermé : dos de la main dehors, doigts repliés vers la cuisse, pouce devant."""
    xc = 0.1576

    def p(d, y, z):
        return (xc + d, y, z)
    f = g.capsule(p(0, 0.665, 0), p(0.001, 0.625, 0), 0.0300, 0.0315, (1, 1, 0.94))
    # dos et paume
    f = A.union(f, g.ellipsoide(p(0.0060, 0.5960, -0.0010), (0.0300, 0.0440, 0.0450)), 0.022)
    f = A.union(f, g.ellipsoide(p(0.0100, 0.5800, -0.0010), (0.0245, 0.0280, 0.0440)), 0.014)
    # quatre doigts : première phalange vers le bas, deuxième sous la main, bout dans la paume
    doigts = None
    for z, r, b in ((0.0330, 0.0132, 0.0010), (0.0113, 0.0138, -0.0015), (-0.0108, 0.0134, 0.0), (-0.0318, 0.0118, 0.0045)):
        a1 = g.capsule(p(0.0130, 0.5900, z * 0.96), p(0.0195, 0.5560 + b, z * 1.02), r * 1.03, r)
        a2 = g.capsule(p(0.0195, 0.5560 + b, z * 1.02), p(-0.0130, 0.5500 + b, z), r, r * 0.96)
        a3 = g.capsule(p(-0.0130, 0.5500 + b, z), p(-0.0185, 0.5750 + b, z * 0.98), r * 0.96, r * 0.86)
        d = A.union(A.union(a1, a2, 0.005), a3, 0.004)
        doigts = d if doigts is None else A.union(doigts, d, 0.0022)
    f = A.union(f, doigts, 0.0110)
    # pouce : base charnue devant, puis replié le long de l'index
    pouce = g.capsule(p(-0.0040, 0.6150, 0.0300), p(-0.0110, 0.5900, 0.0490), 0.0165, 0.0142)
    pouce = A.union(pouce, g.capsule(p(-0.0110, 0.5900, 0.0490), p(-0.0185, 0.5610, 0.0465), 0.0138, 0.0120), 0.006)
    ongle = g.ellipsoide(p(-0.0200, 0.5590, 0.0555), (0.0078, 0.0088, 0.0040))
    pouce = A.union(pouce, ongle, 0.0015)
    return A.union(f, pouce, 0.0050)


def mains():
    g = A.Grille((0.095, 0.525, -0.070), (0.225, 0.690, 0.085), 0.0013)
    o = g.maille(champ_main(g), "Mains", 3)
    p = A.vers_jeu(A.sommets(o.data))
    c = np.tile(A.hexa("#f0b487"), (len(p), 1))
    k = 0.28 * A.cloche(np.hypot(p[:, 1] - 0.560, (p[:, 0] - 0.172) * 0.6), 0.016)
    c = c * (1 - k[:, None]) + A.hexa("#df8460") * k[:, None]
    return symetrie(o, p, c)


# ---- revers, chevilles ---------------------------------------------------------------------------------------------------
REVERS = "#8f9fc6"


def revers():
    xc = float(jambe_axe(np.float32(0.30)))
    g = A.Grille((-0.012, 0.250, -0.120), (0.215, 0.360, 0.100), 0.0020)
    f = bande(g, xc, -0.014, 0.0835, 0.0860, 0.3040, 0.0365, 0.0085, 0.0075)
    o = g.maille(f, "Revers", 2)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    # bord roulé : ondule un peu, s'ouvre vers le haut
    a = np.arctan2(p[:, 2] + 0.014, p[:, 0] - xc)
    p[:, 1] += 0.0030 * np.sin(2 * a + 0.6) + 0.0018 * np.sin(5 * a)
    h = 0.0040 * bruit(p * [1, 0.7, 1], 13, 11) + 0.0014 * bruit(p, 30, 12)
    p = p + n * h[:, None]
    # la jambe voisine : le côté intérieur reste à 2 mm du milieu
    p[:, 0] = np.maximum(p[:, 0], 0.0022)
    return symetrie(o, p, REVERS)


def chevilles():
    xc = float(jambe_axe(np.float32(0.28)))
    y = np.linspace(0.175, 0.300, 8)
    L = np.column_stack([np.full(8, (xc + JAMBE) / 2), y, np.full(8, -0.010)])
    P, F = tube(None, L, 0.0430, 24)
    return assemble("Chevilles", [(P, F), (P * [-1, 1, 1], F[:, ::-1])], "#e9a97c")


# ---- bottes --------------------------------------------------------------------------------------------------------------
CUIR, GOMME, LACET, LAITON, FIL_CUIR = "#9a5526", "#ece0ca", "#f0e6d2", "#c98f35", "#d9a268"


def semelle2d(x, z, marge=0.0):
    """Distance au contour de la semelle vue de dessus : talon rond, avant large et rond."""
    w = A.pchip([-0.105, -0.06, 0.0, 0.05, 0.10, 0.19], [0.066, 0.0690, 0.0700, 0.0760, 0.0810, 0.0800])
    zz = np.clip(z, -0.034, 0.108)
    r = w(zz)
    return np.hypot(x, z - zz) - (r + marge) * np.where(z > 0.108, 0.98, 1.0)


def champ_semelle(g):
    d = semelle2d(g.X, g.Z, 0.0075)
    haut = 0.0560 + 0.006 * A.lisse(0.06, 0.17, g.Z) + 0.003 * A.lisse(0.0, -0.09, g.Z)
    rond = 0.0050
    qx, qy = d + rond, np.abs(g.Y - haut / 2) - (haut / 2 - rond)
    f = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rond
    # cambrure entre talon et avant, crans du bord, filet en creux sous le haut
    voute = np.maximum(np.abs(g.Z - 0.012) - 0.020 + 0.35 * g.Y, g.Y - 0.0200)
    f = A.creuse(f.astype(A.F32), (voute * 0.94).astype(A.F32), 0.004)
    a = np.arctan2(g.X, g.Z - 0.045)
    cran = np.maximum(np.abs((a * 12 / (2 * np.pi)) % 1 - 0.5) * 0.085 - 0.0032, np.maximum(g.Y - 0.0150, -(d + 0.016)))
    f = A.creuse(f, cran.astype(A.F32), 0.0020)
    filet = np.hypot(d, g.Y - haut + 0.0105) - 0.0014
    return A.creuse(f, filet.astype(A.F32), 0.0012)


def champ_botte(g):
    x, y, z = g.X, g.Y, g.Z
    ax = np.abs(x)
    # bout rond et gonflé, cou-de-pied, talon, tige
    f = g.ellipsoide((0, 0.0750, 0.1030), (0.0790, 0.0640, 0.0800))
    cou = g.capsule((0, 0.0960, 0.0620), (0, 0.1500, 0.0020), 0.0540, 0.0600)
    f = A.union(f, cou, 0.022)
    f = A.union(f, g.ellipsoide((0, 0.0880, -0.0270), (0.0690, 0.0640, 0.0690)), 0.020)
    W = A.pchip([0.06, 0.10, 0.145, 0.19, 0.225, 0.255], [0.0640, 0.0640, 0.0605, 0.0630, 0.0655, 0.0665])
    D = A.pchip([0.06, 0.10, 0.145, 0.19, 0.225, 0.255], [0.0700, 0.0720, 0.0700, 0.0715, 0.0735, 0.0745])
    w, d = W(y), D(y)
    zc = -0.0100
    rho = np.sqrt((x / w) ** 2 + ((z - zc) / d) ** 2)
    tige = np.maximum((rho - 1) * 0.066, y - 0.2500).astype(A.F32)
    f = A.union(f, tige, 0.016)
    # creux de la tige
    trou = np.maximum((rho - 0.885) * 0.066, 0.190 - y).astype(A.F32)
    # cuir : plis de marche au cou-de-pied et à la cheville
    pl = 0.0016 * np.sin((y - 0.35 * z) * 240 + 2.0 * np.sin(x * 46)) * A.cloche(y - 0.142, 0.026) * A.cloche(z - 0.030, 0.050)
    f = f - pl
    # pièces rapportées (épaisseurs de cuir) : contrefort du talon, garants, empeigne, bande du haut
    net = 0.0016

    def piece(dm, h):
        return h * A.lisse(net, -net, dm)
    contrefort = (y - 0.1420 + 9.0 * np.maximum(z + 0.072, 0) ** 1.6).astype(A.F32)
    f = f - piece(np.maximum(contrefort, z - 0.012), 0.0028)
    bord_av = 0.0165 + 0.42 * np.maximum(0.185 - y, 0) * A.lisse(0.10, 0.20, y) * 0.35
    garant = np.maximum(np.maximum(bord_av - ax, 0.2 * (0.0 - z) + 0.002), np.maximum(0.1060 + 0.10 * ax - y, (z - 0.074)))
    garant = np.maximum(garant, -(z + 0.004))
    f = f - piece(garant, 0.0034)
    bande_h = np.maximum(0.2260 - y, np.maximum(0.030 - ax, -0.3 * z) * (z > 0))
    f = f - piece(bande_h, 0.0030)
    # fente entre les garants : la languette est dessous
    fente = np.maximum(ax - 0.0150, np.maximum(0.1120 - y, 0.012 - z)).astype(A.F32)
    f = f + piece(fente, 0.0042)
    # languette du haut qui dépasse, patte du talon
    f = A.creuse(f.astype(A.F32), trou, 0.004)
    lang = np.maximum(np.maximum(ax - 0.0260, np.abs(y - 0.2250) - 0.0330), np.abs(np.hypot(x, z + 0.010) - 0.0725 - 0.10 * np.maximum(y - 0.23, 0)) - 0.0035) - 0.002
    lang = np.where(z > 0, lang, 1).astype(A.F32)
    f = A.union(f, lang, 0.006)
    patte = np.maximum(np.maximum(ax - 0.0125, np.abs(y - 0.200) - 0.052), z + 0.04)
    f = np.where(z < -0.03, f - piece(patte, 0.0026), f)
    return np.maximum(f, 0.0520 - y).astype(A.F32)


BOTTE = dict(x=0.1000, z=-0.0040, lacet=0.24)


def pose_botte(p, s=1):
    """Du repère de la botte (droite) au personnage : pointe un peu ouverte."""
    c, sn = np.cos(BOTTE["lacet"]), np.sin(BOTTE["lacet"])
    q = np.asarray(p, float)
    return np.stack([s * (BOTTE["x"] + c * q[:, 0] + sn * q[:, 2]), q[:, 1], BOTTE["z"] - sn * q[:, 0] + c * q[:, 2]], 1)


def miroir(nom, morceaux):
    """Pose les morceaux (repère de la botte) aux deux pieds."""
    out = []
    for m in morceaux:
        c = m[2:] if len(m) > 2 else ()
        F = np.asarray(m[1])
        out.append((pose_botte(m[0], 1), F, *c))
        out.append((pose_botte(m[0], -1), F[:, ::-1], *c))
    return assemble(nom, out, "#ffffff")


def brut(o):
    F = np.array([list(q.vertices) for q in o.data.polygons])
    return A.vers_jeu(A.sommets(o.data)).astype(float), F


def bottes():
    g = A.Grille((-0.10, -0.004, -0.115), (0.10, 0.272, 0.205), 0.0016)
    h = g.maille(champ_botte(g), "Tmp", 2)
    tige = brut(h)
    sup = Support(h)
    s = g.maille(champ_semelle(g), "Tmp2", 2)
    sem = brut(s)
    col = np.tile(A.hexa(CUIR), (len(tige[0]), 1))
    q = tige[0]
    dedans = (np.hypot(q[:, 0] / 0.0605, (q[:, 2] + 0.010) / 0.0680) < 1) & (q[:, 1] > 0.185)
    col[dedans] = A.hexa("#4a2c1c")
    miroir("Bottes", [(*tige, CUIR)])
    A.peint(bpy.data.objects["Bottes"], np.concatenate([col, col]))
    miroir("Semelles", [(*sem, GOMME)])
    # œillets : deux rangs, laiton
    oeil, lac, fil = [], [], []
    Y = (0.1270, 0.1480, 0.1690, 0.1960, 0.2200)
    trous = {}
    for i, y in enumerate(Y):
        for c in (-1, 1):
            x = c * (0.0250 + 0.0035 * A.lisse(0.18, 0.12, y))
            P, N = sup.rayon([(x, y, 0.4)], (0, 0, -1))
            P, N = P[0], N[0]
            trous[i, c] = (P, N)
            t1 = np.cross(N, [0, 1, 0])
            t1 /= np.linalg.norm(t1)
            t2 = np.cross(N, t1)
            a = np.linspace(0, 2 * np.pi, 12, endpoint=False)
            oeil.append((*tube(None, P + N * 0.0006 + 0.0042 * (np.cos(a)[:, None] * t1 + np.sin(a)[:, None] * t2), 0.0016, 6, ferme=True), LAITON))
    R = 0.0027

    def passe(a, b, haut=0.005, mi=None):
        (p, n), (q, m) = a, b
        c = (p + q) / 2 + (n + m) / np.linalg.norm(n + m) * haut
        return courbe([p - n * 0.003, p + n * 0.0035 + (q - p) * 0.06, c if mi is None else mi, q + m * 0.0035 + (p - q) * 0.06, q - m * 0.003], 18)
    lac.append((*tube(None, passe(trous[0, -1], trous[0, 1], 0.0045), R, 7), LACET))
    for i in (0, 1):
        lac.append((*tube(None, passe(trous[i, -1], trous[i + 1, 1], 0.0045 + 0.002 * i), R, 7), LACET))
        lac.append((*tube(None, passe(trous[i, 1], trous[i + 1, -1], 0.0090 + 0.002 * i), R, 7), LACET))
    # nœud à deux boucles au troisième rang
    c = (trous[2, -1][0] + trous[2, 1][0]) / 2
    n = trous[2, -1][1] + trous[2, 1][1]
    n /= np.linalg.norm(n)
    c = c + n * 0.0130
    b = np.array([0, 1.0, 0]) - n[1] * n
    b /= np.linalg.norm(b)
    for k in (-1, 1):
        e = np.array([k, 0, 0.0])
        lac.append((*tube(None, courbe([trous[2, k][0] - trous[2, k][1] * 0.003, trous[2, k][0] + trous[2, k][1] * 0.005, c], 10), R, 7), LACET))
        boucle = [c, c + e * 0.016 + b * 0.0075 + n * 0.005, c + e * 0.036 + b * 0.002 + n * 0.003, c + e * 0.043 - b * 0.012 - n * 0.003,
                  c + e * 0.033 - b * 0.016 - n * 0.002, c + e * 0.015 - b * 0.005 + n * 0.003, c]
        lac.append((*tube(None, courbe(boucle, 34), R, 7), LACET))
        bout = [c, c + e * 0.010 - b * 0.012 + n * 0.005, c + e * 0.019 - b * 0.030 + n * 0.004, c + e * 0.029 - b * 0.043 - n * 0.002]
        lac.append((*tube(None, courbe(bout, 16), R * 0.95, 7), LACET))
    a = np.linspace(-1, 1, 8)[:, None]
    lac.append((*tube(None, c + n * 0.002 + a * 0.0052 * b, 0.0056, 10), LACET))
    miroir("Oeillets", oeil)
    miroir("Lacets", lac)
    # coutures du cuir
    for k in (-1, 1):
        L = [(k * x, y) for x, y in ((0.0215, 0.236), (0.0215, 0.190), (0.0240, 0.150), (0.0270, 0.122))]
        fil += points(sup, ligne(*L), 0.0, 0.0066, 0.0042, 0.0008)
        z = np.linspace(-0.066, 0.004, 40)
        yb = 0.1390 - 9.0 * np.maximum(z + 0.072, 0) ** 1.6
        fil += points(sup, np.column_stack([np.full(40, k * 0.2), yb, z]), 0.0, 0.0066, 0.0042, 0.0008, proj="proche")
        an = np.linspace(0.55, np.pi, 50)
        fil += points(sup, np.column_stack([k * 0.0695 * np.sin(an), np.full(50, 0.2295), -0.010 + 0.0780 * np.cos(an)]), 0.0, 0.0066, 0.0042, 0.0008, proj="proche")
    miroir("FilCuir", [(*f, FIL_CUIR) for f in fil])
    for n_ in ("Tmp", "Tmp2"):
        A.retire(n_)


# ---- bavette, bretelles, ceinture, poches -------------------------------------------------------------------------------
JEAN, FIL = "#3361ac", "#cf8d4a"


def tourne_bouton(P, N, prof, n=20, couleur=LAITON):
    """Solide tourné autour de la normale : prof = [(rayon, hauteur), …]."""
    t1 = np.cross(N, [0, 1, 0])
    t1 /= np.linalg.norm(t1)
    t2 = np.cross(N, t1)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = np.concatenate([P + N * h + r * (np.cos(a)[:, None] * t1 + np.sin(a)[:, None] * t2) for r, h in prof])
    return V, grille_faces(n, len(prof), True), couleur


BOUTON = [(0.0168, -0.001), (0.0172, 0.0022), (0.0160, 0.0040), (0.0138, 0.0044), (0.0126, 0.0036), (0.0108, 0.0038), (0.0100, 0.0070), (0.0085, 0.0088), (0.0050, 0.0097), (0.0003, 0.0100)]
RIVET = [(0.0052, -0.0005), (0.0053, 0.0012), (0.0044, 0.0024), (0.0024, 0.0031), (0.0002, 0.0033)]


def salopette():
    """Bavette, dos, bretelles, poches, passants et toutes les coutures du jean."""
    T, Pn = bpy.data.objects["Torse"], bpy.data.objects["Pantalon"]
    # support lisse de la bavette : le torse sans ses plis, un peu plus large
    g = A.Grille((-0.20, 0.73, -0.12), (0.20, 1.04, 0.12), 0.0035)
    f = champ_torse(g, -0.0022)
    gros = Support(g.maille(f, "TmpT", 4))
    jean = Support(Pn)
    toile, fil, laiton = [], [], []

    def demi(y):
        return 0.0865 - 0.0025 * (y - 0.79) / 0.15
    Y0, Y1 = 0.7780, 0.9430
    toile.append((*plaque(gros, lambda u, v: ((2 * u - 1) * demi(Y0 + v * (Y1 - Y0)), Y0 + v * (Y1 - Y0)), 26, 26, 0.0052, 0.0035), JEAN))
    bav = assemble("TmpB", toile[-1:], JEAN)
    sb = Support(bav)
    e = 0.0060
    fil += points(sb, ligne((-demi(0.8) + e, 0.806), (-demi(0.87) + e, 0.87), (-demi(0.93) + e, Y1 - e)))
    fil += points(sb, ligne((demi(0.8) - e, 0.806), (demi(0.87) - e, 0.87), (demi(0.93) - e, Y1 - e)))
    fil += points(sb, ligne((-demi(0.93) + e, Y1 - e), (0, Y1 - e), (demi(0.93) - e, Y1 - e)))
    fil += points(sb, ligne((0, Y1 - e), (0, 0.904), n=20))
    fil += points(sb, ligne((0, 0.818), (0, 0.806), n=10))
    # poche de la bavette : pointe en bas, rabat en V
    def poche(u, v):
        x = (2 * u - 1) * 0.0455
        bas = 0.8190 + 0.0115 * abs(2 * u - 1) ** 1.4
        return x, bas + v * (0.8960 - bas)
    def rabat(u, v):
        x = (2 * u - 1) * 0.0475
        bas = 0.8720 + 0.0130 * abs(2 * u - 1)
        return x, bas + v * (0.9000 - bas)
    toile.append((*plaque(sb, poche, 18, 16, 0.0034, 0.0022), JEAN))
    sp = Support(assemble("TmpP", toile[-1:], JEAN))
    toile.append((*plaque(sb, rabat, 20, 10, 0.0066, 0.0030, rentre=0.0004), JEAN))
    sr = Support(assemble("TmpR", toile[-1:], JEAN))
    fil += points(sp, ligne((-0.0405, 0.880), (-0.0405, 0.850), (-0.0405, 0.8345)), pas=0.007, trait=0.0045)
    fil += points(sp, ligne((0.0405, 0.880), (0.0405, 0.850), (0.0405, 0.8345)), pas=0.007, trait=0.0045)
    for k in (-1, 1):
        fil += points(sp, np.column_stack([k * np.linspace(0.0405, 0.0, 20), np.linspace(0.8330, 0.8245, 20)]), pas=0.007, trait=0.0045)
        fil += points(sr, np.column_stack([k * np.linspace(0.0430, 0.0, 20), np.linspace(0.8890, 0.8765, 20)]), pas=0.007, trait=0.0045)
    P, N = sr.rayon([(0, 0.8835, 0.4)], (0, 0, -1))
    laiton.append(tourne_bouton(P[0], N[0], RIVET, 12))
    # dos : trapèze
    def dd(y):
        return 0.0830 - 0.0340 * A.lisse(0.79, 0.925, y)
    YD = 0.9200
    toile.append((*plaque(gros, lambda u, v: ((2 * u - 1) * dd(Y0 + v * (YD - Y0)), Y0 + v * (YD - Y0)), 24, 24, 0.0050, 0.0035, dos=True), JEAN))
    sd = Support(assemble("TmpD", toile[-1:], JEAN))
    yy = np.linspace(0.806, YD - e, 40)
    for k in (-1, 1):
        fil += points(sd, np.column_stack([k * (dd(yy) - e), yy]), dos=True)
        fil += points(sd, np.column_stack([k * np.linspace(0.040, 0.0, 30), np.linspace(0.908, 0.868, 30)]), dos=True)
    fil += points(sd, ligne((-0.044, YD - e), (0, YD - e), (0.044, YD - e)), dos=True)
    fil += points(sd, ligne((0, YD - e), (0, 0.806)), dos=True)
    # bretelles : du bouton de devant, par-dessus l'épaule, au haut du dos
    sep = Support(bpy.data.objects["TmpT"])
    for k in (-1, 1):
        axe = courbe([(k * 0.0700, 0.9370, 0.10), (k * 0.0790, 0.9640, 0.085), (k * 0.0880, 0.9880, 0.045), (k * 0.0900, 0.9950, 0.0), (k * 0.0840, 0.9850, -0.050),
                      (k * 0.0640, 0.9480, -0.084), (k * 0.0385, 0.9020, -0.10)], 60)
        axe, nx = sep.proche(axe)
        axe = courbe(axe[::4], 60)
        _, nx = sep.proche(axe)
        # le bout passe par-dessus le haut du dos de la salopette
        axe = axe + nx * (0.0042 * A.lisse(0.925, 0.915, axe[:, 1]) * (axe[:, 2] < 0))[:, None]
        t = np.gradient(axe, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        cote = np.cross(t, nx)
        cote /= np.linalg.norm(cote, axis=1)[:, None]
        prof = [(-0.0176, -0.0015), (-0.0178, 0.0020), (-0.0165, 0.0046), (-0.0120, 0.0052), (0, 0.0052), (0.0120, 0.0052), (0.0165, 0.0046), (0.0178, 0.0020), (0.0176, -0.0015)]
        i = np.arange(60)
        if LEGER:
            prof = [prof[j] for j in (0, 1, 2, 4, 6, 7, 8)]
            i = np.linspace(0, 59, 22).round().astype(int)
        G = np.stack([axe[i] + cote[i] * a + nx[i] * (b + 0.0010) for a, b in prof], 1).reshape(-1, 3)
        toile.append((G, oriente(G, grille_faces(len(prof), len(i)), np.repeat(nx[i], len(prof), 0)), JEAN))
        for a in (-0.0118, 0.0118):
            L = axe + cote * a + nx * 0.0062
            sg = Support(assemble("TmpS", toile[-1:], JEAN))
            fil += points(sg, L[4:-3], proj="proche")
        # bouton de salopette et boucle de métal au-dessus
        P, N = sb.rayon([(k * 0.0700, 0.9300, 0.4)], (0, 0, -1))
        laiton.append(tourne_bouton(P[0] + N[0] * 0.0005, N[0], BOUTON, 24))
        m = axe[5] + nx[5] * 0.0075
        w, hh = 0.0215, 0.0105
        an = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        sq = np.sign(np.cos(an)) * np.abs(np.cos(an)) ** 0.45, np.sign(np.sin(an)) * np.abs(np.sin(an)) ** 0.45
        laiton.append((*tube(None, m + w * sq[0][:, None] * cote[5] + hh * sq[1][:, None] * t[5], 0.0022, 7, ferme=True), LAITON))
        P, N = sd.rayon([(k * 0.0400, 0.9090, -0.4)], (0, 0, 1))
        laiton.append(tourne_bouton(P[0], N[0], RIVET, 12))
    # pantalon : braguette, poches de devant en arrondi, empiècement, plis piqués des jambes, poches du dos
    ht = 0.0002
    fil += points(jean, ligne((0.0, 0.757), (0.0, 0.700), (0.0, 0.632)), ht)
    fil += points(jean, ligne((0.0220, 0.757), (0.0225, 0.712), (0.0190, 0.680), (0.0, 0.6640)), ht)
    for k in (-1, 1):
        fil += points(jean, ligne((k * 0.0850, 0.752), (k * 0.0960, 0.728), (k * 0.1160, 0.708), (k * 0.1400, 0.699)), ht)
        fil += points(jean, ligne((k * 0.1060, 0.712), (k * 0.0820, 0.686), (k * 0.0480, 0.669), (k * 0.0040, 0.664)), ht)
        fil += points(jean, ligne((k * 0.0820, 0.672), (k * 0.0860, 0.560), (k * 0.0930, 0.440), (k * 0.1000, 0.345), n=120), ht)
        fil += points(jean, ligne((k * 0.0860, 0.600), (k * 0.0930, 0.470), (k * 0.1000, 0.345), n=120), ht, dos=True)
        for dz in (-0.0045, 0.0045):
            y = np.linspace(0.745, 0.345, 140)
            fil += points(jean, np.column_stack([np.full(140, k * 0.40), y, dz - 0.004 - 0.010 * A.lisse(0.60, 0.36, y)]), ht, sens=(-k, 0, 0))
        def pd(u, v, k=k):
            x = (2 * u - 1) * 0.0400
            bas = 0.6370 + 0.0130 * abs(2 * u - 1)
            return k * 0.0730 + x, bas + v * (0.7180 - bas)
        toile.append((*plaque(jean, pd, 18, 18, 0.0030, 0.0022, dos=True), JEAN))
        sq2 = Support(assemble("TmpQ", toile[-1:], JEAN))
        c = k * 0.0730
        fil += points(sq2, np.array([(c - 0.0355, y) for y in np.linspace(0.713, 0.653, 20)]), dos=True)
        fil += points(sq2, np.array([(c + 0.0355, y) for y in np.linspace(0.713, 0.653, 20)]), dos=True)
        for j in (-1, 1):
            fil += points(sq2, np.column_stack([c + j * np.linspace(0.0345, 0.0, 16), np.linspace(0.6515, 0.6415, 16)]), dos=True)
        fil += points(sq2, np.array([(c + x, 0.7125) for x in np.linspace(-0.034, 0.034, 20)]), dos=True)
    fil += points(jean, ligne((-0.130, 0.746), (-0.06, 0.735), (0, 0.730), (0.06, 0.735), (0.130, 0.746)), ht, dos=True)
    fil += points(jean, ligne((0, 0.730), (0, 0.640)), ht, dos=True)
    assemble("Salopette", toile, JEAN)
    assemble("FilJean", [(*f_, FIL) for f_ in fil], FIL)
    assemble("Boutons", laiton, LAITON)
    for n in ("TmpT", "TmpB", "TmpP", "TmpR", "TmpD", "TmpS", "TmpQ"):
        A.retire(n)


ROUGE_C, PASSANT, ORANGE = "#b5322a", "#8f5426", "#c9552f"


def ceinture():
    """Ceinture de cuir rouge, boucle et passants rivetés devant ; passants de jean derrière."""
    n = 120
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)

    def tour_(y, e):
        # section du bassin, élargie de e
        w = np.interp(y, TORSE[:, 0], np.maximum(np.interp(TORSE[:, 0], BASSIN[:, 0], BASSIN[:, 1]), 0.128)) + e
        d = 0.0995 + e
        q = 2 / 2.2
        return np.stack([w * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** q, np.full(n, y), d * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** q], 1)
    yb, yh = 0.7600, 0.8030
    prof = [(yb + 0.001, -0.004), (yb, 0.0030), (yb + 0.0022, 0.0062), (yb + 0.0060, 0.0068), (yb + 0.0075, 0.0060), ((yb + yh) / 2, 0.0066), (yh - 0.0075, 0.0060), (yh - 0.0060, 0.0068), (yh - 0.0022, 0.0062), (yh, 0.0030), (yh - 0.001, -0.004)]
    V = np.concatenate([tour_(y, e) for y, e in prof])
    cuir = [(V, grille_faces(n, len(prof), True), ROUGE_C)]
    sc = Support(assemble("TmpC", cuir, ROUGE_C))
    # les passants sont plus hauts que la ceinture : ils se posent sur son prolongement droit
    haute = [(y, 0.0062) for y in (0.7350, 0.7600, 0.7820, 0.8030, 0.8250)]
    sh = Support(assemble("TmpH", [(np.concatenate([tour_(0.782, e) * [1, 0, 1] + [0, y, 0] for y, e in haute]), grille_faces(n, len(haute), True), ROUGE_C)], ROUGE_C))
    passants, metal, toile, fil = [], [], [], []
    for k in (-1, 1):
        x = k * 0.0800
        passants.append((*plaque(sh, lambda u, v, x=x: (x + (2 * u - 1) * 0.0130, 0.7520 + v * 0.0590), 12, 16, 0.0050, 0.0030), PASSANT))
        P, N = sc.rayon([(x, 0.7830, 0.4)], (0, 0, -1))
        metal.append(tourne_bouton(P[0] + N[0] * 0.0045, N[0], [(r * 2.0, h * 1.5) for r, h in RIVET], 18, ORANGE))
        toile.append((*plaque(Support(bpy.data.objects["Pantalon"]), lambda u, v, x=x: (x + (2 * u - 1) * 0.0115, 0.7380 + v * 0.0250), 10, 10, 0.0050, 0.0025), JEAN))
        toile.append((*plaque(sh, lambda u, v, x=x: (x + (2 * u - 1) * 0.0095, 0.7530 + v * 0.0570), 10, 14, 0.0042, 0.0025, dos=True), JEAN))
        fil += points(sc, ligne((k * 0.028, yh - 0.0055), (k * 0.064, yh - 0.0055), n=30), 0.0002)
        fil += points(sc, ligne((k * 0.028, yb + 0.0055), (k * 0.064, yb + 0.0055), n=30), 0.0002)
    toile.append((*plaque(sh, lambda u, v: ((2 * u - 1) * 0.0105, 0.7530 + v * 0.0590), 10, 14, 0.0045, 0.0025, dos=True), JEAN))
    # boucle carrée aux coins ronds, ardillon
    an = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    sg = lambda t: np.sign(t) * np.abs(t) ** 0.35
    X, Y = 0.0045 + 0.0215 * sg(np.cos(an)), 0.7815 + 0.0225 * sg(np.sin(an))
    P, N = sc.rayon(np.column_stack([X, Y, np.full(40, 0.4)]), (0, 0, -1))
    z = P[:, 2].max() + 0.0035
    metal.append((*tube(None, np.column_stack([X, Y, np.full(40, z)]), 0.0029, 8, ferme=True), LAITON))
    metal.append((*tube(None, courbe([(-0.0165, 0.7815, z + 0.001), (-0.008, 0.7815, z + 0.0035), (0.004, 0.7815, z + 0.0012)], 10), 0.0022, 7), LAITON))
    # derrière, la ceinture est de jean, à empiècements de cuir clair entre les passants
    for x0, x1 in ((0.014, 0.066), (0.092, 0.116)):
        for k in (-1, 1):
            passants.append((*plaque(sc, lambda u, v, k=k, a=x0, b=x1: (k * (a + u * (b - a)), 0.7690 + v * 0.0250), 12, 10, 0.0022, 0.0020, dos=True), "#b9742f"))
        for k in (-1, 1):
            for yy in (0.7655, 0.7975):
                fil += points(sc, np.column_stack([k * np.linspace(x0, x1, 16), np.full(16, yy)]), 0.0002, dos=True)
    o = assemble("Ceinture", cuir, ROUGE_C)
    q = A.vers_jeu(A.sommets(o.data))
    k = A.lisse(-0.018, -0.022, q[:, 2])[:, None]
    A.peint(o, A.hexa(ROUGE_C) * (1 - k) + A.hexa(JEAN) * k)
    assemble("Passants", passants, PASSANT)
    assemble("PassantsJean", toile, JEAN)
    assemble("BoucleCeinture", metal, LAITON)
    assemble("FilCeinture", [(*f, "#e0873f") for f in fil], FIL)
    A.retire("TmpC")
    A.retire("TmpH")


# ---- écharpe --------------------------------------------------------------------------------------------------------------
VERT, BAGUE_C = "#4f9c82", "#8d4f25"
BAGUE = np.array([0.1120, 1.0180, -0.0300])


def boudin(c, d, er, ev, pli, nu, nv, V):
    P = c + d * ((er + pli) * np.cos(V))[:, None] + np.array([[0, 1, 0]]) * ((ev + pli) * np.sin(V))[:, None]
    F = grille_faces(nu, nv, True)
    u = np.arange(nu)
    m = (nv - 1) * nu
    return P, np.concatenate([F, np.stack([m + u, m + (u + 1) % nu, (u + 1) % nu, u], -1)])


def echarpe():
    """Deux tours de laine autour du cou, creusés de plis en long qui s'enroulent, serrés vers la bague de cuir."""
    nu, nv = 180, 56
    U, V = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(0, 2 * np.pi, nv, endpoint=False))
    U, V = U.ravel(), V.ravel()
    out = []
    ub = np.arctan2(BAGUE[0], BAGUE[2])  # angle de la bague
    du = np.abs((U - ub + np.pi) % (2 * np.pi) - np.pi)
    serre = 1 - 0.30 * A.cloche(du, 0.42)
    for rx, rz, y, er, ev, pen, ph, tors in (
        (0.0765, 0.0735, 1.0305, 0.0290, 0.0315, 0.012, 0.3, 1), (0.0850, 0.0810, 0.9925, 0.0305, 0.0300, 0.004, 1.9, -1)):
        yy = y - pen * np.cos(U) + 0.005 * np.sin(U + ph)
        yy = yy + (BAGUE[1] - yy) * 0.55 * A.cloche(du, 0.40)
        c = np.stack([rx * np.sin(U), yy, rz * np.cos(U) - 0.004], 1)
        d = np.stack([np.sin(U) / rx, 0 * U, np.cos(U) / rz], 1)
        d /= np.linalg.norm(d, axis=1)[:, None]
        w = V + 0.9 * tors * np.sin(U + ph) + 0.4 * np.sin(2 * U + ph * 2)
        creux = lambda a, e: -np.exp(-((np.abs((a / (2 * np.pi)) % 1 - 0.5) * 2 * np.pi) / e) ** 2)
        fort = 0.55 + 0.45 * np.sin(U * 2 + ph * 3)
        pli = 0.0100 * creux(w + ph, 0.30) * fort + 0.0060 * creux(w * 1 + 2.1 + 0.8 * np.sin(U * 1 + 1.0), 0.22) + 0.0050 * creux(w + 4.2 - 0.6 * np.sin(2 * U), 0.20) * (1.1 - fort)
        q = np.stack([np.cos(U) * 1.3, np.sin(U) * 1.3, 0.35 * np.cos(V)], 1)
        pli = pli + 0.0028 * bruit(q, 0.5, int(ph * 10)) + 0.0010 * bruit(q * [1, 1, 3], 1.6, 4)
        out.append((*boudin(c, d, er * serre, ev * serre, pli, nu, nv, V), VERT))
    assemble("Echarpe", out, VERT)
    # bague : deux lanières de cuir serrées autour des deux tours, rivet
    ax = np.array([np.cos(ub), 0, -np.sin(ub)])
    cen = np.array([0.0835 * np.sin(ub), BAGUE[1] - 0.004, 0.0790 * np.cos(ub) - 0.004])
    deh = np.array([np.sin(ub), 0, np.cos(ub)])
    an = np.linspace(0, 2 * np.pi, 44, endpoint=False)
    cuir = []
    for dec, inc, e in ((-0.0072, 0.10, 0.0), (0.0072, -0.12, 0.0012)):
        prof = [(-0.0078, -0.004), (-0.0080, 0.0022), (-0.0060, 0.0048), (0.0, 0.0058), (0.0060, 0.0048), (0.0080, 0.0022), (0.0078, -0.004)]
        G = []
        for l, h in prof:
            R_ = np.stack([np.cos(an) * (0.0225 + e + h), np.sin(an) * (0.0385 + e + h)], 1)
            G.append(cen + deh * R_[:, :1] + np.array([[0, 1, 0]]) * R_[:, 1:] + ax * (dec + l + inc * np.sin(an) * 0.05)[:, None])
        cuir.append((np.concatenate(G), grille_faces(len(an), len(prof), True), BAGUE_C))
    assemble("Bague", cuir, BAGUE_C)


def pans():
    """Pans de l'écharpe au vent, pour les images de contrôle (en jeu : entities/character/echarpeTissu.js)."""
    out = []
    ub = np.arctan2(BAGUE[0], BAGUE[2])
    dep = np.array([0.0900 * np.sin(ub), BAGUE[1], 0.0860 * np.cos(ub) - 0.010])
    for dirs, L, w, g in (((0.62, -0.10, -0.78), 0.245, 0.064, 1), ((0.40, -0.42, -0.81), 0.225, 0.056, 2)):
        d = np.array(dirs) / np.linalg.norm(dirs)
        nu, nv = 61, 60
        S_, T_ = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv))
        S_, T_ = S_.ravel(), T_.ravel()
        cote = np.array([0.25, 0.96, 0.1]) if g == 1 else np.array([0.75, 0.45, 0.45])
        cote = cote - (cote @ d) * d
        cote /= np.linalg.norm(cote)
        n = np.cross(d, cote)
        larg = w * (0.30 + 0.70 * A.lisse(0, 0.65, T_))
        plis = 0.0120 * np.cos(S_ * 8.5 + 0.8 * np.sin(T_ * 3) + g) * (1 - 0.55 * T_) + 0.014 * np.sin(T_ * 5 + S_ + g) * T_
        P = dep + d * (T_ * L)[:, None] + cote * (S_ * larg)[:, None] + n * plis[:, None] + np.array([[0, -1, 0]]) * (0.090 * T_ ** 2)[:, None]
        F = grille_faces(nu, nv)
        haut, bas = P + n * 0.0016, P - n * 0.0016
        k = nu * nv
        bords = [np.arange(nu), (nv - 1) * nu + np.arange(nu), np.arange(nv) * nu, np.arange(nv) * nu + nu - 1]
        B_ = np.concatenate([np.stack([b[:-1], b[1:], b[1:] + k, b[:-1] + k], -1) for b in bords])
        out.append((np.concatenate([haut, bas]), np.concatenate([F, F[:, ::-1] + k, B_]), VERT))
        fin = P[(nv - 1) * nu:]
        av = P[(nv - 2) * nu:(nv - 1) * nu]
        rg = np.random.default_rng(g)
        for j in np.linspace(0, nu - 1, 22).astype(int):
            t = (fin[j] - av[j]) / np.linalg.norm(fin[j] - av[j])
            e = rg.normal(size=3) * 0.004
            l = 0.022 + 0.008 * rg.random()
            out.append((*tube(None, courbe([fin[j] - t * 0.002, fin[j] + t * l * 0.5 + e, fin[j] + t * l + e * 1.6 - [0, 0.003, 0]], 6), [0.0020, 0.0021, 0.0019, 0.0017, 0.0015, 0.0010], 5), VERT))
    assemble("Pans", out, VERT)


def bras(angle):
    """Écarte les bras (rad) pour les images de contrôle ; 0 : pose de liaison du jeu."""
    for n in ("Manches", "Poignets", "Mains"):
        o = bpy.data.objects[n]
        base = o.data.attributes.get("repos")
        if not base:
            base = o.data.attributes.new("repos", "FLOAT_VECTOR", "POINT")
            base.data.foreach_set("vector", A.sommets(o.data).ravel())
        p = np.empty(len(o.data.vertices) * 3, A.F32)
        base.data.foreach_get("vector", p)
        p = A.vers_jeu(p.reshape(-1, 3))
        s = np.sign(p[:, 0])
        x, y = np.abs(p[:, 0]) - EPAULE[0], p[:, 1] - EPAULE[1]
        a = angle * A.lisse(0.035, -0.045, y)
        p[:, 0] = s * (EPAULE[0] + np.cos(a) * x - np.sin(a) * y)
        p[:, 1] = EPAULE[1] + np.sin(a) * x + np.cos(a) * y
        A.pose_sommets(o.data, A.vers_blender(p))


def micro(nom, rugosite, echelle, force, distorsion=1.5, **k):
    """Matière de contrôle avec un grain (le jeu a ses propres motifs, shaders/materials.js)."""
    import rendu as R
    m = R.matiere(nom, rugosite, **k)
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    no = nt.nodes.get("Grain") or nt.nodes.new("ShaderNodeTexNoise")
    no.name = "Grain"
    co = nt.nodes.get("Coo") or nt.nodes.new("ShaderNodeTexCoord")
    co.name = "Coo"
    bu = nt.nodes.get("Relief") or nt.nodes.new("ShaderNodeBump")
    bu.name = "Relief"
    nt.links.new(co.outputs["Object"], no.inputs["Vector"])
    no.inputs["Scale"].default_value = echelle
    no.inputs["Detail"].default_value = 3
    no.inputs["Distortion"].default_value = distorsion
    bu.inputs["Strength"].default_value = force
    bu.inputs["Distance"].default_value = 0.002
    nt.links.new(no.outputs[0], bu.inputs["Height"])
    nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])
    return m


def matieres():
    import rendu as R
    jean = micro("Jean", 0.85, 160, 0.55, 2.5)
    tricot = micro("Tricot", 0.95, 190, 0.6, 1.0)
    laine = micro("Laine", 0.95, 130, 0.6, 3.0)
    cuir = micro("Cuir", 0.42, 90, 0.16, 2.0)
    T = {"Peau": R.matiere("Peau", 0.45, 0.25), "Laiton": R.matiere("Laiton", 0.28, 0, 1.0), "Gomme": micro("Gomme", 0.7, 60, 0.1), "Fil": R.matiere("Fil", 0.8)}
    for noms, m in (("Tete Mains Chevilles", T["Peau"]), ("Torse Manches Poignets", tricot), ("Pantalon Revers Salopette PassantsJean", jean),
                    ("Echarpe Pans", laine), ("Bottes Ceinture Passants Bague", cuir), ("Semelles", T["Gomme"]), ("Lacets FilCuir FilJean FilCeinture", T["Fil"]),
                    ("Oeillets Boutons BoucleCeinture", T["Laiton"])):
        for n in noms.split():
            o = bpy.data.objects.get(n)
            if o:
                R.donne(o, m)
