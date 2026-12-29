"""The building blocks the faceted islands are made with: battle_maze_island.py and gateways.py.

Every face is written into one of a few lists by how it catches light, with its colour in the vertices, so a whole
island is a draw call per finish and one for each glow. assemble() makes Blender objects of them and bakes the soft
dark of the corners into the same colours; cloud() is what an island rides on; export() writes and packs the GLB.
Points are in game space (x, y up, z) and turned round on the way into Blender.
"""
import json
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
TAU = math.tau
rng = random.Random(1215)

bpy.ops.wm.read_factory_settings(use_empty=True)


def point(p):
    """Game (x, y up, z) to Blender, as every island here."""
    return (-p[0], -p[2], p[1])


def linear(hex_):
    out = []
    for i in (1, 3, 5):
        c = int(hex_[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return tuple(out)


# The game's colours as they come out on its screen, sun and all.
STONE = [linear(h) for h in ('#4a4c54', '#53555d', '#43454d', '#5b5c62', '#4d4e58')]
DARK = [linear(h) for h in ('#34363e', '#3b3d45', '#2f3138')]
CAP = [linear(h) for h in ('#9b9a94', '#a5a39b', '#918f8b', '#aba79d')]
LIP = linear('#c4beb0')
SAND = [linear(h) for h in ('#a58d6b', '#af9672', '#9b8464', '#b39c7a', '#a08a6c')]
GROUT = linear('#54483a')
GOLD, GOLD_DK = linear('#eeab3f'), linear('#7d5220')
BRASS, BRASS_DK, BRASS_HI = linear('#b07f36'), linear('#7a5523'), linear('#d8a957')
IRON, STEEL = linear('#3c3f46'), linear('#8d939c')
WOOD, WOOD_DK = linear('#7a5231'), linear('#54361f')
TEAL, CORAL, BONE = linear('#238288'), linear('#b8432f'), linear('#e4d6b4')
LEAF = [linear(h) for h in ('#4c7a34', '#5f8d3c', '#3f682f', '#719a45')]
FLOWERS = [linear(h) for h in ('#e9b45a', '#efe2c4', '#b48cc8', '#e08a4a', '#d8788c')]
ROCK = [linear(h) for h in ('#5d5a58', '#6a6662', '#514f50', '#746d65')]
MOSS = [linear(h) for h in ('#5b7a3c', '#6b8a44', '#4d6a36')]
CLOTH_DK = {TEAL: linear('#17595f'), CORAL: linear('#7f2b20')}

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
VELVET = [L(h) for h in ('#a3323f', '#8f2a37', '#b43c48')]
CREAM = [L(h) for h in ('#f1e4c8', '#eadbbb')]
ROSE, PLUM = L('#d9725f'), L('#6d4a7c')

# ---------------------------------------------------------------------------
# Faces, gathered by finish
# ---------------------------------------------------------------------------
FINISH = {'stone': (0.0, .88), 'metal': (.25, .42), 'cloth': (0.0, .7)}
GLOW = {'flame': ('#ff9a3c', 2.2), 'ember': ('#ff5a1f', 1.6), 'ice': ('#7fe6ff', 1.5), 'window': ('#ffc36b', 1.1)}
bag = {k: ([], [], []) for k in (*FINISH, *GLOW)}  # corners, faces, colours

GLOW.update(lantern=('#ffd08a', 1.3), mint=('#4df0d2', 1.5))
for k in ('lantern', 'mint'):
    bag[k] = ([], [], [])


def face(P, behind, col, kind='stone'):
    """One flat face seen from the side away from `behind`; points in game space."""
    a, b, c = (Vector(p) for p in P[:3])
    n = (b - a).cross(c - a)
    mid = sum((Vector(p) for p in P), Vector()) / len(P)
    # point() mirrors, so a face that is counter-clockwise here would be inside out there.
    if n.dot(mid - Vector(behind)) > 0:
        P = P[::-1]
    raw(P, col, kind)


def raw(P, col, kind='stone'):
    v, f, c = bag[kind]
    f.append(list(range(len(v), len(v) + len(P))))
    v.extend(point(p) for p in P)
    c.append(col)


def tone(col, spread=.06):
    k = 1 + rng.uniform(-spread, spread)
    return tuple(min(1, c * k) for c in col)


class At:
    """A place and a turn: local (x right, y up, z forward) into game space."""
    def __init__(self, x, y, z, yaw=0.0, size=1.0, lean=0.0):
        self.o, self.c, self.s, self.k = (x, y, z), math.cos(yaw), math.sin(yaw), size
        self.lc, self.ls = math.cos(lean), math.sin(lean)

    def __call__(self, p):
        x, y, z = (q * self.k for q in p)
        y, z = y * self.lc - z * self.ls, y * self.ls + z * self.lc
        return (self.o[0] + x * self.c + z * self.s, self.o[1] + y, self.o[2] - x * self.s + z * self.c)


def loft(rings, col, kind='stone', at=None, caps=(True, True)):
    at = at or (lambda p: p)
    R = [[at(p) for p in r] for r in rings]
    every = [Vector(p) for r in R for p in r]
    core = sum(every, Vector()) / len(every)
    for A, B in zip(R, R[1:]):
        m = sum((Vector(p) for p in A + B), Vector()) / (2 * len(A))
        for i in range(len(A)):
            j = (i + 1) % len(A)
            face([A[i], A[j], B[j], B[i]], m, col, kind)
    if caps[0]:
        face(R[0], core, col, kind)
    if caps[1]:
        face(R[-1], core, col, kind)


def box(x, y, z, sx, sy, sz, col, kind='stone', at=None, cut=.02, top=1.0, under=True):
    """A block round its own middle with every edge along the top and the sides taken off."""
    k = min(cut, sx / 3, sy / 3, sz / 3)

    def ring(w, d, h):
        return [(x + a, h, z + b) for a, b in ((-w + k, -d), (w - k, -d), (w, -d + k), (w, d - k), (w - k, d), (-w + k, d), (-w, d - k), (-w, -d + k))]
    hx, hz, y0, y1 = sx / 2, sz / 2, y - sy / 2, y + sy / 2
    loft([ring(hx, hz, y0), ring(hx * top, hz * top, y1 - k), ring(hx * top - k, hz * top - k, y1)], col, kind, at, (under, True))


def slip(x, y, z, sx, sy, sz, col, kind, at):
    """A small block on a wall: a front, four sloping sides, no back."""
    k = sz * .35
    R = [[(x + a * w, y + b * h, d) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, h, d in ((sx / 2, sy / 2, z - sz / 2), (sx / 2 - k, sy / 2 - k, z + sz / 2))]
    loft(R, col, kind, at, (False, True))


def turned(n, profile, col, kind='stone', at=None, caps=(True, True), a0=None):
    a0 = math.pi / n if a0 is None else a0
    loft([[(math.sin(a0 + i / n * TAU) * r, y, math.cos(a0 + i / n * TAU) * r) for i in range(n)] for y, r in profile], col, kind, at, caps)


def rod(a, b, r, col, kind='metal', n=6, r1=None):
    A, B = Vector(a), Vector(b)
    d = (B - A).normalized()
    u = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized()
    w = d.cross(u)
    ring = lambda P, q: [tuple(P + (u * math.sin(i / n * TAU) + w * math.cos(i / n * TAU)) * q) for i in range(n)]
    loft([ring(A, r), ring(B, r1 or r)], col, kind)


def flat(P, y, col, kind='stone', off=0.0):
    """A flat piece lying at height y, given as (x, z)."""
    face([(x, y + off, z) for x, z in P], (P[0][0], y - 1, P[0][1]), col, kind)


# ---------------------------------------------------------------------------
# Masonry
# ---------------------------------------------------------------------------
def bricks(a, b, y0, y1, out, course=.26, long=.56, cols=STONE, proud=.02, bevel=True):
    """The face of a wall from a to b (x, z): courses of cut stone standing a little proud of dark mortar.
    `out` is the way it faces."""
    ax, az = a
    L = math.hypot(b[0] - ax, b[1] - az)
    ux, uz = (b[0] - ax) / L, (b[1] - az) / L
    P = lambda s, y, o=0.0: (ax + ux * s + out[0] * o, y, az + uz * s + out[1] * o)
    back = (ax + ux * L / 2 - out[0], (y0 + y1) / 2, az + uz * L / 2 - out[1])
    face([P(0, y0), P(L, y0), P(L, y1), P(0, y1)], back, DARK[2])
    rows = max(1, round((y1 - y0) / course))
    h, g, k = (y1 - y0) / rows, .012, .022
    for r in range(rows):
        s = -long * (.5 if r % 2 else 0) + rng.uniform(-.05, .05)
        while s < L:
            w = long * rng.uniform(.8, 1.25)
            s0, s1 = max(0, s) + g, min(L, s + w) - g
            s += w
            if s1 - s0 < .07:
                continue
            q0, q1, o = y0 + r * h + g, y0 + (r + 1) * h - g, proud * rng.uniform(.6, 1.5)
            col = tone(rng.choice(cols), .1)
            E = [P(s0, q0), P(s1, q0), P(s1, q1), P(s0, q1)]
            I = [P(s0 + k, q0 + k, o), P(s1 - k, q0 + k, o), P(s1 - k, q1 - k, o), P(s0 + k, q1 - k, o)]
            face(I, back, col)
            for i in (0, 1, 2, 3) if bevel else (2,):
                j = (i + 1) % 4
                face([E[i], E[j], I[j], I[i]], back, tuple(c * (1.25 if i == 2 else .85) for c in col))


KEY = [(-3, -3, 7, 1), (3, -3, 1, 7), (-3, 3, 7, 1), (-3, -1, 1, 5), (-3, -1, 5, 1), (1, -1, 1, 3), (-1, 1, 3, 1)]


def key(x, y, z, yaw, s=.07):
    """The labyrinth key in bronze on the face of a wall."""
    at = At(x, y, z, yaw)
    for i, (a, b, w, h) in enumerate(KEY):
        slip((a + (w - 1) / 2) * s, (b + (h - 1) / 2) * s, i * .003, w * s, h * s, .05, tone(BRASS_HI, .04), 'metal', at)


def leaf(x, y, z, s, way=None):
    """One leaf, both sides: a kite bent along its middle."""
    a, e = rng.uniform(0, TAU), rng.uniform(.2, .9)
    d = Vector((math.cos(a) * e, rng.uniform(-.2, .8), math.sin(a) * e)) if way is None else Vector(way) + Vector((rng.uniform(-.7, .7), rng.uniform(-.7, .3), rng.uniform(-.7, .7)))
    d.normalize()
    w = d.cross(Vector((rng.uniform(-.3, .3), 1, rng.uniform(-.3, .3)))).normalized()
    o, col = Vector((x, y, z)), tone(rng.choice(LEAF), .15)
    n = d.cross(w).normalized()
    P = [o, o + d * s * .5 + w * s * .34 + n * s * .1, o + d * s, o + d * s * .5 - w * s * .34 + n * s * .1]
    raw([tuple(p) for p in P], col, 'cloth')
    raw([tuple(p) for p in P[::-1]], tuple(c * .8 for c in col), 'cloth')


def flower(x, y, z, s, col, up=(0, 1, 0)):
    n = Vector(up).normalized()
    u = n.cross(Vector((.3, .2, 1))).normalized()
    w = n.cross(u)
    o = Vector((x, y, z))
    ring = lambda r, h, m, t=0: [tuple(o + (u * math.sin((i + t) / m * TAU) + w * math.cos((i + t) / m * TAU)) * r + n * h) for i in range(m)]
    for i in range(5):  # petals
        a, b, c = (i - .42) / 5 * TAU, i / 5 * TAU, (i + .42) / 5 * TAU
        q = lambda t, r, h: tuple(o + (u * math.sin(t) + w * math.cos(t)) * r + n * h)
        face([tuple(o), q(a, s * .75, s * .12), q(b, s, s * .2), q(c, s * .75, s * .12)], tuple(o - n), tone(col, .1), 'cloth')
    face(ring(s * .26, s * .2, 5), tuple(o - n), GOLD, 'cloth')


def bush(x, y, z, size=1.0, bloom=True):
    col = rng.choice(FLOWERS)
    for _ in range(int(20 * size)):
        a, r = rng.uniform(0, TAU), rng.uniform(0, .26) * size
        leaf(x + math.sin(a) * r, y + rng.uniform(.0, .16) * size, z + math.cos(a) * r, rng.uniform(.13, .22), (math.sin(a) * .7, .8, math.cos(a) * .7))
    for _ in range(int(5 * size) if bloom else 0):
        a, r = rng.uniform(0, TAU), rng.uniform(.03, .24) * size
        flower(x + math.sin(a) * r, y + rng.uniform(.18, .27) * size, z + math.cos(a) * r, rng.uniform(.06, .085), col, (math.sin(a) * .5, 1, math.cos(a) * .5))


def ivy(x, y, z, out, drop):
    """Down the face of a wall from its cap; `out` is the way the wall faces."""
    sx, sz = -out[1], out[0]
    col = rng.choice(FLOWERS) if rng.random() < .6 else None
    for strand in range(3):
        w = (strand - 1) * .17 + rng.uniform(-.05, .05)
        n = int(drop * rng.uniform(.6, 1) / .085)
        for i in range(n):
            w += rng.uniform(-.035, .035)
            px, pz = x + sx * w + out[0] * .035, z + sz * w + out[1] * .035
            leaf(px, y - i * .085, pz, rng.uniform(.1, .16), (out[0] * .8 + sx * rng.uniform(-1, 1), -.35, out[1] * .8 + sz * rng.uniform(-1, 1)))
            if col and i % 4 == 2:
                flower(px + out[0] * .05, y - i * .085, pz + out[1] * .05, .05, col, (out[0], .4, out[1]))


# ---------------------------------------------------------------------------
# Pieces
# ---------------------------------------------------------------------------
SOLID = []  # what gophers bump into, printed at the end of a build
LANDING = 5.6


def solid(x, z, hx, hz, top):
    SOLID.append((round(x, 2), round(z, 2), round(hx, 2), round(hz, 2), round(top, 2)))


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


# ---------------------------------------------------------------------------
# Into Blender: one object for each finish, soft dark baked into the corners
# ---------------------------------------------------------------------------
def assemble(name, inlay=None):
    objs = {}
    for kind, (verts, faces, cols) in bag.items():
        if not faces:
            continue
        me = bpy.data.meshes.new(f'{name} {kind}')
        me.from_pydata(verts, [], faces)
        m = bpy.data.materials.new(f'{name} {kind}')
        m.use_nodes = True
        p = m.node_tree.nodes['Principled BSDF']
        if kind in GLOW:
            rgb = (*linear(GLOW[kind][0]), 1)
            p.inputs['Base Color'].default_value = rgb
            p.inputs['Emission Color'].default_value = rgb
            p.inputs['Emission Strength'].default_value = GLOW[kind][1]
        else:
            p.inputs['Metallic'].default_value, p.inputs['Roughness'].default_value = FINISH[kind]
            tint = me.color_attributes.new('Tint', 'FLOAT_COLOR', 'CORNER')
            for poly, col in zip(me.polygons, cols):
                for li in poly.loop_indices:
                    tint.data[li].color = (*col, 1)
            vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
            vc.layer_name = 'Tint'
            m.node_tree.links.new(vc.outputs['Color'], p.inputs['Base Color'])
        me.materials.append(m)
        o = bpy.data.objects.new(f'{name} {kind}', me)
        bpy.context.scene.collection.objects.link(o)
        objs[kind] = o

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.world = bpy.data.worlds.new('Air')
    scene.world.light_settings.distance = 1.6
    for kind in FINISH:
        if kind not in objs:
            continue
        o, me = objs[kind], objs[kind].data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        tint, ao = me.color_attributes['Tint'], me.color_attributes['AO']
        where = [me.vertices[l.vertex_index].co for l in me.loops]
        for a, t, p in zip(ao.data, tint.data, where):
            k = .3 + .7 * min(1, a.color[0] * 1.15)
            if inlay and inlay(-p.x, p.z, -p.y):
                k = max(k, .94)  # layers a few millimetres apart, which are not corners
            t.color = (t.color[0] * k, t.color[1] * k, t.color[2] * min(1, k * 1.04), 1)
        me.color_attributes.remove(ao)
        me.color_attributes.active_color = me.color_attributes['Tint']
    return objs


def cloud(name, x, y, z, puffs, flat_=.4, fine=.4):
    """White and soft: `puffs` are (x, z, radius) or (x, z, radius, height) round its middle."""
    scene = bpy.context.scene
    mb = bpy.data.metaballs.new(name)
    mb.resolution = mb.render_resolution = fine
    o = bpy.data.objects.new(name, mb)
    scene.collection.objects.link(o)
    o.location = point((x, y, z))
    o.scale = (1, 1, flat_)
    for u, v, r, *h in puffs:
        e = mb.elements.new()
        e.co, e.radius = (-u, -v, h[0] if h else 0), r
    white = bpy.data.materials.new(name)
    white.use_nodes = True
    white.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*linear('#e4ecf8'), 1)
    white.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
    mb.materials.append(white)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.shade_smooth()


def export(stem):
    path = OUT / f'{stem}.glb'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / f'{stem}.blend'), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_apply=True, export_animations=False, export_cameras=False, export_lights=False,
                              export_yup=True, export_vertex_color='MATERIAL')
    pack(path)
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    print('BUILT', path.name, path.stat().st_size, len(objects), 'meshes', sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons), 'triangles')


def pack(path):
    """Blender writes 32 bytes and more a corner. A colour fits in four and a facet's normal in four, which halves
    the file; places stay as they are."""
    import struct
    import numpy as np
    raw_ = path.read_bytes()
    n = struct.unpack('<I', raw_[12:16])[0]
    doc, blob = json.loads(raw_[20:20 + n]), raw_[28 + n:]
    kinds = {5126: ('<f4', 1), 5123: ('<u2', 65535), 5121: ('u1', 255), 5125: ('<u4', 1)}
    wide = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}

    def read(i):
        a = doc['accessors'][i]
        v, (t, top) = doc['bufferViews'][a['bufferView']], kinds[a['componentType']]
        d = np.frombuffer(blob, t, a['count'] * wide[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
        return d.astype('f8') / top if a.get('normalized') else d
    out, views, accs = b'', [], []

    def put(d, comp, kind, target, **more):
        nonlocal out
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': d.nbytes, 'target': target})
        out += d.tobytes() + b'\0' * (-d.nbytes % 4)
        accs.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(d), 'type': kind, **more})
        return len(accs) - 1
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            at = prim['attributes']
            pos = read(at['POSITION']).astype('<f4')
            new = {'POSITION': put(pos, 5126, 'VEC3', 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist())}
            nor = np.c_[np.round(read(at['NORMAL']) * 127), np.zeros(len(pos))].astype('i1')
            new['NORMAL'] = put(nor, 5120, 'VEC3', 34962, normalized=True)
            views[-1]['byteStride'] = 4
            if 'COLOR_0' in at:
                col = read(at['COLOR_0'])
                col = np.c_[col[:, :3], np.ones(len(pos))]
                new['COLOR_0'] = put(np.round(col * 255).astype('u1'), 5121, 'VEC4', 34962, normalized=True)
            idx = read(prim['indices']).astype('<u4' if len(pos) > 65535 else '<u2')
            prim.update(attributes=new, indices=put(idx, 5125 if len(pos) > 65535 else 5123, 'SCALAR', 34963))
    doc.update(accessors=accs, bufferViews=views, buffers=[{'byteLength': len(out)}])
    for k in ('extensionsUsed', 'extensionsRequired'):
        doc[k] = sorted({*doc.get(k, []), 'KHR_mesh_quantization'})
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(out)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out), b'BIN\0') + out)


def pictures(stem, views, keep=()):
    """{name: ((eye), (look at), lens)} in game space. Those named in `keep` go to previews/, the rest beside the temp files."""
    scene = bpy.context.scene
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.2, .05, (.75, .25, .5)
    scene.collection.objects.link(sun)
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.36, .55, .85, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .75
    cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1000, 640
    scene.cycles.samples, scene.cycles.use_denoising = 24, True
    scene.view_settings.view_transform = 'Standard'
    for name, (eye, look, lens) in views.items():
        cam.location = point(eye)
        to = Vector(point(look)) - cam.location
        cam.rotation_euler, cam.data.lens = to.to_track_quat('-Z', 'Y').to_euler(), lens
        scene.render.filepath = str((OUT / 'previews' if name in keep else Path(bpy.app.tempdir).parent) / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('PREVIEW', scene.render.filepath)
