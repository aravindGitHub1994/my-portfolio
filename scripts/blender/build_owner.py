"""The figure, modelled by script (ADR-018): the head here, the rest in
`owner_body.py`.

  blender --background --factory-startup --python scripts/blender/build_owner.py -- <out-dir>

Head-local space, as in `buildHead.ts`: the origin is the neck pivot and the
skull's centre is 0.105 above it. The proportions are measured from the owner's
headshots. A little of both lips shows under the moustache:
the owner asked for that on 2026-12-23, in place of plan-0013's no mouth. The eyes are
their own object, and so are the lids, so the blink can stay in code.
"""
import math
import os
import random
import sys
import time

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import owner_body  # noqa: E402
from kit import (ball, dress, export_web, flat, fur, join, lighten, material, melt, mix, paint, step, studio, surface, wires)  # noqa: E402

OUT = sys.argv[-1]
random.seed(1994)
bpy.ops.wm.read_factory_settings(use_empty=True)

SKIN, WARM, SHADE = (0.420, 0.198, 0.104), (0.465, 0.185, 0.105), (0.235, 0.098, 0.052)
HAIR, BROWN = (0.014, 0.010, 0.009), (0.040, 0.022, 0.015)
RED, COPPER = (0.085, 0.012, 0.008), (0.230, 0.034, 0.018)  # the curls are dyed; the sides are not
C = Vector((0, 0, 0.105))
CLOCK = time.time()
THIN = 5 if os.environ.get("QUICK") else 1  # less hair, for trying a shape
EYE = Vector((0.0298, 0, -0.0010))  # its depth is found from the skin, below
EYE_R = 0.0158
LIP, MEET = 0.0230, -0.0700  # half the mouth's width, and the height where the lips meet


def at(x, y, z):
    return C + Vector((x, y, z))


def hairline(q):
    """How far a point on the scalp is above the hair's edge; positive is hair."""
    ax = abs(q.x)
    # Across the brow, rounding off at the corners, then down to the sideburn.
    front = 0.080 - 0.050 * step(0.034, 0.070, ax)
    edge = front + (-0.062 - front) * step(0.045, -0.015, q.y)
    if ax > 0.06 and -0.022 < q.y < 0.014:
        edge = max(edge, 0.020)  # clear of the ear
    if ax > 0.055 and 0.014 <= q.y < 0.036:
        edge = -0.04
    return q.z - edge


def mouth(q):
    """0 to 1: the bare skin round the lips, pointed at the corners."""
    if q.y < 0.05:
        return 0
    return step(1.12, 0.88, (abs(q.x) / LIP) ** 1.6 + (abs(q.z - MEET + 0.0028) / 0.0082) ** 2)


def over_lips(p):
    """Where no hair may cross, from in front: the lips, but for the top edge of
    the upper one, which the moustache overhangs."""
    q = p - C
    return q.y > 0.04 and (abs(q.x) / LIP) ** 2 + (abs(q.z - MEET + 0.0030) / 0.0078) ** 2 < 1


def beard(q):
    """0 to 1: how much beard grows here."""
    ax = abs(q.x)
    if q.y < -0.004:
        return 0
    # The cheek line drops in a curve from the sideburn to the moustache.
    cheek = -0.072 + 0.042 * step(0.030, 0.080, ax) ** 1.5
    jaw = step(cheek + 0.005, cheek - 0.008, q.z) * step(-0.128, -0.116, q.z)
    # It ends along the jaw, lowest at the chin.
    under = -0.084 - 0.034 * step(0.000, 0.045, q.y)
    jaw *= step(under - 0.008, under, q.z)
    # The moustache: thin, falling to the corners, with a gap under the nose.
    top = -0.0475 - ax * 0.34
    lip = step(0.046, 0.036, ax) * step(top, top - 0.0065, q.z) * step(0.04, 0.05, q.y) * (0.45 + 0.55 * step(0.0005, 0.0045, ax))
    # Skin shows either side of the tuft below the lip.
    lip *= 1 - 0.8 * step(0.0045, 0.0085, ax) * step(0.0210, 0.0160, ax) * step(MEET - 0.0100, MEET - 0.0125, q.z) * step(MEET - 0.0230, MEET - 0.0180, q.z)
    return max(jaw, lip) * (1 - mouth(q))


def in_brow(q, wide):
    """Thick, close over the eye, arching late and thinning at both ends."""
    ax = abs(q.x)
    line = 0.0190 + 0.0036 * step(0.010, 0.036, ax) - 0.0085 * step(0.038, 0.058, ax)
    thick = 0.0042 * step(0.060, 0.032, ax) * step(0.005, 0.017, ax) + 0.0006
    return q.y > 0.040 and 0.0090 < ax < 0.051 and abs(q.z - line) < thick * wide


def skin(p):
    q = p - C
    c = mix(SKIN, WARM, 0.6 * step(0.03, 0.012, (q - Vector((0, 0.112, -0.033))).length))
    c = mix(c, WARM, 0.5 * step(0.080, 0.092, abs(q.x)))
    for s in (1, -1):
        d = (q - Vector((s * EYE.x, 0.083, EYE.z - 0.002))).length
        c = mix(c, SHADE, 0.36 * step(0.024, 0.011, d))
        # Nostrils, and the dark under his eyes.
        n = Vector(((q.x - s * 0.0078) / 0.0046, 0, (q.z + 0.0442) / 0.0024)).length
        c = mix(c, (0.040, 0.016, 0.012), 0.65 * step(1.1, 0.5, n) * step(0.05, 0.07, q.y))
        d = Vector((q.x - s * (EYE.x - 0.003), 0, (q.z - EYE.z + 0.0115) * 1.7)).length
        c = mix(c, (0.150, 0.066, 0.045), 0.55 * step(0.021, 0.006, d) * step(0.03, 0.05, q.y))
    c = mix(c, SHADE, 0.25 * step(-0.10, -0.125, q.z))
    # The sides are cut short, fading out toward the ear and the nape.
    c = mix(c, HAIR, (0.38 + 0.52 * step(-0.030, 0.060, q.z)) * step(-0.004, 0.006, hairline(q)))
    if in_brow(q, 0.9):
        c = mix(c, HAIR, 0.45)
    if q.y > 0.05 and abs(q.x) < LIP:
        # A thin upper lip with a dip in the middle, a fuller lower one, and the
        # dark line where they meet.
        w = 1 - (abs(q.x) / LIP) ** 2
        meet = MEET + 0.0008 * math.cos(q.x * 420) - 0.0010 * (1 - w)
        top = meet + 0.0060 * w - 0.0010 * math.exp(-(q.x / 0.0030) ** 2)
        low = meet - 0.0100 * w ** 0.7
        lips = step(low - 0.0008, low + 0.0010, q.z) * step(top + 0.0008, top - 0.0008, q.z)
        c = mix(c, (0.300, 0.112, 0.092) if q.z > meet else (0.440, 0.170, 0.145), 0.85 * lips)
        c = mix(c, (0.055, 0.020, 0.016), 0.85 * step(0.0016, 0.0005, abs(q.z - meet)))
    return mix(c, HAIR, 0.85 * beard(q))


# First, while the scene is small: every step is slower with the hair in it.
tee, sleeves, arms, legs, watch = owner_body.build(SKIN, WARM, SHADE)
print("TIME body", round(time.time() - CLOCK))

B = [
    ball(at(0, -0.016, 0.036), (0.0815, 0.0980, 0.0800)),
    ball(at(0, -0.030, 0.000), (0.0720, 0.0740, 0.0640)),
    ball(at(0, 0.020, -0.012), (0.0780, 0.0700, 0.0880)),
    ball(at(0, 0.018, -0.060), (0.0700, 0.0620, 0.0480)),
    ball(at(0, 0.032, -0.086), (0.0540, 0.0430, 0.0320)),
    # The neck, widening a little toward the shoulders. It stops there: shoulders of
    # skin came through the shirt, whose collar is close.
    *[ball(at(0, -0.022 + min(k, 5) * 0.0012, -0.050 - k * 0.010), (0.0540 + 0.00008 * k * k, 0.0475 + 0.00004 * k * k, 0.0280)) for k in range(14)],
    ball(at(0, 0.0240, -0.1330), (0.0100, 0.0100, 0.0130)),
]


def swell(q, x, z, sx, sz, power=2):
    return math.exp(-(abs(q.x - x) / sx) ** power - (abs(q.z - z) / sz) ** power)


def nose(q):
    """Height of the nose above the face: a soft bridge running into a round tip."""
    if not -0.056 < q.z < 0.030:
        return 0
    down = min(max((0.008 - q.z) / 0.0425, 0), 1)  # 0 between the eyes, 1 at the tip
    bridge = (0.0070 + 0.0098 * down) * step(0.024, 0.004, q.z) * step(-0.0480, -0.0340, q.z)
    bridge *= math.exp(-(abs(q.x) / (0.0072 + 0.0030 * down)) ** 2)
    # From the side his tip is 13 mm in front of his lips.
    ball_ = 0.0196 * math.sqrt(max(1 - ((q.z + 0.0350) / 0.0150) ** 2, 0)) * math.exp(-(abs(q.x) / 0.0114) ** 2.4)
    return (bridge ** 4 + ball_ ** 4) ** 0.25


def sculpt(p):
    """The face as gentle swells and hollows on a plain head. Joined balls left
    a ridge at every seam, which read as carved wood."""
    q = p - C
    a = Vector((abs(q.x), q.y, q.z))
    out = nose(q)
    out += 0.0150 * swell(a, 0.0140, -0.0375, 0.0066, 0.0066)  # nostril wings
    out -= 0.0034 * swell(a, 0.0104, -0.0290, 0.0030, 0.0055)  # the crease above them
    out -= 0.0125 * swell(a, EYE.x, EYE.z, 0.0190, 0.0115)  # sockets, deep set
    out -= 0.0058 * swell(a, 0.0140, -0.0020, 0.0060, 0.0140)  # beside the bridge
    out += 0.0070 * swell(a, 0.0270, 0.0205, 0.0270, 0.0090)  # brow
    out += 0.0030 * swell(a, 0.0, 0.0220, 0.0130, 0.0090)  # and between them
    out += 0.0035 * swell(a, 0.0, 0.0600, 0.0480, 0.0260)  # a full forehead
    out += 0.0016 * swell(a, EYE.x - 0.002, -0.0165, 0.0130, 0.0045)  # under the eye
    out += 0.0050 * swell(a, 0.0470, -0.0250, 0.0220, 0.0160)  # cheekbone
    out -= 0.0022 * swell(a, 0.0270, -0.0480, 0.0060, 0.0100)  # nose-to-mouth fold
    out += 0.0135 * swell(a, 0.0, -0.0660, 0.0330, 0.0200)  # over the teeth
    out += 0.0030 * swell(a, 0.0, MEET + 0.0032, 0.0165, 0.0028)  # upper lip
    out += 0.0052 * swell(a, 0.0, MEET - 0.0052, 0.0145, 0.0042)  # lower lip
    out -= 0.0026 * swell(a, 0.0, MEET - 0.0002, 0.0190, 0.0013)  # between them
    out -= 0.0008 * swell(a, 0.0, MEET - 0.0140, 0.0150, 0.0040)  # and the hollow below
    out += 0.0095 * swell(a, 0.0, -0.1000, 0.0280, 0.0150)  # chin
    return out


head = melt("ownerHead", B, skin, voxel=0.0019, smooth=44, tris=90000)
for v in head.data.vertices:
    if v.co.y > 0.02:
        v.co.y += sculpt(v.co) * step(0.02, 0.045, v.co.y)
head.data.update()
m = head.modifiers.new("s", "SMOOTH")
m.factor, m.iterations = 0.5, 2
m = head.modifiers.new("d", "DECIMATE")
m.ratio = min(34000 / len(head.data.polygons), 1)
for n in ("s", "d"):
    bpy.ops.object.modifier_apply(modifier=n)
head.data.color_attributes.remove(head.data.color_attributes[0])
paint(head, skin)
tree = BVHTree.FromPolygons([v.co for v in head.data.vertices], [p.vertices[:] for p in head.data.polygons])
tip = tree.ray_cast(C + Vector((0, 0.3, -0.0350)), Vector((0, -1, 0)))[0]

bits = []
for s in (1, -1):
    # Ear: a shallow bowl with a rolled rim and a lobe.
    rim = []
    for k in range(33):
        a = -0.75 + k / 32 * 4.0
        rim.append(ball((0, 0.0165 * math.cos(a) * (1 if a < 2.4 else 0.9), 0.0275 * math.sin(a) + 0.004), (0.0042, 0.0042, 0.0042)))
    rim += [ball((-s * 0.004, 0, 0.003), (0.0030, 0.0145, 0.0250)), ball((0, 0.006, -0.0235), (0.0042, 0.0078, 0.0090)),
            ball((0, 0.0125, -0.002), (0.0040, 0.0040, 0.0070))]
    e = melt("ear", rim, lambda p: WARM, voxel=0.0016, smooth=3, tris=1400)
    e.data.transform(Matrix.Translation(at(s * 0.0830, -0.012, -0.0120)) @ Matrix.Rotation(s * 0.38, 4, "Z") @ Matrix.Rotation(-0.12, 4, "X") @ Matrix.Scale(1.12, 4))
    bits.append(e)


def ring(name, center, r, thick, turn=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=28, minor_segments=8)
    o = bpy.context.object
    o.name = name
    m = Matrix.Translation(center) @ (turn or Matrix())
    o.data.transform(m)
    for a in o.data.color_attributes:
        o.data.color_attributes.remove(a)
    n = o.data.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for d in n.data:
        d.color = (0.62, 0.62, 0.65, 1)
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


side_on = Matrix.Rotation(math.pi / 2, 4, "Y")
metal = [
    ring("hoopR", at(0.0870, -0.010, -0.0545), 0.0078, 0.0016, side_on),
    ring("hoopL", at(-0.0870, -0.010, -0.0545), 0.0078, 0.0016, side_on),
]
# The stud in his left nostril.
side = tree.ray_cast(C + Vector((-0.0175, 0.3, -0.0345)), Vector((0, -1, 0)))[0]
metal.append(flat(side, (0.0019, 0.0019, 0.0019), (0.90, 0.90, 0.95)))
join(metal[0], metal[1:])

# Eyes, and lids cut from a slightly larger ball: relaxed, a third closed.
eyes, lids, CENTRES = [], [], []
for s in (1, -1):
    front = tree.ray_cast(C + Vector((s * EYE.x, 0.3, EYE.z)), Vector((0, -1, 0)))[0]
    e = Vector((front.x, front.y - EYE_R + 0.0076, front.z))
    CENTRES.append(e)
    look = Vector((s * 0.01, 1, 0.0)).normalized()
    turn = look.to_track_quat("Y", "Z").to_euler()
    r = EYE_R
    eyes += [
        flat(e, (r, r, r), (0.40, 0.345, 0.315), turn, 40),
        flat(e + look * r * 0.40, (r * 0.76, r * 0.645, r * 0.76), (0.036, 0.015, 0.008), turn, 40),
        flat(e + look * r * 0.80, (r * 0.32, r * 0.258, r * 0.32), (0.003, 0.002, 0.002), turn, 40),
        flat(e + look * r * 1.045 + Vector((0.0020, 0, 0.0016)), (0.0009, 0.0005, 0.0009), (1, 1, 1), turn),
    ]
    for upper in (1, 0):
        V, F, Col = [], [], []
        rows, cols, R = 10, 22, r * 1.07
        for i in range(rows + 1):
            for j in range(cols + 1):
                u = (j / cols * 2 - 1) * 1.42
                # The opening is an almond: widest a little inside the middle.
                almond = max(math.cos(u * 1.12), 0) ** 0.70
                edge = (0.350 * almond) if upper else (-0.300 * almond)
                far = 1.5 if upper else -1.4
                v = edge + (far - edge) * i / rows
                V.append(e + Vector((R * math.sin(u) * math.cos(v), R * math.cos(u) * math.cos(v), R * math.sin(v))))
                Col.append(HAIR if i == 0 and upper else mix(SHADE, SKIN, step(0, 5, i) * 0.55 + 0.1))
        for i in range(rows):
            for j in range(cols):
                a = i * (cols + 1) + j
                q = (a, a + 1, a + cols + 2, a + cols + 1)
                F.append(q[::-1] if upper else q)
        lids.append(surface("lid", V, F, Col))
join(eyes[0], eyes[1:])
eyes[0].name = "ownerEyes"
# The two upper lids turn when he blinks; the lower ones never move.
uppers, lower = [lids[0], lids[2]], lids[1]
join(lower, [lids[3]])

# --- Hair that lies: brows, beard, and the short faded sides ------------------


def brow_len(p):
    return 0.0062 if in_brow(p - C, 1) else 0


def beard_len(p):
    q = p - C
    b = beard(q)
    if b < random.uniform(0.15, 0.7):
        return 0
    if abs(q.x) < 0.036 and q.z > MEET + 0.004 - abs(q.x) * 0.2 and q.y > 0.05:
        return 0.0045 + 0.0045 * step(0.006, 0.022, abs(q.x))  # the moustache, clear of the lip
    # Longest at the point of the chin; short underneath, only filling the shape.
    full = 0.0095 + 0.0150 * step(-0.045, -0.095, q.z) * step(-0.005, 0.040, q.y)
    # Shorter toward the sides, so it ends in a round and not a straight cut.
    full *= 1 - 0.55 * step(0.012, 0.056, abs(q.x)) * step(-0.080, -0.105, q.z)
    return full * (1 - 0.45 * step(-0.112, -0.120, q.z))


def beard_flow(p):
    q = p - C
    if q.z > MEET + 0.004 - abs(q.x) * 0.2 and abs(q.x) < 0.036 and q.y > 0.05:
        return Vector((q.x * 90, 0.1, -0.60))  # moustache, parting at the middle
    # Combed: back from the mouth and down the cheek, gathering in under the chin.
    low = step(-0.075, -0.110, q.z)
    wave = noise.noise_vector(p * 170) * 0.55 * step(-0.045, -0.080, q.z)  # it curls
    return wave + Vector((q.x * (12 - 10 * low), 0.20 * (1 - low) * (1 - round_mouth(q)), -1))


def round_mouth(q):
    """1 beside the lips, fading to 0 at the cheeks and the point of the beard."""
    if q.y < 0.03:
        return 0
    return step(1.0, 0.6, math.hypot(q.x / 0.050, (q.z - MEET + 0.002) / 0.026))


def beard_hug(p):
    """Close to the face round the mouth; free to stand full further out."""
    near = round_mouth(p - C)
    q = p - C
    # The chin hangs free: pressed to the skin there it would curl under.
    if q.z < -0.108:
        return None
    return 0.0040 + 0.0110 * (1 - near) + 0.0250 * step(-0.074, -0.106, q.z)


def fade_len(p):
    q = p - C
    h = hairline(q)
    if h < 0.001 or random.random() > 0.35 + 0.65 * step(-0.030, 0.050, q.z):
        return 0
    if q.z > 0.070:
        return 0.014  # the undergrowth between the curls
    return 0.0030 + 0.0060 * step(0.02, 0.07, q.z)


coat = lambda p: mix(HAIR, BROWN, random.random() * 0.6)  # noqa: E731
fur(head, coat, 9000, brow_len, lambda p: Vector((p.x * 40, 0, 0.30)), lift=0.10, width=0.00034, gather=0.1, droop=0, floor=-1, tip=0.0,
    where=lambda p: (p - C).y > 0.045 and 0.004 < (p - C).z < 0.036)
fur(head, coat, 46000 // THIN, beard_len, beard_flow, lift=0.55, width=0.00048, lock=16, gather=0.42, droop=0.8, combed=0.2, floor=-1, tip=0.014,
    where=lambda p: beard(p - C) > 0.05, avoid=over_lips, hug=beard_hug)
# Dyed as far down as the curls hang, so no black shows between them.
dyed = lambda p: mix(coat(p), RED, 0.85 * step(0.052, 0.074, (p - C).z + 0.040 * step(-0.02, -0.09, (p - C).y)))  # noqa: E731
fur(head, dyed, 15000 // THIN, fade_len, lambda p: Vector((0, -0.4, -1)), lift=0.30, width=0.00045, gather=0.1, floor=-1, tip=0.0,
    where=lambda p: hairline(p - C) > -0.004)

# --- Curls: big loose ringlets, each a lock of strands turning together --------

me = head.data
top = [(v.co.copy(), v.normal.copy()) for v in me.vertices
       if hairline(v.co - C) > 0.003 and (v.co - C).z > 0.062 - 0.040 * step(-0.02, -0.09, (v.co - C).y)]
random.shuffle(top)
roots = []
for p, n in top:
    if all((p - r).length > 0.0112 for r, _ in roots):
        roots.append((p, n))
STEPS, STRANDS = 24, 12
lines = []
for p, n in roots:
    q = p - C
    full = 0.32 + 0.68 * step(0.050, 0.098, q.z) * (1 - 0.35 * step(-0.02, -0.09, q.y))
    r = random.uniform(0.0080, 0.0110) * (0.6 + 0.4 * full)
    L = random.uniform(0.030, 0.044) * full
    turns = random.uniform(1.5, 2.3)
    axis = (n * 0.8 + Vector((random.gauss(0, 0.45), random.gauss(0.25, 0.45), 0.25))).normalized()
    a = axis.orthogonal().normalized()
    b = axis.cross(a)
    phase, hand = random.uniform(0, math.tau), random.choice((1, -1))
    tone = random.random()
    for _ in range(STRANDS):
        # Strands sit side by side in the lock, spreading in its middle.
        ox, oy = random.gauss(0, 0.0011), random.gauss(0, 0.0011)
        slip, reach = random.gauss(0, 0.06), random.uniform(0.90, 1.04)
        pts = []
        for i in range(STEPS + 1):
            t = i / STEPS * reach
            w = phase + slip + hand * t * turns * math.tau
            grow = min(t * 3.0, 1) * (1 - 0.25 * t)
            spread = 0.5 + 0.8 * math.sin(min(t, 1) * math.pi)
            round_ = (a * math.cos(w) + b * math.sin(w)) * (r * grow + ox * spread)
            sag = Vector((0, 0.30, -1)) * L * 0.38 * t * t
            pts.append(p - n * 0.002 + axis * (L * t + oy * spread) + round_ + sag)
        lines.append((pts, 0.00078, mix(RED, COPPER, 0.15 + 0.6 * tone + random.uniform(-0.1, 0.1)), 0.7))
heads = len(lines)

# --- The beard's own curls: small, tight, and all over it ----------------------

curly = [(v.co.copy(), v.normal.copy()) for v in me.vertices if beard(v.co - C) > 0.55 and not over_lips(v.co)
         and not ((v.co - C).z > MEET - 0.002 and abs((v.co - C).x) < 0.040 and (v.co - C).y > 0.04)]
random.shuffle(curly)
sown = []
for p, n in curly:
    if all((p - r).length > 0.0056 for r, _ in sown):
        sown.append((p, n))
for p, n in sown:
    q = p - C
    low = step(-0.070, -0.105, q.z)
    L = random.uniform(0.012, 0.017) * (0.75 + 0.40 * low * step(0.060, 0.020, abs(q.x))) * (1 - 0.45 * step(-0.108, -0.122, q.z))
    axis = (n * 0.75 + Vector((random.gauss(0, 0.35), random.gauss(0.05, 0.3), -0.55 - 0.3 * low))).normalized()
    a = axis.orthogonal().normalized()
    b = axis.cross(a)
    r, turns = random.uniform(0.0018, 0.0031), random.uniform(1.3, 2.2)
    phase, hand, tone = random.uniform(0, math.tau), random.choice((1, -1)), random.random()
    for _ in range(9):
        ox, slip, reach = random.gauss(0, 0.0006), random.gauss(0, 0.10), random.uniform(0.85, 1.05)
        pts = []
        for i in range(STEPS + 1):
            t = i / STEPS * reach
            w = phase + slip + hand * t * turns * math.tau
            grow = min(t * 2.5, 1)
            pts.append(p + n * 0.0005 + axis * L * t + (a * math.cos(w) + b * math.sin(w)) * (r * grow + ox))
        lines.append((pts, 0.00040, mix(HAIR, BROWN, 0.1 + 0.5 * tone + random.uniform(-0.1, 0.1)), 0.6))
curls = wires("coat_curls", lines)
print("BEARD LOCKS", len(sown))
print("LOCKS", len(roots))

join(head, bits)

lid_m = material("lid", 0.55, True)
hair_m = material("hair", 0.78, True)
skin_m, cloth_m = material("skin", 0.55, False), material("cloth", 0.88, True)
dress({
    head: skin_m,
    eyes[0]: material("eye", 0.08, False),
    **{o: lid_m for o in (*uppers, lower)},
    metal[0]: material("metal", 0.25, False, 1.0),
    watch: material("watch", 0.35, False),
    curls: hair_m,
    **{o: skin_m for o in arms.values()},
    **{o: cloth_m for o in (tee, *sleeves, *legs)},
    **{o: hair_m for o in bpy.data.objects if o.name.startswith("coat_ownerHead")},
})

if not os.environ.get("WEB"):
    for k, o in arms.items():
        o.data.normals_split_custom_set_from_vertices(owner_body.facing(o, 1 if "R" in k else -1))

# The tattoos, for the pictures: the room paints the same drawing itself.
for side, s in (("R", 1), ("L", -1)):
    arm = arms[f"forearm{side}"]
    owner_body.wrap_forearm(arm, s)
    ink = os.path.join(OUT, f"tattoo{side}.png")
    if not os.path.exists(ink):
        continue
    m = material(f"tattooed{side}", 0.55, False)
    t = m.node_tree
    pic = t.nodes.new("ShaderNodeTexImage")
    pic.image = bpy.data.images.load(ink)
    pic.extension = "CLIP"
    # Ink sits under the skin, so it never quite covers it.
    fade = t.nodes.new("ShaderNodeMath")
    fade.operation = "MULTIPLY"
    fade.inputs[1].default_value = 0.88
    blend = t.nodes.new("ShaderNodeMix")
    blend.data_type = "RGBA"
    shader = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    under = shader.inputs["Base Color"].links[0].from_socket
    t.links.new(pic.outputs["Alpha"], fade.inputs[0])
    t.links.new(fade.outputs[0], blend.inputs[0])
    t.links.new(under, blend.inputs[6])
    t.links.new(pic.outputs["Color"], blend.inputs[7])
    t.links.new(blend.outputs[2], shader.inputs["Base Color"])
    arm.data.materials.clear()
    arm.data.materials.append(m)

if os.environ.get("WEB"):
    # What the room loads, in place of the pictures (`npm run figure`).
    for o, tris in (
        (head, 15000), (tee, 9000), (legs[0], 1200), (watch, 1800), (eyes[0], 5000), (metal[0], 900), (lower, 300),
        *[(o, 260) for o in uppers], *[(o, 1700) for o in sleeves],
        *[(o, (1500, 1300, 1200)[k % 3]) for k, o in enumerate(legs[1:])],
        *[(o, 2800 if k.startswith("forearm") else 700 if k.startswith("upper") else 2600 if k.startswith("hand") else 560)
          for k, o in arms.items()],
    ):
        lighten(o, tris)
    seams = {arms[k]: owner_body.split_seam(arms[k]) for k in ("forearmR", "forearmL")}
    seams = {o: owner_body.facing(o, 1 if "R" in k else -1, seams.get(o)) for k, o in arms.items()}
    parts = [
        (head, "headPivot", "skin"), (eyes[0], "headPivot", "eye"), (lower, "headPivot", "lid"), (metal[0], "headPivot", "metal"),
        (uppers[0], "headPivot", "lidR"), (uppers[1], "headPivot", "lidL"),
        (tee, "chest", "cloth"), (legs[0], "chest", "cloth"), (watch, "elbowPivotL", "watch"),
    ]
    for k, side in enumerate("RL"):
        parts += [
            (sleeves[k], f"shoulderPivot{side}", "cloth"), (arms[f"upper{side}"], f"shoulderPivot{side}", "skin"),
            (arms[f"forearm{side}"], f"elbowPivot{side}", f"ink{side}"), (arms[f"hand{side}"], f"hand{side}", "skin"),
            *[(arms[f"finger{side}{f}"], f"finger{side}{f}", "skin") for f in range(4)],
            *[(legs[1 + k * 3 + n], f"{joint}Pivot{side}", "cloth") for n, joint in enumerate(("hip", "knee", "ankle"))],
        ]
    # A third of each lock's strands, thicker, and every other bend.
    thin = [(pts[::2], lines[0][1] * 1.75, color) for i, (pts, _, color, _) in enumerate(lines) if i < heads and i % 3 == 0]
    # Two of each in the beard: more would cost as much as his whole head of hair.
    fine = [(pts[::2], lines[0][1] * 1.75, color) for i, (pts, _, color, _) in enumerate(lines[heads:]) if i % 9 < 2]
    print("CURLS", len(thin), len(fine))
    thin += fine
    export_web(f"{OUT}/figure.bin", parts, share=0.17, widen=2.3, reach=1.3, lines=thin, normals=seams)
    print("EYES", [tuple(round(x, 4) for x in e) for e in CENTRES])
    sys.exit(0)

print("TIME all", round(time.time() - CLOCK))
print("TRIS", sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons))
bpy.ops.mesh.primitive_cylinder_add(radius=0.19, depth=0.05, location=(0, -0.045, 0.385 - 1.15))
seat = bpy.context.object
paint(seat, lambda p: (0.03, 0.03, 0.035))
seat.data.materials.append(cloth_m)
SHOTS = (
    ("front", (1.15, 2.45, 0.20), (0, 0.10, -0.40)),
    ("side", (-2.55, 0.75, 0.15), (0, 0.12, -0.40)),
    ("face", (0.45, 1.25, 0.16), (0.0, 0.05, -0.02)),
    ("head", (0.0, 1.00, 0.11), (0.0, 0.0, 0.085)),
    ("mouth", (0.10, 0.50, 0.04), (0.0, 0.05, 0.030)),
    ("profile", (1.00, 0.06, 0.11), (0.0, 0.01, 0.085)),
    ("profile-left", (-0.80, 0.62, 0.12), (0.0, 0.01, 0.085)),
    ("hands", (0.28, 0.86, 0.12), (0.0, 0.33, -0.35)),
    ("back", (1.10, -2.10, 0.35), (0, 0.05, -0.36)),
    ("right-back", (0.42, 0.50, 0.30), (0.19, 0.22, -0.35)),
    ("right-inside", (-0.42, 0.42, -0.85), (0.19, 0.22, -0.36)),
    ("left-back", (-0.46, 0.50, 0.28), (-0.19, 0.22, -0.35)),
    ("left-inside", (0.42, 0.42, -0.85), (-0.19, 0.22, -0.36)),
)
# ONLY=left-back,right-back takes just those.
only = os.environ.get("ONLY")
if only:
    for o in (tee, *legs, seat):
        o.hide_render = "inside" in only  # nothing between the lens and the arm
studio(f"{OUT}/owner", [shot for shot in SHOTS if not only or shot[0] in only.split(",")
], size=2.2, floor=-1.15)
