"""The figure's file for the room (ADR-019): the man of `man_head.py` sat at the keyboard
on the site's own joints, as one skin that bends, with clothes, lighter hair and a grip.

    blender --background --python man_room.py -- MAN.blend figure.bin
"""

import sys, os, math, random, time, json, gzip, struct

src, out = sys.argv[sys.argv.index("--") + 1 :][:2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector as V, Matrix as M, kdtree
from mathutils.bvhtree import BVHTree
import man_clothes, man_grip, man_shape
from kit import BEND
from man_hair import C, curve, edge, hairline, size, spaced

T0 = time.time()
lap = lambda s: print("LAP", s, round(time.time() - T0))
POINT = 1.3 / 32767  # metres per step of a stored position
CLOTHES = man_clothes.pieces()
lap("clothes")
# --- how the lids close: the same body built twice, open and shut ---
h, m = man_shape.make(False)
n = len(h.data.vertices)
shut = sum(
    w * (man_shape.delta(f"{man_shape.ROOT}/expression/units/{r}/eye-{s}-closure.target.gz", n))
    for r, w in (("caucasian", 0.58), ("asian", 0.22), ("african", 0.20))
    for s in ("left", "right")
)
K_ = 0.152 / m["W"]
R3 = np.diag([-1.0, -1.0, 1.0])
body = set(man_shape.group(h, "body").tolist())
base = np.empty(n * 3)
h.data.vertices.foreach_get("co", base)
base = base.reshape(-1, 3)


def dense(P):
    me = h.data.copy()
    me.vertices.foreach_set("co", P.ravel())
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in body], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("d", me)
    bpy.context.collection.objects.link(o)
    s = o.modifiers.new("s", "SUBSURF")
    s.levels = 2
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    a = np.empty(len(e.vertices) * 3)
    e.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


A0, A1 = dense(base), dense(base + shut)
MOVE = lambda a: (a @ R3.T) * K_ + np.array([0, 0.0916 + K_ * m["lip"][1], 0.104 - K_ * m["eye"][2]])
BL = (A1 - A0) @ R3.T * K_
OPEN = MOVE(A0)
lap("lids")
bpy.ops.wm.open_mainfile(filepath=src)
man = bpy.data.objects["man"]
me = man.data
N = len(me.vertices)
X = np.empty(N * 3)
me.vertices.foreach_get("co", X)
X = X.reshape(-1, 3)
off = np.linalg.norm(X - OPEN, axis=1)
print(
    "SAME BODY max mm off",
    round(float(np.percentile(off, 99.5)) * 1000, 2),
    "lids move mm",
    round(float(np.abs(BL).max()) * 1000, 1),
)
nrm = np.empty(N * 3)
me.vertices.foreach_get("normal", nrm)
nrm = nrm.reshape(-1, 3)
# --- colour: the skin picture, his tint and what was painted over it ---
uvd = me.uv_layers[0].data
L = len(me.loops)
uv = np.empty(L * 2)
uvd.foreach_get("uv", uv)
uv = uv.reshape(-1, 2)
li = np.empty(L, int)
me.loops.foreach_get("vertex_index", li)
im = next(i for i in bpy.data.images if "young_lightskinned_male_diffuse3" in i.name)
w_, h_ = im.size
px = np.empty(w_ * h_ * 4, np.float32)
im.pixels.foreach_get(px)
px = px.reshape(h_, w_, 4)[..., :3]
vu = np.zeros((N, 2))
vu[li] = uv
c = px[np.clip((vu[:, 1] * h_).astype(int), 0, h_ - 1), np.clip((vu[:, 0] * w_).astype(int), 0, w_ - 1)]
lin = (
    np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    if im.colorspace_settings.name == "sRGB" and im.is_float is False
    else c
)
col = lin * np.array([0.735, 0.590, 0.480])
ov = np.empty(N * 4, np.float32)
me.color_attributes["over"].data.foreach_get("color", ov)
ov = ov.reshape(-1, 4)
bz = (X[:, 2] < 0.082) & (X[:, 1] > -0.03) & (ov[:, 0] < 0.05)
ov[bz, 3] = np.minimum(ov[bz, 3] * 1.9, 0.93)
col = col * (1 - ov[:, 3:]) + ov[:, :3] * ov[:, 3:]
la = bpy.data.objects["Human.eyelashes01"].data
kt = kdtree.KDTree(len(la.vertices))
[kt.insert(v.co, i) for i, v in enumerate(la.vertices)]
kt.balance()
face = np.nonzero((X[:, 1] > 0.03) & (abs(X[:, 2] - 0.104) < 0.02))[0]
for i in face:
    d = kt.find(X[i])[2]
    k = max(0, 1 - d / 0.0016)
    col[i] = col[i] * (1 - 0.85 * k) + np.array([0.012, 0.008, 0.007]) * 0.85 * k
q_ = X - np.array([0, 0, 0.105])
ax_ = abs(q_[:, 0])
sc_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
hair_ = np.where(q_[:, 1] > 0.02, q_[:, 2] - (0.081 - 0.052 * sc_(0.032, 0.068, ax_)), 1.0)
k = (sc_(-0.001, 0.006, hair_) * sc_(0.050, 0.064, q_[:, 2] + 0.018 * sc_(-0.02, -0.09, q_[:, 1])))[:, None] * 0.92
col = col * (1 - k) + np.array([0.070, 0.009, 0.007]) * k
lap("colour")
# --- whose skin is whose ---
names = {g.index: g.name for g in man.vertex_groups}
rig = bpy.data.objects["rig"]
B = rig.data.bones
hb = lambda q: np.array(B[q].head_local[:])
tb = lambda q: np.array(B[q].tail_local[:])
bones = [b.name for b in B]
bi = {b: i for i, b in enumerate(bones)}
W = np.zeros((N, len(bones)), np.float32)
for v in me.vertices:
    for g in v.groups:
        q = names.get(g.group)
        if q in bi:
            W[v.index, bi[q]] = g.weight
W /= W.sum(1, keepdims=True) + 1e-9
for sd in "rl":  # an elbow that bends over a hand's breadth, not along a line
    a_, e_, w_e = hb("upperarm_" + sd), hb("lowerarm_" + sd), hb("hand_" + sd)
    d_ = (e_ - a_) / np.linalg.norm(e_ - a_) + (w_e - e_) / np.linalg.norm(w_e - e_)
    d_ /= np.linalg.norm(d_)
    iu, il = bi["upperarm_" + sd], bi["lowerarm_" + sd]
    t_ = (X - e_) @ d_
    sum_ = W[:, iu] + W[:, il]
    z_ = (np.abs(t_) < 0.085) & (sum_ > 0.9) & (np.linalg.norm(X - e_, axis=1) < 0.12)
    q_ = np.clip((t_ + 0.060) / 0.120, 0, 1)
    q_ = q_ * q_ * (3 - 2 * q_)
    W[z_, il] = (q_ * sum_)[z_]
    W[z_, iu] = ((1 - q_) * sum_)[z_]
lap("weights")


def rot(ax, a):
    return np.array(M.Rotation(a, 3, V(ax)))


def basis(a, b):
    a = a / np.linalg.norm(a)
    b = b - a * (a @ b)
    b /= np.linalg.norm(b)
    return np.c_[a, b, np.cross(a, b)]


# `ARM_JOINTS` in `buildBody.ts`, and where they were when the clothes were made.
JOINTS_ = ((0.2, 0.06, 1.02), (0.285, 0.085, 0.79), (0.12, 0.305, 0.79))
WAS_ = (man_clothes.SHOULDER, man_clothes.ELBOW, man_clothes.WRIST)
HANDS = {}
SC0 = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
armw0 = sum(
    W[:, bi[b]]
    for b in bones
    if b.startswith(("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))
)
NECK = np.array([0, 0.045, 1.15])
FN = ("index", "middle", "ring", "pinky")
Y = X.copy()
NN = nrm.copy()
arms = {}
for s, sd in ((1, "r"), (-1, "l")):
    mir = np.array([s, 1, 1])
    S_, E_, W_ = (np.array(q) * mir - NECK for q in JOINTS_)
    s0, e0, w0 = hb("upperarm_" + sd), hb("lowerarm_" + sd), hb("hand_" + sd)
    u0, v0, u1, v1 = e0 - s0, w0 - e0, E_ - S_, W_ - E_
    ax0, ax1 = np.cross(u0, v0), np.cross(u1, v1)
    Ru = basis(u1, ax1) @ basis(u0, ax0).T
    Rf = basis(v1, ax1) @ basis(v0, ax0).T
    ku, kf = np.linalg.norm(u1) / np.linalg.norm(u0), np.linalg.norm(v1) / np.linalg.norm(v0)
    KH = 0.82
    F = hb("middle_01_" + sd) - w0
    Th = hb("index_01_" + sd) - hb("pinky_01_" + sd)
    F1 = np.array([-0.17 * s, 1.0, 0.36])
    T1 = np.array([-s, -0.17, 0.04])
    Rh = basis(F1, T1) @ basis(F, Th).T
    # The hand turns further than the elbow does; the forearm takes that up along its length.
    d = v1 / np.linalg.norm(v1)
    q = M(Rh @ Rf.T).to_quaternion()
    tw = 2 * math.atan2(np.array([q.x, q.y, q.z]) @ d, q.w)
    tw = (tw + math.pi) % math.tau - math.pi
    print("ARM", sd, "twist", round(math.degrees(tw)), "scale", round(ku, 2), round(kf, 2))
    XF = {"upperarm_" + sd: (S_, Ru * ku, s0), "hand_" + sd: (W_, Rh * KH, w0)}
    # fingers: closed until each tip is on its key
    palm = W_ + np.array([-0.015 * s, 0.040, -0.010])
    nn = np.cross(basis(F1, T1)[:, 0], basis(F1, T1)[:, 1])
    nn = nn if nn[2] < 0 else -nn
    for f, fn in enumerate(FN):
        j = [hb(f"{fn}_0{k}_{sd}") for k in (1, 2, 3)] + [tb(f"{fn}_03_{sd}")]
        tip = palm + np.array([(f - 1.5) * 0.019 * s, 0.0820 + ((0.96, 1.05, 1.0, 0.84)[f] - 1) * 0.09, -0.0085])
        p0 = W_ + Rh @ (j[0] - w0) * KH
        seg = [Rh @ (j[k + 1] - j[k]) * KH for k in range(3)]
        best = None
        fl = seg[0] - nn * (seg[0] @ nn)
        a_ = np.cross(fl, nn)
        a_ /= np.linalg.norm(a_)
        up = np.cross(a_, fl)
        up /= np.linalg.norm(up)
        for yaw in np.linspace(-0.5, 0.5, 21):
            Y_ = rot(nn, yaw)
            ay = Y_ @ a_
            for a1 in np.linspace(-0.7, 1.2, 20):
                for a2 in np.linspace(0.15, 1.7, 16):
                    A = [a1, a1 + a2, a1 + a2 * 1.6]
                    ca = [(math.cos(x), math.sin(x)) for x in A]
                    e = p0.copy()
                    for k in range(3):
                        g_ = Y_ @ seg[k]
                        e = e + g_ * ca[k][0] + np.cross(ay, g_) * ca[k][1] + ay * (ay @ g_) * (1 - ca[k][0])
                    c_ = ((e - tip) ** 2).sum() * 1e6 + 0.8 * yaw**2 + 0.25 * (a1 - 0.25) ** 2 + 0.2 * (a2 - 0.8) ** 2
                    if best is None or c_ < best[0]:
                        best = (c_, yaw, a1, a2, e)
        _, yaw, a1, a2, e = best
        Y_ = rot(nn, yaw)
        ay = Y_ @ a_
        p = p0
        print(
            "  finger",
            fn,
            "tip off mm",
            round(float(np.linalg.norm(e - tip)) * 1000, 1),
            "bend",
            [round(math.degrees(x)) for x in (yaw, a1, a2)],
        )
        for k, aa in enumerate((a1, a1 + a2, a1 + a2 * 1.6)):
            R_ = rot(ay, aa) @ Y_ @ Rh
            XF[f"{fn}_0{k + 1}_{sd}"] = (p, R_ * KH, j[k])
            p = p + R_ @ (j[k + 1] - j[k]) * KH
    for k in (1, 2, 3):
        XF[f"thumb_0{k}_{sd}"] = XF["hand_" + sd]
    HANDS[sd] = dict(Rh=Rh, KH=KH, W=W_, E=E_, w0=w0, F=basis(F1, T1)[:, 0], T=T1 / np.linalg.norm(T1), N=nn, XF=XF)
    mine = [b for b in bones if b in XF] + ["lowerarm_" + sd]
    ww = W[:, [bi[b] for b in mine]]
    tot = ww.sum(1)
    idx = np.nonzero(tot > 0.02)[0]
    P = np.zeros((len(idx), 3))
    Q = np.zeros((len(idx), 3))
    for k, b in enumerate(mine):
        w = ww[idx, k : k + 1] / tot[idx, None]
        if b in XF:
            t_, R_, o_ = XF[b]
            P += w * ((X[idx] - o_) @ R_.T + t_)
            Q += w * (nrm[idx] @ R_.T)
        else:
            t = np.clip(((X[idx] - e0) @ v0) / (v0 @ v0), 0, 1)[:, None]
            an = (t * t * (3 - 2 * t)) * tw
            q_ = (X[idx] - e0) @ (Rf * kf).T
            g_ = nrm[idx] @ Rf.T
            sp = lambda z: z * np.cos(an) + np.cross(d, z) * np.sin(an) + d * (z @ d)[:, None] * (1 - np.cos(an))
            P += w * (sp(q_) + E_)
            Q += w * sp(g_)
    k = np.clip(tot[idx, None] * 1.0, 0, 1)
    Y[idx] = X[idx] * (1 - k) + P * k
    NN[idx] = nrm[idx] * (1 - k) + Q * k
    arms[sd] = (S_, E_, W_, tot)
nk = (armw0 < 0.5) & (np.hypot(X[:, 0], X[:, 1] + 0.045) < 0.125)
top_ = -0.024 + 0.080 * (1 - SC0(-0.045, 0.030, X[:, 1]))
k = SC0(0, 1, np.clip((top_ - X[:, 2]) / (top_ + 0.072), 0, 1)) * nk  # the neck leans in to meet his collar
Y[:, 1] += 0.026 * k
g_ = (1 - SC0(-0.072, -0.040, X[:, 2]))[:, None] * nk[:, None]
c_ = np.array([0, -0.019])
d_ = Y[:, :2] - c_
r_ = np.linalg.norm(d_, axis=1, keepdims=True) + 1e-9
Y[:, :2] = Y[:, :2] * (1 - g_) + (c_ + d_ / r_ * np.clip(r_, 0.049, 0.0560)) * g_
NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9
FQ = np.array([p.vertices[:] for p in me.polygons])
ED = np.unique(np.sort(np.concatenate([FQ[:, [a, b]] for a, b in ((0, 1), (1, 2), (2, 3), (3, 0))]), 1), axis=0)
DG = np.bincount(ED.ravel(), minlength=N)[:, None]


def ease(w, times):
    """Relax the skin where it folds: at the inside of an elbow it creases like paper."""
    global Y
    for _ in range(times):
        S_ = np.zeros((N, 3))
        np.add.at(S_, ED[:, 0], Y[ED[:, 1]])
        np.add.at(S_, ED[:, 1], Y[ED[:, 0]])
        Y = Y + (S_ / DG - Y) * (w * 0.6)[:, None]


el = np.zeros(N)
for sd in "rl":
    S_, E_, W_, tot = arms[sd]
    el = np.maximum(el, (tot > 0.5) * (1 - SC0(0.030, 0.062, np.linalg.norm(Y - E_, axis=1))))
    el = np.maximum(el, 0.35 * (tot > 0.5) * (1 - SC0(0.014, 0.034, np.linalg.norm(Y - W_, axis=1))))
for sd in "rl":  # and thinner where the sleeve covers it, or it comes through
    S_, E_, W_, tot = arms[sd]
    ax_ = E_ - S_
    ta = ((Y - S_) @ ax_) / (ax_ @ ax_)
    mid = S_ + np.outer(ta, ax_)
    k = ((1 - SC0(0.60, 0.86, ta)) * W[:, bi["upperarm_" + sd]])[:, None]
    Y = Y + (mid - Y) * k * 0.34
ease(el, 14)
cr = np.cross(Y[FQ[:, 2]] - Y[FQ[:, 0]], Y[FQ[:, 3]] - Y[FQ[:, 1]])
NN = np.zeros((N, 3))
[np.add.at(NN, FQ[:, k], cr) for k in range(4)]
NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-12
lap("typing pose")
SC = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


# --- three pieces, each with its bones ---
def piece(name, keep, tris, joints, weights, important=None):
    F = FQ[keep[FQ].all(1)]
    used = np.unique(F)
    mp = -np.ones(N, int)
    mp[used] = np.arange(len(used))
    nm = bpy.data.meshes.new(name)
    nm.from_pydata(Y[used].tolist(), [], mp[F].tolist())
    o = bpy.data.objects.new(name, nm)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    g = o.vertex_groups.new(name="keep")
    imp = np.ones(len(used)) if important is None else important[used]
    for lv in np.unique(np.round(imp, 1)):
        g.add(np.nonzero(np.round(imp, 1) == lv)[0].tolist(), float(lv), "REPLACE")
    md = o.modifiers.new("t", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier="t")
    md = o.modifiers.new("d", "DECIMATE")
    md.ratio = min(1, tris / len(o.data.polygons))
    bpy.ops.object.modifier_apply(modifier="d")
    q = kdtree.KDTree(len(used))
    [q.insert(Y[i], int(i)) for i in used]
    q.balance()
    V_ = np.array([v.co[:] for v in o.data.vertices])
    near = [q.find_n(v, 3) for v in V_]
    I = np.array([[z[1] for z in e] for e in near])
    D = 1 / (np.array([[z[2] for z in e] for e in near]) + 1e-5)
    D /= D.sum(1, keepdims=True)
    mixd = lambda a: (a[I] * D[..., None]).sum(1)
    J = weights[I[:, 0]] * 0 + (weights[I] * D[..., None]).sum(1)
    print("PIECE", name, "verts", len(V_), "tris", len(o.data.polygons))
    nx = mixd(NN)
    nx /= np.linalg.norm(nx, axis=1, keepdims=True)
    return dict(
        o=o,
        V=V_,
        N=nx,
        C=mixd(col),
        J=J,
        joints=joints,
        B=mixd(BL),
        F=np.array([p.vertices[:] for p in o.data.polygons]),
    )


armw = arms["r"][3] + arms["l"][3]
neck_r = np.hypot(X[:, 0], X[:, 1] + 0.045)
keep = (armw < 0.5) & (X[:, 2] > -0.092) & ((neck_r < 0.098) | (X[:, 2] > -0.035))
front = np.where(X[:, 1] > 0.02, 1.0, 0.0) * SC(-0.15, -0.11, X[:, 2])
imp = np.clip(0.12 + 0.88 * front * SC(0.075, 0.045, abs(X[:, 0])) * (0.35 + 0.65 * SC(-0.03, 0.03, X[:, 2])), 0, 1)
hw = np.c_[SC(-0.075, 0.020, X[:, 2]), 1 - SC(-0.075, 0.020, X[:, 2])]
PIE = [("skin", piece("head", keep, 17000, ["headPivot", "torso"], hw, imp))]
for s, sd, S2 in ((1, "r", "R"), (-1, "l", "L")):
    S_, E_, W_, tot = arms[sd]
    t = ((X - hb("upperarm_" + sd)) @ (hb("lowerarm_" + sd) - hb("upperarm_" + sd))) / np.sum(
        (hb("lowerarm_" + sd) - hb("upperarm_" + sd)) ** 2
    )
    hand = W[:, [bi[b] for b in bones if b.endswith("_" + sd) and b.split("_")[0] in FN + ("thumb", "hand")]].sum(1)
    keep = (tot > 0.75) & (t > 0.52)
    js = (
        [f"shoulderPivot{S2}", f"elbowPivot{S2}"]
        + [f"forearm{S2}{k}" for k in (1, 2, 3)]
        + [f"hand{S2}"]
        + [f"finger{S2}{k}{c}" for k in range(4) for c in "abc"]
        + [f"thumb{S2}{c}" for c in "abc"]
    )
    g = lambda *b: W[:, [bi[x + "_" + sd] for x in b]].sum(1)
    ta = np.clip(((Y - E_) @ (W_ - E_)) / ((W_ - E_) @ (W_ - E_)), 0, 1)
    hat = lambda c: np.clip(1 - abs(ta - c) / 0.3, 0, 1)
    fr = [np.clip(1 - ta / 0.3, 0, 1), hat(0.3), hat(0.6), np.where(ta > 0.9, 1, hat(0.9))]
    w = np.c_[
        g("upperarm"),
        *[g("lowerarm") * q for q in fr],
        g("hand"),
        *[g(f"{fn}_0{k}") for fn in FN for k in (1, 2, 3)],
        *[g(f"thumb_0{k}") for k in (1, 2, 3)],
    ]
    w /= w.sum(1, keepdims=True) + 1e-9
    p = piece("arm" + S2, keep, 7600, js, w, np.clip(0.10 + 0.9 * SC(0.35, 0.8, hand), 0, 1))
    PIE.append(("ink" + S2, p))
lap("pieces")
# --- write: his clothes, then his skin ---
head, blob = [], bytearray()


def put(fmt, a):
    while len(blob) % 4:
        blob.append(0)
    at = len(blob)
    blob.extend(np.asarray(a).astype({"h": "<i2", "b": "i1", "B": "u1", "H": "<u2", "f": "<f4"}[fmt]).tobytes())
    return at


def walk(F_, n_):
    """Triangles so that each touches the last, and the points renumbered as they come up."""
    F_ = np.asarray(F_, int)
    at = [[] for _ in range(n_)]
    for i, f in enumerate(F_.tolist()):
        for v in f:
            at[v].append(i)
    done = np.zeros(len(F_), bool)
    new = -np.ones(n_, int)
    order = []
    out = []
    k = 0
    fl = F_.tolist()
    for s0 in range(len(fl)):
        if done[s0]:
            continue
        done[s0] = True
        q = [s0]
        h = 0
        while h < len(q):
            f = fl[q[h]]
            h += 1
            j = min(range(3), key=lambda z: (new[f[z]] < 0, -new[f[z]]))
            f = f[j:] + f[:j]
            for v in f:
                if new[v] < 0:
                    new[v] = k
                    k += 1
                    order.append(v)
            out.append([new[v] for v in f])
            for v in f:
                for t in at[v]:
                    if not done[t]:
                        done[t] = True
                        q.append(t)
    rest = [v for v in range(n_) if new[v] < 0]
    assert not rest, len(rest)
    return np.array(order, int), np.array(out, int)


def steps(a, bits):
    """Each row less the one before, wrapped to its size: the room adds them up again."""
    a = np.round(np.asarray(a, float)).astype(np.int64)
    d = np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], np.int64))
    m = 1 << bits
    return ((d + m // 2) % m) - m // 2


def highs(F_):
    hi = 0
    o = np.empty(F_.size, int)
    for i, v in enumerate(F_.ravel().tolist()):
        o[i] = hi - v
        if v == hi:
            hi += 1
    return o


def mesh_out(P_, N_, C_, F_, more):
    od, F2 = walk(F_, len(P_))
    m2 = {}
    for k, (fmt, a) in more.items():
        m2[k] = put(fmt, steps(a[od], 16 if fmt == "h" else 8) if fmt != "B" else a[od])
    return [
        put("h", steps(np.asarray(P_)[od], 16)),
        put("b", steps(np.asarray(N_)[od], 8)),
        put("b", steps(np.asarray(C_)[od], 8)),
        put("H", highs(F2)),
    ], m2


room = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]
tone = lambda c: np.round(255 * np.sqrt(np.clip(c, 0, 1)))
for p in CLOTHES:
    pt, no, joint = p["points"], p["normals"], p["joint"]
    if joint.startswith("shoulderPivot") or p["kind"] == "watch":
        mm = np.array([-1 if joint.endswith("L") else 1, 1, 1])
        a0, b0, c0 = (np.array(z) * mm - NECK for z in WAS_)
        a1, b1, c1 = (np.array(z) * mm - NECK for z in JOINTS_)
        o0, o1, d0, d1, k = (c0, c1, c0 - b0, c1 - b1, 0.93) if p["kind"] == "watch" else (a0, a1, b0 - a0, b1 - a1, 1)
        Rq = np.array(V(d0).rotation_difference(V(d1)).to_matrix())
        pt, no = (pt - o0) @ Rq.T * k + o1, no @ Rq.T
        if p["kind"] == "watch":
            joint = "forearmL3"
    at, _ = mesh_out(np.round(room(pt) / POINT), np.round(room(no) * 127), tone(p["colors"]), p["tris"], {})
    head.append(
        dict(
            joint=joint,
            kind=p["kind"],
            verts=len(pt),
            indices=int(p["tris"].size),
            strands=0,
            width=0,
            at=at + [0, 0, 0, 0],
        )
    )


def skin_part(joint, kind, V_, N_, C_, F_, strands=None, width=0, **more):
    a, k = [0, 0, 0, 0], 0
    if len(V_):
        raw = {q: more.pop(q) for q in ("uv", "ski", "skw", "mov") if q in more}
        a, at2 = mesh_out(np.round(room(V_) / POINT), np.round(room(N_) * 127), tone(C_), F_, raw)
        if "uv" in at2:
            more["uv"] = at2["uv"]
        if "ski" in at2:
            more["skin"] = [at2["ski"], at2["skw"]]
        if "mov" in at2:
            more["shut"] = dict(at=at2["mov"], step=more.pop("movk"))
    if strands is not None:
        S0, S1, SN, SC_ = strands
        k = len(S0)
        a += [
            put("h", np.round(room(S0) / POINT)),
            put("b", np.clip(np.round(np.concatenate([room(S1[:, q]) for q in range(3)], 1) / BEND), -127, 127)),
            put("b", np.round(room(SN) * 127)),
            put("B", tone(SC_)),
        ]
    else:
        a += [0, 0, 0, 0]
    head.append(dict(joint=joint, kind=kind, verts=len(V_), indices=int(F_.size), strands=k, width=width, at=a, **more))


for kind, p in PIE:
    V_, N_, C_, J, F_, Bl = p["V"], p["N"], p["C"], p["J"], p["F"], p["B"]
    more = {}
    if kind != "skin":
        o = p["o"]
        ca = o.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", np.c_[C_, np.ones(len(C_))].astype(np.float32).ravel())
        s = 1 if kind == "inkR" else -1
        man_clothes.wrap_forearm(o, s, V(JOINTS_[1]), V(JOINTS_[2]))
        u = [None] * len(V_)
        ext = []
        F2 = []
        uu = o.data.uv_layers[0].data
        vtx = len(V_)
        seen = {}
        for poly in o.data.polygons:
            f = []
            for l, i in zip(poly.loop_indices, poly.vertices):
                a = tuple(uu[l].uv)
                if u[i] is None:
                    u[i] = a
                    f.append(i)
                elif abs(u[i][0] - a[0]) <= 0.5:
                    f.append(i)
                else:
                    if i not in seen:
                        seen[i] = vtx + len(ext)
                        ext.append((i, a))
                    f.append(seen[i])
            F2.append(f)
        e = [i for i, _ in ext]
        V_, N_, C_, J = (np.concatenate([a, a[e]]) for a in (V_, N_, C_, J))
        F_ = np.array(F2)
        more["uv"] = (
            "h",
            np.round(np.clip(np.array([x or (0, 0) for x in u] + [a for _, a in ext]), -3.9, 3.9) * 8192),
        )
    o4 = np.argsort(-J, 1)[:, :4]
    w4 = np.take_along_axis(J, o4, 1)
    if o4.shape[1] < 4:
        o4 = np.pad(o4, ((0, 0), (0, 4 - o4.shape[1])))
        w4 = np.pad(w4, ((0, 0), (0, 4 - w4.shape[1])))
    w4 = np.round(w4 / w4.sum(1, keepdims=True) * 255)
    w4[:, 0] += 255 - w4.sum(1)
    more["bones"] = p["joints"]
    more["ski"] = ("B", o4)
    more["skw"] = ("B", w4)
    if kind == "skin":
        k = float(abs(Bl).max()) / 127
        more["mov"] = ("b", np.round(room(Bl) / k))
        more["movk"] = k
    skin_part("headPivot" if kind == "skin" else p["joints"][0], kind, V_, N_, C_, F_, **more)
lap("skins written")


# --- eyes and metal, fixed to the head ---
def unlens(o):
    """Off with the clear lens in front of the eye: its part of the picture is see-through."""
    t = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "TEX_IMAGE").image
    a, b = t.size
    z = np.empty(a * b * 4, np.float32)
    t.pixels.foreach_get(z)
    al = z.reshape(b, a, 4)[..., 3]
    uvl = o.data.uv_layers[0].data
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    gone = []
    for p in o.data.polygons:
        u = np.mean([uvl[l].uv[:] for l in p.loop_indices], 0)
        if al[min(int(u[1] * b), b - 1), min(int(u[0] * a), a - 1)] < 0.6:
            gone.append(bm.faces[p.index])
    print("LENS faces", len(gone), "of", len(bm.faces))
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()


def solid(objs, colour, tris):
    V_, N_, C_, F_ = [], [], [], []
    b = 0
    for o in objs:
        bpy.context.view_layer.objects.active = o
        q = o.modifiers.new("t", "TRIANGULATE")
        bpy.ops.object.modifier_apply(modifier="t")
        if len(o.data.polygons) > tris:
            q = o.modifiers.new("d", "DECIMATE")
            q.ratio = tris / len(o.data.polygons)
            bpy.ops.object.modifier_apply(modifier="d")
        v = np.array([o.matrix_world @ x.co for x in o.data.vertices])
        V_.append(v)
        N_.append(np.array([x.normal[:] for x in o.data.vertices]))
        C_.append(colour(o, v))
        F_.append(np.array([p.vertices[:] for p in o.data.polygons]) + b)
        b += len(v)
    return [np.concatenate(a) for a in (V_, N_, C_, F_)]


def eyecol(o, v):
    uvl = o.data.uv_layers[0].data
    u = np.zeros((len(v), 2))
    for l in o.data.loops:
        u[l.vertex_index] = uvl[l.index].uv
    t = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "TEX_IMAGE").image
    a, b = t.size
    z = np.empty(a * b * 4, np.float32)
    t.pixels.foreach_get(z)
    z = z.reshape(b, a, 4)[..., :3]
    c = z[np.clip((u[:, 1] * b).astype(int), 0, b - 1), np.clip((u[:, 0] * a).astype(int), 0, a - 1)]
    print("EYE picture", t.name, "mean", c.mean(0).round(2))
    return np.clip(c**2.2 * np.array([0.80, 0.80, 0.76]), 0, 1)


eo = bpy.data.objects["Human.high-poly"]
unlens(eo)
s = eo.modifiers.new("s", "SUBSURF")
s.levels = 1
bpy.context.view_layer.objects.active = eo
bpy.ops.object.modifier_apply(modifier="s")
skin_part("headPivot", "eye", *solid([eo], eyecol, 4600))
mt = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("Torus", "septum"))]
ball = bpy.data.objects["ball"]
tipv = X[(abs(X[:, 0]) < 0.003) & (X[:, 2] > 0.045) & (X[:, 2] < 0.085)]
tip = tipv[np.argmax(tipv[:, 1])]
sk = BVHTree.FromPolygons([V(x) for x in X], FQ.tolist())
hit, hn, _, _ = sk.ray_cast(V((-0.08, tip[1] - 0.49 * 0.026, tip[2] + 0.25 * 0.026)), V((1, 0, 0)))
bv = np.array([v.co[:] for v in ball.data.vertices])
cen = bv.mean(0)
ball.data.vertices.foreach_set("co", ((bv - cen) * 1.25 + np.array((hit + hn * 0.0006)[:])).ravel())
skin_part("headPivot", "metal", *solid(mt + [ball], lambda o, v: np.full((len(v), 3), 0.66), 420))
lap("eyes, metal")
# --- hairs that lie: fewer, wider ---
rng = np.random.default_rng(5)
q = kdtree.KDTree(N)
[q.insert(X[i], i) for i in range(0, N)]
q.balance()


def coats(spec):
    A, B_, C_, D_ = [], [], [], []
    for nm, k in spec:
        o = bpy.data.objects[nm]
        v = np.empty(len(o.data.vertices) * 3)
        o.data.vertices.foreach_get("co", v)
        v = v.reshape(-1, 7, 3)
        cc = np.empty(len(o.data.vertices) * 4, np.float32)
        o.data.color_attributes["Col"].data.foreach_get("color", cc)
        cc = cc.reshape(-1, 7, 4)
        pick = rng.choice(len(v), min(k, len(v)), False)
        v = v[pick]
        r = (v[:, 0] + v[:, 1]) / 2
        a = (v[:, 2] + v[:, 3]) / 2
        b = (v[:, 4] + v[:, 5]) / 2
        e = v[:, 6]
        nn = np.array([nrm[q.find(x)[1]] for x in r])
        r = r + nn * 0.0015
        if nm != "coat_man":
            ow = r - np.array([0, 0.018, 0.100 if nm == "coat_man.001" else 0.050])
            ow /= np.linalg.norm(ow, axis=1, keepdims=True)
            nn = nn * (0.8 if nm == "coat_man.001" else 0.35) + ow * (0.2 if nm == "coat_man.001" else 0.8)
            nn /= np.linalg.norm(nn, axis=1, keepdims=True)  # the lips and the inside of the mouth face every way
        A.append(r)
        B_.append(np.stack([a - r, b - a, e - b], 1))
        C_.append(nn)
        D_.append(cc[pick, 4, :3] * (0.55 if nm in ("coat_man.002", "coat_man.003") else 1))
    return [np.concatenate(z) for z in (A, B_, C_, D_)]


Z = np.zeros((0, 3))
print("COATS", {o.name: len(o.data.vertices) // 7 for o in bpy.data.objects if o.name.startswith("coat_man")})
E3 = np.zeros((0, 3), int)
skin_part(
    "headPivot",
    "skin",
    Z,
    Z,
    Z,
    E3,
    coats((("coat_man", 620), ("coat_man.001", 2300), ("coat_man.003", 1700))),
    0.00036,
    each=4,
    spread=0.0007,
)
skin_part("headPivot", "skin", Z, Z, Z, E3, coats((("coat_man.002", 5600),)), 0.00050, each=3, spread=0.0017)
lap("coats")
# --- curls: the same layers, each lock a few thicker strands ---
random.seed(1998)
me = man.data
SK = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons])
top = [
    (v.co.copy(), v.normal.copy()) for v in me.vertices if hairline(v.co - C) > 0.002 and (v.co - C).z > edge(v.co - C)
]
U_ = random.uniform
sg = lambda: random.choice((1, -1))
PT = 14
LN, LC = [], []
AUB = np.array([(0.190, 0.010, 0.008), (0.430, 0.022, 0.014), (0.740, 0.046, 0.028), (0.980, 0.105, 0.055)])


def tone_(a, b):
    x = min(max(random.gauss(a, b), 0), 2.99)
    i = int(x)
    return AUB[i] + (AUB[i + 1] - AUB[i]) * (x - i)


def lock_(cv, k, wide, c, thin, dim=0):
    P, t = cv[0], np.linspace(0, len(cv[0]) - 1.001, PT)
    i = t.astype(int)
    f = (t - i)[:, None]
    LN.append(P[i] * (1 - f) + P[i + 1] * f)
    LC.append(np.clip(c * (1 - dim) + np.array([0.030, 0.005, 0.004]) * dim, 0, 1))
    LK.append((k, round(wide * 50000), round(thin * 200000)))


LK = []
for p, n_ in spaced(top, 0.0086):
    z = size(p - C)
    lock_(
        curve(SK, p, n_, U_(0.026, 0.038) * z, U_(0.5, 1.0), 0.012, 0.0068, (1, 0.5 * sg(), 0), 0.004, 22),
        4,
        0.0034,
        tone_(0.9, 0.5),
        0.00095,
        0.5,
    )
for p, n_ in spaced(top, 0.0104):
    z = size(p - C)
    lock_(
        curve(
            SK,
            p,
            n_,
            U_(0.044, 0.060) * z,
            U_(0.9, 1.35),
            0.018 * z,
            U_(0.0095, 0.0140) * z,
            (U_(0.3, 1), U_(0.3, 1) * sg(), U_(-0.4, 0.4)),
            U_(0.006, 0.012) * z,
            hang=0.24,
        ),
        8,
        0.0030,
        tone_(1.25, 0.5),
        0.00062,
        0.08,
    )
for p, n_ in spaced(top, 0.0140):
    z = size(p - C)
    r = U_(0.0078, 0.0128) * (0.62 + 0.38 * z)
    lock_(
        curve(
            SK,
            p,
            n_,
            0.016 * z + U_(0.85, 1.4) * math.tau * r,
            U_(1.15, 1.5),
            0.016 * z,
            r,
            (U_(-0.35, 0.65), sg(), U_(-0.45, 0.45)),
            U_(0.012, 0.020) * z,
            60,
            tight=U_(0.62, 0.95),
            hang=U_(0.10, 0.30),
            turn=(0.10, U_(0.26, 0.42)),
        ),
        11,
        0.0029,
        tone_(1.75, 0.45),
        0.00062,
    )
for p, n_ in spaced([x for x in top if (x[0] - C).z > 0.070], 0.0185):
    z = size(p - C)
    r = U_(0.0078, 0.0112) * (0.6 + 0.4 * z)
    lock_(
        curve(
            SK,
            p,
            n_,
            0.022 * z + U_(0.8, 1.2) * math.tau * r,
            U_(1.3, 1.6),
            0.030 * z,
            r,
            (1, U_(-0.25, 0.25), 0),
            0.012 * z,
            52,
            tight=0.75,
            hang=0.05,
            turn=(0.2, 0.4),
            spread=1.1,
        ),
        8,
        0.0021,
        tone_(1.8, 0.4),
        0.00052,
    )
hc = len(LN)
bo = bpy.data.objects["coat_beard"]
bv = np.empty(len(bo.data.vertices) * 3)
bo.data.vertices.foreach_get("co", bv)
bv = bv.reshape(-1, 17, 3, 3).mean(2)
bc = np.empty(len(bo.data.vertices) * 4, np.float32)
bo.data.color_attributes["Col"].data.foreach_get("color", bc)
bc = bc.reshape(-1, 51, 4)[:, 0, :3]
for k in rng.choice(len(bv) // 7, min(420, len(bv) // 7), False) * 7:
    t = np.linspace(0, 15.999, PT)
    i = t.astype(int)
    f = (t - i)[:, None]
    LN.append(bv[k][i] * (1 - f) + bv[k][i + 1] * f)
    LC.append(bc[k] * 0.8)
    LK.append((4, round(0.0011 * 50000), round(0.00034 * 200000)))


def curl_data(Q, c):
    """A start, then small steps, each measured from where the last ones really landed."""
    q = room(Q.reshape(-1, 3)).reshape(Q.shape)
    st = np.round(q[:, 0] / POINT)
    at = st * POINT
    D = np.zeros((len(q), PT - 1, 3))
    for i in range(1, PT):
        D[:, i - 1] = np.clip(np.round((q[:, i] - at) / STEP), -127, 127)
        at = at + D[:, i - 1] * STEP
    return [put("h", st), put("b", D), put("B", tone(np.array(c)))]


P = np.array(LN)
STEP = float(np.abs(np.diff(P, axis=1)).max()) / 127
print("CURLS", hc, len(LN) - hc)
for a, b, kd in ((0, hc, "curls"), (hc, len(LN), "beard")):
    head.append(
        dict(
            joint="headPivot",
            kind=kd,
            locks=b - a,
            points=PT,
            at=curl_data(P[a:b], LC[a:b]) + [put("B", np.array(LK[a:b]))],
        )
    )
JOINTS_OUT, GRIP_OUT = man_grip.solve(HANDS, FN, X, hb, tb, basis)
lap("grip")
nt = json.dumps(
    dict(point=POINT, bend=BEND, step=STEP, stepped=1, joints=JOINTS_OUT, grip=GRIP_OUT, parts=head),
    separators=(",", ":"),
).encode()
nt += b" " * (-(len(nt) + 4) % 4)
pk = gzip.compress(struct.pack("<I", len(nt)) + nt + bytes(blob), 9, mtime=0)
with open(out, "wb") as f:
    f.write(pk)
print("WEB", round(len(pk) / 1024), "KB parts", len(head), "strands", sum(p.get("strands", 0) for p in head))
