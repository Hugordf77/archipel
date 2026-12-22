"""Chêne : les réglages exposés répondent-ils ? Ouvre le .blend de l'étape 3 sans l'enregistrer. Usage : ... -- <fichier.blend>"""
import sys
import bpy
bpy.ops.wm.open_mainfile(filepath=sys.argv[sys.argv.index('--') + 1])
o = bpy.data.objects['Chene_rosettes']
m = o.modifiers['Feuillage']
# Blender 5.2 : les réglages se lisent et s'écrivent dans modificateur.properties.inputs
cle = {s.name: getattr(m.properties.inputs, s.identifier) for s in m.node_group.interface.items_tree if s.in_out == 'INPUT' and s.name != 'Geometry'}


def mesure():
    o.update_tag(); bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    L = [(i.matrix_world.to_scale().x, round(i.matrix_world.translation.x + i.matrix_world.to_euler().z, 3)) for i in dg.object_instances if i.is_instance and i.object.name.startswith('Feuille_')]
    return len(L), round(sum(s for s, _ in L) / max(1, len(L)), 3), hash(tuple(a for _, a in L)) % 10000


def regle(**k):
    for nom, v in k.items():
        cle[nom].value = v
    r = mesure()
    for nom in k:
        cle[nom].value = next(s.default_value for s in m.node_group.interface.items_tree if s.name == nom)
    return r


print('REGLAGE (feuilles, taille moyenne, empreinte)')
print('REGLAGE défaut', mesure())
for k in ({'Densité': .5}, {'Densité': 0.}, {'Taille': .35}, {'Graine': 5}, {}):
    print('REGLAGE', k or 'retour au défaut', regle(**k))
print('REGLAGE faces du bois', len(bpy.data.objects['Chene_bois'].data.polygons), 'rameaux', len(bpy.data.objects['Chene_rameaux'].data.polygons))
