"""Nimbus and Ivy as full, posable Blender cats, from one downloaded base mesh.

  blender --background --factory-startup --python scripts/blender/rigged_cats.py -- \
      <nimbus|ivy> <Cat.obj> <out-dir> [shape|all|shots|pose]

Writes <cat>_model_rigged.blend and preview pictures. These are studio models: the
room wears the light ones `room_cats.py` makes from them.

Two spaces. **Base space** is the downloaded cat as it came (nose at -Y, its left at
+X): markings, hair lengths and joints are all placed there, once for both cats.
`Shape.warp` carries any of it into **cat space**: metres, paws on the ground.
"""
import math
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

GROUND = -0.203  # the paws' height in the base
NOSE = np.array((0, -0.957, 0.304))
EYE = np.array((0.0435, -0.905, 0.357))
TAIL_ROOT = np.array((0, 0.005, 0.352))
TAIL_TIP = np.array((0, 0.352, 0.708))

CATS = {
    "nimbus": dict(
        # Base height -> metres. The belly's skin is high and his legs are long.
        up=((0, 0.29, 0.578, 0.95), (0, 0.098, 0.198, 0.32)),
        # Base length -> metres, from the front paws to the rump.
        along=((-0.957, -0.52, -0.12, 0.06, 0.4), (-0.293, -0.146, 0.020, 0.082, 0.19)),
        across=0.355, leg=1.0, chest=0.0,
        head=0.342, eye_at=(-0.222, 0.2295), wide=1.0,
        tail=((0, 0), (0.050, 0.008), (0.088, 0.035), (0.103, 0.070), (0.092, 0.100), (0.060, 0.113), (0.028, 0.100)),
        tail_r=0.0085, eye_r=0.0072, open=0.0057,
        iris=(0.62, 0.33, 0.035), gaze=0.29, aim=0.0,
    ),
    "ivy": dict(
        up=((0, 0.29, 0.578, 0.95), (0, 0.068, 0.162, 0.28)),
        along=((-0.957, -0.52, -0.12, 0.06, 0.4), (-0.270, -0.115, -0.010, 0.058, 0.17)),
        across=0.43, leg=1.28, chest=0.005,
        head=0.350, eye_at=(-0.188, 0.2020), wide=1.17,
        tail=((0, 0), (0.042, 0.008), (0.073, 0.032), (0.084, 0.060), (0.072, 0.084), (0.046, 0.090), (0.022, 0.078)),
        tail_r=0.0095, eye_r=0.0090, open=0.0071,
        iris=(0.60, 0.225, 0.020), gaze=0.17, aim=0.17,
    ),
}


def step(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b) - a) * np.asarray(t)[..., None]


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def bump(q, at, size):
    """1 at `at`, fading to nothing over about `size`."""
    return np.exp(-(((q - np.array(at)) / np.array(size)) ** 2).sum(-1))


def both(q, at, size):
    m = np.array(at) * (-1, 1, 1)
    return bump(q, at, size), bump(q, m, size)


class Shape:
    def __init__(self, who):
        self.who, self.c = who, CATS[who]
        P = np.array([(0, y, z) for y, z in self.c["tail"]])
        # A smooth line through the tail's points.
        n = len(P)
        pad = np.vstack((2 * P[0] - P[1], P, 2 * P[-1] - P[-2]))
        line = []
        for i in range(n - 1):
            a, b, c, d = pad[i:i + 4]
            for t in np.linspace(0, 1, 12, endpoint=i == n - 2):
                line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        self.line = np.array(line)
        gone = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.line, axis=0), axis=1))]
        self.tail_long = gone[-1]
        self.gone = gone / gone[-1]
        self.tail_at = self.torso(TAIL_ROOT[None])[0]

    # --- Which part of the base a point is on ---

    @staticmethod
    def on_head(q):
        a, b = np.array((-0.50, 0.30)), np.array((-0.80, 0.36))
        d = b - a
        t = ((q[:, 1:] - a) @ d) / (d @ d)
        return step(0, 1, t) * step(0.02, 0.22, q[:, 2])

    @staticmethod
    def tail_part(q):
        """How far along the tail (0..1), how far off its middle, and whether it is tail."""
        d = TAIL_TIP - TAIL_ROOT
        s = ((q - TAIL_ROOT) @ d) / (d @ d)
        off = q - TAIL_ROOT - s[:, None] * d
        near = step(0.085, 0.060, np.linalg.norm(off, axis=1))
        return s, off, step(-0.02, 0.09, s) * near

    # --- Base space to cat space ---

    def torso(self, q):
        c = self.c
        h = q[:, 2] - GROUND
        y = np.interp(q[:, 1], *c["along"])
        z = np.interp(h, *c["up"])
        x = q[:, 0] * c["across"]
        low = step(0.30, 0.16, h)
        # Legs thicken about their own middles.
        for at, near in ((-0.62, q[:, 1] < -0.36), (-0.03, q[:, 1] >= -0.36)):
            mid = np.sign(q[:, 0]) * (0.066 if at < -0.3 else 0.105) * c["across"]
            k = 1 + (c["leg"] - 1) * low * near
            x = mid + (x - mid) * k
            ym = np.interp(at, *c["along"])
            y = ym + (y - ym) * (1 + (c["leg"] - 1) * 0.6 * low * near)
        # Ivy's broad chest.
        front = bump(np.c_[0 * h, q[:, 1], h], (0, -0.66, 0.36), (1, 0.14, 0.16))
        x = x * (1 + c["chest"] * 25 * front)
        y = y - c["chest"] * front
        return np.c_[x, y, z]

    def skull(self, q):
        c = self.c
        k = c["head"]
        d = q - EYE * (0, 1, 1)
        if self.who == "ivy":
            d = self.persian(q, d)
        else:
            # Fuller whisker pads and jowls, to carry the cheek ruffs.
            for s, g in zip((1, -1), both(q, (0.026, -0.935, 0.288), (0.022, 0.025, 0.018))):
                d = d + g[:, None] * np.array((s * 0.006, -0.007, 0))
            for s, g in zip((1, -1), both(q, (0.085, -0.86, 0.30), (0.05, 0.05, 0.04))):
                d = d + g[:, None] * np.array((s * 0.012, 0, -0.004))
        return d * k + np.array((0, *c["eye_at"]))

    def persian(self, q, d):
        """The flat face: everything ahead of the eyes pressed back, the nose drawn up
        level with the lower lids, a round wide skull, small low ears."""
        d = d.copy()
        ear = step(0.425, 0.465, q[:, 2] + 0.25 * (np.abs(q[:, 0]) - 0.05)) * step(0.02, 0.045, np.abs(q[:, 0]))
        ahead = np.minimum(d[:, 1], 0)
        keep = 0.42
        d[:, 1] += (keep - 1) * ahead * step(0.445, 0.40, q[:, 2])
        nose = bump(q, (0, -0.95, 0.312), (0.026, 0.045, 0.026))
        d[:, 2] += 0.017 * nose
        d[:, 1] -= 0.004 * nose
        for s, g in zip((1, -1), both(q, (0.030, -0.93, 0.285), (0.024, 0.030, 0.020))):
            d += g[:, None] * np.array((s * 0.010, -0.010, 0.004))
        for s, g in zip((1, -1), both(q, (0.085, -0.87, 0.30), (0.05, 0.06, 0.05))):
            d += g[:, None] * np.array((s * 0.016, -0.012, -0.004))
        d[:, 2] += 0.012 * bump(q, (0, -0.88, 0.43), (0.06, 0.06, 0.04))
        d[:, 1] -= 0.014 * bump(q, (0, -0.91, 0.405), (0.06, 0.05, 0.035))
        # Ears: shorter, rounder, further apart.
        for s in (1, -1):
            w = ear * (q[:, 0] * s > 0)
            foot = np.array((s * 0.074, 0.055, 0.072))
            to = foot + (d - foot) * (0.80, 0.85, 0.82) + np.array((s * 0.008, 0, -0.006))
            d = mix(d, to, w)
        return d * (self.c["wide"], 1, 1)

    def warp(self, q):
        q = np.atleast_2d(np.asarray(q, float))
        p = mix(self.torso(q), self.skull(q), self.on_head(q))
        # The back of the neck, filled where raising the head hollows it.
        nape = bump(q, (0, -0.63, 0.42), (0.12, 0.13, 0.10))
        withers = bump(q, (0, -0.50, 0.40), (0.10, 0.11, 0.07))
        p = p + nape[:, None] * np.array((0, 0.028, 0.027)) + withers[:, None] * np.array((0, 0.004, 0.017))
        s, off, w = self.tail_part(q)
        at, along = self.tail_line(np.clip(s, 0, 1))
        # Across the old tail becomes across the new one.
        d = unit(TAIL_TIP - TAIL_ROOT)
        old = np.cross(d, (1, 0, 0))
        new = np.cross(along, (1, 0, 0))
        k = self.c["tail_r"] / 0.030 * (1.35 - 0.35 * step(0, 0.3, s))
        there = at + (off[:, :1] * (1, 0, 0) + (off @ old)[:, None] * new) * k[:, None] + along * (np.maximum(s - 1, 0) * 0.1)[:, None]
        return mix(p, there, w)

    def rim_gap(self, p):
        """How far from the middle of the nearer eye, in widths of its opening."""
        return np.min([np.linalg.norm(p - m, axis=1) for m in self.eyes], axis=0) / self.c["open"]

    def tail_line(self, s):
        at = np.stack([np.interp(s, self.gone, self.line[:, i]) for i in range(3)], -1)
        e = 0.02
        fore = np.stack([np.interp(np.minimum(s + e, 1), self.gone, self.line[:, i]) for i in range(3)], -1)
        back = np.stack([np.interp(np.maximum(s - e, 0), self.gone, self.line[:, i]) for i in range(3)], -1)
        return self.tail_at + at, unit(fore - back)


# --- The skin -----------------------------------------------------------------


def pick(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def coords(me, name="position"):
    out = np.empty(len(me.vertices) * 3, "f")
    me.attributes[name].data.foreach_get("vector", out)
    return out.reshape(-1, 3).astype(float)


def store(me, name, values, kind="FLOAT_VECTOR", field="vector"):
    a = me.attributes.get(name) or me.attributes.new(name, kind, "POINT")
    a.data.foreach_set(field, np.asarray(values, "f").ravel())


def load_base(path):
    """The downloaded cat's skin alone: its claws come too, its flat eyes, teeth and
    tongue do not."""
    bpy.ops.wm.obj_import(filepath=path)
    for o in list(bpy.data.objects):
        if o.name != "Gato":
            bpy.data.objects.remove(o)
    o = bpy.data.objects["Gato"]
    pick(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    pieces = sorted(bpy.data.objects, key=lambda o: -len(o.data.vertices))
    skin, claws = pieces[0], []
    for x in pieces[1:]:
        if max(v.co.z for v in x.data.vertices) < -0.1:
            claws.append(x)
        else:
            bpy.data.objects.remove(x)
    pick(skin)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0002)
    bpy.ops.mesh.tris_convert_to_quads(face_threshold=math.radians(60), shape_threshold=math.radians(60))
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = skin.modifiers.new("s", "SUBSURF")
    m.levels = 2
    bpy.ops.object.modifier_apply(modifier="s")
    bpy.ops.object.shade_smooth()
    return skin, claws


def eye_rings(me):
    """The edges of the two eye holes, as vertex numbers: its left, its right."""
    bm = bmesh.new()
    bm.from_mesh(me)
    P = coords(me)
    edge = {v.index for e in bm.edges if e.is_boundary for v in e.verts}
    bm.free()
    near = np.array(sorted(edge))
    near = near[np.abs(P[near, 0]) > 0.015]
    return near[P[near, 0] > 0], near[P[near, 0] < 0]


def open_eyes(P, rings, shape):
    """Draw each hole into a clean round opening lying on its eyeball. Returns the
    eyeballs, as (centre, the way its lids face, the way it looks)."""
    r, wide = shape.c["eye_r"], shape.c["open"]
    eyes = []
    for ring, s in zip(rings, (1, -1)):
        out = 0.34 if shape.who == "nimbus" else 0.22
        look = unit(np.array((s * out, -1, 0.03)))
        right = unit(np.cross(look, (0, 0, 1)))
        up = np.cross(right, look)
        mid = P[ring].mean(0)
        # The rim lies where a circle of `wide` crosses the ball.
        deep = math.sqrt(r * r - wide * wide)
        ball = mid - look * deep
        d = P - mid
        a, b, f = d @ right, d @ up, d @ look
        rho, g = np.hypot(a, b), np.arctan2(b, a)
        order = np.argsort(g[ring])
        gap = np.interp(g, g[ring][order], rho[ring][order], period=math.tau)
        # The top lid is a touch lower than the bottom one is deep.
        want = wide * (1 - 0.04 * np.sin(g) - 0.22 * np.maximum(np.sin(g), 0) ** 1.5)
        near = step(3.0, 1.0, rho / np.maximum(gap, 1e-6)) * (np.abs(f) < 0.02)
        new = rho + (want - gap) * near
        # Close in, the lid follows the ball a hair's breadth above it.
        over = r * 1.03
        lid = np.sqrt(np.maximum(over ** 2 - np.minimum(new, over * 0.98) ** 2, 0)) - deep
        hug = step(1.9, 1.05, new / wide) * near
        f2 = f + (lid - f) * hug
        moved = mid + (np.cos(g) * new)[:, None] * right + (np.sin(g) * new)[:, None] * up + f2[:, None] * look
        P = mix(P, moved, (near > 0).astype(float))
        # The lids face a little outward and Rigify aims both eyes dead ahead, so the
        # iris sits between the two: straight ahead for both would read as a squint.
        eyes.append((ball, look, unit(np.array((s * shape.c["gaze"], -1, 0.02)))))
    return P, eyes


def soften(me, P, mids, wide):
    """Smooth the creases out of the skin round each eye, leaving the rim alone."""
    E = np.empty(len(me.edges) * 2, "i")
    me.edges.foreach_get("vertices", E)
    E = E.reshape(-1, 2)
    gap = np.min([np.linalg.norm(P - m, axis=1) for m in mids], axis=0) / wide
    free = step(1.12, 1.5, gap) * step(4.2, 2.6, gap)
    count = np.bincount(E.ravel(), minlength=len(P))[:, None]
    for _ in range(30):
        total = np.zeros_like(P)
        np.add.at(total, E[:, 0], P[E[:, 1]])
        np.add.at(total, E[:, 1], P[E[:, 0]])
        P = mix(P, total / count, 0.6 * free)
    return P


def eyeball(name, at, look, r, iris):
    """One ball in rings about the way it looks, so iris and pupil end in clean edges."""
    right = unit(np.cross(look, (0, 0, 1)))
    up = np.cross(right, look)
    around, rings = 48, 40
    V, F, C = [at + look * r], [], [(0.002,) * 3]
    iris = np.array(iris)
    for i in range(1, rings):
        t = math.pi * (i / rings) ** 1.4
        k = math.degrees(t)
        for j in range(around):
            g = math.tau * j / around
            n = look * math.cos(t) + (right * math.cos(g) + up * math.sin(g)) * math.sin(t)
            V.append(at + n * r)
            # The pupil is a soft upright oval.
            oval = k * math.hypot(math.cos(g) * 1.22, math.sin(g) * 0.92)
            fleck = 0.88 + 0.12 * math.sin(j * 5.0) * math.sin(j * 2.3)
            c = iris * (1.35 - 0.6 * step(24, 70, k)) * fleck
            c = mix(c, (0.35, 0.36, 0.06), 0.30 * step(42, 30, k))
            c = mix(c, (0.025, 0.010, 0.004), step(64, 74, k))
            C.append(mix(c, (0.002,) * 3, step(33, 30, oval)))
    V.append(at - look * r)
    C.append((0.02, 0.01, 0.01))
    for j in range(around):
        k = (j + 1) % around
        F.append((0, 1 + j, 1 + k))
        for i in range(rings - 2):
            a = 1 + i * around
            F.append((a + j, a + around + j, a + around + k, a + k))
        F.append((1 + (rings - 2) * around + j, len(V) - 1, 1 + (rings - 2) * around + k))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], F)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.c_[np.array(C), np.ones(len(C))].astype("f").ravel())
    pick(o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()
    return o


def build_skin(shape, path):
    skin, claws = load_base(path)
    me = skin.data
    base = coords(me)
    rings = eye_rings(me)
    P = shape.warp(base)
    P, eyes = open_eyes(P, rings, shape)
    shape.eyes = [at + look * shape.c["eye_r"] * 0.6 for at, look, _ in eyes]
    P = soften(me, P, shape.eyes, shape.c["open"])
    me.attributes["position"].data.foreach_set("vector", P.astype("f").ravel())
    store(me, "base", base)
    me.update()
    for x in claws:
        q = coords(x.data)
        x.data.attributes["position"].data.foreach_set("vector", shape.warp(q).astype("f").ravel())
        store(x.data, "base", q)
    bpy.ops.object.select_all(action="DESELECT")
    for x in claws:
        x.select_set(True)
    skin.select_set(True)
    bpy.context.view_layer.objects.active = skin
    bpy.ops.object.join()
    skin.name = me.name = f"{shape.who}_body"
    balls = [eyeball(f"{shape.who}_eye.{'L' if at[0] > 0 else 'R'}", at, gaze, shape.c["eye_r"], shape.c["iris"])
             for at, _, gaze in eyes]
    shape.balls = eyes
    return skin, balls


# --- Colour -------------------------------------------------------------------


def noise(q, scale, seed):
    from mathutils import noise as n
    move = Vector((seed * 3.1, seed * 7.7, seed * 1.3))
    return np.array([n.noise(Vector(p) * scale + move) for p in q])


def reach(q, a, b):
    """Distance to the line from a to b, both sides of the cat at once."""
    p = q * (0, 1, 1) + np.abs(q) * (1, 0, 0)
    a, b = np.array(a), np.array(b)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * d, axis=1)


def parts(q):
    """Soft masks for the parts of the cat, in base space."""
    h = q[:, 2] - GROUND
    s, _, tail = Shape.tail_part(q)
    head = step(-0.74, -0.80, q[:, 1]) * step(0.215, 0.25, q[:, 2])
    fore = step(0.27, 0.19, h) * (q[:, 1] < -0.36)
    hind = step(0.34, 0.24, h) * (q[:, 1] >= -0.30) * step(0.03, 0.06, np.abs(q[:, 0]))
    chest = step(-0.52, -0.62, q[:, 1]) * step(0.16, 0.24, h) * (1 - head)
    # The ears stand out of the top corners of the skull.
    ear = step(0.432, 0.446, q[:, 2] + 0.18 * (np.abs(q[:, 0]) - 0.06)) * step(0.028, 0.045, np.abs(q[:, 0])) * (q[:, 1] < -0.80)
    return dict(h=h, s=np.clip(s, 0, 1), tail=tail, head=head, fore=fore, hind=hind, chest=chest, ear=ear)


PINK, DARK_LINE = (0.62, 0.22, 0.17), (0.035, 0.014, 0.010)


def coat_nimbus(q, m):
    ginger, band, cream = (0.56, 0.170, 0.030), (0.15, 0.022, 0.002), (0.80, 0.50, 0.25)
    honey = (0.70, 0.29, 0.075)
    n1, n2, n3 = noise(q, 9, 1), noise(q, 22, 2), noise(q, 5, 3)
    c = mix(np.tile(ginger, (len(q), 1)), honey, 0.6 * step(-0.1, 0.4, n1))
    h = m["h"]
    # Bars down his flanks, broken and leaning, and a dark line along the spine.
    wave = np.sin(q[:, 1] * 66 + h * 7 + n1 * 1.8)
    bars = step(0.0, 0.5, wave) * step(-0.55, -0.15, n2 + 0.25) * step(0.30, 0.40, h)
    c = mix(c, band, 0.95 * bars * (1 - m["head"]) * (1 - m["tail"]) * (1 - 0.75 * m["chest"]))
    spine = step(0.035, 0.012, np.abs(q[:, 0]) + n2 * 0.010) * step(0.50, 0.55, h) * (1 - m["head"]) * (1 - m["tail"])
    c = mix(c, band, 0.65 * spine)
    rings = step(0.05, 0.70, np.sin(h * 108 + q[:, 1] * 14 + n1 * 1.2)) * step(0.05, 0.09, h)
    c = mix(c, band, 0.72 * rings * np.maximum(m["fore"], m["hind"]))
    # Rings on the tail, and its pale tip.
    s = m["s"]
    c = mix(c, band, 0.80 * step(0.0, 0.7, np.sin(s * 40 + n2 * 0.8)) * m["tail"] * step(0.88, 0.78, s))
    c = mix(c, honey, 0.85 * m["tail"] * step(0.80, 0.92, s))
    # Cream under him: throat, chest, belly.
    under = step(0.335, 0.285, h + n1 * 0.03) * step(0.085, 0.045, np.abs(q[:, 0])) * (1 - m["fore"]) * (1 - m["hind"])
    c = mix(c, cream, 0.85 * under * (1 - m["head"]))
    bib = m["chest"] * step(0.070, 0.020, np.abs(q[:, 0]) + n1 * 0.02) * step(-0.60, -0.68, q[:, 1]) * step(0.53, 0.47, h)
    c = mix(c, cream, 0.90 * bib)
    c = mix(c, cream, 0.55 * step(0.07, 0.03, h))
    # The face: the M, the lines from his eyes, the cream muzzle and chin.
    f = m["head"]
    x = np.abs(q[:, 0])
    brow = step(0.385, 0.405, q[:, 2]) * step(0.062, 0.050, x) * (1 - m["ear"])
    c = mix(c, band, 0.85 * f * brow * step(0.0, 0.5, np.cos(q[:, 0] * 260)))
    # The feet of the M, just over each eye.
    c = mix(c, band, 0.75 * f * step(0.0065, 0.0025, reach(q, (0.030, -0.915, 0.386), (0.060, -0.895, 0.392))))
    c = mix(c, honey, 0.8 * f * step(0.030, 0.020, np.linalg.norm(q * (0, 1, 1) + np.c_[x, 0 * x, 0 * x] - EYE, axis=1)))
    for a, b, w in (((0.060, -0.903, 0.353), (0.088, -0.875, 0.345), 0.0140), ((0.088, -0.875, 0.345), (0.110, -0.800, 0.328), 0.0130),
                    ((0.052, -0.912, 0.322), (0.080, -0.888, 0.302), 0.0120), ((0.080, -0.888, 0.302), (0.104, -0.815, 0.276), 0.0110),
                    ((0.075, -0.880, 0.385), (0.105, -0.80, 0.375), 0.0090)):
        c = mix(c, band, 1.0 * f * step(w, w * 0.6, reach(q, a, b)))
    pads = sum(both(q, (0.020, -0.945, 0.287), (0.026, 0.040, 0.016))) + bump(q, (0, -0.92, 0.265), (0.045, 0.06, 0.018))
    c = mix(c, cream, np.clip(1.1 * pads, 0, 0.85) * f)
    return c


def coat_ivy(q, m):
    white, peach, grey = (0.90, 0.85, 0.77), (0.70, 0.31, 0.125), (0.150, 0.143, 0.155)
    n1, n2, n3 = noise(q, 7, 4), noise(q, 20, 5), noise(q, 4, 6)
    h, x, y = m["h"], q[:, 0], q[:, 1]
    # A grey saddle with peach running down through it, over white.
    top = mix(np.tile(grey, (len(q), 1)), peach, step(0.12, 0.26, np.sin(y * 30 + h * 9 + n1 * 5) * 0.34 + n3 * 1.3 + n1 * 0.7))
    edge = h - 0.335 + n1 * 0.10 - 0.10 * step(-0.50, -0.62, y)
    c = mix(np.tile(white, (len(q), 1)), top, step(-0.02, 0.03, edge))
    c = mix(c, white, m["chest"] * step(0.52, 0.44, h + n1 * 0.06))
    haunch = step(0.25, 0.31, h + n2 * 0.04) * step(0.40, 0.33, h) * (y > -0.12)
    c = mix(c, peach, 0.8 * haunch * step(-0.05, 0.25, n1))
    s = m["s"]
    plume = mix(np.tile(grey, (len(q), 1)), peach, step(-0.1, 0.4, np.sin(s * 22 + 0.6) + n1))
    plume = mix(plume, white, step(0.62, 0.76, s + n2 * 0.06))
    c = mix(c, plume, m["tail"])
    # Her split face: peach on her right, blue-grey on her left, a white blaze
    # opening into the muzzle.
    f = m["head"]
    split = x + n2 * 0.010 + 0.022 * step(0.395, 0.43, q[:, 2])
    face = mix(np.tile(peach, (len(q), 1)), grey, step(-0.003, 0.004, split))
    face = mix(face, mix(np.tile(peach, (len(q), 1)), grey, 0.45), 0.6 * step(-0.84, -0.79, y) * (x < 0))
    blaze = 0.006 + 0.010 * step(0.36, 0.32, q[:, 2])
    face = mix(face, white, step(blaze + 0.006, blaze, np.abs(x + 0.002 + n2 * 0.006)) * step(0.408, 0.385, q[:, 2]) * (y < -0.86))
    pads = sum(both(q, (0.024, -0.945, 0.290), (0.032, 0.045, 0.024))) + bump(q, (0, -0.91, 0.262), (0.055, 0.08, 0.024))
    face = mix(face, white, step(0.42, 0.62, pads))
    return mix(c, face, f)


def paint(shape, me):
    q, N = coords(me, "base"), np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("normal", N)
    N = N.reshape(-1, 3)
    m = parts(q)
    c = (coat_nimbus if shape.who == "nimbus" else coat_ivy)(q, m)
    x = np.abs(q[:, 0])
    inner = m["ear"] * step(-0.15, -0.45, N[:, 1])
    c = mix(c, mix(np.array(PINK)[None], (0.85, 0.62, 0.52), 0.45)[0], 0.9 * inner)
    # The nose leather, and skin-dark rims to the eyes.
    nose = step(0.0165, 0.0125, np.hypot(x, (q[:, 2] - 0.3055) * 1.25)) * step(-0.940, -0.945, q[:, 1])
    c = mix(c, PINK, nose)
    slit = step(0.0022, 0.0010, x) * step(0.300, 0.297, q[:, 2]) * step(-0.935, -0.940, q[:, 1]) * step(0.283, 0.286, q[:, 2])
    c = mix(c, (0.22, 0.06, 0.05), 0.8 * slit)
    c = mix(c, DARK_LINE, step(1.16, 1.06, shape.rim_gap(coords(me))) * m["head"])
    a = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.c_[np.clip(c, 0, 1), np.ones(len(c))].astype("f").ravel())
    return c


def unwrap(o):
    pick(o)
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Hair finds its place on the skin by these, so no two faces may share one.
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002)
    bpy.ops.object.mode_set(mode="OBJECT")


def shader(m):
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    return t, out


def bake(o, name, folder, size=2048):
    """The markings, from the skin's points onto a picture the hair can read."""
    img = bpy.data.images.new(name, size, size)
    m = bpy.data.materials.new("bake")
    t, out = shader(m)
    col, glow, pic = (t.nodes.new(k) for k in ("ShaderNodeVertexColor", "ShaderNodeEmission", "ShaderNodeTexImage"))
    col.layer_name, pic.image = "Col", img
    t.links.new(col.outputs[0], glow.inputs[0])
    t.links.new(glow.outputs[0], out.inputs[0])
    t.nodes.active = pic
    o.data.materials.clear()
    o.data.materials.append(m)
    s = bpy.context.scene
    s.render.engine, s.cycles.samples = "CYCLES", 1
    pick(o)
    bpy.ops.object.bake(type="EMIT", margin=12)
    img.filepath_raw, img.file_format = f"{folder}/{name}.png", "PNG"
    img.save()
    img.pack()
    bpy.data.materials.remove(m)
    return img


def skin_material(img):
    m = bpy.data.materials.new("skin")
    t, out = shader(m)
    b, pic = t.nodes.new("ShaderNodeBsdfPrincipled"), t.nodes.new("ShaderNodeTexImage")
    pic.image = img
    t.links.new(pic.outputs[0], b.inputs["Base Color"])
    b.subsurface_method = "RANDOM_WALK"
    for k, v in {"Subsurface Weight": 0.12, "Subsurface Radius": (1.0, 0.45, 0.25), "Subsurface Scale": 0.002, "Roughness": 0.55}.items():
        b.inputs[k].default_value = v
    t.links.new(b.outputs[0], out.inputs[0])
    return m


def hair_material(name, img=None, color=None):
    """Hair coloured from the skin's own picture, at the spot it grows from."""
    m = bpy.data.materials.new(name)
    t, out = shader(m)
    b = t.nodes.new("ShaderNodeBsdfHairPrincipled")
    b.model, b.parametrization = "CHIANG", "COLOR"
    b.inputs["Roughness"].default_value = 0.55
    b.inputs["Radial Roughness"].default_value = 0.60
    b.inputs["Random Roughness"].default_value = 0.2
    if img:
        at, pic = t.nodes.new("ShaderNodeAttribute"), t.nodes.new("ShaderNodeTexImage")
        at.attribute_name, pic.image = "surface_uv_coordinate", img
        info, vary = t.nodes.new("ShaderNodeHairInfo"), t.nodes.new("ShaderNodeHueSaturation")
        span = t.nodes.new("ShaderNodeMapRange")
        span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = 0.80, 1.18
        t.links.new(at.outputs["Vector"], pic.inputs[0])
        t.links.new(info.outputs["Random"], span.inputs["Value"])
        t.links.new(span.outputs["Result"], vary.inputs["Value"])
        t.links.new(pic.outputs[0], vary.inputs["Color"])
        t.links.new(vary.outputs[0], b.inputs["Color"])
    else:
        b.inputs["Color"].default_value = (*color, 1)
    t.links.new(b.outputs[0], out.inputs[0])
    return m


def eye_material():
    m = bpy.data.materials.new("eye")
    t, out = shader(m)
    b, col = t.nodes.new("ShaderNodeBsdfPrincipled"), t.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Col"
    t.links.new(col.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.25
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.02
    # A little of their own light, as an eye lit from inside has.
    t.links.new(col.outputs[0], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 0.18
    t.links.new(b.outputs[0], out.inputs[0])
    return m


# --- The coat -------------------------------------------------------------------

# Hair lengths in metres, from the owner's guide.
FUR = {
    "nimbus": dict(back=0.028, side=0.043, belly=0.045, chest=0.060, neck=0.050, breech=0.045, leg=0.020, paw=0.008,
                   face=0.0085, cheek=0.035, tail=0.066, ear=0.008),
    "ivy": dict(back=0.036, side=0.045, belly=0.042, chest=0.050, neck=0.052, breech=0.048, leg=0.022, paw=0.010,
                face=0.011, cheek=0.038, tail=0.062, ear=0.010),
}


def groom(shape, q, p, n):
    """For each root: how long, which way it lies, how far it stands off, how much it falls."""
    L, m = FUR[shape.who], parts(q)
    h, x = m["h"], np.abs(q[:, 0])
    top = step(0.42, 0.56, h)
    long = L["side"] + (L["back"] - L["side"]) * top
    long = long + (L["belly"] - long) * step(0.34, 0.29, h)
    neck = step(-0.50, -0.62, q[:, 1]) * step(0.38, 0.46, h)
    long = long + (L["neck"] * (0.62 + 0.38 * step(0.03, 0.09, x)) - long) * neck
    long = long + (L["chest"] - long) * m["chest"] * step(0.55, 0.44, h) * step(0.085, 0.045, x)
    long = long * (1 - 0.28 * m["chest"] * step(0.045, 0.085, x))
    long = long + (L["breech"] - long) * step(-0.06, 0.0, q[:, 1]) * step(0.50, 0.40, h)
    leg = L["paw"] + (L["leg"] - L["paw"]) * step(0.05, 0.17, h)
    feather = 0.012 * step(0.10, 0.2, h) * (n[:, 1] > 0.2)
    long = long + (leg + feather - long) * step(0.29, 0.19, h)
    long = long + (L["tail"] * (0.70 + 0.30 * step(0.05, 0.4, m["s"])) - long) * m["tail"]
    # The head: short on the face, growing out into the cheek ruffs and the throat.
    cheek = step(-0.895, -0.845, q[:, 1]) * step(0.395, 0.335, q[:, 2]) * step(0.050, 0.085, x)
    throat = step(0.285, 0.262, q[:, 2]) * step(-0.905, -0.85, q[:, 1])
    behind = step(-0.84, -0.77, q[:, 1])
    face = L["face"] * (0.55 + 0.45 * step(-0.935, -0.90, q[:, 1]))
    face = face + (L["cheek"] - face) * np.maximum(np.maximum(cheek, throat), 0.6 * behind)
    long = long + (face - long) * m["head"]
    long = long + (L["ear"] - long) * m["ear"]

    side = np.sign(q[:, 0])
    O = np.zeros(len(q))
    body = np.c_[0.25 * side * step(0.02, 0.08, x), 1.0 - 0.45 * (1 - top), -1.15 * (1 - top)]
    body = mix(body, np.c_[0.25 * side, O + 0.35, O - 1.0], step(0.36, 0.28, h))
    body = mix(body, np.c_[0.55 * side, O + 0.30 * step(0.03, 0.08, x), O - 1.0], m["chest"])
    body = mix(body, np.c_[0.10 * side, O + 0.45, O - 1.0], step(-0.10, 0.0, q[:, 1]) * step(0.55, 0.42, h))
    body = mix(body, np.c_[O, O + 0.22, O - 1.0], step(0.27, 0.18, h))
    body = mix(body, np.c_[O, O - 1.0, O - 0.4], step(0.055, 0.03, h))
    # On the head everything runs away from the nose.
    nose = shape.warp(NOSE[None])[0]
    away = unit(p - nose) + np.c_[side * (0.30 * step(0.03, 0.08, x) + 0.75 * cheek), O + 0.25, -0.75 * np.maximum(cheek, throat)]
    away = mix(away, np.c_[0.25 * side, O + 0.2, O + 1.0], m["ear"])
    body = mix(body, away, m["head"])
    body = mix(body, shape.tail_line(m["s"])[1], m["tail"])

    lift = 0.30 + 0.42 * m["chest"] * (1 - neck) + 0.25 * step(0.34, 0.28, h)
    lift = lift + (0.22 - lift) * step(0.24, 0.15, h)
    lift = lift + (0.24 + 0.55 * np.maximum(cheek, throat) - lift) * m["head"]
    lift = lift + (0.72 - lift) * m["tail"]
    lift = lift + (0.12 - lift) * m["ear"]
    fall = 0.55 * (1 - 0.75 * m["tail"]) * (1 - 0.6 * m["head"])
    # Bare: nose, lips' edge, eye rims, the inside of the ears.
    bare = (np.hypot(x, (q[:, 2] - 0.3055) * 1.25) < 0.0175) & (q[:, 1] < -0.938)
    bare |= shape.rim_gap(p) < 1.10
    bare |= (m["ear"] > 0.3) & (n[:, 1] < -0.2)
    bare |= h < 0.006
    return np.where(bare, 0, long), body, lift, fall, m


POINTS = 8


def roots(o, count, weigh, rng):
    """Random spots on the skin: base and cat positions, normal and UV of each."""
    me = o.data
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, "i")
    me.loop_triangles.foreach_get("vertices", T)
    TL = np.empty(len(T), "i")
    me.loop_triangles.foreach_get("loops", TL)
    T, TL = T.reshape(-1, 3), TL.reshape(-1, 3)
    P, Q = coords(me), coords(me, "base")
    N = np.empty(len(P) * 3, "f")
    me.vertices.foreach_get("normal", N)
    N = N.reshape(-1, 3)
    U = np.empty(len(me.loops) * 2, "f")
    me.uv_layers["UVMap"].uv.foreach_get("vector", U)
    U = U.reshape(-1, 2)
    area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    w = area * weigh(Q[T].mean(1))
    pick_t = rng.choice(len(T), count, p=w / w.sum())
    a, b = rng.random(count), rng.random(count)
    flip = a + b > 1
    a, b = np.where(flip, 1 - a, a), np.where(flip, 1 - b, b)
    k = np.c_[1 - a - b, a, b][..., None]
    # Where the skin folds, two faces can land on one spot of the picture, and a hair
    # rooted there would not know which to follow.
    flat = BVHTree.FromPolygons([(*x, 0) for x in U[TL].reshape(-1, 2)], [(i, i + 1, i + 2) for i in range(0, len(T) * 3, 3)])
    at = (U[TL[pick_t]] * k).sum(1)
    alone = np.array([len({hit[2] for hit in flat.find_nearest_range((*x, 0), 2e-6)}) == 1 for x in at])
    pick_t, k = pick_t[alone], k[alone]
    return (Q[T[pick_t]] * k).sum(1), (P[T[pick_t]] * k).sum(1), unit((N[T[pick_t]] * k).sum(1)), (U[TL[pick_t]] * k).sum(1)


def grow(p, n, long, way, lift, fall, rng, tree):
    """Each hair as a bent line, kept from running back into the skin."""
    d = way - n * (way * n).sum(1)[:, None]
    d = unit(d)
    turn = rng.normal(0, 0.13, len(p))[:, None]
    d = d * np.cos(turn) + np.cross(n, d) * np.sin(turn)
    go = unit(d + n * lift[:, None])
    pts, at = [p - n * 0.0004], p
    bit = (long / (POINTS - 1))[:, None]
    for i in range(1, POINTS):
        at = at + go * bit
        pts.append(at)
        t = i / (POINTS - 1)
        go = unit(go + np.c_[0 * fall, 0 * fall, -fall * 0.42 * (0.4 + t)] - n * (lift * 0.16)[:, None])
    H = np.stack(pts, 1)
    skim = np.minimum(0.0012 + 0.03 * long, 0.12 * long)
    for i in (2, 4, 6, 7):
        for k in range(len(p)):
            x = Vector(H[k, i])
            on, face, _, far = tree.find_nearest(x, 0.03)
            if on is None:
                continue
            up = (x - on).dot(face)
            if up < skim[k]:
                H[k, i:] += np.array(face * (skim[k] - up))
    H[..., 2] = np.maximum(H[..., 2], 0.0008)
    return H


def as_curves(name, H, uv, skin, width):
    data = bpy.data.hair_curves.new(name)
    data.add_curves([H.shape[1]] * len(H))
    data.position_data.foreach_set("vector", H.astype("f").ravel())
    t = np.linspace(0, 1, H.shape[1])
    r = np.tile(width * (1 - 0.80 * t ** 1.6), len(H))
    (data.attributes.get("radius") or data.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", r.astype("f"))
    data.attributes.new("surface_uv_coordinate", "FLOAT2", "CURVE").data.foreach_set("vector", uv.astype("f").ravel())
    data.surface, data.surface_uv_map = skin, "UVMap"
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    o.parent = skin
    # First, so the grooming below works on hair already moved with the body.
    g = bpy.data.node_groups.get("Follow the skin")
    if not g:
        g = bpy.data.node_groups.new("Follow the skin", "GeometryNodeTree")
        g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
        g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        a, b, c = (g.nodes.new(k) for k in ("NodeGroupInput", "GeometryNodeDeformCurvesOnSurface", "NodeGroupOutput"))
        g.links.new(a.outputs[0], b.inputs[0])
        g.links.new(b.outputs[0], c.inputs[0])
    o.modifiers.new("Follow the skin", "NODES").node_group = g
    return o


def tool(o, name, **values):
    """One of Blender's own hair tools, with its settings by the names it shows."""
    g = bpy.data.node_groups.get(name)
    if not g:
        lib = os.path.join(os.path.dirname(bpy.app.binary_path), f"{bpy.app.version[0]}.{bpy.app.version[1]}",
                           "datafiles", "assets", "nodes", "procedural_hair_node_assets.blend")
        with bpy.data.libraries.load(lib) as (_, to):
            to.node_groups = [name]
        g = bpy.data.node_groups[name]
    m = o.modifiers.new(name, "NODES")
    m.node_group = g
    ids = {}
    for i in g.interface.items_tree:
        if i.item_type == "SOCKET" and i.in_out == "INPUT":
            ids.setdefault(i.name, i.identifier)
    for k, v in values.items():
        put(m, ids[k.replace("_", " ")], v)
    return m


def put(m, key, v):
    try:
        m[key] = v
    except (TypeError, KeyError):
        getattr(m.properties.inputs, key).value = v


def fur(shape, skin, img):
    rng = np.random.default_rng(1998)
    me = skin.data
    tree = BVHTree.FromPolygons([tuple(v) for v in coords(me)], [tuple(x.vertices) for x in me.polygons])
    mat = hair_material("fur", img)
    made = []

    def coat(name, count, weigh, width, copies, spread, clump, frizz, rough):
        q, p, n, uv = roots(skin, count, weigh, rng)
        long, way, lift, fall, _ = groom(shape, q, p, n)
        ok = long > 0
        long = long * rng.uniform(0.75 if name.endswith("_tail") else 0.55, 1.12, len(long))
        H = grow(p[ok], n[ok], long[ok], way[ok], lift[ok], fall[ok], rng, tree)
        o = as_curves(name, H, uv[ok], skin, width)
        o.data.materials.append(mat)
        tool(o, "Duplicate Hair Curves", Amount=copies, Viewport_Amount=0.15, Radius=spread, Seed=3)
        tool(o, "Clump Hair Curves", Factor=clump[0], Shape=0.35, Tip_Spread=clump[2], Guide_Distance=clump[1], Existing_Guide_Map=False)
        tool(o, "Hair Curves Noise", Distance=rough, Shape=0.4, Scale=40.0, Scale_along_Curve=0.5, Preserve_Length=True)
        tool(o, "Frizz Hair Curves", Distance=frizz, Shape=0.5, Preserve_Length=True)
        made.append(o)
        print(f"  {name}: {len(H)} guide hairs, x{copies}, {time.process_time():.0f} s")

    def short(q):
        m = parts(q)
        return np.maximum(m["head"], step(0.17, 0.12, m["h"]))

    # His plume is groomed apart from the rest: long hair gathered as tightly as the
    # body's breaks up into lumps.
    plume = shape.who == "nimbus"
    if plume:
        coat("nimbus_tail", 11000, lambda q: parts(q)["tail"], 0.000070, 11, 0.0036, (0.30, 0.007, 0.003), 0.0012, 0.0014)
    coat(f"{shape.who}_coat", 26000, lambda q: (1 - short(q)) * (1 - parts(q)["tail"] if plume else 1 + 1.5 * parts(q)["tail"]) + (0 if plume else 0.02), 0.000075, 11, 0.0032, (0.72, 0.012, 0.002), 0.0014, 0.0040)
    coat(f"{shape.who}_face_and_paws", 34000, lambda q: short(q) * (1 + 2.5 * parts(q)["head"]) + 1e-5, 0.000050, 6, 0.0008, (0.22, 0.004, 0.0006), 0.0003, 0.0005)
    made.append(wisps(shape, skin, rng, tree))
    return made


def wisps(shape, skin, rng, tree):
    """Whiskers, brow hairs, and the long hair out of the ears. Rooted on the
    nearest skin, so they ride along with the face."""
    me = skin.data
    U = np.empty(len(me.loops) * 2, "f")
    me.uv_layers["UVMap"].uv.foreach_get("vector", U)
    U = U.reshape(-1, 2)
    P = coords(me)
    H, UV, R = [], [], []

    def one(at, go, long, bend, r):
        on, _, face, _ = tree.find_nearest(Vector(shape.warp(np.array(at)[None])[0]))
        f = me.polygons[face]
        ring = list(f.loop_indices)
        w = np.array([1 / (np.linalg.norm(P[me.loops[i].vertex_index] - np.array(on)) + 1e-6) for i in ring])
        UV.append((U[ring] * w[:, None]).sum(0) / w.sum())
        x, d, line = np.array(on), unit(np.array(go, float)), []
        for _ in range(12):
            line.append(x)
            x = x + d * long / 11
            d = unit(d + np.array(bend))
        H.append(line)
        R.append(r)

    ivy = shape.who == "ivy"
    for s in (1, -1):
        for k in range(12):
            row, i = k % 3, k // 3
            one((s * (0.024 + 0.005 * i), -0.945 + 0.009 * i, 0.294 - 0.006 * row), (s, -0.30 + 0.10 * i, 0.10 - 0.16 * row),
                rng.uniform(0.050, 0.068), (s * 0.01, 0.035, -0.022), 0.000085)
        for k in range(5):
            one((s * (0.036 + 0.004 * k), -0.905, 0.388), (s * (0.2 + 0.12 * k), -0.45, 1), rng.uniform(0.026, 0.038), (s * 0.03, 0.06, -0.02), 0.00006)
        # From the inner edge of the ear, sweeping across and out of it.
        for k in range(130):
            t = rng.random()
            root = np.array((s * (0.046 + 0.034 * rng.random()), -0.878 + 0.012 * rng.random(), 0.426 + 0.040 * t))
            one(root, (s * rng.uniform(0.1, 1.1), rng.uniform(-0.6, -0.1), rng.uniform(0.6, 1.2)), rng.uniform(0.012, 0.030) * (0.9 if ivy else 1.1),
                (s * 0.05, 0.02, -0.03), 0.000045)
    H = np.array(H)
    o = as_curves(f"{shape.who}_whiskers", H, np.array(UV), skin, 1.0)
    t = np.linspace(0, 1, 12)
    r = (np.array(R)[:, None] * (1 - 0.8 * t)).ravel()
    o.data.attributes["radius"].data.foreach_set("value", r.astype("f"))
    o.data.materials.append(hair_material("whisker", color=(0.93, 0.90, 0.85)))
    return o


# --- The skeleton ----------------------------------------------------------------

# Rigify's own cat, joint by joint, onto the base. Its left side; the right mirrors.
SPINE = [(0, 0.0, 0.335), (0, -0.14, 0.345), (0, -0.27, 0.340), (0, -0.40, 0.325), (0, -0.56, 0.310)]
NECK = [(0, -0.56, 0.310), (0, -0.655, 0.335), (0, -0.765, 0.355), (0, -0.850, 0.435)]
LIMBS = {
    "shoulder": [(0.030, -0.500, 0.350), (0.066, -0.640, 0.215)],
    "upper_arm": [(0.066, -0.625, 0.190), (0.066, -0.545, 0.075)],
    "forearm": [None, (0.066, -0.608, -0.105)],
    "hand": [None, (0.066, -0.622, -0.165)],
    "f_toe": [None, (0.066, -0.680, -0.190)],
    "pelvis": [(0, 0.0, 0.335), (0.060, -0.110, 0.360)],
    "thigh": [(0.075, -0.075, 0.270), (0.092, -0.120, 0.070)],
    "shin": [None, (0.108, 0.030, -0.050)],
    "foot": [None, (0.120, -0.062, -0.160)],
    "r_toe": [None, (0.125, -0.135, -0.190)],
}
# Where the rest of the face and toes go: a spot on Rigify's cat, and the same on ours.
MATCH = [
    ((0, -0.280, 0.221), (0, -0.957, 0.304)), ((0, -0.271, 0.246), (0, -0.915, 0.372)),
    ((0.017, -0.244, 0.238), (0.040, -0.880, 0.357)), ((0.040, -0.252, 0.240), (0.063, -0.898, 0.362)),
    ((0.010, -0.266, 0.229), (0.024, -0.909, 0.347)), ((0.024, -0.266, 0.244), (0.043, -0.908, 0.376)),
    ((0.022, -0.265, 0.226), (0.043, -0.908, 0.338)), ((0.036, -0.228, 0.266), (0.085, -0.862, 0.436)),
    ((0.051, -0.237, 0.288), (0.087, -0.885, 0.496)), ((0.026, -0.236, 0.275), (0.050, -0.880, 0.452)),
    ((0.050, -0.228, 0.269), (0.100, -0.862, 0.436)), ((0.031, -0.243, 0.210), (0.043, -0.915, 0.283)),
    ((0, -0.276, 0.208), (0, -0.945, 0.287)), ((0, -0.275, 0.203), (0, -0.940, 0.279)),
    ((0, -0.268, 0.195), (0, -0.925, 0.264)), ((0, -0.213, 0.201), (0, -0.830, 0.272)),
    ((0.028, -0.216, 0.208), (0.070, -0.830, 0.275)), ((0.037, -0.212, 0.252), (0.095, -0.820, 0.400)),
    ((0.048, -0.231, 0.238), (0.100, -0.870, 0.350)), ((0.010, -0.260, 0.267), (0.020, -0.890, 0.430)),
    ((0, -0.186, 0.306), (0, -0.800, 0.460)),
    ((0.019, -0.143, 0.003), (0.042, -0.665, -0.180)), ((0.041, -0.140, 0.002), (0.090, -0.665, -0.180)),
    ((0.034, -0.149, 0.003), (0.074, -0.685, -0.180)), ((0.027, -0.150, 0.003), (0.056, -0.685, -0.180)),
    ((0.022, -0.128, 0.010), (0.046, -0.625, -0.168)), ((0.039, -0.128, 0.010), (0.084, -0.625, -0.168)),
    ((0.022, 0.127, 0.004), (0.103, -0.145, -0.180)), ((0.049, 0.135, 0.003), (0.153, -0.142, -0.180)),
    ((0.034, 0.121, 0.004), (0.119, -0.162, -0.180)), ((0.041, 0.123, 0.004), (0.137, -0.162, -0.180)),
    ((0.022, 0.146, 0.012), (0.106, -0.085, -0.168)), ((0.045, 0.150, 0.012), (0.146, -0.082, -0.168)),
    ((0, -0.117, 0.187), (0, -0.640, 0.200)), ((0, -0.128, 0.148), (0, -0.660, 0.120)),
    ((0, -0.008, 0.183), (0, -0.270, 0.220)), ((0, -0.008, 0.138), (0, -0.270, 0.110)),
    ((0, 0.134, 0.173), (0, -0.010, 0.150)),
]
TAIL_BONES = 7


def spread(pairs):
    """A smooth stretch of space that takes the first of each pair to the second."""
    A, B = (np.array([p[i] for p in pairs], float) for i in (0, 1))
    A, B = (np.vstack((x, x[x[:, 0] > 0] * (-1, 1, 1))) for x in (A, B))
    n = len(A)
    M = np.zeros((n + 4, n + 4))
    M[:n, :n] = np.linalg.norm(A[:, None] - A[None], axis=2)
    M[:n, n:] = np.c_[np.ones(n), A]
    M[n:, :n] = M[:n, n:].T
    w = np.linalg.lstsq(M, np.vstack((B, np.zeros((4, 3)))), rcond=None)[0]
    return lambda p: np.r_[np.linalg.norm(A - p, axis=1), 1, p] @ w


def fit_metarig(shape):
    """Rigify's cat skeleton, laid inside this cat."""
    bpy.ops.preferences.addon_enable(module="rigify")
    bpy.ops.object.armature_cat_metarig_add()
    meta = bpy.context.object
    meta.name = f"{shape.who}_metarig"
    bpy.ops.object.mode_set(mode="EDIT")
    B = meta.data.edit_bones
    lay = {}
    for names, line in ((("spine", "spine.001", "spine.002", "spine.003"), SPINE), (("spine.004", "spine.005", "spine.006"), NECK)):
        for i, name in enumerate(names):
            lay[name] = [line[i], line[i + 1]]
    for name, (a, b) in LIMBS.items():
        for s, end in ((1, ".L"), (-1, ".R")):
            lay[name + end] = [None if x is None else np.array(x) * (s, 1, 1) for x in (a, b)]
    pairs = list(MATCH)
    for name, (a, b) in lay.items():
        if not name.endswith(".R"):
            pairs += [(tuple(x), tuple(y)) for x, y in ((B[name].head, a), (B[name].tail, b)) if y is not None and (abs(y[0]) > 1e-6 or abs(x[0]) < 1e-6)]
    # One spot may be named twice; the last word on it wins.
    pairs = list({tuple(np.round(a, 4)): (a, b) for a, b in pairs}.values())
    move = spread(pairs)
    places = {}
    for b in B:
        if b.name.startswith("tail."):
            continue
        a, c = lay.get(b.name, (None, None))
        places[b.name] = (shape.warp(move(np.array(b.head)) if a is None else a)[0], shape.warp(move(np.array(b.tail)) if c is None else c)[0])
    for name, (a, c) in places.items():
        b = B[name]
        if not b.use_connect:
            b.head = a
        b.tail = c
    for (at, _, _), end, s in zip(shape.balls, "LR", (1, -1)):
        gaze = unit(np.array((s * shape.c["aim"], -1, 0.02)))
        b = B[f"eye.{end}"]
        b.head, b.tail = at, at + gaze * shape.c["eye_r"] * 2.2
    # The tail, bone by bone down the middle of its core.
    at = shape.tail_line(np.linspace(0, 1, TAIL_BONES + 1))[0]
    at[0] = shape.warp(np.array(SPINE[0]))[0]
    for i in range(1, TAIL_BONES + 1):
        name = f"tail.{i:03d}"
        b = B.get(name)
        if not b:
            b = B.new(name)
            b.head, b.parent, b.use_connect = at[i - 1], B[f"tail.{i - 1:03d}"], True
        if i == 1:
            b.head = at[0]
        b.tail = at[i]
        b.roll = 0
    # Later bones of a chain belong to the same shelf of controls.
    home = [c for c in meta.data.collections_all if "tail.002" in c.bones]
    for i in range(5, TAIL_BONES + 1):
        for c in home:
            c.assign(B[f"tail.{i:03d}"])
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return meta


def bind(shape, skin, balls):
    meta = fit_metarig(shape)
    pick(meta)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.rigify_generate()
    bpy.ops.object.mode_set(mode="OBJECT")
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE" and o is not meta)
    rig.name = f"{shape.who}_rig"
    meta.hide_set(True)
    meta.hide_render = True
    # Automatic weights give up on anything this small, so they are worked out on a
    # copy twenty times the size and brought back point for point.
    big, bones = skin.copy(), rig.copy()
    big.data, bones.data = skin.data.copy(), rig.data.copy()
    for x in (big, bones):
        bpy.context.collection.objects.link(x)
        x.modifiers.clear() if x is big else None
        x.animation_data_clear()
    for b in bones.pose.bones:
        for c in list(b.constraints):
            b.constraints.remove(c)
    bones.data.animation_data_clear()
    for x in (big, bones):
        pick(x)
        x.scale = (20, 20, 20)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.select_all(action="DESELECT")
    big.select_set(True)
    bones.select_set(True)
    bpy.context.view_layer.objects.active = bones
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    names = [g.name for g in big.vertex_groups]
    groups = [skin.vertex_groups.new(name=n) for n in names]
    lost = []
    for v in big.data.vertices:
        got = [(g.group, g.weight) for g in v.groups if g.weight > 0.001]
        if not got:
            lost.append(v.index)
        for g, w in got:
            groups[g].add([v.index], w, "REPLACE")
    # Claws and any stray point take the weights of the nearest skin that has some.
    if lost:
        from mathutils.kdtree import KDTree
        gone = set(lost)
        keep = [v for v in skin.data.vertices if v.index not in gone]
        tree = KDTree(len(keep))
        for i, v in enumerate(keep):
            tree.insert(v.co, i)
        tree.balance()
        for i in lost:
            _, k, _ = tree.find(skin.data.vertices[i].co)
            for g in keep[k].groups:
                groups[g.group].add([i], g.weight, "REPLACE")
    print(f"  bound to {len(names)} bones; {len(lost)} points borrowed their weights")
    for x in (big, bones):
        d = x.data
        bpy.data.objects.remove(x)
        (bpy.data.meshes if isinstance(d, bpy.types.Mesh) else bpy.data.armatures).remove(d)
    skin.parent = rig
    m = skin.modifiers.new("Armature", "ARMATURE")
    m.object = rig
    m.use_deform_preserve_volume = True
    for b, end in zip(balls, "LR"):
        follow = next(n for n in (f"MCH-eye.{end}", f"ORG-eye.{end}") if n in rig.data.bones)
        b.parent = rig
        g = b.vertex_groups.new(name=follow)
        g.add(range(len(b.data.vertices)), 1, "REPLACE")
        rig.data.bones[follow].use_deform = True
        m = b.modifiers.new("Armature", "ARMATURE")
        m.object = rig
    return rig


def pose(rig, turns):
    """Set controls by name; says so if one is not there."""
    for name, (kind, value) in turns.items():
        b = rig.pose.bones.get(name)
        if not b:
            print("  no control called", name)
            continue
        if kind == "turn":
            b.rotation_mode = "XYZ"
            b.rotation_euler = [math.radians(v) for v in value]
        else:
            b.location = value
    bpy.context.view_layer.update()


# --- Pictures -------------------------------------------------------------------


def camera(name="cam"):
    s = bpy.context.scene
    c = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    s.collection.objects.link(c)
    s.camera = c
    return c


def aim(cam, to, way, far=2.0):
    way = Vector(way).normalized()
    cam.location = Vector(to) + way * far
    cam.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()


VIEWS = {"front": (0, -1, 0), "side": (-1, 0, 0), "back": (0, 1, 0), "three-quarter": (-0.72, -0.72, 0.18)}


def clay(out, who, face_at):
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.show_cavity = True
    s.render.resolution_x = s.render.resolution_y = 800
    cam = camera()
    cam.data.type = "ORTHO"
    shots = [(n, (0, -0.02, 0.16), v, 0.48) for n, v in VIEWS.items()]
    shots += [("face", face_at, (0, -1, 0), 0.11), ("profile", face_at, (-1, 0, 0), 0.11), ("face34", face_at, (-0.6, -0.8, 0.1), 0.11)]
    for n, at, way, wide in shots:
        aim(cam, at, way)
        cam.data.ortho_scale = wide
        s.render.filepath = f"{out}/{who}-clay-{n}.png"
        bpy.ops.render.render(write_still=True)


def studio(size=800, samples=20):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.cycles.max_bounces, s.cycles.transmission_bounces, s.cycles.transparent_max_bounces = 10, 8, 8
    s.cycles_curves.shape = "RIBBONS"
    s.render.resolution_x = s.render.resolution_y = size
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    w = s.world = bpy.data.worlds.new("studio")
    w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    b.inputs[0].default_value, b.inputs[1].default_value = (0.80, 0.86, 0.95, 1), 0.55
    for at, power, wide, color in (((-0.9, -1.2, 1.1), 26, 0.7, (1, 0.96, 0.90)), ((1.2, -0.7, 0.6), 9, 1.0, (0.88, 0.93, 1)),
                                   ((0.3, 1.2, 1.1), 22, 0.6, (1, 0.93, 0.84))):
        d = bpy.data.lights.new("light", "AREA")
        d.energy, d.size, d.color = power, wide, color
        o = bpy.data.objects.new("light", d)
        o.location = at
        o.rotation_euler = (Vector((0, 0, 0.14)) - o.location).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    m = bpy.data.materials.new("floor")
    t, out = shader(m)
    d = t.nodes.new("ShaderNodeBsdfDiffuse")
    d.inputs[0].default_value = (0.42, 0.45, 0.50, 1)
    t.links.new(d.outputs[0], out.inputs[0])
    bpy.context.object.data.materials.append(m)
    bpy.context.object.name = "floor"


def shoot(out, who, shape, only=None):
    y, z = shape.c["eye_at"]
    cam = bpy.data.objects.get("cam") or camera()
    cam.data.type = "ORTHO"
    shots = [(n, (0, -0.045, 0.165), v if n != "three-quarter" else (-0.72, -0.72, 0.18), 0.56) for n, v in VIEWS.items()]
    if who.endswith("-pose"):
        y, z = y - 0.004, z - 0.006
    shots += [("face", (0, y, z - 0.004), (0, -1, 0.0), 0.16), ("face-side", (0, y + 0.03, z - 0.004), (-1, 0, 0), 0.18),
              ("face-three-quarter", (0, y, z - 0.004), (-0.55, -0.8, 0.08), 0.17)]
    for n, at, way, wide in shots:
        if only and n not in only:
            continue
        aim(cam, at, way)
        cam.data.ortho_scale = wide
        bpy.context.scene.render.filepath = f"{out}/{who}-{n}.png"
        bpy.ops.render.render(write_still=True)
        print(f"  {n}: {time.process_time():.0f} s")


def check(rig, skin, coats):
    """How well body and coat hold together in the pose it is in now."""
    deps = bpy.context.evaluated_depsgraph_get()
    me = skin.evaluated_get(deps).data
    P = coords(me)
    E = np.empty(len(me.edges) * 2, "i")
    me.edges.foreach_get("vertices", E)
    E = E.reshape(-1, 2)
    was = coords(skin.data)
    long = lambda x: np.linalg.norm(x[E[:, 0]] - x[E[:, 1]], axis=1)  # noqa: E731
    k = long(P) / np.maximum(long(was), 1e-6)
    tree = BVHTree.FromPolygons([tuple(v) for v in P], [tuple(x.vertices) for x in me.polygons])
    for o in coats:
        # Only the first step, which moves hair with the skin: grooming comes after.
        shown = [m.show_viewport for m in o.modifiers]
        for m in o.modifiers[1:]:
            m.show_viewport = False
        deps = bpy.context.evaluated_depsgraph_get()
        data = o.evaluated_get(deps).data
        first = [c.first_point_index for c in data.curves]
        H = np.empty(len(data.points) * 3, "f")
        data.position_data.foreach_get("vector", H)
        off = [tree.find_nearest(Vector(x))[3] for x in H.reshape(-1, 3)[first]]
        print(f"  {o.name}: roots within {max(off) * 1000:.2f} mm of the skin")
        for m, v in zip(o.modifiers, shown):
            m.show_viewport = v
    print(f"  skin stretch: 1% to 99% of edges {np.percentile(k, 1):.2f} to {np.percentile(k, 99):.2f}, "
          f"most the body moved {np.linalg.norm(P - was, axis=1).max() * 100:.1f} cm")


# A step forward with the head turned: every part of the body asked to bend at once.
STEP = {
    "torso": ("move", (0, 0, -0.006)), "chest": ("turn", (0, 0, 7)), "hips": ("turn", (0, 0, -6)),
    "neck": ("turn", (4, 0, 8)), "head": ("turn", (6, 18, 0)),
    "hand_ik.R": ("move", (0, -0.055, 0.022)), "hand_ik.L": ("move", (0, 0.030, 0)),
    "foot_ik.L": ("move", (0, -0.045, 0.012)), "foot_ik.R": ("move", (0, 0.030, 0)),
    "tail.002": ("turn", (0, 0, 12)), "tail.003": ("turn", (0, 0, 14)), "tail.005": ("turn", (0, 0, 14)),
}


def main():
    who, path, out, stage = (sys.argv[sys.argv.index("--") + 1:] + ["all"])[:4]
    out = os.path.abspath(out)  # Blender reads a short path from the drive, not from here
    os.makedirs(out, exist_ok=True)
    shape = Shape(who)
    blend = f"{out}/{who}_model_rigged.blend"
    only = [v for v in os.environ.get("VIEWS", "").split(",") if v]
    if stage in ("shots", "pose"):
        # Pictures come from the saved file, so they show what is really in it.
        bpy.ops.wm.open_mainfile(filepath=blend)
        s = bpy.context.scene
        s.render.resolution_x = s.render.resolution_y = int(os.environ.get("SIZE", 800))
        s.cycles.samples = int(os.environ.get("SAMPLES", 20))
        if stage == "pose":
            rig, skin = bpy.data.objects[f"{who}_rig"], bpy.data.objects[f"{who}_body"]
            pose(rig, STEP)
            check(rig, skin, [o for o in bpy.data.objects if o.type == "CURVES"])
            shoot(out, f"{who}-pose", shape, only or ("side", "three-quarter"))
        else:
            shoot(out, who, shape, only)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin, balls = build_skin(shape, path)
    P, B = coords(skin.data), coords(skin.data, "base")
    crown = P[(np.abs(B[:, 0]) < 0.01) & (B[:, 1] < -0.78) & (B[:, 2] < 0.46), 2].max()
    ears = P[(B[:, 2] > 0.47) & (B[:, 1] < -0.7), 2].max()
    print(f"{who}, bare skin in cm: ears {ears * 100:.1f}, crown {crown * 100:.1f}, nose to tail root "
          f"{(shape.tail_at[1] - P[:, 1].min()) * 100:.1f}, tail {shape.tail_long * 100:.1f}, top of tail {P[:, 2].max() * 100:.1f}")
    if stage == "shape":
        y, z = shape.c["eye_at"]
        clay(out, who, (0, y, z))
        return
    unwrap(skin)
    paint(shape, skin.data)
    img = bake(skin, f"{who}_coat", out)
    skin.data.materials.clear()
    skin.data.materials.append(skin_material(img))
    skin.add_rest_position_attribute = True
    look = eye_material()
    for b in balls:
        b.data.materials.append(look)
    fur(shape, skin, img)
    bind(shape, skin, balls)
    studio()
    camera()
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)


if __name__ == "__main__":
    main()
