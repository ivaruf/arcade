"""Spectacles: a floating festival ground for watching fireworks.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup
     -P assets/3d/source/spectacles_island.py

WHAT IT IS MEANT TO LOOK LIKE
  A warm timber boardwalk dressed like a travelling theatre: gilded edging,
  scalloped pink-and-cream valances, sagging jewel-coloured festoons and a
  blank chaser-bulb marquee. A striped pyro canopy, hollow mortar racks,
  star-stencilled shell crates, cable reel, plunger console, safety gear and
  twin searchlights tell the story around a painted celestial launch field.
  Violet rock strata taper beneath the deck into a cloud-hugged keel.

Game coordinates are x, y up, z; point() matches lobbots_island.py exactly.
The full x 4.5..14, z 25..34 walking rectangle is level at y=2.0. Deck
paint is at most .01 above it; edging and valance hang below. All geometry
stays within .3 of the rectangle. The entrance x 8..10.5, z 25..26.5 and
launch zone x 6.5..12, z 26..31.2 remain clear. No rocket pad is modelled:
rockets.js supplies it at (9.25,2,28.6). In the rocket band x 7.5..11,
above-deck props obey y <= 2.3+(z-29.1)/.95. The marquee is below 5.8;
its matte #141127 face is precisely x 7.55..10.95, y 3.8..4.9, z 32.90,
facing -z, unobstructed for the runtime's localised name at z 32.85.
No text, logos, prices, tickets or currency. No textures or exported lights,
cameras or animation. Names start 'Spectacles '. Seeded and reproducible.
Four vertex-coloured shading classes plus three glow colours; hard limits
45,000 triangles and 1,200,000 GLB bytes. Render-only camera/lights are
removed after the 1000x680 Eevee preview. Solid-prop blockers are at EOF.
"""
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent.parent
rng = random.Random(20261202)  # deterministic festival dressing

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.metaballs):
    for item in list(block):
        block.remove(item)


def point(x, y, z):
    """Game (x, y up, z) to Blender. The same mapping as every island here."""
    return Vector((-x, -z, y))


def linear(hex_):
    """sRGB hex to the linear floats Blender's base colour wants."""
    hex_ = hex_.lstrip('#')
    out = []
    for i in range(0, 6, 2):
        c = int(hex_[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def shade(hex_, k):
    """mech-draw.js shade(): toward white for k > 0, toward black for k < 0."""
    hex_ = hex_.lstrip('#')
    rgb = [int(hex_[i:i + 2], 16) for i in range(0, 6, 2)]
    if k >= 0:
        rgb = [round(c + (255 - c) * k) for c in rgb]
    else:
        rgb = [round(c * (1 + k)) for c in rgb]
    return '#' + ''.join(f'{c:02x}' for c in rgb)


MATS = {}


def mat(hex_, metal=0.0, rough=0.55, emit=0.0, name=None):
    key = (hex_, metal, rough, emit)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(name or f'Spectacles {hex_}')
    rgb = linear(hex_)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*rgb, 1)
        p.inputs['Emission Strength'].default_value = emit
    MATS[key] = m
    return m


def mesh_obj(name, verts, faces, material, smooth=False):
    name = "Spectacles " + name
    me = bpy.data.meshes.new(name)
    me.from_pydata([point(*v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    me.materials.append(material)
    return obj


def slab(name, outline, w0, w1, frame, material):
    """
    A polygon in a local (x, y) plane extruded from depth w0 to w1. `frame`
    turns local (x, y, w) into game space; that is how a 2D sprite plate
    becomes a 3D slab.
    """
    n = len(outline)
    verts = [frame(x, y, w0) for x, y in outline] + [frame(x, y, w1) for x, y in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return mesh_obj(name, verts, faces, material)


def box(name, centre, size, material, yaw=0.0, bevel=0.0):
    """Axis box in game space, optionally turned about y."""
    cx, cy, cz = centre
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    c, s = math.cos(yaw), math.sin(yaw)
    verts = []
    for dy in (-hy, hy):
        for dx, dz in ((-hx, -hz), (hx, -hz), (hx, hz), (-hx, hz)):
            verts.append((cx + dx * c + dz * s, cy + dy, cz - dx * s + dz * c))
    faces = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    obj = mesh_obj(name, verts, faces, material)
    if bevel:
        mod = obj.modifiers.new('Machined edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
        obj.modifiers.new('Corner normals', 'WEIGHTED_NORMAL')
    return obj


def tube(name, a, b, r0, material, r1=None, sides=12, smooth=True):
    """A (possibly tapered) cylinder between two game-space points."""
    r1 = r0 if r1 is None else r1
    A, B = Vector(a), Vector(b)
    axis = (B - A)
    if axis.length < 1e-6:
        axis = Vector((0, 1, 0))
    axis.normalize()
    ref = Vector((0, 1, 0)) if abs(axis.y) < 0.9 else Vector((1, 0, 0))
    u = axis.cross(ref).normalized()
    v = axis.cross(u).normalized()
    verts = []
    for P, r in ((A, r0), (B, r1)):
        for i in range(sides):
            t = i / sides * math.tau
            q = P + (u * math.cos(t) + v * math.sin(t)) * r
            verts.append(tuple(q))
    faces = [list(range(sides))[::-1], list(range(sides, 2 * sides))]
    faces += [[i, (i + 1) % sides, sides + (i + 1) % sides, sides + i] for i in range(sides)]
    return mesh_obj(name, verts, faces, material, smooth)


def ball(name, centre, radius, material, squash=(1, 1, 1), subdiv=1, jitter=0.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    for v in bm.verts:
        k = 1 + (rng.uniform(-jitter, jitter) if jitter else 0)
        v.co = Vector((v.co.x * squash[0] * k, v.co.y * squash[1] * k, v.co.z * squash[2] * k))
    verts = [(centre[0] + v.co.x, centre[1] + v.co.y, centre[2] + v.co.z) for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return mesh_obj(name, verts, faces, material, smooth=not jitter)


def disc(name, centre, radius, y, material, sides=20, inner=0.0):
    """A flat disc or ring lying on the deck at height y."""
    cx, cz = centre
    if inner:
        verts = []
        for i in range(sides):
            t = i / sides * math.tau
            verts.append((cx + math.cos(t) * radius, y, cz + math.sin(t) * radius))
            verts.append((cx + math.cos(t) * inner, y, cz + math.sin(t) * inner))
        faces = [[2 * i, 2 * ((i + 1) % sides), 2 * ((i + 1) % sides) + 1, 2 * i + 1] for i in range(sides)]
    else:
        verts = [(cx + math.cos(i / sides * math.tau) * radius, y, cz + math.sin(i / sides * math.tau) * radius)
                 for i in range(sides)]
        faces = [list(range(sides))]
    return mesh_obj(name, verts, faces, material)



TINT = 'Tint'
SHADING_CLASSES = {      # name: (metallic, roughness), in the runtime's terms
    'matte': (0.0, 0.85),
    'satin': (0.1, 0.45),
    'metal': (0.25, 0.45),
    'gloss': (0.0, 0.15),
}


def runtime_finish(metal, rough):
    """js/main.js: no environment map, so metals are dialled back."""
    return (0.25, max(rough, 0.42)) if metal > 0.25 else (metal, rough)


def shading_class(metal, rough):
    metal, rough = runtime_finish(metal, rough)
    if rough >= 0.65:
        return 'matte'
    if rough < 0.3:
        return 'gloss'
    return 'metal' if metal >= 0.2 else 'satin'


def consolidate(objs, label, rename=lambda n: n):
    """Join `objs` into one mesh per shading class plus one per glow.

    `label` prefixes the class materials ('<label> matte'); emissive pieces
    keep their own. Each object is named rename(its material's name).
    Returns the new objects."""
    class_mats = {}

    def class_material(cls):
        if cls not in class_mats:
            metal, rough = SHADING_CLASSES[cls]
            m = bpy.data.materials.new(f'{label} {cls}')
            m.use_nodes = True
            p = m.node_tree.nodes.get('Principled BSDF')
            p.inputs['Base Color'].default_value = (1, 1, 1, 1)
            p.inputs['Metallic'].default_value = metal
            p.inputs['Roughness'].default_value = rough
            vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
            vc.layer_name = TINT
            m.node_tree.links.new(vc.outputs['Color'], p.inputs['Base Color'])
            class_mats[cls] = m
        return class_mats[cls]

    def target(src):
        """(material, linear colour) a face painted with `src` becomes."""
        p = src.node_tree.nodes.get('Principled BSDF')
        rgb = tuple(p.inputs['Base Color'].default_value[:3])
        if p.inputs['Emission Strength'].default_value > 0:
            return src, rgb
        metal, rough = p.inputs['Metallic'].default_value, p.inputs['Roughness'].default_value
        cls = shading_class(metal, rough)
        k = (1 - runtime_finish(metal, rough)[0]) / (1 - SHADING_CLASSES[cls][0])
        return class_material(cls), tuple(min(1.0, c * k) for c in rgb)

    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target='MESH')  # apply bevels, solidify, text
    for o in objs:
        me = o.data
        while me.uv_layers:  # no textures anywhere, so UVs are dead weight
            me.uv_layers.remove(me.uv_layers[0])
        tint = me.color_attributes.new(TINT, 'FLOAT_COLOR', 'CORNER')
        news, index, cols = [], [], []
        for poly in me.polygons:
            m, rgb = target(me.materials[poly.material_index])
            if m not in news:
                news.append(m)
            index.append(news.index(m))
            for li in poly.loop_indices:
                tint.data[li].color = (*rgb, 1.0)
        me.materials.clear()
        for m in news:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', index)
        me.update()
    # One object, then one per material: join merges slots that share a
    # material, separate splits them back out.
    if len(objs) > 1:
        bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts = [o for o in bpy.context.selected_objects] or [whole]
    for o in parts:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.material_slot_remove_unused()
        m = o.data.materials[0]
        o.name = rename(m.name)
        o.data.name = o.name
        if m not in class_mats.values():
            # A glow keeps its material, which never reads the tint.
            o.data.color_attributes.remove(o.data.color_attributes[TINT])
    return parts


# Named finishes, all collapsed by the reference consolidate() above.
NAVY = mat('#252044', rough=.85)
INK = mat('#141127', rough=.85)
PINK = mat('#ff5fb4', rough=.75)
CREAM = mat('#fff0ce', rough=.85)
GOLD = mat('#ffd23f', metal=.25, rough=.45)
BRASS = mat('#b48a40', metal=.25, rough=.45)
CYAN = mat('#38e1f0', rough=.45)
STEEL = mat('#657288', metal=.25, rough=.45)
DARK = mat('#252b3a', metal=.25, rough=.5)
RED = mat('#db4d55', rough=.45)
ROPE = mat('#ba9570', rough=.9)
WATER = mat('#54bfcf', rough=.15)
CLOUD = mat('#dce7f5', rough=.9)
WOODS = [mat(c, rough=.85) for c in ('#a76d45','#b87d4f','#c28b59','#d09864','#b78052')]
ROCKS = [mat(c, rough=.95) for c in ('#393453','#514363','#79607d','#302b49','#a17f9c')]
GLOWS = [mat(c, rough=.25, emit=2, name='Spectacles glow '+n)
         for c,n in (('#ff5fb4','pink'),('#ffd23f','gold'),('#38e1f0','cyan'))]


def path(name, pts, radius, material, sides=6):
    """Continuous swept cable: shared rings avoid hidden segment end caps."""
    verts=[]
    for i,p in enumerate(pts):
        axis=(Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(0,i-1)])).normalized()
        ref=Vector((0,1,0)) if abs(axis.y)<.9 else Vector((1,0,0))
        u=axis.cross(ref).normalized(); v=axis.cross(u).normalized()
        for k in range(sides):
            a=k*math.tau/sides
            verts.append(tuple(Vector(p)+(u*math.cos(a)+v*math.sin(a))*radius))
    faces=[list(range(sides))[::-1]]
    for i in range(len(pts)-1):
        for k in range(sides):
            a=i*sides+k; b=i*sides+(k+1)%sides
            faces.append([a,b,b+sides,a+sides])
    faces.append(list(range((len(pts)-1)*sides,len(pts)*sides)))
    return mesh_obj(name,verts,faces,material,smooth=True)


def star(name, x, y, z, radius, material, vertical=False):
    verts = [(x,y,z)]
    for i in range(10):
        a=math.pi/2+i*math.pi/5
        r=radius if i%2==0 else radius*.43
        verts.append((x+r*math.cos(a), y+r*math.sin(a) if vertical else y,
                      z if vertical else z+r*math.sin(a)))
    return mesh_obj(name,verts,[[0,i+1,(i+1)%10+1] for i in range(10)],material)


# Continuous deck substrate: no cracks or bevels below the walker's feet.
box('deck timber core',(9.25,1.84,29.5),(9.5,.32,9),WOODS[0])
# Flush individual planks; dark narrow seams are paint at the same height.
for row in range(30):
    z=25+(row+.5)*.3
    cuts=[4.5,7.65,10.8,14] if row%2==0 else [4.5,6.1,9.25,12.4,14]
    for a,b in zip(cuts,cuts[1:]):
        box('boardwalk plank',((a+b)/2,1.97,z),(b-a,.06,.3),rng.choice(WOODS))
        # Inlaid seams and pairs of small flat brass nail heads.
        box('plank seam',((a+b)/2,2,z-.148),(b-a,.0002,.004),WOODS[0])
        box('end grain seam',(a+.003,2,z),(.006,.0002,.295),WOODS[0])
        for nx in (a+.07,b-.07):
            for nz in (z-.09,z+.09):
                disc('flush nail',(nx,nz),.012,2.0005,BRASS,sides=6)
# Outer gilt mouldings never rise above y=2 or intrude into walking rectangle.
for y,h,w,m in ((1.89,.16,.12,GOLD),(1.68,.13,.14,NAVY),(1.56,.06,.16,BRASS)):
    for x in (4.5-w/2,14+w/2):
        box('edge moulding',(x,y,29.5),(w,h,9+.2),m,bevel=.025)
    for z in (25-w/2,34+w/2):
        box('edge moulding',(9.25,y,z),(9.5,h,w),m,bevel=.025)
# Cloth scallops: semicircular bottoms, alternating canvas panels.
for edge,length in enumerate((9.5,9,9.5,9)):
    count=19 if edge%2==0 else 18
    for i in range(count):
        t=(i+.5)*length/count
        def edgeframe(u,v,w):
            if edge==0:return (4.5+t+u,v,24.94+w)
            if edge==1:return (14.06-w,v,25+t+u)
            if edge==2:return (14-t-u,v,34.06-w)
            return (4.44+w,v,34-t-u)
        outline=[(-.245,1.65),(.245,1.65)]
        outline += [(.245*math.cos(j*math.pi/8),1.37-.23*math.sin(j*math.pi/8)) for j in range(9)]
        mesh_obj('scalloped canvas',[edgeframe(u,v,-.015) for u,v in outline],
                 [list(range(len(outline)))],PINK if i%2==0 else CREAM)
        ball('valance brass button',edgeframe(0,1.54,-.025),.035,GOLD)

# A deliberately faceted, stratified keel, with repeatable asymmetric rings.
N=16
rings=[]
for y,rx,rz in ((1.54,4.65,4.4),(.85,4.1,3.9),(.55,3.95,3.7),(-.5,2.85,2.65),(-1.3,1.9,1.7),(-2.1,.6,.55),(-2.5,.05,.05)):
    rings.append([(9.25+math.cos(i*math.tau/N)*rx*rng.uniform(.93,1.0),
                   y,29.5+math.sin(i*math.tau/N)*rz*rng.uniform(.93,1.0)) for i in range(N)])
for j in range(len(rings)-1):
    for i in range(N):
        k=(i+1)%N
        mesh_obj('keel stratum', [rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],
                 [[0,1,2],[0,2,3]],ROCKS[2 if j==1 else (j+i%2)%len(ROCKS)])
for x,y,z,r in ((5.1,-.5,26,.38),(13.5,-.4,32.7,.4),(7,-1.7,32.6,.3),(11.5,-2,28,.27)):
    ball('floating rock',(x,y,z),r,ROCKS[0],squash=(1,.8,1),jitter=.15)
for i in range(12):
    a=i*math.tau/12
    ball('waist cloud',(9.25+3.1*math.cos(a),-.5+rng.uniform(-.15,.15),29.5+2.8*math.sin(a)),
         .9,CLOUD,squash=(1.15,.48,1),subdiv=2)

# Flat launch paint, 2.002..2.009 only. No model of the live rocket pad.
disc('navy launch field',(9.25,28.6),2.6,2.002,NAVY,sides=64)
for radius,width,y in ((2.57,.045,2.004),(2.39,.018,2.004),(1.13,.035,2.006),(.88,.022,2.006)):
    disc('gilded launch ring',(9.25,28.6),radius,y,GOLD,sides=64,inner=radius-width)
for i in range(16):
    a=i*math.tau/16
    verts=[]
    for r,da in ((1.2,-.055),(2.27,0),(1.2,.055),(1.43,0)):
        verts.append((9.25+r*math.cos(a+da),2.008,28.6+r*math.sin(a+da)))
    mesh_obj('starburst ray',verts,[[0,1,2],[0,2,3]],GOLD)
    star('field star',9.25+2.47*math.cos(a),2.009,28.6+2.47*math.sin(a),.065,CREAM)

# Six perimeter standards. No string crosses the entrance or launch field.
POSTS=[(4.9,25.5),(4.9,29.5),(4.9,33.5),(13.6,25.5),(13.6,29.5),(13.6,33.5)]
for i,(x,z) in enumerate(POSTS):
    box('lamp pedestal',(x,2.12,z),(.32,.24,.32),NAVY,bevel=.035)
    tube('lamp standard',(x,2.2,z),(x,4.05,z),.055,BRASS,sides=8)
    for y in (2.3,3.75,4.0):
        tube('lamp collar',(x,y-.035,z),(x,y+.035,z),.09,GOLD,sides=8)
    ball('lamp jewel',(x,4.15,z),.14,GLOWS[i%3])
    tube('lamp crown',(x,4.25,z),(x,4.36,z),.14,NAVY,r1=0,sides=8)
    if i in (2,5):
        tube('flagpole',(x,4.1,z),(x,5.75,z),.035,GOLD,sides=8)
        ball('flag finial',(x,5.8,z),.065,GOLD)
        # Inward-pointing, folded pennant entirely outside the rocket band.
        s=1 if x<9 else -1
        mesh_obj('corner pennant',[(x,5.6,z),(x+s*.7,5.4,z+.07),(x+s*.47,5.17,z),(x,5.17,z)],
                 [[0,1,2],[0,2,3]],PINK if i==2 else CYAN)

def festoon(a,b,sag):
    def p(t):
        # A true symmetric catenary, normalised to endpoints at 4.08.
        dip=(math.cosh(1)-math.cosh(2*t-1))/(math.cosh(1)-1)
        return (a[0]+(b[0]-a[0])*t,4.08-sag*dip,a[1]+(b[1]-a[1])*t)
    path('festoon cable',[p(j/24) for j in range(25)],.013,DARK,sides=5)
    for j in range(1,12):
        x,y,z=p(j/12)
        tube('bulb socket',(x,y,z),(x,y-.08,z),.028,BRASS,sides=6)
        ball('festoon bulb',(x,y-.14,z),.075,GLOWS[j%3],squash=(.85,1.1,.85))
for a,b in ((0,1),(1,2),(3,4),(4,5),(2,5)):
    festoon(POSTS[a],POSTS[b],.48 if b-a==1 else .3)
# Hub-facing bunting hangs below the deck, with a gap at the entrance.
for x0,x1 in ((4.65,7.85),(10.65,13.85)):
    pts=[(x0+(x1-x0)*i/16,1.61-.2*math.sin(math.pi*i/16),24.81) for i in range(17)]
    path('bunting cord',pts,.012,ROPE)
    for i in range(8):
        x=x0+(x1-x0)*(i+.5)/8
        y=1.61-.2*math.sin(math.pi*(i+.5)/8)
        mesh_obj('bunting pennant',[(x-.16,y,24.81),(x+.16,y,24.81),(x+.03,y-.33,24.79)],[[0,1,2]],(PINK,GOLD,CYAN)[i%3])

# Marquee: precise blank front plane, all decoration outside its rectangle.
box('marquee back',(9.25,4.35,33.02),(3.4,1.1,.24),INK)
for x in (7.36,11.14):
    box('marquee leg',(x,3.4,33.1),(.18,2.8,.22),NAVY,bevel=.025)
    box('marquee foot',(x,2.09,33.1),(.44,.18,.58),BRASS,bevel=.025)
    for y in (2.35,3.45):
        box('leg gilding',(x,y,32.98),(.2,.07,.04),GOLD)
for x in (7.38,11.12):
    box('marquee side frame',(x,4.35,32.99),(.3,1.7,.26),GOLD,bevel=.035)
for y in (3.64,5.06):
    box('marquee frame rail',(9.25,y,32.99),(4.04,.28,.26),GOLD,bevel=.035)
    box('marquee inset rail',(9.25,y,32.845),(3.91,.12,.035),NAVY,bevel=.012)
    for i in range(15):
        ball('chaser bulb',(7.4+i*3.7/14,y,32.8),.054,GLOWS[1])
for x in (7.38,11.12):
    for i in range(5):
        ball('chaser bulb',(x,3.87+i*.24,32.8),.054,GLOWS[1])
    tube('marquee finial',(x,5.2,33),(x,5.47,33),.10,BRASS,r1=.03,sides=8)
    ball('marquee finial jewel',(x,5.48,33),.10,PINK)
star('marquee crest',9.25,5.43,32.97,.27,GOLD,vertical=True)

# Prop helper: slatted storage boxes, battens, corner rivets, stencil star.
def crate(x,y,z,w=.75,h=.62,d=.65):
    box('crate dark interior',(x,y+h/2,z),(w-.06,h-.04,d-.06),WOODS[0])
    for k in range(4):
        yy=y+(k+.5)*h/4
        for zz in (z-d/2,z+d/2):
            box('crate slat',(x,yy,zz),(w,h/4-.018,.055),WOODS[(k+1)%5])
    for xx in (x-w*.38,x+w*.38):
        for zz in (z-d/2-.032,z+d/2+.032):
            box('crate batten',(xx,y+h/2,zz),(.075,h+.03,.035),BRASS,bevel=.006)
            for yy in (y+.08,y+h-.08):
                ball('crate rivet',(xx,yy,zz-.02),.018,DARK)
    for i in range(4):
        box('crate lid',(x-w/2+(i+.5)*w/4,y+h,z),(w/4-.012,.045,d),WOODS[i])
    for xx in (x-w/2,x+w/2):
        box('crate end',(xx,y+h/2,z),(.05,h,d),WOODS[1])
    star('crate star stencil',x,y+h*.52,z-d/2-.032,min(w,h)*.25,CREAM,vertical=True)

# Open wooden mortar rack with genuinely hollow, thick-walled tubes.
for x,z in ((5.65,27.45),(12.85,31.45)):
    box('mortar rack floor',(x,2.08,z),(1.05,.16,1.15),WOODS[0],bevel=.025)
    for xx in (x-.51,x+.51):
        for yy in (2.26,2.62):
            box('mortar rack side',(xx,yy,z),(.08,.15,1.15),WOODS[3],bevel=.012)
    for zz in (z-.54,z+.54):
        box('mortar rack end',(x,2.4,zz),(1.06,.58,.08),WOODS[2],bevel=.012)
    for xx in (x-.27,x+.27):
        for j in range(3):
            zz=z-.34+j*.34
            tube('mortar tube',(xx,2.15,zz),(xx,2.68,zz),.125,DARK,sides=10)
            # Black recessed cap + visible annular metal lip, no solid top plug.
            disc('mortar bore',(xx,zz),.103,2.681,INK,sides=10)
            disc('mortar rim',(xx,zz),.13,2.88,STEEL,sides=10,inner=.101)
            vs=[]
            for yy in (2.68,2.88):
                vs += [(xx+.101*math.cos(k*math.tau/10),yy,zz+.101*math.sin(k*math.tau/10)) for k in range(10)]
            mesh_obj('mortar inner wall',vs,[[k,(k+1)%10,10+(k+1)%10,10+k] for k in range(10)],INK)
            outer=[(xx+(vx-xx)*.13/.101,vy,zz+(vz-zz)*.13/.101) for vx,vy,vz in vs]
            mesh_obj('mortar outer wall',outer,[[k,(k+1)%10,10+(k+1)%10,10+k] for k in range(10)],DARK)
            tube('mortar brass band',(xx,2.59,zz),(xx,2.66,zz),.128,BRASS,sides=10)
# Front-right stacked shells, securely boxed, no branded markings.
crate(13.1,2,26.35)
crate(13.1,2,27.12)
crate(13.1,2.66,26.72,w=.66,h=.55,d=.62)

# Striped pyro canopy, back left; open front reveals a workbench and crates.
for x in (4.78,6.32):
    for z in (31.55,33.55):
        tube('canopy upright',(x,2,z),(x,3.72,z),.045,BRASS,sides=8)
        ball('canopy pole cap',(x,3.74,z),.07,GOLD)
for i in range(8):
    z0=31.42+i*.285
    for s in (-1,1):
        mesh_obj('striped canvas roof',[(5.55,4.52,z0),(5.55+s*.96,3.72,z0),
                   (5.55+s*.96,3.72,z0+.285),(5.55,4.52,z0+.285)],[[0,1,2,3]],PINK if i%2==0 else CREAM)
    box('canopy back stripe',(4.59+(i+.5)*1.92/8,2.86,33.68),(1.92/8,1.72,.035),PINK if i%2==0 else CREAM)
# Front scalloped roof border and gilt roof ridge.
path('canopy ridge',[(5.55,4.54,31.38),(5.55,4.54,33.74)],.035,GOLD)
for x in (4.59,6.51):
    for i in range(8):
        z=31.42+(i+.5)*.285
        mesh_obj('canopy side scallop',[(x,3.73,z-.142),(x,3.73,z+.142),(x,3.48,z+.08),(x,3.48,z-.08)],[[0,1,2,3]],PINK if i%2==0 else CREAM)
box('pyro bench',(5.55,2.83,33.1),(1.4,.12,.65),WOODS[2],bevel=.02)
for x in (4.95,6.15):
    box('bench leg',(x,2.4,33.1),(.12,.8,.48),NAVY)
crate(5.2,2,32.8,w=.55,h=.48,d=.55)
crate(5.95,2,32.9,w=.55,h=.58,d=.55)
for i in range(3):
    tube('bench shell',(5.15+i*.38,2.89,33.1),(5.15+i*.38,3.13,33.1),.09,(PINK,CYAN,GOLD)[i],r1=.07,sides=8)
    ball('bench shell cap',(5.15+i*.38,3.15,33.1),.075,CREAM)

# Twin searchlights, steel yokes and ribbed barrels aimed into open sky.
for x,z in ((12.45,33.25),(13.35,33.25)):
    tube('searchlight base',(x,2,z),(x,2.18,z),.34,NAVY,sides=12)
    tube('searchlight pedestal',(x,2.17,z),(x,2.6,z),.10,BRASS,sides=10)
    for xx in (x-.3,x+.3):
        box('searchlight yoke',(xx,2.8,z),(.07,.6,.12),STEEL,bevel=.02)
    a=Vector((x,2.72,z+.08)); b=Vector((x,3.28,z-.22))
    tube('searchlight barrel',a,b,.27,NAVY,r1=.32,sides=12)
    axis=(b-a).normalized()
    for t in (.15,.35,.55,.8):
        p=a+(b-a)*t
        tube('barrel rib',p,p+axis*.035,.29,BRASS,sides=12)
    tube('searchlight lens rim',b,b+axis*.06,.34,STEEL,sides=12)
    tube('searchlight lens',b+axis*.061,b+axis*.068,.29,GLOWS[2],sides=12)

# Firing console with a large T plunger, switches, gauges and cable outlet.
box('console cabinet',(13.05,2.46,29.35),(1.03,.92,.72),NAVY,bevel=.06)
box('console brass panel',(13.05,2.94,29.35),(1.0,.08,.7),BRASS,bevel=.025)
box('plunger box',(13.25,3.11,29.45),(.43,.3,.4),RED,bevel=.025)
tube('plunger stem',(13.25,3.26,29.45),(13.25,3.59,29.45),.035,STEEL,sides=8)
tube('plunger T grip',(13.05,3.59,29.45),(13.45,3.59,29.45),.055,WOODS[0],sides=8)
for i in range(3):
    disc('console gauge',(12.75,29.13+i*.19),.067,2.986,INK,sides=12)
    disc('console indicator',(12.75,29.13+i*.19),.036,2.989,GLOWS[i],sides=8)
for x in (12.76,13.0,13.24):
    box('console face vent',(x,2.47,28.982),(.11,.30,.012),DARK)
# Reel with a visible spiral cable and winding handle.
x,z=5.55,29.9
for zz in (z-.22,z+.22):
    tube('reel flange',(x,2.44,zz-.035),(x,2.44,zz+.035),.4,WOODS[3],sides=16)
tube('reel drum',(x,2.44,z-.22),(x,2.44,z+.22),.22,DARK,sides=12)
pts=[]
for i in range(121):
    t=i/120
    a=t*math.tau*6
    pts.append((x+.25*math.cos(a),2.44+.25*math.sin(a),z-.19+t*.38))
path('reeled cable',pts,.024,INK,sides=5)
for xx in (x-.36,x+.36):
    box('reel stand',(xx,2.17,z),(.1,.34,.68),NAVY,bevel=.015)
tube('reel crank',(x,2.44,z-.29),(x+.22,2.62,z-.29),.03,BRASS,sides=6)
tube('crank handle',(x+.22,2.62,z-.29),(x+.22,2.62,z-.46),.045,WOODS[0],sides=8)
# Safety cluster: stitched sandbags, red extinguisher and open water pail.
for k in range(5):
    ball('sandbag',(6.95+(k%2)*.38,2.13+(k//2)*.19,32.02),.24,ROPE,squash=(1,.52,.75),subdiv=1)
    path('sandbag seam',[(6.78+(k%2)*.38,2.14+(k//2)*.19,31.88),(7.12+(k%2)*.38,2.14+(k//2)*.19,31.88)],.009,WOODS[0],sides=5)
x,z=6.85,32.65
tube('extinguisher bottle',(x,2.08,z),(x,2.61,z),.13,RED,sides=12)
ball('extinguisher shoulder',(x,2.6,z),.13,RED,squash=(1,.65,1))
box('extinguisher handle',(x,2.77,z),(.23,.05,.1),DARK,bevel=.012)
tube('extinguisher valve',(x,2.65,z),(x,2.77,z),.045,BRASS,sides=8)
path('extinguisher hose',[(x+.05,2.72,z),(x+.2,2.65,z),(x+.22,2.25,z)],.025,INK)
# Pail taper, dark recessed interior, water below lip and arched handle.
x,z=7.35,32.6
tube('water pail',(x,2.02,z),(x,2.4,z),.15,STEEL,r1=.21,sides=12)
disc('pail interior',(x,z),.193,2.402,INK,sides=12)
disc('water surface',(x,z),.176,2.405,WATER,sides=12)
disc('pail rolled lip',(x,z),.218,2.42,BRASS,sides=12,inner=.19)
path('pail handle',[(x+.21*math.cos(i*math.pi/12),2.39+.28*math.sin(i*math.pi/12),z) for i in range(13)],.018,BRASS)

# Validate authoring constraints before consolidation erases semantic names.
# Ground paint is intentionally allowed <= .01 above the plane.
for obj in list(bpy.context.scene.objects):
    if obj.type!='MESH':continue
    for v in obj.data.vertices:
        x,y,z=-v.co.x,v.co.z,-v.co.y
        assert 4.2-1e-5 <= x <= 14.3+1e-5 and 24.7-1e-5 <= z <= 34.3+1e-5, (obj.name,'overhang',x,y,z)
        if 6.5 <= x <= 12 and 26 <= z <= 31.2:
            assert y <= 2.01001,(obj.name,'launch clearance',x,y,z)
        if 8 <= x <= 10.5 and 25 <= z <= 26.5:
            assert y <= 2.10001,(obj.name,'entrance clearance')
        if 7.5 <= x <= 11 and y > 2.011:
            assert y <= 2.3+(z-29.1)/.95+1e-5,(obj.name,'rocket clearance',x,y,z)
        if 7.55+1e-5 < x < 10.95-1e-5 and 3.8+1e-5 < y < 4.9-1e-5:
            assert z >= 32.9-1e-5,(obj.name,'sign obstruction')

parts=consolidate([o for o in bpy.context.scene.objects if o.type=='MESH'],'Spectacles')
tris=sum(len(p.vertices)-2 for o in parts for p in o.data.polygons)
assert tris<=45000, tris
assert len(parts)<=8, len(parts)
# Remove unused source finishes from the .blend as well as the export.
for material in list(bpy.data.materials):
    if material.users==0:bpy.data.materials.remove(material)
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:obj.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'spectacles-island.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'spectacles-island.glb'),
    export_format='GLB',use_selection=True,export_apply=True,
    export_animations=False,export_cameras=False,export_lights=False,
    export_yup=True)
size=(OUT/'spectacles-island.glb').stat().st_size
assert size<=1200000, f'GLB exceeds 1.2 MB: {size}'
print('SPECTACLES_ISLAND_COMPLETE',len(parts),'materials',tris,'triangles',size,'bytes',flush=True)

# Render-only equipment; asset saved/exported before these objects exist.
scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=1000
scene.render.resolution_y=680
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(OUT/'previews'/'spectacles-island.png')
scene.render.film_transparent=False
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(*linear('#8b9eae'),1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.8
scene.view_settings.view_transform='Standard'
scene.view_settings.look='None'
scene.view_settings.exposure=0
scene.view_settings.gamma=1
render_objects=[]
def area(name,location,power,size):
    data=bpy.data.lights.new('Spectacles '+name,'AREA')
    data.energy=power;data.shape='DISK';data.size=size
    obj=bpy.data.objects.new('Spectacles '+name,data)
    scene.collection.objects.link(obj);obj.location=point(*location)
    obj.rotation_euler=(point(9.25,1,29.5)-obj.location).to_track_quat('-Z','Y').to_euler()
    render_objects.append(obj)
area('preview key',(3,14,20),1900,9)
area('preview fill',(18,9,27),1100,8)
area('preview rim',(7,11,37),1600,7)
camdata=bpy.data.cameras.new('Spectacles preview camera')
cam=bpy.data.objects.new('Spectacles preview camera',camdata)
scene.collection.objects.link(cam);render_objects.append(cam)
cam.location=point(19,12,15)
cam.rotation_euler=(point(9.25,1.6,29.5)-cam.location).to_track_quat('-Z','Y').to_euler()
camdata.type='ORTHO';camdata.ortho_scale=17.5
scene.camera=cam
try:
    (OUT/'previews').mkdir(exist_ok=True)
    bpy.ops.render.render(write_still=True)
finally:
    scene.camera=None
    for obj in render_objects:
        data=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        if isinstance(data,bpy.types.Camera):bpy.data.cameras.remove(data)
        else:bpy.data.lights.remove(data)

# Solid prop groups for room.js. Thin strings, cloth bunting and floor paint
# are not solid. Conservative boxes cover each assembled group's silhouette.
# [
#   { x: 4.9, z: 25.5, hx: .16, hz: .16, top: 4.36, base: 2 }, // lamp
#   { x: 4.9, z: 29.5, hx: .16, hz: .16, top: 4.36, base: 2 }, // lamp
#   { x: 4.9, z: 33.5, hx: .16, hz: .16, top: 5.87, base: 2 }, // lamp / flagpole
#   { x: 13.6, z: 25.5, hx: .16, hz: .16, top: 4.36, base: 2 }, // lamp
#   { x: 13.6, z: 29.5, hx: .16, hz: .16, top: 4.36, base: 2 }, // lamp
#   { x: 13.6, z: 33.5, hx: .16, hz: .16, top: 5.87, base: 2 }, // lamp / flagpole
#   { x: 9.25, z: 33.04, hx: 2.11, hz: .35, top: 5.70, base: 2 }, // marquee
#   { x: 5.65, z: 27.45, hx: .56, hz: .59, top: 2.88, base: 2 }, // mortar rack
#   { x: 12.85, z: 31.45, hx: .56, hz: .59, top: 2.88, base: 2 }, // mortar rack
#   { x: 13.1, z: 26.735, hx: .40, hz: .75, top: 3.24, base: 2 }, // shell crates
#   { x: 5.55, z: 32.56, hx: .97, hz: 1.22, top: 4.58, base: 2 }, // canopy / bench
#   { x: 12.45, z: 33.14, hx: .35, hz: .45, top: 3.51, base: 2 }, // searchlight
#   { x: 13.35, z: 33.14, hx: .35, hz: .45, top: 3.51, base: 2 }, // searchlight
#   { x: 13.05, z: 29.35, hx: .52, hz: .37, top: 3.65, base: 2 }, // firing console
#   { x: 5.55, z: 29.83, hx: .42, hz: .42, top: 2.84, base: 2 }, // cable reel
#   { x: 7.13, z: 32.3, hx: .46, hz: .49, top: 2.80, base: 2 }, // safety gear
# ]
