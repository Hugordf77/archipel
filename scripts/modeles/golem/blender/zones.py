"""Gros plans cadrés exactement comme l'image. Usage : ... --python zones.py -- <sortie> <éch.> <nu|complet> zone [zone ...]"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assemble  # noqa: E402
import atelier as at  # noqa: E402
from cotes import PX, VUES  # noqa: E402

ZONES = {  # vue, boîte en pixels de la case de la vue
    "visage": ("face", (374, 4, 464, 92)), "trapezes": ("face", (215, 4, 595, 134)), "tete_tq": ("trois_quarts", (337, 12, 422, 96)),
    "poitrine": ("face", (330, 80, 520, 240)), "bras_D": ("face", (150, 140, 310, 420)), "jambes": ("face", (255, 215, 600, 492)),
    "haut_dos": ("dos", (180, 5, 540, 235)), "profil": ("profil_droit", (285, 5, 515, 240)), "bras_G": ("face", (500, 160, 665, 400)),
}


def zone(nom, rig, pivot, sortie, large=900):
    vue, (x0, y0, x1, y1) = ZONES[nom]
    az, ax, sol = at.CALAGE["vues"][vue]
    sc, a = bpy.context.scene, math.radians(az)
    cam = bpy.data.objects.get("ZONE_" + nom)
    if not cam:
        cam = bpy.data.objects.new("ZONE_" + nom, bpy.data.cameras.new("ZONE_" + nom))
        rig.objects.link(cam)
    u, z = ((x0 + x1) / 2 - ax) / PX, (sol - (y0 + y1) / 2) / PX
    cam.data.type, cam.data.ortho_scale = "ORTHO", max(x1 - x0, y1 - y0) / PX
    cam.location = Vector((math.sin(a) * 12 + math.cos(a) * u, -math.cos(a) * 12 + math.sin(a) * u, z))
    cam.rotation_euler = (math.pi / 2, 0, a)
    k = large / max(x1 - x0, y1 - y0)
    sc.render.resolution_x, sc.render.resolution_y = int((x1 - x0) * k), int((y1 - y0) * k)
    sc.camera, pivot.rotation_euler.z = cam, a
    sc.render.filepath = os.path.join(sortie, "zone_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
    sc.render.resolution_x, sc.render.resolution_y = 768, 512


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]
    hd, rig, cams, pivot = at.scene(int(a[1]))
    cps, traces, _ = assemble.pierre(hd)
    if a[2] == "complet":
        import vegetation
        vegetation.pousse(hd, cps, traces)
    for n in a[3:]:
        zone(n, rig, pivot, os.path.abspath(a[0]))
