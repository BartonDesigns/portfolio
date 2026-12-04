# Rugged, all-weather pass for a built Trash Lancer .blend.
# Bevels every hard-edged box, swaps the plain tyres for lugged off-road tyres,
# and adds mud flaps, quarter fenders, side guard rails over the battery packs,
# west-coast mirrors, grab handles, steps, a roof LED bar and a ground-up grime layer.
# Usage: python3 rugged.py <src.blend> <dst.blend>
import bpy, bmesh, math, sys, re
from mathutils import Vector, Matrix

SRC, DST = [a for a in sys.argv if a.endswith(".blend")][-2:]
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
sc.frame_set(1)
RIG = bpy.data.objects["LANCER_RIG"]
TRUCK = bpy.data.objects["TRUCK"]


def descendants(o):
    out = []
    for c in o.children:
        out.append(c)
        out.extend(descendants(c))
    return out


LANCER = [o for o in descendants(RIG) if o.type == "MESH"]


def principled(m):
    if not m or not m.use_nodes:
        return None
    for n in m.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            return n
    return None


def new_mat(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = principled(m)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


M_RUB = new_mat("Rubber_Heavy", (0.018, 0.018, 0.019), 0.82)
M_TREAD = new_mat("Tire_Offroad", (0.022, 0.021, 0.021), 0.9)
M_STEEL = bpy.data.materials.get("Steel_Dark") or new_mat("Steel_Dark", (0.05, 0.05, 0.055), 0.45, 0.85)
M_CHROME = new_mat("Chrome_Brushed", (0.6, 0.6, 0.62), 0.22, 1.0)
M_LED = new_mat("LED_Bar", (0.9, 0.95, 1.0), 0.2, 0.0, (0.92, 0.96, 1.0), 30.0)
M_LENS = new_mat("Mirror_Glass", (0.02, 0.02, 0.025), 0.03, 1.0)

# diamond plate: a brick-pattern bump over dark steel
M_DIAMOND = bpy.data.materials.new("Diamond_Plate")
M_DIAMOND.use_nodes = True
dn = M_DIAMOND.node_tree
dp = principled(M_DIAMOND)
dp.inputs["Base Color"].default_value = (0.32, 0.33, 0.34, 1)
dp.inputs["Metallic"].default_value = 1.0
dp.inputs["Roughness"].default_value = 0.38
tc = dn.nodes.new("ShaderNodeTexCoord")
mp = dn.nodes.new("ShaderNodeMapping")
mp.inputs["Rotation"].default_value = (0, 0, math.radians(45))
br = dn.nodes.new("ShaderNodeTexBrick")
br.inputs["Scale"].default_value = 28
br.inputs["Mortar Size"].default_value = 0.08
br.inputs["Brick Width"].default_value = 0.5
br.inputs["Row Height"].default_value = 0.12
bu = dn.nodes.new("ShaderNodeBump")
bu.inputs["Strength"].default_value = 0.6
bu.invert = True
dn.links.new(tc.outputs["Object"], mp.inputs["Vector"])
dn.links.new(mp.outputs["Vector"], br.inputs["Vector"])
dn.links.new(br.outputs["Fac"], bu.inputs["Height"])
dn.links.new(bu.outputs["Normal"], dp.inputs["Normal"])


# ---------------- 1. bevel every box so edges catch light like real fabricated steel
beveled = 0
for o in LANCER:
    me = o.data
    if len(me.polygons) != 6 or any(m.name.startswith(("Glass", "Guard_Mesh", "Light_Curtain")) for m in me.materials if m):
        continue
    d = sorted(o.dimensions)
    if d[0] < 0.004:
        continue
    w = min(0.025, d[0] * 0.22)
    mod = o.modifiers.new("Bevel", "BEVEL")
    mod.width = w
    mod.segments = 2
    mod.limit_method = "NONE"
    mod.harden_normals = True
    for pgn in me.polygons:
        pgn.use_smooth = True
    beveled += 1


# ---------------- 2. lugged off-road tyres
def tyre_mesh(name, R, W, Rb, n_around=120, lug=0.03):
    # cross-section from the inner left bead, over the tread, to the inner right bead
    hw = W / 2
    sec = [(-hw + 0.01, Rb, False), (-hw - 0.01, Rb + 0.07, False), (-hw - 0.022, R - 0.12, False),
           (-hw - 0.014, R - 0.05, False), (-hw + 0.01, R - 0.012, True)]
    ncol = 9
    for k in range(1, ncol):
        sec.append((-hw + 0.01 + (W - 0.02) * k / ncol, R, True))
    sec += [(hw - 0.01, R - 0.012, True), (hw + 0.014, R - 0.05, False), (hw + 0.022, R - 0.12, False),
            (hw + 0.01, Rb + 0.07, False), (hw - 0.01, Rb, False)]
    nsec = len(sec)
    bm = bmesh.new()
    rings = []
    for i in range(n_around):
        th = 2 * math.pi * i / n_around
        ring = []
        for j, (y, r, tread) in enumerate(sec):
            rr = r
            if tread:
                side = -1 if y < 0 else 1
                col = int((y + hw) / W * 6)
                # directional chevron lugs: grooves alternate and step across the crown
                if ((i + side * col) % 8) >= 5:
                    rr = r - lug
            ring.append(bm.verts.new((rr * math.sin(th), y, rr * math.cos(th))))
        rings.append(ring)
    for i in range(n_around):
        a, b = rings[i], rings[(i + 1) % n_around]
        for j in range(nsec - 1):
            f = bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
            f.smooth = not (sec[j][2] and sec[j + 1][2])
        f = bm.faces.new((a[nsec - 1], a[0], b[0], b[nsec - 1]))
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M_TREAD)
    return me


tyre_cache = {}
nut_proto = None
def bname(n):
    return re.sub(r"\.\d{3}$", "", n)


for o in [o for o in LANCER if bname(o.name).endswith("_Tire") or bname(o.name) in ("Head_Load_Wheel_L", "Head_Load_Wheel_R")]:
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    ctr = (lo + hi) / 2
    R = (hi.z - lo.z) / 2
    W = hi.y - lo.y
    key = (round(R, 3), round(W, 3))
    if key not in tyre_cache:
        tyre_cache[key] = tyre_mesh("Tyre_Lugged_%d_%d" % (R * 1000, W * 1000), R, W, R * 0.58, 120 if R > 0.3 else 64, 0.032 if R > 0.3 else 0.014)
    t = bpy.data.objects.new(o.name.replace("Tire", "Tyre").replace("Wheel", "Wheel_Tyre") + "_Lugged", tyre_cache[key])
    for c in o.users_collection:
        c.objects.link(t)
    t.parent = o
    t.matrix_world = Matrix.Translation(ctr)
    o.hide_render = True
    o.hide_viewport = True

# lug nuts and a hub cap on the outer face of each road wheel rim
for o in [o for o in LANCER if o.name.startswith("Truck_Axle") and "_Rim" in o.name]:
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    ctr = (lo + hi) / 2
    outer = -1 if ctr.y < 1.6 else 1
    yface = lo.y if outer < 0 else hi.y
    bm = bmesh.new()
    for k in range(10):
        a = 2 * math.pi * k / 10
        m = Matrix.Translation((0.115 * math.sin(a), 0, 0.115 * math.cos(a))) @ Matrix.Rotation(math.pi / 2, 4, "X")
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.016, radius2=0.016, depth=0.03, matrix=m)
    m = Matrix.Rotation(math.pi / 2, 4, "X")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.075, radius2=0.05, depth=0.05, matrix=m)
    me = bpy.data.meshes.new("Hub_Nuts")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M_CHROME)
    h = bpy.data.objects.new(o.name + "_Hub", me)
    for c in o.users_collection:
        c.objects.link(h)
    h.parent = o
    h.matrix_world = Matrix.Translation((ctr.x, yface + outer * 0.012, ctr.z))


# ---------------- helpers for new parts parented to the truck chassis
def box_local(name, x0, x1, y0, y1, z0, z1, m, parent=TRUCK, bevel=0.012):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = x0 if v.co.x < 0 else x1
        v.co.y = y0 if v.co.y < 0 else y1
        v.co.z = z0 if v.co.z < 0 else z1
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    for c in parent.users_collection:
        c.objects.link(o)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if bevel:
        b = o.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
        b.harden_normals = True
        for pg in me.polygons:
            pg.use_smooth = True
    return o


def tube(name, p0, p1, r, m, parent=TRUCK, seg=12):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    for c in parent.users_collection:
        c.objects.link(o)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    o.matrix_world = Matrix.Translation((p0 + p1) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return o


def arch(name, cx, cy0, cy1, cz, r, th, a0, a1, m, parent=TRUCK, n=20):
    # a curved fender skin around the y axis
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rows = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        row = []
        for rr in (r, r + th):
            for yy in (cy0, cy1):
                row.append(bm.verts.new((cx + rr * math.cos(a), yy, cz + rr * math.sin(a))))
        rows.append(row)
    for i in range(n):
        a, b = rows[i], rows[i + 1]
        bm.faces.new((a[2], a[3], b[3], b[2]))     # outer skin
        bm.faces.new((a[1], a[0], b[0], b[1]))     # inner skin
        bm.faces.new((a[0], a[2], b[2], b[0]))     # side
        bm.faces.new((a[3], a[1], b[1], b[3]))     # side
    for rw in (rows[0], rows[n]):
        bm.faces.new((rw[0], rw[1], rw[3], rw[2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    for c in parent.users_collection:
        c.objects.link(o)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


RX = RIG.matrix_world.translation.x      # parts below are written in rig-relative x


def X(x):
    return RX + x


# ---------------- 3. mud flaps behind each axle group, with spring hangers
for xa, yo in ((-1.95, (0.47, 0.83)), (-1.95, (2.37, 2.73)), (-7.58, (0.35, 0.95)), (-7.58, (2.25, 2.85))):
    box_local("Mud_Flap", X(xa - 0.012), X(xa + 0.012), yo[0], yo[1], 0.16, 0.86, M_RUB, bevel=0.004)
    tube("Mud_Flap_Hanger", (X(xa), yo[0] + 0.05, 0.86), (X(xa + 0.22), yo[0] + 0.05, 0.9), 0.016, M_STEEL)
    tube("Mud_Flap_Hanger", (X(xa), yo[1] - 0.05, 0.86), (X(xa + 0.22), yo[1] - 0.05, 0.9), 0.016, M_STEEL)

# ---------------- 4. diamond plate quarter fenders over the rear tandem and the steer axle
# no quarter fenders: the body floor sits 60 mm over the tandem tyres, so the body sides and flaps do that job

# ---------------- 5. side guard rails shield the battery packs from curbs and debris strikes
for y in ():
    for z in (0.5, 0.8):
        tube("Side_Guard_Rail", (X(-5.04), y, z), (X(-2.3), y, z), 0.035, M_STEEL, seg=16)
    yr = 1.17 if y < 1 else 2.03
    for x in (-5.0, -3.55, -2.4):
        tube("Side_Guard_Post", (X(x), y, 0.42), (X(x), y, 0.965), 0.03, M_STEEL)
        tube("Side_Guard_Bracket", (X(x), y, 0.965), (X(x), yr, 0.965), 0.028, M_STEEL)
        tube("Side_Guard_Stub", (X(x), yr, 0.965), (X(x), yr, 0.905), 0.028, M_STEEL)

# ---------------- 6. cab: west-coast mirrors, grab handles, steps, roof LED bar, visor
for y, s in ((0.35, -1),):
    # head stays within 10 in (0.254 m) of the body side, the CVC 35109 mirror allowance
    # arms clamp the top and bottom of the head, clear of the glass
    tube("Mirror_Arm", (X(-0.15), y, 2.44), (X(-0.06), y + s * 0.15, 2.44), 0.014, M_CHROME)
    tube("Mirror_Arm_Clamp", (X(-0.06), y + s * 0.15, 2.44), (X(-0.06), y + s * 0.15, 2.39), 0.014, M_CHROME)
    tube("Mirror_Arm", (X(-0.15), y, 1.8), (X(-0.06), y + s * 0.15, 1.8), 0.014, M_CHROME)
    tube("Mirror_Arm_Clamp", (X(-0.06), y + s * 0.15, 1.8), (X(-0.06), y + s * 0.15, 1.86), 0.014, M_CHROME)
    box_local("Mirror_Head", X(-0.1), X(-0.02), y + s * 0.15 - 0.1, y + s * 0.15 + 0.1, 1.85, 2.4, M_STEEL, bevel=0.01)
    box_local("Mirror_Glass", X(-0.115), X(-0.1), y + s * 0.15 - 0.085, y + s * 0.15 + 0.085, 1.87, 2.38, M_LENS, bevel=0)
    tube("Grab_Handle", (X(-0.2), y + s * 0.045, 1.35), (X(-0.2), y + s * 0.045, 2.25), 0.016, M_CHROME)
    tube("Grab_Handle_Stand", (X(-0.2), y, 1.36), (X(-0.2), y + s * 0.045, 1.36), 0.012, M_CHROME)
    tube("Grab_Handle_Stand", (X(-0.2), y, 2.24), (X(-0.2), y + s * 0.045, 2.24), 0.012, M_CHROME)
    for z in (0.48, 0.8):
        box_local("Cab_Step", X(-1.0), X(-0.45), y + s * 0.02, y + s * 0.2, z - 0.02, z + 0.02, M_DIAMOND, bevel=0.006)
    tube("Cab_Step_Hanger", (X(-0.98), y + s * 0.1, 0.46), (X(-0.98), y + s * 0.02, 0.94), 0.015, M_STEEL)
    tube("Cab_Step_Hanger", (X(-0.47), y + s * 0.1, 0.46), (X(-0.47), y + s * 0.02, 0.94), 0.015, M_STEEL)

box_local("Roof_LED_Bar_Housing", X(-0.3), X(-0.12), 0.62, 1.22, 3.08, 3.2, M_STEEL, bevel=0.015)
box_local("Roof_LED_Bar", X(-0.122), X(-0.115), 0.65, 1.19, 3.1, 3.18, M_LED, bevel=0)
for y in (0.66, 1.18):
    tube("Roof_LED_Bracket", (X(-0.22), y, 3.05), (X(-0.22), y, 3.1), 0.02, M_STEEL)
box_local("Sun_Visor", X(-0.08), X(0.14), 0.42, 1.3, 2.94, 2.98, M_STEEL, bevel=0.006)
for y in (0.9,):
    tube("Air_Horn", (X(-0.9), y, 3.06), (X(-0.45), y, 3.1), 0.035, M_CHROME)

# rubber corner bumpers on the body tail
# battery armour: diamond plate and a rubber rub strip on each pack's outer face, inside the 102 in width
for x0, x1, yf, s in ((-5.0, -3.6, 0.369, -1), (-5.0, -3.6, 2.841, 1), (-3.55, -2.42, 2.841, 1)):
    box_local("Battery_Armour", X(x0 + 0.02), X(x1 - 0.02), min(yf, yf + s * 0.008), max(yf, yf + s * 0.008), 0.43, 0.9, M_DIAMOND, bevel=0.003)
    box_local("Battery_Rub_Strip", X(x0 + 0.04), X(x1 - 0.04), min(yf + s * 0.008, yf + s * 0.026), max(yf + s * 0.008, yf + s * 0.026), 0.56, 0.64, M_RUB, bevel=0.006)
box_local("Rear_Underride_Bar", X(-8.42), X(-8.3), 0.35, 2.85, 0.52, 0.66, M_STEEL, bevel=0.015)
for y in (1.17, 2.03):
    tube("Underride_Strut", (X(-8.36), y, 0.6), (X(-8.22), y, 0.77), 0.035, M_STEEL)


# ---------------- 6b. cab detail: rounded shell, door seams, handle, headlamps, wipers, marker lamps
cab = bpy.data.objects["Cab"]
for m in cab.modifiers:
    if m.type == "BEVEL":
        m.width = 0.075
        m.segments = 6
M_SEAM = new_mat("Panel_Seam", (0.02, 0.02, 0.022), 0.6)
M_LAMP = new_mat("Headlamp_LED", (0.85, 0.9, 1.0), 0.1, 0.0, (0.9, 0.95, 1.0), 12.0)
M_AMBER = bpy.data.materials.get("Amber_Light") or new_mat("Amber_Light", (1.0, 0.5, 0.05), 0.3)
for xs in (-1.62, -0.23):
    box_local("Door_Seam", X(xs - 0.005), X(xs + 0.005), 0.344, 0.35, 1.12, 2.93, M_SEAM, bevel=0)
box_local("Door_Seam", X(-1.62), X(-0.23), 0.344, 0.35, 2.925, 2.935, M_SEAM, bevel=0)
box_local("Door_Handle", X(-0.55), X(-0.4), 0.33, 0.35, 1.38, 1.42, M_CHROME, bevel=0.006)
for y0, y1 in ((0.39, 0.49), (1.33, 1.43)):
    box_local("Headlamp_Housing", X(-0.01), X(0.018), y0 - 0.01, y1 + 0.01, 0.955, 1.09, M_STEEL, bevel=0.006)
    box_local("Headlamp_LED", X(0.018), X(0.022), y0, y1, 0.97, 1.075, M_LAMP, bevel=0)
for (ya, za), (yb, zb) in (((0.62, 1.56), (0.95, 2.25)), ((1.05, 1.56), (1.32, 2.15))):
    tube("Wiper_Arm", (X(0.016), ya, za), (X(0.016), yb, zb), 0.008, M_SEAM)
for y in (0.7, 0.86, 1.02):
    box_local("Roof_Marker_Lamp", X(-0.36), X(-0.32), y - 0.03, y + 0.03, 3.05, 3.08, M_AMBER, bevel=0.005)

# ---------------- 6c. flyaway cap: expanded aluminum mesh over the open bays (CVC 23114 / 23115)
M_MESH = bpy.data.materials.new("Expanded_Aluminum_Mesh")
M_MESH.use_nodes = True
mn = M_MESH.node_tree
mp_ = principled(M_MESH)
mp_.inputs["Base Color"].default_value = (0.62, 0.63, 0.64, 1)
mp_.inputs["Metallic"].default_value = 1.0
mp_.inputs["Roughness"].default_value = 0.38
mtc = mn.nodes.new("ShaderNodeTexCoord")
mmap = mn.nodes.new("ShaderNodeMapping")
mmap.inputs["Rotation"].default_value = (0, 0, math.radians(30))
mbr = mn.nodes.new("ShaderNodeTexBrick")
mbr.inputs["Scale"].default_value = 11.6
mbr.inputs["Mortar Size"].default_value = 0.06
mbr.inputs["Brick Width"].default_value = 0.5
mbr.inputs["Row Height"].default_value = 0.22
mn.links.new(mtc.outputs["Object"], mmap.inputs["Vector"])
mn.links.new(mmap.outputs["Vector"], mbr.inputs["Vector"])
mn.links.new(mbr.outputs["Fac"], mp_.inputs["Alpha"])
M_ALU = new_mat("Aluminum_Frame", (0.7, 0.71, 0.72), 0.3, 1.0)


BODY_A = bpy.data.objects.get("BODY_A") or TRUCK


def quad(name, pts, m, parent=BODY_A):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new(vs)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    for c in parent.users_collection:
        c.objects.link(o)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def framed(name, pts):
    quad(name, pts, M_MESH)
    for i in range(len(pts)):
        tube(name + "_Frame", pts[i], pts[(i + 1) % len(pts)], 0.014, M_ALU, parent=BODY_A, seg=8)


def ptop(x):
    # top of the swinging paddle blades along the 15 degree line, plus clearance
    return 3.03 + (-4.24 - x) * 0.2679 + 0.06


ZL = 4.135   # lid height, at the 14 ft line minus margin (4.267 m limit)
YO, YS = 0.315, 1.475   # outer skirt line (outboard of the tamper beam) and strip-curtain line (inboard of the lip)
M_STRIP = new_mat("Rubber_Strip_Curtain", (0.03, 0.03, 0.032), 0.55)


def lip_top(x):
    return 2.83 + (-5.12 - x) * 0.2679


# one flat mesh lid over every side bay, on the wall tops and tamper rails
framed("Cap_Lid", [(X(-8.29), YO, ZL), (X(-4.52), YO, ZL), (X(-4.52), YS, ZL), (X(-8.29), YS, ZL)])
# outer skirt closes the gap between the stepped wall tops and the lid
framed("Cap_Outer_Skirt", [(X(-8.29), YO, 3.55), (X(-5.66), YO, 3.55), (X(-5.66), YO, ZL), (X(-8.29), YO, ZL)])
framed("Cap_Outer_Skirt", [(X(-5.66), YO, 3.2), (X(-4.52), YO, 3.2), (X(-4.52), YO, ZL), (X(-5.66), YO, ZL)])
framed("Cap_Front_Wall", [(X(-4.52), YO, 3.2), (X(-4.52), YS, lip_top(-4.52) + 0.02), (X(-4.52), YS, ZL), (X(-4.52), YO, ZL)])
# along the belt: a strip curtain, not a wall. Bulky items pushed out by a paddle part the
# rubber strips and drop into the bay; light flyaways cannot lift them.
tube("Strip_Curtain_Rail", (X(-8.29), YS, ZL - 0.03), (X(-4.52), YS, ZL - 0.03), 0.018, M_ALU, parent=BODY_A, seg=8)
xs = -8.27
while xs < -4.56:
    w = 0.11
    box_local("Strip_Curtain_Flap", X(xs), X(xs + w), YS - 0.003, YS + 0.003, lip_top(xs + w) + 0.03, ZL - 0.04, M_STRIP, parent=BODY_A, bevel=0)
    xs += 0.1
# catch screen on top of the rear doors: a taller tailgate for anything flung off the head pulley
framed("Cap_Rear_Catch_Screen", [(X(-8.33), 0.41, 3.64), (X(-8.33), 2.84, 3.64), (X(-8.33), 2.84, ZL), (X(-8.33), 0.41, ZL)])
# lid hinges on the outer wall, two gas struts hold it open for clearing jams
for x in (-7.9, -6.1, -5.0):
    tube("Cap_Lid_Hinge", (X(x - 0.12), YO, ZL), (X(x + 0.12), YO, ZL), 0.02, M_STEEL, parent=BODY_A)

# ---------------- 6d. tip bar and flexible intake edges
# the head slides sideways between modes, so these parts are placed from the apron, not the rig
_ap = bpy.data.objects["Capture_Apron"]
_ri = RIG.matrix_world.inverted()
_pts = [_ri @ (_ap.matrix_world @ Vector(c)) for c in _ap.bound_box]
HDX = min(p.x for p in _pts) - 4.37
HDY = min(p.y for p in _pts) - 0.11


def HX(x):
    return X(x + HDX)


HEAD = bpy.data.objects["HEAD_YAW"]
HOOD = bpy.data.objects["REEL_HOOD"]
M_PAD = new_mat("Tip_Bar_Pad", (0.9, 0.42, 0.04), 0.5)
M_URE = new_mat("Urethane_Finger", (0.06, 0.06, 0.065), 0.45)
# pivot for the two arms, on posts outboard of the funnel walls; the sim rotates TIP_BAR to set bar height
tb = bpy.data.objects.new("TIP_BAR", None)
for c in HEAD.users_collection:
    c.objects.link(tb)
tb.parent = HEAD
tb.matrix_parent_inverse = HEAD.matrix_world.inverted()
tb.location = (HX(4.30), 1.3 + HDY, 1.42)
bpy.context.view_layer.update()
for y in (0.06 + HDY, 2.535 + HDY):
    tube("Tip_Bar_Post", (HX(4.30), y, 0.62), (HX(4.30), y, 1.48), 0.04, M_STEEL, parent=HEAD)
    tube("Tip_Bar_Arm", (HX(4.30), y, 1.42), (HX(5.45), y, 0.90), 0.035, M_ALU, parent=tb)
    tube("Tip_Bar_Cylinder", (HX(4.30), y, 0.80), (HX(4.92), y, 1.14), 0.028, M_CHROME, parent=HEAD)
    box_local("Tip_Bar_Breakaway_Spring", HX(4.62), HX(4.78), y - 0.03, y + 0.03, 1.22, 1.30, M_STEEL, parent=tb, bevel=0.01)
tube("Tip_Bar_Roller", (HX(5.45), 0.06 + HDY, 0.90), (HX(5.45), 2.535 + HDY, 0.90), 0.075, M_PAD, parent=tb, seg=20)
# flexible fingers: semi-rigid urethane strips that bend when an item clips an edge, then spring back
yy = 0.20
while yy < 2.40:
    box_local("Flex_Finger_Hood", HX(4.83), HX(4.86), yy + HDY, yy + HDY + 0.085, 0.48, 0.68, M_URE, parent=HOOD, bevel=0.004)
    yy += 0.095
for k in range(6):
    x0 = 4.38 + k * 0.1
    # notched around the lance root, which crosses the wall line between 0.49 and 0.69 m
    box_local("Flex_Finger_Wall", HX(x0), HX(x0 + 0.09), 0.118 + HDY, 0.13 + HDY, 0.04, 0.45, M_URE, parent=HEAD, bevel=0.004)
    box_local("Flex_Finger_Wall", HX(x0), HX(x0 + 0.09), 0.118 + HDY, 0.13 + HDY, 0.73, 0.95 - k * 0.03, M_URE, parent=HEAD, bevel=0.004)

# ---------------- 7. grime: mud splash that builds up from the ground, streaky and uneven
def add_grime(mname, mud=(0.075, 0.058, 0.04), top=1.15, amount=1.0):
    m = bpy.data.materials.get(mname)
    p = principled(m)
    if not p:
        return
    nt = m.node_tree
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    hgt = nt.nodes.new("ShaderNodeMapRange")
    hgt.inputs["From Min"].default_value = 0.05
    hgt.inputs["From Max"].default_value = top
    hgt.inputs["To Min"].default_value = 1.0
    hgt.inputs["To Max"].default_value = 0.0
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 7.0
    nz.inputs["Detail"].default_value = 12
    nz.inputs["Roughness"].default_value = 0.7
    streak = nt.nodes.new("ShaderNodeMapping")
    streak.inputs["Scale"].default_value = (3.0, 3.0, 0.35)
    nz2 = nt.nodes.new("ShaderNodeTexNoise")
    nz2.inputs["Scale"].default_value = 12.0
    nz2.inputs["Detail"].default_value = 6
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = amount
    cr = nt.nodes.new("ShaderNodeValToRGB")
    cr.color_ramp.elements[0].position = 0.62
    cr.color_ramp.elements[1].position = 0.82
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[7].default_value = (*mud, 1)
    rmix = nt.nodes.new("ShaderNodeMix")
    rmix.data_type = "FLOAT"
    rmix.inputs[3].default_value = 0.72
    L = nt.links.new
    L(geo.outputs["Position"], sep.inputs[0])
    L(sep.outputs["Z"], hgt.inputs["Value"])
    L(geo.outputs["Position"], nz.inputs["Vector"])
    L(geo.outputs["Position"], streak.inputs["Vector"])
    L(streak.outputs["Vector"], nz2.inputs["Vector"])
    L(hgt.outputs["Result"], add.inputs[0])
    L(nz.outputs["Fac"], mul.inputs[0])
    L(mul.outputs[0], add.inputs[1])
    L(add.outputs[0], cr.inputs["Fac"])
    bc = p.inputs["Base Color"]
    if bc.is_linked:
        L(bc.links[0].from_socket, mix.inputs[6])
    else:
        mix.inputs[6].default_value = bc.default_value[:]
    L(cr.outputs["Color"], mix.inputs["Factor"])
    L(mix.outputs[2], bc)
    rs = p.inputs["Roughness"]
    rmix.inputs[2].default_value = rs.default_value
    L(cr.outputs["Color"], rmix.inputs["Factor"])
    L(rmix.outputs[0], rs)


for mn, amt in (("Truck_White", 1.0), ("Safety_Orange", 0.9), ("Lancer_Teal", 0.9), ("Steel_Dark", 0.6), ("Rim", 0.8),
                ("Battery_Pack", 0.9), ("Diamond_Plate", 0.8), ("Rubber_Flap", 0.5), ("Tire_Offroad", 0.5)):
    add_grime(mn, amount=amt)

print("RUGGED beveled", beveled, "tyre meshes", len(tyre_cache))
bpy.ops.wm.save_as_mainfile(filepath=DST)
