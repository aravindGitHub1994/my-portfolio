"""The extra joints the skin bends at, and how the left hand holds the mug (ADR-019).

The mug's numbers are `builders/mug.ts`'s and must match it.
"""

import math

import numpy as np
from mathutils import Matrix as M


def solve(HANDS, FN, X, hb, tb, basis):
    """`HANDS` is each hand as it types, `X` the skin at rest, `hb` and `tb` where a bone
    begins and ends. Tries many ways to hold the handle and keeps the one that touches
    without going through. Gives the joints, then the grip, in the room's axes."""
    rm = lambda z: [round(float(z[0]), 5), round(float(z[2]), 5), round(float(-z[1]), 5)]  # to the room's axes
    TU = np.array([[1.0, 0, 0], [0, 0, 1.0], [0, -1.0, 0]])
    qroom = lambda R_: (lambda q: [round(q.x, 5), round(q.y, 5), round(q.z, 5), round(q.w, 5)])(
        M((TU @ R_ @ TU.T).tolist()).to_quaternion()
    )
    joints = []
    for sd, S2 in (("r", "R"), ("l", "L")):
        H = HANDS[sd]
        ad = lambda n_, pa, at: joints.append([n_, pa, rm(at)])
        for k in (1, 2, 3):
            ad(f"forearm{S2}{k}", f"elbowPivot{S2}", H["E"])
        for f, fn in enumerate(FN):
            for k, c in enumerate("abc"):
                ad(
                    f"finger{S2}{f}{c}",
                    f"finger{S2}{f}" if k == 0 else f"finger{S2}{f}{'abc'[k - 1]}",
                    H["XF"][f"{fn}_0{k + 1}_{sd}"][0],
                )
        for k, c in enumerate("abc"):
            ad(
                f"thumb{S2}{c}",
                f"hand{S2}" if k == 0 else f"thumb{S2}{'abc'[k - 1]}",
                H["W"] + H["Rh"] @ (hb(f"thumb_0{k + 1}_{sd}") - H["w0"]) * H["KH"],
            )
    H = HANDS["l"]
    Rh, KH, w0 = H["Rh"], H["KH"], H["w0"]
    hp = lambda q: Rh @ (q - w0) * KH
    F0, T0_, N0 = basis(H["F"], H["T"]).T[0], basis(H["F"], H["T"]).T[1], H["N"]
    seg = {f: [(hp(hb(f"{f}_0{k}_l")), hp(tb(f"{f}_0{k}_l"))) for k in (1, 2, 3)] for f in FN + ("thumb",)}
    base = {f: s[0][0] for f, s in seg.items()}
    bones_ = {f: [(s[k + 1][0] if k < 2 else s[2][1]) - s[k][0] for k in range(3)] for f, s in seg.items()}
    Vh = X[np.linalg.norm(X - w0, axis=1) < 0.24]
    Vh = (Vh - w0) @ Rh.T * KH
    TH = {}
    for f, s in seg.items():
        for k, (a, b) in enumerate(s):
            d = b - a
            t = ((Vh - a) @ d) / (d @ d)
            r = np.linalg.norm(Vh - a - np.outer(t, d), axis=1)
            q = (t > 0.3) & (t < 0.7) & (r < 0.0112)
            TH[f, k] = float(np.percentile(r[q], 70)) if q.sum() > 8 else 0.0088
    PALM = {}
    for f in ("index", "middle", "ring"):
        d = base[f]
        t = (Vh @ d) / (d @ d)
        q = Vh - np.outer(t, d)
        z = (t > 0.55) & (t < 0.98) & (np.linalg.norm(q - np.outer(q @ N0, N0), axis=1) < 0.005)
        PALM[f] = float(np.percentile(q[z] @ N0, 90)) if z.sum() > 4 else 0.011
    HX = HY = 0.0315
    HR = 0.0045
    CX = 0.041
    tt = np.linspace(-math.pi / 2, math.pi / 2, 41)
    HAND = np.c_[CX + HX * np.cos(tt), 0.05 + HY * np.sin(tt), 0 * tt]
    Zm = np.array([0, 0, 1.0])
    Xm = np.array([1.0, 0, 0])
    Ym = np.array([0, 1.0, 0])
    rng2 = np.random.default_rng(7)
    sg2 = 1.0 if np.cross(F0, T0_) @ N0 > 0 else -1.0
    SLOPE = -0.1
    CLOSE_ = dict(index=0.30, middle=0.0, ring=0.85, pinky=1.0)
    rod = lambda p, q, n=9: p + (q - p) * np.linspace(0, 1, n)[:, None]
    near = lambda P, Q_: np.sqrt(((P[:, None] - Q_[None]) ** 2).sum(-1)).min()

    def drum(P):
        r = np.hypot(P[:, 0], P[:, 2]) - 0.041
        y = np.maximum(-P[:, 1], P[:, 1] - 0.098)
        return np.where(y < 0, r, np.hypot(np.maximum(r, 0), np.maximum(y, 0))).min()

    def rt(ax, a):
        c_, s_ = math.cos(a), math.sin(a)
        x_, y_, z_ = ax
        o = 1 - c_
        return np.array(
            [
                [c_ + x_ * x_ * o, x_ * y_ * o - z_ * s_, x_ * z_ * o + y_ * s_],
                [y_ * x_ * o + z_ * s_, c_ + y_ * y_ * o, y_ * z_ * o - x_ * s_],
                [z_ * x_ * o - y_ * s_, z_ * y_ * o + x_ * s_, c_ + z_ * z_ * o],
            ]
        )

    un = lambda v: v / np.linalg.norm(v)

    def held(par):
        sl, yaw, dx, dy, dz = par[:5]
        f = rt(Zm, sl) @ -Xm
        t = rt(Zm, sl) @ Ym
        f = rt(t, yaw) @ f
        n_ = np.cross(f, t) * sg2
        R_ = np.outer(f, F0) + np.outer(t, T0_) + np.outer(n_, N0)
        w = HAND[20] + np.array([dx, dy, dz]) - R_ @ ((base["index"] + base["middle"]) / 2)
        out = {}
        tn = {}
        ang = lambda v: math.atan2(v @ t, v @ f)
        mid = ang(R_ @ bones_["middle"][0])
        for i_, fn in enumerate(FN):
            d = R_ @ bones_[fn][0]
            lean = rt(un(np.cross(f, t)), (mid - ang(d)) * CLOSE_[fn])
            q = lean @ d
            q = q - n_ * (q @ n_)
            own = un(np.cross(q, n_))
            p = w + R_ @ base[fn]
            acc = 0
            out[fn] = []
            for k in range(3):
                acc += par[5 + 3 * i_ + k]
                G = rt(own, acc) @ lean
                e = p + G @ (R_ @ bones_[fn][k])
                out[fn].append((p, e))
                tn[fn, k] = R_.T @ G @ R_
                p = e
            if fn != "pinky":
                out["palm " + fn] = (w + R_ @ (base[fn] * 0.55), w + R_ @ (base[fn] * 0.99))
        ax = un(np.cross(f, n_))
        a1, a2, a3, a4 = par[17:21]
        Q0 = rt(n_, a1) @ rt(ax, a2)
        p = w + R_ @ base["thumb"]
        out["thumb"] = []
        for k in range(3):
            G = rt(ax, (0, a3, a3 + a4)[k]) @ Q0
            e = p + G @ (R_ @ bones_["thumb"][k])
            out["thumb"].append((p, e))
            tn["thumb", k] = R_.T @ G @ R_
            p = e
        return out, w, R_, tn

    LOW, HIGH = np.array([10, 25, 12]), np.array([[80, 100, 62], [80, 100, 62], [72, 92, 52], [66, 80, 42]])

    def price(par, tell=False):
        out, w, R_, _ = held(par)
        c = 0
        rep = {}
        bad = lambda d: (max(0, -d) * 1000) ** 2
        for fn in FN + ("thumb",):
            gaps = []
            for k, (p, q) in enumerate(out[fn]):
                P = rod(p, q)
                r = TH[fn, k]
                g = near(P, HAND) - r - HR
                gaps.append(g)
                c += 6 * bad(g) + 6 * bad(drum(P) - r)
            rep[fn] = round(min(gaps) * 1000, 1)
            if fn in ("index", "middle"):
                c += 0.8 * (min(gaps) * 1000) ** 2
                hit = None
                for p, q in out[fn]:
                    if p[2] * q[2] < 0:
                        hit = p + (q - p) * (p[2] / (p[2] - q[2]))
                        break
                if hit is None:
                    c += 900
                    rep[fn + " hole"] = False
                else:
                    i_ = ((hit[0] - CX) / (HX - HR)) ** 2 + ((hit[1] - 0.05) / (HY - HR)) ** 2
                    ok = i_ < 1 and hit[0] > 0.041
                    rep[fn + " hole"] = bool(ok)
                    c += 0 if ok else 500 + 400 * max(0, i_ - 1)
        for fn in ("index", "middle", "ring"):
            c += 8 * bad(near(rod(*out["palm " + fn]), HAND) - PALM[fn] - HR)
        P = rod(*out["thumb"][0])
        c += 8 * bad(near(P, HAND) - 0.0105 - HR) + 8 * bad(drum(P) - 0.0105)
        fs = [out[f] for f in FN]
        for z, (a_, b_) in enumerate(zip(fs, fs[1:])):
            for k in range(3):
                c += 2 * bad(near(rod(*a_[k]), rod(*b_[k])) - (TH[FN[z], k] + TH[FN[z + 1], k]) * 0.92)
        for k in (1, 2):
            for f_ in fs[:2]:
                for s_ in f_:
                    c += 3 * bad(near(rod(*out["thumb"][k]), rod(*s_)) - (TH["thumb", k] + 0.0078) * 0.95)
        c += 0.5 * (max(0, np.linalg.norm(out["thumb"][2][1] - HAND[28]) - (TH["thumb", 2] + HR + 0.002)) * 1000) ** 2
        J = np.degrees(par[5:17]).reshape(4, 3)
        c += (
            0.5 * (np.maximum(0, LOW - J) ** 2 + np.maximum(0, J - HIGH) ** 2).sum()
            + 0.03 * ((J[:, 2] - 0.55 * J[:, 1]) ** 2).sum()
            + 0.02 * (np.diff(J, axis=0) ** 2).sum()
        )
        th = np.degrees(par[17:21])
        c += (
            0.05 * (np.maximum(0, abs(th) - np.array([38, 38, 35, 42])) ** 2).sum()
            + 4000 * (par[0] - SLOPE) ** 2
            + 60 * par[1] ** 2
        )
        return (c, rep, J.round().tolist(), th.round().tolist()) if tell else c

    n0 = np.cross(rt(Zm, SLOPE) @ -Xm, rt(Zm, SLOPE) @ Ym) * sg2
    sd0 = np.r_[
        SLOPE,
        0,
        -0.004,
        0,
        -0.020 * np.sign(n0[2]),
        np.radians([35, 80, 45] * 2 + [50, 80, 45, 50, 75, 40]),
        0,
        0,
        0.2,
        0.3,
    ]
    sc0 = np.r_[0.03, 0.2, 0.007, 0.007, 0.007, np.radians([14] * 12), np.radians([18] * 4)]
    pop = sorted(
        [(price(sd0), 0, sd0)]
        + [(price(q), i, q) for i, q in enumerate(sd0 + rng2.normal(0, 1, 21) * sc0 * 1.6 for _ in range(400))]
    )[:5]
    bst = pop[0]
    for st in pop:
        cu = st
        s_ = 0.6
        for it in range(1100):
            q = cu[2] + rng2.normal(0, 1, 21) * sc0 * s_ * (rng2.random(21) < 0.3)
            e = price(q)
            if e < cu[0]:
                cu = (e, 0, q)
                s_ = min(s_ * 1.15, 1)
            else:
                s_ = max(s_ * 0.992, 0.02)
        if cu[0] < bst[0]:
            bst = cu
    print("GRIP", *price(bst[2], True)[:2], "angles", *price(bst[2], True)[2:])
    _, w_m, R_m, tn = held(bst[2])
    # In the mug's own axes, which are the room's; the hand's are turned to the room's.
    Hq = M((R_m @ TU.T).tolist()).to_quaternion()
    typed = {}
    for f, fn in enumerate(FN):
        for k in range(3):
            typed[fn, k] = H["XF"][f"{fn}_0{k + 1}_l"][1] / KH @ Rh.T
    for k in range(3):
        typed["thumb", k] = np.eye(3)
    turns = {}
    for f, fn in enumerate(FN + ("thumb",)):
        last = np.eye(3)
        for k, c in enumerate("abc"):
            G = tn[fn, k] @ typed[fn, k].T
            turns[f"fingerL{f}{c}" if fn != "thumb" else f"thumbL{c}"] = qroom(last.T @ G)
            last = G
    return joints, dict(
        wrist=[round(float(v), 5) for v in w_m],
        hand=[round(Hq.x, 5), round(Hq.y, 5), round(Hq.z, 5), round(Hq.w, 5)],
        turns=turns,
    )
