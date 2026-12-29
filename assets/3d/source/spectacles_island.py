"""Spectacles (Fyrverkeriplassen): the island the arcade puts fireworks on.

Run with Blender --background --python assets/3d/source/spectacles_island.py [-- preview]
Writes spectacles-island.glb and prints the blockers for ISLAND_MODELS in js/room.js.

WHAT IT IS MEANT TO LOOK LIKE
  A round festival ground straight behind the main island and in the same hand: teal enamel, brass, velvet and cream. A
  gold sun in a night-blue floor, the launch stand on it, and behind that a lit sign with a firework in brass standing
  on top of it, which is what you see from the main island. A striped tent, a battery of mortars, two show rockets, and
  lanterns strung all the way round from the way in to the sign.

COORDINATES. Everything is built round (0, 0, 0), with the main island toward -z, and moved to C at the end. C and R are
in step with PLATFORMS in js/room.js; TUBES and FOUNTAINS with js/rockets.js, which sends the rockets up out of the one
and sparks out of the other; the sign's empty face with js/spectacles.js, which letters it. "Rocket 0" to "Rocket 4" are
meshes of their own, standing on (0, 0, 0) of the world, and rockets.js puts them in the tubes.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from facets import *  # noqa: E402,F403

C, R = (0, 2, 25), 6.2
TUBES = (-.76, -.38, 0, .38, .76)
FOUNTAINS = ((-2.45, 2.0), (2.45, 2.0))
SIGN = 4.75
L = linear
NIGHT = [L(h) for h in ('#1f2657', '#262e66', '#1a204a')]
PINK, SKY, LIME = L('#e0608f'), L('#3aa7b8'), L('#6fae4d')
ROCKETS = ((L('#d0453a'), GOLD), (SKY, PINK), (LIME, GOLD), (L('#8a56b8'), SKY), (GOLD, L('#d0453a')))
TIPS = ('lantern', 'rose', 'mint')
GLOW.update(rose=('#ff5f9e', 1.5))
bag['rose'] = ([], [], [])
rng.seed(29)


def move(at, x, y, z):
    return lambda p: at((p[0] + x, p[1] + y, p[2] + z))


def bulb(at, x, y, z, r, kind):
    turned(6, [(-r, r * .45), (0, r), (r, r * .45)], (1, 1, 1), kind, move(at, x, y, z))


def star(at, x, y, z, r, col, kind='metal', deep=.03):
    """Five points, standing up and seen along z."""
    P = [(x + math.sin(i / 10 * TAU) * r * (1 if i % 2 == 0 else .42), y + math.cos(i / 10 * TAU) * r * (1 if i % 2 == 0 else .42)) for i in range(10)]
    for i in range(10):
        a, b = P[i], P[(i + 1) % 10]
        face([at(p) for p in ((x, y, z + deep), (*a, z), (*b, z))], at((x, y, z - 1)), tone(col, .1), kind)


def lean(x, z, d, y0=0.0):
    """Along a direction from a foot: local y runs up the tube."""
    d = Vector(d).normalized()
    u = Vector((1, 0, 0)) - d * d.x
    u.normalize()
    w = u.cross(d)
    return lambda p: tuple(Vector((x, y0, z)) + u * p[0] + d * p[1] - w * p[2])


def mortar(at, r, h, col, band=BRASS):
    """A tube you can see down into."""
    turned(12, [(0, r), (h, r)], col, 'metal', at, (True, False))
    turned(12, [(h, r), (h + .03, r * 1.14), (h + .06, r * 1.1), (h + .05, r * .8), (h - .12, r * .78)], band, 'metal', at, (False, False))
    turned(12, [(h - .13, r * .79), (h - .12, r * .79)], BLACK, 'cloth', at)
    for y in (.14, .62):
        turned(12, [(h * y, r * 1.1), (h * y + .06, r * 1.1)], band, 'metal', at)


# ---------------------------------------------------------------------------
# The rockets themselves, a mesh each and one finish so they are a draw call each
# ---------------------------------------------------------------------------
for i, (col, nose) in enumerate(ROCKETS):
    o = lambda p: p
    for k in range(6):
        turned(10, [(-.34 + k * .085, .092), (-.255 + k * .085, .092)], col if k % 2 else CREAM[0], 'cloth', o, (k == 0, False))
    turned(10, [(.165, .108), (.2, .108)], GOLD, 'cloth', o)
    turned(10, [(.2, .1), (.3, .075), (.4, .012)], nose, 'cloth', o)
    ball(o, 0, .41, 0, .03, GOLD, 'cloth', 6)
    for one in assemble(f'Rocket {i}').values():
        one.hide_render = True  # so the next one's corners are not dark from it
    for v, f, c in bag.values():
        v.clear(), f.clear(), c.clear()

# ---------------------------------------------------------------------------
# The ground
# ---------------------------------------------------------------------------
here = lambda p: p
rings([(0, 1.3, 16, NIGHT, 0), (1.3, 2.7, 24, NIGHT, .5)], kind='metal')
rings([(2.86, 3.7, 56, PLANK, 0), (3.7, 4.55, 72, PLANK, .5), (4.55, 5.4, 88, PLANK, 0)], kind='cloth')
rings([(2.7, 2.86, 32, [BRASS_HI, BRASS], 0), (5.4, 5.56, 48, [BRASS_HI, BRASS], 0)], kind='metal')
rings([(5.56, R, 38, ENAMEL, 0)], kind='metal')
for i in range(20):
    a = i / 20 * TAU
    o = At(0, 0, 0, a)
    far, w = (2.55, .15) if i % 2 == 0 else (2.02, .1)
    for s in (-1, 1):  # a ridge down the middle, one side lit
        face([o(p) for p in ((0, .005, 1.32), (s * w, .005, 1.62), (0, .005, far))], (0, -5, 0), GOLD if s > 0 else tuple(c * .72 for c in GOLD), 'metal')
    if i % 2:
        q = At(math.sin(a) * 2.38, .005, math.cos(a) * 2.38, a)
        star(lambda p: q((p[0], p[2], p[1])), 0, 0, 0, .11, CREAM[0], 'cloth', 0)
for i in range(18):  # brass stars let into the planks
    a = (i + .5) / 18 * TAU
    q = At(math.sin(a) * 4.97, .005, math.cos(a) * 4.97, a)
    star(lambda p: q((p[0], p[2], p[1])), 0, 0, 0, .15, GOLD, 'cloth', 0)
# bunting under the edge, all the way round
turned(56, [(-.1, R + .02), (-.08, R + .1), (.0, R + .1), (.03, R + .05), (.03, R - .06)], BRASS, 'metal', caps=(False, False))
for i in range(54):
    a, w = i / 54 * TAU, (R + .08) * TAU / 54
    o = At(math.sin(a) * (R + .1), -.09, math.cos(a) * (R + .1), a)
    P = [(-w / 2, 0)] + [(-math.cos(k / 6 * math.pi) * w / 2, -.16 - math.sin(k / 6 * math.pi) * .3) for k in range(7)] + [(w / 2, 0)]
    loft([[(x, y, -.015) for x, y in P], [(x, y, .02 - y * .12) for x, y in P]], tone((VELVET[0], CREAM[0], ENAMEL[1], CREAM[1])[i % 4], .05), 'cloth', o)
    bulb(o, w / 2, -.08, .04, .045, TIPS[i % 3])

# ---------------------------------------------------------------------------
# The launch stand
# ---------------------------------------------------------------------------
turned(32, [(0, 1.24), (.1, 1.24), (.13, 1.2)], ENAMEL[0], 'metal')
turned(32, [(.12, 1.08), (.24, 1.08), (.27, 1.03)], VELVET[1], 'cloth')
turned(32, [(.225, 1.1), (.262, 1.1), (.275, 1.05), (.275, .98)], BRASS_HI, 'metal', caps=(False, False))
for i in range(20):
    a = (i + .5) / 20 * TAU
    bulb(here, math.sin(a) * 1.14, .165, math.cos(a) * 1.14, .038, TIPS[i % 3])
star(lambda p: (p[0], .278 + p[2], p[1] - .5), 0, 0, 0, .3, GOLD, 'metal', .012)
for x, (col, _) in zip(TUBES, ROCKETS):
    mortar(lean(x, -.05, (x * .62, 1, .8), .24), .125, .98, tuple(c * .75 for c in col), BRASS_HI)
for y, z in ((.5, .16), (.86, .45)):  # the rails that hold them
    k = 1 + .62 * y
    tube(here, [(-.95 * k, y - .04, z), (-.4 * k, y, z), (.4 * k, y, z), (.95 * k, y - .04, z)], .032, BRASS)
for s in (-1, 1):
    rod((s * .92, .24, .2), (s * 1.22, .47, .17), .04, BRASS)
    rod((s * .88, .24, .62), (s * 1.42, .84, .46), .035, BRASS)
    ball(here, s * 1.26, .46, .16, .055, BRASS_HI)
    ball(here, s * 1.46, .82, .45, .055, BRASS_HI)
solid(0, .1, 1.05, .7, 1.4)
# the plunger, and its cable to the stand
o = At(1.72, 0, -1.05, math.pi - .5)
box(0, .22, 0, .46, .4, .36, tone(VELVET[0], 0), 'cloth', o, .03)
for y in (.04, .4):
    box(0, y, 0, .5, .06, .4, BRASS, 'metal', o, .015)
star(o, 0, .22, .185, .11, GOLD)
rod(o((0, .4, 0)), o((0, .74, 0)), .022, STEEL)
rod(o((-.17, .75, 0)), o((.17, .75, 0)), .035, WOOD_DK, 'cloth', 8)
P = [o((-.2, .04, -.1)), (1.62, .02, -.6), (1.35, .02, -.35), (1.16, .02, -.2)]
tube(here, P, .02, BLACK, 'cloth', 5)
solid(1.72, -1.05, .28, .25, .8)

# ---------------------------------------------------------------------------
# The sign, and the firework that stands on it
# ---------------------------------------------------------------------------
o = At(0, 0, SIGN, math.pi)
for s in (-1, 1):
    c = move(o, s * 2.2, 0, -.1)
    turned(12, [(0, .34), (.1, .34), (.16, .24), (.3, .2)], BRASS, 'metal', c)
    turned(12, [(.3, .13), (2.3, .11)], ENAMEL[1], 'metal', c)
    for y in (.9, 1.6):
        turned(12, [(y, .15), (y + .08, .15)], BRASS, 'metal', c)
    rod(c((0, 1.5, -.05)), c((0, .02, -.75)), .045, ENAMEL[2])
    n = 11  # velvet, tied back to the column
    R_ = []
    for y, w, out in ((2.24, .95, 0), (1.9, .8, 0), (1.45, .5, .02), (1.05, .24, .04), (.9, .3, .04), (.4, .38, .02), (.03, .44, .02)):
        R_.append([(s * (2.12 - w * i / (n - 1)), y, .0 + out + .04 * (1 if i % 2 else -1)) for i in range(n)])
    for A, B in zip(R_, R_[1:]):
        for i in range(n - 1):
            q = [o(p) for p in (A[i], A[i + 1], B[i + 1], B[i])]
            col = tone(VELVET[i % 2], .06)
            face(q, o((A[i][0], A[i][1], -3)), col, 'cloth')
            q = [o((x, y, z - .03)) for x, y, z in (A[i], A[i + 1], B[i + 1], B[i])]
            face(q, o((A[i][0], A[i][1], 3)), VELVET[1], 'cloth')
    turned(8, [(-.05, .13), (.05, .13)], GOLD, 'cloth', move(o, s * 1.99, 1.0, .03))
    solid(s * 2.1, SIGN, .3, .3, 4.1)
box(0, 2.93, 0, 5.1, 1.5, .2, BRASS, 'metal', o, .05)
box(0, 2.93, 0, 4.9, 1.32, .28, ENAMEL[0], 'metal', o, .04)
box(0, 2.93, .06, 4.3, 1.0, .2, BRASS_HI, 'metal', o, .02)
box(0, 2.93, .07, 4.2, .92, .2, NIGHT[2], 'cloth', o, .01)  # js/spectacles.js letters this
edge = [(-2.3 + i * 4.6 / 18, y) for y in (2.36, 3.5) for i in range(19)] + [(s * 2.3, 2.36 + k * 1.14 / 5) for s in (-1, 1) for k in range(1, 5)]
for i, (x, y) in enumerate(edge):
    bulb(o, x, y, .17, .042, TIPS[i % 3])
# scalloped valance under it
for i in range(17):
    w = 5.0 / 17
    x = -2.5 + (i + .5) * w
    P = [(x - w / 2, 2.2)] + [(x - math.cos(k / 6 * math.pi) * w / 2, 2.1 - math.sin(k / 6 * math.pi) * .14) for k in range(7)] + [(x + w / 2, 2.2)]
    loft([[(a, b, .06) for a, b in P], [(a, b, .1) for a, b in P]], (VELVET[0], CREAM[0])[i % 2], 'cloth', o)
arc = lambda r, n=18: [(math.cos(i / n * math.pi) * r, 3.66 + math.sin(i / n * math.pi) * r) for i in range(n + 1)]
for r, z0, z1, col, kind in ((.86, -.09, .1, BRASS, 'metal'), (.76, -.1, .13, NIGHT[1], 'cloth')):
    loft([[(x, y, z) for x, y in arc(r)] for z in (z0, z1)], col, kind, o)
star(o, 0, 4.0, .13, .3, GOLD, 'metal', .09)
for i in range(15):
    a = math.radians(6 + 168 * i / 14)
    d = (math.cos(a), math.sin(a))
    far = (1.95, 1.5)[i % 2] + .25 * math.sin(a)
    at = lambda r, u=0.0, z=0.0: o((d[0] * r - d[1] * u, 3.66 + d[1] * r + d[0] * u, z))
    rod(at(.8), at(far), .035, BRASS_HI, 'metal', 6, .014)
    q = o((d[0] * far, 3.66 + d[1] * far, 0))
    bulb(here, *q, .085, TIPS[i % 3])
    if i % 2 == 0:
        for s in (-1, 1):  # a spray near the end
            for r, u, z in ((far - .06, .17, 0), (far - .28, .19, .12)):
                rod(at(far - .5), at(r, s * u, z * s), .014, BRASS, 'metal', 5, .008)
                bulb(here, *at(r, s * u, z * s), .042, TIPS[(i + 1) % 3])

# ---------------------------------------------------------------------------
# What stands round it
# ---------------------------------------------------------------------------
def crate(o, w, h, full):
    """An open box of rockets in straw."""
    for s in (-1, 1):
        for y in (.18, .5, .82):
            box(0, h * y, s * w / 2, w, h * .28, .04, tone(WOOD, .1), 'cloth', o, .01)
            box(s * w / 2, h * y, 0, .04, h * .28, w, tone(WOOD, .1), 'cloth', o, .01)
        for u in (-1, 1):
            box(s * w * .5, h / 2, u * w * .5, .09, h * 1.03, .09, WOOD_DK, 'cloth', o, .01)
    box(0, h * .7, 0, w * .96, .06, w * .96, L('#d9b765'), 'cloth', o, .01)
    for k in range(full):
        x, z = rng.uniform(-.34, .34) * w, rng.uniform(-.34, .34) * w
        col, nose = rng.choice(ROCKETS)
        r = At(*o((x, h * .7, z)), rng.uniform(0, 6), 1, rng.uniform(-.3, .3))
        turned(7, [(0, .055), (.3, .055)], col, 'cloth', r)
        turned(7, [(.3, .07), (.46, .008)], nose, 'cloth', r)


# the tent, on the left as you come from the main island
tx, tz = -3.85, 2.55
o = At(tx, 0, tz, math.atan2(-tx, -tz - 2.2))  # its open side toward the stand
n, prof = 14, [(1.72, 1.42), (2.12, .92), (2.6, .42), (3.0, .07)]
for i in range(n):
    a, b = i / n * TAU, (i + 1) / n * TAU
    col = (VELVET[0], CREAM[0])[i % 2]
    pt = lambda y, r, t: (math.sin(t) * r, y, math.cos(t) * r)
    for (y0, r0), (y1, r1) in zip(prof, prof[1:]):
        q = [o(p) for p in (pt(y0, r0, a), pt(y0, r0, b), pt(y1, r1, b), pt(y1, r1, a))]
        face(q, o((0, 0, 0)), tone(col, .04), 'cloth')
        q = [o(p) for p in (pt(y0 - .03, r0 - .03, a), pt(y0 - .03, r0 - .03, b), pt(y1 - .03, r1 - .03, b), pt(y1 - .03, r1 - .03, a))]
        face(q, o((0, 9, 0)), tuple(c * .8 for c in col), 'cloth')  # a little inside, or the bake goes dark where they touch
    m, w = (a + b) / 2, 1.42 * TAU / n
    turn = At(*o(pt(1.74, 1.42, m)), math.atan2(-tx, -tz - 2.2) + m)
    P = [(-w / 2, 0)] + [(-math.cos(k / 6 * math.pi) * w / 2, -.1 - math.sin(k / 6 * math.pi) * .14) for k in range(7)] + [(w / 2, 0)]
    loft([[(x, y, -.015) for x, y in P], [(x, y, .02) for x, y in P]], (GOLD, ENAMEL[1])[i % 2], 'cloth', turn)
    if math.cos(m) < .5:  # the wall, all but the way in
        q = [o(p) for p in (pt(0, 1.3, a), pt(0, 1.3, b), pt(1.74, 1.38, b), pt(1.74, 1.38, a))]
        face(q, o((0, .8, 0)), tone(col, .04), 'cloth')
        q = [o(p) for p in (pt(0, 1.27, a), pt(0, 1.27, b), pt(1.74, 1.35, b), pt(1.74, 1.35, a))]
        face(q, o((math.sin(m) * 9, .8, math.cos(m) * 9)), tuple(c * .8 for c in col), 'cloth')
for s in (-1, 1):
    p = (s * 1.25, 0, .55)
    turned(8, [(0, .07), (.06, .045), (1.76, .04)], BRASS, 'metal', move(o, *p))
turned(8, [(2.96, .1), (3.03, .1), (3.1, .04), (3.75, .02)], BRASS, 'metal', o)
ball(o, 0, 3.78, 0, .055, BRASS_HI)
raw_flag = [(0, 3.7, 0), (.62, 3.55, .06), (0, 3.36, 0)]
for q in (raw_flag, raw_flag[::-1]):
    raw([o(p) for p in q], PINK, 'cloth')
crate(At(*o((-.42, 0, .25)), .4), .62, .5, 7)
crate(At(*o((.45, 0, -.2)), -.2), .7, .56, 8)
lantern(o, 0, 1.5, .1, .9)
for x, z, c in ((.62, .62, L('#3f6d7a')), (-.35, -.65, VELVET[0])):  # powder barrels
    b = move(o, x, 0, z)
    turned(12, [(0, .2), (.12, .235), (.3, .25), (.48, .235), (.6, .2)], c, 'cloth', b)
    for y in (.13, .43):
        turned(12, [(y, .25), (y + .05, .25)], BRASS, 'metal', b)
solid(tx, tz, 1.05, 1.05, 3)

# the mortars, on the right
mx, mz = 3.9, 2.45
o = At(mx, 0, mz, math.atan2(-mx, -mz - 2.2))
for r in range(3):
    y, z = .16 + r * .3, .55 - r * .52
    box(0, y / 2 + .02, z, 2.1, y + .04, .5, tone(WOODS[r % 4], .06), 'cloth', o, .03)
    box(0, y + .05, z + .235, 2.14, .06, .04, BRASS, 'metal', o, .01)
    for k in range(4):
        x = -.75 + k * .5
        col = (ENAMEL[1], VELVET[0], NIGHT[1], L('#7a4a94'))[(k + r) % 4]
        t = lean(0, 0, (x * .16, 1, -.22))
        foot = (x, y + .03, z)
        mortar(lambda p, t=t, foot=foot: o(tuple(a + b for a, b in zip(t(p), foot))), .16, .62, col)
for s in (-1, 1):
    box(s * 1.09, .5, 0, .08, 1.0, 1.5, WOODS[1], 'cloth', o, .03)
    star(lambda p, s=s: o((s * (1.135 + p[2]), p[1], p[0])), 0, .5, 0, .26, GOLD, 'metal')
solid(mx, mz, 1.1, 1.1, 1.6)

# two show rockets, one each side, in barber's stripes
for s, (col, nose) in zip((-1, 1), ((VELVET[0], ENAMEL[1]), (ENAMEL[1], VELVET[0]))):
    o = At(s * 4.55, 0, -.55, -s * .3)
    turned(16, [(0, .72), (.12, .72), (.18, .62), (.24, .6)], ENAMEL[0], 'metal', o)
    turned(16, [(.15, .66), (.2, .665), (.21, .58)], BRASS, 'metal', o, (False, False))
    for i in range(12):
        a = i / 12 * TAU
        bulb(o, math.sin(a) * .7, .15, math.cos(a) * .7, .04, TIPS[i % 3])
    n, rows, y0, y1 = 16, 12, .52, 2.05
    pt = lambda i, k: (math.sin((i + k * .67) / n * TAU) * .33, y0 + (y1 - y0) * k / rows, math.cos((i + k * .67) / n * TAU) * .33)
    for k in range(rows):
        for i in range(n):
            q = [o(p) for p in (pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1))]
            face(q, o((0, pt(0, k)[1], 0)), col if i % 4 < 2 else CREAM[0], 'cloth')
    turned(16, [(.36, .2), (.46, .3), (.52, .36), (.6, .36)], BRASS, 'metal', o)
    turned(16, [(2.03, .37), (2.13, .37)], BRASS, 'metal', o)
    turned(16, [(2.13, .33), (2.4, .27), (2.66, .15), (2.86, .03)], nose, 'metal', o)
    ball(o, 0, 2.9, 0, .06, BRASS_HI)
    star(o, 0, 1.3, .335, .2, GOLD)
    for i in range(3):  # fins, and the feet it stands on
        f = At(*o((0, 0, 0)), -s * .3 + i / 3 * TAU + .5)
        loft([[(-.025, y, z) for y, z in ((.24, .62), (.24, .5), (.62, .32), (1.12, .32), (.8, .58))], [(.025, y, z) for y, z in ((.24, .62), (.24, .5), (.62, .32), (1.12, .32), (.8, .58))]], nose, 'metal', f)
    solid(s * 4.55, -.55, .6, .6, 2.95)

# the two fountains
for x, z in FOUNTAINS:
    o = At(x, 0, z)
    turned(12, [(0, .34), (.08, .34), (.13, .2), (.26, .13), (.34, .2), (.44, .3), (.5, .31), (.48, .25), (.4, .18)], BRASS, 'metal', o, (True, True))
    for i in range(5):
        a = i / 5 * TAU
        t = lean(x + math.sin(a) * .13, z + math.cos(a) * .13, (math.sin(a) * .28, 1, math.cos(a) * .28), .38)
        turned(8, [(0, .05), (.24, .05), (.25, .062), (.28, .062)], (VELVET[0], CREAM[0])[i % 2], 'cloth', t)
        turned(8, [(.28, .035), (.285, .03)], BLACK, 'cloth', t)
    solid(x, z, .3, .3, .7)

# lanterns on a line, from one side of the way in round to the sign and back
def post(deg):
    a = math.radians(180 + deg)
    return math.sin(a) * 5.82, math.cos(a) * 5.82


for s in (-1, 1):
    tops = []
    for k, deg in enumerate((36, 63, 90, 117)):
        x, z = post(s * deg)
        o = At(x, 0, z)
        turned(10, [(0, .17), (.1, .16), (.16, .08), (.26, .06)], BRASS, 'metal', o)
        turned(8, [(.26, .05), (2.2, .04)], ENAMEL[1], 'metal', o)
        turned(8, [(1.1, .065), (1.18, .065)], BRASS, 'metal', o)
        turned(8, [(2.18, .1), (2.24, .12), (2.28, .06)], BRASS, 'metal', o)
        turned(10, [(2.28, .06), (2.36, .14), (2.46, .165), (2.56, .14), (2.64, .06)], (1, 1, 1), TIPS[k % 3], o)
        turned(8, [(2.62, .08), (2.68, .02), (2.76, .012)], BRASS, 'metal', o)
        solid(x, z, .15, .15, 2.7)
        tops.append((x, 2.18, z))
    tops.append((-s * 2.6, 2.9, SIGN))  # post() counts the other way round
    for j, (a, b) in enumerate(zip(tops, tops[1:])):
        n = 8 if j < 3 else 12
        at = lambda t: tuple(p + (q - p) * t - (1.7 * t * (1 - t) if i == 1 else 0) for i, (p, q) in enumerate(zip(a, b)))
        for i in range(n):
            rod(at(i / n), at((i + 1) / n), .012, BLACK, 'cloth', 4)
            if i:
                q = at(i / n)
                kind = TIPS[(i + j) % 3]
                turned(6, [(-.22, .03), (-.15, .075), (-.09, .075), (-.03, .03)], (1, 1, 1), kind, move(here, *q))

underneath([ENAMEL[0], ENAMEL[2]], ROCK, '', R / LANDING)

# ---------------------------------------------------------------------------
off = point(C)
for v, f, c in bag.values():
    v[:] = [tuple(a + b for a, b in zip(p, off)) for p in v]
assemble('Spectacles', lambda x, y, z: abs(y - C[1]) < .04 and math.hypot(x - C[0], z - C[2]) < 5.5)
cloud('Spectacles cloud', C[0], C[1] - 4.7, C[2], [(math.cos(i / 8 * TAU) * 3.5, math.sin(i / 8 * TAU) * 3.5, 2.75 + .5 * math.sin(i * 2.4)) for i in range(8)])
export('spectacles-island')
SOLID.append((0, SIGN, 2.6, .2, 4.2))
for x, z, hx, hz, top in SOLID:
    low = 2.1 if hx == 2.6 else 0  # the sign, which you can walk under
    print(f"      {{ x: {x + C[0]:g}, z: {z + C[2]:g}, hx: {hx:g}, hz: {hz:g}, top: {top + C[1]:g}, base: {C[1] + low:g} }},")

if 'preview' in sys.argv:
    at = lambda x, y, z: (x + C[0], y + C[1], z + C[2])
    pictures('spectacles-island', {
        'spectacles-island': (at(0, 6.5, -11.5), at(0, 1.0, .4), 32),
        'spectacles-in': (at(0, 1.9, -5.6), at(0, 1.9, 2), 24),
        'spectacles-side': (at(-7.5, 3.2, -4.5), at(0, 1.2, 1), 30),
        'spectacles-far': (at(0, .6, -19), at(0, 1.5, 0), 38)}, keep=('spectacles-island',))
