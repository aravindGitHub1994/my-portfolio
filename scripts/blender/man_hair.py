"""The owner's curls: where they grow, and the middle line of each lock (ADR-019).

The room's file holds those lines and the browser grows the strands along them
(`growLocks` in `grownModel.ts`). Points are measured from C, the middle of the head.
"""

import math
import random

import numpy as np
from mathutils import Matrix, Vector, noise

from kit import step

C = Vector((0, 0, 0.105))
lo = lambda a, b, x: step(b, a, x)


def hairline(q):
    """How far inside the hair a point is. Across the brow and round the corners, then
    back down the temple to a sideburn just in front of the ear."""
    ax = abs(q.x)
    return max(
        (q.z - (0.081 - 0.052 * step(0.032, 0.068, ax))) if q.y > 0.02 else -1,
        min((0.006 + 0.048 * step(-0.010, 0.052, q.z)) - q.y, q.z + 0.062) if ax > 0.045 or q.y < 0.02 else -1,
    )


def edge(q):
    """Where the curls stop and the short sides begin."""
    return 0.062 - 0.018 * step(-0.02, -0.09, q.y)


def spaced(points, gap):
    """Some of `points`, in no order, none nearer than `gap` to another."""
    pts = points[:]
    random.shuffle(pts)
    grid = {}
    o = []
    for p, n in pts:
        k = tuple(int(c // gap) for c in p)
        if all(
            (p - r).length > gap
            for i in (-1, 0, 1)
            for j in (-1, 0, 1)
            for l in (-1, 0, 1)
            for r in grid.get((k[0] + i, k[1] + j, k[2] + l), ())
        ):
            grid.setdefault(k, []).append(p)
            o.append((p, n))
    return o


CROWN = Vector((0.012, -0.052, 0.200))


def flow(p, n):
    """Which way the hair lies: out from the crown, turning as it goes, and forward over
    the brow, with a slow drift so that neighbours run together."""
    d = p - CROWN
    d = d - n * d.dot(n)
    d = d.normalized() if d.length > 1e-4 else n.orthogonal()
    d = Matrix.Rotation(0.9 * lo(0.02, 0.085, (p - CROWN).length) + 0.3 * noise.noise(p * 28), 3, n) @ d
    f = d + Vector((0, 0.35, 0)) * step(-0.03, 0.05, p.y) + noise.noise_vector(p * 30) * 0.45
    f = f - n * f.dot(n)
    return f.normalized()


size = lambda q: (0.58 + 0.42 * step(0.056, 0.088, q.z)) * (1 - 0.12 * step(0.055, 0.085, q.y))


def curve(skin, p, n, L, rise, r0, r1, K1, above, steps=44, tight=0.80, hang=0.16, turn=(0.14, 0.40), spread=0.6):
    """The middle of one lock: up, over, and into its roll about `K1`, kept `above` the `skin`."""
    f = (Matrix.Rotation(random.gauss(0, spread), 3, n) @ flow(p, n)).normalized()
    s = n.cross(f).normalized()
    K1 = (s * K1[0] + n * K1[1] + f * K1[2]).normalized()
    T = (f * math.cos(rise) + n * math.sin(rise)).normalized()
    ds = L / steps
    c = p - n * 0.0015
    P, A, N = [], [], []
    for i in range(steps + 1):
        t = i / steps
        K = s.lerp(K1, step(*turn, t)).normalized()
        a = (K - T * K.dot(T)).normalized()
        P.append(c.copy())
        A.append(a)
        N.append(T.cross(a))
        c = c + T * ds + Vector((0, 0, -1)) * ds * hang * t
        q, fn, _, _ = skin.find_nearest(c)
        off = (c - q).dot(fn)
        want = above * step(0.10, 0.34, t)
        if off < want:
            c += fn * (want - off) * 0.35
        T = (
            Matrix.Rotation(
                ds / (r0 + (r1 * (1 - (1 - tight) * t) - r0) * step(turn[0] - 0.05, turn[1] + 0.08, t)), 3, K
            )
            @ T
        ).normalized()
    return np.array(P), np.array(A), np.array(N)
