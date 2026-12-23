"""Nimbus and Ivy, modelled by script (ADR-018).

  blender --background --factory-startup --python scripts/blender/build_cats.py -- <nimbus|ivy> <out-dir>

Writes <cat>.bin, which the room loads (`npm run cats` puts it in public/models),
and three previews. Each part the code moves is its own object, shaped round the
joints in `cat.ts`: **the leg numbers below are that file's, and must match it.**

The markings are read off the owner's photographs. Nimbus is half Persian, half
Indian street cat: a long coat and a well-fed body, but a slim face with a long
snout, tall ears, and slender legs with short fur. Ivy is a doll-faced Persian and a dilute calico: her right side of
the face is grey, her left light brown, with a white blaze between.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import (ball, chain, dress, export_web, flat, fur, join, material, melt, mix, spring, step,  # noqa: E402
                 studio, surface, wires)

WHO, OUT = sys.argv[-2:]
NIM = WHO == "nimbus"
I = 1 if NIM else 0  # the index `RoomScene` gives each cat
random.seed(1998 + I)
bpy.ops.wm.read_factory_settings(use_empty=True)

PINK = (0.72, 0.30, 0.25)
NECK = Vector((0, 0.0425, 0.183))
HEAD = Vector((0, 0.066, 0.226))

# --- Coats ------------------------------------------------------------------

GINGER, DARK, PALE, CREAM = (0.60, 0.285, 0.090), (0.36, 0.130, 0.035), (0.80, 0.53, 0.27), (0.90, 0.75, 0.54)
BAND = (0.40, 0.125, 0.022)  # his subtle dark-orange bars
GREY, TAN, WHITE = (0.170, 0.163, 0.185), (0.60, 0.375, 0.205), (0.88, 0.85, 0.80)


def patch(p, scale, seed):
    return noise.noise(p * scale + Vector((seed, seed * 2, 0)))


def nim_body(p):
    bands = step(0.3, 0.9, math.sin(p.y * 170 + p.z * 60 + patch(p, 24, 1) * 1.6))
    c = mix(GINGER, DARK, 0.35 * bands * step(0.04, 0.11, p.z))
    # Honey and ginger run through each other in soft streaks.
    c = mix(c, PALE, 0.75 * step(-0.05, 0.35, patch(p, 30, 6)))
    c = mix(c, BAND, 0.80 * step(0.35, 0.90, math.sin(p.y * 150 + p.z * 45 + patch(p, 22, 1) * 1.2)))
    ruff = step(0.028, 0.058, p.y) * step(0.085, 0.150, p.z + patch(p, 40, 4) * 0.02) * step(0.046, 0.014, abs(p.x))
    return mix(c, CREAM, 0.85 * ruff)


def reach(x, z, a, b):
    """Distance from (x, z) to the line between a and b."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = min(max(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0), 1)
    return math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)


def nim_head(p):
    q = p - HEAD
    c = GINGER
    # The dark flame up his forehead, and the lines out from his eyes.
    brow = step(0.010, 0.022, q.z) * step(0.018, 0.012, abs(q.x))
    c = mix(c, DARK, brow * (0.35 + 0.5 * step(0.1, 0.8, math.cos(q.x * 560))))
    cheek = step(0.024, 0.032, abs(q.x)) * step(0.022, 0.008, q.z)
    c = mix(c, DARK, 0.5 * cheek * step(0.4, 0.9, math.sin(q.z * 380 + abs(q.x) * 150)))
    for s in (1, -1):
        c = mix(c, PALE, 0.9 * step(0.021, 0.013, (q - Vector((s * 0.0200, 0.037, 0.004))).length))
    # Two bars from the outer corner of the eye, down and back to the jaw.
    for a, b, wide in (((0.030, 0.003), (0.050, -0.022), 0.0058), ((0.026, -0.010), (0.040, -0.034), 0.0048)):
        c = mix(c, BAND, 0.95 * step(wide, wide * 0.45, reach(abs(q.x), q.z, a, b)) * step(-0.005, 0.008, q.y))
    m = Vector((q.x * 0.9, q.y - 0.050, (q.z + 0.025) * 1.2)).length
    return mix(c, CREAM, 0.9 * step(0.026, 0.014, m))


def nim_leg(p):
    return mix(GINGER, BAND, 0.95 * step(0.0, 0.7, math.sin(p.z * 265 + 0.4)) * step(0.018, 0.030, p.z))


k = 0.95 if NIM else 1.0
A = [Vector((x * k, y, z)) for x, y, z in ((0.03, -0.105, 0.036), (0.085, -0.112, 0.032), (0.118, -0.080, 0.028), (0.128, -0.040, 0.026))]
B = [Vector((x * k, y, z)) for x, y, z in ((0.128, -0.040, 0.026), (0.128, 0.0, 0.025), (0.116, 0.034, 0.024), (0.096, 0.060, 0.022))]


def down_tail(p):
    """How far down the tail the nearest point is, in metres."""
    best, at, gone = 9, 0, 0
    P = A + B[1:]
    for a, b in zip(P, P[1:]):
        d = b - a
        t = min(max((p - a).dot(d) / d.length_squared, 0), 1)
        off = (a + d * t - p).length
        if off < best:
            best, at = off, gone + d.length * t
        gone += d.length
    return at


def nim_tail(p):
    return mix(GINGER, BAND, 0.85 * step(0.15, 0.75, math.sin(down_tail(p) * 128)))


def ivy_body(p):
    # Saddle of grey with light-brown bands; everything low or in front is white.
    top = mix(GREY, TAN, step(0.05, 0.22, patch(p, 15, 3) + 0.28 * math.sin(p.y * 62 + 0.6)))
    edge = p.z - 0.080 - max(p.y - 0.005, 0) * 2.0 + patch(p, 20, 7) * 0.028
    return mix(WHITE, top, step(-0.008, 0.010, edge))


def ivy_head(p):
    q = p - HEAD
    split = q.x + patch(p, 45, 5) * 0.006
    c = mix(TAN, GREY, step(-0.002, 0.003, split))
    # Grey comes back round behind the brown cheek.
    c = mix(c, GREY, step(0.040, 0.052, -q.x) * step(0.016, -0.004, q.y))
    blaze = 0.0045 + 0.010 * step(0.004, -0.014, q.z)
    c = mix(c, WHITE, step(blaze + 0.004, blaze, abs(q.x)) * step(0.030, 0.018, q.z) * step(0.0, 0.02, q.y))
    m = Vector((q.x * 0.72, q.y - 0.050, (q.z + 0.020) * 1.15)).length
    c = mix(c, WHITE, step(0.029, 0.021, m))
    # The brown smudge on her chin.
    return mix(c, TAN, 0.75 * step(0.013, 0.007, (q - Vector((-0.004, 0.048, -0.037))).length))


def ivy_tail(p):
    return mix(mix(GREY, TAN, 0.30), TAN, 0.55 * step(0.0, 0.4, patch(p, 30, 9)))


if NIM:
    body_c, head_c, leg_c, paw_c, tail_c = nim_body, nim_head, nim_leg, nim_leg, nim_tail
else:
    body_c, head_c, tail_c = ivy_body, ivy_head, ivy_tail
    leg_c = paw_c = lambda p: WHITE  # noqa: E731

# --- Body -------------------------------------------------------------------

# In two parts, because he leans up on his chest to wash and she to bat, and
# because the walk stretches the body and only moves the chest.
if NIM:
    # Sitting up on his front legs, as he does in the photographs.
    lower = [
        ball((0, -0.046, 0.058), (0.074, 0.070, 0.058)),
        ball((0.053, -0.028, 0.043), (0.030, 0.054, 0.042)),
        ball((-0.053, -0.028, 0.043), (0.030, 0.054, 0.042)),
        ball((0, -0.028, 0.080), (0.065, 0.062, 0.060)),
        ball((0, -0.006, 0.104), (0.054, 0.052, 0.052), (0.45, 0, 0)),
    ]
    upper = [
        ball((0, 0.006, 0.122), (0.050, 0.046, 0.050)),
        ball((0, 0.012, 0.142), (0.044, 0.041, 0.042)),
        ball((0, 0.028, 0.126), (0.043, 0.038, 0.046)),
        ball((0, 0.040, 0.170), (0.027, 0.027, 0.030)),
        # Shoulders, to cover the tops of his legs.
        ball((0.028, 0.046, 0.124), (0.025, 0.030, 0.036)),
        ball((-0.028, 0.046, 0.124), (0.025, 0.030, 0.036)),
    ]

    def body_len(p):
        ruff = step(0.020, 0.050, p.y) * step(0.090, 0.130, p.z)
        return 0.040 + 0.012 * ruff
else:
    lower = [
        ball((0, -0.045, 0.078), (0.088, 0.088, 0.076)),
        ball((0, 0.015, 0.084), (0.072, 0.070, 0.074)),
        ball((0.050, -0.040, 0.052), (0.046, 0.068, 0.050)),
        ball((-0.050, -0.040, 0.052), (0.046, 0.068, 0.050)),
    ]
    upper = [
        ball((0, 0.034, 0.094), (0.066, 0.064, 0.070)),
        ball((0, 0.050, 0.125), (0.050, 0.046, 0.062)),
        ball((0, 0.040, 0.165), (0.042, 0.040, 0.036)),
    ]

    def body_len(p):
        return 0.038 + 0.022 * step(0.02, 0.07, p.y) * step(0.07, 0.12, p.z)

body = melt(f"catBody{I}", lower, body_c, tris=1000)
chest = melt(f"catChest{I}", upper, body_c, tris=900)


def body_flow(p):
    if p.y > 0.03:
        return Vector((p.x * 3, 0.0, -0.8))
    return Vector((p.x * 2, -1, -0.45)) if not NIM else Vector((p.x * 2, -0.6, -0.8))


for part, count in ((body, 15000), (chest, 11000)):
    fur(part, body_c, count, body_len, body_flow, lift=0.42, width=0.0007 if NIM else 0.0008)

# --- Head -------------------------------------------------------------------

if NIM:
    F = dict(eye=Vector((0.0200, 0.0310, 0.0040)), eye_r=0.0114, out=0.30, nose=Vector((0, 0.0572, -0.0120)),
             nose_r=(0.0048, 0.0030, 0.0029), mouth=Vector((0, 0.0562, -0.0220)), muzzle=0.018,
             iris=(0.42, 0.155, 0.035), ear=(0.047, 0.0215), ear_at=Vector((0.0265, -0.005, 0.0265)), ear_out=0.33)
    balls = [
        ball(HEAD, (0.0470, 0.044, 0.041)),  # slim, but a cat and not a fox
        ball(HEAD + Vector((0.022, 0.012, -0.014)), (0.0235, 0.027, 0.023)),
        ball(HEAD + Vector((-0.022, 0.012, -0.014)), (0.0235, 0.027, 0.023)),
        ball(HEAD + Vector((0, 0.034, -0.0015)), (0.0155, 0.0245, 0.0165), (-0.42, 0, 0)),
        ball(HEAD + Vector((0.0088, 0.0440, -0.0185)), (0.0140, 0.0130, 0.0105)),
        ball(HEAD + Vector((-0.0088, 0.0440, -0.0185)), (0.0140, 0.0130, 0.0105)),
        ball(HEAD + Vector((0, 0.0395, -0.0280)), (0.0115, 0.0115, 0.0085)),
    ]
else:
    F = dict(eye=Vector((0.0230, 0.0335, 0.0040)), eye_r=0.0142, out=0.26, nose=Vector((0, 0.0545, -0.0085)),
             nose_r=(0.0054, 0.0034, 0.0038), mouth=Vector((0, 0.0535, -0.0215)), muzzle=0.021,
             iris=(0.52, 0.24, 0.045), ear=(0.043, 0.0190), ear_at=Vector((0.0350, 0.000, 0.0270)), ear_out=0.50)
    balls = [
        ball(HEAD, (0.058, 0.047, 0.049)),
        ball(HEAD + Vector((0.030, 0.012, -0.015)), (0.032, 0.033, 0.030)),
        ball(HEAD + Vector((-0.030, 0.012, -0.015)), (0.032, 0.033, 0.030)),
        ball(HEAD + Vector((0, 0.036, -0.001)), (0.013, 0.0170, 0.013)),
        ball(HEAD + Vector((0.0105, 0.042, -0.018)), (0.0155, 0.0140, 0.0120)),
        ball(HEAD + Vector((-0.0105, 0.042, -0.018)), (0.0155, 0.0140, 0.0120)),
        ball(HEAD + Vector((0, 0.037, -0.030)), (0.0135, 0.0135, 0.0105)),
    ]
head = melt(f"catHead{I}", balls, head_c, voxel=0.0020, smooth=5, tris=2200)


def eye_gap(q):
    return min((q - Vector((s * F["eye"].x, F["eye"].y + 0.006, F["eye"].z))).length for s in (1, -1))


def head_len(p):
    q = p - HEAD
    r = F["eye_r"]
    if eye_gap(q) < r * 0.92 or (q - F["nose"]).length < 0.0075 or (q - F["mouth"]).length < 0.0055:
        return 0
    if eye_gap(q) < r * 1.4:
        return 0.004
    if (q - (F["nose"] + F["mouth"]) / 2).length < F["muzzle"]:
        return 0.005
    ruff = step(0.010, -0.020, q.z) * step(0.016, 0.040, abs(q.x))
    under = step(-0.024, -0.036, q.z) * step(0.045, 0.030, q.y)
    if NIM:
        return 0.0070 + 0.009 * step(0.025, -0.01, q.y) + 0.026 * max(ruff * step(0.03, 0.010, q.y), under)
    return 0.011 + 0.008 * step(0.03, 0.0, q.y) + 0.027 * max(ruff, under)


fur(head, head_c, 13000, head_len,
    lambda p: (p - (HEAD + F["nose"] + Vector((0, -0.002, 0.003)))) + Vector((0, -0.022, -0.004)),
    lift=0.30 if NIM else 0.42, width=0.0005 if NIM else 0.0006)

bits = [flat(HEAD + F["nose"], F["nose_r"], PINK),
        flat(HEAD + F["nose"] + Vector((0, -0.0002, -0.0016)), (0.0032, 0.0027, 0.0030), PINK)]
# A soft W for the mouth: a straight line there reads as a frown.
for s in (1, -1):
    for k in range(9):
        t = k / 8
        at = Vector((s * 0.0095 * t, -0.0045 * t * t, 0.0034 * t * t - 0.0014 * math.sin(t * math.pi)))
        bits.append(flat(HEAD + F["mouth"] + at, (0.0011, 0.0011, 0.0006), (0.25, 0.09, 0.06)))
# Whiskers, thick enough to be seen across a room: from the lip, and a few long
# ones standing over each eye.
hairs = []
for s in (1, -1):
    for k in range(9):
        root = HEAD + F["mouth"] + Vector((s * (0.010 + (k % 3) * 0.0022), -0.003 - (k % 3) * 0.002, 0.009 - k * 0.0013))
        go = Vector((s, 0.14 - k * 0.06, 0.42 - k * 0.11))
        hairs.append((spring(root, go, random.uniform(0.066, 0.084), Vector((0, -0.04, -0.13))), 0.00062, (1, 1, 1), 0.75))
    for k in range(5):
        root = HEAD + Vector((s * (F["eye"].x - 0.003 + k * 0.0022), F["eye"].y + 0.004, F["eye"].z + F["eye_r"] * 1.25))
        go = Vector((s * (0.25 + k * 0.22), 0.55, 1.0))
        hairs.append((spring(root, go, random.uniform(0.036, 0.052), Vector((s * 0.09, -0.06, -0.05))), 0.00048, (1, 1, 1), 0.75))
bits.append(wires("whiskers", hairs))

IRIS, PUPIL = 0.77, 0.44  # how far out each reaches, of the eye's radius


def eyeball(at, r, turn, rim, iris, pupil, around=40):
    """The front of an eye as one skin, in rings about the way it looks, so the
    iris and the pupil end in clean circles. Both swell a little, as a wet eye does."""
    def out(k):
        """How far forward the eye stands, `k` of the way from its middle to its edge."""
        dome = lambda mid, deep, wide: mid + deep * math.sqrt(max(1 - (k / wide) ** 2, 0)) if k <= wide else 0  # noqa: E731
        return max(dome(0, 0.84, 1), dome(0.13, 0.78, 0.90), dome(0.47, 0.48, 0.62))

    V, F, C = [], [], []
    turned = Euler(turn).to_matrix()
    # Each colour has its own edge ring, so none runs into the next.
    for color, rings in ((pupil, (0.02, 0.15, 0.28, 0.37, PUPIL)), (iris, (PUPIL, 0.55, 0.66, IRIS)), (rim, (IRIS, 0.87, 0.95, 1, 0.98))):
        for i, k in enumerate(rings):
            y = -0.25 if i == 4 and color == rim else out(k)
            tall = 1.04 + (0.95 - 1.04) * step(PUPIL, IRIS, k)
            for j in range(around):
                g = math.tau * j / around
                V.append(at + turned @ Vector((math.cos(g) * k * r, y * r, math.sin(g) * k * r * tall)))
                C.append(color)
                if i:
                    a, b = len(V) - 1, len(V) - 1 - j + (j + 1) % around
                    F.append((a - around, a, b, b - around))
    F.append(tuple(range(around)))
    o = surface("eye", V, F, C)
    # Outward: the room draws only the front of an eye.
    look = turned @ Vector((0, 1, 0))
    if o.data.polygons[-1].normal.dot(look) < 0:
        o.data.flip_normals()
    return o


eyes = []
for s in (1, -1):
    at = HEAD + Vector((s * F["eye"].x, F["eye"].y, F["eye"].z))
    r = F["eye_r"]
    look = Vector((s * F["out"], 1, 0.0)).normalized()
    turn = look.to_track_quat("Y", "Z").to_euler()
    eyes += [
        eyeball(at, r, turn, (0.030, 0.012, 0.008), F["iris"], (0.004, 0.003, 0.003)),
        flat(at + look * r * 0.90 + Vector((0.0026, 0, 0.0036)), (0.0016, 0.0009, 0.0016), (1, 1, 1), turn),
    ]
    if NIM:
        continue  # round and open: a lid of any kind makes him frown
    # A thin upper lid, all but level: tilted either way she looks cross or worried.
    lid = at + Vector((s * 0.0006, -0.0022, r * 0.80))
    bits.append(flat(lid, (r * 1.02, r * 0.86, r * 0.36), head_c(lid + Vector((0, 0.008, 0.004))),
                     (turn.x - 0.1, s * 0.035, turn.z)))
eye = eyes[0]
join(eye, eyes[1:])
eye.name = f"catEyes{I}"
join(head, bits)


def ear(side):
    """A cupped leaf: coat colour behind, pink in front."""
    rows, cols, (h, w) = 15, 8, F["ear"]
    # Ivy's ears take the colour of the side they grow from.
    back_c = GINGER if NIM else (GREY if side > 0 else TAN)
    tip_c = DARK if NIM else GREY
    V, Fs, C = [], [], []
    for back in (0, 1):
        for r in range(rows + 1):
            v = r / rows * 1.25 - 0.25  # the first rows are down inside the head
            # His are a Maine Coon's: tall, broad below, tapering to a point.
            up = max(v, 0)
            half = w * ((1 - up) ** 0.78 if NIM else 1 - up ** 1.45) + 0.0008
            for c in range(cols + 1):
                u = c / cols * 2 - 1
                y = (0.010 * u * u - 0.008) * (1 - v * 0.6) - (0.0026 if back else 0)
                V.append(Vector((u * half, y - 0.007 * up * up, v * h)))
                if back:
                    C.append(mix(back_c, tip_c, 0.4 * v))
                else:
                    C.append(mix(mix(PINK, CREAM, 0.45), back_c, step(0.7, 1.0, max(abs(u), v))))
        off = back * (rows + 1) * (cols + 1)
        for r in range(rows):
            for c in range(cols):
                i = off + r * (cols + 1) + c
                q = (i, i + 1, i + cols + 2, i + cols + 1)
                Fs.append(q if back else q[::-1])
    o = surface(f"catEar{I}{'R' if side > 0 else 'L'}", V, Fs, C)
    at = HEAD + Vector((side * F["ear_at"].x, F["ear_at"].y, F["ear_at"].z))
    o.data.transform(Matrix.Translation(at) @ Euler((-0.05, side * F["ear_out"], -side * 0.32)).to_matrix().to_4x4())
    top = at.z + h * math.cos(F["ear_out"])

    def ear_len(p):
        down = (top - p.z) / h
        tuft = 0.016 * step(0.07, 0.02, down)  # the lynx tip
        return max((0.024 if NIM else 0.018) * step(0.35, 0.90, down), tuft if NIM else 0)

    inner = WHITE if NIM else mix(WHITE, back_c, 0.35)
    fur(o, lambda p: mix(inner, back_c, step(0.75, 0.35, (top - p.z) / h)), 1300, ear_len,
        lambda p: Vector(((at.x + side * h * 0.2 - p.x) * 25, 0, 1)), lift=0.14, width=0.0004)
    return o


ears = [ear(1), ear(-1)]
for e, s in zip(ears, (1, -1)):
    h = F["ear"][0]
    foot = HEAD + Vector((s * F["ear_at"].x, F["ear_at"].y + 0.002, F["ear_at"].z))
    lines = []
    for _ in range(15):
        root = foot + Vector((s * random.uniform(-0.007, 0.012), 0, random.uniform(0.004, h * 0.45)))
        # Most sweep out past the ear's edge, a few stand straight up inside it.
        go = Vector((s * random.uniform(0.1, 1.3), random.uniform(0.25, 0.7), random.uniform(0.7, 1.3)))
        lines.append((spring(root, go, random.uniform(0.026, 0.046), Vector((s * 0.05, -0.02, -0.07))), 0.00030, (0.97, 0.94, 0.88), 0.7))
    join(e, [wires("earHair", lines)])

# --- Legs and tail ----------------------------------------------------------

UPPER, LOWER, PAW_Y = 0.068, 0.074, 0.019  # cat.ts: CAT_UPPER, CAT_LOWER; catLeave.ts: PAW_Y
LEGS = {  # cat.ts: CAT_LEGS, as (hip, paw, the way the joint points), right side, in Blender's axes
    "F": ((0.030, 0.062, 0.134), (0.028, 0.054, 0.019), (0, -1, -0.2)) if NIM
    else ((0.047, 0.072, 0.138), (0.0357, 0.0808, 0.019), (0, -1, -0.2)),
    "B": ((0.04675, -0.02125, 0.090), (0.04675, -0.0085, 0.034), (0, 1, 0.1)),
}


def elbow(root, end, bend):
    """`twoBoneElbow` in limb.ts."""
    along = end - root
    reach = min(max(along.length, abs(UPPER - LOWER) + 1e-4), UPPER + LOWER - 1e-4)
    along.normalize()
    x = (UPPER ** 2 - LOWER ** 2 + reach ** 2) / (2 * reach)
    y = math.sqrt(max(UPPER ** 2 - x * x, 0))
    side = (bend - along * bend.dot(along)).normalized()
    return root + along * x + side * y


legs, feet = [], []
short = 0.008 if NIM else 0.017
for end, (hip, paw_at, bend) in LEGS.items():
    for s in (1, -1):
        side = "R" if s > 0 else "L"
        name = f"{I}{end}{side}"
        top, toe = Vector((hip[0] * s, *hip[1:])), Vector((paw_at[0] * s, *paw_at[1:]))
        mid = elbow(top, toe, Vector(bend))
        a, b, c = {  # thickness at the hip, the joint and the ankle
            (True, "F"): (0.0140, 0.0130, 0.0098), (True, "B"): (0.0170, 0.0150, 0.0098),
            (False, "F"): (0.0240, 0.0190, 0.0150), (False, "B"): (0.0210, 0.0190, 0.0150),
        }[NIM, end]
        for joint, pts, radii in (("Hip", (top, mid), (a, b)), ("Knee", (mid, toe), (b, c))):
            limb = melt(f"skin{joint}{name}", chain(pts, radii, per=7), leg_c, voxel=0.0022, smooth=6, tris=200)
            fur(limb, leg_c, 1500, lambda p: short,
                lambda p, d=(pts[1] - pts[0]).normalized(): d, lift=0.18 if NIM else 0.3, width=0.0006)
            # His front legs always show. Every other limb is folded away in a sitting cat.
            legs.append((limb, f"cat{joint}{name}", "skin" if NIM and end == "F" else "limb"))
        r = 0.0128 if NIM else 0.0185
        w = r * 0.45
        z = toe.z - PAW_Y  # the ground under this paw
        paw = melt(f"catPaw{name}", [
            ball((toe.x, toe.y + r * 0.35, z + r * 0.92), (r, r * 1.45, r * 0.90)),
            *[ball((toe.x + k * w, toe.y + r * 1.6 - abs(k) * r * 0.16, z + r * 0.68), (w * 0.80, w * 1.25, r * 0.55)) for k in (-1.4, -0.47, 0.47, 1.4)],
        ], paw_c, voxel=0.0018, smooth=3, tris=360)
        hair = 0.0045 if NIM else 0.013
        fur(paw, paw_c, 1300, lambda p: hair if p.y < toe.y + r * 1.3 else hair * 0.6, lambda p: Vector((0, 1, -0.3)),
            lift=0.16 if NIM else 0.25, width=0.0005 if NIM else 0.0007, floor=z + 0.0015)
        legs.append((paw, f"catPaw{name}", "skin"))
        if NIM and end == "B":
            # The toes that show beside his haunches, only while he sits.
            foot = melt(f"foot{name}", [
                ball((s * 0.060, 0.004, 0.012), (0.0130, 0.032, 0.0115)),
                *[ball((s * 0.060 + k * w, 0.032 - abs(k) * 0.002, 0.009), (0.0046, 0.0075, 0.0068)) for k in (-1.4, -0.47, 0.47, 1.4)],
            ], paw_c, voxel=0.0018, smooth=3, tris=300)
            fur(foot, paw_c, 900, lambda p: 0.005, lambda p: Vector((0, 1, -0.3)), lift=0.14, width=0.0005)
            feet.append((foot, "", "sitting"))

r0 = 0.013 if NIM else 0.022
tail = []
for name, P, radii in ((f"tail{I}", A, [r0] * 4), (f"tailTip{I}", B, [r0, r0 * 0.9, r0 * 0.8, r0 * 0.65])):
    t = melt(name, chain(P, radii), tail_c, smooth=10, tris=320)
    tail.append((t, name, "skin"))

    def along(p, P=P):
        i = min(range(3), key=lambda j: ((P[j] + P[j + 1]) / 2 - p).length)
        return P[i + 1] - P[i]

    fur(t, tail_c, 5600, lambda p: 0.046 if NIM else 0.058, along, lift=0.68 if NIM else 0.78, width=0.0007)

export_web(f"{OUT}/{WHO}.bin", [
    (body, f"catBody{I}", "skin"), (chest, f"catChest{I}", "skin"),
    (head, f"catNeck{I}", "skin"), (eye, f"catNeck{I}", "eye"),
    (ears[0], f"catEar{I}R", "skin"), (ears[1], f"catEar{I}L", "skin"),
    *legs, *feet, *tail,
], share=0.09, widen=2.8)

# The pictures: what is folded away in a sitting cat does not show.
for o, _, kind in legs:
    folded = kind == "limb" or o.name.startswith(f"catPaw{I}B")
    for x in (o, bpy.data.objects[f"coat_{o.name}"]):
        x.hide_render = folded
dress({eye: material("catEye", 0.10, False)})
studio(f"{OUT}/{WHO}", (
    ("front", (0.26, 0.76, 0.27), (0, 0.01, 0.140)),
    ("side", (0.82, 0.10, 0.25), (0, -0.01, 0.135)),
    ("face", (0.05, 0.52, 0.255), (0, 0.06, 0.226)),
))
