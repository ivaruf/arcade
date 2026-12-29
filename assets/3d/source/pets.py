"""The five pets: Pip the rabbit, Noodle the axolotl, Nyan Cat, Puff the dragon and Mochi the capybara.

Run with Blender --background --python assets/3d/source/pets.py [-- photos]
Writes pets.glb, and with `photos` the pictures on the cards in the picker (assets/pets/*.webp, "none" being the gopher alone).

Every part is a handful of balls and blocks melted into one skin (voxel remesh, smoothed), painted by where a point is, so a
belly fades into a back and a cheek blushes. Two finishes for all five: fur, and gloss for eyes, noses and icing.

CONTRACT with js/pets.js. A pet is an empty named after its id, feet at y = 0 and facing +z. Under it "<id> body", and under
that the parts the runtime swings round their own origin: "<id> foot N", "<id> ear N", "<id> wing N", "<id> tail". Points are
in game space (x, y up, z), turned on the way into Blender like every island.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from facets import OUT, linear as L, pack, point  # noqa: E402

rng = random.Random(5)
MATS = {}
for kind, rough in (('fur', .82), ('gloss', .22)):
    m = MATS[kind] = bpy.data.materials.new(f'Pet {kind}')
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = rough, 0
    vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Tint'
    m.node_tree.links.new(vc.outputs['Color'], p.inputs['Base Color'])


# ---------------------------------------------------------------------------
# Paint
# ---------------------------------------------------------------------------
def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def soft(lo, hi, v):
    t = max(0, min(1, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)


def near(p, c, r, edge=.35):
    """1 inside the ellipsoid, fading out past it."""
    d = math.sqrt(sum(((a - b) / q) ** 2 for a, b, q in zip(p, c, r)))
    return 1 - soft(1 - edge, 1 + edge, d)


# ---------------------------------------------------------------------------
# Shapes: ('ball', middle, radii[, turn]) and ('block', middle, half sizes[, turn])
# ---------------------------------------------------------------------------
def select(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def modify(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items():
        setattr(m, a, v)
    select(o)
    bpy.ops.object.modifier_apply(modifier=m.name)


def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    return objs[0]


def shape(kind, c, r, turn=(0, 0, 0), seg=24):
    if kind == 'ball':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=1)
    else:
        bpy.ops.mesh.primitive_cube_add(size=2)
    o = bpy.context.object
    from mathutils import Euler
    e = Euler(turn)
    for v in o.data.vertices:
        # Blender's z is the ball's pole; stand it up, then place it in game space.
        q = Vector((v.co.x * r[0], v.co.z * r[1], v.co.y * r[2]))
        q.rotate(e)
        v.co = point(q + Vector(c))
    o.data.flip_normals()
    return o


def tint(o, paint, kind):
    me = o.data
    me.materials.clear()
    me.materials.append(MATS[kind])
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    t = me.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    for v, d in zip(me.vertices, t.data):
        q = (-v.co.x, v.co.z, -v.co.y)
        d.color = (*(paint(q) if callable(paint) else paint), 1)
    select(o)
    bpy.ops.object.shade_smooth()
    return o


def skin(shapes, paint, tris, voxel=.014, smooth=6, kind='fur'):
    o = join([shape(*s) for s in shapes])
    select(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    modify(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    if smooth:
        modify(o, 'SMOOTH', factor=.6, iterations=smooth)
    have = sum(len(f.vertices) - 2 for f in o.data.polygons)
    if have > tris:
        modify(o, 'DECIMATE', ratio=tris / have)
    return tint(o, paint, kind)


def bead(c, r, col, kind='gloss', turn=(0, 0, 0), seg=10):
    """A small thing on its own: an eye, a sprinkle, a freckle."""
    o = shape('ball', c, r, turn, seg)
    select(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return tint(o, col, kind)


def chain(P, r0, r1, flat=1.0):
    """Balls along a line, thick to thin."""
    out = []
    for i, (a, b) in enumerate(zip(P, P[1:])):
        n = max(4, math.ceil(math.dist(a, b) / max(r0, r1) / .6))
        for k in range(n):
            t = (i + k / n) / (len(P) - 1)
            r = r0 + (r1 - r0) * t
            out.append(('ball', [p + (q - p) * k / n for p, q in zip(a, b)], (r, r, r * flat), (0, 0, 0), 12))
    out.append(('ball', P[-1], (r1, r1, r1 * flat), (0, 0, 0), 12))
    return out


INK, WHITE = L('#1a2230'), (1, 1, 1)


def eyes(x, y, z, r, iris, lid=None, out=.35):
    """A pair, dark over a coloured lower half, two lights in each."""
    made = []
    for s in (-1, 1):
        def look(p, s=s):
            v = (p[1] - y) / r
            if lid and v > .12:
                return lid
            return mix(iris, INK, max(soft(-.75, -.15, v), 1 - soft(.55, .85, math.hypot((p[0] - s * x) / r / .8, v))))
        made.append(bead((s * x, y, z), (r * .8, r, r * .42), look, turn=(0, s * out, 0), seg=18))
        if not lid:
            made.append(bead((s * x - r * .22, y + r * .38, z + r * .36), (r * .25, r * .29, r * .1), WHITE, turn=(0, s * out, 0), seg=8))
        made.append(bead((s * x + r * .24, y - r * (.36 if not lid else .1), z + r * .38), (r * .12, r * .13, r * .06), WHITE, turn=(0, s * out, 0), seg=6))
    return made


def smile(w, y, z, dip=.02, r=.0065, back=.02):
    """A line of ink, both corners up."""
    n = 9
    P = [((i / (n - 1) - .5) * w, y + dip * ((i / (n - 1) * 2 - 1) ** 2), z - back * ((i / (n - 1) * 2 - 1) ** 2)) for i in range(n)]
    return [bead(p, (w / n * .8, r, r), INK, seg=6) for p in P]


# ---------------------------------------------------------------------------
# Putting a pet together
# ---------------------------------------------------------------------------
PETS = {}


class Pet:
    def __init__(self, id_):
        self.id, self.nodes = id_, []
        self.root = bpy.data.objects.new(id_, None)
        bpy.context.scene.collection.objects.link(self.root)
        self.body = None
        PETS[id_] = self

    def part(self, name, meshes, pivot=(0, 0, 0)):
        """`meshes` become one node hung from the body (or, being the body, from the pet), turning round `pivot`."""
        o = join(meshes)
        o.name = o.data.name = f'{self.id} {name}'
        at = Vector(point(pivot))
        for v in o.data.vertices:
            v.co -= at
        o.parent = self.body or self.root
        o.location = at
        if name == 'body':
            self.body = o
        self.nodes.append(o)


def sail(o, tips, paint):
    """The skin between a wing's fingers, its edge drawn in between them; both sides."""
    rim = [o + (tips[0] - o) * k / 4 for k in range(1, 5)]
    for a, b in zip(tips, tips[1:]):
        for k in range(1, 7):
            t = k / 6
            q = a + (b - a) * t
            rim.append(q + (o - q) * .2 * math.sin(t * math.pi))
    rows = 5
    V = [o] + [o + (q - o) * j / rows + Vector((0, 0, -.03 * math.sin(j / rows * math.pi))) for q in rim for j in range(1, rows + 1)]
    n, F = len(rim), []
    for i in range(n - 1):
        a, b = 1 + i * rows, 1 + (i + 1) * rows
        F.append((0, a, b))
        for j in range(rows - 1):
            F += [(a + j, a + j + 1, b + j + 1), (a + j, b + j + 1, b + j)]
    me = bpy.data.meshes.new('sail')
    me.from_pydata([point(v) for v in V], [], F)
    x = bpy.data.objects.new('sail', me)
    bpy.context.scene.collection.objects.link(x)
    modify(x, 'SOLIDIFY', thickness=.008, offset=0)
    return tint(x, paint, 'fur')


def paws(pet, spots, size, col, toe, n=3):
    for i, (x, y, z) in enumerate(spots):
        w, h, d = size
        S = [('ball', (x, y, z), size)] + [('ball', (x + (k - (n - 1) / 2) * w * .62, y - h * .2, z + d * .78), (w * .36, h * .62, d * .38)) for k in range(n)]
        pet.part(f'foot {i}', [skin(S, lambda p, z=z: mix(col, toe, soft(z + d * .45, z + d * .85, p[2])), 320, .011, 3)], (x, y + h * .6, z - d * .3))


def pip():
    pet = Pet('pip')
    fur, deep, pale, cream, pink = L('#6fdcb4'), L('#3fae8c'), L('#9bf0cf'), L('#fff3d9'), L('#f6a5b4')

    def coat(p):
        c = mix(fur, deep, .75 * soft(.02, -.22, p[2]))
        c = mix(c, pale, .7 * soft(.7, .86, p[1]))
        c = mix(c, cream, near(p, (0, .3, .19), (.15, .19, .13)))
        c = mix(c, cream, near(p, (0, .565, .27), (.15, .085, .13)))
        for s in (-1, 1):
            c = mix(c, pink, .85 * near(p, (s * .205, .59, .2), (.055, .04, .09), .6))
        return c
    body = [('ball', (0, .27, -.03), (.215, .24, .19)), ('ball', (0, .4, 0), (.15, .15, .13)),
            ('ball', (0, .66, .04), (.265, .215, .21)), ('ball', (0, .59, .19), (.1, .07, .08))]
    for s in (-1, 1):
        body += [('ball', (s * .13, .59, .11), (.13, .11, .12)), ('ball', (s * .068, .57, .215), (.072, .055, .055)),
                 ('ball', (s * .185, .355, .08), (.06, .1, .07), (.5, 0, s * .35)), ('ball', (s * .13, .3, .165), (.05, .045, .05)),
                 ('ball', (s * .16, .16, .02), (.12, .13, .15))]
    M = [skin(body, coat, 3400)]
    M += eyes(.128, .69, .222, .068, L('#3f8f6a'))
    M += [bead((0, .607, .283), (.03, .021, .018), L('#ee7f98'))]
    M += [bead((s * .03, .553, .268), (.034, .0065, .008), INK, turn=(0, 0, s * .35), seg=8) for s in (-1, 1)]
    M += [bead((0, .528, .262), (.024, .024, .009), WHITE, seg=8)]
    for i in range(5):
        a = i / 5 * math.tau
        M += [bead((-.16 + math.sin(a) * .032, .835 + math.cos(a) * .032, .165), (.024, .024, .012), L('#ffd1dd'), 'fur', seg=8)]
    M += [bead((-.16, .835, .175), (.018, .018, .012), L('#ffc94d'), seg=8)]
    pet.part('body', M)
    for i, s in enumerate((-1, 1)):
        S = []
        for k in range(33):  # a leaf: narrow, broad, to a point that tips over
            t = k / 32
            w = .092 * math.sin(math.pi * min(1, .1 + t * .9) ** .82) + .012
            S.append(('ball', (s * (.13 + .13 * t + .05 * t * t), .8 + .42 * t, .02 - .03 * t + .1 * t ** 4), (w, .045, .024 - .008 * t), (0, 0, -s * .3), 14))

        def leaf(p, s=s):
            t = (p[1] - .8) / .42
            mid = s * (.13 + .13 * t + .05 * max(0, t) ** 2)
            c = mix(fur, deep, .5 * soft(.7, 1, t))
            inner = soft(.0, .02, p[2] - (.02 - .03 * t + .1 * max(0, t) ** 4)) * near((p[0], p[1]), (mid, 1.0), (.062, .2), .25)
            c = mix(c, L('#c8f59a'), inner)
            vein = min(abs(p[0] - mid), abs(((p[1] - abs(p[0] - mid) * 1.1) * 14) % 1 - .5) * .035)
            return mix(c, L('#58b266'), inner * (1 - soft(.004, .012, vein)))
        pet.part(f'ear {i}', [skin(S, leaf, 1100, .0085, 3)], (s * .13, .82, .02))
    paws(pet, ((-.15, .07, .07), (.15, .07, .07)), (.085, .068, .15), fur, cream)
    pet.part('tail', [skin([('ball', (0, .22, -.25), (.085,) * 3)] + [('ball', (math.sin(k * 2.4) * r * .062, .22 + (1 - k / 6.5) * .062, -.25 - math.cos(k * 2.4) * r * .062), (.042,) * 3) for k in range(14) for r in (math.sqrt(max(0, 1 - (1 - k / 6.5) ** 2)),)], cream, 420, .014, 2)], (0, .22, -.2))


def noodle():
    pet = Pet('noodle')
    fur, deep, pale, pink, hot = L('#c3a4f5'), L('#8d6bd6'), L('#fbe6f3'), L('#ff9fcb'), L('#f0569b')

    def coat(p):
        c = mix(deep, fur, soft(-.45, .1, p[2]) * .6 + .4 * (1 - soft(.3, .5, p[1])))
        c = mix(c, pale, soft(.2, .1, p[1]))
        c = mix(c, pale, near(p, (0, .25, .4), (.24, .07, .16)))
        for s in (-1, 1):
            c = mix(c, pink, .9 * near(p, (s * .245, .3, .33), (.06, .04, .1), .6))
        return c
    body = [('ball', (0, .21, -.1), (.2, .155, .3)), ('ball', (0, .24, .08), (.21, .15, .17)), ('ball', (0, .35, .22), (.3, .185, .2)),
            ('ball', (0, .3, .32), (.24, .115, .13)), ('ball', (0, .19, -.36), (.12, .11, .14))]
    for s in (-1, 1):
        body += [('ball', (s * .2, .3, .22), (.12, .11, .14)), ('ball', (s * .19, .12, .12), (.06, .06, .06)), ('ball', (s * .17, .12, -.26), (.06, .06, .06))]
    M = [skin(body, coat, 3400)]
    M += eyes(.17, .395, .385, .068, L('#7b3fc4'))
    # laughing, with a tongue
    M += [bead((0, .275, .438), (.075, .04, .014), L('#5a2a52'), seg=14), bead((0, .258, .447), (.045, .02, .012), L('#ff7fa5'), seg=10)]
    M += smile(.2, .292, .442, .012, back=.018)
    for x, y, z, r in ((.0, .53, .2, .022), (.06, .52, .12, .016), (-.07, .525, .15, .018), (.02, .43, -.02, .02), (-.08, .36, -.12, .018), (.09, .35, -.2, .016), (-.03, .34, -.26, .02)):
        M += [bead((x, y, z), (r, .01, r), deep, 'fur', seg=8)]
    # the fin down the back
    M += [skin([('ball', (0, .39 - .055 * k - .01 * k * k, -.06 - k * .09), (.013, .07 - .004 * k, .065)) for k in range(4)], lambda p: mix(hot, pink, soft(.3, .45, p[1])), 420, .009, 2)]
    pet.part('body', M)
    for i, s in enumerate((-1, 1)):
        made = []
        for k, (dx, dy, dz, long) in enumerate(((.62, .85, -.1, .3), (1, .3, -.2, .32), (.95, -.25, -.25, .26))):
            d = Vector((s * dx, dy, dz)).normalized()
            up = Vector((-d.y * s, abs(d.x), 0)).normalized()
            o = Vector((s * .25, .37 - k * .05, .2 - k * .02))
            P = [o + d * long * t + up * .05 * t * t for t in (0, .33, .66, 1)]
            S = chain(P, .027, .014)
            for j in range(1, 7):
                t = j / 6.5
                q = o + d * long * t + up * .05 * t * t
                for e in (-1, 1):
                    f = q + up * e * (.05 + .02 * math.sin(t * math.pi)) + d * .035
                    S += chain([q, f], .012, .013)
            made.append(skin(S, lambda p, o=o, long=long: mix(L('#e879b8'), hot, soft(.02, long * .55, math.hypot(p[0] - o.x, p[1] - o.y))) if math.hypot(p[0] - o.x, p[1] - o.y) < long * .62 else mix(hot, L('#ffb6d6'), soft(long * .62, long * 1.05, math.hypot(p[0] - o.x, p[1] - o.y))), 620, .0095, 2))
        pet.part(f'ear {i}', made, (s * .25, .32, .19))
    paws(pet, ((-.23, .055, .16), (.23, .055, .16), (-.2, .055, -.24), (.2, .055, -.24)), (.07, .052, .08), fur, pink)
    S = chain([(0, .19, -.4), (.02, .18, -.55), (.06, .2, -.7), (.1, .25, -.82)], .1, .02)
    F = [('ball', (.02 + .05 * t, .2 + .05 * t, -.5 - .34 * t), (.014, .1 + .05 * math.sin(t * math.pi), .07)) for t in (0, .2, .4, .6, .8, 1)]
    pet.part('tail', [skin(S, lambda p: mix(deep, fur, .5), 420, .013, 3), skin(F, lambda p: mix(hot, L('#ffc2dc'), soft(.02, .12, abs(p[1] - .21))), 560, .01, 2)], (0, .19, -.38))


def nyan():
    pet = Pet('nyan')
    grey, dark, light = L('#a3a9b6'), L('#7c8391'), L('#d5dae3')
    crust, toast, icing, hot = L('#f7d08a'), L('#c98743'), L('#ff9fdc'), L('#f56ec0')
    c0, half = (0, .37, -.1), (.235, .215, .34)

    def baked(p):
        e = sorted(abs(a - b) / h for a, b, h in zip(p, c0, half))
        return mix(crust, toast, .85 * soft(.72, 1.0, e[1]))
    tart = skin([('block', c0, half)], baked, 1300, .02, 9)
    # icing over the top and down both sides, dripping
    S = [('block', (0, .575, -.1), (.19, .035, .295))]
    for s in (-1, 1):
        S += [('block', (s * .232, .44, -.1), (.022, .13, .285))]
        for k in range(6):
            z, h = -.345 + k * .098, (.1, .16, .07, .15, .11, .17)[k]
            S += [('ball', (s * .234, .33 - h * .45, z), (.026, h * .55, .045))]
        S += [('block', (s * .2, .56, -.1), (.04, .04, .29))]
    M = [tart, skin(S, lambda p: mix(hot, icing, soft(.2, .5, p[1])), 2000, .013, 4, 'gloss')]
    tints = [L(h) for h in ('#ff4f7b', '#ffd23f', '#5fd3ff', '#8be36a', '#b678ff', '#ffffff')]
    for i in range(34):  # sprinkles
        a = rng.uniform(0, math.pi)
        if i % 3 == 0:
            c, r = (rng.uniform(-.15, .15), .622, rng.uniform(-.34, .12)), (.03, .009, .01)
        else:
            c, r = ((1 if i % 2 else -1) * .264, rng.uniform(.33, .54), rng.uniform(-.34, .13)), (.009, .03, .01)
        M += [bead(c, r, tints[i % 6], turn=(0, a, 0) if i % 3 == 0 else (a, 0, 0), seg=6)]

    def face(p):
        c = mix(grey, dark, .6 * soft(.5, .62, p[1]))
        c = mix(c, light, near(p, (0, .335, .56), (.12, .065, .1)))
        for s in (-1, 1):
            c = mix(c, L('#ff9fb8'), .95 * near(p, (s * .205, .35, .46), (.05, .038, .1), .5))
            c = mix(c, L('#ffb3cf'), near(p, (s * .17, .625, .4), (.035, .055, .05), .4))
        return c
    H = [('ball', (0, .4, .34), (.265, .205, .17)), ('ball', (0, .345, .44), (.13, .085, .08))]
    for s in (-1, 1):
        H += [('ball', (s * .16, .36, .38), (.12, .12, .12)), ('ball', (s * .055, .335, .49), (.06, .048, .045))]
        H += [('ball', (s * (.165 + .012 * k), .55 + .03 * k, .35), (.08 - .014 * k, .042, .042 - .005 * k)) for k in range(5)]
    M += [skin(H, face, 2500, .0125, 4)]
    M += eyes(.125, .435, .492, .062, L('#3a4a7a'))
    M += [bead((0, .372, .538), (.022, .015, .013), L('#ff7fa0'))]
    M += [bead((s * .028, .325, .533), (.031, .0065, .008), INK, turn=(0, 0, s * .4), seg=8) for s in (-1, 1)]
    for s in (-1, 1):
        for k in (-1, 1):
            M += [bead((s * .29, .35 + k * .018, .44), (.075, .004, .004), dark, 'fur', (0, s * .35, s * k * .12), 6)]
    pet.part('body', M)
    paws(pet, ((-.155, .1, .18), (.155, .1, .18), (-.155, .1, -.33), (.155, .1, -.33)), (.075, .1, .08), grey, light)
    P = [(0, .37, -.43), (.02, .39, -.56), (.07, .47, -.66), (.08, .58, -.68), (.03, .66, -.65)]
    pet.part('tail', [skin(chain(P, .055, .045), lambda p: mix(light if p[1] > .59 else grey, dark, .7 * (soft(.3, .45, abs(((p[1] - p[2]) * 7) % 1 - .5)) if p[1] < .59 else 0)), 620, .0125, 3)], (0, .37, -.42))


def puff():
    pet = Pet('puff')
    red, deep, belly, horn, gold = L('#ff8a5c'), L('#d9503f'), L('#ffe3a3'), L('#fff0cf'), L('#ffc14a')

    def coat(p):
        c = mix(red, deep, .85 * soft(0, -.2, p[2]))
        c = mix(c, L('#ffa776'), .6 * soft(.68, .84, p[1]))
        b = near(p, (0, .28, .17), (.145, .22, .12), .18)
        c = mix(c, belly, b)
        c = mix(c, belly, .75 * near(p, (0, .53, .28), (.12, .045, .14)))
        for s in (-1, 1):
            c = mix(c, L('#ff6f7d'), .8 * near(p, (s * .2, .58, .2), (.05, .038, .09), .6))
        return c
    body = [('ball', (0, .26, -.03), (.22, .24, .19)), ('ball', (0, .44, .01), (.14, .14, .12)), ('ball', (0, .67, .05), (.235, .2, .2)),
            ('ball', (0, .585, .2), (.145, .09, .12)), ('ball', (0, .17, -.18), (.13, .12, .13))]
    for s in (-1, 1):
        body += [('ball', (s * .12, .61, .12), (.12, .1, .12)), ('ball', (s * .06, .625, .29), (.04, .034, .035)),
                 ('ball', (s * .19, .37, .08), (.05, .09, .055), (.7, 0, s * .5)), ('ball', (s * .15, .31, .165), (.045, .04, .045)),
                 ('ball', (s * .16, .15, .02), (.11, .13, .14))]
    M = [skin(body, coat, 3600)]
    M += eyes(.125, .72, .205, .068, L('#3fae6b'))
    M += [bead((s * .058, .635, .32), (.011, .009, .008), deep, seg=8) for s in (-1, 1)]
    M += smile(.17, .56, .318, .028, back=.05)
    M += [bead((s * .055, .553, .305), (.012, .02, .01), WHITE, seg=6) for s in (-1, 1)]
    for s in (-1, 1):  # horns, ringed
        P = [(s * .1, .84, .0), (s * .125, .91, -.03), (s * .14, .97, -.08), (s * .135, 1.01, -.14)]
        M += [skin(chain(P, .042, .012), lambda p: mix(gold, horn, soft(.84, .93, p[1])), 260, .01, 1)]
        M += [skin([('ball', (s * (.24 + .03 * k), .66 + .012 * k, -.02 - .02 * k), (.045, .05 - .011 * k, .016)) for k in range(4)], lambda p: mix(red, gold, soft(.24, .33, abs(p[0]))), 220, .0095, 2)]
    for y, z, r in ((.86, .0, .05), (.8, -.12, .055), (.67, -.18, .055), (.52, -.17, .055), (.38, -.235, .06), (.24, -.31, .055)):  # down the back
        a = math.atan2(y - .5, -z)
        M += [bead((0, y + .01, z - .012), (.018, r, r * .72), gold, 'fur', (-.9 + a * .5, 0, 0), 8)]
    pet.part('body', M)
    paws(pet, ((-.15, .06, .1), (.15, .06, .1)), (.085, .062, .125), red, horn)
    for i, s in enumerate((-1, 1)):
        o = Vector((s * .1, .46, -.15))
        tips = [Vector((s * .34, .86, -.24)), Vector((s * .6, .8, -.32)), Vector((s * .62, .55, -.34)), Vector((s * .42, .36, -.28))]
        B = chain([o, tips[0]], .03, .022)
        for t in tips[1:]:
            B += chain([tips[0] if t is tips[1] else o + (tips[0] - o) * .45, t], .018, .009)
        pet.part(f'wing {i}', [skin(B, deep, 620, .009, 2), sail(o, tips, lambda p, o=o: mix(L('#ff9f4a'), L('#ffe08a'), soft(.12, .45, abs(p[0] - o.x))))], tuple(o))
    P = [(0, .15, -.26), (.05, .11, -.42), (.14, .11, -.54), (.22, .18, -.6), (.25, .29, -.6)]
    T = [skin(chain(P, .095, .028), lambda p: mix(deep, red, soft(-.6, -.3, p[2])), 620, .0125, 3)]
    T += [skin([('ball', (.25 + s * .035, .375, -.6), (.055, .05, .02), (0, 0, s * .6)) for s in (-1, 1)] + [('ball', (.25, .33, -.6), (.045, .05, .02))], gold, 240, .01, 2)]  # a heart
    pet.part('tail', T, (0, .16, -.24))


def mochi():
    pet = Pet('mochi')
    fur, deep, pale = L('#b98455'), L('#7c5233'), L('#dcb283')

    def coat(p):
        c = mix(fur, deep, .5 * soft(.42, .56, p[1]) * soft(.1, -.05, p[2]))
        c = mix(c, pale, soft(.24, .1, p[1]))
        c = mix(c, deep, .8 * near(p, (0, .49, .58), (.12, .06, .07)))
        c = mix(c, pale, .7 * near(p, (0, .4, .48), (.14, .05, .14)))
        for s in (-1, 1):
            c = mix(c, L('#f08f7a'), .75 * near(p, (s * .17, .455, .4), (.06, .038, .09), .6))
        return mix(c, deep, .16 * soft(.2, .5, math.sin(p[0] * 60 + p[1] * 25) * math.sin(p[2] * 48)))
    body = [('ball', (0, .3, -.14), (.235, .215, .3)), ('ball', (0, .31, .04), (.215, .2, .2)), ('ball', (0, .42, .2), (.165, .16, .16)),
            ('ball', (0, .54, .3), (.185, .15, .18)), ('block', (0, .49, .44), (.105, .075, .1)), ('ball', (0, .28, -.4), (.1, .1, .06))]
    for s in (-1, 1):
        body += [('ball', (s * .1, .47, .36), (.1, .09, .12)), ('ball', (s * .055, .455, .53), (.06, .05, .04))]
        body += [('ball', (s * .145, .13, z), (.075, .1, .085)) for z in (.08, -.28)]
        body += [('ball', (s * .135, .655, .24), (.045, .055, .028), (0, 0, -s * .5))]
    M = [skin(body, coat, 3600)]
    M += eyes(.143, .56, .425, .045, L('#5a3a22'), lid=fur, out=.75)
    M += [bead((s * .034, .522, .556), (.017, .011, .01), INK, seg=8) for s in (-1, 1)]
    M += smile(.13, .432, .566, .016, back=.024)
    M += [bead((s * .138, .662, .262), (.024, .028, .01), L('#e79a86'), 'fur', (0, 0, -s * .5), 8) for s in (-1, 1)]
    # the mandarin nobody has managed to knock off
    M += [skin([('ball', (0, .75, .28), (.082, .07, .082))], lambda p: mix(L('#ff9a1f'), L('#ffb948'), soft(.7, .82, p[1])), 420, .012, 1, 'gloss')]
    M += [bead((0, .822, .28), (.01, .016, .01), deep, 'fur', seg=6), bead((.045, .832, .285), (.048, .008, .024), L('#58a845'), 'fur', (0, .3, .2), 8)]
    # and a scarf in the arcade's teal
    n = 16
    M += [skin([('ball', (math.sin(i / n * math.tau) * .17, .37 + .035 * math.cos(i / n * math.tau) * -1, .16 + math.cos(i / n * math.tau) * .155), (.045, .036, .045)) for i in range(n)]
               + [('ball', (.05, .3 - .045 * k, .335 + .004 * k), (.034, .035, .016)) for k in range(3)], lambda p: mix(L('#2f8f8f'), L('#f1e4c8'), soft(.3, .4, abs((p[1] * 11) % 1 - .5)) if p[1] < .31 else 0), 900, .0125, 2)]
    pet.part('body', M)
    paws(pet, ((-.145, .05, .1), (.145, .05, .1), (-.145, .05, -.27), (.145, .05, -.27)), (.065, .05, .075), deep, L('#4f3423'))
    pet.part('tail', [skin([('ball', (0, .3, -.455), (.035, .035, .035))], deep, 100, .012, 1)], (0, .3, -.44))


for build in (pip, noodle, nyan, puff, mochi):
    build()

# ---------------------------------------------------------------------------
# The soft dark under a chin, each on its own spot while it bakes
# ---------------------------------------------------------------------------
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.world = bpy.data.worlds.new('Air')
scene.world.light_settings.distance = .35
for i, pet in enumerate(PETS.values()):
    pet.root.location.x = i * 4
for pet in PETS.values():
    for o in pet.nodes:
        me = o.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        select(o)
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        t, ao = me.color_attributes['Tint'], me.color_attributes['AO']
        for a, b in zip(ao.data, t.data):
            k = .5 + .5 * min(1, a.color[0] * 1.15)
            b.color = (b.color[0] * k ** .85, b.color[1] * k, b.color[2] * k, 1)
        me.color_attributes.remove(ao)
        me.color_attributes.active_color = me.color_attributes['Tint']
for pet in PETS.values():
    pet.root.location.x = 0
    print(pet.id, sum(len(o.data.polygons) for o in pet.nodes), 'triangles or so,', sum(len(o.data.materials) for o in pet.nodes), 'slots')

path = OUT / 'pets.glb'
bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'pets.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_apply=True, export_animations=False,
                          export_cameras=False, export_lights=False, export_yup=True, export_vertex_color='MATERIAL')
pack(path)
print('BUILT', path.name, path.stat().st_size)

if 'photos' in sys.argv:
    folder = OUT.parent / 'pets'
    folder.mkdir(exist_ok=True)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(OUT / 'gopher-scarf.glb'))
    gopher = [o for o in bpy.data.objects if o not in before]
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .87, 1, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .8
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3, .3
    sun.rotation_euler = (Vector((0, 0, 0)) - Vector(point((2, 3, 3)))).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    scene.render.film_transparent = True
    f = scene.render.image_settings
    f.file_format, f.color_mode, f.quality = 'WEBP', 'RGBA', 86
    scene.render.resolution_x = scene.render.resolution_y = 256
    scene.cycles.samples, scene.cycles.use_denoising = 24, True
    scene.view_settings.view_transform = 'Standard'
    sets = {**{k: [p.root, *p.nodes] for k, p in PETS.items()}, 'none': gopher}
    for name, own in sets.items():
        for o in scene.objects:
            o.hide_render = o.type == 'MESH' and (o not in own or 'ScarfTail' in o.name)
        turn = -.55 if name != 'none' else 0
        P = [o.matrix_world @ Vector(c) for o in own if o.type == 'MESH' and 'ScarfTail' not in o.name for c in (v.co for v in o.data.vertices)]
        mid = Vector([(min(p[k] for p in P) + max(p[k] for p in P)) / 2 for k in range(3)])
        eye = Vector(point((math.sin(turn) * 5, 1.1, math.cos(turn) * 5)))
        cam.location = mid + eye
        cam.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.view_layer.update()
        inv = cam.matrix_world.inverted()
        Q = [inv @ p for p in P]
        cam.data.ortho_scale = 2.06 * max(max(abs(q.x) for q in Q), max(abs(q.y) for q in Q))
        scene.render.filepath = str(folder / f'{name}.webp')
        bpy.ops.render.render(write_still=True)
