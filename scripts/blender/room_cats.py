"""The cats the room wears, made light from the studio models `rigged_cats.py` saves.

  blender --background --factory-startup --python scripts/blender/room_cats.py -- \
      <nimbus|ivy> <folder with the .blend> <out-dir>

Each cat is one skin with two shapes, sitting and standing, a tail, and its eyes with
the whiskers. The room's own joints move them (`catModel.ts`): **every joint's place
is written into the file**, so no number has to be typed twice.

The coat is a few thousand hairs, each kept as the triangle it grows from and three
bends. `catSkin.ts` grows them, on both shapes, and thickens them into tufts.
"""
import gzip
import json
import math
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rigged_cats import (LIMBS, SPINE, Shape, coords, groom, grow, parts, pick, step, unit)  # noqa: E402

# How each cat sits, in cat space (nose at -Y): its spine from the shoulders down to
# the rump, as steps from the shoulders, and its folded back leg.
SIT = {
    "nimbus": dict(
        spine=((0.043, -0.026), (0.086, -0.064), (0.114, -0.104), (0.128, -0.132)),
        hind=dict(hip=(0.034, 0.112, 0.058), knee=(0.060, 0.036, 0.078), hock=(0.052, 0.122, 0.022),
                  heel=(0.055, 0.044, 0.014), toe=(0.057, 0.014, 0.004)),
        back=0.114, stand=0.081, neck=(0, 0.215, -0.055),
        tail=((0.000, 0.050, 0.082), (0.040, 0.036, 0.112), (0.082, 0.028, 0.094), (0.098, 0.026, 0.052),
              (0.098, 0.025, 0.010), (0.088, 0.024, -0.028), (0.068, 0.023, -0.054)),
    ),
    "ivy": dict(
        spine=((0.036, -0.020), (0.072, -0.050), (0.096, -0.082), (0.108, -0.104)),
        hind=dict(hip=(0.042, 0.094, 0.052), knee=(0.074, 0.030, 0.066), hock=(0.064, 0.104, 0.020),
                  heel=(0.066, 0.036, 0.012), toe=(0.068, 0.006, 0.003)),
        back=0.085, stand=0.055, neck=(0, 0.190, -0.050),
        tail=((0.000, 0.050, 0.030), (0.050, 0.040, 0.104), (0.116, 0.031, 0.100), (0.136, 0.029, 0.054),
              (0.135, 0.028, 0.008), (0.121, 0.027, -0.032), (0.096, 0.026, -0.060)),
    ),
}
TRIS, HAIRS, TAIL_HAIRS = 6400, 8200, 1800
POINT, BEND = 0.4 / 32767, 0.036 / 127
CUT = 0.10  # how far down the tail the body's skin stops


def room(p, back):
    """Cat space to the room's: x across, y up, the nose at -Z."""
    p = np.atleast_2d(p)
    return np.c_[-p[:, 0], p[:, 2], p[:, 1] + back]


def turn(a, b):
    """The smallest turn that takes direction `a` to `b`."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def segments(shape, sit):
    """Each stretch of bone: where it runs standing, where sitting, and the joint of the
    room that carries it."""
    J = shape.warp(SPINE)[::-1]  # shoulders first
    S = np.vstack((J[:1], J[0] + np.array([(0, y, z) for y, z in sit["spine"]])))
    out = {f"spine.{3 - i:03d}" if i < 3 else "spine": (J[i], J[i + 1], S[i], S[i + 1], "catBody") for i in range(4)}
    for side, s in (("L", 1), ("R", -1)):
        at = {}
        for name in ("thigh", "shin", "foot", "r_toe"):
            a, b = LIMBS[name]
            at[name] = [None if x is None else shape.warp(np.array(x) * (s, 1, 1))[0] for x in (a, b)]
        stand = [at["thigh"][0], at["thigh"][1], at["shin"][1], at["foot"][1], at["r_toe"][1]]
        h = sit["hind"]
        # Named from the shoulders, like the spine.
        fold = [np.array((h[k][0] * s, J[0][1] + h[k][1], h[k][2])) for k in ("hip", "knee", "hock", "heel", "toe")]
        for i, (name, joint) in enumerate((("thigh", "catHip"), ("shin", "catKnee"), ("foot", "catKnee"), ("r_toe", "catPaw"))):
            out[f"{name}.{side}"] = (stand[i], stand[i + 1], fold[i], fold[i + 1], f"{joint}B{side}")
    return out


def moved(p, seg):
    a, b, c, d, _ = seg
    long, now = np.linalg.norm(b - a), np.linalg.norm(d - c)
    along = (b - a) / long
    q = p - a
    # Shorter or longer along the bone only; its thickness is the cat's own.
    q = q + ((q @ along) * (now / long - 1))[:, None] * along
    return c + q @ turn(b - a, d - c).T


def carried(name):
    """For one of Rigify's bones: the stretch it lies on (None if it stays put as the cat
    sits), and the shares of the room's joints that carry it."""
    bone = name.removeprefix("DEF-")
    side = "L" if ".L" in bone else "R" if ".R" in bone else ""
    kind = bone.split(".")[0]
    if kind == "spine":
        n = int(bone.split(".")[1]) if "." in bone else 0
        if n <= 2:
            return ("spine" if n == 0 else f"spine.{n:03d}"), {"catBody": 1}
        if n == 3:
            return "spine.003", {"catBody": 0.5, "catChest": 0.5}
        return None, {4: {"catChest": 0.75, "catNeck": 0.25}, 5: {"catChest": 0.35, "catNeck": 0.65}}.get(n, {"catNeck": 1})
    if kind == "pelvis":
        return "spine", {"catBody": 1}
    if kind == "belly":
        return "spine.002", {"catBody": 1}
    if kind == "tail":
        return "spine", {"catBody": 1}
    if kind in ("Breast", "shoulder"):
        return None, {"catChest": 1}
    if kind == "ear":
        return None, {f"catEar{side}": 1}
    if kind == "upper_arm":
        return None, {f"catHipF{side}": 1}
    if kind == "forearm":
        return None, {f"catKneeF{side}": 1}
    if kind == "hand" or kind.startswith("f_"):
        return None, {f"catPawF{side}": 1}
    if kind == "thigh":
        return f"thigh.{side}", {f"catHipB{side}": 1}
    if kind in ("shin", "foot"):
        return f"{kind}.{side}", {f"catKneeB{side}": 1}
    if kind.startswith("r_"):
        return f"r_toe.{side}", {f"catPawB{side}": 1}
    return None, {"catNeck": 1}  # the face


JOINTS = ["catBody", "catChest", "catNeck", "catEarR", "catEarL"] + [
    f"cat{j}{e}{s}" for e in "FB" for s in "RL" for j in ("Hip", "Knee", "Paw")]


def smooth(P, E, free, times):
    count = np.maximum(np.bincount(E.ravel(), minlength=len(P)), 1)[:, None]
    for _ in range(times):
        total = np.zeros_like(P)
        np.add.at(total, E[:, 0], P[E[:, 1]])
        np.add.at(total, E[:, 1], P[E[:, 0]])
        P = P + (total / count - P) * 0.5 * free[:, None]
    return P


def lighten(skin, want, keep):
    """A copy with fewer triangles, spending them where `keep` is high."""
    o = skin.copy()
    o.data = skin.data.copy()
    bpy.context.collection.objects.link(o)
    o.modifiers.clear()
    o.parent = None
    o.vertex_groups.clear()
    g = o.vertex_groups.new(name="keep")
    for i, k in enumerate(keep):
        g.add([i], float(k), "REPLACE")
    pick(o)
    m = o.modifiers.new("t", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier="t")
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = want / len(o.data.polygons)
    m.vertex_group, m.invert_vertex_group, m.vertex_group_factor = "keep", True, 1.0
    bpy.ops.object.modifier_apply(modifier="d")
    T = np.empty(len(o.data.polygons) * 3, "i")
    o.data.polygons.foreach_get("vertices", T)
    P = coords(o.data)
    bpy.data.objects.remove(o)
    return P, T.reshape(-1, 3)


def host(P, T, count, weigh, rng):
    area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    w = area * weigh
    t = np.sort(rng.choice(len(T), count, p=w / w.sum()))
    a, b = rng.random(count), rng.random(count)
    flip = a + b > 1
    return t, np.where(flip, 1 - a, a), np.where(flip, 1 - b, b)


def normals(P, T):
    N = np.zeros_like(P)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], f)
    return unit(N)


def coat(shape, P, B, T, count, weigh, rng, grow_ears=True):
    """Hairs as (triangle, where on it, three bends), standing."""
    N = normals(P, T)
    t, a, b = host(P, T, count, weigh, rng)
    k = np.c_[1 - a - b, a, b][..., None]
    q, p, n = (B[T[t]] * k).sum(1), (P[T[t]] * k).sum(1), unit((N[T[t]] * k).sum(1))
    long, way, lift, fall, m = groom(shape, q, p, n)
    if grow_ears:
        # The long hair out of the ears, which the studio cat has as separate wisps.
        inner = (m["ear"] > 0.3) & (n[:, 1] < -0.2) & (rng.random(count) < 0.6)
        long = np.where(inner, 0.018, long)
        way = np.where(inner[:, None], np.c_[np.sign(q[:, 0]) * 0.5, 0 * q[:, 0] - 0.3, 0 * q[:, 0] + 1], way)
        lift = np.where(inner, 0.5, lift)
    long = long * rng.uniform(0.72, 1.12, count) * (1 - 0.18 * m["tail"])
    ok = long > 0.001
    tree = BVHTree.FromPolygons([tuple(v) for v in P], [tuple(x) for x in T])
    H = grow(p[ok], n[ok], long[ok], way[ok], lift[ok], fall[ok], rng, tree)[:, (0, 2, 4, 7)]
    return t[ok], a[ok], b[ok], np.diff(H, axis=1)


class File:
    def __init__(self):
        self.blob, self.parts = bytearray(), []

    def put(self, fmt, values):
        while len(self.blob) % 4:
            self.blob.append(0)
        at = len(self.blob)
        v = np.asarray(values).ravel()
        kind = {"h": "<i2", "H": "<u2", "b": "i1", "B": "u1"}[fmt]
        # Steps from one point to the next wrap round; the page adds them back up.
        self.blob.extend(np.round(v).astype("i8").astype(kind).tobytes())
        return at

    def steps(self, fmt, values, size):
        v = np.round(np.asarray(values, float)).astype("i8").reshape(-1, size)
        return self.put(fmt, np.diff(v, axis=0, prepend=np.zeros((1, size), "i8")))

    def skin(self, name, kind, sit, stand, color, T, bones=None, weights=None, hairs=None):
        # Points in the order the triangles first ask for them.
        order, seen = [], {}
        for v in T.ravel():
            if v not in seen:
                seen[v] = len(order)
                order.append(v)
        order = np.array(order)
        I = [seen[v] for v in T.ravel()]
        back, newest = [], 0
        for i in I:
            back.append(newest - i)
            newest += i == newest
        tone = 255 * np.sqrt(np.clip(color[order], 0, 1))
        part = dict(name=name, kind=kind, verts=len(order), indices=len(I),
                    at=self.steps("h", sit[order] / POINT, 3), color=self.steps("B", tone, 3), index=self.put("H", back))
        if stand is not None:
            part["stand"] = self.steps("h", stand[order] / POINT, 3)
        if weights is not None:
            W = weights[order]
            top = np.argsort(-W, axis=1)[:, :4]
            w = np.take_along_axis(W, top, 1)
            w = w / w.sum(1, keepdims=True)
            w8 = np.floor(w * 255)
            w8[:, 0] += 255 - w8.sum(1)
            part.update(bones=bones, joint=self.put("B", np.where(w8 > 0, top, 0)), share=self.put("B", w8))
        if hairs is not None:
            t, a, b, bends = hairs
            # Standing bends, in the room's axes.
            B = np.stack((-bends[..., 0], bends[..., 2], bends[..., 1]), -1)
            part.update(hairs=len(t), host=self.steps("H", t, 1), spot=self.put("B", np.c_[a, b] * 255),
                        bends=self.put("b", np.clip(B / BEND, -127, 127)))
        self.parts.append(part)

    def save(self, path, cat):
        note = json.dumps(dict(point=POINT, bend=BEND, cat=cat, parts=self.parts), separators=(",", ":")).encode()
        note += b" " * (-(len(note) + 4) % 4)
        data = gzip.compress(struct.pack("<I", len(note)) + note + bytes(self.blob), 9, mtime=0)
        with open(path, "wb") as f:
            f.write(data)
        return len(data)


def eye_piece(shape, ball, s):
    """A light eyeball: rings that fall on the edges of its colours, and a glint."""
    V = coords(ball.data)
    r = shape.c["eye_r"]
    mid = (V[0] + V[-1]) / 2
    look = unit(V[0] - V[-1])
    right = unit(np.cross(look, (0, 0, 1)))
    up = np.cross(right, look)
    iris = np.array(shape.c["iris"])
    dark, rim = np.full(3, 0.002), np.array((0.025, 0.010, 0.004))
    rings = [(0, dark), (17, dark), (31, dark), (32, iris * 1.25), (44, iris * 1.1), (58, iris * 0.8), (67, iris * 0.6), (70, rim), (84, rim), (104, rim)]
    around, P, C, T = 24, [], [], []
    for i, (deg, c) in enumerate(rings):
        for j in range(around):
            g = math.tau * j / around
            # Only the pupil is an oval, and the rings settle to round by the iris's edge.
            slim = 0.12 * float(step(60, 32, deg))
            t = math.radians(deg) * (1 - slim * math.cos(g) ** 2 + slim * 0.6 * math.sin(g) ** 2)
            P.append(mid + r * (look * math.cos(t) + (right * math.cos(g) + up * math.sin(g)) * math.sin(t)))
            C.append(c)
            if i:
                a, b = i * around + j, i * around + (j + 1) % around
                T += [(a - around, b - around, a), (b - around, b, a)]
    base = len(P)
    spot = unit(look + right * 0.30 + up * 0.36)
    x, y = unit(np.cross(spot, up)), up
    P.append(mid + spot * r * 1.03)
    C.append(np.ones(3))
    for j in range(8):
        g = math.tau * j / 8
        P.append(mid + spot * r * 1.02 + (x * math.cos(g) + y * math.sin(g)) * r * 0.13)
        C.append(np.ones(3))
        T.append((base, base + 1 + j, base + 1 + (j + 1) % 8))
    P, C, T = np.array(P), np.array(C), np.array(T)
    # Every face turned outward.
    out = ((np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])) * (P[T].mean(1) - mid)).sum(1) < 0
    T[out] = T[out][:, ::-1]
    return P, C, T


def whisker_piece(o):
    """The studio whiskers as three-sided threads, thick enough to be seen across a room."""
    H = np.empty(len(o.data.points) * 3, "f")
    o.data.position_data.foreach_get("vector", H)
    H = H.reshape(-1, 12, 3)
    r = np.empty(len(o.data.points), "f")
    o.data.attributes["radius"].data.foreach_get("value", r)
    thick = r.reshape(-1, 12)[:, 0]
    P, C, T = [], [], []
    for line, w in zip(H[:, (0, 2, 4, 6, 8, 11)].astype(float), thick):
        if w < 0.00005:
            continue  # the ears' wisps: the coat grows those
        base = len(P)
        for i, x in enumerate(line):
            d = unit(line[min(i + 1, 5)] - line[max(i - 1, 0)])
            u = unit(np.cross(d, (0.1, 0.2, 1)))
            v = np.cross(d, u)
            for k in range(3):
                g = math.tau * k / 3
                P.append(x + (u * math.cos(g) + v * math.sin(g)) * 0.00042 * (1 - 0.75 * i / 5))
                C.append((0.93, 0.90, 0.85))
        for i in range(5):
            for k in range(3):
                a, b = base + i * 3 + k, base + i * 3 + (k + 1) % 3
                T += [(a, b, a + 3), (b, b + 3, a + 3)]
    return np.array(P), np.array(C), np.array(T)


def main():
    who, folder, out = sys.argv[sys.argv.index("--") + 1:]
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f"{folder}/{who}_model_rigged.blend"))
    shape, sit = Shape(who), SIT[who]
    rng = np.random.default_rng(1998)
    skin = bpy.data.objects[f"{who}_body"]
    balls = [bpy.data.objects[f"{who}_eye.{s}"] for s in "LR"]
    wide = 0.34 if who == "nimbus" else 0.22
    shape.eyes = []
    for ball, s in zip(balls, (1, -1)):
        V = coords(ball.data)
        shape.eyes.append((V[0] + V[-1]) / 2 + unit(np.array((s * wide, -1, 0.03))) * shape.c["eye_r"] * 0.6)

    P, B = coords(skin.data), coords(skin.data, "base")
    col = np.empty(len(P) * 4, "f")
    skin.data.color_attributes["Col"].data.foreach_get("color", col)
    C = col.reshape(-1, 4)[:, :3].astype(float)
    W = np.zeros((len(P), len(skin.vertex_groups)))
    for v in skin.data.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

    # Sit it down: every point goes with the bones it hangs from.
    segs = segments(shape, sit)
    D, J = np.zeros_like(P), np.zeros((len(P), len(JOINTS)))
    for g in skin.vertex_groups:
        w = W[:, g.index]
        seg, shares = carried(g.name)
        D += w[:, None] * (P if seg is None else moved(P, segs[seg]))
        for name, k in shares.items():
            J[:, JOINTS.index(name)] += w * k
    E = np.empty(len(skin.data.edges) * 2, "i")
    skin.data.edges.foreach_get("vertices", E)
    m = parts(B)
    h = m["h"]
    free = (1 - m["head"]) * step(-0.60, -0.50, B[:, 1]) * step(0.05, 0.15, h)
    D = smooth(D, E.reshape(-1, 2), free, 25)
    J = smooth(J, E.reshape(-1, 2), (1 - m["head"]) * step(0.12, 0.25, h), 12)
    D[:, 2] = np.maximum(D[:, 2], 0.0005)

    # The tail lies curled along its own line.
    s, off, w = shape.tail_part(B)
    s = np.clip(s, 0, 1)
    L = np.array(sit["tail"])
    # The stub the body keeps is drawn in behind the coat: the tail grows from there.
    inside = np.array((0, L[0][2] - sit["back"], L[0][1]))
    D = D + (inside - D) * (0.92 * w * step(-0.01, CUT * 0.7, s))[:, None]
    gone = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
    on_line = lambda t: np.stack([np.interp(t * gone[-1], gone, L[:, i]) for i in range(3)], -1)  # noqa: E731
    at, along = shape.tail_line(s)
    away = P - at
    up = np.cross(along, (1, 0, 0))
    # It starts where the body's skin stops, well inside the rump.
    s = np.clip((s - CUT) / (1 - CUT), 0, 1)
    fwd = unit(on_line(np.minimum(s + 0.06, 1)) - on_line(np.maximum(s - 0.06, 0)))
    over = unit(np.array((0, 1, 0)) - fwd * fwd[:, 1:2])
    across = np.cross(fwd, over)
    curled = on_line(s) + across * (away[:, :1]) + over * (away * up).sum(1)[:, None] + fwd * (away * along).sum(1)[:, None]

    head = np.maximum(m["head"], m["ear"])
    keep = np.clip(0.05 + 0.75 * head + 0.25 * step(0.08, 0.03, h), 0, 1)
    keep = np.maximum(keep, step(2.2, 1.2, shape.rim_gap(P)) * head)
    keep = np.maximum(keep, 0.45 * w)
    LP, LT = lighten(skin, TRIS, keep)
    tree = KDTree(len(P))
    for i, v in enumerate(P):
        tree.insert(v, i)
    tree.balance()
    near = np.array([tree.find(v)[1] for v in LP])
    LP, LD, LB, LC, LJ, LK = P[near], D[near], B[near], C[near], J[near], curled[near]
    solid = (near[LT[:, 0]] != near[LT[:, 1]]) & (near[LT[:, 1]] != near[LT[:, 2]]) & (near[LT[:, 0]] != near[LT[:, 2]])
    LT = LT[solid]
    ts, _, tw = shape.tail_part(LB)
    is_tail = ((ts > CUT) & (tw > 0.5))[LT].all(1)
    body, tail = LT[~is_tail], LT[is_tail]

    # A lid where the tail was cut off: through the fur, the hole showed as a dark spot.
    edges = {}
    for tri in body:
        for k in range(3):
            a, b = int(tri[k]), int(tri[(k + 1) % 3])
            edges[(min(a, b), max(a, b))] = None if (min(a, b), max(a, b)) in edges else (a, b)
    rim = [e for e in edges.values() if e and ts[e[0]] > CUT * 0.3 and tw[e[0]] > 0.3]
    ring = sorted({v for e in rim for v in e})
    # Drawn in a little, so it is round rather than flat.
    LP, LD, LB, LC, LJ, LK = (np.vstack((x, x[ring].mean(0))) for x in (LP, LD, LB, LC, LJ, LK))
    body = np.vstack((body, [(b, a, len(LP) - 1) for a, b in rim]))

    f = File()
    q = parts(LB)
    dense = lambda T, k: k[T].mean(1)  # noqa: E731
    face = np.maximum(q["head"], q["ear"])
    f.skin("body", "coat", room(LD, sit["back"]), room(LP, sit["stand"]), LC, body, JOINTS, LJ,
           coat(shape, LP, LB, body, HAIRS, dense(body, 1 + 3.2 * face + 1.6 * step(0.32, 0.22, q["h"])), rng))
    f.skin("tail", "coat", LK, room(LP, 0), LC, tail, None, None,
           coat(shape, LP, LB, tail, TAIL_HAIRS, dense(tail, step(CUT, CUT + 0.12, ts)), rng, False))
    bits = [eye_piece(shape, b, s) for b, s in zip(balls, (1, -1))] + [whisker_piece(bpy.data.objects[f"{who}_whiskers"])]
    VP, VC, VT, n = [], [], [], 0
    for p, c, t in bits:
        VP.append(p)
        VC.append(c)
        VT.append(t + n)
        n += len(p)
    f.skin("eyes", "eye", room(np.vstack(VP), sit["back"]), None, np.vstack(VC), np.vstack(VT))

    arm, paw = (shape.warp(np.array(x) * (-1, 1, 1))[0] for x in (LIMBS["upper_arm"][0], LIMBS["hand"][1]))
    fold = segs["thigh.R"][2], segs["foot.R"][3]
    place = lambda p, y=None: [round(float(v), 5) for v in room(p, sit["back"])[0]] if y is None else [round(float(v), 5) for v in (room(p, sit["back"])[0] * (1, 0, 1) + (0, y, 0))]  # noqa: E731
    root = room(shape.tail_line(np.array([CUT * 0.5]))[0], sit["stand"])[0]
    cat = dict(front=[place(arm), place(paw, 0.019)], hind=[place(fold[0]), place(fold[1], 0.019)], neck=sit["neck"],
               ear=place(shape.warp((-0.080, -0.862, 0.436))[0]),
               tail=sit["tail"], neckStands=[0, 0, round(sit["stand"] - sit["back"], 5)],
               tailStands=[round(float(v), 5) for v in root - L[0]])
    size = f.save(f"{out}/{who}.bin", cat)
    print(f"{who}: {size / 1024:.0f} KB,", ", ".join(f"{p['name']} {p['indices'] // 3} triangles {p.get('hairs', 0)} hairs" for p in f.parts))
    print(" ", cat)


main()
