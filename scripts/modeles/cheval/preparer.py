# Cheval de Meshy (FBX auto-riggé, une seule animation « Sprint_Right ») → GLB prêt pour le jeu.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
#     --python scripts/modeles/cheval/preparer.py -- <source.fbx> public/modeles/cheval.glb src/entities/cheval/cheval.gen.json
#
# Étapes (toutes reproductibles, aucune retouche à la main) :
#  1. poids de peau : la selle, les étriers et les sangles étaient tirés par les épaules et les cuisses
#     (≈ 150 sommets du flanc pondérés sur clavicle/frontUpr/rearUpr) et une centaine de sommets du poitrail
#     recevaient des os de l'autre côté. Les poids des jambes sont reportés sur la colonne dans le tronc
#     (fondu doux vers les épaules et les grassets), les influences croisées sont retirées ; nettoyage,
#     4 influences au plus, normalisation.
#  2. galop : l'animation d'origine est un galop en virage à droite (tête déportée de 0,65 m, tronc cambré,
#     lacet de 10° à la racine). L'axe (racine, colonne, cou, tête, queue) ne garde que son tangage, les
#     ceintures des membres perdent lacet et roulis, le reste des membres en garde un quart : galop droit.
#  3. pas et trot : chaque membre rejoue la foulée du galop, recalée sur la séquence de l'allure (pas
#     latéral à quatre temps, trot diagonal), avec son rapport appui/suspension et une amplitude réduite ;
#     la racine est recalée image par image pour que le sabot le plus bas touche le sol.
#  4. repos et broute : pose de repos animée (respiration, cou, queue qui fouette, oreilles, mâchoire).
#  5. couleur de la texture cuite dans les sommets (le jeu dessine au toonMaterial), export GLB sans texture, métadonnées : vitesse sans glissement de chaque
#     allure, mesurée sur la course des sabots en appui, hauteur au garrot, longueur.
import bpy, sys, os, json, math
from mathutils import Vector, Quaternion, Euler

ARGS = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT_GLB, OUT_JSON = ARGS[0], ARGS[1], ARGS[2]
FPS = 30

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
sc = bpy.context.scene
sc.render.fps = FPS
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
me = next(o for o in bpy.data.objects if o.type == 'MESH')
arm.name, arm.data.name = 'cheval_squelette', 'cheval_squelette'
me.name, me.data.name = 'cheval', 'cheval'
# Tous les os de Meshy ont un repère de repos aligné sur l'armature (Y haut, Z vers l'avant, X à gauche) :
# une rotation locale d'os s'exprime donc directement en tangage (X), lacet (Y) et roulis (Z).
assert all(b.matrix_local.to_quaternion().angle < 1e-3 for b in arm.data.bones)
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'

BONES = [b.name for b in arm.data.bones]
REST = {b.name: b.head_local.copy() for b in arm.data.bones}

def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------------------------------------------------
# 1. Poids de peau
# ---------------------------------------------------------------------------------------------------------
LEG = {
    'AvG': ['clavicle.L', 'frontUpr.L', 'frontLwr.L', 'frontLeg.L_04', 'frontHorselink.L', 'frontFoot.L', 'frontToe.L'],
    'AvD': ['clavicle.R', 'frontUpr.R', 'frontLwr.R', 'frontLeg.R_04', 'frontHorselink.R', 'frontFoot.R', 'frontToe.R'],
    'ArG': ['rearUpr.L', 'rearLwr.L', 'rearHorselink.L', 'rearLeg.L_04', 'rearFoot.L', 'rearToe.L'],
    'ArD': ['rearUpr.R', 'rearLwr.R', 'rearHorselink.R', 'rearLeg.R_04', 'rearFoot.R', 'rearToe.R'],
}
LEG_BONES = {b for l in LEG.values() for b in l}
TORSE = ['hips', 'spine2', 'spine_03', 'chest']  # de l'arrière vers l'avant

def gauche(n):
    return n.endswith('.L') or '.L_' in n

def torse_interp(z):
    zs = [REST[b].z for b in TORSE]
    if z <= zs[0]: return {TORSE[0]: 1.0}
    if z >= zs[-1]: return {TORSE[-1]: 1.0}
    for i in range(len(zs) - 1):
        if zs[i] <= z <= zs[i + 1]:
            t = (z - zs[i]) / (zs[i + 1] - zs[i])
            return {TORSE[i]: 1 - t, TORSE[i + 1]: t}

def corriger_poids():
    vg = me.vertex_groups
    for b in TORSE:
        if b not in vg: vg.new(name=b)
    names = [g.name for g in vg]
    idx = {n: i for i, n in enumerate(names)}
    inv = arm.matrix_world.inverted() @ me.matrix_world
    stats = {'tronc': 0, 'croises': 0}
    for v in me.data.vertices:
        p = inv @ v.co
        w = {names[g.group]: g.weight for g in v.groups if g.weight > 0}
        if not w: continue
        # tronc : ni les épaules (z > 0,20) ni les grassets (z < -0,36), au-dessus des coudes
        haut = smooth(-0.40, -0.30, p.y)
        k = haut * min(smooth(0.20, 0.10, p.z), smooth(-0.36, -0.24, p.z))
        retire = 0.0
        if k > 0:
            for n in list(w):
                if n in LEG_BONES:
                    d = w[n] * k
                    w[n] -= d
                    retire += d
        # influences de l'autre côté : retirées
        for n in list(w):
            if n not in LEG_BONES: continue
            c = smooth(-0.02, -0.06, p.x) if gauche(n) else smooth(0.02, 0.06, p.x)
            if c > 0 and w[n] > 0:
                w[n] *= 1 - c
                stats['croises'] += 1
        if retire > 1e-4:
            stats['tronc'] += 1
            base = {n: x for n, x in w.items() if n in TORSE}
            s = sum(base.values())
            if s > 0.05:
                for n, x in base.items(): w[n] += retire * x / s
            else:
                for n, x in torse_interp(p.z).items(): w[n] = w.get(n, 0) + retire * x
        # nettoyage : 4 influences au plus, total 1
        items = sorted(((n, x) for n, x in w.items() if x > 0.01), key=lambda t: -t[1])[:4]
        s = sum(x for _, x in items) or 1
        for g in list(v.groups):
            vg[g.group].remove([v.index])
        for n, x in items:
            vg[idx[n]].add([v.index], x / s, 'REPLACE')
    return stats

stats_poids = corriger_poids()

# ---------------------------------------------------------------------------------------------------------
# 2. Échantillons du galop d'origine (images 1..14 ; la 15 recopie la 1)
# ---------------------------------------------------------------------------------------------------------
src_action = arm.animation_data.action
N_G = 14
G = {b: [] for b in BONES}  # (loc, quat) par image
for f in range(1, N_G + 1):
    sc.frame_set(f)
    for pb in arm.pose.bones:
        loc, rot, _ = pb.matrix_basis.decompose()
        G[pb.name].append((loc.copy(), rot.copy()))
for b in BONES:  # hémisphère continu
    for i in range(1, N_G):
        if G[b][i][1].dot(G[b][i - 1][1]) < 0: G[b][i] = (G[b][i][0], -G[b][i][1])

AXE = ['root', 'hips', 'spine2', 'spine_03', 'chest', 'neck_01', 'neck_02', 'neck1', 'neck2', 'neck_05', 'head',
       'tail_01', 'tail1', 'tail2', 'tail3', 'tail_05', 'tail_06']
CEINTURES = ['clavicle.L', 'clavicle.R', 'frontUpr.L', 'frontUpr.R', 'rearUpr.L', 'rearUpr.R']

def tangage(q):
    e = q.to_euler('YZX')
    return Euler((e.x, 0, 0), 'YZX').to_quaternion()

def sans_lacet(q, k=0.25):
    """membres : garde le tangage (foulée), réduit lacet et roulis (écarts du virage)"""
    e = q.to_euler('YZX')
    return Euler((e.x, e.y * k, e.z * k), 'YZX').to_quaternion()

lacets = {}
for b in BONES:
    m = max(abs(q.to_euler('YZX').y) for _, q in G[b])
    if m > 0.05: lacets[b] = round(m, 3)

GAL = {}
for b in BONES:
    seq = []
    for loc, q in G[b]:
        loc = loc.copy()
        if b in AXE:
            q = tangage(q)
            loc.x = 0
        elif b in CEINTURES:
            q = sans_lacet(q, 0.0)
        elif b in LEG_BONES:
            q = sans_lacet(q)
        seq.append((loc, q))
    GAL[b] = seq

def echant(seq, ph):
    """échantillon cyclique d'une suite d'images à la phase ph ∈ [0, 1)"""
    n = len(seq)
    x = (ph % 1.0) * n
    i = int(x) % n
    j = (i + 1) % n
    t = x - int(x)
    l0, q0 = seq[i]
    l1, q1 = seq[j]
    if q0.dot(q1) < 0: q1 = -q1
    return l0.lerp(l1, t), q0.slerp(q1, t)

IDQ = Quaternion()

def amorti(q, a):
    if IDQ.dot(q) < 0: q = -q
    return IDQ.slerp(q, a)

# ---------------------------------------------------------------------------------------------------------
# Outils de pose et de mesure
# ---------------------------------------------------------------------------------------------------------
def poser(pose):
    for pb in arm.pose.bones:
        loc, q = pose.get(pb.name, (Vector(), Quaternion()))
        pb.location = loc
        pb.rotation_quaternion = q
    bpy.context.view_layer.update()

def os_pos(b):
    return arm.pose.bones[b].head.copy()  # espace armature

SABOTS = {k: v[-1] for k, v in LEG.items()}
_inv = arm.matrix_world.inverted() @ me.matrix_world

def sol_min():
    """point le plus bas du maillage déformé (espace armature)"""
    dg = bpy.context.evaluated_depsgraph_get()
    e = me.evaluated_get(dg)
    m = e.to_mesh()
    y = min((_inv @ v.co).y for v in m.vertices)
    e.to_mesh_clear()
    return y

arm.animation_data.action = None
poser({})
SOL = sol_min()  # bas des sabots au repos
GARROT = max(REST['chest'].y, REST['spine_03'].y)

# ---------------------------------------------------------------------------------------------------------
# Actions
# ---------------------------------------------------------------------------------------------------------
actions = {}

def creer_action(nom, poses):
    act = bpy.data.actions.new(nom)
    act.use_fake_user = True
    arm.animation_data.action = act
    n = len(poses)
    for f, pose in enumerate(poses + [poses[0]]):  # dernière image = première : boucle sans à-coup
        poser(pose)
        for pb in arm.pose.bones:
            pb.keyframe_insert('location', frame=f + 1)
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
    act.frame_range = (1, n + 1)
    arm.animation_data.action = None
    actions[nom] = act
    return act

def positions_sabots(poses):
    out = []
    for pose in poses:
        poser(pose)
        out.append({k: os_pos(b) for k, b in SABOTS.items()})
    return out

def appuis(pos, k, marge=0.08):
    """images où le sabot k est en appui : près de son point le plus bas et en train de reculer"""
    n = len(pos)
    bas = min(p[k].y for p in pos) + marge
    return [pos[i][k].y < bas and pos[(i + 1) % n][k].z < pos[i][k].z for i in range(n)]

def vitesse(poses):
    """vitesse sans glissement : recul moyen des sabots en appui (unités modèle par seconde)"""
    pos = positions_sabots(poses)
    n = len(pos)
    v, c = 0.0, 0
    for k in SABOTS:
        for i, a in enumerate(appuis(pos, k)):
            if a:
                v += (pos[i][k].z - pos[(i + 1) % n][k].z) * FPS
                c += 1
    return v / max(c, 1)

def phases_appui(poses):
    """par membre : (phase de pose du sabot, fraction d'appui) dans le galop"""
    pos = positions_sabots(poses)
    out = {}
    n = len(pos)
    for k in SABOTS:
        a = appuis(pos, k)
        td = next(i for i in range(n) if a[i] and not a[i - 1])
        out[k] = (td / n, sum(a) / n)
    return out

# --- galop redressé, calé au sol (décalage constant : la phase de suspension est gardée)
gal_poses = [{b: GAL[b][i] for b in BONES} for i in range(N_G)]
mins = []
for p in gal_poses:
    poser(p)
    mins.append(sol_min())
dy = SOL - min(mins)
for p in gal_poses:
    l, q = p['root']
    p['root'] = (l + Vector((0, dy, 0)), q)
PH = phases_appui(gal_poses)
def allure(duree, appui, offsets, a_jambe, a_axe, a_cou, freq_axe=2):
    n = round(duree * FPS)
    poses = []
    for i in range(n):
        p = i / n
        pose = {}
        for k, chaine in LEG.items():
            td, dg = PH[k]
            pl = (p - offsets[k]) % 1.0
            if pl < appui: g = td + pl / appui * dg
            else: g = td + dg + (pl - appui) / (1 - appui) * (1 - dg)
            for b in chaine:
                l, q = echant(GAL[b], g)
                pose[b] = (Vector(), amorti(q, a_jambe))
        for b in AXE:
            l, q = echant(GAL[b], p * freq_axe)
            a = a_cou if b.startswith('neck') or b == 'head' else a_axe
            pose[b] = (Vector(), amorti(q, a))
        poses.append(pose)
    # racine recalée : le sabot le plus bas touche le sol, courbe lissée (boucle)
    hs = []
    for pose in poses:
        poser(pose)
        hs.append(SOL - sol_min())
    for _ in range(2):
        hs = [(hs[i - 1] + 2 * hs[i] + hs[(i + 1) % n]) / 4 for i in range(n)]
    for pose, h in zip(poses, hs):
        pose['root'] = (Vector((0, h, 0)), pose['root'][1])
    return poses

pas_poses = allure(1.2, 0.62, {'ArG': 0.0, 'AvG': 0.25, 'ArD': 0.5, 'AvD': 0.75}, 0.66, 0.25, 0.55)
trot_poses = allure(0.64, 0.46, {'AvG': 0.0, 'ArD': 0.0, 'AvD': 0.5, 'ArG': 0.5}, 0.72, 0.2, 0.25)

# --- repos et broute : respiration, cou, queue, oreilles

def repos_poses(duree=4.0, broute=False):
    n = round(duree * FPS)
    poses = []
    queue = ['tail_01', 'tail1', 'tail2', 'tail3', 'tail_05', 'tail_06']
    cou = ['neck_01', 'neck_02', 'neck1', 'neck2', 'neck_05']
    for i in range(n):
        t = i / n
        w = 2 * math.pi * t
        pose = {}
        souffle = math.sin(w)
        pose['spine2'] = (Vector(), Euler((0.012 * souffle, 0, 0)).to_quaternion())
        pose['spine_03'] = (Vector(), Euler((-0.010 * souffle, 0, 0)).to_quaternion())
        pose['hips'] = (Vector(), Euler((0, 0, 0.015 * math.sin(w + 0.6))).to_quaternion())
        if broute:
            # cou baissé jusqu'à l'herbe, petites saccades d'arrachage, mâchoire qui mâche
            # (le cou de ce modèle est court : le nez descend à hauteur d'herbe haute, pas au ras du sol)
            base = [0.78, 0.50, 0.25, 0.08, 0.0]
            tire = 0.025 * max(0.0, math.sin(w * 3)) ** 3
            for b, a in zip(cou, base):
                pose[b] = (Vector(), Euler((a + tire, 0.03 * math.sin(w), 0)).to_quaternion())
            pose['head'] = (Vector(), Euler((-0.42, 0.02 * math.sin(w * 2), 0)).to_quaternion())
            pose['jaw'] = (Vector(), Euler((0.06 * max(0.0, math.sin(w * 12)), 0, 0)).to_quaternion())
        else:
            for k, b in enumerate(cou):
                pose[b] = (Vector(), Euler((0.035 + 0.02 * math.sin(w + 0.4 * k), 0.025 * math.sin(w + 1.0), 0)).to_quaternion())
            pose['head'] = (Vector(), Euler((-0.03 + 0.03 * math.sin(w * 2 + 0.8), 0.06 * math.sin(w), 0)).to_quaternion())
        # queue : deux coups de fouet par boucle, onde qui se propage vers la pointe
        env = max(0.0, math.sin(w * 2)) ** 2
        for k, b in enumerate(queue):
            pose[b] = (Vector(), Euler((0.02 * math.sin(w), 0.16 * env * math.sin(w * 6 - 0.7 * k), 0)).to_quaternion())
        # oreilles : un frémissement chacune, décalées
        for cote, ph in (('L', 0.15), ('R', 0.6)):
            d = t - ph
            f = math.exp(-((d * 18) ** 2)) * math.sin(d * 60)
            pose[f'ear.{cote}_01'] = (Vector(), Euler((0.25 * f, 0, 0.15 * f * (1 if cote == 'L' else -1))).to_quaternion())
        poses.append(pose)
    return poses

poser(repos_poses(6.0, True)[0])
NEZ_BROUTE = min(os_pos(b).y for b in ('jaw', 'head_01', 'head_03'))
creer_action('repos', repos_poses(4.0))
creer_action('broute', repos_poses(6.0, True))
creer_action('pas', pas_poses)
creer_action('trot', trot_poses)
creer_action('galop', gal_poses)

meta = {
    'source': os.path.basename(SRC),
    'fps': FPS,
    'sol': round(SOL, 4),
    'garrot': round(GARROT - SOL, 4),
    'longueur': round(max(REST['head'].z, REST['jaw'].z) - min(REST[b].z for b in BONES), 4),
    'vitesses': {
        'pas': round(vitesse(pas_poses), 4),
        'trot': round(vitesse(trot_poses), 4),
        'galop': round(vitesse(gal_poses), 4),
    },
    'durees': {k: round((a.frame_range[1] - a.frame_range[0]) / FPS, 4) for k, a in actions.items()},
    'appuis_galop': {k: [round(a, 3), round(b, 3)] for k, (a, b) in PH.items()},
    'poids': stats_poids,
    'nez_broute': round(NEZ_BROUTE - SOL, 4),
    'lacets_retires': lacets,
}
bpy.data.actions.remove(src_action)

# NLA : une piste par action pour l'export glTF
for nom, act in actions.items():
    tr = arm.animation_data.nla_tracks.new()
    tr.name = nom
    tr.strips.new(nom, int(act.frame_range[0]), act)
poser({})

# ---------------------------------------------------------------------------------------------------------
# 5. Couleurs de sommets et export
# ---------------------------------------------------------------------------------------------------------
# Le jeu dessine le cheval avec son toonMaterial (couleurs par sommet, courbure du monde, encre, brouillard),
# comme les PNJ : la texture de couleur de Meshy est cuite dans les sommets (moyenne sur des blocs de 4 px
# d'une image 2048 → 512, échantillonnage bilinéaire aux UV, moyenne des coins d'un même sommet), puis
# les textures quittent le fichier.
import numpy as np
mat = me.material_slots[0].material
mat.name = 'cheval'
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
img = bsdf.inputs['Base Color'].links[0].from_node.image
W, H = img.size
px = np.empty(W * H * 4, dtype=np.float32)
img.pixels.foreach_get(px)
px = px.reshape(H, W, 4)[:, :, :3]
B = max(1, W // 512)
px = px.reshape(H // B, B, W // B, B, 3).mean(axis=(1, 3))
h, w = px.shape[:2]
uv = me.data.uv_layers.active.data
nl = len(me.data.loops)
uvs = np.empty(nl * 2, dtype=np.float32)
uv.foreach_get('uv', uvs)
uvs = uvs.reshape(nl, 2)
lv = np.empty(nl, dtype=np.int32)
me.data.loops.foreach_get('vertex_index', lv)
x = np.clip(uvs[:, 0] * w - 0.5, 0, w - 1.001)
y = np.clip(uvs[:, 1] * h - 0.5, 0, h - 1.001)
x0, y0 = x.astype(int), y.astype(int)
fx, fy = (x - x0)[:, None], (y - y0)[:, None]
c = (px[y0, x0] * (1 - fx) * (1 - fy) + px[y0, x0 + 1] * fx * (1 - fy)
     + px[y0 + 1, x0] * (1 - fx) * fy + px[y0 + 1, x0 + 1] * fx * fy)
nv = len(me.data.vertices)
somme = np.zeros((nv, 3))
np.add.at(somme, lv, c)
compte = np.bincount(lv, minlength=nv)[:, None]
srgb = somme / np.maximum(compte, 1)
lin = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
attr = me.data.color_attributes.new('couleur', 'FLOAT_COLOR', 'POINT')
attr.data.foreach_set('color', np.hstack([lin, np.ones((nv, 1))]).astype(np.float32).ravel())
me.data.color_attributes.active_color = attr
for n in list(nt.nodes):
    if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR', 'SEPRGB'): nt.nodes.remove(n)
vc = nt.nodes.new('ShaderNodeVertexColor')
vc.layer_name = 'couleur'
nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Metallic'].default_value = 0.0
bsdf.inputs['Roughness'].default_value = 0.85
for im in list(bpy.data.images): bpy.data.images.remove(im)

# origine du modèle sous les sabots (l'armature est tournée de 90° : son Y local est le Z de Blender)
arm.location.z -= SOL
os.makedirs(os.path.dirname(os.path.abspath(OUT_GLB)), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
me.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB, export_format='GLB', use_selection=True,
    export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=True,
    export_skins=True, export_influence_nb=4, export_all_influences=False,
    export_vertex_color='ACTIVE', export_all_vertex_colors=False,
    export_tangents=False, export_yup=True, export_apply=False,
)
os.makedirs(os.path.dirname(os.path.abspath(OUT_JSON)), exist_ok=True)
with open(OUT_JSON, 'w') as fh:
    json.dump(meta, fh, indent=2, ensure_ascii=False)
    fh.write('\n')
print('META>' + json.dumps(meta))
