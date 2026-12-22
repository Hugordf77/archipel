"""Terre battue des sentiers, matière entièrement procédurale (22/12/2026, demande : « créer sur Blender pour les chemins une
matière procédurale de terre très réaliste »). Aucune photo : tout sort des nœuds, sur un carré de COTE m sans raccord (les
bruits sont lus sur un tore à quatre dimensions : le bord droit rejoint le bord gauche, le haut rejoint le bas).

  - sol tassé par les pas : bosses larges, mottes, grain, poussière claire sur les bosses, humidité sombre dans les creux ;
  - terre sèche craquelée par plaques ;
  - pierres de trois tailles (5 cm, 2 cm, gravillon), chacune sa teinte, à demi enterrées, terre sombre à leur pied et
    poussière sur leur dos ;
  - radicelles et brins de paille.

terre.sh cuire : public/textures/matieres/terre-couleur.jpg (couleur, creux assombris) et terre-relief.jpg (rouge et vert :
pente du relief, 128 = plat ; bleu : hauteur). terre.sh rendu : la matière vue de près, relief sculpté, soleil rasant.
"""
import math
import os
import sys

import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "..", "bouclier", "blender"))
from noeuds import Atelier, V  # noqa: E402

COTE = 2.4  # m
GAIN = 0.55  # pente vraie = (rg * 2 - 1) / GAIN (TERRE_PENTE de render/shaders/terre.js)
CREUX = 0.050  # m : hauteur portée par le canal bleu (TERRE_CREUX de render/shaders/terre.js)
BAS = -0.016  # m : hauteur du noir


class Terre(Atelier):
    def tore(self):
        x, y, _ = self.position()
        r = COTE / (2 * math.pi)
        a, b = x * (1 / r), y * (1 / r)
        self.q = (a.cos() * r, a.sin() * r, b.cos() * r, b.sin() * r)

    def _place(self, n, f, graine, gauche):
        q = [c * f + graine * k for c, k in zip(self.q, (1.0, 1.7, 2.3, 0.6))]
        if gauche is not None:
            q = [c + gauche * k for c, k in zip(q, (1.0, -0.8, 0.9, -1.1))]
        self.t.links.new(self.point(*q[:3]), n.inputs["Vector"])
        self.relie(q[3], n.inputs["W"])
        n.inputs["Scale"].default_value = 1.0

    def grain(self, taille, graine, detail=3.0, rugosite=0.5, gauche=None):
        """bruit lisse de longueur d'onde « taille » (m), 0 à 1"""
        n = self.noeud("ShaderNodeTexNoise")
        n.noise_dimensions = "4D"
        self._place(n, 1 / taille, graine, gauche)
        n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = detail, rugosite
        return V(self.t, n.outputs[0])

    def cailloux(self, taille, graine, gauche=None, bord=False):
        """points semés tous les « taille » m : distance au plus proche (en tailles) et trois hasards propres à chacun"""
        n = self.noeud("ShaderNodeTexVoronoi")
        n.voronoi_dimensions = "4D"
        self._place(n, 1 / taille, graine, gauche)
        if bord:
            n.feature = "DISTANCE_TO_EDGE"
            return V(self.t, n.outputs["Distance"])
        s = self.noeud("ShaderNodeSeparateColor")
        self.t.links.new(n.outputs["Color"], s.inputs[0])
        return [V(self.t, n.outputs["Distance"])] + [V(self.t, o) for o in s.outputs]


def matiere():
    A = Terre("terre_battue")
    A.tore()
    # --- sol ---
    large = A.grain(0.62, 1.3, 2.0)
    moyen = A.grain(0.17, 4.1, 3.0, 0.55)
    motte = A.grain(0.045, 7.7, 3.0, 0.6)
    fin = A.grain(0.011, 9.2, 3.0, 0.65)
    sable = A.grain(0.0032, 3.3, 2.0, 0.6)
    tasse = A.grain(0.34, 12.0, 2.0).pas(0.40, 0.62)  # plaques lissées par les pas
    h = (large - 0.5) * 0.030 + (moyen - 0.5) * 0.024
    h = h + (motte - 0.5) * 0.019 * (1.0 - tasse * 0.72) + (fin - 0.5) * 0.0085 * (1.0 - tasse * 0.45) + (sable - 0.5) * 0.0030
    humide = ((0.5 - large) * 2.2 + (0.5 - moyen) * 1.3 + A.grain(0.8, 21.0, 2.0) - 0.5).pas(0.10, 0.62)
    # --- craquelures : terre sèche et tassée seulement ---
    fente = A.cailloux(0.085, 5.5, (motte - 0.5) * 0.55, bord=True).pas(0.040, 0.008)
    fente = fente * tasse * A.grain(0.45, 15.0, 2.0).pas(0.50, 0.60) * (1.0 - humide)
    h = h - fente * 0.0045
    # --- couleur du sol ---
    teinte = A.grain(0.28, 17.0, 4.0, 0.6)
    c = A.melange("6d5038", "8a6a4b", teinte.pas(0.30, 0.70))
    c = A.melange(c, "9c7f5e", (moyen * 0.6 + motte * 0.4).pas(0.50, 0.70) * 0.55)
    c = A.melange(c, "7c4f31", A.grain(0.36, 31.0, 3.0).pas(0.56, 0.74) * 0.45)  # veines d'argile rousse
    c = A.melange(c, "b59c7b", tasse * (fin * 0.5 + large * 0.5).pas(0.42, 0.66) * 0.50)  # poussière
    c = A.melange(c, "3c2a1d", (0.5 - motte).pas(0.05, 0.24) * 0.55 * (1.0 - tasse * 0.6))  # creux des mottes
    c = A.melange(c, "2c1e14", fente * 0.75)
    grains = A.cailloux(0.0062, 40.0)
    c = A.melange(c, "c9b699", grains[0].pas(0.34, 0.20) * grains[1].pas(0.62, 0.72) * 0.6)  # grains de quartz
    c = A.melange(c, "33251b", grains[0].pas(0.34, 0.20) * grains[1].pas(0.30, 0.22) * 0.5)
    rug = 0.94 - tasse * 0.06
    # --- radicelles et paille ---
    for t, g, col, k in ((0.10, 50.0, "a98f62", 0.75), (0.16, 57.0, "4a3322", 0.8)):
        trait = (A.grain(t, g, 0.0) - 0.5).abs().pas(0.0075, 0.0025) * A.grain(0.11, g + 3.0, 1.0).pas(0.60, 0.66)
        h = h + trait * 0.0016
        c = A.melange(c, col, trait * k)
    # --- miettes : terre émiettée par les pas, plus dense hors des plaques tassées ---
    nappe = A.grain(0.13, 80.0, 3.0).pas(0.40, 0.62) * (1.0 - tasse * 0.75)
    for t, haut, g in ((0.0070, 0.0036, 82.0), (0.0155, 0.0076, 86.0), (0.0300, 0.0110, 90.0)):
        d, a, b, e = A.cailloux(t, g, (A.grain(t * 0.7, g + 1.0, 1.0) - 0.5) * 0.55)
        m = (1.0 - d / (0.34 + b * 0.20)).pas(0.0, 0.55) * a.pas(0.62, 0.58) * nappe
        h = h + m * haut * (0.5 + e * 0.7)
        c = A.melange(c, A.melange("5f4631", "a3855f", e), m * 0.62)
        c = A.melange(c, "33241a", d.pas(0.72, 0.52) * (1.0 - m) * a.pas(0.62, 0.58) * nappe * 0.32)
    # --- pierres : (taille de maille, rayon, part gardée, hauteur) ; posées sur le sol lissé, à demi enterrées ---
    sol = (large - 0.5) * 0.030 + (moyen - 0.5) * 0.024
    for t, r, part, haut, g in ((0.0068, 0.44, 0.34, 0.0032, 55.0), (0.0125, 0.44, 0.42, 0.0062, 60.0), (0.033, 0.45, 0.36, 0.0140, 66.0), (0.090, 0.46, 0.30, 0.0300, 73.0)):
        forme = (A.grain(t * 1.1, g + 1.0, 1.0) - 0.5) * 0.60 + (A.grain(t * 0.36, g + 2.0, 1.0) - 0.5) * 0.14
        d, a, b, e = A.cailloux(t, g, forme)
        garde = a.pas(part + 0.005, part - 0.005)
        if t < 0.02:  # gravier : par traînées, lavé par la pluie
            garde = garde * A.grain(0.24, g + 13.0, 3.0).pas(0.42, 0.56)
        x = (d / (r * (0.66 + b * 0.44))).min(1.8)
        # pierre cassée : flancs francs, dessus coupé par deux plans de travers (arêtes vives), grain de roche
        flanc = 1.0 - x * x * x
        plan1 = 0.50 + e * 0.30 + (A.grain(t * 1.5, g + 4.0, 0.0) - 0.5) * 2.4
        plan2 = 0.72 + (A.grain(t * 1.2, g + 7.0, 0.0) - 0.5) * 3.0
        dos = flanc.min(plan1.max(0.24)).min(plan2.max(0.30))
        pierre = sol + (dos - 0.16) * haut + (fin - 0.5) * 0.0011 + (A.grain(t * 0.22, g + 9.0, 3.0, 0.65) - 0.5) * haut * 0.13
        k = ((pierre - h) * (1.0 / (haut * 0.07))).borne() * garde * x.pas(1.02, 0.96)
        pied = x.pas(1.26, 0.98) * garde * (1.0 - k)
        c = A.melange(c, "33241a", pied * 0.42)
        h = h * (1.0 - k) + pierre * k
        ton = A.melange("7f7365", "5d544c", e)
        ton = A.melange(ton, "9d907e", b.pas(0.70, 0.84) * 0.8)
        ton = A.melange(ton, "7f5a43", (a * (1.0 / part)).pas(0.76, 0.88) * 0.7)
        roche = A.grain(t * 0.30, g + 11.0, 4.0, 0.7)
        ton = A.melange(ton, "3f3832", roche.pas(0.52, 0.34) * 0.55)
        ton = A.melange(ton, "b5a994", roche.pas(0.58, 0.72) * 0.40)
        ton = A.melange(ton, "8f7352", (x * 0.75 + motte * 0.7).pas(0.66, 1.10) * 0.75)  # terre remontée sur les flancs
        c = A.melange(c, ton, k)
        rug = rug * (1.0 - k) + (0.78 + 0.12 * fin) * k
    # --- humidité : plus sombre, plus saturée, un peu luisante ---
    c = A.melange(c, A.eclat(c, 0.52), humide * 0.72)
    rug = rug - humide * 0.22
    m = A.finir(c, rug, 0.0, h)
    e = A.noeud("ShaderNodeEmission")
    e.name = "cuire_hauteur"
    A.t.links.new(A.point(h, h, h), e.inputs["Color"])
    return m


def scene(px, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.render.resolution_x = s.render.resolution_y = px
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = True
        s.cycles.device = "GPU"
    except Exception as err:  # sans carte : même image, plus lente
        print("CPU", err)
    s.world = bpy.data.worlds.new("ciel")
    return s


def cuire(m, px, dossier):
    """émission relue par une caméra droite : exactement COTE m de côté"""
    s = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=COTE * 1.5, location=(0, 0, 0))
    plan = bpy.context.object
    plan.data.materials.append(m)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", COTE
    cam.location = (0, 0, 2)
    s.collection.objects.link(cam)
    s.camera = cam
    s.view_settings.view_transform = "Raw"
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "32"
    t = m.node_tree
    out = {}
    for nom in ("cuire_couleur", "cuire_hauteur", "cuire_masques"):
        t.links.new(t.nodes[nom].outputs[0], t.nodes["sortie"].inputs["Surface"])
        s.render.filepath = os.path.join(dossier, nom + ".exr")
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath)
        im.colorspace_settings.name = "Non-Color"
        a = np.empty(px * px * 4, np.float32)
        im.pixels.foreach_get(a)
        out[nom] = a.reshape(px, px, 4)[..., :3]  # ligne 0 : le bas
        print("CUIT", nom, round(float(out[nom].min()), 4), round(float(out[nom].max()), 4))
    t.links.new(t.nodes["surface"].outputs[0], t.nodes["sortie"].inputs["Surface"])
    bpy.data.objects.remove(plan)
    return out["cuire_couleur"], out["cuire_hauteur"][..., 0], out["cuire_masques"][..., 1]


def flou(a, r):
    """flou gaussien sans raccord (r en pixels)"""
    n = a.shape[0]
    f = np.fft.fftfreq(n)
    g = np.exp(-2 * (np.pi * r * f) ** 2)
    return np.fft.ifft2(np.fft.fft2(a) * g[None, :] * g[:, None]).real.astype(np.float32)


def enregistrer(rgb, chemin):
    n = rgb.shape[0]
    im = bpy.data.images.new(os.path.basename(chemin), n, n)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(np.dstack([np.clip(rgb, 0, 1), np.ones((n, n))]).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = chemin, "JPEG"
    bpy.context.scene.render.image_settings.quality = 92
    im.save(quality=92)
    print("ECRIT", chemin, os.path.getsize(chemin) // 1024, "Ko")


def images(couleur, h, dossier):
    n = h.shape[0]
    p = COTE / n
    # occultation : ce qui est plus bas que son voisinage, à trois échelles
    occ = sum(k * np.clip((flou(h, r / p) - h) / e, 0, 1) for r, e, k in ((0.004, 0.004, 0.30), (0.014, 0.010, 0.32), (0.05, 0.022, 0.25)))
    lin = couleur * (1 - occ)[..., None]
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.clip(lin, 1e-9, 1) ** (1 / 2.4) - 0.055)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * p)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * p)
    haut = (h - BAS) / CREUX
    print("ETAT pente 50/90/99 %", *np.percentile(np.hypot(gx, gy), [50, 90, 99]).round(2), "hauteur moyenne", h.mean().round(4), "bornes", h.min().round(3), h.max().round(3), "couleur moyenne", srgb.mean((0, 1)).round(3))
    enregistrer(srgb, os.path.join(dossier, "terre-couleur.jpg"))
    enregistrer(np.dstack([gx * GAIN * 0.5 + 0.5, gy * GAIN * 0.5 + 0.5, haut]), os.path.join(dossier, "terre-relief.jpg"))


def apercu(m, h, dossier):
    """relief sculpté dans le maillage, soleil rasant : la matière telle qu'elle est"""
    s = bpy.context.scene
    n = 1024
    pas = h.shape[0] // n
    z = h[::pas, ::pas]
    lin = np.linspace(-COTE / 2, COTE / 2, n, endpoint=False)
    x, y = np.meshgrid(lin, lin)
    me = bpy.data.meshes.new("sol")
    k = np.arange(n * n).reshape(n, n)
    f = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    me.vertices.add(n * n)
    me.vertices.foreach_set("co", np.stack([x, y, z], -1).astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 4))
    me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    me.update()
    me.materials.append(m)
    # relief déjà dans le maillage : on débranche celui des nœuds
    ln = m.node_tree.nodes["surface"].inputs["Normal"].links
    if ln:
        m.node_tree.links.remove(ln[0])
    s.collection.objects.link(bpy.data.objects.new("sol", me))
    soleil = bpy.data.lights.new("soleil", "SUN")
    soleil.energy, soleil.angle, soleil.color = 4.2, 0.012, (1, 0.93, 0.82)
    o = bpy.data.objects.new("soleil", soleil)
    o.rotation_euler = (math.radians(58), 0, math.radians(38))
    s.collection.objects.link(o)
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.50, 0.64, 0.86, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    cam = s.camera
    cam.data.type, cam.data.lens = "PERSP", 38
    s.view_settings.view_transform = "AgX"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_depth = "8"
    s.render.resolution_x, s.render.resolution_y = 1200, 760
    s.cycles.samples = 20
    s.cycles.use_denoising = True
    for nom, pos, rot in (("oblique", (0, -1.25, 0.62), 56), ("dessus", (0.15, -0.1, 1.15), 0))[:2 if "tout" in sys.argv else 1]:
        cam.location, cam.rotation_euler = pos, (math.radians(rot), 0, 0)
        s.render.filepath = os.path.join(dossier, f"terre-{nom}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDU", s.render.filepath)


if __name__ == "__main__":
    dossier, px = sys.argv[sys.argv.index("--") + 1:][:2]
    px = int(px)
    scene(px, 6)
    mat = matiere()
    print("TERRE", len(mat.node_tree.nodes), "noeuds")
    c, h, _ = cuire(mat, px, dossier)
    images(c, h, dossier)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.abspath(dossier), "terre.blend"))
    if "apercu" in sys.argv:
        apercu(mat, h, dossier)
