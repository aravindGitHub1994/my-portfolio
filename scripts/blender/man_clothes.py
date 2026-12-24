"""The figure's clothes (ADR-018, ADR-019): tee, jeans, trainers and watch, seated.

Written in the figure's own space, feet on the ground, then moved so the neck
pivot is the origin, which is where the head is built. (x, forward, up)

The elbow and wrist are where they were when the clothes were made; `man_room.py`
turns the sleeves and the watch to where `buildBody.ts` has them now.
"""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from kit import ball, chain, join, lighten, melt, mix, paint, step, surface, wires

NECK = Vector((0, 0.045, 1.15))
SHOULDER, ELBOW, WRIST = Vector((0.2, 0.06, 1.02)), Vector((0.26, 0.14, 0.80)), Vector((0.12, 0.365, 0.79))
HIP, KNEE, ANKLE = Vector((0.09, 0.02, 0.50)), Vector((0.105, 0.36, 0.52)), Vector((0.108, 0.33, 0.10))

TEE, RIB = (0.0185, 0.0190, 0.0230), (0.0130, 0.0132, 0.0165)
DENIM, SEAM = (0.050, 0.080, 0.145), (0.030, 0.050, 0.095)
WHITE, SOLE = (0.62, 0.60, 0.55), (0.78, 0.76, 0.70)


def sided(v, s):
    return Vector((v.x * s, v.y, v.z))


def curve(keys, t):
    """Smooth line through (t, value...) keys."""
    if t <= keys[0][0]:
        return keys[0][1:]
    for i in range(len(keys) - 1):
        a, b = keys[i], keys[i + 1]
        if t <= b[0]:
            before, after = keys[max(i - 1, 0)], keys[min(i + 2, len(keys) - 1)]
            u = (t - a[0]) / (b[0] - a[0])
            out = []
            for k in range(1, len(a)):
                m0 = (b[k] - before[k]) / max(b[0] - before[0], 1e-6) * (b[0] - a[0])
                m1 = (after[k] - a[k]) / max(after[0] - a[0], 1e-6) * (b[0] - a[0])
                out.append(
                    (2 * u**3 - 3 * u * u + 1) * a[k]
                    + (u**3 - 2 * u * u + u) * m0
                    + (3 * u * u - 2 * u**3) * b[k]
                    + (u**3 - u * u) * m1
                )
            return out
    return keys[-1][1:]


def loft(name, rows, around, place, color, close=False):
    """A tube: `place(row 0..1, angle)` gives each point."""
    V, F, C = [], [], []
    for i in range(rows + 1):
        for j in range(around):
            p = place(i / rows, j / around * math.tau)
            V.append(p)
            C.append(color(i / rows, p))
    for i in range(rows):
        for j in range(around):
            j2 = (j + 1) % around
            F.append((i * around + j, i * around + j2, (i + 1) * around + j2, (i + 1) * around + j))
    if close:
        F.append(tuple(range(around))[::-1])
    return surface(name, V, F, C)


def crease(p, scale, sharp=2.0):
    """Cloth folds: long soft ridges with narrow valleys between."""
    n = noise.noise(p * scale)
    return 1 - abs(n) ** (1 / sharp) * 1.6


# --- Tee ----------------------------------------------------------------------

# height, half width, depth in front, depth behind
TORSO = [
    (0.455, 0.176, 0.124, 0.122),
    (0.50, 0.178, 0.132, 0.124),
    (0.58, 0.168, 0.128, 0.110),
    (0.68, 0.158, 0.114, 0.098),
    (0.78, 0.168, 0.116, 0.103),
    (0.87, 0.184, 0.124, 0.108),
    (0.94, 0.200, 0.120, 0.108),
    (0.99, 0.213, 0.106, 0.102),
    (1.036, 0.210, 0.088, 0.100),
    (1.063, 0.164, 0.068, 0.098),
    (1.083, 0.100, 0.052, 0.091),
    (1.100, 0.061, 0.041, 0.081),
]


def lean(z):
    return (z - 0.48) * 0.075 + 0.002


def torso_point(t, a, inset=0.0):
    z = 0.455 + (1.100 - 0.455) * t
    w, front, back = curve(TORSO, z)
    c, s = math.cos(a), math.sin(a)
    k = 2 / 2.35  # a little squarer than an ellipse
    x = math.copysign(abs(c) ** k, c) * (w - inset)
    y = math.copysign(abs(s) ** k, s) * ((front if s > 0 else back) - inset)
    # The collar dips in front.
    top = step(0.90, 1.0, t)
    return Vector((x, y + lean(z), z - 0.020 * top * step(-0.4, 1.0, s)))


def torso_cloth(t, a):
    p = torso_point(t, a)
    out = Vector((p.x, (p.y - lean(p.z)) * 1.4, 0)).normalized()
    side = abs(p.x)
    d = 0
    # Pulled from the armpits across the chest and the shoulder blades.
    pit = Vector((0.175, 0, 0.945))
    dx, dz = side - pit.x, p.z - pit.z
    r = math.hypot(dx, dz)
    ang = math.atan2(dz, -dx)
    d += 0.0048 * math.cos(ang * 7.0 + noise.noise(p * 9) * 2.2) * math.exp(-r / 0.085) * step(0.0, 0.03, r)
    # Slumped at the waist, where he sits: folds that sag toward the middle.
    low = step(0.74, 0.58, p.z)
    d += 0.0042 * low * math.sin(p.z * 88 + side * 13 + noise.noise(Vector((p.x * 7, p.y * 7, p.z * 3))) * 3.4)
    # And a few long ones hanging from the shoulders.
    d += 0.0035 * step(0.98, 0.86, p.z) * crease(Vector((p.x * 13, p.y * 13, p.z * 2.6)), 1.0)
    return p + out * d * step(1.0, 0.93, t)


def tee_color(t, p):
    n = noise.noise(p * 40) * 0.10
    hem = step(0.020, 0.012, t) * step(0.002, 0.006, t)
    return mix(tuple(x * (1 + n) for x in TEE), RIB, 0.7 * hem)


def build_tee():
    body = loft("torso_tee", 110, 144, torso_cloth, tee_color)

    # Ribbed collar: a band standing on the neck hole, with its ribs cut in.
    def rib(t, a):
        p = torso_point(0.985, a)
        c = Vector((0, lean(p.z), p.z))
        d = p - c
        d.z = 0
        d.normalize()
        turn = t * math.tau
        ribs = 0.0006 * math.cos(a * 90)
        # Sewn over the edge of the shirt: a gap there shows his neck through it.
        h, w = 0.0125, 0.0042
        return p + d * (math.cos(turn) * (w + ribs) - 0.0005) + Vector((0, 0, math.sin(turn) * h))

    collar = loft("collar", 14, 360, rib, lambda t, p: RIB)
    join(body, [collar])

    sleeves = []
    for s in (1, -1):
        A, B = sided(SHOULDER, s), sided(ELBOW, s)
        d = (B - A).normalized()
        u = d.cross(Vector((0, 1, 0))).normalized()
        v = d.cross(u)
        reach = (B - A).length

        def sleeve(t, a, inner=0.0):
            # A rounded shoulder, then a loose tube that opens at the hem.
            cap = 0.22
            if t < cap:
                turn = t / cap * math.pi / 2
                along, r = -0.036 * math.cos(turn), 0.0505 * math.sin(turn)
            else:
                along = (t - cap) / (1 - cap) * 0.68 * reach
                r = curve([(0, 0.0505), (0.05, 0.0535), (0.10, 0.0560), (0.16, 0.0605)], along)[0]
            # Set in toward the chest at the top, so the shoulder is one line.
            p = (
                A
                + Vector((-0.018 * s, 0, -0.010)) * step(0.07, -0.02, along)
                + d * along
                + (u * math.cos(a) + v * math.sin(a)) * (r - inner)
            )
            fold = (
                0.0026
                * step(0.02, 0.08, along)
                * math.sin(along * 95 + math.cos(a - 1.1) * 4.2 + noise.noise(p * 12) * 3.2)
            )
            fold += 0.0022 * crease(p, 21)
            return p + (u * math.cos(a) + v * math.sin(a)) * fold * step(1.0, 0.9, t)

        o = loft(
            f"sleeve{'R' if s > 0 else 'L'}",
            46,
            64,
            sleeve,
            lambda t, p: mix(tee_color(0.5, p), RIB, 0.7 * step(0.90, 0.915, t) * step(0.94, 0.925, t)),
        )
        lining = loft("lining", 6, 64, lambda t, a: sleeve(1 - 0.3 * t, a, 0.0025), lambda t, p: RIB)
        join(o, [lining])
        sleeves.append(o)
    return body, sleeves


# --- Jeans and trainers ------------------------------------------------------------


def denim(p):
    worn = 0.35 * step(0.1, 0.5, noise.noise(p * 7)) + 0.12 * noise.noise(p * 90)
    return tuple(x * (1 + worn) for x in DENIM)


def ruffle(o, folds):
    for v in o.data.vertices:
        v.co += v.normal * folds(v.co)
    o.data.update()


def lace(skin, G, y):
    """One lace straight across the shoe, lying on its top with both ends tucked in."""
    pts = []
    for i in range(9):
        x = (i / 4 - 1) * 0.021
        top = skin.ray_cast(G + Vector((x, y, 0.2)), Vector((0, 0, -1)))[0]
        pts.append(top + Vector((0, 0, 0.0012 - 0.0050 * step(0.017, 0.021, abs(x)))))
    return pts, 0.0026, SOLE, 0


def build_legs():
    seat = melt(
        "jeans_seat",
        [
            ball((0, 0.008, 0.492), (0.150, 0.098, 0.076)),
            ball((0, -0.015, 0.470), (0.142, 0.086, 0.066)),
            *[ball(sided(HIP, s) + Vector((0, 0.02, -0.004)), (0.0800, 0.0920, 0.0770)) for s in (1, -1)],
        ],
        denim,
        voxel=0.005,
        smooth=10,
        tris=5000,
    )
    parts = [seat]
    for s in (1, -1):
        H, K, A = (sided(x, s) for x in (HIP, KNEE, ANKLE))
        thigh = melt(
            "thigh",
            chain([H, H.lerp(K, 0.5), H.lerp(K, 0.86), K], [0.074, 0.0695, 0.0600, 0.0560], per=9),
            denim,
            voxel=0.0042,
            smooth=6,
            tris=6000,
        )
        ruffle(
            thigh,
            lambda p, H=H: (
                0.0050
                * math.sin((p.y - H.y) * 95 + p.z * 40 + noise.noise(p * 11) * 3)
                * (step(0.15, 0.06, p.y) + 0.5 * step(0.25, 0.32, p.y) * step(0.37, 0.33, p.y))
            ),
        )
        shin = melt(
            "shin",
            chain([K, K.lerp(A, 0.12), K.lerp(A, 0.45), A.lerp(K, 0.04)], [0.0560, 0.0575, 0.0555, 0.0560], per=10),
            denim,
            voxel=0.0042,
            smooth=6,
            tris=6000,
        )
        ruffle(
            shin,
            lambda p: (
                0.0048
                * math.sin(p.z * 105 + p.x * 30 + noise.noise(p * 10) * 3.2)
                * (0.6 * step(0.36, 0.44, p.z) * step(0.50, 0.45, p.z) + step(0.26, 0.12, p.z))
            ),
        )
        for o in (thigh, shin):
            o.data.color_attributes.remove(o.data.color_attributes[0])
            paint(
                o,
                lambda p, H=H: mix(
                    denim(p), SEAM, 0.7 * step(0.0035, 0.0012, abs(p.x - H.x - 0.062 * (1 if H.x > 0 else -1)))
                ),
            )
        G = Vector((A.x, A.y, 0))
        shoe = melt(
            "trainer",
            [
                ball(G + Vector((0, -0.020, 0.062)), (0.0370, 0.0430, 0.0440)),
                ball(G + Vector((0, 0.040, 0.052)), (0.0390, 0.0560, 0.0350)),
                ball(G + Vector((0, 0.105, 0.042)), (0.0420, 0.0520, 0.0250)),
                ball(G + Vector((0, 0.010, 0.095)), (0.0360, 0.0380, 0.0260)),
            ],
            lambda p: WHITE,
            voxel=0.003,
            smooth=6,
            tris=3000,
        )
        sole = melt(
            "sole",
            [
                ball(
                    G + Vector((0, -0.032 + 0.150 * k / 14, 0.0145)),
                    (curve([(0, 0.036), (0.35, 0.036), (0.8, 0.045), (1, 0.041)], k / 14)[0], 0.034, 0.0145),
                )
                for k in range(15)
            ],
            lambda p: SOLE,
            voxel=0.003,
            smooth=4,
            tris=1500,
        )
        skin = BVHTree.FromPolygons([v.co for v in shoe.data.vertices], [p.vertices[:] for p in shoe.data.polygons])
        # From under the hem to where the toe begins.
        laces = wires("laces", [lace(skin, G, 0.050 + k * 0.011) for k in range(5)], sides=5)
        join(shoe, [sole, laces])
        parts += [thigh, shin, shoe]
    return parts


def build_watch():
    A, W = sided(ELBOW, -1), sided(WRIST, -1)
    d = (W - A).normalized()
    at = W - d * 0.026
    turn = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0285, minor_radius=0.0030, major_segments=40, minor_segments=10)
    strap = bpy.context.object
    strap.data.transform(Matrix.Translation(at) @ turn @ Matrix.Diagonal((1.12, 0.94, 3.2, 1)))
    paint(strap, lambda p: (0.018, 0.019, 0.022))
    strap.data.polygons.foreach_set("use_smooth", [True] * len(strap.data.polygons))

    # A squared-off round, as watch cases are.
    def shell(t, a, w=0.0155, h=0.0175, z=0.0265, thick=0.0085):
        k = 2 / 3.4
        r = math.sin(t * math.pi) ** 0.35 if 0 < t < 1 else 0.001
        return at + Vector(
            (
                math.copysign(abs(math.cos(a)) ** k, math.cos(a)) * w * r,
                math.copysign(abs(math.sin(a)) ** k, math.sin(a)) * h * r,
                z + thick * t,
            )
        )

    case = loft("case", 12, 40, shell, lambda t, p: (0.016, 0.016, 0.018))
    glass = loft(
        "glass", 8, 40, lambda t, a: shell(t, a, 0.0130, 0.0150, 0.0340, 0.0018), lambda t, p: (0.004, 0.005, 0.007)
    )
    join(strap, [case, glass])
    strap.name = "watch"
    return strap


def web(o, joint, kind, tris):
    """One piece as the room's file wants it."""
    lighten(o, tris)
    me = o.data
    me.calc_loop_triangles()
    return dict(
        joint=joint,
        kind=kind,
        points=np.array([v.co[:] for v in me.vertices]),
        normals=np.array([v.normal[:] for v in me.vertices]),
        colors=np.array([c.color[:3] for c in me.color_attributes[0].data]),
        tris=np.array([t.vertices[:] for t in me.loop_triangles]),
    )


def pieces():
    """Every garment, moved so the neck pivot is the origin."""
    before = set(bpy.data.objects)
    tee, sleeves = build_tee()
    legs = build_legs()
    watch = build_watch()
    for o in set(bpy.data.objects) - before:
        o.data.transform(Matrix.Translation(-NECK))
    out = [
        web(tee, "chest", "cloth", 9000),
        web(legs[0], "chest", "cloth", 1200),
        web(watch, "elbowPivotL", "watch", 1800),
    ]
    for k, side in enumerate("RL"):
        out.append(web(sleeves[k], f"shoulderPivot{side}", "cloth", 1700))
        for n, (joint, tris) in enumerate((("hip", 1500), ("knee", 1300), ("ankle", 1200))):
            out.append(web(legs[1 + k * 3 + n], f"{joint}Pivot{side}", "cloth", tris))
    return out


def wrap_forearm(o, s, elbow, wrist):
    """The tattoos' own mapping, as `tattooArt.ts` describes it: seen from outside
    with the fingers up, wrapping from the little finger's side and back to it.
    Right arm: inside, thumb, back. Left arm: back, thumb, inside."""
    E, W = sided(elbow, s) - NECK, sided(wrist, s) - NECK
    d = (W - E).normalized()
    back = (Vector((0, 0, 1)) - d * d.z).normalized()
    thumb = Vector((-s, 0, 0))
    thumb = (thumb - d * thumb.dot(d) - back * thumb.dot(back)).normalized()
    uv = o.data.uv_layers.new(name="UV")
    co = [v.co - E for v in o.data.vertices]
    for poly in o.data.polygons:
        us = []
        for i in poly.vertices:
            p = co[i]
            # 0 at the back of the arm, a quarter at the thumb, half inside.
            a = math.atan2(p.dot(thumb), p.dot(back)) / math.tau
            us.append((0.75 - a if s > 0 else 0.25 + a) % 1.0)
        wrapped = max(us) - min(us) > 0.5
        for li, i, u in zip(poly.loop_indices, poly.vertices, us):
            uv.data[li].uv = (u + 1 if wrapped and u < 0.5 else u, co[i].dot(d) / (W - E).length)
