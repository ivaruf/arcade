"""The main island, the three portals and bridges that lead off it, and the landing at the far end of each with the portal
home.

Run with Blender --background --python assets/3d/source/gateways.py -- island|main|action|calm|archive [preview]
Writes main-island.glb, portals.glb, landing-action.glb, landing-calm.glb or landing-archive.glb.

WHAT THEY ARE MEANT TO LOOK LIKE
  Every portal is a taste of where it goes. Action is a machine: riveted iron, two brass gears, pipes with fire
  in them, warning stripes. Calm and puzzles is an old garden gate: mossy stone under a tree in blossom, paper
  lanterns. The archive is a doorway made of bookshelves. The portal home is the main island's own teal and brass with
  cloud round its feet. The bridge and the landing behind each carry on in the same hand, so you know where you are
  walking long before you are there.

COORDINATES. In step with GATES, SEAM, BRIDGE and LANDING in js/room.js: a gate has a place and the way you walk
through it, and inside portal() z runs that way, x to the side and y up. Every deck is at exactly y = 0 and every
landing round (0, 0, 0). The opening is 1.7 m wide and 1.95 m high; js/gates.js hangs the name board and the light in
it. "Cloud bank" is faded by js/gates.js; nothing else moves, because the owner wanted the portals calm.
Everything solid on a landing has a blocker in room.js, printed at the end of a build.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import facets  # noqa: E402
from facets import *  # noqa: E402,F403

WHICH = sys.argv[sys.argv.index('--') + 1]
rng.seed({'main': 7, 'island': 3, 'action': 11, 'calm': 23, 'archive': 31}[WHICH])

HALF, RISE = .85, 1.1
START, END, WIDE = .4, 8.3, .85
LANDING = 5.6
ISLAND = 7.6
MAIN = {'action': (3.96, -5.65, 145), 'calm': (-3.96, -5.65, 215), 'archive': (-6.48, 2.36, 290)}
HEADING = {'action': 202, 'calm': -21, 'archive': 67, 'island': 0}

L = linear
IRONS = [L(h) for h in ('#41464f', '#4a505a', '#393d45', '#525862')]
YELLOW, BLACK = L('#f2b02c'), L('#22242a')
RED, RUBY = L('#a8322c'), L('#7d2322')
OLD = [L(h) for h in ('#8d8a7e', '#9a968a', '#7f7d73', '#a5a194')]
WOODS = [L(h) for h in ('#5b3a26', '#66432c', '#4f3221', '#704a31')]
PLANK = [L(h) for h in ('#a87c52', '#b4875b', '#9a7049', '#bd9164')]
BOOKS = [L(h) for h in ('#8c2f2b', '#2f5d6b', '#3f6b3e', '#b98a3a', '#5a3a6e', '#c9b892', '#27405e', '#9c5a2c')]
GRASS = [L(h) for h in ('#6fa348', '#7db052', '#62963f', '#89ba5c')]
BLOSSOM = [L(h) for h in ('#f4a9c4', '#f8c3d6', '#ee8fb2', '#fbdbe6')]
ENAMEL = [L(h) for h in ('#235a5e', '#2a666a', '#1f5155')]
SHEET = [L(h) for h in ('#b9b4a6', '#aea999', '#c3beb1')]
BARK = [L(h) for h in ('#6b4a3a', '#5e4033', '#775545')]
WATER = L('#5fb7c4')
GLOW.update(lantern=('#ffd08a', 1.3), mint=('#4df0d2', 1.5))
for k in ('lantern', 'mint'):
    bag[k] = ([], [], [])

SOLID = []


def solid(x, z, hx, hz, top):
    SOLID.append((round(x, 2), round(z, 2), round(hx, 2), round(hz, 2), round(top, 2)))


# ---------------------------------------------------------------------------
# Pieces
# ---------------------------------------------------------------------------
def sweep(at, r, half, deep, cols, kind='stone', n=14, legs=4, foot=0.0, cut=.03, gap=0.0, mid=0.0):
    """Up one side, over and down: a band `half` either side of radius r, `deep` either side of the opening's plane."""
    P = [(-r, foot + (RISE - foot) * i / legs, -1, 0) for i in range(legs)]
    P += [(-math.cos(i / n * math.pi) * r, RISE + math.sin(i / n * math.pi) * r, -math.cos(i / n * math.pi), math.sin(i / n * math.pi)) for i in range(n + 1)]
    P += [(r, foot + (RISE - foot) * i / legs, 1, 0) for i in reversed(range(legs))]
    sec = [(-half, -deep + cut), (-half + cut, -deep), (half - cut, -deep), (half, -deep + cut), (half, deep - cut), (half - cut, deep), (-half + cut, deep), (-half, deep - cut)]
    for i, (a, b) in enumerate(zip(P, P[1:])):
        d = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized() * gap
        ring = lambda q, s: [(q[0] + q[2] * u + d.x * s, q[1] + q[3] * u + d.y * s, mid + w) for u, w in sec]
        loft([ring(a, 1), ring(b, -1)], tone(cols[i % len(cols)], .07), kind, at, (bool(gap) or i == 0, bool(gap) or i == len(P) - 2))


def ball(at, x, y, z, r, col, kind='metal', n=8):
    turned(n, [(y - r, r * .1), (y - r * .7, r * .72), (y, r), (y + r * .7, r * .72), (y + r, r * .1)], col, kind, lambda p: at((p[0] + x, p[1], p[2] + z)))


def tube(at, P, r, col, kind='metal', n=7):
    for a, b in zip(P, P[1:]):
        rod(at(a), at(b), r, col, kind, n)
    for p in P[1:-1]:
        ball(at, *p, r * 1.02, col, kind, n)


def disc(at, x, y, z0, z1, r, col, kind='metal', n=16, r1=None):
    """A round plate standing up, seen along z."""
    ring = lambda q, z: [(x + math.sin(i / n * TAU) * q, y + math.cos(i / n * TAU) * q, z) for i in range(n)]
    loft([ring(r, z0), ring(r1 or r, z1)], col, kind, at)


def gear(spin, x, y, z, r, teeth, col=None):
    """A brass wheel in the plane of the opening."""
    col = col or BRASS
    d = .07 + r * .08
    # A rim, a sunk web, spokes and a boss, the same from both sides.
    ring = lambda q, w, m=20: [(x + math.sin(i / m * TAU) * q, y + math.cos(i / m * TAU) * q, z + w) for i in range(m)]
    loft([ring(r * .7, -d), ring(r * .9, -d), ring(r * .9, d), ring(r * .7, d)], col, 'metal', spin, (False, False))
    for s in (-1, 1):
        face([spin(p) for p in ring(r * .72, s * d * .35)], spin((x, y, z)), BRASS_DK, 'metal')
        m, A, B = 20, ring(r * .7, s * d), ring(r * .7, s * d * .35)
        for i in range(m):
            j = (i + 1) % m
            a = (i + .5) / m * TAU
            face([spin(q) for q in (A[i], A[j], B[j], B[i])], spin((x + math.sin(a) * r, y + math.cos(a) * r, z + s * d * .7)), tone(BRASS_DK, .1), 'metal')
        P, Q = ring(r * .7, s * d), ring(r * .9, s * d)
        for i in range(m):
            j = (i + 1) % m
            face([spin(q) for q in (P[i], P[j], Q[j], Q[i])], spin((x, y, z)), tone(BRASS_HI, .08), 'metal')
    for i in range(teeth):
        a = i / teeth * TAU
        t = lambda p, a=a: spin((x + p[0] * math.cos(a) + p[1] * math.sin(a), y - p[0] * math.sin(a) + p[1] * math.cos(a), z + p[2]))
        w = r * .62 * math.pi / teeth
        loft([[(-w, r * .88, -d * .9), (w, r * .88, -d * .9), (w, r * .88, d * .9), (-w, r * .88, d * .9)], [(-w * .62, r * 1.08, -d * .7), (w * .62, r * 1.08, -d * .7), (w * .62, r * 1.08, d * .7), (-w * .62, r * 1.08, d * .7)]], tone(col, .08), 'metal', t)
    for i in range(3):
        a = i / 3 * math.pi
        t = lambda p, a=a: spin((x + p[0] * math.cos(a) + p[1] * math.sin(a), y - p[0] * math.sin(a) + p[1] * math.cos(a), z + p[2]))
        box(0, 0, 0, r * .17, r * 1.44, d * 1.5, tone(col, .06), 'metal', t, .015)
    disc(spin, x, y, z - d * 1.25, z + d * 1.25, r * .24, BRASS_HI, n=10)
    disc(spin, x, y, z - d * 1.5, z + d * 1.5, r * .1, IRON, n=8)


def fire(at, x, y, z, s=1.0):
    for r, h, kind in ((.16, .32, 'ember'), (.105, .48, 'flame')):
        for k in range(3):
            a = k / 3 * TAU + rng.uniform(0, 1)
            turned(5, [(0, r * .5), (h * .3, r), (h * .65, r * .55), (h * (1 + .15 * k), .004)], (1, 1, 1), kind, At(*at((x + math.sin(a) * .05 * s, y, z + math.cos(a) * .05 * s)), a, s, rng.uniform(-.14, .14)))


def lantern(at, x, y, z, s=1.0):
    """A paper lantern on its hook."""
    o = lambda p: at((x + p[0] * s, y + p[1] * s, z + p[2] * s))
    turned(8, [(-.17, .08), (-.1, .14), (0, .165), (.1, .14), (.17, .08)], (1, 1, 1), 'lantern', o)
    for h, r in ((-.19, .085), (.19, .085)):
        turned(8, [(h - .02, r), (h + .02, r)], WOOD_DK, 'cloth', o)
    for k in range(4):
        a = k / 4 * TAU
        for p, q in (((.08, -.17), (.172, 0)), ((.172, 0), (.08, .17))):
            rod(o((math.sin(a) * p[0], p[1], math.cos(a) * p[0])), o((math.sin(a) * q[0], q[1], math.cos(a) * q[0])), .008 * s, WOOD_DK, 'cloth', 4)
    rod(o((0, .2, 0)), o((0, .34, 0)), .008, IRON, 'metal', 4)
    turned(5, [(-.32, .012), (-.21, .03)], RED, 'cloth', o)


def books(at, x0, x1, y, z, h=.26, lean=True):
    """A shelf's worth, their backs toward +z of `at`."""
    x = x0
    while x < x1 - .05:
        w, k = rng.uniform(.035, .075), rng.uniform(.72, 1) * h
        if rng.random() < .07:  # a gap, or a few lying down
            for i in range(rng.choice((0, 2, 3))):
                box(x + .09, y + .02 + i * .042, z - .06, .17, .038, .12, tone(rng.choice(BOOKS), .15), 'cloth', at, .006)
            x += .19
            continue
        w = min(w, x1 - x)
        col = tone(rng.choice(BOOKS), .18)
        box(x + w / 2, y + k / 2, z - .07, w - .004, k, .14, col, 'cloth', at, .008)
        if w > .05:
            face([at(p) for p in ((x + .006, y + k * .72, z + .002), (x + w - .006, y + k * .72, z + .002), (x + w - .006, y + k * .8, z + .002), (x + .006, y + k * .8, z + .002))], at((x, y, z - 1)), GOLD, 'metal')
        x += w


def shelf(at, x, w, h, rows, deep=.34, both=True):
    """A bookcase standing at x, `rows` high, with a plinth and a cornice."""
    box(x, .07, 0, w + .1, .14, deep + .1, WOODS[2], 'cloth', at, .02)
    for s in (-1, 1):
        box(x + s * (w / 2 - .03), h / 2, 0, .06, h, deep, tone(WOODS[1], .05), 'cloth', at, .012)
    if both:
        box(x, h / 2, 0, w - .1, h - .1, .03, WOODS[2], 'cloth', at, .004)
    else:
        box(x, h / 2, -deep / 2 + .02, w, h, .04, WOODS[2], 'cloth', at, .004)
    pitch = (h - .16) / rows
    for i in range(rows + 1):
        box(x, .15 + i * pitch, 0, w - .04, .035, deep - .01, tone(WOODS[0], .06), 'cloth', at, .008)
    for i in range(rows):
        for s in ((1, -1) if both else (1,)):
            side = lambda p, s=s: at((x + (p[0] - 0) * s, p[1], p[2] * s))
            books(side, -w / 2 + .07, w / 2 - .07, .17 + i * pitch, deep / 2 - .03, pitch - .06)
    box(x, h + .04, 0, w + .12, .1, deep + .12, WOODS[3], 'cloth', at, .03)
    box(x, h + .1, 0, w + .06, .03, deep + .06, BRASS, 'metal', at, .01)


def tree(x, z, h, lean, spread, thick=.13, n=150, base=0.0, limbs=9):
    """A cherry in flower, leaning toward `lean` (x, z)."""
    P = [(x, base, z)]
    for i in range(1, 6):
        t = i / 5
        P.append((x + lean[0] * t * t + rng.uniform(-.06, .06), base + h * t, z + lean[1] * t * t + rng.uniform(-.06, .06)))
    for i, (a, b) in enumerate(zip(P, P[1:])):
        rod(a, b, thick * (1 - i * .15), tone(BARK[i % 3], .08), 'stone', 7, thick * (1 - (i + 1) * .15))
    for k in range(5):
        a = k / 5 * TAU + rng.uniform(-.3, .3)
        rod((x + math.sin(a) * thick * 2, base - .02, z + math.cos(a) * thick * 2), (x, base + .24, z), thick * .4, BARK[1], 'stone', 5, thick * .6)
    tips = []
    for k in range(limbs):
        o = P[rng.choice((3, 4, 4, 5, 5))]
        a, r = k / limbs * TAU + rng.uniform(-.25, .25), rng.uniform(.55, 1) * spread
        tip = (o[0] + math.sin(a) * r, o[1] + rng.uniform(.1, .5), o[2] + math.cos(a) * r)
        half = tuple((p + q) / 2 + (.08 if i == 1 else 0) for i, (p, q) in enumerate(zip(o, tip)))
        rod(o, half, .045, BARK[1], 'stone', 5, .035)
        rod(half, tip, .035, BARK[0], 'stone', 5, .012)
        tips += [tip, half]
    tips.append(P[-1])
    for t in tips:  # a soft mass behind the flowers, so the crown is full from afar
        s = rng.uniform(.2, .34) * spread * .75
        turned(6, [(-s * .6, s * .3), (-s * .2, s), (s * .35, s * .8), (s * .7, s * .15)], tone(rng.choice(BLOSSOM), .08), 'cloth', At(t[0], t[1] + .03, t[2], rng.uniform(0, 1), 1, rng.uniform(-.3, .3)))
    for _ in range(n):
        t = rng.choice(tips)
        d = Vector((rng.gauss(0, 1), rng.gauss(.25, 1), rng.gauss(0, 1))).normalized()
        q = Vector(t) + d * rng.uniform(.24, .34) * spread * .75
        flower(*q, rng.uniform(.06, .1), rng.choice(BLOSSOM), d)
    return P[-1]


# ---------------------------------------------------------------------------
# The portals. z runs through the opening; both faces are seen.
# ---------------------------------------------------------------------------
def faces_of(at):
    """The same thing on the front and on the back."""
    return (at, lambda p: at((-p[0], p[1], -p[2])))


def step(at, cols, kind='stone'):
    """The slab the portal stands on; it takes the seam between a deck's edge and the bridge."""
    box(0, -.09, .32, 2.3, .12, 1.66, tone(cols[0], .06), kind, at, .02)  # so no sky shows between them
    for i, x in enumerate((-.88, -.3, .3, .88)):
        box(x, -.05, .32, .57, .17, 1.72, tone(cols[i % len(cols)], .06), kind, at, .025)


def portal_action(at):
    step(at, IRONS, 'metal')
    sweep(at, 1.03, .15, .2, IRONS, 'metal', cut=.04)
    for z in (-.2, .2):
        sweep(at, .89, .035, .05, [BRASS], 'metal', cut=.012, mid=z)
        sweep(at, 1.19, .035, .05, [BRASS_DK], 'metal', cut=.012, mid=z)
    for f in faces_of(at):
        for i in range(27):  # rivets
            s = i / 26 * (2 * RISE + math.pi * 1.03)
            if s < RISE:
                x, y = -1.03, s
            elif s > RISE + math.pi * 1.03:
                x, y = 1.03, 2 * RISE + math.pi * 1.03 - s
            else:
                a = (s - RISE) / 1.03
                x, y = -math.cos(a) * 1.03, RISE + math.sin(a) * 1.03
            if y > .72:
                disc(f, x, y, .19, .235, .036, BRASS_HI, n=6, r1=.018)
        for s in (-1, 1):  # warning stripes round the feet
            for i in range(5):
                y = .06 + i * .125
                quad = [(s * 1.03 - .148, y), (s * 1.03 + .148, y + .1), (s * 1.03 + .148, y + .225), (s * 1.03 - .148, y + .125)]
                face([f((x, min(q, .68), .206)) for x, q in quad], f((0, .4, 0)), YELLOW if i % 2 == 0 else BLACK, 'metal')
    for s in (-1, 1):
        box(s * 1.05, .1, 0, .54, .2, .66, IRONS[0], 'metal', at, .04)
        box(s * 1.05, .7, 0, .4, .07, .5, BRASS, 'metal', at, .02)
        # the pipe up the outside, and the fire it feeds
        x = s * 1.5
        tube(at, [(s * 1.2, .34, 0), (x, .34, 0), (x, 1.72, 0)], .075, tone(L('#8a4b32'), .05))
        for y in (.62, 1.1, 1.6):
            turned(8, [(y - .035, .105), (y + .035, .105)], BRASS, 'metal', lambda p, x=x: at((p[0] + x, p[1], p[2])))
        turned(10, [(1.7, .08), (1.8, .2), (1.92, .24), (1.95, .21), (1.9, .15)], BRASS, 'metal', lambda p, x=x: at((p[0] + x, p[1], p[2])))
        fire(at, x, 1.88, 0, 1.0)
    for x, y, r, teeth in ((-1.02, 1.93, .37, 12), (-.5, 2.27, .2, 7)):
        rod(at((x, y, -.3)), at((x, y, .3)), .035, IRON, n=8)
        for z in (-.27, .27):
            gear(at, x, y, z, r, teeth)
    box(0, 2.14, 0, .5, .3, .4, IRONS[1], 'metal', at, .05)


def portal_calm(at):
    step(at, OLD)
    sweep(at, 1.04, .185, .25, OLD, 'stone', n=11, legs=3, cut=.045, gap=.008)
    for s in (-1, 1):
        for i, (w, h, y) in enumerate(((.58, .2, .1), (.5, .14, .27))):
            box(s * 1.05, y, 0, w, h, w + .12, tone(OLD[i], .08), 'stone', at, .04)
    for i in range(15):  # moss along the top
        a = (i + .5) / 15 * math.pi
        for _ in range(5):
            r, z = 1.235, rng.uniform(-.2, .2)
            b = a + rng.uniform(-.1, .1)
            leaf(*at((-math.cos(b) * r, RISE + math.sin(b) * r, z)), rng.uniform(.07, .13))
    out = [at((0, 0, z))for z in (0, 1)]
    way = (out[1][0] - out[0][0], out[1][2] - out[0][2])
    for sgn in (-1, 1):
        for x, y, drop in ((-1.12, 1.75, .8), (.9, 1.95, .65), (1.2, 1.4, .75)):
            p = at((x, y, sgn * .26))
            ivy(p[0], p[1], p[2], (way[0] * sgn, way[1] * sgn), drop)
    for s in (-1, 1):
        rod(at((s * 1.2, 1.62, 0)), at((s * 1.58, 1.7, 0)), .025, IRON)
        lantern(at, s * 1.56, 1.36, 0, 1.0)
    # the tree behind its shoulder, reaching over
    foot, reach = at((1.8, 0, .42)), at((1.62, 0, .5))
    tree(foot[0], foot[2], 2.35, (reach[0] - foot[0], reach[2] - foot[2]), .92, .13, 330, limbs=15)


def portal_archive(at):
    step(at, WOODS, 'cloth')
    sweep(at, .96, .1, .17, WOODS, 'cloth', n=12, cut=.03)
    for z in (-.17, .17):
        sweep(at, .885, .025, .025, [BRASS_HI], 'metal', cut=.008, mid=z)
        sweep(at, 1.05, .022, .025, [BRASS], 'metal', cut=.008, mid=z)
    for s in (-1, 1):
        shelf(at, s * 1.36, .62, 2.0, 5)
        # the corner between the arch and the shelf, a carved bracket
        P = [(s * (1.03 + .0), 1.2)] + [(s * math.cos(a) * 1.04, RISE + math.sin(a) * 1.04) for a in (.2, .4, .6, .8, .95)] + [(s * 1.06, 1.99)]
        loft([[(x, y, -.1) for x, y in P], [(x, y, .1) for x, y in P]], WOODS[3], 'cloth', at)
        for z in (-.12, .12):
            disc(at, s * .93, 1.8, z - .02, z + .02, .06, BRASS_HI, n=8)
        for z in (-.24, .24):  # a lamp on each front
            tube(at, [(s * 1.06, 1.42, z * .7), (s * 1.06, 1.42, z * 1.35), (s * 1.06, 1.5, z * 1.35)], .018, BRASS_HI, n=5)
            turned(8, [(1.5, .05), (1.56, .085), (1.66, .08), (1.72, .04)], (1, 1, 1), 'lantern', lambda p, z=z: at((p[0] + s * 1.06, p[1], p[2] + z * 1.35)))
            turned(8, [(1.71, .06), (1.76, .02)], BRASS, 'metal', lambda p, z=z: at((p[0] + s * 1.06, p[1], p[2] + z * 1.35)))
    box(0, 2.14, 0, .42, .24, .38, WOODS[3], 'cloth', at, .05)


def portal_home(at):
    step(at, ENAMEL, 'metal')
    sweep(at, 1.02, .135, .19, ENAMEL, 'metal', n=16, cut=.05)
    for z in (-.19, .19):
        sweep(at, .885, .032, .035, [BRASS_HI], 'metal', n=16, cut=.01, mid=z)
        sweep(at, 1.155, .032, .035, [BRASS], 'metal', n=16, cut=.01, mid=z)
        sweep(at, 1.02, .022, .012, [(1, 1, 1)], 'mint', n=16, cut=.004, foot=.35, mid=z * 1.02)
    for s in (-1, 1):
        o = lambda p, s=s: at((p[0] + s * 1.02, p[1], p[2]))
        turned(12, [(0, .34), (.12, .32), (.18, .22), (.28, .2)], BRASS, 'metal', o)
        turned(12, [(1.04, .2), (1.1, .235), (1.16, .2)], BRASS, 'metal', o)
        # a lamp each side
        l = lambda p, s=s: at((p[0] + s * 1.5, p[1], p[2]))
        turned(8, [(0, .13), (.06, .12), (.1, .05), (.95, .035)], ENAMEL[0], 'metal', l)
        turned(8, [(.95, .09), (.99, .1)], BRASS, 'metal', l)
        ball(l, 0, 1.1, 0, .12, (1, 1, 1), 'mint', 10)
        turned(8, [(1.2, .07), (1.25, .02)], BRASS, 'metal', l)
    box(0, 2.14, 0, .4, .22, .4, BRASS, 'metal', at, .06)


# ---------------------------------------------------------------------------
# The bridges, from START to END along z
# ---------------------------------------------------------------------------
def bridge(at, theme):
    for s in (-1, 1):  # what carries it
        box(s * .62, -.21, (START + END) / 2 + .3, .13, .2, END - START - .6, {'action': IRONS[2], 'calm': BARK[1], 'archive': WOODS[2]}[theme], 'metal' if theme == 'action' else 'cloth', at, .02)
    z, i = 1.2, 0
    while z < END:
        if theme == 'action':
            d = .6
            box(0, -.045, z + d / 2, 1.5, .09, d - .02, tone(IRONS[i % 4], .08), 'metal', at, .015)
            for k in range(4):  # tread
                box(-.45 + k * .3, .003, z + d / 2, .2, .012, .035, STEEL, 'metal', at, .004)
            for s in (-1, 1):
                for k in range(2):
                    box(s * .85, -.04, z + d * (.25 + k * .5), .19, .1, d / 2 - .012, YELLOW if k else BLACK, 'metal', at, .015)
        else:
            d = .27 if theme == 'calm' else .3
            wob = rng.uniform(-.035, .035) if theme == 'calm' else 0
            box(wob, -.045, z + d / 2, 1.88 + (rng.uniform(-.07, .07) if wob else 0), .09, d - .022, tone(rng.choice(PLANK if theme == 'calm' else WOODS), .1), 'cloth', at, .018)
        z += d
        i += 1
    if theme == 'archive':  # the runner
        for w, y, col in ((.62, .012, GOLD), (.56, .018, RED), (.44, .021, GOLD), (.42, .024, RUBY)):
            face([at(p) for p in ((-w, y, 1.1), (w, y, 1.1), (w, y, END), (-w, y, END))], at((0, -1, 4)), col, 'cloth')
    tops = []
    for k in range(6):
        z = 1.25 + k * 1.38
        for s in (-1, 1):
            o = lambda p, s=s, z=z: at((p[0] + s * .98, p[1], p[2] + z))
            if theme == 'action':
                turned(8, [(-.12, .055), (.72, .045)], IRONS[1], 'metal', o)
                turned(8, [(.0, .1), (.05, .1), (.08, .06)], BRASS, 'metal', o)
                turned(8, [(.7, .06), (.78, .075), (.84, .05)], (1, 1, 1) if k % 2 else BRASS, 'ember' if k % 2 else 'metal', o)
            elif theme == 'calm':
                turned(7, [(-.14, .06), (.3, .052), (.78, .05), (.83, .02)], tone(BARK[k % 3], .08), 'stone', o)
                if k % 2 == (s > 0):
                    rod(o((0, .74, 0)), o((s * .26, .8, 0)), .016, IRON, n=5)
                    lantern(o, s * .25, .53, 0, .72)
                else:
                    p = o((s * .06, -.02, .1))
                    bush(p[0], p[1], p[2], .7)
            else:
                turned(10, [(-.1, .1), (.04, .1), (.07, .045), (.3, .035), (.36, .055), (.42, .035), (.72, .035), (.76, .06)], BRASS, 'metal', o)
                ball(o, 0, .83, 0, .065, BRASS_HI)
        tops.append(z)
    for a, b in zip(tops, tops[1:]):
        for s in (-1, 1):
            for h, sag in (((.66, 0), (.36, 0)) if theme == 'action' else ((.7, .16), (.4, .12)) if theme == 'calm' else ((.68, .2),)):
                n = 1 if theme == 'action' else 6
                P = [(s * .98, h - sag * 4 * (t / n) * (1 - t / n), a + (b - a) * t / n) for t in range(n + 1)]
                for p, q in zip(P, P[1:]):
                    rod(at(p), at(q), .024 if theme == 'action' else .02 if theme == 'calm' else .034, {'action': STEEL, 'calm': L('#cbb083'), 'archive': RUBY}[theme], 'metal' if theme == 'action' else 'cloth', 6)
                if theme == 'calm' and h > .5 and rng.random() < .7:
                    t = rng.randint(1, n - 1)
                    for _ in range(4):
                        p = at(P[t])
                        leaf(p[0], p[1], p[2], .13, (0, -.5, 0))
                    flower(*at((P[t][0], P[t][1] + .03, P[t][2])), .07, rng.choice(FLOWERS), (0, 1, 0))


def bank(name, at):
    """The cloud the bridge runs into: open in the middle, closed at the end."""
    puffs = [(-1.9, 5.4, 1.2, -.2), (1.9, 5.6, 1.25, -.1), (-1.7, 6.9, 1.4, .9), (1.8, 7.0, 1.35, 1.1), (0, 6.6, 1.2, -1.2), (-.9, 8.4, 1.6, 1.5), (.9, 8.5, 1.7, .5), (0, 8.8, 1.8, 2.4), (-2.3, 8.2, 1.5, .1), (2.3, 8.3, 1.5, .2), (0, 9.4, 2.0, .6), (-1.6, 9.5, 1.5, 2.2), (1.7, 9.4, 1.4, 2.0)]
    P = [(at((x, y, z)), r) for x, z, r, y in puffs]
    c = tuple(sum(p[0][k] for p in P) / len(P) for k in range(3))
    cloud(name, c[0], c[1], c[2], [(p[0] - c[0], p[2] - c[2], r * 1.15, p[1] - c[1]) for p, r in P], 1, .34)


PORTAL = {'action': portal_action, 'calm': portal_calm, 'archive': portal_archive}


# ---------------------------------------------------------------------------
# The landings
# ---------------------------------------------------------------------------
def rings(spec, y=0.0, kind='stone', lift=0.0):
    """Paving in rings: (inner, outer, pieces, colours, turn)."""
    for r0, r1, n, cols, turn in spec:
        for i in range(n):
            a, b = (i + turn) / n * TAU, (i + 1 + turn) / n * TAU
            g = .012
            m = max(1, round((b - a) * r1 / .8))
            arc = lambda r, u, v: [(math.sin(u + (v - u) * t / m) * r, math.cos(u + (v - u) * t / m) * r) for t in range(m + 1)]
            ga, gb = g / max(r0, .3), g / r1
            P = arc(r1 - g, a + gb, b - gb) + (arc(r0 + g, a + ga, b - ga)[::-1] if r0 > .02 else [(0, 0)])
            col = tone(cols[i % len(cols)] if isinstance(cols, list) and len(cols) < 3 else rng.choice(cols), .08)
            face([(x, y + lift, z) for x, z in P], (0, y - 5, 0), col, kind)


def underneath(soil, rock, name, size=1.0):
    n = round(28 * size)
    prof = [(-.02, LANDING), (-.32, LANDING + .08), (-.55, LANDING - .1), (-1.0, 5.0), (-1.7, 4.0), (-2.5, 3.1), (-3.4, 1.9), (-4.3, .9), (-4.9, .1)]
    prof = [(y, r * size) for y, r in prof]
    R = []
    for k, (y, r) in enumerate(prof):
        j = k > 2
        R.append([(math.sin(i / n * TAU) * r * (1 + rng.uniform(-.1, .1) * j), y + rng.uniform(-.14, .14) * j, math.cos(i / n * TAU) * r * (1 + rng.uniform(-.1, .1) * j)) for i in range(n)])
    for k, (A, B) in enumerate(zip(R, R[1:])):
        for i in range(n):
            j = (i + 1) % n
            for tri in ((A[i], A[j], B[j]), (A[i], B[j], B[i])):
                face(list(tri), (0, prof[k][0] + (.5 if k > 1 else -.3), 0), tone(rng.choice(soil if k < 3 else rock), .1))
    for _ in range(12):
        a, r, s = rng.uniform(0, TAU), rng.uniform(1.6, 4.2), rng.uniform(.3, .6)
        y = -1.2 - (4.6 - r) * .6
        r *= size
        turned(5, [(y + .5, s), (y - s * .9, s * .6), (y - s * rng.uniform(2.2, 3.2), .02)], tone(rng.choice(rock), .1), at=At(math.sin(a) * r, 0, math.cos(a) * r, a), caps=(False, False))
    face([(math.sin(i / n * TAU) * (LANDING * size - .05), -.03, math.cos(i / n * TAU) * (LANDING * size - .05)) for i in range(n)], (0, -1, 0), tone(soil[0], 0))
    return lambda: cloud(name, 0, -4.7, 0, [(math.cos(i / 8 * TAU) * 3.2 * size, math.sin(i / 8 * TAU) * 3.2 * size, (2.5 + .45 * math.sin(i * 2.4)) * size) for i in range(8)])


def around(degrees, r):
    """A place on the deck, seen from the middle: 0 is the way you come in facing, 180 the portal home."""
    a = math.radians(HEADING[WHICH] + degrees)
    return math.sin(a) * r, math.cos(a) * r, a


def landing_action():
    rings([(0, .5, 8, [BRASS], 0), (.5, 1.25, 10, IRONS, .5), (1.62, 2.5, 14, IRONS, 0), (2.5, 3.6, 18, IRONS, .5), (3.6, 4.6, 22, IRONS, 0), (4.6, 5.2, 26, [IRONS[3], IRONS[1]], .5)], kind='metal')
    rings([(1.25, 1.62, 24, [BRASS_HI, BRASS_DK], 0)], kind='metal', lift=.002)
    rings([(5.2, 5.6, 44, [YELLOW, BLACK], 0)], kind='metal')
    for i in range(16):  # teeth of the wheel set into the floor
        a = i / 16 * TAU
        o = At(math.sin(a) * 1.72, 0, math.cos(a) * 1.72, a)
        face([o(p) for p in ((-.15, .004, -.13), (.15, .004, -.13), (.1, .004, .13), (-.1, .004, .13))], (0, -5, 0), BRASS, 'metal')
    for i in range(6):  # spokes
        a = i / 6 * TAU
        o = At(math.sin(a) * .86, 0, math.cos(a) * .86, a)
        box(0, .001, 0, .16, .012, .8, BRASS, 'metal', o, .004)
    for i in range(22):  # studs round the rim
        a = (i + .5) / 22 * TAU
        if math.cos(a - math.radians(HEADING['action'] + 180)) > .96:
            continue  # the portal's threshold
        turned(6, [(0, .05), (.03, .045), (.05, .02)], STEEL, 'metal', At(math.sin(a) * 5.02, 0, math.cos(a) * 5.02))
    # the boiler, its gauges and its stack
    x, z, a = around(128, 4.25)
    o = At(x, 0, z, a + math.pi)
    turned(14, [(0, .82), (.16, .82), (.2, .7), (1.5, .7), (1.75, .55), (1.88, .22)], L('#8f3f2e'), 'metal', o)
    for y in (.3, .85, 1.42):
        turned(14, [(y - .045, .73), (y + .045, .73)], BRASS, 'metal', o)
    turned(10, [(1.8, .2), (2.7, .17), (2.72, .25), (2.86, .25)], IRONS[0], 'metal', o)
    fire(o, 0, 2.8, 0, 1.1)
    disc(o, 0, 1.14, .62, .76, .2, BRASS_HI)
    disc(o, 0, 1.14, .75, .768, .165, BONE, 'cloth')
    box(.04, 1.18, .775, .018, .17, .008, RED, 'cloth', o, .002)
    for s in (-.34, .34):
        disc(o, s, .58, .6, .74, .11, BRASS)
        disc(o, s, .58, .735, .75, .08, (1, 1, 1), 'ember')
    tube(o, [(.66, 1.2, 0), (1.05, 1.2, 0), (1.05, .0, 0)], .07, L('#8a4b32'))
    tube(o, [(-.66, .5, 0), (-1.0, .5, 0), (-1.0, 0, 0)], .09, IRONS[3])
    solid(x, z, .85, .85, 2.0)
    # crates and barrels across from it
    x, z, a = around(-130, 4.35)
    for u, y, w, t in ((-.45, 0, .8, .1), (.45, 0, .72, -.25), (0, .8, .66, .4)):
        o = At(*At(x, 0, z, a)((u, y, 0)), a + t)
        box(0, w / 2, 0, w * .94, w * .94, w * .94, tone(WOOD, .1), 'cloth', o, .02)
        for sx in (-1, 1):
            for sz in (-1, 1):
                box(sx * w * .46, w / 2, sz * w * .46, w * .13, w, w * .13, IRONS[1], 'metal', o, .015)
        for y1 in (.06, .94):
            for sz in (-1, 1):
                box(0, w * y1, sz * w * .465, w * .8, w * .12, w * .1, tone(WOOD_DK, .1), 'cloth', o, .01)
                box(sz * w * .465, w * y1, 0, w * .1, w * .12, w * .8, tone(WOOD_DK, .1), 'cloth', o, .01)
        for f in faces_of(o):
            for s in (-1, 1):
                face([f((q[0] * w, q[1] * w, w * .474)) for q in ((-.3 * s, .14), (-.18 * s, .14), (.3 * s, .86), (.18 * s, .86))], f((0, w / 2, 0)), YELLOW, 'cloth')
    solid(x, z, .95, .75, 1.5)
    x, z, a = around(-95, 4.7)
    for u, v in ((0, 0), (.3, .58)):
        o = At(*At(x, 0, z, a)((v, 0, u - .2)), a)
        turned(12, [(0, .26), (.12, .3), (.42, .32), (.72, .3), (.84, .26)], tone(L('#3f6d7a'), .06), 'metal', o)
        for y in (.2, .64):
            turned(12, [(y - .03, .325), (y + .03, .325)], IRONS[2], 'metal', o)
        turned(12, [(.8, .22), (.81, .2)], IRONS[2], 'metal', o)
    solid(x, z, .6, .6, .9)
    # two wheels on a stand by the way out
    x, z, a = around(98, 4.75)
    o = At(x, 0, z, a + math.pi)
    box(0, .1, 0, 1.3, .2, .5, IRONS[0], 'metal', o, .04)
    for u, y, r in ((-.27, .86, .5), (.42, .62, .27)):
        for s in (-1, 1):
            rod(o((u - .12, .15, s * .19)), o((u, y, s * .19)), .035, IRONS[3])
            rod(o((u + .12, .15, s * .19)), o((u, y, s * .19)), .035, IRONS[3])
        rod(o((u, y, -.25)), o((u, y, .25)), .05, STEEL, n=8)
        gear(o, u, y, 0, r, 14 if r > .4 else 8)
    solid(x, z, .5, .7, 1.4)
    return underneath([IRONS[0], IRONS[2]], [L(h) for h in ('#5a4a45', '#66544d', '#4c3f3b', '#715d54')], 'Landing cloud')


def landing_calm():
    rings([(1.9, 3.0, 26, GRASS, 0), (3.0, 4.2, 34, GRASS, .5), (4.2, 5.25, 42, GRASS, 0)], kind='cloth')
    rings([(5.25, 5.6, 30, OLD, 0)])
    for i in range(30):  # the low rim
        a = (i + .5) / 30 * TAU
        if min(abs((math.degrees(a) - HEADING[WHICH] - 180 + 540) % 360 - 180), 999) < 14:
            continue
        o = At(math.sin(a) * 5.43, 0, math.cos(a) * 5.43, a)
        box(0, .05, 0, 1.08, .16, .3, tone(rng.choice(OLD), .1), at=o, cut=.045)
    # a flower of stone in the middle
    rings([(0, .42, 8, [L('#e9b45a')], 0), (1.55, 1.9, 20, OLD, 0)])
    for i in range(8):
        a = i / 8 * TAU
        o = At(0, 0, 0, a)
        P = [(0, .45), (.2, .66), (.33, 1.0), (.26, 1.32), (0, 1.52), (-.26, 1.32), (-.33, 1.0), (-.2, .66)]
        face([o((x, .001, z)) for x, z in P], (0, -5, 0), tone(BLOSSOM[i % 2 * 2], .04))
        q = At(0, 0, 0, a + TAU / 16)
        face([q((x, 0, z)) for x, z in ((0, .5), (.2, 1.0), (.27, 1.52), (-.27, 1.52), (-.2, 1.0))], (0, -5, 0), tone(L('#7f9c86'), .06))
    for k in range(5):  # stepping stones from the bridge
        x, z, a = around(180 + (-1) ** k * 3.2, 4.55 - k * .6)
        s = rng.uniform(.3, .38)
        turned(7, [(-.02, s), (.012, s * .96), (.02, s * .85)], tone(rng.choice(OLD), .1), at=At(x, 0, z, rng.uniform(0, 1)))
    # the pond
    px, pz, pa = around(118, 3.75)
    n = 18
    rim = lambda q: [(px + math.sin(i / n * TAU) * q * (1 + .16 * math.sin(i / n * TAU * 2 + 1)), pz + math.cos(i / n * TAU) * q) for i in range(n)]
    flat(rim(1.02), .006, L('#3f8a97'), 'metal')
    flat(rim(.72), .009, WATER, 'metal')
    for i, (x, z) in enumerate(rim(1.12)):
        s = rng.uniform(.13, .2)
        box(0, s * .35, 0, s * 2, s * 1.1, s * 1.6, tone(rng.choice(OLD), .12), at=At(x, 0, z, i / n * TAU + rng.uniform(-.3, .3)), cut=s * .3)
    for k in range(6):
        a, r = rng.uniform(0, TAU), rng.uniform(.2, .75)
        x, z, s = px + math.sin(a) * r, pz + math.cos(a) * r, rng.uniform(.1, .16)
        flat([(x + math.sin(i / 7 * TAU + a) * s, z + math.cos(i / 7 * TAU + a) * s) for i in range(7)], .018, tone(LEAF[1], .1), 'cloth')
        if k % 2 == 0:
            for up, s2 in ((.02, .13), (.05, .085)):
                flower(x, up, z, s2, rng.choice(BLOSSOM))
    solid(px, pz, .85, .85, .3)
    # trees either side of the way in, out of the way of the view
    for deg, r, h, n in ((-138, 4.3, 2.9, 260), (150, 4.75, 2.3, 190)):
        x, z, a = around(deg, r)
        tree(x, z, h, (-math.sin(a) * .7, -math.cos(a) * .7), 1.25 if h > 2.5 else 1.0, .19 if h > 2.5 else .14, n)
        solid(x, z, .28, .28, h)
        for _ in range(26):  # petals on the grass
            b, q = rng.uniform(0, TAU), rng.uniform(.3, 1.7)
            u, v = x + math.sin(b) * q, z + math.cos(b) * q
            if math.hypot(u, v) < 5.2:
                flat([(u, v), (u + .05, v + .02), (u + .07, v + .07), (u + .02, v + .05)], .012, rng.choice(BLOSSOM), 'cloth')
    # stone lanterns at the way out, one each side of the view
    for deg in (-78, 78):
        x, z, a = around(deg, 4.7)
        o = At(x, 0, z, a)
        turned(6, [(0, .3), (.1, .28), (.14, .13), (.62, .1), (.66, .24), (.74, .26)], tone(OLD[0], .05), at=o)
        turned(6, [(.74, .15), (.98, .15)], (1, 1, 1), 'lantern', o)
        for i in range(6):
            b = (i + .5) / 6 * TAU
            rod(o((math.sin(b) * .17, .74, math.cos(b) * .17)), o((math.sin(b) * .17, .99, math.cos(b) * .17)), .03, OLD[2], 'stone', 5)
        turned(6, [(.98, .36), (1.02, .37), (1.22, .1), (1.26, .06), (1.34, .07), (1.4, .01)], tone(OLD[1], .05), at=o)
        solid(x, z, .28, .28, 1.4)
    # a bench by the pond's far side
    x, z, a = around(-100, 4.2)
    o = At(x, 0, z, a + math.pi)
    for s in (-.55, .55):
        box(s, .17, 0, .16, .34, .42, tone(OLD[1], .06), at=o, cut=.03)
    box(0, .39, 0, 1.5, .1, .5, tone(OLD[3], .05), at=o, cut=.03)
    solid(x, z, .55, .75, .44)
    for _ in range(17):
        deg, r = rng.choice((rng.uniform(-172, -60), rng.uniform(60, 172), rng.uniform(-60, 60))), rng.uniform(4.75, 5.05)
        x, z, a = around(deg, r)
        bush(x, 0, z, rng.uniform(.7, 1.15))
    for _ in range(120):
        deg, r = rng.uniform(-165, 165), rng.uniform(2.1, 5.1)
        x, z, a = around(deg, r)
        if math.hypot(x - px, z - pz) < 1.35:
            continue
        for _ in range(3):
            leaf(x + rng.uniform(-.05, .05), -.01, z + rng.uniform(-.05, .05), rng.uniform(.08, .15), (rng.uniform(-.4, .4), 1, rng.uniform(-.4, .4)))
        if rng.random() < .3:
            flower(x, .1, z, .05, rng.choice(FLOWERS))
    return underneath([L('#6b8a44'), L('#5b7a3c'), L('#7a5f42')], ROCK, 'Landing cloud')


def landing_archive():
    rings([(2.35, 3.2, 30, WOODS, 0), (3.2, 4.1, 38, WOODS, .5), (4.1, 5.0, 46, WOODS, 0)], kind='cloth')
    rings([(5.0, 5.1, 40, [BRASS], 0)], kind='metal')
    rings([(5.1, 5.6, 34, [WOODS[2], WOODS[3]], 0)], kind='cloth')
    # the carpet
    rings([(0, .5, 10, [GOLD, RUBY], 0), (.5, 1.2, 16, [RED], 0), (1.2, 1.3, 24, [GOLD], 0), (1.3, 2.0, 20, [RUBY, L('#8a2a27')], 0), (2.0, 2.1, 30, [GOLD], 0), (2.1, 2.35, 36, [RED], 0)], kind='cloth', lift=.008)
    for i in range(10):
        a = i / 10 * TAU
        o = At(math.sin(a) * .86, 0, math.cos(a) * .86, a)
        face([o(p) for p in ((0, .012, -.2), (.12, .012, 0), (0, .012, .2), (-.12, .012, 0))], (0, -5, 0), GOLD, 'cloth')
    # shelves in an arc on either side of the way in
    for deg, h, rows in ((-158, 2.15, 6), (-132, 2.45, 7), (-106, 1.8, 5), (158, 2.15, 6), (132, 2.45, 7)):
        x, z, a = around(deg, 4.72)
        o = At(x, 0, z, a + math.pi)
        shelf(o, 0, 1.72 if abs(deg) < 150 else 1.35, h, rows, .4, False)
        k = 0 if abs(deg) > 150 else .12
        solid(x, z, .22 + abs(math.cos(a)) * (.62 + k), .22 + abs(math.sin(a)) * (.62 + k), h)
        if deg == -132:  # a ladder against the tall one
            for s in (-.2, .2):
                rod(o((.35 + s, 0, .75)), o((.35 + s, 2.3, .24)), .028, WOODS[3], 'cloth')
            for i in range(7):
                t = (i + 1) / 8
                rod(o((.13, 2.3 * t, .75 - .51 * t)), o((.57, 2.3 * t, .75 - .51 * t)), .02, WOODS[3], 'cloth', 5)
        if deg == 132:
            box(-.45, h + .2, 0, .34, .2, .24, BOOKS[1], 'cloth', o, .01)
            turned(8, [(h + .12, .1), (h + .2, .13), (h + .36, .08), (h + .42, .1)], L('#b0603a'), at=lambda p: o((p[0] + .4, p[1], p[2])))
            for _ in range(14):
                leaf(*o((.4 + rng.uniform(-.06, .06), h + .42, rng.uniform(-.06, .06))), rng.uniform(.16, .28))
    # two old machines under dust sheets
    for deg, r, h, t in ((104, 4.6, 1.75, .2), (80, 4.75, 1.6, -.25)):
        x, z, a = around(deg, r)
        o = At(x, 0, z, a + math.pi + t)
        n, R = 20, []
        for k, (y, w, d, f) in enumerate(((.02, .56, .52, .16), (.35, .5, .47, .1), (.8, .47, .46, .06), (1.02, .47, .44, .04), (h - .1, .44, .3, .02), (h, .38, .24, 0))):
            ring = []
            for i in range(n):
                b = i / n * TAU
                q = 1 / max(abs(math.sin(b)), abs(math.cos(b))) ** .82
                fold = 1 + f * math.sin(i * 2.5 + deg) * (1 if i % 2 else .3)
                ring.append((math.sin(b) * w * q * fold, y, math.cos(b) * d * q * fold - (.09 if y > 1.1 else 0)))
            R.append(ring)
        for A, B in zip(R, R[1:]):
            m = (0, (A[0][1] + B[0][1]) / 2, 0)
            for i in range(n):
                j = (i + 1) % n
                for tri in ((A[i], A[j], B[j]), (A[i], B[j], B[i])):
                    face([o(p) for p in tri], o(m), tone(rng.choice(SHEET), .05), 'cloth')
        face([o(p) for p in R[-1]], o((0, 0, 0)), SHEET[2], 'cloth')
        for s in (-1, 1):  # what shows underneath
            box(s * .3, .03, .5, .14, .06, .1, BLACK, 'metal', o, .01)
        solid(x, z, .58, .58, h)
    # the reading table with its lamp, and a globe
    x, z, a = around(-74, 4.35)
    o = At(x, 0, z, a + math.pi)
    turned(8, [(0, .3), (.06, .28), (.1, .08), (.62, .07), (.68, .2)], WOODS[2], 'cloth', o)
    turned(16, [(.68, .62), (.72, .66), (.76, .64)], WOODS[3], 'cloth', o)
    turned(16, [(.755, .52), (.764, .5)], L('#2f5a45'), 'cloth', o)
    lamp = lambda p: o((p[0] - .28, p[1], p[2] - .1))
    turned(8, [(.76, .11), (.8, .09), (.82, .02), (1.06, .02)], BRASS_HI, 'metal', lamp)
    turned(10, [(1.04, .2), (1.08, .19), (1.2, .1), (1.22, .04)], L('#2f7a5b'), 'metal', lamp)
    turned(8, [(1.02, .12), (1.05, .15)], (1, 1, 1), 'lantern', lamp)
    for s in (-1, 1):  # an open book
        face([o(p) for p in ((.16, .785, .02), (.16 + s * .17, .8, .02), (.16 + s * .17, .8, .27), (.16, .785, .27))], o((.16, 0, .1)), BONE, 'cloth')
        for k in range(4):
            q = .16 + s * .085
            face([o(p) for p in ((q - .055, .8, .06 + k * .045), (q + .055, .8, .06 + k * .045), (q + .055, .8, .07 + k * .045), (q - .055, .8, .07 + k * .045))], o((q, 0, .1)), BLACK, 'cloth')
    solid(x, z, .62, .62, 1.2)
    for deg, r, c in ((-60, 4.9, 5), (62, 4.9, 6), (118, 3.95, 4), (-118, 4.0, 3)):
        x, z, a = around(deg, r)
        y = .0
        for i in range(c):
            h = rng.uniform(.06, .1)
            o = At(x, 0, z, a + rng.uniform(-.6, .6))
            box(0, y + h / 2, 0, .4 - i * .02, h, .29 - i * .01, tone(rng.choice(BOOKS), .12), 'cloth', o, .01)
            box(.005, y + h / 2, 0, .394 - i * .02, h * .7, .296 - i * .01, BONE, 'cloth', o, .004)
            y += h
        solid(x, z, .2, .2, y)
    for i in range(22):  # a low brass rail round the edge, open at the bridge and ahead
        deg = -165 + i * 15
        if abs(deg) > 162 or abs(deg) < 58:
            continue
        x, z, a = around(deg, 5.42)
        turned(8, [(0, .07), (.03, .03), (.42, .025), (.45, .05), (.5, .02)], BRASS, 'metal', At(x, 0, z))
        if abs(deg + 15) <= 162 and not abs(deg + 15) < 58:
            u, v, _ = around(deg + 15, 5.42)
            for t in range(4):
                s0, s1 = t / 4, (t + 1) / 4
                sag = lambda s: .42 - .32 * s * (1 - s)
                rod((x + (u - x) * s0, sag(s0), z + (v - z) * s0), (x + (u - x) * s1, sag(s1), z + (v - z) * s1), .025, RUBY, 'cloth', 5)
    return underneath([WOODS[2], L('#5d4a3e')], [L(h) for h in ('#5a5568', '#676177', '#4d485a', '#736c82')], 'Landing cloud')


# ---------------------------------------------------------------------------
# The two shops, in step with FURNISH in room.js. z is the front, and the viewer's left is +x. js/customization.js puts the
# head on the dummy, js/pets.js the pets on their places, and both letter the sign.
# ---------------------------------------------------------------------------
VELVET = [L(h) for h in ('#a3323f', '#8f2a37', '#b43c48')]
CREAM = [L(h) for h in ('#f1e4c8', '#eadbbb')]
ROSE, PLUM = L('#d9725f'), L('#6d4a7c')


def strip(at, P, x0, x1, thick, col, kind='cloth'):
    """A sheet x0..x1 wide following P, points (y, z), with a little body so both sides show."""
    for (y0, z0), (y1, z1) in zip(P, P[1:]):
        d = math.hypot(y1 - y0, z1 - z0)
        y1, z1 = y1 + (y1 - y0) / d * .006, z1 + (z1 - z0) / d * .006  # lapped, so no line shows at the bend
        n = ((z1 - z0) / d * thick / 2, -(y1 - y0) / d * thick / 2)
        sec = lambda x: [(x, y0 + n[0], z0 + n[1]), (x, y1 + n[0], z1 + n[1]), (x, y1 - n[0], z1 - n[1]), (x, y0 - n[0], z0 - n[1])]
        loft([sec(x0), sec(x1)], col, kind, at)


def bulbs(at, P, r=.032, z=0.0):
    for x, y in P:
        disc(at, x, y, z, z + .02, r * 1.35, BRASS, n=8)
        turned(6, [(y - r, r * .5), (y, r), (y + r, r * .5)], (1, 1, 1), 'lantern', lambda p, x=x: at((p[0] + x, p[1], p[2] + z + r)))


def shop_dress(at):
    """A little theatre: velvet, a striped awning, a dummy on a podium between the mirror and the rail."""
    box(0, .05, .02, 2.12, .1, 1.42, ENAMEL[2], 'metal', at, .03)
    box(0, .115, .02, 2.04, .03, 1.34, BRASS, 'metal', at, .01)
    for i in range(9):
        box(-.88 + i * .22, .14, .03, .21, .03, 1.24, tone(PLANK[i % 4], .06), 'cloth', at, .008)
    # walls: enamel outside, striped paper inside
    box(0, 1.2, -.62, 1.98, 2.1, .08, ENAMEL[0], 'metal', at, .02)
    for i in range(12):
        w = 1.84 / 12
        box(-.92 + w * (i + .5), 1.22, -.572, w - .002, 2.0, .02, CREAM[0] if i % 2 else L('#dba79a'), 'cloth', at, .002)
    box(0, .3, -.555, 1.84, .3, .03, WOODS[1], 'cloth', at, .01)
    box(0, .46, -.545, 1.84, .035, .05, BRASS, 'metal', at, .01)
    for s in (-1, 1):
        box(s * .96, 1.2, -.27, .07, 2.1, .72, ENAMEL[1], 'metal', at, .02)
        for y in (.72, 1.62):  # panels on the outside
            box(s * 1.0, y, -.27, .02, .74, .52, BRASS, 'metal', at, .008)
            box(s * 1.007, y, -.27, .02, .67, .45, ENAMEL[0], 'metal', at, .008)
        o = lambda p, s=s: at((p[0] + s * .95, p[1], p[2] + .56))
        turned(10, [(.1, .09), (.2, .09), (.24, .05), (2.02, .045), (2.06, .08), (2.14, .08)], BRASS, 'metal', o)
        ball(o, 0, 1.1, 0, .065, BRASS_HI)
        # curtain, tied back to the column
        n = 14
        rings_ = []
        for y, w, out in ((2.12, .34, 0), (1.75, .31, 0), (1.35, .2, .02), (1.12, .1, .03), (.95, .15, .03), (.55, .19, .02), (.17, .22, .02)):
            top = [(s * (.9 - w * i / (n - 1)), y, .49 + out + .028 * (1 if i % 2 else -1) * min(1, w / .2)) for i in range(n)]
            rings_.append((top, [(x, y1, z - .035) for x, y1, z in top]))
        for (A, A2), (B, B2) in zip(rings_, rings_[1:]):
            for i in range(n - 1):
                col = tone(VELVET[i % 2], .06)
                face([at(p) for p in (A[i], A[i + 1], B[i + 1], B[i])], at((A[i][0], A[i][1], -2)), col, 'cloth')
                face([at(p) for p in (A2[i], A2[i + 1], B2[i + 1], B2[i])], at((A[i][0], A[i][1], 3)), VELVET[1], 'cloth')
        box(s * .85, 1.12, .52, .17, .05, .1, GOLD, 'metal', at, .015)
        tube(at, [(s * .79, 1.1, .57), (s * .78, .93, .57)], .014, GOLD, 'cloth', 5)
        turned(6, [(.8, .035), (.92, .018)], GOLD, 'cloth', lambda p, s=s: at((p[0] + s * .78, p[1], p[2] + .57)))
    box(0, 2.13, -.02, 2.0, .06, 1.26, ENAMEL[0], 'metal', at, .015)  # ceiling
    for x in (-.45, 0, .45):  # light down on the stage
        turned(8, [(2.03, .07), (2.1, .05)], (1, 1, 1), 'lantern', lambda p, x=x: at((p[0] + x, p[1], p[2] + .3)))
    # awning
    P = [(2.2 - .27 * (1 - math.cos(a)), .6 + .4 * math.sin(a)) for a in (0, .4, .8, 1.15, 1.45)]
    n, w = 11, 2.2 / 11
    for i in range(n):
        x0, col = -1.1 + i * w, (VELVET[0], CREAM[0])[i % 2]
        strip(at, P, x0, x0 + w, .025, col)
        y, z = P[-1]
        half = [(x0 + w / 2 - math.cos(a) * w / 2, y + .015 - math.sin(a) * .095) for a in [k / 6 * math.pi for k in range(7)]]
        loft([[(x, v, z - .014) for x, v in half], [(x, v, z + .012) for x, v in half]], col, 'cloth', at)
    # fascia with a crown over it, all round with bulbs
    box(0, 2.42, .56, 2.14, .48, .16, ENAMEL[0], 'metal', at, .03)
    box(0, 2.42, .645, 1.98, .4, .02, BRASS, 'metal', at, .01)
    box(0, 2.42, -.02, 2.0, .44, 1.1, ENAMEL[2], 'metal', at, .05)
    crown = lambda r, k: [(math.cos(a) * r, 2.66 + math.sin(a) * r * k) for a in [i / 12 * math.pi for i in range(13)]]
    for r, z0, z1, col, kind in ((.56, .5, .62, BRASS, 'metal'), (.49, .5, .632, VELVET[0], 'cloth')):
        loft([[(x, y, z) for x, y in crown(r, .52)] for z in (z0, z1)], col, kind, at)
    # a hat on the crown says what it is before the letters do
    box(0, 2.725, .65, .36, .025, .04, BLACK, 'cloth', at, .008)
    box(0, 2.815, .65, .21, .17, .04, BLACK, 'cloth', at, .008)
    box(0, 2.76, .656, .215, .035, .042, GOLD, 'metal', at, .006)
    bulbs(at, [(math.cos(a) * .525, 2.66 + math.sin(a) * .525 * .52) for a in [i / 8 * math.pi for i in range(9)]], .024, .62)
    for s in (-1, 1):
        ball(at, s * .98, 2.74, .54, .075, BRASS_HI)
        turned(8, [(2.64, .07), (2.68, .04)], BRASS, 'metal', lambda p, s=s: at((p[0] + s * .98, p[1], p[2] + .54)))
    # podium and dummy
    o = lambda p: at((p[0], p[1], p[2] - .02))
    turned(20, [(.15, .4), (.25, .4), (.27, .37)], VELVET[1], 'cloth', o)
    turned(20, [(.24, .41), (.275, .41), (.285, .385)], BRASS_HI, 'metal', o)
    turned(8, [(.28, .15), (.31, .13), (.34, .035), (.6, .03)], BRASS, 'metal', o)
    for a, b in zip(((.56, .1), (.62, .185), (.74, .19), (.86, .15), (.98, .19), (1.07, .19), (1.13, .11), (1.2, .075)), ((.62, .185), (.74, .19), (.86, .15), (.98, .19), (1.07, .19), (1.13, .11), (1.2, .075), (1.26, .07))):
        turned(14, [a, b], ROSE, 'cloth', lambda p: o((p[0] * 1.12, p[1], p[2] * .82)), (a[0] == .56, False))
    for y in (.66, .86, 1.04):
        ball(o, 0, y, .15 if y != .86 else .125, .02, GOLD, n=6)
    for s in (-1, 1):  # bow tie
        loft([[(s * .02, 1.115, .1), (s * .02, 1.155, .1), (s * .02, 1.155, .15), (s * .02, 1.115, .15)], [(s * .125, 1.075, .1), (s * .125, 1.195, .1), (s * .125, 1.195, .15), (s * .125, 1.075, .15)]], ENAMEL[1], 'cloth', o)
    ball(o, 0, 1.135, .13, .032, GOLD, n=6)
    # the mirror, on the viewer's right
    m = lambda p: At(*at((-.6, 0, -.3)), math.radians(MIRROR))(p)
    oval = lambda k: [(math.sin(i / 24 * TAU) * .235 * k, 1.13 + math.cos(i / 24 * TAU) * .56 * k) for i in range(24)]
    loft([[(x, y, z) for x, y in oval(k)] for k, z in ((1.12, -.03), (1.16, 0), (1.1, .035), (.98, .03))], BRASS_HI, 'metal', m)
    face([m((x, y, .034)) for x, y in oval(.99)], m((0, 1.1, -1)), L('#a9cfd6'), 'metal')
    for a, b in ((-.08, .05), (.1, .03)):
        face([m(p) for p in ((a - b - .05, .85, .037), (a + b - .05, .85, .037), (a + b + .07, 1.42, .037), (a - b + .07, 1.42, .037))], m((0, 1.1, -1)), L('#d7edf0'), 'metal')
    for s in (-1, 1):
        rod(m((s * .28, .16, -.12)), m((s * .24, 1.13, 0)), .022, BRASS)
        rod(m((s * .28, .16, .12)), m((s * .24, 1.13, 0)), .022, BRASS)
    # the rail and what hangs on it
    for x in (.36, .84):
        rod(at((x, .15, -.33)), at((x, 1.72, -.33)), .018, BRASS)
    rod(at((.31, 1.72, -.33)), at((.89, 1.72, -.33)), .02, BRASS_HI)
    for i, (col, drop) in enumerate(((L('#2f7f86'), .72), (GOLD, .6), (PLUM, .8), (L('#5f8d3c'), .56), (ROSE, .74))):
        x = .42 + i * .092
        rod(at((x, 1.72, -.33)), at((x, 1.64, -.33)), .008, STEEL, n=5)
        h = At(*at((x, 0, -.33)), at_yaw(at) - .75)  # turned a little toward whoever looks in
        sec = lambda w, y, d: [(-w, y, -d), (w, y, -d), (w, y, d), (-w, y, d)]
        loft([sec(.018, 1.65, .05), sec(.034, 1.59, .17), sec(.036, 1.35, .13), sec(.042, 1.6 - drop, .19)], tone(col, .05), 'cloth', h)
        box(0, 1.6 - drop + .05, 0, .088, .025, .385, tuple(min(1, c * 1.7) for c in col), 'cloth', h, .004)
    # hat boxes under it, a hat left on top
    y = .155
    for r, h, col, dx in ((.19, .2, L('#3f8b8d'), 0), (.155, .17, L('#e3b85f'), .03), (.12, .13, L('#cf6f7c'), -.01)):
        b = lambda p, dx=dx: at((p[0] + .62 + dx, p[1], p[2] + .08))
        turned(16, [(y, r), (y + h, r)], col, 'cloth', b)
        turned(16, [(y + h - .05, r + .012), (y + h + .012, r + .012)], CREAM[0], 'cloth', b)
        y += h + .012
    turned(14, [(y, .15), (y + .012, .15), (y + .014, .085), (y + .1, .07), (y + .115, .03)], L('#d9b36a'), 'cloth', b)
    turned(14, [(y + .012, .09), (y + .04, .086)], VELVET[0], 'cloth', b)


MIRROR = -72


def shop_pets(at):
    """A cottage with a garden in it: a shingled gable, a picket fence and a place of its own for each of the five (SEATS in js/pets.js)."""
    box(0, .05, .02, 2.12, .1, 1.42, OLD[1], 'stone', at, .03)
    box(0, .12, .02, 2.02, .05, 1.32, GRASS[0], 'cloth', at, .015)
    # walls
    for i in range(10):
        w = 1.9 / 10
        box(-.95 + w * (i + .5), 1.13, -.6, w - .006, 1.95, .07, tone(PLANK[i % 4], .07), 'cloth', at, .012)
    face([at(p) for p in ((-.9, .5, -.56), (.9, .5, -.56), (.9, 2.05, -.56), (-.9, 2.05, -.56))], at((0, 1, -2)), L('#a9d6dc'), 'cloth')
    hill = lambda c, w, h, y: [(c + math.cos(a) * w, y + math.sin(a) * h) for a in [i / 12 * math.pi for i in range(13)]]
    for c, w, h, y, col, z in ((-.35, .55, .42, .5, '#7fb98a', -.557), (.42, .48, .55, .5, '#6cab79', -.555)):  # painted hills
        face([at((x, v, z)) for x, v in hill(c, w, h, y)], at((0, 1, -2)), L(col), 'cloth')
    for x, y, r in ((-.52, 1.62, .13), (-.38, 1.66, .16), (-.22, 1.61, .11), (.5, 1.78, .1), (.62, 1.8, .13), (.74, 1.77, .09)):
        disc(at, x, y, -.57, -.552 + r * .02, r, CREAM[0], 'cloth')
    box(0, .34, -.55, 1.84, .4, .03, WOODS[3], 'cloth', at, .01)
    for s in (-1, 1):
        for i in range(3):  # low sides, open above
            box(s * .95, .42, -.5 + i * .19, .06, .6, .18, tone(PLANK[(i * 2 + 1) % 4], .06), 'cloth', at, .012)
        box(s * .95, .74, -.28, .1, .05, .64, WOODS[1], 'cloth', at, .015)
        for z in (-.56, .56):
            box(s * .95, 1.12, z, .11, 1.98, .11, WOODS[1], 'cloth', at, .02)
            box(s * .95, .2, z, .17, .16, .17, OLD[2], 'stone', at, .03)
        rod(at((s * .95, 1.72, .56)), at((s * .66, 2.03, .56)), .035, WOODS[3], 'cloth')
        box(s * .95, 2.08, 0, .13, .11, 1.36, WOODS[1], 'cloth', at, .02)
    box(0, 2.08, .56, 2.02, .11, .13, WOODS[1], 'cloth', at, .02)
    # gable
    for z0, z1, k, col, kind in ((.5, .58, 1.0, WOODS[1], 'cloth'), (.5, .592, .86, CREAM[0], 'cloth'), (-.62, -.55, 1.0, PLANK[1], 'cloth')):
        c = 2.12 + (1 - k) * .28
        loft([[(-1.04 * k, c, z), (1.04 * k, c, z), (0, c + .78 * k, z)] for z in (z0, z1)], col, kind, at)
    # paw
    pw = lambda x, y, r, sq=1.0: loft([[(x + math.sin(i / 12 * TAU) * r, y + math.cos(i / 12 * TAU) * r * sq, z) for i in range(12)] for z in (.585, .615)], ROSE, 'cloth', at)
    pw(0, 2.585, .085, .85)
    for x, y in ((-.112, 2.655), (-.042, 2.715), (.042, 2.715), (.112, 2.655)):
        pw(x, y, .034, 1.25)
    # shingles, row over row down each side
    rows, slope = 7, math.atan2(.78, 1.04)
    for s in (-1, 1):
        for r in range(rows):
            t = r / rows
            for i in range(8 + r % 2):
                w = 1.56 / 8
                z = -.76 + w * (i + (0 if r % 2 else .5))
                a, b = max(-.76, z - w / 2 + .006), min(.8, z + w / 2 - .006)
                if b - a < .04:
                    continue
                col = tone(L(('#2f7f78', '#38918a', '#2a716d', '#419d92')[rng.randrange(4)]), .08)
                q = lambda u, up, z: (s * (u * math.cos(slope) - up * -math.sin(slope)), 2.95 - u * math.sin(slope) + up * math.cos(slope), z)
                u0, u1 = t * 1.42 - .02, (t + 1 / rows) * 1.42 + .05
                loft([[q(u0, .0, z), q(u1, .03, z), q(u1, .066, z), q(u0, .03, z)] for z in (a, b)], col, 'stone', at)
        for z in (-.74, .78):  # barge boards
            loft([[q(u, h, zz) for u, h in ((-.02, -.1), (1.45, -.1), (1.45, .045), (-.02, .045))] for zz in (z - .03, z + .03)], CREAM[0], 'cloth', at)
    rod(at((0, 3.0, -.8)), at((0, 3.0, .84)), .05, BRASS, n=8)
    for z in (-.8, .84):
        ball(at, 0, 3.0, z, .075, BRASS_HI)
    # a chimney in one side, a birdhouse look about it
    box(.55, 2.82, -.3, .2, .5, .2, OLD[3], 'stone', at, .02)
    box(.55, 3.07, -.3, .27, .06, .27, OLD[0], 'stone', at, .02)
    # the sign's board, js/pets.js letters it
    box(0, 2.1, .67, 1.66, .4, .08, BRASS, 'metal', at, .02)
    box(0, 2.1, .69, 1.6, .34, .08, ENAMEL[2], 'metal', at, .02)
    # lanterns at the corners
    for s in (-1, 1):
        rod(at((s * .95, 1.86, .6)), at((s * .95, 1.86, .82)), .016, IRON, n=5)
        lantern(at, s * .95, 1.58, .8, .75)
    turned(8, [(1.96, .07), (2.03, .05)], (1, 1, 1), 'lantern', at=lambda p: at((p[0], p[1], p[2] + .1)))
    # fence, open in the middle
    for s in (-1, 1):
        for y in (.24, .4):
            box(s * .62, y, .63, .56, .035, .025, CREAM[1], 'cloth', at, .006)
        for i in range(5):
            x = s * (.4 + i * .112)
            loft([[(x - .036, .12, z), (x + .036, .12, z), (x + .036, .46, z), (x, .52, z), (x - .036, .46, z)] for z in (.635, .665)], tone(CREAM[0], .04), 'cloth', at)
    # Noodle's tub, on the viewer's left
    o = lambda p: at((p[0] + .6, p[1], p[2] + .0))
    for i in range(14):
        a = i / 14 * TAU
        w = lambda r, y, a=a: [(math.sin(a + d) * r, y, math.cos(a + d) * r) for d in (-.2, .2)]
        P = w(.27, .14) + w(.325, .66)[::-1]
        Q = [(x * .9, y, z * .9) for x, y, z in P]
        loft([P, Q], tone(PLANK[i % 4], .07), 'cloth', o)
    for y, r in ((.27, .292), (.56, .322)):
        turned(18, [(y - .022, r), (y + .022, r + .004)], BRASS, 'metal', o, (False, False))
    turned(16, [(.55, .29), (.6, .29)], WATER, 'metal', o)
    for x, z, s in ((-.17, .17, .07), (.2, .12, .055)):
        turned(7, [(.602, s), (.608, s)], LEAF[1], 'cloth', lambda p, x=x, z=z: o((p[0] + x, p[1], p[2] + z)))
    flower(*o((-.17, .625, .17)), .05, BLOSSOM[0])
    # Pip's stump
    o = lambda p: at((p[0], p[1], p[2] - .08))
    turned(11, [(.13, .33), (.2, .27), (.34, .235), (.66, .24), (.7, .23)], BARK[0], 'stone', o)
    for r, y, col in ((.215, .703, '#d9b27c'), (.15, .706, '#c59a63'), (.09, .709, '#d9b27c')):
        turned(14, [(y - .004, r), (y, r)], L(col), 'cloth', o)
    for a in (.5, 2.2, 4.0, 5.4):
        turned(6, [(.12, .09), (.24, .03)], BARK[1], 'stone', lambda p, a=a: o((p[0] + math.sin(a) * .29, p[1], p[2] + math.cos(a) * .29)))
    for x, h in ((.2, .1), (.27, .07)):  # mushrooms
        turned(6, [(.14, .018), (.14 + h, .015)], CREAM[0], 'cloth', lambda p, x=x: o((p[0] + x, p[1], p[2] + .3)))
        turned(8, [(.13 + h, .055), (.16 + h, .045), (.185 + h, .015)], CORAL, 'cloth', lambda p, x=x: o((p[0] + x, p[1], p[2] + .3)))
    # Nyan's cushion on a drum
    o = lambda p: at((p[0] - .6, p[1], p[2]))
    turned(16, [(.14, .29), (.5, .29)], PLUM, 'cloth', o)
    for y in (.17, .47):
        turned(16, [(y - .02, .3), (y + .02, .3)], BRASS_HI, 'metal', o)
    for i in range(8):
        a = i / 8 * TAU
        disc(lambda p, a=a: At(*o((math.sin(a) * .286, .32, math.cos(a) * .286)), at_yaw(at) + a)(p), 0, 0, 0, .012, .05, GOLD, n=5)
    turned(16, [(.5, .26), (.53, .33), (.58, .345), (.62, .32), (.635, .22)], L('#e99bb4'), 'cloth', o)
    turned(16, [(.565, .352), (.585, .352)], GOLD, 'cloth', o)
    # what they eat and play with
    for x, col in ((-.42, L('#3f8b8d')),):
        b = lambda p, x=x: at((p[0] + x, p[1], p[2] + .5))
        turned(12, [(.14, .105), (.2, .085), (.2, .07), (.18, .06)], col, 'metal', b)
        turned(8, [(.178, .066), (.2, .04)], L('#8a5a36'), 'cloth', b)
    ball(at, .4, .205, .5, .062, L('#e3b23f'), 'cloth', 10)
    box(.55, 1.27, -.5, .56, .03, .14, WOODS[3], 'cloth', at, .008)
    box(-.55, 1.28, -.37, .66, .04, .36, WOODS[3], 'cloth', at, .012)  # Puff's perch
    for x in (-.8, -.3):
        rod(at((x, 1.26, -.24)), at((x, 1.02, -.54)), .02, WOODS[1], 'cloth')
    for x, h, col in ((-.2, .16, L('#cf6f5c')), (-.07, .2, L('#5b9a8b')), (.07, .14, GOLD), (.2, .18, PLUM)):
        b = lambda p, x=x: at((p[0] + x + .55, p[1], p[2] - .5))
        turned(10, [(1.285, .05), (1.285 + h, .05)], col, 'cloth', b)
        turned(10, [(1.285 + h, .055), (1.31 + h, .055)], BRASS_HI, 'metal', b)
    # green, at the feet and up one post
    for x, z in ((-.9, .75), (.9, .75), (.98, -.1)):
        p = at((x, .02, z))
        bush(*p, .6)
    way = tuple(a - b for a, b in zip(at((0, 0, 1)), at((0, 0, 0))))
    ivy(*at((.95, 1.5, .615)), (way[0], way[2]), 1.1)


def at_yaw(at):
    a, b = at((0, 0, 0)), at((0, 0, 1))
    return math.atan2(b[0] - a[0], b[2] - a[2])


def main_island():
    """An open round deck: a band of colour from the middle to each portal, and everything else at the edge."""
    tiles = [L(h) for h in ('#c9cfc4', '#c2c8bd', '#d0d5cb', '#bcc3b9')]
    rings([(2.1, 3.0, 24, tiles, 0), (3.0, 4.1, 30, tiles, .5), (4.1, 5.3, 38, tiles, 0), (5.3, 6.5, 46, tiles, .5), (6.5, 7.0, 52, tiles, 0)])
    rings([(7.0, 7.1, 56, [BRASS], 0)], kind='metal')
    rings([(7.1, ISLAND, 48, ENAMEL, 0)], kind='metal')
    # the middle: the arcade's cloud on enamel, in a brass ring
    rings([(0, 1.95, 24, [ENAMEL[0]], 0)], kind='metal')
    rings([(1.95, 2.1, 36, [BRASS_HI, BRASS], 0)], kind='metal', lift=.003)
    white = L('#f3f1e8')
    for k, (x, z, r) in enumerate(((-.72, .18, .5), (0, -.12, .72), (.76, .14, .54), (-.3, .3, .42), (.36, .32, .42))):
        flat([(x + math.sin(i / 18 * TAU) * r, z + math.cos(i / 18 * TAU) * r) for i in range(18)], .006 + k * .003, white, 'cloth')
    # the way to each portal, in its own colour; the archive has none, it is for whoever goes looking
    for theme, hexes in (('action', ('#d9683a', '#e58a4c')), ('calm', ('#6fae6d', '#8cc487'))):
        x, z, yaw = MAIN[theme]
        o = At(0, 0, 0, math.radians(yaw))
        far = math.hypot(x, z) - .55
        n = 7
        for i in range(n):
            a, b = 2.16 + (far - 2.16) * i / n, 2.16 + (far - 2.16) * (i + 1) / n - .07
            col = tone(L(hexes[i % 2]), .04)
            for s in (-1, 1):  # chevrons, pointing the way
                face([o(p) for p in ((0, .005, a + .17), (s * .4, .005, a - .0), (s * .4, .005, b - .17), (0, .005, b))], (0, -5, 0), col, 'cloth')
    def rim(deg, r):
        a = math.radians(deg)
        return math.sin(a) * r, math.cos(a) * r, a
    # beds along the edge where nothing else stands, low enough to see over
    for mid, half in ((180, 15), (118, 9), (242, 9), (265, 8), (58, 9)):
        if mid == 180:
            continue  # the newest game's place
        n = max(3, round(half / 2.2))
        for i in range(n):
            x, z, a = rim(mid - half + (i + .5) * 2 * half / n, 7.22)
            o = At(x, 0, z, a)
            w = 2 * half / n / 360 * TAU * 7.22
            box(0, .1, 0, w - .015, .2, .5, tone(OLD[i % 4], .06), 'stone', o, .03)
            box(0, .2, 0, w - .1, .03, .36, L('#4b3a2c'), 'cloth', o, .005)
            for _ in range(3):
                p = o((rng.uniform(-w / 2, w / 2) * .8, .16, rng.uniform(-.1, .1)))
                bush(*p, rng.uniform(.55, .8))
            solid(x, z, .3, .3, .3)
    # four lamps; the first stands between the two shops
    for deg in (90, 254, 322, 38):
        x, z, a = rim(deg, 6.85)
        o = At(x, 0, z, a)
        turned(10, [(0, .2), (.08, .19), (.14, .09), (.4, .06), (2.05, .045)], ENAMEL[0], 'metal', o)
        for y in (.42, 1.95):
            turned(10, [(y - .03, .08), (y + .03, .08)], BRASS, 'metal', o)
        turned(10, [(2.05, .1), (2.1, .12)], BRASS, 'metal', o)
        ball(o, 0, 2.25, 0, .17, (1, 1, 1), 'mint', 12)
        turned(10, [(2.38, .1), (2.45, .02)], BRASS, 'metal', o)
        solid(x, z, .16, .16, 2.4)
    # two benches, facing in
    for deg in (45, -45):
        x, z, a = rim(deg, 6.2)
        o = At(x, 0, z, a + math.pi)
        for s in (-.72, .72):
            box(s, .17, 0, .1, .34, .46, ENAMEL[1], 'metal', o, .02)
            box(s, .03, 0, .16, .06, .6, BRASS, 'metal', o, .015)
        for k in range(4):
            box(0, .385, -.225 + k * .15, 2.05, .06, .13, tone(PLANK[k], .06), 'cloth', o, .015)
        solid(x, z, .8, .8, .46)
    # the board behind you as you arrive, low enough for the camera to pass over; js/signs.js letters its face
    o = At(0, 0, 6.75, math.pi)
    for s in (-.95, .95):
        box(s, .3, 0, .12, .6, .12, ENAMEL[0], 'metal', o, .02)
        box(s, .05, 0, .34, .1, .5, BRASS, 'metal', o, .02)
    box(0, 1.12, 0, 2.52, 1.42, .18, BRASS, 'metal', o, .04)
    box(0, 1.12, 0, 2.42, 1.32, .22, ENAMEL[0], 'metal', o, .03)
    solid(0, 6.75, 1.28, .22, 1.85)
    for shop, z in ((shop_dress, 1.5), (shop_pets, -1.3)):
        shop(At(6.1, 0, z, -math.pi / 2))
    return underneath([L('#8fa08f'), L('#7d8f80')], ROCK, 'Island cloud', ISLAND / LANDING)


# ---------------------------------------------------------------------------
if WHICH == 'island':
    under, stem, ats = main_island(), 'main-island', []
elif WHICH == 'main':
    under, stem = None, 'portals'
    ats = []
    for theme, (x, z, yaw) in MAIN.items():
        at = At(x, 0, z, math.radians(yaw))
        PORTAL[theme](at)
        bridge(at, theme)
        ats.append((theme, at))
else:
    stem = f'landing-{WHICH}'
    under = {'action': landing_action, 'calm': landing_calm, 'archive': landing_archive}[WHICH]()
    x, z, a = around(180, LANDING - .5)
    portal_home(At(x, 0, z, a - math.pi))
    out = At(x, 0, z, a)
    bridge(out, WHICH)
    ats = [(WHICH, out)]
    clouds = [out((s * 1.35, .0, q)) for s in (-1, 1) for q in (-.3, .35)]

label = f'Gateway {WHICH}'
back = lambda x, y, z: WHICH == 'island' and 6.6 < x < 6.7 and y > .5 and abs(z) < 2.5  # the shops' painted walls, light all the way in
flush = {'main': 0, 'island': 5.6}.get(WHICH, 2.7)  # how far out the floor is only pattern
assemble(label, lambda x, y, z: abs(y) < .04 and math.hypot(x, z) < flush or back(x, y, z))
for theme, at in ats:
    bank(f'Cloud bank {theme}', at)
if under:
    under()
if WHICH in HEADING and WHICH != 'island':
    cloud('Portal cloud', 0, 0, 0, [(p[0], p[2], .42 + .08 * math.sin(i * 2), .02) for i, p in enumerate(clouds)], .7, .12)
export(stem)
for x, z, hx, hz, top in SOLID:
    print(f"      {{ zone: '{'together' if WHICH == 'island' else WHICH}', x: {x:g}, z: {z:g}, hx: {hx:g}, hz: {hz:g}, top: {top:g}, base: 0 }},")

if 'preview' in sys.argv:
    for o in bpy.context.scene.objects:
        o.hide_render = o.name.startswith('Cloud bank')
    if WHICH == 'island':
        pictures(stem, {stem: ((0, 8.5, 13), (0, 0, -.5), 30), f'{stem}-in': ((0, 2.6, 5.4), (0, .9, -3), 24), 'shop-dress': ((1.2, 1.9, 1.9), (6.1, 1.5, 1.5), 34), 'shop-pets': ((1.2, 1.9, -1.7), (6.1, 1.55, -1.3), 34)}, keep=(stem,))
    elif WHICH == 'main':
        views = {}
        for theme, at in ats:
            views[f'portal-{theme}'] = (at((.9, 1.9, -4.6)), at((0, 1.25, 0)), 38)
        pictures(stem, views)
    else:
        a = math.radians(HEADING[WHICH])
        far = lambda f, s, y: (math.sin(a) * f + math.cos(a) * s, y, math.cos(a) * f - math.sin(a) * s)
        pictures(stem, {stem: (far(7.5, -6.5, 6), far(-1.2, .3, .2), 34), f'{stem}-in': (far(-9.5, 0, 2.6), far(0, 0, .6), 30)}, keep=(stem,))
