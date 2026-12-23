"""Outils communs du catalogue de matières (22/12/2026) : un petit langage de nœuds Blender, la cuisson à plat et
l'aperçu. Chaque matière du dossier catalogue/ s'en sert ; aucune photo.
Tout est sans raccord : u et v (0 à 1 sur la tuile) sont enroulés sur un tore à quatre dimensions, où le bruit n'a
pas de bord. Une matière rend une hauteur (mm), une couleur et une rugosité ; le verre rend en plus un masque.
"""
import math
import os

import bpy
import numpy as np

PX = 1024


def lin(h):
    """#rrggbb -> valeurs telles quelles (le jeu calcule sans gestion des couleurs)"""
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,)


class Noeuds:
    """petit langage : chaque méthode pose un nœud et rend sa sortie"""

    def __init__(s, nt):
        s.nt = nt
        co = nt.nodes.new("ShaderNodeTexCoord")
        x = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(co.outputs["Object"], x.inputs[0])
        s.u, s.v = x.outputs[0], x.outputs[1]
        s.graine = 0.0

    def _lie(s, prise, val):
        if hasattr(val, "links") or hasattr(val, "is_linked"):
            s.nt.links.new(val, prise)
        else:
            prise.default_value = val

    def m(s, op, a, b=0.0, c=0.0, borne=False):
        n = s.nt.nodes.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = borne
        s._lie(n.inputs[0], a)
        s._lie(n.inputs[1], b)
        if op in ("MULTIPLY_ADD", "SMOOTH_MIN", "SMOOTH_MAX", "WRAP"):
            s._lie(n.inputs[2], c)
        return n.outputs[0]

    def plus(s, *a):
        r = a[0]
        for b in a[1:]:
            r = s.m("ADD", r, b)
        return r

    def fois(s, *a):
        r = a[0]
        for b in a[1:]:
            r = s.m("MULTIPLY", r, b)
        return r

    def pas(s, x, a, b):
        """0 sous a, 1 au-dessus de b, adouci (a > b : sens inverse)"""
        inv = a > b
        n = s.nt.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        s._lie(n.inputs[0], x)
        n.inputs[1].default_value, n.inputs[2].default_value = (b, a) if inv else (a, b)
        n.inputs[3].default_value, n.inputs[4].default_value = (1, 0) if inv else (0, 1)
        return n.outputs[0]

    def tore(s, su, sv, u=None, v=None):
        """(vecteur, w) : su et sv cellules de bruit par tuile"""
        s.graine += 7.31
        g = s.graine
        out = []
        for c, k in ((u if u is not None else s.u, su), (v if v is not None else s.v, sv)):
            a = s.m("MULTIPLY", c, 2 * math.pi)
            for f in ("COSINE", "SINE"):
                out.append(s.m("MULTIPLY_ADD", s.m(f, a), k / (2 * math.pi), g + len(out) * 3.7))
        x = s.nt.nodes.new("ShaderNodeCombineXYZ")
        for i in range(3):
            s.nt.links.new(out[i], x.inputs[i])
        return x.outputs[0], out[3]

    def bruit(s, su, sv=None, detail=4.0, rude=0.55, u=None, v=None, tors=0.0):
        """bruit fractal de 0 à 1 (moyenne 0,5)"""
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "4D"
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rude
        n.inputs["Distortion"].default_value = tors
        return n.outputs[0]

    def cellules(s, su, sv=None, mode="F1", u=None, v=None, sortie="Distance", lisse=0.3):
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexVoronoi")
        n.voronoi_dimensions = "4D"
        n.feature = mode
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        if mode == "SMOOTH_F1":
            n.inputs["Smoothness"].default_value = lisse
        return n.outputs[sortie]

    def facettes(s, su, sv=None, u=None, v=None, lisse=0.16):
        """cassures planes : chaque cellule est un plan penché au hasard (environ −0,5 à 0,5), arêtes adoucies"""
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexVoronoi")
        n.voronoi_dimensions = "4D"
        n.feature = "SMOOTH_F1"
        n.inputs["Smoothness"].default_value = lisse
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        vm = []
        for op in ("SUBTRACT", "SUBTRACT", "DOT_PRODUCT"):
            k = s.nt.nodes.new("ShaderNodeVectorMath")
            k.operation = op
            vm.append(k)
        s.nt.links.new(p, vm[0].inputs[0])
        s.nt.links.new(n.outputs["Position"], vm[0].inputs[1])
        s.nt.links.new(n.outputs["Color"], vm[1].inputs[0])
        vm[1].inputs[1].default_value = (0.5, 0.5, 0.5)
        s.nt.links.new(vm[0].outputs[0], vm[2].inputs[0])
        s.nt.links.new(vm[1].outputs[0], vm[2].inputs[1])
        x = s.nt.nodes.new("ShaderNodeSeparateXYZ")
        s.nt.links.new(n.outputs["Color"], x.inputs[0])
        # la pente, et un palier propre à la cellule
        return s.plus(s.fois(vm[2].outputs["Value"], 1.3), s.fois(s.m("SUBTRACT", x.outputs[0], 0.5), 0.35))

    def gauchi(s, k, su, detail=3.0):
        """(u, v) déplacés d'au plus k tuile par un bruit : les motifs ne sont plus droits"""
        du = s.m("MULTIPLY_ADD", s.m("SUBTRACT", s.bruit(su, detail=detail), 0.5), 2 * k, s.u)
        dv = s.m("MULTIPLY_ADD", s.m("SUBTRACT", s.bruit(su, detail=detail), 0.5), 2 * k, s.v)
        return du, dv

    def mele(s, f, a, b, mode="MIX"):
        n = s.nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = mode
        s._lie(n.inputs[0], f)
        s._lie(n.inputs[6], lin(a) if isinstance(a, str) else a)
        s._lie(n.inputs[7], lin(b) if isinstance(b, str) else b)
        return n.outputs[2]

    def canal(s, prise, i):
        """une voie (0 à 2) d'une couleur ou d'un vecteur"""
        x = s.nt.nodes.new("ShaderNodeSeparateXYZ")
        s.nt.links.new(prise, x.inputs[0])
        return x.outputs[i]

    def hasard(s, a, b, i=0):
        """tirage de 0 à 1 par couple (a, b) ; i : tirages indépendants"""
        x = s.nt.nodes.new("ShaderNodeCombineXYZ")
        s._lie(x.inputs[0], a)
        s._lie(x.inputs[1], b)
        x.inputs[2].default_value = 0.37 + 1.7 * i
        w = s.nt.nodes.new("ShaderNodeTexWhiteNoise")
        w.noise_dimensions = "3D"
        s.nt.links.new(x.outputs[0], w.inputs["Vector"])
        return w.outputs["Value"]

    def centre(s, x, k=1.0):
        """bruit recentré : (x − 0,5) × k"""
        return s.m("MULTIPLY_ADD", x, k, -0.5 * k)

    def veine(s, su, sv, large, part=0.55, detail=7.0, rude=0.6, u=None, v=None):
        """fissure naturelle : la ligne où un bruit passe par sa moyenne, d'épaisseur changeante, sur une part
        seulement de la surface (1 au fond). Pas de maille de cellules : rien ne se répète comme un dessin"""
        d = s.m("ABSOLUTE", s.centre(s.bruit(su, sv, detail, rude, u, v)))
        l = s.m("MULTIPLY", s.bruit(su * 3, sv * 3, 3.0), 2 * large)
        f = s.m("SUBTRACT", 1.0, s.m("DIVIDE", d, l), borne=True)
        return s.fois(f, s.pas(s.bruit(su * 0.8 + 1, sv * 0.8 + 1, 3.0), part, part + 0.09))

    def fissures(s, su, large, k=0.05, sv=None):
        """traits fins le long des bords de cellules déformées, interrompus : 1 au fond de la fissure"""
        u, v = s.gauchi(k, su * 1.7, 5.0)
        d = s.cellules(su, sv, "DISTANCE_TO_EDGE", u, v)
        return s.fois(s.pas(d, large, 0.0), s.pas(s.bruit(su * 0.9, detail=2.0), 0.48, 0.6))


def scene_cuisson():
    s = bpy.data.scenes.get("Cuisson") or bpy.data.scenes.new("Cuisson")
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = 16
    s.render.resolution_x = s.render.resolution_y = PX
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = "Raw"
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "32"
    s.render.filter_size = 1.0
    p = bpy.data.objects.get("PlanCuisson")
    if not p:
        me = bpy.data.meshes.new("PlanCuisson")
        a, b = -0.1, 1.1
        me.from_pydata([(a, a, 0), (b, a, 0), (b, b, 0), (a, b, 0)], [], [(0, 1, 2, 3)])
        p = bpy.data.objects.new("PlanCuisson", me)
        s.collection.objects.link(p)
        c = bpy.data.objects.new("CamCuisson", bpy.data.cameras.new("CamCuisson"))
        c.data.type = "ORTHO"
        c.data.ortho_scale = 1.0
        c.location = (0.5, 0.5, 2)
        s.collection.objects.link(c)
        s.camera = c
    return s, p


def flou(a, r):
    """flou gaussien périodique (r en pixels)"""
    f = np.fft.fftfreq(a.shape[0])
    g = np.exp(-2 * (math.pi * r) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def materiau(nom, mod):
    """matériau « Cuit <nom> » : la sortie choisie est émise telle quelle"""
    cle = "Cuit " + nom
    if bpy.data.materials.get(cle):
        bpy.data.materials.remove(bpy.data.materials[cle])
    m = bpy.data.materials.new(cle)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    n = Noeuds(nt)
    n.graine = mod.GRAINE
    h, c, r, *reste = mod.matiere(n)
    em = nt.nodes.new("ShaderNodeEmission")
    so = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], so.inputs[0])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(n.plus(h, 100.0), comb.inputs[0])  # une émission négative serait coupée
    nt.links.new(n.m("MAXIMUM", r, 0.0), comb.inputs[1])
    if reste:
        nt.links.new(reste[0], comb.inputs[2])
    return m, em, {"c": c, "hr": comb.outputs[0]}


def cuit(dos, nom, mod):
    """rend une matière ; écrit <dos>/<nom>.npz ; rend ses statistiques"""
    s, p = scene_cuisson()
    m, em, sorties = materiau(nom, mod)
    p.data.materials.clear()
    p.data.materials.append(m)
    im = {}
    for k, prise in sorties.items():
        m.node_tree.links.new(prise, em.inputs[0])
        s.render.filepath = f"{dos}/{nom}-{k}.exr"
        bpy.ops.render.render(write_still=True, scene=s.name)
        i = bpy.data.images.load(s.render.filepath, check_existing=False)
        i.colorspace_settings.name = "Non-Color"
        a = np.empty(PX * PX * 4, np.float32)
        i.pixels.foreach_get(a)
        im[k] = a.reshape(PX, PX, 4)[:, :, :3].copy()  # ligne 0 en bas : v vers le haut
        bpy.data.images.remove(i)
        os.remove(s.render.filepath)
    h = im["hr"][:, :, 0].astype(np.float64)
    h -= h.mean()
    mu, mv = (t * 1000 / PX for t in mod.TUILE)  # mm par pixel, en travers et en long
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * mu)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * mv)
    # occlusion : un point sous la moyenne de son voisinage, à quatre échelles
    oc = sum(np.clip((flou(h, r) - h) / (mu * r), 0, None) * k for r, k in ((2, 0.5), (5, 0.8), (14, 1.2), (36, 1.6)))
    ao = np.exp(-1.5 * oc)
    np.savez_compressed(f"{dos}/{nom}.npz", h=h.astype(np.float32), g=np.stack([gx, gy], 2).astype(np.float32), ao=ao.astype(np.float32), c=im["c"], r=im["hr"][:, :, 1], m=im["hr"][:, :, 2])
    q = np.percentile
    return {"h": [round(float(q(h, k)), 1) for k in (1, 50, 99)], "pente": round(float(np.hypot(gx, gy).mean()), 2), "ao": round(float(ao.mean()), 2), "c": [round(float(v), 2) for v in im["c"].mean((0, 1))], "ecart": round(float(im["c"].mean(2).std()), 3), "r": [round(float(q(im["hr"][:, :, 1], k)), 2) for k in (2, 50, 98)]}


def apercu(dos, noms, fichier, cote=512, metres=0.5):
    """chaque matière sous un soleil de biais : en haut deux tuiles de côté (raccords), en bas un détail d'un demi-mètre
    environ, à l'échelle vraie"""
    L = np.array([-0.55, 0.5, 0.67])
    L /= np.linalg.norm(L)
    H = L + np.array([0, 0, 1])
    H /= np.linalg.norm(H)
    cases = []
    for nom, tuile in noms:
        d = np.load(f"{dos}/{nom}.npz")
        g = d["g"]
        n = np.dstack([-g[:, :, 0], -g[:, :, 1], np.ones(g.shape[:2])])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        dif = np.clip(n @ L, 0, None)[:, :, None]
        ru = np.clip(d["r"], 0.15, 1)[:, :, None]
        spec = np.clip(n @ H, 0, 1)[:, :, None] ** (2 / ru**4) * 0.05 / ru**2
        lin = np.clip(d["c"], 0, 1) ** 2.2
        im = np.clip((lin * (dif * 1.5 + 0.45 * d["ao"][:, :, None]) + spec * dif) , 0, 1) ** (1 / 2.2)
        im = im[::-1]
        def vue(w, hh):  # w × hh mètres vus dans cote × cote pixels
            y = (np.arange(cote) + 0.5) / cote * hh / tuile[1] * PX
            x = (np.arange(cote) + 0.5) / cote * w / tuile[0] * PX
            k = max(1, int(round(w / tuile[0] * PX / cote)))
            r = 0
            for a in range(k):
                for b in range(k):
                    r = r + im[(y + a).astype(int) % PX][:, (x + b).astype(int) % PX]
            return r / k / k
        t = max(tuile)
        cases.append(np.vstack([vue(2 * t, 2 * t), vue(metres, metres)]))
    a = np.hstack(cases)[::-1]
    h, w = a.shape[:2]
    i = bpy.data.images.new("apercu", w, h)
    i.pixels.foreach_set(np.dstack([a, np.ones((h, w))]).astype(np.float32).ravel())
    i.filepath_raw = fichier
    i.file_format = "PNG"
    i.save()
    bpy.data.images.remove(i)
