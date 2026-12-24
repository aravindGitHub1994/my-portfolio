"""The figure's head and body as a Blender scene, for `man_room.py` (ADR-019).

    blender --background --python man_head.py -- PACK OUT.blend

PACK is MakeHuman's own set of skins, eyes and lashes, unpacked. The curls are not
here: `man_hair.py` has them, and the browser grows them.
"""

import sys, os, math, random, time

PACK, OUT = sys.argv[sys.argv.index("--") + 1 :][:2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise, kdtree
from mathutils.bvhtree import BVHTree
import man_shape
from kit import fur, wires, step, mix, ball, material
from man_hair import C, hairline, spaced

T0 = time.time()
random.seed(1994)
h, m = man_shape.make()
rig = man_shape.HS.add_builtin_rig(h, "game_engine")
man_shape.HS.set_character_skin(
    f"{PACK}/skins/young_asian_male/young_asian_male.mhmat", h, skin_type="ENHANCED_SSS", material_instances=False
)
eyes = man_shape.HS.add_mhclo_asset(
    f"{PACK}/eyes/high-poly/high-poly.mhclo", h, asset_type="Eyes", subdiv_levels=1, set_up_rigging=False
)
lash = man_shape.HS.add_mhclo_asset(
    f"{PACK}/eyelashes/eyelashes01/eyelashes01.mhclo", h, asset_type="Eyelashes", subdiv_levels=0, set_up_rigging=False
)
# Into the space the room uses: facing +Y, eyes 0.104 above the neck pivot.
K_ = 0.152 / m["W"]
MOVE = (
    Matrix.Translation((0, 0.0916 + K_ * m["lip"][1], 0.104 - K_ * m["eye"][2]))
    @ Matrix.Scale(K_, 4)
    @ Matrix.Rotation(math.pi, 4, "Z")
)
P = lambda k: MOVE @ Vector(m[k])
body = set(man_shape.group(h, "body").tolist())
rig.parent = None
rig.data.transform(MOVE @ rig.matrix_world)
rig.matrix_world = Matrix()
for md in list(h.modifiers):
    h.modifiers.remove(md)
bm = bmesh.new()
bm.from_mesh(h.data)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in body], context="VERTS")
bm.to_mesh(h.data)
bm.free()
for o in (h, eyes, lash):
    o.parent = None
    w = o.matrix_world.copy()
    o.data.transform(MOVE @ w)
    o.matrix_world = Matrix()
h.name = "man"
s = h.modifiers.new("s", "SUBSURF")
s.levels = s.render_levels = 2
bpy.context.view_layer.objects.active = h
bpy.ops.object.modifier_apply(modifier="s")
me = h.data
me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
ear = np.zeros(len(me.vertices))
# The ear is what stands out from the side of the head.
rim = MOVE @ Vector(m["ear"])
side = MOVE @ Vector(m["side"])
for v in me.vertices:
    q = v.co
    ear[v.index] = (
        1.0
        if ((q.y - rim.y - 0.003) / 0.0205) ** 2 + ((q.z - 0.0765) / 0.0335) ** 2 < 1 and abs(q.x) > abs(side.x) - 0.012
        else 0
    )
lob = [(v.co.x, v.co.y, v.co.z) for v in me.vertices if ear[v.index] > 0.5]
print("EARBOX", len(lob), np.min(lob, 0).round(3), np.max(lob, 0).round(3))
print("BUILT", round(time.time() - T0), "verts", len(me.vertices))
MEET = P("corner").z - C.z
LIP = abs(P("corner").x) * 0.97


def mouth(q):
    """The bare skin and lip under the moustache: the line of the mouth and down."""
    if q.y < 0.04:
        return 0
    return step(1.15, 0.85, (abs(q.x) / LIP) ** 1.8 + ((q.z - MEET + 0.0050) / 0.0078) ** 2)


NB = P("base").z - C.z
EX, EZ = abs(P("eye").x), P("eye").z - C.z
print(
    "MEET",
    round(MEET, 4),
    "LIP",
    round(LIP, 4),
    "EYE",
    round(EX, 4),
    round(EZ, 4),
    "brow z",
    round(P("brow").z - C.z, 4),
    "chin",
    round(P("chin").z - C.z, 4),
    "ear y",
    round(P("ear").y, 4),
)
HAIR, BROWN = (0.015, 0.011, 0.0095), (0.052, 0.031, 0.022)
lo = lambda a, b, x: step(b, a, x)


def beard(q):
    """0 to 1, and never a hard edge: it thins out over a centimetre and a half."""
    ax = abs(q.x)
    if q.y < -0.034:
        return 0
    cheek = -0.066 + 0.040 * step(0.032, 0.076, ax) ** 1.4 + 0.004 * noise.noise(q * 45)
    b = step(-0.014, 0.034, cheek - q.z)
    b *= step(-0.146, -0.128, q.z) * step(-0.024, -0.008, q.y + 0.25 * max(-0.055 - q.z, 0))
    b *= step(-0.106 - 0.030 * step(-0.01, 0.05, q.y), -0.088 - 0.030 * step(-0.01, 0.05, q.y), q.z)
    side = (
        step(0.050, 0.062, ax)
        * step(-0.022, -0.012, q.y)
        * lo(0.008, 0.026, q.y)
        * lo(-0.050, 0.034, q.z)
        * step(-0.078, -0.055, q.z)
    )
    top = NB - 0.0010 - ax * 0.26
    tache = (
        lo(0.030, 0.044, ax)
        * step(top + 0.001, top - 0.0075, q.z)
        * step(0.035, 0.05, q.y)
        * step(MEET - 0.0015, MEET + 0.0035, q.z)
        * lo(P("lip").y + 0.0015, P("lip").y + 0.0045, q.y)
        * (0.45 + 0.65 * step(0, 0.0055, ax))
    )
    b = max(b, 0.72 * side, tache)
    b *= 1 - (0.62 + 0.5 * noise.noise(q * 160)) * step(0.0045, 0.0120, ax) * lo(0.013, 0.027, ax) * step(
        MEET - 0.0105, MEET - 0.0135, q.z
    ) * step(MEET - 0.0290, MEET - 0.0215, q.z) * step(0.04, 0.05, q.y)
    return b * (1 - mouth(q))


def fade(q):
    """The short sides: nothing by the ear and the nape, thick under the curls."""
    return (
        step(-0.034, 0.052, q.z + 0.026 * step(-0.02, -0.075, q.y) + 0.010 * noise.noise(q * 30)) ** 1.3
        * step(-0.003, 0.007, hairline(q))
        * step(-0.070, -0.045, q.z)
    )


def brow(q, wide=1):
    ax = abs(q.x)
    base = 0.0202
    line = base + 0.0044 * step(0.008, 0.034, ax) - 0.0064 * step(0.042, 0.068, ax)
    half = (0.0047 * lo(0.036, 0.070, ax) * step(-0.022, 0.016, ax) + 0.0008) * wide
    return (
        step(1.3, 0.25, abs(q.z - line) / half) * step(0.0030, 0.0165, ax) * lo(0.056, 0.066, ax) if q.y > 0.03 else 0
    )


# --- colour painted over the skin picture: rgb, and how much of it ---
SCAR = []
N = len(me.vertices)
over = np.zeros((N, 4))
shine = np.zeros((N, 4))
shine[:, 3] = 1
for v in me.vertices:
    q = v.co - C
    if q.z < -0.16:
        continue
    e = ear[v.index]
    f = fade(q) * (1 - e)
    b = beard(q) * (1 - e)
    w = brow(q)
    a = max(0.78 * f, 0.44 * b**1.5, 0.24 * w)
    c = HAIR
    if q.y > 0.05 and abs(q.x) < LIP * 1.05:
        k = 1 - min((abs(q.x) / (LIP * 1.02)) ** 2, 1)
        up = (
            step(MEET + 0.0058 * k + 0.0010, MEET + 0.0040 * k - 0.0010, q.z)
            * step(MEET - 0.0100 * k**0.7 - 0.0014, MEET - 0.0072 * k**0.7 + 0.0010, q.z)
            * step(0, 0.30, k)
        )
        if up > a:
            a, c = 0.42 * up, ((0.215, 0.076, 0.066) if q.z > MEET else (0.380, 0.145, 0.120))
    for sg in (1, -1):
        u = Vector((q.x - sg * (EX - 0.002), 0, (q.z - EZ + 0.0125) * 1.7)).length
        t = 0.26 * step(0.018, 0.006, u) * step(0.03, 0.05, q.y)
        if t > a:
            a, c = t, (0.150, 0.062, 0.042)
    # The scar, under the eye on the left as you look at him (`head-front.jpg`): a short
    # slanting line with a hook, paler than the skin round it, and a little pink beside it.
    sx, sz = q.x - (EX - 0.0035), q.z - (EZ - 0.0300)
    if abs(sx) < 0.02 and abs(sz) < 0.02 and q.y > 0.03:
        u, w_ = (sx * -0.80 + sz * 0.60), (sx * 0.60 + sz * 0.80)
        line = max(
            step(0.0011, 0.0004, abs(w_ - 0.0008 * math.sin(u * 600))) * step(0.0066, 0.0050, abs(u)),
            step(0.0010, 0.0004, abs(u + 0.0030)) * step(0.0034, 0.0024, abs(w_ - 0.0022)),
        )
        pink = 0.30 * step(0.0075, 0.002, Vector((u * 0.8, w_ * 1.3, 0)).length)
        if line > 0.05:
            a, c = 0.46 * line, (0.62, 0.37, 0.28)
            SCAR.append((v.index, line))
        elif pink > a:
            a, c = pink, (0.42, 0.15, 0.10)
    over[v.index] = (*c, a)
    t = max(
        step(0.017, 0.006, (q - (P("tip") - C)).length),
        0.75 * step(0.040, 0.012, Vector((q.x, 0, (q.z - 0.055) * 1.3)).length) * step(0.03, 0.06, q.y),
        0.5 * step(0.020, 0.008, Vector((abs(q.x) - 0.040, 0, (q.z + 0.022) * 1.2)).length) * step(0.03, 0.05, q.y),
    )
    shine[v.index, :3] = t
for i_, l_ in SCAR:
    me.vertices[i_].co += me.vertices[i_].normal * 0.00045 * l_
    shine[i_, :3] = max(shine[i_, 0], 0.8 * l_)
print("SCAR", len(SCAR))
for name, data in (("over", over), ("shine", shine)):
    at = me.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", data.astype(np.float32).ravel())


# --- skin: MPFB's Enhanced+SSS, with his own colour, scar and shine put into it ---
def img(path):
    return bpy.data.images.load(path)


S = me.materials[0]
g = next(x for x in S.node_tree.nodes if x.type == "GROUP")
t = g.node_tree
N_ = t.nodes
L = t.links.new
pic = next(x for x in N_ if x.type == "TEX_IMAGE")
goes = [l.to_socket for l in pic.outputs[0].links]


def blend(a, b_, f, mode="MIX"):
    x = N_.new("ShaderNodeMix")
    x.data_type = "RGBA"
    x.blend_type = mode
    for i, v in ((0, f), (6, a), (7, b_)):
        if hasattr(v, "links"):
            L(v, x.inputs[i])
        else:
            x.inputs[i].default_value = v
    return x.outputs[2]


base = blend(pic.outputs[0], (0.735, 0.590, 0.480, 1), 1.0, "MULTIPLY")
A = N_.new("ShaderNodeVertexColor")
A.layer_name = "over"
base = blend(base, A.outputs[0], A.outputs[1])
for q_ in goes:
    L(base, q_)
for k_, v_ in {
    "colorMixInStrength": 0.02,
    "Pore scale": 1900.0,
    "Pore strength": 0.24,
    "SSS strength": 0.05,
    "SSS radius scale": 0.014,
    "SSS radius R": 1.0,
    "SSS radius G": 0.36,
    "SSS radius B": 0.18,
    "Clearcoat": 0.06,
}.items():
    g.inputs[k_].default_value = v_
O = S.node_tree
H = O.nodes.new("ShaderNodeVertexColor")
H.layer_name = "shine"
mr = O.nodes.new("ShaderNodeMapRange")
O.links.new(H.outputs[0], mr.inputs[0])
mr.inputs[3].default_value = 0.58
mr.inputs[4].default_value = 0.35
O.links.new(mr.outputs[0], g.inputs["Roughness"])
for x in N_:
    if x.type == "BSDF_PRINCIPLED":
        x.subsurface_method = "RANDOM_WALK"


# --- eyes: wet ---
def tint(tr, bs):
    s = bs.inputs["Base Color"]
    if not s.links:
        return
    src = s.links[0].from_socket
    x = tr.nodes.new("ShaderNodeHueSaturation")
    x.inputs["Hue"].default_value = 0.525
    x.inputs["Saturation"].default_value = 0.92
    x.inputs["Value"].default_value = 0.95
    g = tr.nodes.new("ShaderNodeRGBCurve")
    g.mapping.update()
    tr.links.new(src, x.inputs["Color"])
    tr.links.new(x.outputs[0], g.inputs["Color"])
    tr.links.new(g.outputs[0], s)


for mt in eyes.data.materials:
    for x in mt.node_tree.nodes:
        if x.type == "BSDF_PRINCIPLED":
            x.inputs["Roughness"].default_value = 0.12
            tint(mt.node_tree, x)
            x.inputs["Coat Weight"].default_value = 0.45
            x.inputs["Specular IOR Level"].default_value = 0.22
            x.inputs["Coat Roughness"].default_value = 0.02
print("PAINTED", round(time.time() - T0))
# --- hair that lies --- (kit's fur paints "Col")
col = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
E_ = kdtree.KDTree(int((ear > 0.3).sum()) or 1)
for i in np.nonzero(ear > 0.3)[0]:
    E_.insert(me.vertices[int(i)].co, int(i))
E_.balance()
clear = lambda p: E_.find(p)[2] > 0.0035
hair = lambda p: mix(HAIR, BROWN, random.random() * 0.8) if random.random() < 0.8 else (0.085, 0.062, 0.052)
Q = float(os.environ.get("HAIR", "1"))


def brow_flow(p):
    s_ = 1 if p.x > 0 else -1
    ax = abs(p.x)
    q = p - C
    rise = 2.6 * lo(0.011, 0.024, ax) + 0.35 * lo(0.018, 0.036, ax) - 0.55 * step(0.034, 0.050, ax)
    line = 0.0202 + 0.0044 * step(0.008, 0.034, ax) - 0.0064 * step(0.042, 0.068, ax)
    return Vector((s_ * 1.0, -0.15, rise - 60 * (q.z - line) * step(0.014, 0.026, ax)))


fur(
    h,
    lambda p: mix(HAIR, (0.075, 0.042, 0.028), 0.25 + 0.75 * random.random()),
    int(9000 * Q),
    lambda p: 0.0082 * (0.55 + 0.45 * lo(0.036, 0.056, abs(p.x))) if random.random() < brow(p - C) * 1.05 else 0,
    brow_flow,
    lift=0.07,
    width=0.00011,
    lock=30,
    gather=0.12,
    droop=0,
    floor=-1,
    tip=0.01,
    combed=0.85,
    where=lambda p: brow(p - C, 1.2) > 0.02,
)


def fade_len(p):
    f = fade(p - C)
    return 0 if random.random() > f**0.75 or not clear(p) else 0.0011 + 0.0085 * f**2


dyed = lambda p: mix(
    hair(p), (0.150, 0.026, 0.013), 0.9 * step(0.052, 0.072, (p - C).z + 0.018 * step(-0.02, -0.09, (p - C).y))
)
fur(
    h,
    dyed,
    int(105000 * Q),
    fade_len,
    lambda p: Vector((0, -0.5, -1)),
    lift=0.22,
    width=0.00016,
    gather=0.05,
    floor=-1,
    tip=0.01,
    combed=0.5,
    where=lambda p: fade(p - C) > 0.01,
)


def beard_len(p):
    q = p - C
    b_ = beard(q)
    if random.random() > b_**0.8 * 1.05 or not clear(p):
        return 0
    if abs(q.x) < 0.040 and q.z > MEET + 0.001 - abs(q.x) * 0.12 and q.y > 0.045:
        return 0.0090 * random.uniform(0.75, 1.1)
    f = (
        0.0026
        + 0.0135 * step(0.35, 1.0, b_) * step(-0.030, -0.080, q.z)
        + 0.0125 * step(-0.080, -0.108, q.z) * lo(0.026, 0.070, abs(q.x))
    )
    return f * random.uniform(0.55, 1.08)


def beard_flow(p):
    q = p - C
    low = step(-0.075, -0.110, q.z)
    wave = noise.noise_vector(p * 210) * 1.05 * step(-0.040, -0.075, q.z)
    if abs(q.x) < 0.040 and q.z > MEET + 0.001 - abs(q.x) * 0.12 and q.y > 0.045:
        return Vector((q.x * 80, 0.12, -0.62)) + noise.noise_vector(p * 260) * 0.25
    return wave + Vector((q.x * (9 - 7 * low), 0.15 * (1 - low), -1))


def lips(p):
    # Only the lower lip is kept clear: the moustache hangs over the upper one.
    q = p - C
    return q.y > 0.04 and (abs(q.x) / LIP) ** 2 + ((q.z - MEET + 0.0052) / 0.0066) ** 2 < 1


fur(
    h,
    hair,
    int(60000 * Q),
    beard_len,
    beard_flow,
    lift=0.42,
    width=0.00027,
    lock=14,
    gather=0.36,
    droop=0.7,
    combed=0.25,
    floor=-1,
    tip=0.018,
    where=lambda p: beard(p - C) > 0.62,
    avoid=lips,
)
# Where it thins out, finer hairs and more of them: thick short ones read as flecks.
fur(
    h,
    hair,
    int(80000 * Q),
    beard_len,
    beard_flow,
    lift=0.30,
    width=0.00013,
    lock=14,
    gather=0.18,
    droop=0.7,
    combed=0.25,
    floor=-1,
    tip=0.018,
    where=lambda p: 0.015 < beard(p - C) < 0.70,
    avoid=lips,
)
print("FUR", round(time.time() - T0))


# --- the beard's curls ---
def curl(p, nn, axis, L, r, turns, strands, spread, color, radius, sag, steps=22):
    a = axis.orthogonal().normalized()
    b_ = axis.cross(a)
    ph, hd = random.uniform(0, math.tau), random.choice((1, -1))
    out = []
    for _ in range(strands):
        ox, oy = random.gauss(0, spread), random.gauss(0, spread)
        sl, re = random.gauss(0, 0.09), random.uniform(0.86, 1.05)
        pts = []
        for i in range(steps + 1):
            t_ = i / steps * re
            w = ph + sl + hd * t_ * turns * math.tau
            gr = min(t_ * 3, 1) * (1 - 0.25 * t_)
            pts.append(
                p
                - nn * 0.0015
                + axis * (L * t_ + oy * math.sin(t_ * 3))
                + (a * math.cos(w) + b_ * math.sin(w)) * (r * gr + ox)
                + Vector((0, 0.25, -1)) * L * sag * t_ * t_
            )
        out.append((pts, radius, color(), 0.65))
    return out


bp = [
    (v.co.copy(), v.normal.copy())
    for v in me.vertices
    if ear[v.index] < 0.05
    and beard(v.co - C) > 0.6
    and E_.find(v.co)[2] > 0.015
    and not lips(v.co)
    and not (abs((v.co - C).x) < 0.042 and (v.co - C).z > MEET - 0.003 and (v.co - C).y > 0.04)
]
BR = spaced(bp, 0.0036)
lines = []
for p, nn in BR:
    q = p - C
    b_ = beard(q)
    low = step(-0.070, -0.105, q.z)
    if random.random() > b_:
        continue
    c0 = random.random()
    axis = (nn * 0.65 + Vector((random.gauss(0, 0.35), random.gauss(0.05, 0.3), -0.6 - 0.3 * low))).normalized()
    lines += curl(
        p,
        nn,
        axis,
        random.uniform(0.010, 0.0165) * (0.7 + 0.45 * low),
        random.uniform(0.0014, 0.0027),
        random.uniform(1.2, 2.1),
        int(6 * Q) + 1,
        0.0005,
        lambda: mix(HAIR, BROWN, 0.2 + 0.7 * c0 + random.uniform(-0.1, 0.2)),
        0.00021,
        0.12,
        16,
    )
bc = wires("coat_beard", lines)
print("LOCKS", len(BR), round(time.time() - T0))


def hairmat(name, rough, spec, obs):
    k = material(name, rough, True)
    bs = next(x for x in k.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
    bs.inputs["Specular IOR Level"].default_value = spec
    for o in obs:
        o.data.materials.clear()
        o.data.materials.append(k)


hairmat("dark", 0.62, 0.10, [bc] + [o for o in bpy.data.objects if o.name.startswith("coat_man")])


# --- metal ---
def ring(at, r, k):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=k, major_segments=40, minor_segments=12)
    o = bpy.context.object
    o.data.transform(Matrix.Translation(at) @ Matrix.Rotation(math.pi / 2 + random.uniform(-0.1, 0.1), 4, "Y"))
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


steel = bpy.data.materials.new("steel")
steel.use_nodes = True
bs = next(x for x in steel.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
bs.inputs["Metallic"].default_value = 1
bs.inputs["Roughness"].default_value = 0.18
bs.inputs["Base Color"].default_value = (0.75, 0.75, 0.78, 1)
for s_ in (1, -1):
    lobe = min(
        (v.co for v in me.vertices if ear[v.index] > 0.5 and v.co.x * s_ > abs(side.x) + 0.004), key=lambda c: c.z
    )
    ring(lobe + Vector((0, 0, -0.0035)), 0.0070, 0.0013).data.materials.append(steel)
tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons])
wg = P("wing")
b_, t_ = P("base"), P("tip")
under = [
    v.co
    for v in me.vertices
    if abs(v.co.x) < 0.0018 and b_.y - 0.001 < v.co.y < t_.y and b_.z - 0.003 < v.co.z < t_.z + 0.004
]
sep = min(under, key=lambda c: abs(c.y - (b_.y + 0.45 * (t_.y - b_.y))) + 0.6 * (c.z - b_.z))
at_ = Vector((0, sep.y, sep.z - 0.0022))
r_ = ring(at_, 0.0046, 0.00080)
r_.data.materials.append(steel)
r_.name = "septum"
r_.data.transform(Matrix.Translation(at_) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Translation(-at_))
print("SEPTUM", [round(x, 4) for x in at_], "base", [round(x, 4) for x in b_], "tip", [round(x, 4) for x in t_])
near = tree.find_nearest(Vector((-abs(wg.x), wg.y + 0.002, wg.z + 0.003)))
st = ball(near[0] + near[1] * 0.0006, (0.0013,) * 3)
st.data.materials.append(steel)
st.data.polygons.foreach_set("use_smooth", [True] * len(st.data.polygons))
rig.name = "rig"
bpy.context.scene["lip"] = list(P("lip"))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("DONE", round(time.time() - T0))
