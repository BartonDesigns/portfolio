# Trash Lancer concept model, built procedurally with bpy.
# Units: meters. Axes: +X = direction of travel, +Y = toward the median barrier (left), +Z = up.
# Rig origin sits on the road surface at the truck's front bumper, local Y equals world Y.
import bpy
import math
import json
import random
import os
MODE = os.environ.get("LANCER_MODE", "left")   # "left" = median barrier, "right" = open shoulder edge
from mathutils import Vector, Matrix, Euler

random.seed(7)
OUT = "/home/claude/work/out"

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.fps = 30
scn.frame_start = 1
scn.frame_end = 420
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'

def coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or scn.collection).children.link(c)
    return c

C_ENV = coll("Environment")
C_RIG = coll("Lancer_Rig")
C_A = coll("Variant_A_Compactor", C_RIG)
C_B = coll("Variant_B_Trailer", C_RIG)
C_DEB = coll("Debris")
CUR = [C_RIG]

def link(o, c=None):
    for uc in list(o.users_collection):
        uc.objects.unlink(o)
    (c or CUR[0]).objects.link(o)
    return o

# ---------------------------------------------------------------- materials
MATS = {}
def mat(name, rgb, rough=0.5, metal=0.0, emit=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit > 0:
        p.inputs["Emission Color"].default_value = (*rgb, 1)
        p.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*rgb, 1)
    MATS[name] = m
    return m

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)

M = {
    "asphalt": mat("Asphalt_Wet", srgb("#2c2d2f"), 0.38),
    "concrete": mat("Concrete", srgb("#a9a79f"), 0.85),
    "yellow": mat("Line_Yellow", srgb("#e8b923"), 0.6),
    "white": mat("Line_White", srgb("#e9e9e4"), 0.6),
    "ground": mat("Ground", srgb("#5f6a4c"), 0.95),
    "truck": mat("Truck_White", srgb("#eef0ee"), 0.32),
    "orange": mat("Safety_Orange", srgb("#ff6a13"), 0.35),
    "teal": mat("Lancer_Teal", srgb("#01a982"), 0.35),
    "steel": mat("Steel_Dark", srgb("#3d4246"), 0.45, 0.6),
    "belt": mat("Belt_Rubber", srgb("#1b1c1e"), 0.8),
    "tire": mat("Tire", srgb("#141414"), 0.85),
    "rim": mat("Rim", srgb("#b9bcbf"), 0.3, 0.8),
    "glass": mat("Glass", srgb("#1d2a33"), 0.05, 0.2),
    "poly": mat("Polyurethane_Yellow", srgb("#f2c230"), 0.5),
    "bio": mat("BioBin_Green", srgb("#2f5d50"), 0.45),
    "amber": mat("Amber_Light", srgb("#ffae00"), 0.3, 0, 3.0),
    "redlamp": mat("Red_Lamp", srgb("#d0161b"), 0.3, 0, 2.0),
    "bristle": mat("Broom_Bristle", srgb("#25262a"), 0.9),
    "rubber_flap": mat("Rubber_Flap", srgb("#121212"), 0.7),
    "can": mat("Can_Red", srgb("#c4161c"), 0.25, 0.8),
    "can2": mat("Can_Silver", srgb("#c9cdd0"), 0.25, 0.9),
    "bottle": mat("Bottle_Green", srgb("#3d7a4a"), 0.15),
    "bag": mat("Plastic_Bag", srgb("#e6e6e1"), 0.6),
    "cup": mat("Cup_White", srgb("#f4f2ea"), 0.5),
    "ply": mat("Plywood", srgb("#c49a63"), 0.8),
    "washer": mat("Appliance_White", srgb("#f1f1ef"), 0.3),
    "carcass": mat("Carcass_Brown", srgb("#6b4a33"), 0.9),
    "leaf1": mat("Leaf_Brown", srgb("#7a5230"), 0.9),
    "leaf2": mat("Leaf_Orange", srgb("#b8742d"), 0.9),
    "leaf3": mat("Leaf_Olive", srgb("#6d6a3a"), 0.9),
    "wood": mat("Branch_Wood", srgb("#4e3b2a"), 0.9),
    "car1": mat("Car_Silver", srgb("#b8bec4"), 0.25, 0.5),
    "car2": mat("Car_Dark", srgb("#3a3f46"), 0.25, 0.5),
    "pole": mat("Pole_Galv", srgb("#8d9297"), 0.4, 0.7),
    "chev": mat("Chevron_Black", srgb("#151515"), 0.6),
    "gravel": mat("Gravel_Verge", srgb("#8a7f6c"), 0.95),
    "flight": mat("Rubber_Flight", srgb("#3b3f43"), 0.75),
    "pack": mat("Battery_Pack", srgb("#2a3138"), 0.45, 0.4),
    "volt": mat("HV_Orange_Cable", srgb("#ff8a1f"), 0.5),
    "guard": mat("Guard_Mesh_SeeThrough", srgb("#ff6a13"), 0.4, 0.3, 0, 0.28),
    "dirt": mat("Dirt_Slope", srgb("#7d6a4c"), 0.95),
    "weed": mat("Dry_Weeds", srgb("#9c8a55"), 0.95),
    "recycle": mat("Stream_Recycle_Blue", srgb("#3b82f6"), 0.4),
    "organic": mat("Stream_Organics_Green", srgb("#4f9d3a"), 0.45),
    "landfill": mat("Stream_Landfill_Gray", srgb("#6b7280"), 0.45),
    "laser": mat("Light_Curtain_Red", srgb("#ff2a2a"), 0.3, 0, 4.0, 0.6),
    "sortlight": mat("Sort_Light_Bar", srgb("#e8f4ff"), 0.2, 0, 3.0),
}

# ---------------------------------------------------------------- primitives
def finish(o, m, parent, bevel, c):
    if m:
        o.data.materials.append(m)
    if bevel > 0:
        b = o.modifiers.new("Bevel", 'BEVEL')
        b.width = bevel
        b.segments = 2
        b.limit_method = 'ANGLE'
    for p in o.data.polygons:
        p.use_smooth = False
    link(o, c)
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def box(name, x0, x1, y0, y1, z0, z1, m, parent=None, bevel=0.0, c=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.active_object
    o.name = name
    o.data.transform(Matrix.Diagonal((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), 1)))
    return finish(o, m, parent, bevel, c)

def obox(name, p0, p1, w, h, m, parent=None, bevel=0.0, c=None, up_off=0.0):
    """Box whose long axis runs p0->p1 in the XZ plane, width w along Y, thickness h."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    L = d.length
    bpy.ops.mesh.primitive_cube_add(size=1, location=(p0 + p1) / 2)
    o = bpy.context.active_object
    o.name = name
    o.data.transform(Matrix.Diagonal((L, w, h, 1)))
    o.rotation_euler = (0, -math.atan2(d.z, d.x), 0)
    return finish(o, m, parent, bevel, c)

def cyl(name, r, depth, loc, m, rot=(0, 0, 0), parent=None, verts=24, c=None, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return finish(o, m, parent, bevel, c)

def beam(name, p0, p1, r, m, parent=None, verts=12, c=None):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return finish(o, m, parent, 0, c)

def empty(name, loc=(0, 0, 0), parent=None, c=None):
    o = bpy.data.objects.new(name, None)
    o.location = loc
    o.empty_display_size = 0.3
    link(o, c)
    if parent:
        bpy.context.view_layer.update()
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    bpy.context.view_layer.update()
    return o

def mesh_from(name, verts, faces, m, parent=None, c=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    scn.collection.objects.link(o)
    return finish(o, m, parent, 0, c)

def extrude_profile(name, prof, x0, x1, m, c=None, parent=None, closed=True):
    """prof: list of (y,z); extruded along X."""
    n = len(prof)
    v = [(x0, y, z) for y, z in prof] + [(x1, y, z) for y, z in prof]
    f = []
    rng = n if closed else n - 1
    for i in range(rng):
        j = (i + 1) % n
        f.append((i, j, n + j, n + i))
    if closed:
        f.append(tuple(reversed(range(n))))
        f.append(tuple(range(n, 2 * n)))
    return mesh_from(name, v, f, m, parent, c)

# ================================================================ ENVIRONMENT
X0, X1 = -45, 150
BT = 3.0
if MODE == "left":
    box("Shoulder_Lanes_Asphalt", X0, X1, -12, BT, -0.1, 0.0, M["asphalt"], c=C_ENV)
    box("Opposing_Asphalt", X0, X1, BT + 0.6, 16, -0.1, 0.0, M["asphalt"], c=C_ENV)
    box("Ground_Far", X0 - 200, X1 + 200, -120, 120, -0.35, -0.3, M["ground"], c=C_ENV)
    box("Edge_Line_Yellow", X0, X1, -0.06, 0.06, 0.0, 0.004, M["yellow"], c=C_ENV)
    box("Edge_Line_Yellow_Opp", X0, X1, 4.5, 4.62, 0.0, 0.004, M["yellow"], c=C_ENV)
    box("Edge_Line_White_Right", X0, X1, -11.1, -10.98, 0.0, 0.004, M["white"], c=C_ENV)
    x = X0
    while x < X1:
        for yy in (-3.66, -7.32):
            box("Lane_Dash", x, x + 3.0, yy - 0.06, yy + 0.06, 0.0, 0.004, M["white"], c=C_ENV)
        x += 12.0
    BAR = [(BT, 0.0), (BT, 0.075), (BT + 0.18, 0.33), (BT + 0.225, 0.9), (BT + 0.375, 0.9),
           (BT + 0.42, 0.33), (BT + 0.6, 0.075), (BT + 0.6, 0.0)]
    extrude_profile("Median_Barrier_SafetyShape", BAR, X0, X1, M["concrete"], c=C_ENV)
    for px in (-20, 62, 120):
        cyl("Light_Pole", 0.12, 11.5, (px, BT + 0.3, 0.9 + 5.75), M["pole"], c=C_ENV, verts=12)
        beam("Light_Arm_L", (px, BT + 0.3, 12.2), (px, BT - 2.6, 12.6), 0.06, M["pole"], c=C_ENV)
        beam("Light_Arm_R", (px, BT + 0.3, 12.2), (px, BT + 3.2, 12.6), 0.06, M["pole"], c=C_ENV)


else:
    # right shoulder: lanes on +Y, paved shoulder y 0..3, pavement edge at y=0 rolling off to gravel and a dirt slope
    box("Shoulder_Lanes_Asphalt", X0, X1, 0.0, 15, -0.1, 0.0, M["asphalt"], c=C_ENV)
    box("Edge_Line_White", X0, X1, 2.94, 3.06, 0.0, 0.004, M["white"], c=C_ENV)
    xx = X0
    while xx < X1:
        for yy in (6.72, 10.38):
            box("Lane_Dash", xx, xx + 3.0, yy - 0.06, yy + 0.06, 0.0, 0.004, M["white"], c=C_ENV)
        box("Rumble_Strip", xx, xx + 11.5, 2.45, 2.85, -0.004, 0.002, M["steel"], c=C_ENV)
        xx += 12.0
    mesh_from("Gravel_Verge", [(X0, 0.0, -0.03), (X1, 0.0, -0.03), (X1, -1.6, -0.12), (X0, -1.6, -0.12)], [(0, 1, 2, 3)], M["gravel"], c=C_ENV)
    mesh_from("Dirt_Embankment", [(X0, -1.6, -0.12), (X1, -1.6, -0.12), (X1, -9, -2.2), (X0, -9, -2.2)], [(0, 1, 2, 3)], M["dirt"], c=C_ENV)
    box("Ground_Far", X0 - 200, X1 + 200, -120, 120, -2.3, -2.25, M["ground"], c=C_ENV)
    for px in range(-40, 150, 4):
        beam("Fence_Post", (px, -10, -2.2), (px, -10, -0.4), 0.03, M["pole"], c=C_ENV, verts=6)
    box("Fence_Mesh", X0, X1, -10.01, -9.99, -2.2, -0.4, M["pole"], c=C_ENV).display_type = 'WIRE'
    for px in (-10, 50, 110):
        cyl("Light_Pole", 0.12, 11.5, (px, -2.5, 5.0), M["pole"], c=C_ENV, verts=12)
        beam("Light_Arm", (px, -2.5, 10.6), (px, 1.5, 11.0), 0.06, M["pole"], c=C_ENV)

def car(name, x, y, m):
    box(name + "_Body", x - 2.3, x + 2.3, y - 0.9, y + 0.9, 0.3, 1.0, m, bevel=0.12, c=C_ENV)
    box(name + "_Cabin", x - 1.2, x + 1.0, y - 0.8, y + 0.8, 1.0, 1.45, M["glass"], bevel=0.12, c=C_ENV)
    for dx in (-1.45, 1.45):
        for dy in (-0.8, 0.8):
            cyl(name + "_Wheel", 0.33, 0.22, (x + dx, y + dy, 0.33), M["tire"], rot=(math.pi / 2, 0, 0), c=C_ENV, verts=16)
if MODE == "left":
    car("Traffic_Car_1", 62, -5.5, M["car1"]); car("Traffic_Car_2", 10, -9.2, M["car2"]); car("Opposing_Car", 70, 9.5, M["car1"])
else:
    car("Traffic_Car_1", 62, 5.0, M["car1"]); car("Traffic_Car_2", 12, 8.6, M["car2"])

# ================================================================ RIG
RIG = empty("LANCER_RIG", (0, 0, 0), c=C_RIG)
TY0, TY1 = 0.35, 2.85          # truck body sides (y)
TCY = (TY0 + TY1) / 2
CY0, CY1 = 1.55, 2.85          # conveyor belt span (y), 1.3 m wide, beside the cab
CCY = (CY0 + CY1) / 2
CAB_Y1 = 1.47                  # narrow offset half-cab (crane-carrier style) on the right

# ---------------- host truck: low chassis, right-side half-cab with a clear forward view
TRUCK = empty("TRUCK", (0, 0, 0), RIG)
def wheel(name, x, y, dual=False, parent=None):
    w = 0.55 if dual else 0.32
    cyl(name + "_Tire", 0.52, w, (x, y, 0.52), M["tire"], rot=(math.pi / 2, 0, 0), parent=parent, verts=28)
    cyl(name + "_Rim", 0.3, w + 0.02, (x, y, 0.52), M["rim"], rot=(math.pi / 2, 0, 0), parent=parent, verts=20)
for ax, dual in ((-1.35, False), (-5.6, True), (-6.95, True)):
    for yy in (TY0 + 0.3, TY1 - 0.3):
        wheel("Truck_Axle%.1f" % ax, ax, yy, dual, TRUCK)
box("Frame_Rail_L", -8.3, -0.2, TCY + 0.35, TCY + 0.5, 0.62, 0.92, M["steel"], TRUCK)
box("Frame_Rail_R", -8.3, -0.2, TCY - 0.5, TCY - 0.35, 0.62, 0.92, M["steel"], TRUCK)
box("Cab", -2.25, 0.0, TY0, CAB_Y1, 1.08, 3.05, M["truck"], TRUCK, bevel=0.1)
# lower cab fairings ahead of and behind the front wheel (the wheel arch stays open for steering and jounce)
for x0_, x1_ in ((-0.72, 0.0), (-2.25, -1.98)):
    box("Cab_Lower_Fairing", x0_, x1_, TY0, CAB_Y1, 0.95, 1.1, M["truck"], TRUCK, bevel=0.04)
box("Cab_Stripe", -2.26, 0.01, TY0 - 0.01, CAB_Y1 + 0.01, 1.2, 1.32, M["teal"], TRUCK)
box("Windshield", -0.05, 0.015, TY0 + 0.1, CAB_Y1 - 0.1, 1.5, 2.9, M["glass"], TRUCK)
box("Chin_Window", -0.05, 0.015, TY0 + 0.15, CAB_Y1 - 0.15, 1.14, 1.4, M["glass"], TRUCK)
box("Side_Window_R", -1.5, -0.25, TY0 - 0.015, TY0 + 0.02, 1.5, 2.8, M["glass"], TRUCK)
box("Side_Window_L", -1.5, -0.25, CAB_Y1 - 0.02, CAB_Y1 + 0.015, 1.6, 2.6, M["glass"], TRUCK)
# battery-electric: the pod under the conveyor holds the inverters and ePTO motor-generator, not an engine
box("Charge_Port_MCS", -1.95, -1.7, TY0 - 0.02, TY0 + 0.01, 1.0, 1.25, M["teal"], TRUCK, bevel=0.02)
box("Front_Bumper", -0.1, 0.22, TY0, TY1, 0.38, 0.72, M["steel"], TRUCK, bevel=0.03)
box("Cab_Beacon_Bar", -1.6, -1.3, TY0 + 0.1, CAB_Y1 - 0.1, 3.05, 3.17, M["amber"], TRUCK)
box("Sensor_Mast", -1.0, -0.85, TY0 + 0.15, TY0 + 0.3, 3.05, 3.3, M["steel"], TRUCK)
box("Lidar_Camera_Pod", -1.05, -0.8, TY0 + 0.1, TY0 + 0.35, 3.3, 3.45, M["steel"], TRUCK, bevel=0.03)
# about 400 kWh usable in four frame-mounted packs (two per side), between the front axle and the tandem
for nm, x0, x1, yy0, yy1 in (("Battery_Pack_R1", -5.0, -3.6, TY0 + 0.02, TY0 + 0.52), ("Battery_Pack_L1", -5.0, -3.6, TY1 - 0.52, TY1 - 0.02),
                             ("Battery_Pack_L2", -3.55, -2.42, TY1 - 0.52, TY1 - 0.02)):
    box(nm, x0, x1, yy0, yy1, 0.40, 0.92, M["pack"], TRUCK, bevel=0.04)
    box(nm + "_Band", x0 - 0.005, x1 + 0.005, yy0 - 0.005, yy1 + 0.005, 0.78, 0.83, M["teal"], TRUCK)
box("Battery_Pack_Center", -5.2, -2.45, TCY - 0.33, TCY + 0.33, 0.35, 0.6, M["pack"], TRUCK, bevel=0.03)
for xx in (-5.6, -6.95):
    box("E_Axle_Motor", xx - 0.28, xx + 0.28, TCY - 0.3, TCY + 0.3, 0.32, 0.72, M["teal"], TRUCK, bevel=0.04)
beam("HV_Cable", (-2.3, TCY + 0.2, 0.68), (-5.25, TCY + 0.1, 0.66), 0.025, M["volt"], TRUCK, verts=6)
# head camera on a short mast at the front-left corner: covers the part of the head the conveyor hides
beam("Head_Cam_Mast", (0.05, CAB_Y1 - 0.08, 2.9), (0.05, CAB_Y1 - 0.08, 3.35), 0.035, M["steel"], TRUCK)
box("Head_Cam", -0.03, 0.19, CAB_Y1 - 0.18, CAB_Y1 + 0.02, 3.35, 3.5, M["steel"], TRUCK, bevel=0.02)


# ---------------- conveyor: two belts with a drop transfer over the slew kingpin.
# A flat cleated belt cannot bend sideways, so the slewing joint has to be a transfer: the FEEDER belt slews with the
# head on the bumper kingpin and drops onto the MAIN belt right over the kingpin, where the drop point barely moves as
# the front end slews. The feeder also luffs about its own head pulley, so the foot rises with the head in transit.
# MAIN: fixed 15 deg incline from just behind the bumper to the back of the body (same line as before).
CONV = empty("CONVEYOR", (0, 0, 0), RIG)
BELT_T = 0.3            # bed depth: carry belt on a UHMW slider bed, return strand with folded flights, return pan
INC_DEG = 15.0
INC = math.radians(INC_DEG)
TAN = math.tan(INC)
def inc_z(x):
    return 0.3 + (3.4 - x) * TAN
def surf(x):
    return inc_z(x) + BELT_T / 2
TOPI = Vector((-7.9, CCY, inc_z(-7.9)))
HEND_A = TOPI.x
NRM = Vector((math.sin(INC), 0, math.cos(INC)))
SLEW_X = 0.3
FOOT = Vector((3.4, CCY, 0.35))          # feeder foot pulley (bed centreline)
FHD = Vector((0.45, CCY, 1.40))          # feeder head pulley = luff pivot
MTL = Vector((-0.15, CCY, inc_z(-0.15)))  # main tail pulley
FDIR = (FHD - FOOT).normalized()
LF = (FHD - FOOT).length
FINC = math.atan2(FHD.z - FOOT.z, FOOT.x - FHD.x)
FNRM = Vector((math.sin(FINC), 0, math.cos(FINC)))
MDIR = (TOPI - MTL).normalized()
LM = (TOPI - MTL).length
def atf(s, hn, yy):
    """point on the feeder: s along the belt from the foot pulley, hn above the carry surface"""
    q = FOOT + FDIR * s + FNRM * (BELT_T / 2 + hn)
    return Vector((q.x, yy, q.z))
def atm(s, hn, yy):
    """point on the main belt: s along the belt from the main tail pulley"""
    q = MTL + MDIR * s + NRM * (BELT_T / 2 + hn)
    return Vector((q.x, yy, q.z))
def sm_of_x(x):
    return (MTL.x - x) / math.cos(INC)
def sloped_box(name, x0, x1, y0, y1, zb, ztop, m, parent=None, c=None):
    """box whose top follows ztop(x) linearly between x0 and x1 (x0 < x1)"""
    a, b = ztop(x0), ztop(x1)
    v = [(x0, y0, zb), (x1, y0, zb), (x1, y1, zb), (x0, y1, zb), (x0, y0, a), (x1, y0, b), (x1, y1, b), (x0, y1, a)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh_from(name, v, f, m, parent, c)
BIN_FRONT = -2.4
CAB_BACK = -2.25

# slewing kingpin: pedestal bolted to the bumper face, slew ring, slew frame that carries the feeder yoke and the lift links
SWING = empty("HEAD_SWING", (SLEW_X, CCY, 0.86), RIG)
FEED = empty("FEEDER_LUFF", tuple(FHD), SWING)
box("Slew_Pedestal", 0.22, 0.62, CCY - 0.36, CCY + 0.36, 0.56, 0.74, M["steel"], TRUCK, bevel=0.02)
cyl("Slew_Bearing", 0.32, 0.12, (SLEW_X, CCY, 0.80), M["teal"], parent=CONV, verts=28)
# the slew frame is narrow behind the kingpin (it must clear the cab face at +/-22 deg) and reaches forward to the link towers
box("Slew_Frame", 0.24, 0.62, CCY - 0.42, CCY + 0.42, 0.86, 0.98, M["steel"], SWING, bevel=0.02)
for sgn in (-1, 1):
    ya, yb = (CCY - 0.95, CCY - 0.38) if sgn < 0 else (CCY + 0.38, CCY + 0.865)
    box("Slew_Frame_Arm", 0.40, 0.74, ya, yb, 0.86, 0.98, M["steel"], SWING, bevel=0.02)
for yy in (CY0 - 0.09, CY1 + 0.09):
    box("Feeder_Yoke", FHD.x - 0.09, FHD.x + 0.09, yy - 0.02, yy + 0.02, 0.98, FHD.z + 0.08, M["steel"], SWING, bevel=0.01)
    cyl("Feeder_Luff_Bearing", 0.07, 0.07, (FHD.x, yy, FHD.z), M["teal"], rot=(math.pi / 2, 0, 0), parent=SWING, verts=16)
beam("Feeder_Head_Shaft", (FHD.x, CY0 - 0.12, FHD.z), (FHD.x, CY1 + 0.12, FHD.z), 0.035, M["rim"], FEED, verts=12)
# slew cylinders: bumper to a lever on the slew frame, one each side of the kingpin
for sgn in (-1, 1):
    beam("Slew_Cylinder", (0.18, CCY + sgn * 0.62, 0.66), (0.5, CCY + sgn * 0.3, 0.84), 0.04, M["rim"], TRUCK)

# ---- belts
obox("Conveyor_Tail_Feeder", tuple(FOOT), tuple(FHD), CY1 - CY0, BELT_T, M["belt"], FEED)
obox("Conveyor_Incline_Bed", tuple(MTL), (TOPI.x, CCY, TOPI.z), CY1 - CY0, BELT_T, M["belt"], CONV)
# expanded-metal guard walls with an orange top rail. Main belt: full height on the left all the way, and on the right
# up to the cab's back wall; over the bins the right side is a low lip with gaps at each paddle's exit window.
for side, yy in (("R", CY0 - 0.04), ("L", CY1 + 0.04)):
    a, b = FOOT + FDIR * 0.05, FHD - FDIR * 0.25
    obox("Tail_Wall_" + side, (a.x, yy, a.z + 0.3), (b.x, yy, b.z + 0.3), 0.03, 0.5, M["guard"], FEED)
    obox("Tail_Wall_Rail_" + side, (a.x, yy, a.z + 0.55), (b.x, yy, b.z + 0.55), 0.05, 0.05, M["orange"], FEED)
MW0 = MTL.x - 0.05
obox("Incline_Wall_L", (MW0, CY1 + 0.04, inc_z(MW0) + 0.3), (TOPI.x, CY1 + 0.04, TOPI.z + 0.3), 0.03, 0.5, M["guard"], CONV)
obox("Incline_Wall_Rail_L", (MW0, CY1 + 0.04, inc_z(MW0) + 0.55), (TOPI.x, CY1 + 0.04, TOPI.z + 0.55), 0.05, 0.05, M["orange"], CONV)
WR1 = CAB_BACK - 0.03
obox("Incline_Wall_R", (MW0, CY0 - 0.04, inc_z(MW0) + 0.3), (WR1, CY0 - 0.04, inc_z(WR1) + 0.3), 0.03, 0.5, M["guard"], CONV)
obox("Incline_Wall_Rail_R", (MW0, CY0 - 0.04, inc_z(MW0) + 0.55), (WR1, CY0 - 0.04, inc_z(WR1) + 0.55), 0.05, 0.05, M["orange"], CONV)

# ---- fold-down flights. Each flight is a 50 mm vulcanized base cleat that never moves, plus a 250 mm steel-cored
# rubber blade on a stainless piano hinge. UHMW ears on the blade tips ride under hold-up rails on the carry side, so the
# blades stand 300 mm tall up the incline. Where the rails end, a pair of fold cams (the "manifold") lay the blades back
# flat, trailing. The sort zone and the whole return run therefore see only the 50 mm base cleats (rollback stops),
# the paddles sweep over them, and the folded flights wrap the pulleys in a 0.53 m circle instead of a 1.03 m one.
FLIGHT_H, PITCH = 0.30, 1.2
BASE_H, BLADE_L, BLADE_T = 0.05, 0.25, 0.025
FOLD_B = math.radians(101.5)            # folded: blade tip rests on the belt
ERECT_B = math.radians(-15.0)           # erect: leans 15 deg forward against a hinge stop, ears captured under the rail
FW = CY1 - CY0 - 0.06
F_RISE, F_ERECT, F_FOLD0, F_FOLD1 = 0.15, 0.55, 2.62, 2.92          # feeder zones (s from the foot)
M_RISE, M_ERECT = 0.15, 0.50                                       # main: blades rise in the landing zone
M_FOLD0, M_FOLD1 = sm_of_x(-2.03), sm_of_x(-2.2)                   # main: folded before the first paddle
def fold_angle(s, rise, erect, f0, f1):
    if s < rise:
        return FOLD_B
    if s < erect:
        return FOLD_B + (ERECT_B - FOLD_B) * (s - rise) / (erect - rise)
    if s < f0:
        return ERECT_B
    if s < f1:
        return ERECT_B + (FOLD_B - ERECT_B) * (s - f0) / (f1 - f0)
    return FOLD_B
def flight(at, s, beta, par):
    """base cleat at belt distance s, blade at fold angle beta (0 erect, FOLD_B flat trailing)"""
    p = at(s, 0.0, CCY)
    u = (at(s + 1, 0.0, CCY) - p).normalized()
    n = (at(s, 1.0, CCY) - p).normalized()
    obox("Flight_Base", tuple(p - u * 0.03 + n * BASE_H / 2), tuple(p + u * 0.03 + n * BASE_H / 2), FW, BASE_H, M["flight"], par)
    hinge = p - u * 0.03 + n * BASE_H
    d = -math.sin(beta) * u + math.cos(beta) * n
    tip = hinge + d * BLADE_L
    obox("Flight_Blade", tuple(hinge), tuple(tip), FW - 0.02, BLADE_T, M["flight"], par)
    beam("Flight_Hinge", (hinge.x, CY0 + 0.05, hinge.z), (hinge.x, CY1 - 0.05, hinge.z), 0.012, M["rim"], par, verts=8)
    e = hinge + d * (BLADE_L - 0.03)
    for yy in (CY0 + 0.018, CY1 - 0.018):
        box("Flight_Ear", e.x - 0.02, e.x + 0.02, yy - 0.015, yy + 0.015, e.z - 0.015, e.z + 0.015, M["poly"], par)
for s in (0.5, 1.7, 2.9):
    if s < LF - 0.05:
        flight(atf, s, fold_angle(s, F_RISE, F_ERECT, F_FOLD0, F_FOLD1), FEED)
s = 0.55
while s < LM - 0.1:
    flight(atm, s, fold_angle(s, M_RISE, M_ERECT, M_FOLD0, M_FOLD1), CONV)
    s += PITCH
# hold-up rails, fold cams and erecting ramps (teal) along both belt edges, inside the walls
EAR_H = BASE_H + BLADE_L - 0.03
def rails(at, par, r0, r1, f0, f1, e0, e1, tag):
    for yy in (CY0 + 0.018, CY1 - 0.018):
        obox("Flight_Hold_Rail", tuple(at(r0, EAR_H + 0.03, yy)), tuple(at(r1, EAR_H + 0.03, yy)), 0.03, 0.02, M["rim"], par)
        obox("Flight_Fold_Cam", tuple(at(f0, EAR_H + 0.03, yy)), tuple(at(f1, 0.07, yy)), 0.035, 0.03, M["teal"], par)
        obox("Flight_Erect_Ramp", tuple(at(e0, 0.02, yy)), tuple(at(e1, EAR_H - 0.03, yy)), 0.035, 0.03, M["teal"], par)
        # the hold-up rail hangs from the guard wall on short brackets
        r = r0 + 0.25
        while r < r1:
            a = at(r, EAR_H + 0.04, yy)
            b = at(r, EAR_H + 0.04, CY0 - 0.04 if yy < CCY else CY1 + 0.04)
            beam("Flight_Rail_Bracket", tuple(a), tuple(b), 0.008, M["rim"], par, verts=6)
            r += 0.7
rails(atf, FEED, F_ERECT - 0.05, F_FOLD0, F_FOLD0, F_FOLD1, F_RISE, F_ERECT, "F")
rails(atm, CONV, M_ERECT - 0.05, M_FOLD0, M_FOLD0, M_FOLD1, M_RISE, M_ERECT, "M")

# ---- hold-down roller gates, mounted on the guard-wall top rails of the belt they serve (two on the feeder, one on the
# main belt), so the hardware moves with its own belt in every pose. A trailing arm pivots on a cross beam 1.2 m above
# the belt; a gas strut per side presses the roller down; an adjustable down-stop parks the roller 60 mm above the
# erect flight tips, so empty pockets pass untouched. The roller rises for anything taller than about 0.36 m.
GATE_ROLL_H, GATE_PIV_H, GATE_ARM_DS = 0.48, 1.15, 0.55
def gate(at, sr, par, ywall_r=CY0 - 0.04, ywall_l=CY1 + 0.04):
    sp = sr - GATE_ARM_DS
    for yy in (ywall_r, ywall_l):
        beam("Holddown_Post", tuple(at(sp, 0.425, yy)), tuple(at(sp, GATE_PIV_H + 0.07, yy)), 0.025, M["steel"], par)
        box_c = at(sp, 0.55, yy)
        box("Holddown_Down_Stop", box_c.x - 0.04, box_c.x + 0.04, yy - 0.012, yy + 0.025 if yy < CCY else yy + 0.012, box_c.z - 0.03, box_c.z + 0.03, M["poly"], par)
    beam("Holddown_Beam", tuple(at(sp, GATE_PIV_H + 0.07, ywall_r - 0.03)), tuple(at(sp, GATE_PIV_H + 0.07, ywall_l + 0.03)), 0.045, M["orange"], par)
    for yy in (CCY - 0.625, CCY + 0.625):
        beam("Holddown_Arm", tuple(at(sp, GATE_PIV_H, yy)), tuple(at(sr, GATE_ROLL_H, yy)), 0.028, M["steel"], par)
        cyl("Holddown_Arm_Pivot", 0.045, 0.06, tuple(at(sp, GATE_PIV_H, yy)), M["teal"], rot=(math.pi / 2, 0, 0), parent=par, verts=14)
        # strut bracket ahead of the pivot; the strut pushes the arm (and the roller) down
        # strut bracket rises ahead of the pivot so the strut works at a 1.5:1 length ratio over the full roller lift
        beam("Holddown_Strut_Bracket", tuple(at(sp, GATE_PIV_H + 0.07, yy)), tuple(at(sp + 0.55, 1.55, yy)), 0.022, M["steel"], par, verts=8)
        mid = at(sp + GATE_ARM_DS * 0.55, GATE_PIV_H - (GATE_PIV_H - GATE_ROLL_H) * 0.55, yy)
        beam("Holddown_Gas_Strut", tuple(at(sp + 0.55, 1.55, yy)), tuple(mid), 0.022, M["teal"], par, verts=10)
    rc = at(sr, GATE_ROLL_H, CCY)
    o = cyl("Holddown_Roller", 0.12, CY1 - CY0 - 0.1, tuple(rc), M["rubber_flap"], rot=(math.pi / 2, 0, 0), parent=par, verts=20)
    beam("Holddown_Roller_Axle", tuple(at(sr, GATE_ROLL_H, CCY - 0.66)), tuple(at(sr, GATE_ROLL_H, CCY + 0.66)), 0.02, M["rim"], par, verts=8)
    return o
GATES_F = (1.85, 2.50)                      # feeder roller positions (s from the foot)
GATE_M_X = -1.92                            # main-belt roller position (x)
for sr in GATES_F:
    gate(atf, sr, FEED)
gate(atm, sm_of_x(GATE_M_X), CONV, ywall_r=CY0 - 0.03)
# lay-down bar: a sprung cross bar 0.7 m over the feeder 0.85 m up from the foot pulley. An upright tall item hits it at
# the top while its base keeps moving, so it tips onto its long side before the first gate.
LD_S, OH_S = 0.85, 1.05
for yy in (CY0 - 0.04, CY1 + 0.04):
    beam("Laydown_Bar_Post", tuple(atf(LD_S, 0.425, yy)), tuple(atf(LD_S, 0.98, yy)), 0.035, M["steel"], FEED)
    beam("Laydown_Bar_Spring", tuple(atf(LD_S, 0.92, yy)), tuple(atf(LD_S - 0.32, 0.86, yy)), 0.022, M["teal"], FEED, verts=8)
    beam("Laydown_Bar_Spring_Anchor", tuple(atf(LD_S - 0.32, 0.86, yy)), tuple(atf(LD_S - 0.32, 0.425, yy)), 0.018, M["steel"], FEED, verts=8)
beam("Laydown_Bar", tuple(atf(LD_S, 0.7, CY0 - 0.07)), tuple(atf(LD_S, 0.7, CY1 + 0.07)), 0.05, M["poly"], FEED, verts=16)
cyl("Laydown_Bar_Sleeve", 0.08, CY1 - CY0 - 0.2, tuple(atf(LD_S, 0.7, CCY)), M["poly"], rot=(math.pi / 2, 0, 0), parent=FEED, verts=18)
for yy in (CY0 - 0.04, CY1 + 0.04):
    beam("Laydown_Bar_Hanger", tuple(atf(LD_S, 0.98, yy)), tuple(atf(LD_S, 0.7, yy)), 0.025, M["steel"], FEED, verts=8)
# overheight light curtain: anything still standing taller than 1.0 m after the bar pauses the belt
for yy in (CY0 - 0.04, CY1 + 0.04):
    beam("Overheight_Curtain_Post", tuple(atf(OH_S, 0.425, yy)), tuple(atf(OH_S, 1.12, yy)), 0.028, M["poly"], FEED, verts=8)
beam("Overheight_Curtain_Beam", tuple(atf(OH_S, 1.0, CY0 - 0.04)), tuple(atf(OH_S, 1.0, CY1 + 0.04)), 0.012, M["laser"], FEED, verts=6)

# ---- pulleys. The main head pulley is a drum motor (motor and gearbox inside the drum) with an integral backstop,
# so nothing sticks out past the 102 in body width.
cyl("Foot_Pulley", 0.2, CY1 - CY0, tuple(FOOT), M["steel"], rot=(math.pi / 2, 0, 0), parent=FEED)
beam("Foot_Pulley_Shaft", (FOOT.x, CY0 - 0.15, FOOT.z), (FOOT.x, CY1 + 0.13, FOOT.z), 0.035, M["rim"], FEED, verts=12)
# curved nose plate concentric with the foot pulley: the scoop floor hands items over the pulley onto the carry strand
nose = []
for i in range(8):
    a = math.radians(-12 + i * 10)
    nose.append((FOOT.x + 0.29 * math.cos(a), FOOT.z + 0.29 * math.sin(a)))
nv, nf = [], []
for (xx, zz) in nose:
    nv += [(xx, CY0 + 0.02, zz), (xx, CY1 - 0.02, zz)]
for i in range(len(nose) - 1):
    nf.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
mesh_from("Foot_Nose_Plate", nv, nf, M["poly"], FEED)
cyl("Feeder_Head_Pulley", 0.2, CY1 - CY0, tuple(FHD), M["steel"], rot=(math.pi / 2, 0, 0), parent=FEED)
cyl("Main_Tail_Pulley", 0.2, CY1 - CY0, tuple(MTL), M["steel"], rot=(math.pi / 2, 0, 0), parent=CONV)
cyl("Head_Pulley", 0.2, CY1 - CY0, (TOPI.x, CCY, TOPI.z), M["steel"], rot=(math.pi / 2, 0, 0), parent=CONV)
for yy in (CY0 + 0.012, CY1 - 0.012):
    cyl("Belt_Backstop" if yy < CCY else "Head_Drum_Motor_Cap", 0.205, 0.024, (TOPI.x, yy, TOPI.z), M["teal"], rot=(math.pi / 2, 0, 0), parent=CONV, verts=24)

# ---- supports from the chassis (nothing rests on the cab): posts on the left frame rail, a cross head under the bed
for xx in (-0.55, -2.32):
    beam("Conveyor_Post", (xx, TCY + 0.425, 0.92), (xx, TCY + 0.425, inc_z(xx) - 0.25), 0.05, M["steel"], CONV)
    box("Conveyor_Post_Head", xx - 0.06, xx + 0.06, CY0 + 0.05, CY1 - 0.05, inc_z(xx) - 0.25, inc_z(xx) - 0.15, M["steel"], CONV)
# front-left wheel runs under the belt: a fender keeps spray and stones off the belt underside
sloped_box("Front_Fender_L", -1.95, -0.75, TY1 - 0.5, TY1, 1.1, lambda x: 1.16, M["steel"], CONV)
# AI sort camera under a hood beside the cab, before the first bin: RGB + near-infrared + thermal, with a light bar
SC0, SC1 = -1.04, -0.08
def hood_z(x):
    return surf(x) + 1.0
# the hood is flat and reaches forward over the transfer, 1.0 m above the feeder head, so it also keeps items from
# bouncing out where the feeder drops onto the main belt
HOOD_TOP = 2.66
box("Sort_Hood", SC0, 0.75, CY0 - 0.02, CY1 + 0.02, HOOD_TOP, HOOD_TOP + 0.04, M["steel"], CONV, bevel=0.01)
obox("Sort_Light_Bar", (SC1 - 0.1, CCY, hood_z(SC1 - 0.1) - 0.03), (SC0 + 0.1, CCY, hood_z(SC0 + 0.1) - 0.03), CY1 - CY0 - 0.1, 0.03, M["sortlight"], CONV)
box("Sort_Camera", -0.66, -0.46, CCY - 0.1, CCY + 0.1, hood_z(-0.56) - 0.3, hood_z(-0.56) - 0.04, M["steel"], CONV, bevel=0.02)
box("Thermal_Camera", -0.66, -0.5, CCY + 0.25, CCY + 0.4, hood_z(-0.56) - 0.22, hood_z(-0.56) - 0.04, M["teal"], CONV, bevel=0.02)
for xx in (SC0 + 0.05, SC1 - 0.05):
    beam("Sort_Camera_Hanger", (xx, CCY, hood_z(xx) - 0.02), (xx, CCY, HOOD_TOP), 0.015, M["steel"], CONV, verts=6)
    for yy in (CY0 - 0.04, CY1 + 0.04):
        beam("Sort_Hood_Post", (xx, yy, inc_z(xx) + 0.575), (xx, yy, HOOD_TOP), 0.02, M["steel"], CONV)
box("Edge_AI_Computer", -2.2, -1.8, TY0 + 0.2, TY0 + 0.6, 3.05, 3.25, M["pack"], CONV, bevel=0.03)

# ---- swing-arm diverter paddles over the folded-flight sort zone. Each pivot hangs from a bracket on the left guard
# wall; the rigid UHMW-faced blade rides 90 mm above the belt (clear of the 50 mm base cleats and folded blades) with
# a nylon strip-brush skirt down to 10 mm. Parked, a blade lies along the left wall; fired, it swings 75 deg in 0.25 s
# so its tip passes the right belt edge and the item leaves through a gap in the right lip.
PAD_L, PAD_SWING = 1.35, math.radians(75)
PAD_B0, PAD_B1 = 0.09, 0.36
PAD_Y = CY1 - 0.04           # pivot over the cleat-free belt edge: a parked blade hugs the left wall
PADDLES = {}
PAD_X = {"HAZ": -2.25, "BIO": -3.64, "REC": -5.03, "ORG": -6.42}
def paddle(key, px, L, parent, c=None):
    pz = surf(px)
    tilt = empty("SORT_TILT_" + key, (px, PAD_Y, pz), parent, c=c)
    piv = empty("SORT_PADDLE_" + key, (px, PAD_Y, pz), tilt, c=c)
    cyl("Paddle_Pivot", 0.038, PAD_B1 + 0.2 - PAD_B0, (px, PAD_Y, pz + (PAD_B1 + 0.2 + PAD_B0) / 2), M["steel"], parent=piv, c=c, verts=12)
    box("Paddle_Blade", px - L, px, PAD_Y - 0.02, PAD_Y + 0.02, pz + PAD_B0, pz + PAD_B1, M["poly"], piv, c=c)
    box("Paddle_Face", px - L + 0.02, px - 0.02, PAD_Y - 0.025, PAD_Y - 0.02, pz + PAD_B0 + 0.02, pz + PAD_B1 - 0.02, M["rubber_flap"], piv, c=c)
    box("Paddle_Brush_Skirt", px - L + 0.02, px - 0.02, PAD_Y - 0.012, PAD_Y + 0.012, pz + 0.01, pz + PAD_B0, M["bristle"], piv, c=c)
    # hanger: from the left wall top rail over to the pivot, with the rotary actuator on top
    box("Paddle_Hanger", px - 0.09, px + 0.09, PAD_Y - 0.06, CY1 + 0.05, pz + PAD_B1 + 0.2, pz + PAD_B1 + 0.27, M["steel"], tilt, c=c)
    box("Paddle_Actuator", px - 0.12, px + 0.12, PAD_Y - 0.12, PAD_Y + 0.07, pz + PAD_B1 + 0.27, pz + PAD_B1 + 0.45, M["teal"], tilt, c=c)
    tilt.rotation_euler = (0, INC, 0)
    PADDLES[key] = piv
    return piv
# exit windows in the right lip: the item leaves near the blade tip
def exit_window(px):
    return (px - 0.58, px - 0.08)
LIP_GAPS = sorted(exit_window(px) for px in PAD_X.values())
xa = WR1
for (g0, g1) in sorted(LIP_GAPS, key=lambda g: -g[1]):
    if xa > g1 + 0.02:
        obox("Ramp_Lip_R", (xa, CY0 - 0.04, inc_z(xa) + 0.2), (g1, CY0 - 0.04, inc_z(g1) + 0.2), 0.05, 0.1, M["orange"], CONV)
    xa = g0
obox("Ramp_Lip_R", (xa, CY0 - 0.04, inc_z(xa) + 0.2), (TOPI.x, CY0 - 0.04, TOPI.z + 0.2), 0.05, 0.1, M["orange"], CONV)
# bins along the ramp, front to back: hazmat tote, sealed bio bin, then (option A) recyclables, organics, landfill.
# Landfill and bulky are not pushed: they ride over the head pulley into the deepest bay at the back.
BINS_X = {"haz": (-3.0, -2.42), "bio": (-4.45, -3.05), "recycle": (-5.68, -4.5), "organic": (-7.2, -5.73), "landfill": (-8.24, -7.25)}
paddle("HAZ", PAD_X["HAZ"], PAD_L, CONV)
paddle("BIO", PAD_X["BIO"], PAD_L, CONV)

# power electronics pod beside the cab, under the main belt: its top follows the belt's return pan, inboard of the wheel
sloped_box("Power_Electronics_Pod", -2.2, -0.66, CAB_Y1 + 0.05, TY1 - 0.52, 0.93, lambda x: min(1.45, surf(x) - 0.34), M["truck"], TRUCK)
box("Power_Electronics_Badge", -1.7, -1.0, TY1 - 0.52, TY1 - 0.51, 0.98, 1.12, M["teal"], TRUCK)


# ---------------- Lancer head. Kinematic chain: slew frame (HEAD_SWING, kingpin at the bumper) -> four parallel lift
# links -> head carrier (LANCER_HEAD: load wheels, foot-pulley bearings) -> head turntable at the belt foot (HEAD_YAW:
# scoop, reel, side walls, lance modules). Lateral float is a slew of the whole front end about the kingpin; the head
# counter-rotates on its turntable so it stays parallel to the barrier while the feeder foot moves with it.
HEAD = empty("LANCER_HEAD", (3.4, TCY, 0.4), SWING)
HY = empty("HEAD_YAW", (FOOT.x, CCY, 0.4), HEAD)
LIP = 4.4
MY0, MY1 = 0.55, 2.97   # mouth span (y): ~2.4 m, the whole working width of the shoulder
SCOOP_X, SCOOP_Z = 3.86, 0.28
def scoop_z(x):
    return 0.02 + (LIP - x) / (LIP - SCOOP_X) * (SCOOP_Z - 0.02)
# parallel lift links: inclined 21 deg down toward the head, so a 600 mm lift moves the head forward by the same
# 0.15 m that the luffing feeder foot moves; the foot pulley never slides on its bearings.
LINK_L, LINK_TH0 = 2.5, math.radians(-21.0)
LINK_FX, LINK_FZ = (3.0, 0.72), (3.0, 0.40)
LINK_Y = (CY0 - 0.235, CY1 + 0.18)
PLATE_Y = (CY0 - 0.17, CY1 + 0.13)
LINK_DX, LINK_DZ = LINK_L * math.cos(LINK_TH0), LINK_L * math.sin(LINK_TH0)
for side, yy in zip(("R", "L"), LINK_Y):
    for lvl, fz in (("U", LINK_FX[1]), ("L", LINK_FZ[1])):
        rp = Vector((3.0 - LINK_DX, yy, fz - LINK_DZ))
        pv = empty("LIFT_LINK_%s%s" % (lvl, side), tuple(rp), SWING)
        beam("Lift_Link_" + ("Upper" if lvl == "U" else "Lower"), tuple(rp), (3.0, yy, fz), 0.04, M["steel"], pv)
        cyl("Lift_Link_Pin", 0.055, 0.1, tuple(rp), M["teal"], rot=(math.pi / 2, 0, 0), parent=SWING, verts=14)
        cyl("Lift_Link_Pin", 0.055, 0.1, (3.0, yy, fz), M["teal"], rot=(math.pi / 2, 0, 0), parent=HEAD, verts=14)
    rx = 3.0 - LINK_DX
    box("Link_Tower", rx - 0.06, rx + 0.06, yy - 0.03, yy + 0.03, 0.86, LINK_FX[1] - LINK_DZ + 0.08, M["steel"], SWING, bevel=0.01)
    box("Link_Tower_Foot", rx - 0.12, rx + 0.06, yy - 0.05, yy + 0.05, 0.86, 0.94, M["steel"], SWING)
# lift actuators: rotary actuators on the upper rear link pins (constant-pressure float in work, lock in transit)
for yy in LINK_Y:
    rp = Vector((3.0 - LINK_DX, yy, LINK_FX[1] - LINK_DZ))
    cyl("Head_Lift_Actuator", 0.08, 0.06, (rp.x, yy + (-0.065 if yy < CCY else -0.065), rp.z), M["teal"], rot=(math.pi / 2, 0, 0), parent=SWING, verts=18)
# head carrier: two side plates outside the feeder, joined under the feeder by the load-wheel axle
for yy in PLATE_Y:
    box("Carrier_Side_Plate", 2.78, 3.46, yy - 0.02, yy + 0.02, 0.10, 0.80, M["teal"], HEAD, bevel=0.01)
    box("Foot_Bearing_Block", FOOT.x - 0.07, FOOT.x + 0.07, yy + (0.02 if yy < CCY else -0.07), yy + (0.07 if yy < CCY else -0.02), FOOT.z - 0.07, FOOT.z + 0.07, M["steel"], HEAD, bevel=0.01)
HW_X, HW_R = 2.95, 0.12
for nm, yy in (("Head_Load_Wheel_R", CY0 - 0.06), ("Head_Load_Wheel_L", CY1 + 0.025)):
    cyl(nm, HW_R, 0.14, (HW_X, yy, HW_R), M["poly"], rot=(math.pi / 2, 0, 0), parent=HEAD, verts=24)
    cyl(nm + "_Hub", 0.06, 0.17, (HW_X, yy, HW_R), M["steel"], rot=(math.pi / 2, 0, 0), parent=HEAD, verts=12)
beam("Head_Wheel_Axle", (HW_X, CY0 - 0.15, HW_R), (HW_X, CY1 + 0.14, HW_R), 0.035, M["steel"], HEAD)
# head turntable: an arc track on the carrier ahead of the foot pulley, rollers under the scoop ride on it
trk = []
for i in range(13):
    a = math.radians(-60 + i * 10)
    trk.append(Vector((FOOT.x + 0.52 * math.cos(a), CCY + 0.52 * math.sin(a), 0.08)))
for i in range(12):
    beam("Head_Yaw_Track", tuple(trk[i]), tuple(trk[i + 1]), 0.022, M["steel"], HEAD, verts=8)
for k, yy in ((0, PLATE_Y[0]), (12, PLATE_Y[1])):
    beam("Head_Yaw_Track_Arm", tuple(trk[k]), (3.44, yy, 0.12), 0.022, M["steel"], HEAD, verts=8)
for a in (-20, 0, 20):
    p = Vector((FOOT.x + 0.52 * math.cos(math.radians(a)), CCY + 0.52 * math.sin(math.radians(a)), 0.0))
    cyl("Head_Yaw_Roller", 0.05, 0.06, (p.x, p.y, 0.14), M["poly"], parent=HY, verts=14)
    beam("Head_Yaw_Roller_Post", (p.x, p.y, 0.17), (p.x, p.y, scoop_z(p.x) - 0.01), 0.018, M["steel"], HY, verts=8)
# scoop floor: hardened steel ramp from the lip up to the nose plate over the foot pulley
# on the barrier side the floor stops 190 mm short of the mouth edge: the guide rollers run in that pocket, behind a
# rubber skirt, and the side wall starts above them
MYF = MY1 - 0.19
mesh_from("Scoop_Floor", [
    (LIP, MY0, 0.02), (LIP, MYF, 0.02), (SCOOP_X, MYF, SCOOP_Z), (SCOOP_X, MY0, SCOOP_Z),
    (LIP + 0.08, MY0, 0.005), (LIP + 0.08, MY1, 0.005), (LIP, MY1, 0.02)],
    [(0, 1, 2, 3), (4, 5, 6, 1, 0)], M["steel"], HY)
# capture apron: a wide, low dustpan ahead of the reel. The brooms and the verge wing sweep material onto it, its
# guide walls lean outward and converge, and the reel tines pull everything off its back edge into the scoop.
APRON_X = LIP + 0.65
mesh_from("Capture_Apron", [(LIP, MY0, 0.02), (LIP, MY1, 0.02), (APRON_X, MY1 - 0.02, 0.004), (APRON_X, MY0, 0.004)],
          [(0, 1, 2, 3)], M["steel"], HY)
box("Cutting_Edge_UHMW", APRON_X - 0.08, APRON_X + 0.04, MY0, MY1 - 0.02, 0.0, 0.025, M["poly"], HY)
for i in range(9):
    yy = MY0 + 0.15 + i * (MY1 - MY0 - 0.3) / 8
    beam("Apron_Guide_Rib", (APRON_X - 0.1, yy, 0.016), (LIP + 0.04, MY0 + (yy - MY0) * 0.98 + 0.01, 0.03), 0.01, M["poly"], HY, verts=6)
def funnel_guide(name, side, parent):
    """traffic-side guide wall: the foot converges toward the mouth, the top leans outward like a funnel"""
    y_in, s_ = (MY0, -1) if side == "R" else (MY1, 1)
    out = lambda d: y_in + s_ * d
    mesh_from(name, [(LIP, out(0.0), 0.02), (APRON_X, out(0.38), 0.0), (APRON_X, out(0.62), 0.5), (LIP, out(0.2), 0.62)],
              [(0, 1, 2, 3)], M["orange"], parent)
    mesh_from(name + "_Skirt", [(LIP + 0.03, out(0.03), -0.01), (APRON_X, out(0.40), -0.02), (APRON_X, out(0.42), 0.06), (LIP + 0.03, out(0.05), 0.07)],
              [(0, 1, 2, 3)], M["rubber_flap"], parent)
    beam(name + "_Stay", (LIP + 0.03, out(0.03), 0.75), (APRON_X - 0.08, out(0.56), 0.44), 0.025, M["steel"], parent, verts=8)
# side walls: straight, so the full-width reel fits between them; a cross draper on the traffic side carries material
# toward the belt and two throat deflectors steer it onto the nose plate
mesh_from("Funnel_Wall_Traffic", [(LIP, MY0, 0.02), (SCOOP_X, MY0, SCOOP_Z), (SCOOP_X, MY0, 1.45), (LIP, MY0, 1.35)], [(0, 1, 2, 3)], M["orange"], HY)
# rubber transition flap: bridges the gap between the scoop's rear edge and the nose plate, which stays open so the
# head can yaw +/-14 deg on its turntable without the steel edges meeting
mesh_from("Scoop_Transition_Flap", [(SCOOP_X + 0.01, CY0 - 0.02, SCOOP_Z), (SCOOP_X + 0.01, MY1 - 0.2, SCOOP_Z),
          (FOOT.x + 0.3, MY1 - 0.2, FOOT.z - 0.03), (FOOT.x + 0.3, CY0 - 0.02, FOOT.z - 0.03)], [(0, 1, 2, 3)], M["rubber_flap"], HY)
MYW = MY1 - 0.05
mesh_from("Funnel_Wall_Barrier", [(LIP, MYW, 0.42), (SCOOP_X, MYW, 0.42), (SCOOP_X, MYW, 1.45), (LIP, MYW, 1.35)], [(0, 1, 2, 3)], M["orange"], HY)
mesh_from("Barrier_Side_Skirt", [(LIP, MYF, 0.02), (SCOOP_X, MYF, SCOOP_Z), (SCOOP_X, MYF + 0.02, 0.42), (LIP, MYF + 0.02, 0.42)], [(0, 1, 2, 3)], M["rubber_flap"], HY)
box("Barrier_Side_Skirt_Rail", SCOOP_X, LIP, MYF, MYW, 0.42, 0.45, M["steel"], HY)
DR0, DR1, DX0, DX1 = MY0 + 0.07, CY0 - 0.22, SCOOP_X + 0.05, LIP - 0.08
mesh_from("Cross_Draper", [(DX0, DR0, scoop_z(DX0) + 0.03), (DX1, DR0, scoop_z(DX1) + 0.03), (DX1, DR1, scoop_z(DX1) + 0.03), (DX0, DR1, scoop_z(DX0) + 0.03)],
          [(0, 1, 2, 3)], M["belt"], HY)
for yy in (DR0, DR1):
    beam("Draper_Roller", (DX0, yy, scoop_z(DX0) + 0.04), (DX1, yy, scoop_z(DX1) + 0.04), 0.03, M["rim"], HY, verts=10)
box("Draper_Motor", DX1 - 0.12, DX1, DR1 - 0.06, DR1 + 0.06, scoop_z(DX1), scoop_z(DX1) + 0.12, M["teal"], HY)
mesh_from("Scoop_Back_Curb", [(SCOOP_X, MY0, SCOOP_Z), (SCOOP_X, DR1 + 0.04, SCOOP_Z), (SCOOP_X, DR1 + 0.04, SCOOP_Z + 0.08), (SCOOP_X, MY0, SCOOP_Z + 0.08)],
          [(0, 1, 2, 3)], M["steel"], HY)
mesh_from("Throat_Deflector", [(SCOOP_X + 0.04, DR1 + 0.02, SCOOP_Z), (3.62, CY0 - 0.1, SCOOP_Z + 0.03), (3.62, CY0 - 0.1, 0.7), (SCOOP_X + 0.04, DR1 + 0.02, 0.7)],
          [(0, 1, 2, 3)], M["orange"], HY)
# barrier shoe: wear plate that matches the barrier toe and rides 25 mm off the face, ahead of the mid guide roller
MOD_L = empty("MODULE_BARRIER", (LIP, MY1, 0.3), HY)   # quick-attach lance module, median side
SHOE = [(MY1 + 0.005, 0.03), (MY1 + 0.005, 0.07), (MY1 + 0.1, 0.25), (MY1 - 0.06, 0.25), (MY1 - 0.06, 0.03)]
extrude_profile("Barrier_Shoe_UHMW", SHOE, LIP + 0.08, APRON_X, M["poly"], parent=MOD_L)
funnel_guide("Funnel_Guide_Traffic", "R", MOD_L)   # left shoulder: traffic is on the right of the head
# reel housing (lifts for bulky items) and pickup reel; the reel sits ahead of the foot nose plate
REEL_C = Vector((4.12, (MY0 + MY1) / 2, 0.80))
HOOD = empty("REEL_HOOD", (SCOOP_X + 0.02, REEL_C.y, 1.45), HY)
hood_prof = []
for i in range(12):
    a = math.radians(-10 + i * 160 / 11)
    hood_prof.append((REEL_C.x + 0.78 * math.cos(a), REEL_C.z + 0.78 * math.sin(a)))
hv, hf = [], []
for (xx, zz) in hood_prof:
    hv += [(xx, MY0 + 0.05, zz), (xx, MY1 - 0.07, zz)]
for i in range(len(hood_prof) - 1):
    a = 2 * i
    hf.append((a, a + 1, a + 3, a + 2))
mesh_from("Reel_Hood", hv, hf, M["orange"], HOOD)
box("Hood_Stripe", REEL_C.x - 0.02, REEL_C.x + 0.03, MY0 + 0.05, MY1 - 0.07, REEL_C.z + 0.785, REEL_C.z + 0.81, M["teal"], HOOD)
box("Spray_Bar", REEL_C.x + 0.6, REEL_C.x + 0.66, MY0 + 0.1, MY1 - 0.1, REEL_C.z + 0.38, REEL_C.z + 0.44, M["rim"], HOOD)
REEL = empty("REEL", tuple(REEL_C), HOOD)
RY0, RY1 = MY0 + 0.14, MYF - 0.06
cyl("Reel_Core", 0.12, RY1 - RY0, (REEL_C.x, (RY0 + RY1) / 2, REEL_C.z), M["steel"], rot=(math.pi / 2, 0, 0), parent=REEL)
for k in range(6):
    a = k * math.pi / 3
    off = Vector((0.5 * math.cos(a), 0, 0.5 * math.sin(a)))
    tb = REEL_C + off
    beam("Reel_TineBar", (tb.x, RY0 - 0.02, tb.z), (tb.x, RY1 + 0.02, tb.z), 0.035, M["steel"], REEL, verts=8)
    for t in range(9):
        yy = RY0 + 0.12 + t * (RY1 - RY0 - 0.24) / 8
        tip = REEL_C + off * 1.18
        beam("Reel_Tine", (tb.x, yy, tb.z), (tip.x, yy, tip.z), 0.018, M["rubber_flap"], REEL, verts=6)
    beam("Reel_Spoke", (REEL_C.x, RY0, REEL_C.z), (tb.x, RY0, tb.z), 0.025, M["steel"], REEL, verts=8)
    beam("Reel_Spoke", (REEL_C.x, RY1, REEL_C.z), (tb.x, RY1, tb.z), 0.025, M["steel"], REEL, verts=8)
# hood lift arms (pivot on the side-wall rear corners) + cylinders
for yy in (MY0 + 0.05, MY1 - 0.11):
    beam("Hood_Lift_Arm", (SCOOP_X + 0.02, yy, 1.45), (REEL_C.x, yy, REEL_C.z), 0.04, M["steel"], HOOD)
    yo = MY0 - 0.05 if yy < CCY else MY1 + 0.05
    beam("Hood_Lift_Cyl", (SCOOP_X + 0.08, yo, 0.95), (SCOOP_X + 0.3, yo, 1.3), 0.03, M["rim"], HY)
# skids
for yy in (MY0 + 0.15, MY1 - 0.25):
    box("Skid_Shoe", SCOOP_X + 0.1, LIP - 0.1, yy - 0.05, yy + 0.05, 0.0, 0.05, M["steel"], HY, bevel=0.02)
# the lance: boom carrying the gutter broom and lead guide roller ahead of the mouth. Its root is outboard of the reel.
LT = Vector((6.35, MY1 - 0.02, 0.42))
FOLD_X = 5.0
_a, _b = Vector((LIP + 0.02, MY1 + 0.03, 0.62)), Vector(tuple(LT))
HINGE_L = _a.lerp(_b, (FOLD_X - _a.x) / (_b.x - _a.x))
beam("Lance_Stub", tuple(_a), tuple(HINGE_L), 0.075, M["teal"], MOD_L, verts=16)
beam("Lance_Boom", tuple(HINGE_L), tuple(_b), 0.07, M["teal"], MOD_L, verts=16)
cyl("Lance_Fold_Hinge", 0.1, 0.24, tuple(HINGE_L), M["steel"], rot=(math.pi / 2, 0, 0), parent=MOD_L, verts=16)
beam("Lance_Brace", (FOLD_X - 0.06, MY0 + 0.45, 0.55), tuple(HINGE_L + Vector((-0.06, -0.12, -0.04))), 0.045, M["teal"], MOD_L, verts=12)
# gutter broom: tilted disc spinning against the barrier toe, flicks debris inward into the mouth
BROOM_C = Vector((5.55, MY1 - 0.38, 0.12))
BROOM = empty("BROOM", tuple(BROOM_C), MOD_L)
BROOM.rotation_euler = (math.radians(-8), math.radians(6), 0)
cyl("Broom_Hub", 0.28, 0.12, tuple(BROOM_C + Vector((0, 0, 0.08))), M["steel"], parent=BROOM)
for k in range(28):
    a = k * 2 * math.pi / 28
    tip = BROOM_C + Vector((0.55 * math.cos(a), 0.55 * math.sin(a), -0.09))
    beam("Broom_Bristle", tuple(BROOM_C + Vector((0.2 * math.cos(a), 0.2 * math.sin(a), 0.04))), tuple(tip), 0.022, M["bristle"], BROOM, verts=5)
beam("Broom_Motor_Arm", tuple(BROOM_C + Vector((0, 0, 0.41))), (BROOM_C.x, MY1 - 0.04, 0.5), 0.04, M["steel"], MOD_L)
cyl("Broom_Motor", 0.09, 0.22, tuple(BROOM_C + Vector((0, 0, 0.3))), M["teal"], parent=MOD_L)
# guide rollers: polyurethane wheels tilted to the barrier's lower slope, held on with a constant-force hydraulic arm
def guide_roller(name, x):
    cpt = Vector((x, BT + 0.09 - 0.11, 0.19))       # contact on lower slope
    tilt = math.radians(55)                         # roller axis follows the 55 deg lower face
    o = cyl(name, 0.16, 0.12, tuple(cpt), M["poly"], rot=(0, 0, 0), parent=None, verts=28)
    o.rotation_euler = (-(math.pi / 2 - tilt), 0, 0)
    o.parent = MOD_L
    o.matrix_parent_inverse = MOD_L.matrix_world.inverted()
    hub = cyl(name + "_Hub", 0.06, 0.16, tuple(cpt), M["steel"], parent=None, verts=12)
    hub.rotation_euler = o.rotation_euler
    bpy.context.view_layer.update()
    hub.parent = o
    hub.matrix_parent_inverse = o.matrix_world.inverted()
    beam(name + "_Arm", tuple(cpt + Vector((0, 0.02, 0.12))), (x, MY1 + 0.03, 0.55), 0.035, M["steel"], MOD_L)
    return o
guide_roller("Guide_Roller_Lead", LT.x)
guide_roller("Guide_Roller_Mid", 4.28)
guide_roller("Guide_Roller_Trail", SCOOP_X + 0.04)
# load caster under the lance tip: the boom carries itself instead of hanging off the head
LC = Vector((6.05, MY1 - 0.32, 0.12))
cyl("Lance_Caster", 0.12, 0.09, tuple(LC), M["poly"], rot=(math.pi / 2, 0, 0), parent=MOD_L, verts=20)
beam("Lance_Caster_Fork", tuple(LC + Vector((0, 0.06, 0.05))), (6.05, MY1 - 0.06, 0.4), 0.03, M["steel"], MOD_L)
beam("Float_Accumulator", (0.10, TY0 + 0.1, 0.73), (0.10, TY0 + 0.1, 1.08), 0.07, M["teal"], TRUCK)


# ---------------- right-shoulder lance module: verge wing + edge-tracking wheel + broom, pins to the right corner
MOD_R = empty("MODULE_VERGE", (LIP, MY0, 0.3), HY)
funnel_guide("Funnel_Guide_Traffic_R", "L", MOD_R)   # right shoulder: traffic is on the left of the head
# the wing hinges on a vertical post just outboard of the head's right corner and folds back along the head for transit
WH = Vector((LIP + 0.15, MY0 - 0.18, 0.0))
WING_TIP = Vector((LIP + 0.85, MY0 - 1.05, -0.09))
mesh_from("Verge_Wing", [(WH.x, WH.y, 0.04), tuple(WING_TIP + Vector((0, 0, 0.04))), tuple(WING_TIP + Vector((0, 0, 0.75))), (WH.x, WH.y, 1.1)],
          [(0, 1, 2, 3)], M["orange"], MOD_R)
mesh_from("Verge_Wing_Squeegee", [(WH.x, WH.y, -0.02), tuple(WING_TIP + Vector((0, 0, -0.06))), tuple(WING_TIP + Vector((0, 0, 0.05))), (WH.x, WH.y, 0.05)],
          [(0, 1, 2, 3)], M["rubber_flap"], MOD_R)
AUG = empty("VERGE_AUGER", (LIP + 0.4, MY0 - 0.5, 0.2), MOD_R)
a0 = Vector((WH.x + 0.08, WH.y - 0.06, 0.2)); a1 = WING_TIP + Vector((-0.12, 0.12, 0.2))
beam("Auger_Shaft", tuple(a0), tuple(a1), 0.05, M["steel"], AUG)
ad = (a1 - a0)
for k in range(28):
    t = k / 27
    c = a0 + ad * t
    ang = k * 0.9
    perp = Vector((-ad.y, ad.x, 0)).normalized()
    tip = c + perp * 0.16 * math.cos(ang) + Vector((0, 0, 0.16 * math.sin(ang)))
    beam("Auger_Flight", tuple(c), tuple(tip), 0.03, M["teal"], AUG, verts=6)
beam("Wing_Brace", (WH.x + 0.02, WH.y - 0.02, 1.0), tuple(WING_TIP + Vector((0, 0, 0.6))), 0.04, M["steel"], MOD_R)
cyl("Wing_Fold_Actuator", 0.065, 0.45, (WH.x, WH.y, 0.275), M["rim"], parent=MOD_R, verts=16)
LTR = Vector((6.35, MY0 - 0.55, 0.45))
_c = Vector((LIP + 0.02, MY0 - 0.03, 0.62))
HINGE_R = _c.lerp(LTR, (FOLD_X - _c.x) / (LTR.x - _c.x))
beam("Lance_Stub_R", tuple(_c), tuple(HINGE_R), 0.075, M["teal"], MOD_R, verts=16)
beam("Lance_Boom_R", tuple(HINGE_R), tuple(LTR), 0.07, M["teal"], MOD_R, verts=16)
cyl("Lance_Fold_Hinge_R", 0.1, 0.24, tuple(HINGE_R), M["steel"], rot=(math.pi / 2, 0, 0), parent=MOD_R, verts=16)
BROOM_R_C = Vector((5.55, MY0 - 0.35, 0.12))
BROOM_R = empty("BROOM_R", tuple(BROOM_R_C), MOD_R)
BROOM_R.rotation_euler = (math.radians(8), math.radians(6), 0)
cyl("BroomR_Hub", 0.28, 0.12, tuple(BROOM_R_C + Vector((0, 0, 0.08))), M["steel"], parent=BROOM_R)
for k in range(28):
    a = k * 2 * math.pi / 28
    tip = BROOM_R_C + Vector((0.55 * math.cos(a), 0.55 * math.sin(a), -0.09))
    beam("BroomR_Bristle", tuple(BROOM_R_C + Vector((0.2 * math.cos(a), 0.2 * math.sin(a), 0.04))), tuple(tip), 0.022, M["bristle"], BROOM_R, verts=5)
cyl("BroomR_Motor", 0.09, 0.22, tuple(BROOM_R_C + Vector((0, 0, 0.3))), M["teal"], parent=MOD_R)
beam("BroomR_Arm", tuple(BROOM_R_C + Vector((0, 0, 0.41))), (BROOM_R_C.x, LTR.y + 0.03, 0.5), 0.04, M["steel"], MOD_R)
# edge-tracking wheel: caster that rides the gravel just outside the pavement edge, plus a downward edge LiDAR
EW = Vector((LTR.x + 0.05, MY0 - 0.95, 0.12))
cyl("Edge_Track_Wheel", 0.2, 0.12, tuple(EW), M["poly"], rot=(math.pi / 2, 0, 0), parent=MOD_R, verts=24)
beam("Edge_Wheel_Fork", tuple(EW + Vector((0, 0.07, 0.08))), tuple(LTR + Vector((0, -0.08, 0))), 0.035, M["steel"], MOD_R)
box("Edge_Lidar", LTR.x - 0.1, LTR.x + 0.1, LTR.y - 0.12, LTR.y + 0.08, LTR.z + 0.08, LTR.z + 0.22, M["steel"], MOD_R, bevel=0.02)

# ---------------- transit folds: lance tips pivot up to vertical, verge wing swings back along the head
bpy.context.view_layer.update()
def regroup(names, newp):
    for nm in names:
        o = bpy.data.objects.get(nm)
        if not o:
            continue
        mw = o.matrix_world.copy()
        o.parent = newp
        o.matrix_parent_inverse = newp.matrix_world.inverted() @ mw @ o.matrix_basis.inverted()
FOLD_L = empty("LANCE_FOLD_L", tuple(HINGE_L), MOD_L)
regroup(["Lance_Boom", "BROOM", "Broom_Motor_Arm", "Broom_Motor", "Guide_Roller_Lead", "Guide_Roller_Lead_Arm", "Lance_Caster", "Lance_Caster_Fork"], FOLD_L)
FOLD_R = empty("LANCE_FOLD_R", tuple(HINGE_R), MOD_R)
regroup(["Lance_Boom_R", "BROOM_R", "BroomR_Motor", "BroomR_Arm", "Edge_Track_Wheel", "Edge_Wheel_Fork", "Edge_Lidar"], FOLD_R)
WFOLD = empty("WING_FOLD", tuple(WH), MOD_R)
regroup(["Verge_Wing", "Verge_Wing_Squeegee", "VERGE_AUGER", "Wing_Brace"], WFOLD)
WING_FOLD_ANG = math.radians(-128)       # about +z: the wing swings back to lie along the head's right side
bpy.context.view_layer.update()


# ================================================================ VARIANT A: stepped bins under and beside the ramp
CUR[0] = C_A
BODY_A = empty("BODY_A", (0, 0, 0), RIG, c=C_A)
# body floor sits on a subframe above the tandem tires (tire top 1.04 m plus jounce)
BK = dict(x0=-8.3, x1=-4.5, y0=TY0, y1=TY1, z0=1.10, floor=1.20, t=0.06)
def lip_top(x):        # outer right wall: stands above the belt edge so nothing bounces out
    return surf(x) + 0.35
def under_top(x):      # anything under the belt stops just below the return pan (and below the head pulley)
    return min(surf(x) - 0.33, TOPI.z - 0.32)
def front_bins(parent, c, sfx=""):
    # ---- hazmat tote: first stop on the ramp, lowest drop. The paddle pushes the item onto a rubber-lined chute;
    # it slides about half a metre onto a foam-lined floor. Locked steel tote, vented low through a flame arrester
    # (propane is heavier than air), thermal sensor in the lid, swapped whole at a hazardous waste facility.
    x0, x1 = BINS_X["haz"]
    box("Hazmat_Tote" + sfx, x0, x1, TY0 + 0.05, CY0 - 0.1, 1.0, 1.62, M["poly"], parent, bevel=0.02, c=c)
    box("Hazmat_Foam_Liner" + sfx, x0 + 0.04, x1 - 0.04, TY0 + 0.09, CY0 - 0.14, 1.04, 1.1, M["rubber_flap"], parent, c=c)
    for i in range(3):
        box("Hazmat_Tote_Stripe" + sfx, x0 - 0.01, x1 + 0.01, TY0 + 0.12 + i * 0.32, TY0 + 0.26 + i * 0.32, 1.35, 1.42, M["chev"], parent, c=c)
    box("Hazmat_Tote_Lid" + sfx, x0 + 0.02, x1 - 0.02, TY0 + 0.07, CY0 - 0.55, 1.62, 1.65, M["steel"], parent, c=c)
    box("Hazmat_Tote_Flap" + sfx, x0 + 0.04, x1 - 0.04, CY0 - 0.55, CY0 - 0.12, 1.625, 1.645, M["rubber_flap"], parent, c=c)
    xa, xb = x0 + 0.04, x1 - 0.04
    mesh_from("Hazmat_Chute" + sfx, [(xa, CY0 - 0.07, surf(xa) - 0.02), (xb, CY0 - 0.07, surf(xb) - 0.02), (xb, CY0 - 0.45, 1.72), (xa, CY0 - 0.45, 1.72)],
              [(0, 1, 2, 3)], M["rubber_flap"], parent, c)
    beam("Hazmat_Vent_Arrester" + sfx, ((x0 + x1) / 2, TY0 + 0.05, 1.08), ((x0 + x1) / 2, TY0 - 0.08, 1.08), 0.04, M["steel"], parent, c=c)
    box("Hazmat_Thermal_Sensor" + sfx, x0 + 0.1, x0 + 0.22, TY0 + 0.15, TY0 + 0.27, 1.65, 1.72, M["teal"], parent, c=c)
    # ---- sealed bio bin: lined and leakproof, under and beside the belt. The hatch is hinged at the belt edge and drops
    # 40 deg only as the bio paddle fires, so remains slide in and the lid closes behind them.
    x0, x1 = BINS_X["bio"]
    sloped_box("BioBin_Sealed" + sfx, x0, x1, TY0, TY1, 0.95, under_top, M["bio"], parent, c)
    xm = (x0 + x1) / 2
    zt = under_top(xm) + 0.02
    tilt = empty("BIO_HATCH_TILT" + sfx, (xm, CY0 - 0.06, zt), parent, c=c)
    hz = empty("BIO_HATCH" + sfx, (xm, CY0 - 0.06, zt), tilt, c=c)
    box("BioBin_Hatch" + sfx, x0 + 0.12, x1 - 0.12, TY0 + 0.08, CY0 - 0.06, zt - 0.02, zt + 0.02, M["steel"], hz, c=c)
    cyl("BioBin_Hatch_Hinge" + sfx, 0.03, x1 - x0 - 0.1, (xm, CY0 - 0.06, zt), M["teal"], rot=(0, math.pi / 2, 0), parent=hz, c=c, verts=10)
    tilt.rotation_euler = (0, INC, 0)
    box("BioBin_Drain_Valve" + sfx, x1 - 0.3, x1 - 0.12, TY0 + 0.3, TY0 + 0.5, 0.82, 0.95, M["steel"], parent, c=c)
    box("BioBin_Wash_Port" + sfx, x0 - 0.02, x0 + 0.01, TY0 + 0.6, TY0 + 0.8, 1.4, 1.6, M["teal"], parent, c=c)
    return hz
BIO_HATCH_A = front_bins(BODY_A, C_A)
box("Bucket_Floor_MovingSlats", BK["x0"], BK["x1"], TY0, TY1, BK["z0"], BK["floor"], M["steel"], BODY_A, c=C_A)
for i in range(7):
    yy = TY0 + 0.2 + i * 0.35
    box("Floor_Slat_Line", BK["x0"] + 0.1, BK["x1"] - 0.1, yy, yy + 0.03, BK["floor"], BK["floor"] + 0.005, M["belt"], BODY_A, c=C_A)
sloped_box("Bucket_Wall_R", BK["x0"], BK["x1"], TY0, TY0 + BK["t"], BK["floor"], lip_top, M["truck"], BODY_A, C_A)
sloped_box("Bucket_Wall_L", BK["x0"], BK["x1"], TY1 - BK["t"], TY1, BK["floor"], under_top, M["truck"], BODY_A, C_A)
box("Bucket_Rear_Doors", BK["x0"], BK["x0"] + BK["t"], TY0, TY1, BK["floor"], TOPI.z + 0.3, M["truck"], BODY_A, c=C_A)
# three bays down the ramp: recyclables, organics, then landfill and bulky at the back (fed over the head pulley).
# The bulkheads hinge up so the walking floor unloads one stream at a time through the rear doors.
BAYS = {k: BINS_X[k] for k in ("recycle", "organic", "landfill")}
BULK_X = (-4.53, -5.705, -7.225)
for bx in BULK_X:
    sloped_box("Bay_Bulkhead_Hinged", bx - 0.03, bx + 0.03, TY0 + BK["t"], CY0 - 0.07, BK["floor"], lambda x, b=bx: surf(b) - 0.3, M["truck"], BODY_A, C_A)
    sloped_box("Bay_Bulkhead_Hinged", bx - 0.03, bx + 0.03, CY0, TY1 - BK["t"], BK["floor"], lambda x, b=bx: under_top(b), M["truck"], BODY_A, C_A)
    for yy in (CY0 + 0.1, CY1 - 0.1):
        beam("Ramp_Post", (bx, yy, under_top(bx) + 0.01), (bx, yy, inc_z(bx) - BELT_T / 2), 0.05, M["steel"], BODY_A, c=C_A)
for key, mk in (("recycle", "recycle"), ("organic", "organic"), ("landfill", "landfill")):
    a, b = BAYS[key]
    for yy in (TY0 - 0.02, TY1 + 0.005):
        box("Bay_Sign_" + key, a + 0.2, b - 0.2, yy, yy + 0.015, 1.65, 2.15, M[mk], BODY_A, c=C_A)
    sloped_box("Bay_Top_Band_" + key, a + 0.04, b - 0.04, TY0 - 0.015, TY0 - 0.001, BK["floor"] + 1.15, lambda x: lip_top(x) - 0.02, M[mk], BODY_A, C_A)
for yy in (TY0 - 0.012, TY1 - 0.003):
    box("Bucket_Stripe", BK["x0"] + 0.06, -2.4, yy, yy + 0.009, 1.32, 1.47, M["teal"], BODY_A, c=C_A)
paddle("REC", PAD_X["REC"], PAD_L, BODY_A, c=C_A)
paddle("ORG", PAD_X["ORG"], PAD_L, BODY_A, c=C_A)
# tamper: works the open strip beside the belt over the organics and landfill bays, on rails that follow the slope
TR_X0 = BAYS["organic"][1]
obox("Tamper_Rail", (TR_X0, TY0 + 0.04, lip_top(TR_X0) + 0.03), (BK["x0"], TY0 + 0.04, lip_top(BK["x0"]) + 0.03), 0.08, 0.06, M["steel"], BODY_A, c=C_A)
obox("Tamper_Rail", (TR_X0, CY0 - 0.14, lip_top(TR_X0) + 0.03), (BK["x0"], CY0 - 0.14, lip_top(BK["x0"]) + 0.03), 0.08, 0.06, M["steel"], BODY_A, c=C_A)
TX0 = -7.75
TZ0 = lip_top(TX0) + 0.12
TAMP = empty("TAMPER_TROLLEY", (TX0, (TY0 + CY0) / 2, TZ0), BODY_A, c=C_A)
box("Tamper_Beam", TX0 - 0.15, TX0 + 0.15, TY0 - 0.02, CY0 - 0.08, TZ0 - 0.05, TZ0 + 0.1, M["teal"], TAMP, c=C_A)
for yy in (TY0 + 0.04, CY0 - 0.14):
    cyl("Tamper_Trolley_Wheel", 0.05, 0.05, (TX0, yy, TZ0 - 0.1), M["steel"], rot=(math.pi / 2, 0, 0), parent=TAMP, c=C_A, verts=12)
PLATE = empty("TAMPER_PLATE", (TX0, (TY0 + CY0) / 2, TZ0 - 0.4), TAMP, c=C_A)
box("Tamper_Plate", TX0 - 0.45, TX0 + 0.45, TY0 + 0.1, CY0 - 0.18, TZ0 - 0.45, TZ0 - 0.38, M["steel"], PLATE, bevel=0.02, c=C_A)
for yy in (TY0 + 0.35, CY0 - 0.42):
    cyl("Tamper_Rod", 0.035, 0.33, (TX0, yy, TZ0 - 0.215), M["rim"], parent=PLATE, c=C_A, verts=10)
    cyl("Tamper_Cylinder", 0.07, 0.25, (TX0, yy, TZ0 + 0.075), M["teal"], parent=TAMP, c=C_A, verts=12)
def plow(parent, x, zs, c):
    """diagonal plow on a flat, cleatless belt whose carry surface is at zs; rubber edge rides on the belt"""
    p0 = Vector((x + 0.35, CY1 - 0.05, zs + 0.16))
    p1 = Vector((x - 0.55, CY0 + 0.02, zs + 0.16))
    d = p1 - p0
    bpy.ops.mesh.primitive_cube_add(size=1, location=(p0 + p1) / 2)
    o = bpy.context.active_object
    o.name = "Plow_Blade"
    o.data.transform(Matrix.Diagonal((d.length, 0.04, 0.3, 1)))
    o.rotation_euler = (0, 0, math.atan2(d.y, d.x))
    finish(o, M["orange"], parent, 0, c)
    box("Plow_Carriage", x - 0.6, x + 0.4, CY0 - 0.02, CY1 + 0.02, TOPI.z + 0.62, TOPI.z + 0.7, M["steel"], parent, c=c)
    for yy in (CY0 + 0.0, CY1 - 0.02):
        beam("Plow_Hanger", (x - 0.1, yy, TOPI.z + 0.62), (x - 0.1, yy, zs + 0.3), 0.025, M["steel"], parent, c=c)
HP_X = -7.55
for yy in (CY0 + 0.1, CY1 - 0.1):
    beam("Head_Post", (HP_X, yy, BK["floor"]), (HP_X, yy, inc_z(HP_X) - BELT_T / 2), 0.055, M["steel"], BODY_A, c=C_A)
for yy in (TY0 + 0.15, TY1 - 0.15):
    box("Tail_Lamp", -8.36, -8.3, yy - 0.1, yy + 0.1, 1.3, 1.5, M["redlamp"], BODY_A, c=C_A)
box("Rear_Arrow_Board", -8.5, -8.45, TY0 + 0.3, TY1 - 0.3, 3.0, 3.85, M["chev"], BODY_A, c=C_A)
for i in range(5):
    box("Arrow_Lamp", -8.52, -8.5, TY0 + 0.45 + i * 0.33, TY0 + 0.6 + i * 0.33, 3.35, 3.5, M["amber"], BODY_A, c=C_A)
box("Water_Tank_Mist", -2.95, -2.45, TY0 - 0.02, TY0 + 0.5, 0.45, 0.92, M["teal"], BODY_A, bevel=0.05, c=C_A)

# ================================================================ VARIANT B: transfer conveyor to towed trailer
CUR[0] = C_B
BODY_B = empty("BODY_B", (0, 0, 0), RIG, c=C_B)
BIO_HATCH_B = front_bins(BODY_B, C_B, "_B")
box("Flat_Deck", -8.4, -4.5, TY0, TY1, 1.05, 1.20, M["steel"], BODY_B, c=C_B)
box("Battery_Module_B", -5.8, -4.6, TY0 + 0.1, TY1 - 0.1, 1.20, 2.05, M["pack"], BODY_B, bevel=0.08, c=C_B)
box("Battery_Module_B_Band", -5.81, -4.59, TY0 + 0.09, TY1 - 0.09, 1.55, 1.7, M["teal"], BODY_B, c=C_B)
box("Water_Tank_B", -7.75, -6.1, TY0 + 0.15, TY1 - 0.15, 1.20, 2.3, M["teal"], BODY_B, bevel=0.25, c=C_B)
for bx in (-5.95, -7.55):
    for yy in (CY0 + 0.1, CY1 - 0.1):
        beam("Ramp_Post", (bx, yy, 1.20), (bx, yy, inc_z(bx) - BELT_T / 2), 0.05, M["steel"], BODY_B, c=C_B)
# swap trailer: a short tilt-bed dump trailer with an open box, its own flat transfer belt and plow, powered through
# the hitch. The transfer belt runs 0.30 m below the main head pulley and starts behind it, so the main belt's folded
# flights clear it; it carries no cleats (horizontal), so the plow can ride on it.
HEND_B = -14.15
TB_X0 = -8.45
TB_Z = TOPI.z - 0.30
TB_S = TB_Z + BELT_T / 2
box("Transfer_Conveyor_Bed", HEND_B, TB_X0, CY0, CY1, TB_Z - BELT_T / 2, TB_S, M["belt"], BODY_B, c=C_B)
box("Transfer_Wall_L", HEND_B, TB_X0 + 0.15, CY1 + 0.01, CY1 + 0.07, TB_S - 0.05, TB_S + 0.6, M["orange"], BODY_B, c=C_B)
box("Transfer_Lip_R", HEND_B, TB_X0 + 0.15, CY0 - 0.07, CY0 - 0.01, TB_S - 0.05, TB_S + 0.12, M["orange"], BODY_B, c=C_B)
for yy in (CY0 - 0.08, CY1 + 0.04):
    box("Transfer_Chute_Side", TB_X0 + 0.15, TOPI.x - 0.02, yy, yy + 0.03, TB_S - 0.05, TOPI.z + 0.55, M["guard"], BODY_B, c=C_B)
cyl("Transfer_Tail_Pulley", 0.18, CY1 - CY0, (TB_X0, CCY, TB_Z), M["steel"], rot=(math.pi / 2, 0, 0), parent=BODY_B, c=C_B)
PLOW_B = empty("PLOW_B", (-12.2, CCY, TB_S), BODY_B, c=C_B)
plow(PLOW_B, -12.2, TB_S, C_B)
cyl("Transfer_Head_Pulley", 0.18, CY1 - CY0, (HEND_B, CCY, TB_Z), M["steel"], rot=(math.pi / 2, 0, 0), parent=BODY_B, c=C_B)
beam("Transfer_Cantilever_Brace", (-8.25, CCY, 1.2), (-9.6, CCY, TB_Z - 0.2), 0.06, M["steel"], BODY_B, c=C_B)
cyl("Transfer_Hinge", 0.12, CY1 - CY0 + 0.3, (-9.7, CCY, TB_Z - 0.27), M["teal"], rot=(math.pi / 2, 0, 0), parent=BODY_B, c=C_B)
TR0, TR1 = -14.3, -9.95
TRT = 2.78
for xx in (-10.4, -13.8):
    for yy in (CY0 + 0.15, CY1 - 0.15):
        beam("Trailer_Conveyor_Post", (xx, yy, 1.3), (xx, yy, TB_Z - BELT_T / 2), 0.05, M["steel"], BODY_B, c=C_B)
box("Trailer_Tilt_Frame", TR0, TR1, TY0 + 0.63, TY1 - 0.63, 0.72, 1.15, M["steel"], BODY_B, c=C_B)
box("Trailer_Floor", TR0, TR1, TY0, TY1, 1.15, 1.3, M["steel"], BODY_B, c=C_B)
for yy in (TY0, TY1 - 0.08):
    box("Trailer_Wall", TR0 + 0.08, TR1 - 0.08, yy, yy + 0.08, 1.3, TRT, M["truck"], BODY_B, c=C_B)
box("Trailer_Front_Wall", TR1 - 0.08, TR1, TY0, TY1, 1.3, TRT, M["truck"], BODY_B, c=C_B)
box("Trailer_Rear_Doors", TR0, TR0 + 0.08, TY0, TY1, 1.3, TRT, M["truck"], BODY_B, c=C_B)
box("Trailer_Stripe_R", TR0 + 0.08, TR1 - 0.08, TY0 - 0.01, TY0, 1.7, 1.9, M["teal"], BODY_B, c=C_B)
box("Trailer_Stripe_L", TR0 + 0.08, TR1 - 0.08, TY1, TY1 + 0.01, 1.7, 1.9, M["teal"], BODY_B, c=C_B)
box("Trailer_Swap_Number", TR1 - 1.4, TR1 - 0.4, TY0 - 0.014, TY0 - 0.011, 2.0, 2.5, M["poly"], BODY_B, c=C_B)
box("Trailer_Net_Frame", TR0 + 0.08, TR1 - 0.08, TY0 + 0.08, TY1 - 0.08, TRT, TRT + 0.04, M["steel"], BODY_B, c=C_B).display_type = 'WIRE'
beam("Trailer_Tilt_Cylinder", (TR1 + 0.3, TCY, 0.62), (TR1 - 0.9, TCY, 0.8), 0.07, M["rim"], BODY_B, c=C_B)
beam("Trailer_Drawbar", (TR1 + 0.02, TCY - 0.5, 0.85), (-8.72, TCY, 0.75), 0.06, M["steel"], BODY_B, c=C_B)
beam("Trailer_Drawbar", (TR1 + 0.02, TCY + 0.5, 0.85), (-8.72, TCY, 0.75), 0.06, M["steel"], BODY_B, c=C_B)
beam("Trailer_Umbilical", (-8.6, TCY + 0.3, 1.0), (TR1 + 0.05, TCY + 0.4, 1.2), 0.025, M["teal"], BODY_B, c=C_B, verts=8)
for ax in (-12.1, -13.3):
    for yy in (TY0 + 0.3, TY1 - 0.3):
        wheel("Trailer_Axle", ax, yy, True, BODY_B)
for yy in (TY0 + 0.15, TY1 - 0.15):
    box("Trailer_Tail_Lamp", TR0 - 0.03, TR0, yy - 0.1, yy + 0.1, 1.4, 1.6, M["redlamp"], BODY_B, c=C_B)
box("Trailer_Arrow_Board", TR0 - 0.07, TR0 - 0.03, TY0 + 0.3, TY1 - 0.3, 3.35, 4.2, M["chev"], BODY_B, c=C_B)
for yy in (TY0 + 0.4, TY1 - 0.4):
    beam("Arrow_Board_Mast", (TR0 - 0.1, yy, TRT), (TR0 - 0.1, yy, 3.4), 0.025, M["steel"], BODY_B, c=C_B)
for i in range(5):
    box("Arrow_Lamp", TR0 - 0.09, TR0 - 0.07, TY0 + 0.45 + i * 0.33, TY0 + 0.6 + i * 0.33, 3.7, 3.85, M["amber"], BODY_B, c=C_B)
CUR[0] = C_RIG

# ================================================================ MODE SETUP
SHIFT = 0.0 if MODE == "left" else -0.45      # lateral offset of the head used for right-shoulder work
LFK = (Vector((FOOT.x, CCY, 0)) - Vector((SLEW_X, CCY, 0))).length   # kingpin to foot pulley (plan)
def slew_for(shift):
    """slew angle of the front end that moves the head sideways by 'shift' at the foot; the head counter-yaws"""
    return math.asin(max(-0.9, min(0.9, shift / LFK)))
PSI0 = slew_for(SHIFT)
SWING.rotation_euler.z = PSI0
HY.rotation_euler.z = -PSI0
def set_hidden(root, hide):
    stack = [root]
    while stack:
        o = stack.pop()
        o.hide_render = hide
        o.hide_viewport = hide
        stack += list(o.children)
set_hidden(MOD_R if MODE == "left" else MOD_L, True)
bpy.context.view_layer.update()
PICK0 = MY0 + SHIFT if MODE == "left" else WING_TIP.y + SHIFT
PICK1 = MY1 + SHIFT


# ================================================================ DEBRIS
CUR[0] = C_DEB
DEB = []  # (obj, kind, height, bio)

def add_deb(o, kind, h, bio=False):
    DEB.append((o, kind, h, bio))
    return o

def can(x, y, m):
    o = cyl("Litter_Can", 0.033, 0.12, (x, y, 0.033), m, rot=(math.pi / 2, 0, random.uniform(0, 6.28)), verts=12)
    return add_deb(o, "litter", 0.07)
def bottle(x, y):
    o = cyl("Litter_Bottle", 0.04, 0.24, (x, y, 0.04), M["bottle"], rot=(math.pi / 2, 0, random.uniform(0, 6.28)), verts=10)
    return add_deb(o, "litter", 0.08)
def bag(x, y):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.16, location=(x, y, 0.08))
    o = bpy.context.active_object
    o.name = "Litter_Bag"
    for v in o.data.vertices:
        v.co *= random.uniform(0.7, 1.25)
    o.scale = (1.3, 1.0, 0.5)
    finish(o, M["bag"], None, 0, C_DEB)
    return add_deb(o, "litter", 0.12)
def cup(x, y):
    o = cyl("Litter_Cup", 0.05, 0.14, (x, y, 0.05), M["cup"], rot=(math.pi / 2, 0, random.uniform(0, 6.28)), verts=12)
    return add_deb(o, "litter", 0.1)

def leaf_clump(x, y, r, n):
    objs = []
    for i in range(n):
        a = random.uniform(0, 6.28)
        rr = r * math.sqrt(random.random())
        px, py = x + rr * math.cos(a) * 1.8, (min(BT - 0.03, y + rr * math.sin(a)) if MODE == "left" else y + rr * math.sin(a))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.06, location=(px, py, 0.015 + random.uniform(0, 0.05)))
        o = bpy.context.active_object
        o.scale = (random.uniform(0.8, 1.6), random.uniform(0.6, 1.2), 0.18)
        o.rotation_euler = (0, 0, random.uniform(0, 6.28))
        o.data.materials.append(random.choice([M["leaf1"], M["leaf2"], M["leaf3"]]))
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = "Leaves_Clump"
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    link(o, C_DEB)
    return add_deb(o, "leaves", 0.08)

def branches(x, y):
    objs = []
    for i in range(6):
        a = random.uniform(-0.6, 0.6)
        L = random.uniform(0.6, 1.6)
        p0 = Vector((x + random.uniform(-0.3, 0.3), y + random.uniform(-0.2, 0.1), 0.05))
        p1 = p0 + Vector((L * math.cos(a), L * math.sin(a) * 0.4, random.uniform(0.02, 0.25)))
        o = beam("b", tuple(p0), tuple(p1), random.uniform(0.015, 0.04), M["wood"], verts=6, c=C_DEB)
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = "Brush_Branches"
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    return add_deb(o, "brush", 0.3)

def plywood(x, y, rz):
    z0 = 0.0 if (MODE == "left" or y > 0) else -0.06
    o = box("Plywood_Sheet_4x8", x - 1.22, x + 1.22, y - 0.61, y + 0.61, z0, z0 + 0.019, M["ply"])
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    o.rotation_euler = (0, 0, rz)
    return add_deb(o, "bulky", 0.02)

def washer(x, y):
    o = box("Washing_Machine", x - 0.35, x + 0.35, y - 0.34, y + 0.34, 0.0, 0.98, M["washer"], bevel=0.04)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    o.rotation_euler = (0, math.radians(-90), math.radians(30))  # tipped over on its side
    o.location.z = 0.35
    door = cyl("Washer_Door", 0.2, 0.03, (0, 0, 0), M["glass"], verts=20)
    door.parent = o
    door.location = (0.36, 0, 0.1)
    door.rotation_euler = (0, math.pi / 2, 0)
    return add_deb(o, "bulky", 0.7)

def carcass(x, y):
    objs = []
    for (dx, dy, dz, sx, sy, sz) in ((0, 0, 0.18, 0.55, 0.24, 0.2), (0.6, 0.06, 0.16, 0.18, 0.12, 0.12),
                                    (-0.45, -0.03, 0.15, 0.25, 0.2, 0.16), (0.2, -0.2, 0.07, 0.35, 0.04, 0.04),
                                    (-0.25, 0.22, 0.07, 0.35, 0.04, 0.04)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1, location=(x + dx, y + dy, dz))
        o = bpy.context.active_object
        o.scale = (sx, sy, sz)
        o.data.materials.append(M["carcass"])
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = "Roadkill_DeerSized"
    bpy.ops.object.shade_smooth()
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    o.rotation_euler = (0, 0, 0.35)
    link(o, C_DEB)
    return add_deb(o, "bio", 0.36, bio=True)

def tire_tread(x, y):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.5, minor_radius=0.07, major_segments=24, minor_segments=8, location=(x, y, 0.06))
    o = bpy.context.active_object
    o.name = "Tire_Tread_Gator"
    o.scale = (1.4, 0.5, 0.6)
    o.rotation_euler = (0, 0, 0.3)
    bm = o.data
    for v in bm.vertices:
        if v.co.x < -0.2:
            v.co.x = -0.2
    finish(o, M["tire"], None, 0, C_DEB)
    return add_deb(o, "bulky", 0.12)

def litter_patch(x0, x1, nitems):
    for i in range(nitems):
        x = random.uniform(x0, x1)
        y = random.choice([random.uniform(2.55, 2.95), random.uniform(1.0, 2.9)])
        random.choice([lambda: can(x, y, M["can"]), lambda: can(x, y, M["can2"]), lambda: bottle(x, y),
                       lambda: bag(x, y), lambda: cup(x, y)])()

def gz(y):
    """ground height at y for the current mode"""
    if MODE == "left" or y >= 0:
        return 0.0
    return -0.03 - 0.09 * min(1, -y / 1.6)

def weeds(x, y):
    objs = []
    for i in range(14):
        a = random.uniform(0, 6.28)
        p0 = Vector((x + random.uniform(-0.25, 0.25), y + random.uniform(-0.25, 0.25), gz(y)))
        p1 = p0 + Vector((0.35 * math.cos(a), 0.35 * math.sin(a), random.uniform(0.25, 0.55)))
        objs.append(beam("w", tuple(p0), tuple(p1), 0.012, M["weed"], verts=4, c=C_DEB))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = "Dead_Brush_Tumbleweed"
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    return add_deb(o, "brush", 0.4)

if MODE == "left":
    litter_patch(7, 19, 24)
    litter_patch(41, 58, 30)
    litter_patch(62, 90, 14)
    for xx in [9, 13, 17.5, 24, 27.5, 33, 39, 43.5, 47, 52, 56, 60.5, 66, 72, 79, 86]:
        leaf_clump(xx, 2.75, random.uniform(0.25, 0.5), random.randint(14, 26))
    branches(26.0, 2.55)
    branches(49.5, 2.5)
    plywood(38.0, 1.75, math.radians(18))
    washer(44.0, 2.15)
    carcass(49.0, 2.45)
    tire_tread(57.0, 1.9)
else:
    def rpatch(x0, x1, n):
        for i in range(n):
            x = random.uniform(x0, x1)
            y = random.choice([random.uniform(-1.0, 0.0), random.uniform(0.0, 1.2), random.uniform(1.2, 2.4)])
            o = random.choice([lambda: can(x, y, M["can"]), lambda: can(x, y, M["can2"]), lambda: bottle(x, y),
                               lambda: bag(x, y), lambda: cup(x, y)])()
            o.location.z += gz(y)
    rpatch(7, 20, 28)
    rpatch(40, 60, 32)
    rpatch(64, 90, 14)
    for xx in [10, 16, 25, 34, 46, 55, 70, 82]:
        o = leaf_clump(xx, random.uniform(-0.5, 0.3), random.uniform(0.25, 0.45), random.randint(12, 22))
        o.location.z += gz(o.location.y)
    for xx in [12.5, 28, 42, 58, 75]:
        weeds(xx, random.uniform(-0.9, -0.2))
    branches(26.0, 0.4)
    plywood(38.0, 0.9, math.radians(-15))
    washer(44.0, 1.1)
    carcass(49.0, 0.2)
    tire_tread(57.0, 1.6)
CUR[0] = C_RIG


# ================================================================ ANIMATION ("simulation" timeline)
FPS = 30
V = 6.0                      # m/s ground speed, about 13.4 mph
X_START = -8.0
def truck_x(f):
    return X_START + V * (f - 1) / FPS

bz0 = BROOM.rotation_euler.z
bzr = BROOM_R.rotation_euler.z
for f in range(1, scn.frame_end + 1, 2):
    RIG.location = (truck_x(f), 0, 0)
    RIG.keyframe_insert("location", frame=f)
    REEL.rotation_euler = (0, 2 * math.pi * 1.6 * (f - 1) / FPS, 0)   # ~96 rpm, tines lift and sweep rearward at the floor
    REEL.keyframe_insert("rotation_euler", frame=f)
    BROOM.rotation_euler.z = bz0 + 2 * math.pi * 1.5 * (f - 1) / FPS
    BROOM.keyframe_insert("rotation_euler", frame=f)
    BROOM_R.rotation_euler.z = bzr - 2 * math.pi * 1.5 * (f - 1) / FPS
    BROOM_R.keyframe_insert("rotation_euler", frame=f)
# lateral float following small edge deviations: the front end slews on the kingpin, the head counter-yaws
for f in range(1, scn.frame_end + 1, 6):
    ps = slew_for(SHIFT + 0.06 * math.sin(f / 23.0) + 0.03 * math.sin(f / 7.0))
    SWING.rotation_euler.z = ps
    SWING.keyframe_insert("rotation_euler", index=2, frame=f)
    HY.rotation_euler.z = -ps
    HY.keyframe_insert("rotation_euler", index=2, frame=f)
SWING.rotation_euler.z = PSI0
HY.rotation_euler.z = -PSI0
BELT_V = 2.0  # m/s
def lerp(a, b, t):
    return a + (b - a) * t

# item path: feeder carry surface (slewed with the front end), a short drop over the transfer, then the main belt
LAND_X = -0.35
HOP = 0.6
S_LAND = sm_of_x(LAND_X)
L_PATH = LF + HOP + (LM - S_LAND)
def yawp(p, ps=PSI0):
    d = p - Vector((SLEW_X, CCY, p.z))
    return Vector((SLEW_X + d.x * math.cos(ps) - d.y * math.sin(ps), CCY + d.x * math.sin(ps) + d.y * math.cos(ps), p.z))
def belt_point(s):
    if s <= LF:
        return yawp(FOOT + FDIR * s + FNRM * (BELT_T / 2)), FINC
    s2 = s - LF
    if s2 <= HOP:
        a = yawp(FHD + FNRM * (BELT_T / 2) + Vector((0, 0, 0.05)))
        b = atm(S_LAND, 0.0, CCY)
        q = a.lerp(b, s2 / HOP)
        q.z += 0.12 * math.sin(math.pi * s2 / HOP)
        return q, lerp(FINC, INC, s2 / HOP)
    return atm(S_LAND + s2 - HOP, 0.0, CCY), INC

# ---- bucket heightfield: debris piles up where it drops
NX, NY = 10, 5
BX0, BX1 = BK["x0"] + BK["t"], BK["x1"] - BK["t"]
BY0, BY1 = TY0 + BK["t"], TY1 - BK["t"]
CW, CH = (BX1 - BX0) / NX, (BY1 - BY0) / NY
HF = [[0.0] * NY for _ in range(NX)]
def cell(x, y):
    return min(NX - 1, max(0, int((x - BX0) / CW))), min(NY - 1, max(0, int((y - BY0) / CH)))
def deposit(x, y, vol):
    i, j = cell(x, y)
    z = BK["floor"] + HF[i][j]
    dh = vol / (CW * CH)
    HF[i][j] += dh * 0.5
    for (a, b) in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
        if 0 <= a < NX and 0 <= b < NY:
            HF[a][b] += dh * 0.125
    return z
def stream_of(o, kind):
    if kind == "bio":
        return "bio"
    if kind in ("leaves", "brush"):
        return "organic"
    if kind == "litter" and not (o.name.startswith("Litter_Bag") or o.name.startswith("Cup")):
        return "recycle"
    return "landfill"
# where each diverted stream leaves the belt (x) and which paddle does it; landfill and bulky ride over the head pulley
DIVERT = {"bio": ("BIO", PAD_X["BIO"] - 0.4), "recycle": ("REC", PAD_X["REC"] - 0.4), "organic": ("ORG", PAD_X["ORG"] - 0.4),
          "landfill": (None, HEND_A - 0.02)}
PADDLE_FIRES = {k: [] for k in PADDLES}
VOL = {"litter": 0.01, "leaves": 0.06, "brush": 0.3, "bulky": 0.2, "bio": 0.12}



# ---- mid-shift prefill: the bucket already holds the earlier part of the day's pass (about 40% full)
for i in range(NX):
    for j in range(NY):
        xc = BX0 + (i + 0.5) * CW
        frac = 0.3 if xc > BULK_X[1] else (0.5 if xc > BULK_X[2] else 0.42)
        HF[i][j] = frac * (under_top(xc) - BK["floor"]) + 0.06 * math.sin(i * 1.7 + j * 2.3) + random.uniform(0, 0.05)
CUR[0] = C_A
PRE = []
for k in range(170):
    bay = random.choices(["recycle", "organic", "landfill"], [0.15, 0.45, 0.4])[0]
    a, b = BAYS[bay]
    x = random.uniform(a + 0.15, b - 0.15)
    y = random.uniform(BY0 + 0.15, BY1 - 0.15)
    if bay == "recycle":
        kind = "litter"
        o = random.choice([lambda: can(x, y, M["can"]), lambda: can(x, y, M["can2"]), lambda: bottle(x, y)])()
    elif bay == "organic":
        kind = random.choices(["leaves", "brush"], [0.8, 0.2])[0]
    else:
        kind = random.choices(["litter", "bulky"], [0.85, 0.15])[0]
    if bay == "recycle":
        pass
    elif kind == "litter":
        o = random.choice([lambda: bag(x, y), lambda: cup(x, y)])()
    elif kind == "leaves":
        o = leaf_clump(x, y, 0.25, 12)
    elif kind == "brush":
        o = branches(x, y)
    else:
        o = tire_tread(x, y)
    DEB.pop()
    i_, j_ = cell(x, y)
    z = BK["floor"] + HF[i_][j_] * 0.9 - 0.03
    o.location = (x, y, z + 0.04)
    o.rotation_euler = (random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), random.uniform(0, 6.28))
    link(o, C_A)
    o.parent = RIG
    PRE.append(o)
# pile surface under the loose items
pv, pf = [], []
for a in range(NX + 1):
    for b in range(NY + 1):
        hs = [HF[i][j] for i in (a - 1, a) for j in (b - 1, b) if 0 <= i < NX and 0 <= j < NY]
        h = sum(hs) / len(hs) * 0.9
        pv.append((BX0 + a * CW, BY0 + b * CH, BK["floor"] + max(0.02, h - 0.04)))
for a in range(NX):
    for b in range(NY):
        q = a * (NY + 1) + b
        pf.append((q, q + NY + 1, q + NY + 2, q + 1))
M["pile"] = mat("Debris_Pile", srgb("#5d5141"), 0.95)
_nt = M["pile"].node_tree
_nz = _nt.nodes.new("ShaderNodeTexNoise"); _nz.inputs["Scale"].default_value = 18.0; _nz.inputs["Detail"].default_value = 6.0
_cr = _nt.nodes.new("ShaderNodeValToRGB")
_cr.color_ramp.elements[0].color = (*srgb("#3b2f22"), 1); _cr.color_ramp.elements[1].color = (*srgb("#9a8257"), 1)
_e = _cr.color_ramp.elements.new(0.62); _e.color = (*srgb("#6e5a3c"), 1)
_e2 = _cr.color_ramp.elements.new(0.8); _e2.color = (*srgb("#d9d6cc"), 1)
_nt.links.new(_nz.outputs["Fac"], _cr.inputs["Fac"])
_nt.links.new(_cr.outputs["Color"], _nt.nodes["Principled BSDF"].inputs["Base Color"])
pile = mesh_from("Bucket_Pile_Surface", pv, pf, M["pile"], RIG, C_A)
pile.modifiers.new("Smooth", 'SUBSURF').levels = 1
pile.matrix_parent_inverse = Matrix.Identity(4)
CUR[0] = C_RIG


pick_log = []
for (o, kind, h, bio) in DEB:
    x_i, y_i, z_i = o.location
    if not (PICK0 <= y_i <= PICK1):
        continue
    f_pick = (x_i - LIP - X_START) * FPS / V + 1
    if f_pick > scn.frame_end - 2:
        continue
    rz = o.rotation_euler.z
    r0 = o.rotation_euler.copy()
    o.keyframe_insert("location", frame=max(1, int(f_pick) - 1))
    o.keyframe_insert("rotation_euler", frame=max(1, int(f_pick) - 1))
    o.keyframe_insert("scale", frame=max(1, int(f_pick) - 1))
    sc0 = o.scale.copy()
    f0 = int(f_pick)
    # phase 1: reel throws it up the scoop to the conveyor foot (0.4 s)
    for k, t in enumerate((0.0, 0.5, 1.0)):
        f = f0 + int(t * 12)
        fp = yawp(FOOT)
        lx = lerp(LIP, fp.x, t)
        ly = lerp(y_i, fp.y + random.uniform(-0.3, 0.3) * (h < 0.3), t if y_i > MY0 + SHIFT else min(1, t * 1.6))
        lz = lerp(z_i, FOOT.z + BELT_T / 2 + 0.2 + h / 2, t) + (0.35 * math.sin(t * math.pi) if kind != "bulky" else 0.1 * math.sin(t * math.pi))
        o.location = (truck_x(f) + lx, ly, lz)
        o.keyframe_insert("location", frame=f)
    ly_off = ly - yawp(FOOT).y
    ly_belt = ly
    # phase 2: ride the belt until the bio gate or the plow
    f = f0 + 12
    s = 0.0
    landed = False
    st = stream_of(o, kind)
    while f <= scn.frame_end:
        p, tilt = belt_point(s)
        if p.x <= DIVERT[st][1]:
            break
        if s >= L_PATH:
            break
        q = p + Vector((math.sin(tilt), 0, math.cos(tilt))) * (h / 2)
        ly_belt = p.y + ly_off
        o.location = (truck_x(f) + q.x, ly_belt, q.z)
        o.rotation_euler = (r0.x, r0.y + tilt, rz)
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        f += 3
        s += BELT_V * 3 / FPS
    if f <= scn.frame_end and st in DIVERT and DIVERT[st][0]:
        PADDLE_FIRES[DIVERT[st][0]].append(f)
    if f <= scn.frame_end:
        if bio:
            dxb = DIVERT["bio"][1]
            for t in (0.4, 0.75, 1.0):
                ff = f + int(t * 10)
                o.location = (truck_x(ff) + dxb, lerp(ly_belt, CY0 - 0.4, min(1, t * 1.4)), lerp(p.z + 0.3, 1.45, t * t))
                o.keyframe_insert("location", frame=ff)
            o.scale = sc0
            o.keyframe_insert("scale", frame=f + 9)
            o.scale = (0, 0, 0)
            o.keyframe_insert("scale", frame=f + 10)
        else:
            # phase 3: swept off by its paddle (or the plow for landfill), falls into its bay and stays there
            a, b = BAYS[st]
            dx = min(b - 0.2, max(a + 0.2, DIVERT[st][1] + random.uniform(-0.35, 0.35)))
            ly_land = random.uniform(BY0 + 0.2, BY1 - 0.2)
            zl = deposit(dx, ly_land, VOL[kind]) + h / 2
            o.rotation_euler = (r0.x, r0.y, rz + random.uniform(-1, 1))
            o.keyframe_insert("rotation_euler", frame=f + 4)
            for t in (0.35, 0.7, 1.0):
                ff = f + int(t * 12)
                o.location = (truck_x(ff) + dx, lerp(ly_belt, ly_land, t), lerp(p.z + 0.3, zl, t * t))
                o.keyframe_insert("location", frame=ff)
            ff = f + 12
            while ff <= scn.frame_end:
                ff += 6
                o.location = (truck_x(ff) + dx, ly_land, zl)
                o.keyframe_insert("location", frame=ff)
    pick_log.append({"name": o.name, "kind": kind, "frame_pick": f0, "bio": bio})

# paddle sweeps (0.3 s out, 0.3 s back) and bio hatch opening, timed to the diverted items
for key, piv in PADDLES.items():
    piv.keyframe_insert("rotation_euler", frame=1)
    for f in sorted(PADDLE_FIRES[key]):
        for fr, ang in ((f - 6, 0.0), (f + 2, PAD_SWING), (f + 9, PAD_SWING), (f + 18, 0.0)):
            if fr < 1:
                continue
            piv.rotation_euler = (0, 0, ang)
            piv.keyframe_insert("rotation_euler", frame=fr)
BIO_HATCH_A.keyframe_insert("rotation_euler", frame=1)
for f in PADDLE_FIRES["BIO"]:
    for fr, ang in ((f - 8, 0.0), (f, 0.7), (f + 16, 0.7), (f + 28, 0.0)):
        if fr >= 1:
            BIO_HATCH_A.rotation_euler = (ang, 0, 0)
            BIO_HATCH_A.keyframe_insert("rotation_euler", frame=fr)
# hood lift for the washer (bulky mode)
wf = [p["frame_pick"] for p in pick_log if p["name"].startswith("Washing")]
HOOD.keyframe_insert("rotation_euler", frame=1)
if wf:
    f = wf[0]
    for fr, ang in ((f - 24, 0), (f - 10, -0.55), (f + 20, -0.55), (f + 36, 0)):
        HOOD.rotation_euler = (0, ang, 0)
        HOOD.keyframe_insert("rotation_euler", frame=fr)

# ================================================================ WORLD / LIGHT / CAMERAS
world = bpy.data.worlds.new("Overcast")
scn.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (*srgb("#c9cfd4"), 1)
bg.inputs["Strength"].default_value = 1.1
sun = bpy.data.lights.new("Sun_Overcast", 'SUN')
sun.energy = 1.6
sun.angle = math.radians(25)
so = bpy.data.objects.new("Sun", sun)
so.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
scn.collection.objects.link(so)

def camera(name, loc, target=None, lens=35, ortho=None, rot=None):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.clip_end = 600
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    co = bpy.data.objects.new(name, cd)
    scn.collection.objects.link(co)
    co.location = loc
    if target is not None:
        d = Vector(target) - Vector(loc)
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if rot:
        co.rotation_euler = rot
    return co

with open(OUT + "/pick_log_%s.json" % MODE, "w") as fh:
    json.dump({"pick_log": pick_log, "lip": LIP, "fps": FPS, "v": V, "x_start": X_START,
               "mouth": [MY0, MY1], "belt": [CY0, CY1], "foot": list(FOOT), "top": list(TOPI),
               "hend_a": HEND_A, "hend_b": HEND_B, "reel_c": list(REEL_C), "mode": MODE, "shift": SHIFT,
               "wing_tip": list(WING_TIP), "pick": [PICK0, PICK1], "feeder_head": list(FHD), "main_tail": list(MTL),
               "pitch": PITCH, "paddles": PAD_X, "bins": BINS_X}, fh, indent=1)
# kinematics shared with render.py, check_clash.py and the web sim
with open(OUT + "/kin_%s.json" % MODE, "w") as fh:
    json.dump({"link_len": LINK_L, "link_th0": LINK_TH0, "feeder_head": list(FHD), "foot": list(FOOT), "slew_x": SLEW_X,
               "ccy": CCY, "psi0": PSI0, "lfk": LFK, "paddle_swing": PAD_SWING, "wing_fold": WING_FOLD_ANG,
               "main_tail": list(MTL), "top": list(TOPI), "lf": LF, "lm": LM, "pitch": PITCH, "gates_f": list(GATES_F),
               "gate_m_s": sm_of_x(GATE_M_X), "ld_s": LD_S, "oh_s": OH_S, "f_zones": [F_RISE, F_ERECT, F_FOLD0, F_FOLD1],
               "m_zones": [M_RISE, M_ERECT, M_FOLD0, M_FOLD1], "fold_b": FOLD_B, "erect_b": ERECT_B, "base_h": BASE_H, "blade_l": BLADE_L,
               "land_x": LAND_X, "paddles": PAD_X, "bins": BINS_X, "tb_z": TB_Z, "tb_x0": TB_X0, "floor_a": BK["floor"]}, fh, indent=1)

scn.render.engine = 'CYCLES'
scn.cycles.device = 'CPU'
scn.cycles.samples = 40
scn.cycles.use_denoising = True
scn.render.resolution_x = 1600
scn.render.resolution_y = 900
scn.view_settings.view_transform = 'AgX'
scn.view_settings.look = 'AgX - Medium High Contrast'
scn.render.image_settings.file_format = 'PNG'

bpy.ops.wm.save_as_mainfile(filepath=OUT + "/Trash_Lancer_%s.blend" % ("LeftMedian" if MODE == "left" else "RightShoulder"))
print("DEB", len(DEB), "picked", len(pick_log))