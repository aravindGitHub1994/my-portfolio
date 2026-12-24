"""The figure's body (ADR-019): MPFB's man, his face solved to the owner's measurements.

Needs the MPFB extension in Blender, so Blender must not be started with
`--factory-startup`, which leaves extensions out.
"""

import bpy, sys, importlib, os, gzip
import numpy as np


def get(p, k):
    for m in list(sys.modules):
        if m.endswith(p):
            return getattr(importlib.import_module(m), k)


HS = get("mpfb.services.humanservice", "HumanService")
TS = get("mpfb.services.targetservice", "TargetService")
LS = get("mpfb.services.locationservice", "LocationService")
ROOT = LS.get_mpfb_data("targets")


def coords(h):
    n = len(h.data.vertices)
    basis = np.empty(n * 3)
    h.data.vertices.foreach_get("co", basis)
    out = basis.reshape(-1, 3).copy()
    ks = h.data.shape_keys
    if ks:
        ref = np.empty(n * 3)
        ks.key_blocks[0].data.foreach_get("co", ref)
        ref = ref.reshape(-1, 3)
        out = ref.copy()
        for k in ks.key_blocks[1:]:
            if k.value:
                a = np.empty(n * 3)
                k.data.foreach_get("co", a)
                out += (a.reshape(-1, 3) - ref) * k.value
    return out


def group(h, name):
    i = h.vertex_groups[name].index
    return np.array([v.index for v in h.data.vertices if any(g.group == i for g in v.groups)])


def delta(path, n):
    """A target file: vertex, x, y, z in MakeHuman's axes (decimetres, y up, facing z)."""
    d = np.zeros((n, 3))
    with gzip.open(path, "rt") as f:
        for l in f:
            if l[0] in "#\n":
                continue
            i, x, y, z = l.split()
            d[int(i)] = (float(x) * 0.1, -float(z) * 0.1, float(y) * 0.1)
    return d


KNOBS = (
    [
        ("head", k)
        for k in (
            "head-round",
            "head-square",
            "head-oval",
            "head-scale-horiz-incr",
            "head-scale-vert-decr",
            "head-scale-depth-decr",
            "head-scale-depth-incr",
            "head-fat-incr",
        )
    ]
    + [("cheek", f"*-{k}") for k in ("cheek-volume-incr", "cheek-bones-incr", "cheek-bones-decr", "cheek-inner-incr")]
    + [
        ("chin", k)
        for k in (
            "chin-width-incr",
            "chin-height-decr",
            "chin-height-incr",
            "chin-bones-incr",
            "chin-bones-decr",
            "chin-prominent-incr",
            "chin-prominent-decr",
            "chin-jaw-drop-decr",
        )
    ]
    + [
        ("nose", k)
        for k in (
            "nose-trans-up",
            "nose-trans-down",
            "nose-trans-backward",
            "nose-trans-forward",
            "nose-scale-vert-decr",
            "nose-scale-vert-incr",
            "nose-scale-depth-decr",
            "nose-scale-depth-incr",
            "nose-scale-horiz-incr",
            "nose-scale-horiz-decr",
            "nose-nostrils-width-incr",
            "nose-nostrils-width-decr",
            "nose-point-width-incr",
            "nose-volume-incr",
            "nose-base-up",
            "nose-base-down",
            "nose-point-up",
            "nose-point-down",
            "nose-septumangle-incr",
            "nose-septumangle-decr",
        )
    ]
    + [
        ("mouth", k)
        for k in (
            "mouth-trans-up",
            "mouth-trans-down",
            "mouth-trans-forward",
            "mouth-trans-backward",
            "mouth-scale-horiz-incr",
            "mouth-scale-horiz-decr",
        )
    ]
    + [
        ("eyes", f"*-{k}")
        for k in ("eye-trans-in", "eye-trans-out", "eye-trans-up", "eye-trans-down", "eye-scale-incr", "eye-scale-decr")
    ]
    + [("chin", "chin-prognathism-incr"), ("nose", "nose-hump-decr"), ("nose", "nose-greek-incr")]
    + [
        ("forehead", k)
        for k in (
            "forehead-scale-vert-decr",
            "forehead-nubian-incr",
            "forehead-trans-forward",
            "forehead-trans-backward",
            "forehead-temple-incr",
        )
    ]
)
# In eye distances (pupil to pupil = 1), off `360ref.webp`, whose nose and depth agree with
# the photographs. Its printed numbers do not agree with each other and are not used.
WANT = dict(
    width=2.24,
    eye_wide=0.475,
    nose_low=0.74,
    mouth_low=1.03,
    mouth_wide=0.79,
    nose_wide=0.555,
    jaw=1.98,
    chin_low=1.74,
    top=1.67,
    tip_lip=0.215,
    tip_brow=0.165,
    tip_low=0.585,
    ear_tip=2.15,
)
WEIGHT = dict(
    width=2,
    eye_wide=4,
    nose_low=3,
    mouth_low=3,
    mouth_wide=2,
    nose_wide=2,
    jaw=1.5,
    chin_low=1.5,
    top=1,
    tip_lip=4,
    tip_brow=2.5,
    tip_low=8,
    ear_tip=0.8,
)
# Set by eye from the close-ups, after the fit.
TASTE = {
    "mouth/mouth-lowerlip-volume-decr": 0.35,
    "mouth/mouth-upperlip-volume-decr": 0.65,
    "mouth/mouth-upperlip-height-decr": 0.55,
    "mouth/mouth-lowerlip-height-decr": 0.15,
    "eyes/*-eye-eyefold-down": 0.35,
    "nose/nose-point-width-incr": 0.35,
    "nose/nose-point-up": 0.40,
    "eyes/*-eye-bag-incr": 0.15,
    "neck/neck-scale-horiz-incr": 0.5,
    "neck/neck-scale-depth-incr": 0.25,
}


def files(a, k):
    return (
        [os.path.join(ROOT, a, k.replace("*", s) + ".target.gz") for s in "lr"]
        if "*" in k
        else [os.path.join(ROOT, a, k + ".target.gz")]
    )


def make(verbose=True):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    info = TS.get_default_macro_info_dict()
    info.update(gender=1.0, age=0.5, muscle=0.55, weight=0.60, height=0.55, proportions=0.6)
    info["race"] = dict(asian=0.22, caucasian=0.58, african=0.20)
    h = HS.create_human(macro_detail_dict=info)
    n = len(h.data.vertices)
    taste = np.zeros((n, 3))
    for k, w in TASTE.items():
        for f in files(*k.split("/")):
            taste += delta(f, n) * w
    X = coords(h) + taste
    body = group(h, "body")
    D = [sum(delta(f, n) for f in files(a, k)) for a, k in KNOBS]
    T = lambda a, k: delta(os.path.join(ROOT, a, k + ".target.gz"), n)
    is_body = np.zeros(n, bool)
    is_body[body] = True
    mid = lambda c, w=0.004: is_body & (abs(c[:, 0]) < w)
    pick = lambda score, mask: int(np.argmax(np.where(mask, score, -1e9)))
    left = is_body & (X[:, 0] > 0.002)
    eye = group(h, "joint-l-eye")
    ez = X[eye, 2].mean()
    L = dict(
        wing=pick(abs(T("nose", "nose-nostrils-width-incr")[:, 0]), left),
        corner=pick(abs(T("mouth", "mouth-scale-horiz-incr")[:, 0]), left),
        base=pick(-T("nose", "nose-base-down")[:, 2], mid(X)),
        chin=pick(-T("chin", "chin-height-incr")[:, 2], mid(X)),
        e1=pick(T("eyes", "l-eye-corner1-up")[:, 2], left),
        e2=pick(T("eyes", "l-eye-corner2-up")[:, 2], left),
        tip=pick(-X[:, 1], mid(X) & (abs(X[:, 2] - ez + 0.045) < 0.035)),
        top=pick(X[:, 2], is_body),
    )
    # Where the nose meets the lip: the deepest point of the profile between the two.
    L["base"] = pick(
        X[:, 1],
        mid(X, 0.003)
        & (X[:, 2] < X[L["tip"], 2] - 0.003)
        & (X[:, 2] > X[L["corner"], 2] + 0.0085)
        & (X[:, 1] < X[L["tip"], 1] + 0.035),
    )
    L["lip"] = pick(-X[:, 1], mid(X) & (abs(X[:, 2] - X[L["corner"], 2] - 0.006) < 0.006))
    L["brow"] = pick(-X[:, 1], mid(X) & (X[:, 2] > ez + 0.012) & (X[:, 2] < ez + 0.035))
    front = X[L["tip"], 1]
    L["side"] = pick(X[:, 0], is_body & (abs(X[:, 2] - ez) < 0.006) & (X[:, 1] < front + 0.095))
    L["jawv"] = pick(X[:, 0], is_body & (abs(X[:, 2] - X[L["corner"], 2]) < 0.006) & (X[:, 1] < front + 0.10))
    L["ear"] = pick(X[:, 0], is_body & (abs(X[:, 2] - ez + 0.02) < 0.03) & (X[:, 1] > front + 0.08))

    def measure(P):
        e = P[eye].mean(0)
        W = 2 * e[0]
        z = lambda k: e[2] - P[L[k], 2]
        return W, dict(
            width=2 * P[L["side"], 0] / W,
            eye_wide=abs(P[L["e1"], 0] - P[L["e2"], 0]) / W,
            nose_low=z("base") / W,
            tip_low=z("tip") / W,
            mouth_low=z("corner") / W,
            mouth_wide=2 * P[L["corner"], 0] / W,
            nose_wide=2 * P[L["wing"], 0] / W,
            jaw=2 * P[L["jawv"], 0] / W,
            chin_low=z("chin") / W,
            top=-z("top") / W,
            tip_lip=(P[L["lip"], 1] - P[L["tip"], 1]) / W,
            tip_brow=(P[L["brow"], 1] - P[L["tip"], 1]) / W,
            ear_tip=(P[L["ear"], 1] - P[L["tip"], 1]) / W,
        )

    keys = list(WANT)
    vec = lambda P: np.array([measure(P)[1][k] for k in keys])
    sw = np.array([WEIGHT[k] for k in keys])
    want = np.array([WANT[k] for k in keys])
    w = np.zeros(len(D))
    used = [L[k] for k in L] + list(eye)
    keep = np.array(sorted(set(used)))
    # Only the landmarks matter here, so solve on those few points.
    remap = {v: i for i, v in enumerate(keep)}
    X0 = X
    Lfull = dict(L)
    eyefull = eye
    for k in L:
        L[k] = remap[L[k]]
    eye = np.array([remap[v] for v in eyefull])
    x = X0[keep]
    d = [a[keep] for a in D]
    for it in range(400):
        P = x + sum(a * b for a, b in zip(w, d))
        r = (want - vec(P)) * sw
        if it % 10 == 0:
            J = np.array([(vec(P + a * 0.02) - vec(P)) / 0.02 for a in d]).T * sw[:, None]
        g = J.T @ r - 0.004 * w
        step = 1 / (np.linalg.norm(J, 2) ** 2 + 0.004)
        w = np.clip(w + step * g, 0, 1)
    before, after = measure(x)[1], measure(x + sum(a * b for a, b in zip(w, d)))[1]
    if verbose:
        for k in keys:
            print(f"FIT {k:10s} want {WANT[k]:.3f} mpfb {before[k]:.3f} now {after[k]:.3f}")
        print("KNOBS", {k: round(float(v), 2) for (a, k), v in zip(KNOBS, w) if v > 0.03})
    P = X0 + sum(a * b for a, b in zip(w, D))
    bpy.context.view_layer.objects.active = h
    if h.data.shape_keys:
        h.shape_key_clear()
    h.data.vertices.foreach_set("co", P.ravel())
    h.data.update()
    marks = {k: P[v].copy() for k, v in Lfull.items()}
    marks["eye"] = P[eyefull].mean(0)
    marks["W"] = 2 * P[Lfull["side"], 0]
    return h, marks
