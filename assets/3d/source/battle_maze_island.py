"""Battle Maze's island: a corner of the labyrinth, broken off and floating.

Run with Blender --background --python assets/3d/source/battle_maze_island.py
(add `-- preview` for the pictures in previews/ as well).

WHAT IT IS MEANT TO LOOK LIKE
  The game as it is played, in its own stone: dark courses under pale caps, bronze clasps round the ends of the
  walls, the labyrinth key on their faces, dried-plate flowers and ivy, and the gold sun on the floor of the arena
  (battle_maze/js/render/arena.js). Two gates open on it, Teal's and Coral's, their bars half sunk as when the maze
  is over. A small labyrinth you can really walk leads to a staff on a stand. The people are the game's own, posed by
  its own code (battle_maze_figures.mjs); the two who fight are a file of their own, because they move.

COORDINATES match room.js. The platform is fourteen metres square round (21.5, 1, 17) and its deck is exactly y = 1.
Below, (u, v) are metres from that middle; the welcome cloud lies toward (-u, -v), so what is tall stands at +u, +v
and the near corner is open to land on. Everything solid has a blocker in room.js, printed at the end of a build.

HOW IT STAYS CHEAP. Every face is written into one of three lists by how it catches light, with its colour in the
vertices, so the whole island is three draw calls and one for each glow. The soft dark in the corners is baked into the
same colours by Cycles: no texture, and nothing for the arcade to work out.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from facets import *  # noqa: E402,F403 (the building blocks, shared with gateways.py)

CX, D, CZ = 21.5, 1.0, 17.0

SOLID = []  # (x, z, hx, hz, top): what room.js has to know


def solid(u, v, hu, hv, top):
    SOLID.append((round(CX + u, 2), round(CZ + v, 2), round(hu, 2), round(hv, 2), round(top, 2)))


def wall(u0, v0, u1, v1, h, th=.36, clasp=(True, True), keys=0, plants=0):
    """A straight wall along one axis between two points, as the game builds them: dark courses, a pale cap with a
    cut lip, a bronze clasp over each free end."""
    x0, z0, x1, z1 = CX + u0, CZ + v0, CX + u1, CZ + v1
    along = abs(x1 - x0) > abs(z1 - z0)
    if (x1 < x0) or (z1 < z0):
        x0, z0, x1, z1 = x1, z1, x0, z0
        clasp = clasp[::-1]
    H = D + h
    t, cap, over = th / 2, .13, .05
    lo, hi = (x0, x1) if along else (z0, z1)
    mid = (z0 + z1) / 2 if along else (x0 + x1) / 2
    q = (lambda s, o: (s, o)) if along else (lambda s, o: (o, s))
    n = (lambda s: (0, s)) if along else (lambda s: (s, 0))
    for side in (-1, 1):
        bricks(q(lo, mid + side * t), q(hi, mid + side * t), D, H - cap, n(side))
    for s, way in ((lo, -1), (hi, 1)):
        bricks(q(s, mid - t), q(s, mid + t), D, H - cap, (way, 0) if along else (0, way), long=th)
    # the cap, in slabs
    s, L = lo - over, hi + over
    while s < L - .02:
        e = min(L, s + rng.uniform(.55, .95))
        if L - e < .3:
            e = L
        a, b = q((s + e) / 2, mid)
        w, d = q(e - s - .014, th + over * 2)
        box(a, H - cap / 2, b, abs(w), cap, abs(d), tone(rng.choice(CAP), .06), cut=.035)
        s = e
    for s, way, on in ((lo, 1, clasp[0]), (hi, -1, clasp[1])):
        if on:
            a, b = q(s + way * .13, mid)
            w, d = q(.2, th + .2)
            box(a, H - .02, b, w, .13, d, BRASS_HI, 'metal', cut=.03)
            for side in (-1, 1):
                a, b = q(s + way * .13, mid + side * (t + .05))
                w, d = q(.16, .06)
                box(a, H - .36, b, w, .62, d, BRASS, 'metal', cut=.02)
    for i in range(keys):
        s = lo + (hi - lo) * (i + .5) / keys
        for side in (-1, 1):
            a, b = q(s, mid + side * (t + .03))
            key(a, D + h * .52, b, (0 if side > 0 else math.pi) if along else side * math.pi / 2)
    for i in range(plants):
        s = lo + (hi - lo) * (i + rng.uniform(.25, .75)) / plants
        a, b = q(s, mid + rng.uniform(-.06, .06))
        bush(a, H, b, rng.uniform(.75, 1.1))
        side = rng.choice((-1, 1))
        a, b = q(s + rng.uniform(-.2, .2), mid + side * (t + over))
        ivy(a, H - .02, b, n(side), h * rng.uniform(.5, .85))
    hu, hv = q((hi - lo) / 2 + over, t + over)
    cu, cv = q((lo + hi) / 2, mid)
    solid(cu - CX, cv - CZ, hu, hv, H)


def rubble(x, z, n, spread, big=1.0):
    for _ in range(n):
        a, r, s = rng.uniform(0, TAU), rng.uniform(0, spread), rng.uniform(.05, .13) * big
        box(0, s * .4, 0, s * 2, s * 1.2, s * 1.5, tone(rng.choice(STONE + CAP), .1), at=At(x + math.sin(a) * r, D, z + math.cos(a) * r, rng.uniform(0, TAU)), cut=s * .28)


# ---------------------------------------------------------------------------
# The deck: flags, and the sun
# ---------------------------------------------------------------------------
AU, AV, AR = 1.2, 1.3, 2.95  # the arena's middle and how far its paving goes
AX, AZ = CX + AU, CZ + AV

flat([(CX - 6.95, CZ - 6.95), (CX + 6.95, CZ - 6.95), (CX + 6.95, CZ + 6.95), (CX - 6.95, CZ + 6.95)], D, GROUT, off=-.03)


def flag(P, y, col, g=.016, k=.02):
    """A paving stone: pulled in from its neighbours, its edge taken down."""
    c = Vector((sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)))
    pull = lambda p, d: tuple(c + (Vector(p) - c) * max(0, 1 - d / max(.01, (Vector(p) - c).length)))
    O, I = [pull(p, g * 1.4) for p in P], [pull(p, (g + k) * 1.4) for p in P]
    under = (c[0], y - 1, c[1])
    face([(x, y, z) for x, z in I], under, col)
    for i in range(len(P)):
        j = (i + 1) % len(P)
        face([(O[i][0], y - .025, O[i][1]), (O[j][0], y - .025, O[j][1]), (I[j][0], y, I[j][1]), (I[i][0], y, I[i][1])], under, tuple(q * .8 for q in col))


row = -7.0
while row < 6.95:
    deep = min(7 - row, rng.choice((.86, 1.0, 1.14)))
    if 7 - row - deep < .4:
        deep = 7 - row
    s = -7.0
    while s < 6.95:
        wide = min(7 - s, rng.uniform(.8, 1.5))
        if 7 - s - wide < .4:
            wide = 7 - s
        corners = [(s, row), (s + wide, row), (s + wide, row + deep), (s, row + deep)]
        if not all(math.hypot(u - AU, v - AV) < AR for u, v in corners):
            col = tone(rng.choice(SAND), .1)
            if rng.random() < .12:
                col = tone(linear('#8f8674'), .08)
            flag([(CX + u, CZ + v) for u, v in corners], D, col)
        s += wide
    row += deep

ring = lambda r, a: (AX + math.sin(a) * r, AZ + math.cos(a) * r)
turned(56, [(D - .02, AR + .16), (D + .006, AR + .15)], GROUT, at=lambda p: (AX + p[0], p[1], AZ + p[2]), caps=(False, True))
for r0, r1, n in ((2.05, 2.55, 18), (2.55, 2.95, 26)):
    off = rng.uniform(0, 1)
    for i in range(n):
        a, b = (i + off) / n * TAU, (i + 1 + off) / n * TAU
        m = (a + b) / 2
        flag([ring(r0, a), ring(r0, m), ring(r0, b), ring(r1, b), ring(r1, m), ring(r1, a)], D + .014, tone(rng.choice(SAND), .1), .012, .014)
# The sun. Bronze inlay lies in a dark bed, so every point has an edge.
G = D + .02
for i in range(32):
    a, long = i / 32 * TAU, 2.86 if i % 4 == 0 else 2.5 if i % 2 == 0 else 2.24
    for w, h, r, col in ((.092, 0, long + .05, GOLD_DK), (.066, .005, long - .03, tone(GOLD, .05))):
        face([(ring(1.8, a - w)[0], G + h, ring(1.8, a - w)[1]), (ring(r, a)[0], G + h, ring(r, a)[1]), (ring(1.8, a + w)[0], G + h, ring(1.8, a + w)[1])], (AX, G - 1, AZ), col, 'metal' if h else 'stone')
disc = lambda r, y, col, kind='stone', n=48: flat([ring(r, i / n * TAU) for i in range(n)], y, col, kind)
disc(1.93, G + .006, GOLD_DK)
for i in range(24):  # the band, in pieces, so it catches the light unevenly as beaten metal does
    a, b = i / 24 * TAU, (i + 1) / 24 * TAU
    m = (a + b) / 2
    flat([ring(1.62, a), ring(1.62, m), ring(1.62, b), ring(1.89, b), ring(1.89, m), ring(1.89, a)], G + .011, tone(GOLD, .1), 'metal')
disc(1.57, G + .010, GOLD_DK)
disc(1.52, G + .014, tone(SAND[1], 0))
W = .13  # the square labyrinth in the middle
SPIRAL = [(-1.0, 1.0), (-1.0, -1.0), (1.0, -1.0), (1.0, .72), (-.7, .72), (-.7, -.7), (.7, -.7), (.7, .42), (-.4, .42), (-.4, -.4), (.4, -.4), (.4, .12), (-.08, .12)]
for grow, h, col, kind in ((.022, .018, GOLD_DK, 'stone'), (0, .023, GOLD, 'metal')):
    for (a, b), (c, d) in zip(SPIRAL, SPIRAL[1:]):
        x0, x1, z0, z1 = min(a, c) - W / 2 - grow, max(a, c) + W / 2 + grow, min(b, d) - W / 2 - grow, max(b, d) + W / 2 + grow
        flat([(AX + x0, AZ + z0), (AX + x1, AZ + z0), (AX + x1, AZ + z1), (AX + x0, AZ + z1)], G + h + rng.uniform(0, .001), tone(col, .05), kind)

# ---------------------------------------------------------------------------
# The two gates, the back walls and the keep
# ---------------------------------------------------------------------------
BACK, HIGH = 6.35, 2.35


def merlons(lo, hi, along_u, h):
    n = max(1, round((hi - lo) / .72))
    for i in range(n):
        s = lo + (hi - lo) * (i + .5) / n
        a, b = (CX + s, CZ + BACK) if along_u else (CX + BACK, CZ + s)
        w, d = (.4, .42) if along_u else (.42, .4)
        box(a, D + h + .17, b, w, .36, d, tone(rng.choice(STONE), .08), cut=.03)
        box(a, D + h + .38, b, w + .08, .09, d + .08, tone(rng.choice(CAP), .06), cut=.03)


SHAPES = {'chevron': [[(-1, .55), (-.45, .55), (0, 0), (0, -.75)], [(1, .55), (.45, .55), (0, 0), (0, -.75)]],
          'disc': [[(math.sin(i / 16 * TAU) * .72, math.cos(i / 16 * TAU) * .72) for i in range(16)]]}


def banner(x, y, z, yaw, w, long, cloth, shape, pole=True):
    """Cloth on a cross-bar, hanging in slow folds, its hem cut to two points, the side's mark on it."""
    at = At(x, y, z, yaw)
    if pole:
        rod(at((-w * .62, 0, 0)), at((w * .62, 0, 0)), .028, BRASS, n=8)
        for s in (-1, 1):
            turned(8, [(-.05, .012), (0, .055), (.06, .012)], BRASS_HI, 'metal', At(*at((s * w * .64, 0, 0))))
    N, M = 10, 9
    fold = lambda s, t: .045 * math.sin(s * 9 + t * 1.5) * (.25 + t) + .03 * math.sin(t * 5)
    P = lambda i, j: (lambda s, t: at((s * w / 2, -t * long - t ** 6 * .2 * abs(s), fold(s, t))))(i / N * 2 - 1, j / M)
    for i in range(N):
        for j in range(M):
            edge = i in (0, N - 1) or j in (0, M - 1)
            quad = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]
            shade = 1 + 2.2 * fold(i / N * 2 - 1, j / M)
            col = tuple(min(1, c * shade) for c in (BRASS_HI if edge else cloth))
            raw(quad, col, 'cloth')
            raw(quad[::-1], CLOTH_DK[cloth], 'cloth')
    for side in (1, -1):
        for piece in SHAPES[shape]:
            face([at((px * w * .3, -long * .48 + py * w * .3, side * .075)) for px, py in piece], at((0, -long * .48, 0)), BONE, 'cloth')


def gate(along_u, lo, hi, cloth, shape):
    """An opening in the back wall with its bars half sunk in the floor."""
    q = (lambda s, o: (CX + s, CZ + o)) if along_u else (lambda s, o: (CX + o, CZ + s))
    wide, mid = hi - lo, (lo + hi) / 2
    dim = (lambda w, d: (w, d)) if along_u else (lambda w, d: (d, w))
    for s in (lo - .26, hi + .26):  # pillars
        x, z = q(s, BACK)
        for i in range(9):
            w, d = dim(.54, .92)
            box(x, D + .16 + i * .31, z, w, .3, d, tone(rng.choice(STONE), .1), cut=.03)
        w, d = dim(.68, 1.06)
        box(x, D + .13, z, w, .26, d, BRASS_DK, 'metal', cut=.05)
        box(x, D + 2.92, z, w, .24, d, BRASS_HI, 'metal', cut=.07)
        a, b = q(s, BACK - .5)
        key(a, D + 1.75, b, math.pi if along_u else -math.pi / 2, .05)
        turned(8, [(0, .2), (.1, .26), (.22, .3), (.26, .27)], BRASS, 'metal', At(x, D + 3.04, z))
        flame(x, D + 3.26, z, .85)
        solid(x - CX, z - CZ, *dim(.36, .55), D + 3.5)
    for i in range(7):  # the arch, in cut stones that lean on each other
        t = (i - 3) / 3
        x, z = q(mid + t * wide * .5, BACK)
        w, d = dim(wide / 6.2, .74)
        box(x, D + 2.62 - .2 * t * t, z, w, .56 + (.12 if i == 3 else 0), d, tone(CAP[1] if i == 3 else rng.choice(STONE), .08), cut=.035)
    x, z = q(mid, BACK)
    w, d = dim(wide + .1, .86)
    box(x, D + 2.98, z, w, .15, d, tone(CAP[0], 0), cut=.04)
    n = 7
    for i in range(n):  # the bars
        a, b = q(lo + wide * (i + .5) / n, BACK)
        rod((a, D, b), (a, D + .62, b), .042, IRON, n=6)
        turned(4, [(D + .62, .055), (D + .82, .006)], STEEL, 'metal', At(a, 0, b))
    a, b = q(lo, BACK)
    c, e = q(hi, BACK)
    rod((a, D + .4, b), (c, D + .4, e), .035, IRON, n=6)
    w, d = dim(wide, .2)
    box(x, D + .05, z, w, .1, d, BRASS, 'metal', cut=.03)
    solid(x - CX, z - CZ, *dim(wide / 2, .12), D + .8)
    a, b = q(mid, BACK - .48)
    banner(a, D + 2.62, b, math.pi if along_u else -math.pi / 2, .92, 1.15, cloth, shape)


def flame(x, y, z, s=1.0):
    for r, h, kind in ((.17, .34, 'ember'), (.115, .5, 'flame')):
        for k in range(3):
            a = k / 3 * TAU + rng.uniform(0, 1)
            o = At(x + math.sin(a) * .06 * s, y, z + math.cos(a) * .06 * s, a, s, rng.uniform(-.15, .15))
            turned(5, [(0, r * .5), (h * .3, r), (h * .65, r * .55), (h * (1 + .3 * k / 2), .004)], (1, 1, 1), kind, o)


merlon_runs = [(-6.4, -.05, True), (2.75, 4.0, True), (-1.2, -.05, False), (2.75, 4.0, False)]
wall(-6.5, BACK, -.12, BACK, HIGH, .5, (True, False), keys=3)
wall(2.72, BACK, 4.4, BACK, HIGH, .5, (False, False), keys=1)
wall(BACK, -1.4, BACK, -.12, HIGH, .5, (True, False), keys=1)
wall(BACK, 2.72, BACK, 4.4, HIGH, .5, (False, False), keys=1)
for lo, hi, along in merlon_runs:
    merlons(lo, hi, along, HIGH)
gate(True, .4, 2.2, CORAL, 'disc')
gate(False, .4, 2.2, TEAL, 'chevron')
for u, v, out in ((-4.0, BACK - .3, (0, -1)), (-1.3, BACK - .3, (0, -1)), (3.5, BACK - .3, (0, -1)), (BACK - .3, 3.45, (-1, 0)), (BACK - .3, -.8, (-1, 0))):
    ivy(CX + u, D + HIGH - .04, CZ + v, out, rng.uniform(1.0, 1.7))
    ivy(CX + u + .3 * abs(out[1]), D + HIGH - .04, CZ + v + .3 * abs(out[0]), out, rng.uniform(.6, 1.1))

# The keep in the far corner carries the name board.
KU, KV, KR, KH = 5.45, 5.45, 1.32, 4.3
KX, KZ = CX + KU, CZ + KV
SIDES = 10
corner = lambda r, i: (KX + math.sin((i + .5) / SIDES * TAU) * r, KZ + math.cos((i + .5) / SIDES * TAU) * r)
for i in range(SIDES):
    a, b = corner(KR, i), corner(KR, i + 1)
    m = (i + 1) / SIDES * TAU
    bricks(a, b, D, D + KH - .3, (math.sin(m), math.cos(m)), .29, .5, proud=.028)
around = lambda p: (KX + p[0], p[1], KZ + p[2])
half = math.pi / SIDES
turned(SIDES, [(D, KR + .14), (D + .2, KR + .14), (D + .3, KR + .02)], tone(CAP[2], 0), at=around, a0=half, caps=(False, False))
turned(SIDES, [(D + 2.2, KR + .05), (D + 2.26, KR + .08), (D + 2.36, KR + .08), (D + 2.42, KR + .05)], BRASS, 'metal', around, (False, False), half)
turned(SIDES, [(D + KH - .42, KR), (D + KH - .16, KR + .22), (D + KH, KR + .22)], tone(CAP[0], 0), at=around, a0=half, caps=(False, True))
for i in range(SIDES):
    a = (i + 1) / SIDES * TAU
    o = At(KX + math.sin(a) * (KR + .02), D + KH, KZ + math.cos(a) * (KR + .02), a)
    box(0, .2, 0, .48, .42, .3, tone(rng.choice(STONE), .08), at=o, cut=.03)
    box(0, .44, 0, .56, .09, .38, tone(rng.choice(CAP), .05), at=o, cut=.03)
way = math.atan2(-KU + AU, -KV + AV)
for h, a in ((1.25, way - .62), (3.05, way), (3.05, way - 1.26), (3.05, way + 1.26)):  # arrow slits, somebody at home
    a = round(a / TAU * SIDES) / SIDES * TAU
    o = At(KX + math.sin(a) * (KR * math.cos(half) + .01), D + h, KZ + math.cos(a) * (KR * math.cos(half) + .01), a)
    box(0, 0, .02, .3, .74, .08, tone(CAP[1], 0), at=o, cut=.02)
    box(0, 0, .055, .1, .54, .03, (1, 1, 1), 'window', o, .01)
solid(KU, KV, KR + .05, KR + .05, D + KH + .4)
rod((KX, D + KH, KZ), (KX, D + 6.1, KZ), .07, BRASS_DK, n=8)
turned(8, [(0, .16), (.12, .13), (.2, .08)], BRASS, 'metal', At(KX, D + KH, KZ))

# ---------------------------------------------------------------------------
# The small labyrinth
# ---------------------------------------------------------------------------
LOW = 1.06
wall(-1.6, -6.5, 6.5, -6.5, LOW, clasp=(True, True), keys=3, plants=3)
wall(6.5, -6.18, 6.5, -2.3, LOW, clasp=(False, True), keys=1, plants=1)
wall(.2, -2.48, 5.1, -2.48, LOW, clasp=(True, True), keys=2, plants=2)
wall(-1.6, -6.18, -1.6, -4.5, LOW, clasp=(False, False), keys=1, plants=1)
wall(-1.42, -4.5, 3.55, -4.5, LOW, clasp=(True, True), keys=2, plants=2)
wall(3.4, -4.18, 3.4, -3.55, LOW, clasp=(False, True))
wall(4.95, -6.18, 4.95, -5.45, LOW, clasp=(False, True))

figures = json.loads((HERE / 'battle_maze_still.json').read_text())


def person(name, x, y, z, yaw, size, kind=None, lean=0.0):
    at = At(x, y, z, yaw, size, lean)
    for t in figures[name]:
        raw([at(t[0:3]), at(t[3:6]), at(t[6:9])], t[9:12], kind or 'metal')


# What the labyrinth is for: a staff of ice on its stand.
PU, PV = -.62, -5.5
stand = At(CX + PU, D, CZ + PV)
turned(8, [(0, .46), (.1, .44), (.13, .34), (.3, .28)], BRASS_DK, 'metal', stand)
turned(8, [(.3, .35), (.36, .37), (.4, .32)], BRASS_HI, 'metal', stand)
person('ice', CX + PU, D + 1.0, CZ + PV, .5, .78)
turned(6, [(1.72, .01), (1.86, .085), (2.1, .01)], (1, 1, 1), 'ice', stand)
solid(PU, PV, .42, .42, D + 1.9)

# ---------------------------------------------------------------------------
# People and their things
# ---------------------------------------------------------------------------
SIZE = .8
person('mage', CX - 2.75, D, CZ + 3.0, math.atan2(AU + 2.75, AV - 3.0), SIZE)
solid(-2.75, 3.0, .32, .32, D + 1.7)
person('captain', CX + 4.55, D, CZ - .95, math.atan2(AU - 4.55, AV + .95), SIZE)
solid(4.55, -.95, .38, .38, D + 1.8)
person('dummy', CX - 6.05, D, CZ - .6, math.pi / 2, SIZE)
for _ in range(26):  # straw underfoot
    a, r = rng.uniform(0, TAU), rng.uniform(.1, .55)
    x, z, t, s = CX - 6.05 + math.sin(a) * r, CZ - .6 + math.cos(a) * r, rng.uniform(0, TAU), rng.uniform(.06, .13)
    flat([(x, z), (x + math.sin(t) * s, z + math.cos(t) * s), (x + math.sin(t + .2) * s, z + math.cos(t + .2) * s)], D + .012, tone(linear('#d9b765'), .15), 'cloth')
solid(-6.05, -.6, .4, .4, D + 1.5)

RU, RV = -6.45, 1.7  # the rack
for v in (RV - .82, RV + .82):
    box(CX + RU, D + .5, CZ + v, .16, 1.0, .12, tone(WOOD, .05), 'cloth', cut=.02)
    box(CX + RU, D + .05, CZ + v, .5, .1, .16, tone(WOOD_DK, .05), 'cloth', cut=.02)
    box(CX + RU, D + 1.03, CZ + v, .2, .07, .16, BRASS, 'metal', cut=.02)
for y in (.34, .86):
    box(CX + RU + .03, D + y, CZ + RV, .1, .1, 1.7, tone(WOOD, .05), 'cloth', cut=.02)
for i, (name, y, size) in enumerate((('sword', .28, .85), ('axe', .42, .8), ('mace', .24, .85), ('ember', .62, .78))):
    person(name, CX + RU + .14, D + y, CZ + RV - .6 + i * .4, math.pi / 2, size, lean=-.1)
person('shield', CX + RU + .3, D + .36, CZ + RV + 1.2, math.pi / 2 + .2, .8, lean=-.2)
solid(RU + .05, RV + .15, .3, 1.25, D + 1.25)

for u, v in ((-2.35, -1.15), (4.55, 4.55)):  # fire bowls by the arena
    o = At(CX + u, D, CZ + v)
    for k in range(3):
        a = k / 3 * TAU
        rod(o((math.sin(a) * .3, 0, math.cos(a) * .3)), o((math.sin(a) * -.1, .72, math.cos(a) * -.1)), .03, IRON)
    turned(10, [(.6, .12), (.7, .27), (.86, .34), (.92, .35), (.9, .28)], BRASS, 'metal', o)
    turned(10, [(.86, .27), (.88, .26)], linear('#3a1c10'), at=o)
    flame(CX + u, D + .84, CZ + v, 1.15)
    solid(u, v, .33, .33, D + 1.3)

for u, v, yaw, cloth, shape in ((-6.6, -2.9, -2.0, TEAL, 'chevron'), (-2.5, -6.6, -2.7, CORAL, 'disc')):  # standards by the landing
    x, z = CX + u, CZ + v
    turned(8, [(0, .24), (.1, .22), (.16, .1)], tone(CAP[2], 0), at=At(x, D, z))
    rod((x, D, z), (x, D + 2.75, z), .035, WOOD_DK, 'cloth', 8)
    turned(4, [(D + 2.73, .05), (D + 2.8, .075), (D + 3.02, .005)], BRASS_HI, 'metal', At(x, 0, z))
    banner(x, D + 2.62, z, yaw, .8, 1.35, cloth, shape)
    solid(u, v, .2, .2, D + 2.9)

for u, v, n, r in ((-.6, 5.75, 7, .5), (5.6, -1.8, 7, .4), (3.2, 5.6, 5, .4), (5.75, 3.5, 5, .4), (-1.9, -4.0, 6, .35), (.0, -2.1, 5, .3), (-6.3, 5.75, 4, .3)):
    rubble(CX + u, CZ + v, n, r)
for u, v, s in ((-6.6, 5.6, 1.1), (6.55, -1.75, .9), (-6.65, -2.2, 1.0), (-2.2, -6.65, 1.1), (4.3, 5.75, .9)):  # what grows through the floor
    bush(CX + u, D, CZ + v, s)
for _ in range(60):  # tufts between the flags along the rim
    s, side = rng.uniform(-6.9, 6.9), rng.choice(((0, -1), (-1, 0), (0, 1), (1, 0)))
    x, z = CX + (side[0] * 6.85 or s), CZ + (side[1] * 6.85 or s)
    for _ in range(3):
        leaf(x, D - .01, z, rng.uniform(.08, .14), (rng.uniform(-.4, .4), 1, rng.uniform(-.4, .4)))

# ---------------------------------------------------------------------------
# What it stands on, and what it was torn from
# ---------------------------------------------------------------------------
for side in ((0, -1), (1, 0), (0, 1), (-1, 0)):
    q = (lambda s, o: (CX + s, CZ + side[1] * o)) if side[1] else (lambda s, o: (CX + side[0] * o, CZ + s))
    s = -7.08
    while s < 7.06:  # the kerb
        w = min(7.08 - s, rng.uniform(.7, 1.1))
        if 7.08 - s - w < .35:
            w = 7.08 - s
        a, b = q(s + w / 2, 7.0)
        dx, dz = (w - .015, .22) if side[1] else (.22, w - .015)
        box(a, D - .13, b, dx, .26, dz, tone(rng.choice(CAP), .08), cut=.035)
        s += w
    bricks(q(-6.98, 6.98), q(6.98, 6.98), D - 1.55, D - .24, side, .43, 1.0)
    for s in (-6.6, -3.3, 0, 3.3, 6.6):  # buttresses with a bronze foot
        a, b = q(s, 7.08)
        dx, dz = (.56, .34) if side[1] else (.34, .56)
        for i in range(4):
            box(a, D - .42 - i * .33, b, dx, .32, dz, tone(rng.choice(STONE), .1), cut=.03)
        box(a, D - 1.68, b, dx + .1, .2, dz + .1, BRASS_DK, 'metal', cut=.04)
    yaw = math.atan2(side[0], side[1])
    for s in (-4.95, -1.65, 1.65, 4.95):
        a, b = q(s, 7.03)
        key(a, D - .88, b, yaw, .1)
    for _ in range(7):
        a, b = q(rng.uniform(-6.6, 6.6), 7.12)
        ivy(a, D - .02, b, side, rng.uniform(.5, 1.5))

# The rock: rings that shrink and wander on the way down, every facet its own grey, moss where it is flat enough.
N, prof = 26, [(D - 1.5, 6.95), (D - 1.75, 7.15), (D - 2.3, 6.5), (D - 2.9, 5.5), (D - 3.6, 4.7), (D - 4.3, 3.2), (D - 5.1, 2.3), (D - 5.9, 1.0), (D - 6.5, .12)]
rings = []
for k, (y, r) in enumerate(prof):
    P = []
    for i in range(N):
        a = i / N * TAU
        square = 1 / max(abs(math.sin(a)), abs(math.cos(a)))  # square under the walls, round at the tip
        m = max(0, 1 - k / 4.5)
        rr = r * (1 + (min(square, 1.36) - 1) * m) * (1 + rng.uniform(-.11, .11) * (k > 1))
        P.append((CX + math.sin(a) * rr, y + rng.uniform(-.16, .16) * (k > 1), CZ + math.cos(a) * rr))
    rings.append(P)
for k in range(len(rings) - 1):
    A, B = rings[k], rings[k + 1]
    for i in range(N):
        j = (i + 1) % N
        core = (CX, prof[k][0] + .6 if k else prof[k][0] - .6, CZ)
        for tri in ((A[i], A[j], B[j]), (A[i], B[j], B[i])):
            face(list(tri), core, tone(rng.choice(MOSS if k < 1 or (k == 1 and rng.random() < .4) else ROCK), .1))
for _ in range(16):  # splinters hanging under the edge
    a, r = rng.uniform(0, TAU), rng.uniform(2.2, 5.6)
    y = D - 2.4 - (6.4 - r) * .55
    s = rng.uniform(.35, .8)
    turned(5, [(y + .5, s), (y - s * .9, s * .6), (y - s * rng.uniform(2.2, 3.4), .02)], tone(rng.choice(ROCK), .1), at=At(CX + math.sin(a) * r, 0, CZ + math.cos(a) * r, a), caps=(False, False))
for _ in range(9):  # and pieces that have let go
    a, r, y, s = rng.uniform(0, TAU), rng.uniform(4.5, 7.6), D - rng.uniform(3.4, 5.6), rng.uniform(.16, .42)
    o = At(CX + math.sin(a) * r, y, CZ + math.cos(a) * r, a, 1, rng.uniform(-.6, .6))
    turned(6, [(-s, s * .3), (-s * .2, s), (s * .5, s * .75), (s * .8, s * .2)], tone(rng.choice(ROCK), .1), at=o)

objs = assemble('Battle Maze', lambda x, y, z: D < y < D + .06 and math.hypot(x - AX, z - AZ) < AR + .1)
cloud('Battle Maze cloud', CX, D - 5.6, CZ, [(-math.cos(i / 9 * TAU) * 4, -math.sin(i / 9 * TAU) * 4, 3.1 + .5 * math.sin(i * 2.4)) for i in range(9)])
export('battle-maze-island')
scene = bpy.context.scene
for x, z, hx, hz, top in SOLID:
    print(f"      {{ x: {x:g}, z: {z:g}, hx: {hx:g}, hz: {hz:g}, top: {top:g}, base: 1 }},")

# ---------------------------------------------------------------------------
# Pictures, on request: with the two who fight, and stand-ins for the machines
# ---------------------------------------------------------------------------
if 'preview' in sys.argv:
    bpy.ops.import_scene.gltf(filepath=str(OUT / 'battle-maze-duel.glb'))
    root = bpy.data.objects.new('Duel', None)
    scene.collection.objects.link(root)
    for o in bpy.context.selected_objects:
        if not o.parent:
            o.parent = root
    root.location, root.scale, root.rotation_euler = point((AX, D + .04, AZ)), (SIZE,) * 3, (0, 0, math.radians(-42))
    scene.render.fps = 30
    scene.frame_set(48)
    for u, v, w, h in ((-5.2, 4.7, 1.1, 2.2), (-2.75, 4.7, .72, 1.24)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=point((CX + u, D + h / 2, CZ + v)))
        bpy.context.object.scale = (w, .8, h)
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.2, .05, (.75, .25, .5)
    scene.collection.objects.link(sun)
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.36, .55, .85, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .75
    cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1100, 760
    scene.cycles.samples, scene.cycles.use_denoising = 40, True
    scene.view_settings.view_transform = 'Standard'
    views = {'battle-maze-island': ((-15, 9.5, -13.5), (0, .2, 0), 42), 'battle-maze-close': ((-5.6, 3.6, -4.2), (1.6, .7, 1.8), 30), 'battle-maze-below': ((-15, -3.5, -9), (0, -2.0, 0), 34)}
    for name, (eye, look, lens) in views.items():
        cam.location = point((CX + eye[0], D + eye[1], CZ + eye[2]))
        to = Vector(point((CX + look[0], D + look[1], CZ + look[2]))) - cam.location
        cam.rotation_euler, cam.data.lens = to.to_track_quat('-Z', 'Y').to_euler(), lens
        scene.render.filepath = str((OUT / 'previews' if name.endswith('island') else Path(bpy.app.tempdir).parent) / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('PREVIEW', scene.render.filepath)
