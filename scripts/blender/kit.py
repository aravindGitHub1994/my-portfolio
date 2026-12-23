"""Shared tools for the Blender models (ADR-018): soft skins melted together from
balls, long coats of fine strands, and the little studio for previews.

Metres, Z up, everyone faces +Y; the glTF exporter turns that into the room's Y
up, facing -Z. Colours live on the vertices: no picture files.
"""
import gzip
import json
import math
import random
import struct

import bpy
from mathutils import Euler, Matrix, Vector, kdtree, noise
from mathutils.bvhtree import BVHTree


def mix(a, b, t):
    t = min(max(t, 0.0), 1.0)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def step(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


UNIT = {}  # sphere points and faces, by how finely it is cut


def unit_ball(around):
    if around not in UNIT:
        rings = around * 5 // 8
        V = [Vector((0, 0, 1))]
        for i in range(1, rings):
            a = math.pi * i / rings
            V += [Vector((math.sin(a) * math.cos(math.tau * j / around), math.sin(a) * math.sin(math.tau * j / around), math.cos(a)))
                  for j in range(around)]
        V.append(Vector((0, 0, -1)))
        F = []
        for j in range(around):
            k = (j + 1) % around
            F.append((0, 1 + j, 1 + k))
            for i in range(rings - 2):
                a, b = 1 + i * around, 1 + (i + 1) * around
                F.append((a + j, b + j, b + k, a + k))
            last = 1 + (rings - 2) * around
            F.append((last + j, len(V) - 1, last + k))
        UNIT[around] = V, F
    return UNIT[around]


def ball(center, radii, rot=(0, 0, 0), around=32):
    """Built straight from its points. Blender's own add-a-sphere command redraws
    the whole scene each time, and a hand is two hundred balls."""
    V, F = unit_ball(around)
    m = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*radii, 1))
    me = bpy.data.meshes.new("ball")
    me.from_pydata([m @ v for v in V], [], F)
    o = bpy.data.objects.new("ball", me)
    bpy.context.collection.objects.link(o)
    return o


def paint(o, fn):
    a = o.data.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for v, d in zip(o.data.vertices, a.data):
        d.color = (*fn(v.co), 1)


def melt(name, balls, coat, voxel=0.0035, smooth=10, tris=2600):
    """Join balls into one soft skin."""
    V, F = [], []
    for b in balls:
        F += [tuple(i + len(V) for i in p.vertices) for p in b.data.polygons]
        V += [v.co.copy() for v in b.data.vertices]
        bpy.data.meshes.remove(b.data)  # and the object with it
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    m = o.modifiers.new("s", "SMOOTH")
    m.factor, m.iterations = 0.5, smooth
    m = o.modifiers.new("t", "TRIANGULATE")
    for n in ("r", "s", "t"):
        bpy.ops.object.modifier_apply(modifier=n)
    if len(o.data.polygons) > tris:
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = tris / len(o.data.polygons)
        bpy.ops.object.modifier_apply(modifier="d")
    paint(o, coat)
    bpy.ops.object.shade_smooth()
    return o


COATS = {}  # object name -> (its strands, their width), for `export_web`


def scatter(me, tri, weights, count):
    for t in random.choices(tri, weights=weights, k=count):
        a, b = random.random(), random.random()
        if a + b > 1:
            a, b = 1 - a, 1 - b
        p0, p1, p2 = (me.vertices[i] for i in t.vertices)
        p = p0.co + (p1.co - p0.co) * a + (p2.co - p0.co) * b
        yield p, (p0.normal * (1 - a - b) + p1.normal * a + p2.normal * b).normalized()


def fur(o, coat, count, length, flow, lift=0.5, width=0.0008, lock=9, gather=0.55,
        droop=1.0, floor=0.0015, tip=0.03, where=None, avoid=None, hug=None, combed=0.0):
    """A long coat: fine curved strands lying along `flow`, drooping, with their
    tips drawn together into locks. They borrow the skin's normals, so the coat
    shades as one soft mass with only a little sparkle between strands. `combed`,
    0 to 1, takes out the strays and evens the lengths."""
    loose = 1 - combed
    me = o.data
    me.calc_loop_triangles()
    tri = list(me.loop_triangles)
    # `where` keeps the strands for the part that grows them.
    weights = [t.area if where is None or where(Vector(t.center)) else 0 for t in tri]

    skin = BVHTree.FromPolygons([v.co for v in me.vertices], [t.vertices[:] for t in tri]) if hug else None

    def flat_to(q, most):
        """Pressed down to at most `most` off the skin, so a strand follows the face
        round a curve and does not stand straight out from it."""
        near, face, _, _ = skin.find_nearest(q)
        off = (q - near).dot(face)
        # And never under it, where it would not show.
        return q + face * (min(max(off, 0.0024), most) - off)

    def lay(p, n, L, spread):
        d = flow(p)
        d = d - n * d.dot(n)
        if d.length < 1e-4:
            d = n.orthogonal()
        d = Matrix.Rotation(random.gauss(0, spread * (0.2 + 0.8 * loose)), 3, n) @ d.normalized()
        a = p + (d * 0.75 + n * lift).normalized() * L * 0.36
        b = a + (d + n * lift * 0.45 + Vector((0, 0, -0.12 * droop))).normalized() * L * 0.34
        c = b + (d + n * lift * 0.05 + Vector((0, 0, -0.42 * droop))).normalized() * L * 0.30
        return d, a, b, c

    # The locks: each strand leans toward the tip of the nearest one.
    locks = [(p, lay(p, n, length(p), 0.22)[3], random.uniform(0.82, 1.14))
             for p, n in scatter(me, tri, weights, max(count // lock, 1))]
    tree = kdtree.KDTree(len(locks))
    for i, (p, _, _) in enumerate(locks):
        tree.insert(p, i)
    tree.balance()

    V, F, C, N = [], [], [], []
    grown = []
    for p, n in scatter(me, tri, weights, count):
        L = length(p) * (1 + random.uniform(-0.4, 0.2) * (0.25 + 0.75 * loose))
        if L <= 0.001:
            continue
        d, a, b, c = lay(p, n, L, 0.16)
        _, k, _ = tree.find(p)
        root, end, tone = locks[k]
        pull = end - (root - p) * 0.35
        if (pull - c).length < L * 1.3:
            b = b.lerp(pull, gather * 0.3)
            c = c.lerp(pull, gather)
        most = hug(p) if hug else None
        if most is not None:
            a, b, c = flat_to(a, most * 0.7), flat_to(b, most), flat_to(c, most * 0.8)
        if avoid:
            # Trimmed back until it is clear, as scissors would, and not pulled out.
            crosses = lambda: any(avoid(u.lerp(v, t / 5)) for u, v in ((p, a), (a, b), (b, c)) for t in range(1, 6))  # noqa: E731
            for _ in range(4):
                if not crosses():
                    break
                a, b, c = (p + (q - p) * 0.66 for q in (a, b, c))
            if crosses():
                continue
        side = n.cross(d).normalized() * width * random.uniform(0.7, 1.3)
        base = p - n * 0.0015
        for q in (a, b, c):
            q.z = max(q.z, floor)
        i = len(V)
        V += [base - side, base + side, a - side * 0.95, a + side * 0.95, b - side * 0.65, b + side * 0.65, c]
        # Wound to face outward: turned the other way, the coat shades black.
        F += [(i, i + 3, i + 1), (i, i + 2, i + 3), (i + 2, i + 5, i + 3), (i + 2, i + 4, i + 5), (i + 4, i + 6, i + 5)]
        tint = coat(p)
        shade = tone * random.uniform(0.88, 1.1)
        dark = tuple(x * 0.62 * shade for x in tint)
        full = tuple(min(x * shade, 1) for x in tint)
        pale = tuple(min(x * 1.12 * shade + tip, 1) for x in tint)
        C += [dark, dark, mix(dark, full, 0.75), mix(dark, full, 0.75), full, full, pale]
        grown.append((p.copy(), a.copy(), b.copy(), c.copy(), n.copy(), full))
        glint = side.normalized() * random.uniform(-0.38, 0.38)
        N += [(n + glint + d * k).normalized() for k in (0, 0, 0.05, 0.05, 0.15, 0.15, 0.3)]
    COATS.setdefault(o.name, ([], width))[0].extend(grown)
    m = bpy.data.meshes.new(f"coat_{o.name}")
    m.from_pydata(V, [], F)
    f = bpy.data.objects.new(m.name, m)
    bpy.context.collection.objects.link(f)
    a = m.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for c, d in zip(C, a.data):
        d.color = (*c, 1)
    m.normals_split_custom_set_from_vertices(N)
    return f


def join(o, others):
    bpy.ops.object.select_all(action="DESELECT")
    for x in others:
        x.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()


def flat(center, radii, color, rot=(0, 0, 0)):
    # Kept as it is, unlike a ball that gets melted: no finer than it will show.
    o = ball(center, radii, rot, around=8 if max(radii) < 0.003 else 20)
    paint(o, lambda p: color)
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def pivot(o, at):
    o.data.transform(Matrix.Translation(-Vector(at)))
    o.location = at


def surface(name, V, F, C):
    m = bpy.data.meshes.new(name)
    m.from_pydata(V, [], F)
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    a = m.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for c, d in zip(C, a.data):
        d.color = (*c, 1)
    m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    return o


def wires(name, lines, sides=3):
    """Thin tapering tubes: whiskers and curls. Each line is (points, radius,
    colour, taper), where taper is how much of the radius is gone by the tip."""
    V, F, C = [], [], []
    for pts, radius, color, taper in lines:
        base, last = len(V), len(pts) - 1
        for i, q in enumerate(pts):
            d = (pts[min(i + 1, last)] - pts[max(i - 1, 0)]).normalized()
            u = d.orthogonal().normalized()
            v = d.cross(u)
            r = radius * (1 - taper * (i / last) ** 2)
            for k in range(sides):
                g = k / sides * math.tau
                V.append(q + (u * math.cos(g) + v * math.sin(g)) * r)
                C.append(color)
        for i in range(last):
            for k in range(sides):
                a, b = base + i * sides + k, base + i * sides + (k + 1) % sides
                F.append((a, b, b + sides, a + sides))
    return surface(name, V, F, C)


def spring(start, direction, long, bend, steps=8):
    """A single stiff hair that starts one way and arches over."""
    out, q, d = [start], start, direction.normalized()
    for _ in range(steps):
        q = q + d * long / steps
        d = (d + bend).normalized()
        out.append(q)
    return out


def chain(points, radii, per=5):
    """Balls along a bent line, for legs and tails."""
    P = [Vector(p) for p in points]
    out = []
    for i in range(len(P) - 1):
        for k in range(per + (i == len(P) - 2)):
            t = k / per
            r = radii[i] + (radii[i + 1] - radii[i]) * t
            out.append(ball(P[i].lerp(P[i + 1], t), (r, r, r), around=16))
    return out


def material(name, rough, both, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = not both
    if not m.node_tree:
        m.use_nodes = True
    t = m.node_tree
    s = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    s.inputs["Roughness"].default_value = rough
    s.inputs["Metallic"].default_value = metal
    a = t.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    t.links.new(a.outputs["Color"], s.inputs["Base Color"])
    return m


def dress(special):
    """Give every mesh its material; `special` maps an object to its own."""
    plain = material("coat", 0.9, True)
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        o.data.materials.clear()
        o.data.materials.append(special.get(o, plain))


def export(path):
    """The skins only: a coat is far too big to download, so the room grows it."""
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    coats = [o for o in meshes if o.name.startswith("coat_")]
    for o in meshes:
        o.select_set(o not in coats)
    print("STRANDS", sum(len(o.data.vertices) // 7 for o in coats),
          "TRIS", sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons), "MESHES", len(meshes))
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_texcoords=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)


def studio(out, shots, size=1.0, floor=0.0):
    """Three soft lights and a dark floor, scaled to the subject."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("w")
    scene.world.color = (0.07, 0.075, 0.09)
    scene.render.resolution_x = scene.render.resolution_y = 900
    scene.view_settings.view_transform = "Standard"
    bpy.ops.mesh.primitive_plane_add(size=6 * size, location=(0, 0, floor))
    o = bpy.context.object
    paint(o, lambda p: (0.05, 0.07, 0.13))
    o.data.materials.append(material("floor", 0.9, True))
    for at, power, wide, color in (
        ((0.5, 0.8, 0.8), 10, 0.5, (1, 0.95, 0.88)),
        ((-0.8, 0.5, 0.4), 4, 0.8, (0.8, 0.88, 1)),
        ((-0.2, -0.8, 0.7), 8, 0.4, (1, 0.88, 0.75)),
    ):
        d = bpy.data.lights.new("l", "AREA")
        d.energy, d.size, d.color = power * size * size, wide * size, color
        o = bpy.data.objects.new("l", d)
        o.location = Vector(at) * size
        o.rotation_euler = (Vector((0, 0, 0.12 * size)) - o.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.lens = 70
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name, at, to in shots:
        cam.location = at
        cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{out}-{name}.png"
        bpy.ops.render.render(write_still=True)


# --- For the website ----------------------------------------------------------

BEND = 0.036 / 127  # and of a strand's bend


def lighten(o, tris):
    """Fewer triangles for the website; the pictures keep the full skin."""
    count = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if count <= tris:
        return
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = tris / count
    bpy.ops.object.modifier_apply(modifier="d")


def export_web(path, parts, share, widen, reach=0.4, lines=(), normals=None):
    """What the room loads: each skin, and `share` of its strands as root, three
    bends, normal and colour, from which `catModel.ts` grows the coat. Gzipped,
    because the host does not compress a file type it does not know.

    `reach` is the furthest any point is from the origin. `lines` are curls, each
    (points, radius, colour), for the room to draw as tubes.

    `parts` is (object, joint, kind). Everything is written in the cat's own
    space, turned to the room's axes: x, then up, then toward the tail.
    """
    POINT = reach / 32767  # metres per step of a stored position
    turn = lambda v: (v[0], v[2], -v[1])  # noqa: E731
    small = lambda v: max(-127, min(127, round(v)))  # noqa: E731
    tone = lambda c: [round(255 * math.sqrt(min(max(x, 0), 1))) for x in c[:3]]  # noqa: E731
    head, blob = [], bytearray()

    def put(fmt, values):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(struct.pack(f"<{len(values)}{fmt}", *values))
        return at

    total = 0
    for o, joint, kind in parts:
        me = o.data
        me.calc_loop_triangles()
        P, N, C = [], [], []
        colors = me.color_attributes[0].data
        given = (normals or {}).get(o)
        for v, c in zip(me.vertices, colors):
            P += [round(x / POINT) for x in turn(o.location + v.co)]
            N += [small(x * 127) for x in turn(given[v.index] if given else v.normal)]
            C += tone(c.color)
        I = [i for t in me.loop_triangles for i in t.vertices]
        strands, width = COATS.get(o.name, ([], 0))
        strands = random.sample(strands, round(len(strands) * share))
        S, B, SN, SC = [], [], [], []
        for p, a, b, c, n, color in strands:
            S += [round(x / POINT) for x in turn(p)]
            last = p
            for q in (a, b, c):
                B += [small(x / BEND) for x in turn(q - last)]
                last = q
            SN += [small(x * 127) for x in turn(n)]
            SC += tone(color)
        total += len(strands)
        head.append(dict(
            joint=joint, kind=kind, verts=len(me.vertices), indices=len(I), strands=len(strands),
            width=round(width * widen, 6),
            at=[put("h", P), put("b", N), put("B", C), put("H", I), put("h", S), put("b", B), put("b", SN), put("B", SC)],
        ))
        if me.uv_layers:
            # One pair a point. Where the sheet's two edges meet a point has two,
            # and the room must not stretch the drawing between them, so the
            # triangles across the join are given points of their own.
            U = [None] * len(me.vertices)
            for loop, uv in zip(me.loops, me.uv_layers[0].data):
                U[loop.vertex_index] = uv.uv[:]
            head[-1]["uv"] = put("f", [x for u in U for x in (u or (0, 0))])
    if lines:
        n = len(lines[0][0])
        head.append(dict(
            joint="headPivot", kind="curls", count=len(lines), points=n, radius=round(lines[0][1], 6),
            at=[put("h", [round(x / POINT) for pts, _, _ in lines for q in pts for x in turn(q)]),
                put("B", [x for _, _, color in lines for x in tone(color)])],
        ))
    note = json.dumps(dict(point=POINT, bend=BEND, parts=head), separators=(",", ":")).encode()
    note += b" " * (-(len(note) + 4) % 4)
    packed = gzip.compress(struct.pack("<I", len(note)) + note + bytes(blob), 9, mtime=0)
    with open(path, "wb") as f:
        f.write(packed)
    print("WEB", f"{len(packed) / 1024:.0f} KB", "strands", total, "parts", len(head))
