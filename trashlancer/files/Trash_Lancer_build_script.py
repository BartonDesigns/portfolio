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
box("Cab", -2.25, 0.0, TY0, CAB_Y1, 0.75, 3.05, M["truck"], TRUCK, bevel=0.1)
box("Cab_Stripe", -2.26, 0.01, TY0 - 0.01, CAB_Y1 + 0.01, 1.2, 1.32, M["teal"], TRUCK)
box("Windshield", -0.05, 0.015, TY0 + 0.1, CAB_Y1 - 0.1, 1.5, 2.9, M["glass"], TRUCK)
box("Chin_Window", -0.05, 0.015, TY0 + 0.15, CAB_Y1 - 0.15, 0.95, 1.38, M["glass"], TRUCK)
box("Side_Window_R", -1.5, -0.25, TY0 - 0.015, TY0 + 0.02, 1.5, 2.8, M["glass"], TRUCK)
box("Side_Window_L", -1.5, -0.25, CAB_Y1 - 0.02, CAB_Y1 + 0.015, 1.6, 2.6, M["glass"], TRUCK)
# battery-electric: the pod under the conveyor holds the inverters and ePTO motor-generator, not an engine
box("Power_Electronics_Pod", -2.25, -0.25, CAB_Y1 + 0.04, TY1, 0.75, 1.45, M["truck"], TRUCK, bevel=0.06)
box("Power_Electronics_Badge", -1.6, -0.6, TY1 - 0.005, TY1 + 0.01, 1.05, 1.25, M["teal"], TRUCK)
box("Charge_Port_MCS", -1.95, -1.7, TY0 - 0.02, TY0 + 0.01, 1.0, 1.25, M["teal"], TRUCK, bevel=0.02)
box("Front_Bumper", -0.1, 0.22, TY0, TY1, 0.38, 0.72, M["steel"], TRUCK, bevel=0.03)
box("Cab_Beacon_Bar", -1.6, -1.3, TY0 + 0.1, CAB_Y1 - 0.1, 3.05, 3.17, M["amber"], TRUCK)
box("Sensor_Mast", -1.0, -0.85, TY0 + 0.15, TY0 + 0.3, 3.05, 3.3, M["steel"], TRUCK)
box("Lidar_Camera_Pod", -1.05, -0.8, TY0 + 0.1, TY0 + 0.35, 3.3, 3.45, M["steel"], TRUCK, bevel=0.03)
# about 400 kWh usable in four frame-mounted packs (two per side), between the front axle and the tandem
for nm, x0, x1, yy0, yy1 in (("Battery_Pack_R1", -5.0, -3.6, TY0 + 0.02, TY0 + 0.52), ("Battery_Pack_L1", -5.0, -3.6, TY1 - 0.52, TY1 - 0.02),
                             ("Battery_Pack_L2", -3.5, -2.1, TY1 - 0.52, TY1 - 0.02)):
    box(nm, x0, x1, yy0, yy1, 0.5, 1.02, M["pack"], TRUCK, bevel=0.04)
    box(nm + "_Band", x0 - 0.005, x1 + 0.005, yy0 - 0.005, yy1 + 0.005, 0.9, 0.95, M["teal"], TRUCK)
box("Battery_Pack_Center", -5.4, -2.2, TCY - 0.33, TCY + 0.33, 0.35, 0.6, M["pack"], TRUCK, bevel=0.03)
for xx in (-5.6, -6.95):
    box("E_Axle_Motor", xx - 0.28, xx + 0.28, TCY - 0.3, TCY + 0.3, 0.32, 0.72, M["teal"], TRUCK, bevel=0.04)
beam("HV_Cable", (-3.0, TY0 + 0.3, 0.55), (-5.4, TCY, 0.5), 0.025, M["volt"], TRUCK, verts=6)
# head camera on a short mast at the front-left corner: covers the part of the head the conveyor hides
beam("Head_Cam_Mast", (0.1, TY1 - 0.1, 0.72), (0.1, TY1 - 0.1, 1.9), 0.035, M["steel"], TRUCK)
box("Head_Cam", 0.02, 0.24, TY1 - 0.2, TY1, 1.9, 2.05, M["steel"], TRUCK, bevel=0.02)

# ---------------- conveyor (fixed to truck): 30 deg cleated incline beside the cab, then over the body
CONV = empty("CONVEYOR", (0, 0, 0), RIG)
FOOT = Vector((3.4, CCY, 0.3))
TOPI = Vector((-2.6, CCY, 3.75))
HEND_A = -8.1
BELT_T = 0.3
d_inc = (TOPI - FOOT)
L_inc = d_inc.length
INC = math.atan2(d_inc.z, -d_inc.x)          # incline angle
NRM = Vector((math.sin(INC), 0, math.cos(INC)))
def inc_z(x):
    return FOOT.z + (FOOT.x - x) / (FOOT.x - TOPI.x) * (TOPI.z - FOOT.z)
# the lower belt section and the whole head slew together on a kingpin at the bumper (curves and ramps)
SLEW_X = 0.3
QZ = inc_z(SLEW_X)
SWING = empty("HEAD_SWING", (SLEW_X, CCY, QZ), RIG)
obox("Conveyor_Tail_Slewing", (FOOT.x, CCY, FOOT.z), (SLEW_X, CCY, QZ), CY1 - CY0, BELT_T, M["belt"], SWING)
obox("Conveyor_Incline_Bed", (SLEW_X - 0.02, CCY, QZ), (TOPI.x, CCY, TOPI.z), CY1 - CY0, BELT_T, M["belt"], CONV)
box("Conveyor_OverBody_Bed", HEND_A, TOPI.x, CY0, CY1, TOPI.z - BELT_T / 2, TOPI.z + BELT_T / 2, M["belt"], CONV)
for side, yy in (("R", CY0 - 0.04), ("L", CY1 + 0.04)):
    # expanded-metal guard walls: the driver sees through them
    obox("Incline_Wall_" + side, (SLEW_X - 0.02, yy, QZ + 0.3), (TOPI.x, yy, TOPI.z + 0.3), 0.03, 0.5, M["guard"], CONV)
    obox("Incline_Wall_Rail_" + side, (SLEW_X - 0.02, yy, QZ + 0.55), (TOPI.x, yy, TOPI.z + 0.55), 0.05, 0.05, M["orange"], CONV)
    obox("Tail_Wall_" + side, (FOOT.x, yy, FOOT.z + 0.3), (SLEW_X + 0.02, yy, QZ + 0.3), 0.03, 0.5, M["guard"], SWING)
    obox("Tail_Wall_Rail_" + side, (FOOT.x, yy, FOOT.z + 0.55), (SLEW_X + 0.02, yy, QZ + 0.55), 0.05, 0.05, M["orange"], SWING)
box("OverBody_Wall_L", HEND_A, TOPI.x + 0.05, CY1 + 0.01, CY1 + 0.07, TOPI.z + 0.05, TOPI.z + 0.65, M["orange"], CONV)
box("OverBody_Lip_R", HEND_A, TOPI.x + 0.05, CY0 - 0.07, CY0 - 0.01, TOPI.z + 0.05, TOPI.z + 0.2, M["orange"], CONV)
# 300 mm rubber flights with steel cores at 0.9 m pitch: a washer always sits in one pocket
FLIGHT_H, PITCH = 0.3, 0.9
n = int(L_inc / PITCH)
DIRV = d_inc.normalized()
for i in range(n):
    p = FOOT + DIRV * (0.45 + i * PITCH)
    c0 = p + NRM * (BELT_T / 2 + FLIGHT_H / 2)
    o = box("Cleat", c0.x - 0.025, c0.x + 0.025, CY0 + 0.03, CY1 - 0.03, c0.z - FLIGHT_H / 2, c0.z + FLIGHT_H / 2, M["flight"], SWING if p.x > SLEW_X else CONV)
    o.rotation_euler = (0, INC, 0)
x = TOPI.x - 0.45
while x > HEND_A + 0.2:
    box("Cleat", x - 0.025, x + 0.025, CY0 + 0.03, CY1 - 0.03, TOPI.z + BELT_T / 2, TOPI.z + BELT_T / 2 + FLIGHT_H, M["flight"], CONV)
    x -= PITCH
# anti-rollback hold-down roller gates: weighted rubber rollers ride on top of tall items so they cannot tip back down the incline
for k, sst in enumerate((1.4, 4.6, 6.3)):
    par = SWING if (FOOT + DIRV * sst).x > SLEW_X else CONV
    def at(sv, hn, yy):
        q = FOOT + DIRV * sv + NRM * (BELT_T / 2 + hn)
        return Vector((q.x, yy, q.z))
    for yy in (CY0 - 0.05, CY1 + 0.05):
        beam("Holddown_Post", tuple(at(sst - 0.55, 0.55, yy)), tuple(at(sst - 0.55, 1.15, yy)), 0.035, M["steel"], par)
    beam("Holddown_Beam", tuple(at(sst - 0.55, 1.15, CY0 - 0.08)), tuple(at(sst - 0.55, 1.15, CY1 + 0.08)), 0.05, M["orange"], par)
    for yy in (CY0 + 0.02, CY1 - 0.02):
        beam("Holddown_Arm", tuple(at(sst - 0.55, 1.15, yy)), tuple(at(sst, 0.42, yy)), 0.03, M["steel"], par)
    rc = at(sst, 0.42, CCY)
    cyl("Holddown_Roller", 0.12, CY1 - CY0 - 0.08, tuple(rc), M["rubber_flap"], rot=(math.pi / 2, 0, 0), parent=par, verts=20)
    # gas strut per side: preloads the roller to 650-850 N down-force instead of relying on its own weight
    for yy in (CY0 - 0.05, CY1 + 0.05):
        beam("Holddown_Gas_Strut", tuple(at(sst - 0.55, 0.75, yy)), tuple(at(sst - 0.25, 0.78, yy)), 0.028, M["teal"], par, verts=10)
# lay-down bar: a sprung cross bar 0.7 m over the belt just past the foot. An upright tall item hits it at the top
# while its base keeps moving, so it tips onto its long side before it reaches the incline gates.
def at0(sv, hn, yy):
    q = FOOT + DIRV * sv + NRM * (BELT_T / 2 + hn)
    return Vector((q.x, yy, q.z))
LD_S, OH_S = 1.0, 1.2
for yy in (CY0 - 0.16, CY1 + 0.16):
    beam("Laydown_Bar_Post", tuple(at0(LD_S, -0.05, yy)), tuple(at0(LD_S, 0.95, yy)), 0.04, M["steel"], SWING)
beam("Laydown_Bar", tuple(at0(LD_S, 0.7, CY0 - 0.2)), tuple(at0(LD_S, 0.7, CY1 + 0.2)), 0.06, M["poly"], SWING, verts=16)
cyl("Laydown_Bar_Sleeve", 0.09, CY1 - CY0 - 0.2, tuple(at0(LD_S, 0.7, CCY)), M["poly"], rot=(math.pi / 2, 0, 0), parent=SWING, verts=18)
for yy in (CY0 - 0.16, CY1 + 0.16):
    beam("Laydown_Bar_Spring", tuple(at0(LD_S, 0.95, yy)), tuple(at0(LD_S + 0.4, 0.95, yy)), 0.025, M["teal"], SWING, verts=8)
# overheight light curtain: anything still standing taller than 1.0 m after the bar pauses the belt
for yy in (CY0 - 0.24, CY1 + 0.24):
    beam("Overheight_Curtain_Post", tuple(at0(OH_S, -0.05, yy)), tuple(at0(OH_S, 1.15, yy)), 0.03, M["poly"], SWING, verts=8)
beam("Overheight_Curtain_Beam", tuple(at0(OH_S, 1.0, CY0 - 0.24)), tuple(at0(OH_S, 1.0, CY1 + 0.24)), 0.015, M["laser"], SWING, verts=6)
# supports from the chassis (nothing rests on the cab)
for yy in (CY0 + 0.1, CY1 - 0.1):
    pass
beam("Slew_Post", (SLEW_X, CCY, 0.72), (SLEW_X, CCY, QZ - 0.32), 0.11, M["steel"], CONV, verts=16)
cyl("Slew_Bearing", 0.32, 0.12, (SLEW_X, CCY, QZ - 0.26), M["teal"], parent=CONV, verts=28)
for yy in (CY0 + 0.1, CY1 - 0.1):
    for xx in (-0.9, -2.2):
        beam("Conveyor_Post", (xx, yy, 1.45 if yy > CAB_Y1 else 0.92), (xx, yy, inc_z(xx) - 0.17), 0.05, M["steel"], CONV)
cyl("Head_Pulley", 0.2, CY1 - CY0, (TOPI.x, CCY, TOPI.z), M["steel"], rot=(math.pi / 2, 0, 0), parent=CONV)
cyl("Belt_Backstop", 0.26, 0.12, (TOPI.x, CY0 - 0.12, TOPI.z), M["teal"], rot=(math.pi / 2, 0, 0), parent=CONV, verts=24)
cyl("Foot_Pulley", 0.2, CY1 - CY0, (FOOT.x, CCY, FOOT.z), M["steel"], rot=(math.pi / 2, 0, 0), parent=SWING)
beam("Slew_Cylinder", (-0.05, TY0 + 0.25, 0.9), (1.2, CY0 - 0.1, inc_z(1.2) - 0.2), 0.045, M["rim"], CONV)
box("Belt_Electric_Drive", TOPI.x - 0.3, TOPI.x + 0.2, CY1 + 0.08, CY1 + 0.35, TOPI.z - 0.2, TOPI.z + 0.2, M["teal"], CONV, bevel=0.04)
box("Sort_Camera", -2.2, -2.0, CY0 - 0.3, CY0 - 0.1, TOPI.z + 0.55, TOPI.z + 0.85, M["steel"], CONV, bevel=0.02)
beam("Sort_Camera_Arm", (-2.1, CY0 - 0.2, inc_z(-2.1)), (-2.1, CY0 - 0.2, TOPI.z + 0.55), 0.03, M["steel"], CONV)
box("Sort_Light_Bar", -2.25, -1.95, CY0 + 0.05, CY1 - 0.05, TOPI.z + 0.95, TOPI.z + 0.99, M["sortlight"], CONV)
box("Sort_Hood", -2.35, -1.85, CY0 - 0.12, CY1 + 0.08, TOPI.z + 0.99, TOPI.z + 1.03, M["steel"], CONV)
for yy in (CY0 - 0.1, CY1 + 0.06):
    beam("Sort_Hood_Post", (-2.1, yy, inc_z(-2.1)), (-2.1, yy, TOPI.z + 1.0), 0.025, M["steel"], CONV)
box("Edge_AI_Computer", -1.95, -1.55, CY1 - 0.45, CY1 - 0.1, 1.5, 1.8, M["pack"], CONV, bevel=0.03)
# swing-arm diverter paddles: pivot on the left wall, parked flat against it, swing across in about 0.3 s and
# sweep the item the camera picked off the right edge into its bin. Anything not diverted rides to the plow.
PADDLES = {}
def paddle(key, px, L, parent, c=None):
    piv = empty("SORT_PADDLE_" + key, (px, CY1 - 0.1, TOPI.z + BELT_T / 2 + 0.17), parent, c=c)
    cyl("Paddle_Pivot", 0.05, 0.5, (px, CY1 - 0.1, TOPI.z + BELT_T / 2 + 0.25), M["steel"], parent=piv, c=c, verts=12)
    box("Paddle_Blade", px - L, px, CY1 - 0.12, CY1 - 0.08, TOPI.z + BELT_T / 2 + 0.03, TOPI.z + BELT_T / 2 + 0.3, M["poly"], piv, c=c)
    box("Paddle_Face", px - L + 0.02, px - 0.02, CY1 - 0.125, CY1 - 0.12, TOPI.z + BELT_T / 2 + 0.05, TOPI.z + BELT_T / 2 + 0.28, M["rubber_flap"], piv, c=c)
    box("Paddle_Actuator", px - 0.15, px + 0.15, CY1 + 0.06, CY1 + 0.2, TOPI.z + 0.2, TOPI.z + 0.4, M["teal"], CONV if parent is CONV else parent, c=c)
    PADDLES[key] = piv
    return piv
paddle("HAZ", -2.62, 0.45, CONV)
paddle("BIO", -2.92, 0.6, CONV)

# ---------------- Lancer head: floats vertically (parallel link) and laterally (side-shift) as one unit
HEAD = empty("LANCER_HEAD", (3.4, TCY, 0.4), SWING)
LIP = 4.4
MY0, MY1 = 0.55, 2.97   # mouth span (y): ~2.4 m, the whole working width of the shoulder
# scoop floor: hardened steel lip ramping up to the conveyor foot
mesh_from("Scoop_Floor", [
    (LIP, MY0, 0.02), (LIP, MY1, 0.02), (FOOT.x, CY1, FOOT.z), (FOOT.x, CY0, FOOT.z),
    (LIP + 0.08, MY0, 0.005), (LIP + 0.08, MY1, 0.005)],
    [(0, 1, 2, 3), (4, 5, 1, 0)], M["steel"], HEAD)
box("Cutting_Edge_UHMW", LIP, LIP + 0.1, MY0, MY1, 0.0, 0.03, M["poly"], HEAD)
# funnel side walls
mesh_from("Funnel_Wall_Traffic", [
    (LIP, MY0, 0.02), (FOOT.x, CY0, FOOT.z), (FOOT.x, CY0, 1.45), (LIP, MY0, 1.35)],
    [(0, 1, 2, 3)], M["orange"], HEAD)
mesh_from("Funnel_Wall_Barrier", [
    (LIP, MY1, 0.02), (FOOT.x, CY1, FOOT.z), (FOOT.x, CY1, 1.45), (LIP, MY1, 1.35)],
    [(0, 1, 2, 3)], M["orange"], HEAD)
# barrier shoe: wear plate that matches the barrier toe and rides 25 mm off the face
MOD_L = empty("MODULE_BARRIER", (LIP, MY1, 0.3), HEAD)   # quick-attach lance module, median side
SHOE = [(MY1 + 0.005, 0.03), (MY1 + 0.005, 0.07), (MY1 + 0.1, 0.25), (MY1 - 0.06, 0.25), (MY1 - 0.06, 0.03)]
extrude_profile("Barrier_Shoe_UHMW", SHOE, FOOT.x - 0.4, LIP + 0.25, M["poly"], parent=MOD_L)
# reel housing (lifts for bulky items) and pickup reel
REEL_C = Vector((3.95, (MY0 + MY1) / 2, 0.78))
HOOD = empty("REEL_HOOD", (3.5, REEL_C.y, 1.4), HEAD)
hood_prof = []
for i in range(13):
    a = math.radians(-10 + i * 15)
    hood_prof.append((REEL_C.x + 0.78 * math.cos(a), REEL_C.z + 0.78 * math.sin(a)))
hv, hf = [], []
for (xx, zz) in hood_prof:
    hv += [(xx, MY0 + 0.05, zz), (xx, MY1 - 0.05, zz)]
for i in range(len(hood_prof) - 1):
    a = 2 * i
    hf.append((a, a + 1, a + 3, a + 2))
mesh_from("Reel_Hood", hv, hf, M["orange"], HOOD)
box("Hood_Stripe", REEL_C.x - 0.02, REEL_C.x + 0.03, MY0 + 0.05, MY1 - 0.05, REEL_C.z + 0.77, REEL_C.z + 0.8, M["teal"], HOOD)
box("Spray_Bar", REEL_C.x + 0.62, REEL_C.x + 0.68, MY0 + 0.1, MY1 - 0.1, REEL_C.z + 0.42, REEL_C.z + 0.48, M["rim"], HOOD)
REEL = empty("REEL", tuple(REEL_C), HOOD)
cyl("Reel_Core", 0.12, MY1 - MY0 - 0.15, tuple(REEL_C), M["steel"], rot=(math.pi / 2, 0, 0), parent=REEL)
for k in range(6):
    a = k * math.pi / 3
    off = Vector((0.5 * math.cos(a), 0, 0.5 * math.sin(a)))
    tb = REEL_C + off
    beam("Reel_TineBar", (tb.x, MY0 + 0.1, tb.z), (tb.x, MY1 - 0.1, tb.z), 0.035, M["steel"], REEL, verts=8)
    for t in range(9):
        yy = MY0 + 0.25 + t * (MY1 - MY0 - 0.5) / 8
        tip = REEL_C + off * 1.18
        beam("Reel_Tine", (tb.x, yy, tb.z), (tip.x, yy, tip.z), 0.018, M["rubber_flap"], REEL, verts=6)
    beam("Reel_Spoke", (REEL_C.x, MY0 + 0.1, REEL_C.z), (tb.x, MY0 + 0.1, tb.z), 0.025, M["steel"], REEL, verts=8)
    beam("Reel_Spoke", (REEL_C.x, MY1 - 0.1, REEL_C.z), (tb.x, MY1 - 0.1, tb.z), 0.025, M["steel"], REEL, verts=8)
# hood lift arms + cylinders
for yy in (MY0 + 0.02, MY1 - 0.02):
    beam("Hood_Lift_Arm", (3.4, yy, 1.45), (REEL_C.x, yy, REEL_C.z), 0.045, M["steel"], HOOD)
    beam("Hood_Lift_Cyl", (3.35, yy, 0.9), (3.7, yy, 1.5), 0.035, M["rim"], HEAD)
# skids
for yy in (MY0 + 0.15, MY1 - 0.35):
    box("Skid_Shoe", FOOT.x + 0.1, LIP - 0.1, yy - 0.05, yy + 0.05, 0.0, 0.06, M["steel"], HEAD, bevel=0.02)
# the lance: boom carrying the gutter broom and lead guide roller ahead of the mouth
LT = Vector((6.35, MY1 - 0.08, 0.42))
FOLD_X = 4.85
_a, _b = Vector((LIP - 0.2, MY1 - 0.15, 0.62)), Vector(tuple(LT))
HINGE_L = _a.lerp(_b, (FOLD_X - _a.x) / (_b.x - _a.x))
beam("Lance_Stub", tuple(_a), tuple(HINGE_L), 0.075, M["teal"], MOD_L, verts=16)
beam("Lance_Boom", tuple(HINGE_L), tuple(_b), 0.07, M["teal"], MOD_L, verts=16)
cyl("Lance_Fold_Hinge", 0.1, 0.24, tuple(HINGE_L), M["steel"], rot=(math.pi / 2, 0, 0), parent=MOD_L, verts=16)
beam("Lance_Brace", (LIP - 0.1, MY0 + 0.6, 0.7), tuple(HINGE_L + Vector((0, -0.1, 0.02))), 0.05, M["teal"], MOD_L, verts=12)
# gutter broom: tilted disc spinning against the barrier toe, flicks debris inward into the mouth
BROOM_C = Vector((5.45, MY1 - 0.38, 0.12))
BROOM = empty("BROOM", tuple(BROOM_C), MOD_L)
BROOM.rotation_euler = (math.radians(-8), math.radians(6), 0)
cyl("Broom_Hub", 0.28, 0.12, tuple(BROOM_C + Vector((0, 0, 0.08))), M["steel"], parent=BROOM)
for k in range(28):
    a = k * 2 * math.pi / 28
    tip = BROOM_C + Vector((0.55 * math.cos(a), 0.55 * math.sin(a), -0.09))
    beam("Broom_Bristle", tuple(BROOM_C + Vector((0.2 * math.cos(a), 0.2 * math.sin(a), 0.04))), tuple(tip), 0.022, M["bristle"], BROOM, verts=5)
beam("Broom_Motor_Arm", tuple(BROOM_C + Vector((0, 0, 0.14))), (5.45, MY1 - 0.12, 0.5), 0.04, M["steel"], MOD_L)
cyl("Broom_Motor", 0.09, 0.22, tuple(BROOM_C + Vector((0, 0, 0.25))), M["teal"], parent=MOD_L)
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
    beam(name + "_Arm", tuple(cpt + Vector((0, -0.12, 0.08))), (x, MY1 - 0.15, 0.55), 0.04, M["steel"], MOD_L)
    return o
guide_roller("Guide_Roller_Lead", LT.x)
guide_roller("Guide_Roller_Mid", 4.2)
guide_roller("Guide_Roller_Trail", FOOT.x - 0.25)
# load caster under the lance tip: the boom carries itself instead of hanging off the head
LC = Vector((6.05, MY1 - 0.32, 0.12))
cyl("Lance_Caster", 0.12, 0.09, tuple(LC), M["poly"], rot=(math.pi / 2, 0, 0), parent=MOD_L, verts=20)
beam("Lance_Caster_Fork", tuple(LC), (6.05, MY1 - 0.12, 0.45), 0.03, M["steel"], MOD_L)
# parallel-link lift arms + side-shift carriage on the truck bumper
box("SideShift_Rail", 0.22, 0.42, TY0 + 0.1, TY1 - 0.05, 0.52, 0.7, M["steel"], TRUCK, bevel=0.02)
box("SideShift_Carriage", 0.42, 0.6, TCY - 0.6, TCY + 0.6, 0.48, 0.78, M["teal"], HEAD, bevel=0.03)
for yy in (TCY - 0.45, TCY + 0.45):
    beam("Lift_Link_Upper", (0.6, yy, 0.75), (FOOT.x - 0.05, yy if yy > 1 else CY0 + 0.05, 0.95), 0.05, M["steel"], HEAD)
    beam("Lift_Link_Lower", (0.6, yy, 0.52), (FOOT.x - 0.05, yy if yy > 1 else CY0 + 0.05, 0.42), 0.05, M["steel"], HEAD)
beam("SideShift_Cylinder", (0.32, TY0 + 0.2, 0.61), (0.5, TCY - 0.6, 0.63), 0.045, M["rim"], TRUCK)
beam("Float_Accumulator", (0.3, TY1 - 0.35, 0.8), (0.3, TY1 - 0.35, 1.3), 0.09, M["teal"], TRUCK)
# rubber transition curtain between floating head and fixed conveyor
box("Transition_Curtain", FOOT.x - 0.3, FOOT.x + 0.05, CY0 - 0.05, CY1 + 0.05, 0.6, 1.5, M["rubber_flap"], HEAD)
# self-supporting head: load wheels under the rear of the head carry the head AND the conveyor foot,
# so the front axle only sees the push links, not the weight
HW_X, HW_R = 2.95, 0.18
for nm, yy in (("Head_Load_Wheel_R", CY0 - 0.12), ("Head_Load_Wheel_L", CY1 + 0.06)):
    cyl(nm, HW_R, 0.16, (HW_X, yy, HW_R), M["poly"], rot=(math.pi / 2, 0, 0), parent=HEAD, verts=24)
    cyl(nm + "_Hub", 0.07, 0.2, (HW_X, yy, HW_R), M["steel"], rot=(math.pi / 2, 0, 0), parent=HEAD, verts=12)
    beam(nm + "_Saddle", (HW_X, yy, HW_R), (FOOT.x, yy, FOOT.z + 0.05), 0.045, M["teal"], HEAD)
    beam(nm + "_Strut", (HW_X, yy, HW_R), (FOOT.x + 0.15, yy if yy < 2 else MY1 - 0.15, 0.62), 0.045, M["steel"], HEAD)
beam("Head_Wheel_Axle", (HW_X, CY0 - 0.12, HW_R), (HW_X, CY1 + 0.06, HW_R), 0.05, M["steel"], HEAD)
box("Foot_Slide_Saddle", FOOT.x - 0.12, FOOT.x + 0.12, CY0 - 0.2, CY1 + 0.14, FOOT.z - 0.24, FOOT.z - 0.18, M["teal"], HEAD)

# ---------------- right-shoulder lance module: verge wing + edge-tracking wheel + broom, pins to the right corner
MOD_R = empty("MODULE_VERGE", (LIP, MY0, 0.3), HEAD)
WING_TIP = Vector((LIP + 0.85, MY0 - 1.05, -0.09))
mesh_from("Verge_Wing", [(LIP, MY0, 0.04), tuple(WING_TIP + Vector((0, 0, 0.04))), tuple(WING_TIP + Vector((0, 0, 0.75))), (LIP, MY0, 1.1)],
          [(0, 1, 2, 3)], M["orange"], MOD_R)
mesh_from("Verge_Wing_Squeegee", [(LIP, MY0, -0.02), tuple(WING_TIP + Vector((0, 0, -0.06))), tuple(WING_TIP + Vector((0, 0, 0.05))), (LIP, MY0, 0.05)],
          [(0, 1, 2, 3)], M["rubber_flap"], MOD_R)
AUG = empty("VERGE_AUGER", (LIP + 0.4, MY0 - 0.5, 0.2), MOD_R)
a0 = Vector((LIP - 0.02, MY0 + 0.1, 0.2)); a1 = WING_TIP + Vector((-0.12, 0.12, 0.2))
beam("Auger_Shaft", tuple(a0), tuple(a1), 0.05, M["steel"], AUG)
ad = (a1 - a0)
for k in range(28):
    t = k / 27
    c = a0 + ad * t
    ang = k * 0.9
    perp = Vector((-ad.y, ad.x, 0)).normalized()
    tip = c + perp * 0.16 * math.cos(ang) + Vector((0, 0, 0.16 * math.sin(ang)))
    beam("Auger_Flight", tuple(c), tuple(tip), 0.03, M["teal"], AUG, verts=6)
beam("Wing_Brace", (LIP - 0.3, MY0 + 0.3, 0.9), tuple(WING_TIP + Vector((0, 0, 0.6))), 0.045, M["steel"], MOD_R)
beam("Wing_Fold_Cylinder", (LIP - 0.4, MY0 + 0.6, 1.0), tuple(a0.lerp(a1, 0.6) + Vector((0, 0, 0.6))), 0.035, M["rim"], MOD_R)
LTR = Vector((6.35, MY0 - 0.55, 0.45))
_c = Vector((LIP - 0.2, MY0 + 0.15, 0.62))
HINGE_R = _c.lerp(LTR, (FOLD_X - _c.x) / (LTR.x - _c.x))
beam("Lance_Stub_R", tuple(_c), tuple(HINGE_R), 0.075, M["teal"], MOD_R, verts=16)
beam("Lance_Boom_R", tuple(HINGE_R), tuple(LTR), 0.07, M["teal"], MOD_R, verts=16)
cyl("Lance_Fold_Hinge_R", 0.1, 0.24, tuple(HINGE_R), M["steel"], rot=(math.pi / 2, 0, 0), parent=MOD_R, verts=16)
BROOM_R_C = Vector((5.45, MY0 - 0.35, 0.12))
BROOM_R = empty("BROOM_R", tuple(BROOM_R_C), MOD_R)
BROOM_R.rotation_euler = (math.radians(8), math.radians(6), 0)
cyl("BroomR_Hub", 0.28, 0.12, tuple(BROOM_R_C + Vector((0, 0, 0.08))), M["steel"], parent=BROOM_R)
for k in range(28):
    a = k * 2 * math.pi / 28
    tip = BROOM_R_C + Vector((0.55 * math.cos(a), 0.55 * math.sin(a), -0.09))
    beam("BroomR_Bristle", tuple(BROOM_R_C + Vector((0.2 * math.cos(a), 0.2 * math.sin(a), 0.04))), tuple(tip), 0.022, M["bristle"], BROOM_R, verts=5)
cyl("BroomR_Motor", 0.09, 0.22, tuple(BROOM_R_C + Vector((0, 0, 0.25))), M["teal"], parent=MOD_R)
beam("BroomR_Arm", tuple(BROOM_R_C + Vector((0, 0, 0.14))), (5.45, MY0 - 0.5, 0.5), 0.04, M["steel"], MOD_R)
# edge-tracking wheel: caster that rides the gravel just outside the pavement edge, plus a downward edge LiDAR
EW = Vector((LTR.x + 0.05, MY0 - 0.95, 0.12))
cyl("Edge_Track_Wheel", 0.2, 0.12, tuple(EW), M["poly"], rot=(math.pi / 2, 0, 0), parent=MOD_R, verts=24)
beam("Edge_Wheel_Fork", tuple(EW), tuple(LTR), 0.035, M["steel"], MOD_R)
box("Edge_Lidar", LTR.x - 0.1, LTR.x + 0.1, LTR.y - 0.1, LTR.y + 0.1, LTR.z + 0.05, LTR.z + 0.2, M["steel"], MOD_R, bevel=0.02)

# ---------------- transit folds: lance tips pivot up to vertical, verge wing folds up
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
WFOLD = empty("WING_FOLD", (LIP, MY0, 0.04), MOD_R)
regroup(["Verge_Wing", "Verge_Wing_Squeegee", "VERGE_AUGER", "Wing_Brace", "Wing_Fold_Cylinder"], WFOLD)
bpy.context.view_layer.update()

# ================================================================ VARIANT A: open-top bucket body + top tamper + sealed bio bin
CUR[0] = C_A
BODY_A = empty("BODY_A", (0, 0, 0), RIG, c=C_A)
BK = dict(x0=-8.3, x1=-3.55, y0=TY0, y1=TY1, z0=0.95, floor=1.05, top=3.25, t=0.06)
def bio_module(parent, c, sfx=""):
    # sealed, lined, leakproof bin for animal remains: self-closing hatch opens only when the bio paddle fires
    box("BioBin_Sealed" + sfx, -3.45, -2.9, TY0, TY1, 0.95, 3.3, M["bio"], parent, bevel=0.05, c=c)
    box("BioBin_Sealed_Lower" + sfx, -2.9, -2.4, TY0, TY1, 0.95, 2.75, M["bio"], parent, bevel=0.05, c=c)
    box("BioBin_Lid" + sfx, -3.4, -2.95, CY0, TY1 - 0.05, 3.3, 3.36, M["steel"], parent, c=c)
    hz = empty("BIO_HATCH" + sfx, (-3.18, TY0 + 0.05, 3.32), parent, c=c)
    box("BioBin_Hatch" + sfx, -3.4, -2.95, TY0 + 0.05, CY0 + 0.05, 3.3, 3.35, M["bio"], hz, c=c)
    cyl("BioBin_Hatch_Hinge" + sfx, 0.03, 0.45, (-3.18, TY0 + 0.05, 3.33), M["steel"], rot=(0, math.pi / 2, 0), parent=hz, c=c, verts=10)
    box("BioBin_Drain_Valve" + sfx, -3.3, -3.1, TY0 + 0.3, TY0 + 0.5, 0.82, 0.95, M["steel"], parent, c=c)
    box("BioBin_Wash_Port" + sfx, -3.47, -3.44, TY0 + 1.0, TY0 + 1.2, 2.3, 2.5, M["teal"], parent, c=c)
    # hazmat and sharps tote: locked steel box on top of the bio module front, own small hatch
    box("Hazmat_Tote" + sfx, -2.88, -2.42, TY0 + 0.05, CY0 + 0.05, 2.78, 3.3, M["poly"], parent, bevel=0.02, c=c)
    for i in range(4):
        box("Hazmat_Tote_Stripe" + sfx, -2.89, -2.41, TY0 + 0.1 + i * 0.3, TY0 + 0.22 + i * 0.3, 3.0, 3.06, M["chev"], parent, c=c)
    box("Hazmat_Tote_Lid" + sfx, -2.86, -2.44, TY0 + 0.07, CY0 + 0.03, 3.3, 3.33, M["steel"], parent, c=c)
    return hz
BIO_HATCH_A = bio_module(BODY_A, C_A)
box("Bucket_Floor_MovingSlats", BK["x0"], BK["x1"], TY0, TY1, BK["z0"], BK["floor"], M["steel"], BODY_A, c=C_A)
for i in range(7):
    yy = TY0 + 0.2 + i * 0.35
    box("Floor_Slat_Line", BK["x0"] + 0.1, BK["x1"] - 0.1, yy, yy + 0.03, BK["floor"], BK["floor"] + 0.005, M["belt"], BODY_A, c=C_A)
box("Bucket_Wall_R", BK["x0"], BK["x1"], TY0, TY0 + BK["t"], BK["floor"], BK["top"], M["truck"], BODY_A, c=C_A)
box("Bucket_Wall_L", BK["x0"], BK["x1"], TY1 - BK["t"], TY1, BK["floor"], BK["top"], M["truck"], BODY_A, c=C_A)
box("Bucket_Wall_Front", BK["x1"] - BK["t"], BK["x1"], TY0, TY1, BK["floor"], BK["top"], M["truck"], BODY_A, c=C_A)
box("Bucket_Rear_Doors", BK["x0"], BK["x0"] + BK["t"], TY0, TY1, BK["floor"], BK["top"], M["truck"], BODY_A, c=C_A)
for yy in (TY0 - 0.012, TY1 - 0.003):
    box("Bucket_Stripe", BK["x0"], BK["x1"], yy, yy + 0.015, 1.6, 1.78, M["teal"], BODY_A, c=C_A)
    xx = BK["x0"] + 0.45
    while xx < BK["x1"]:
        box("Bucket_Rib", xx, xx + 0.08, yy - 0.03, yy + 0.045, BK["floor"], BK["top"], M["truck"], BODY_A, c=C_A)
        xx += 0.95
# three bays: recyclables (front), organics (middle), landfill and bulky (rear). The bulkheads hinge up so the
# walking floor unloads one stream at a time through the rear doors at the transfer station.
BAYS = {"recycle": (-4.5, BK["x1"] - BK["t"]), "organic": (-6.4, -4.56), "landfill": (BK["x0"] + BK["t"], -6.46)}
for bx in (-4.53, -6.43):
    box("Bay_Bulkhead_Hinged", bx - 0.03, bx + 0.03, TY0 + BK["t"], TY1 - BK["t"], BK["floor"], BK["top"] - 0.05, M["truck"], BODY_A, c=C_A)
    box("Bay_Bulkhead_Cap", bx - 0.05, bx + 0.05, TY0 + BK["t"], TY1 - BK["t"], BK["top"] - 0.1, BK["top"] - 0.05, M["steel"], BODY_A, c=C_A)
for key, mk in (("recycle", "recycle"), ("organic", "organic"), ("landfill", "landfill")):
    a, b = BAYS[key]
    for yy in (TY0 - 0.02, TY1 + 0.005):
        box("Bay_Sign_" + key, a + 0.25, b - 0.25, yy, yy + 0.015, 2.05, 2.65, M[mk], BODY_A, c=C_A)
    box("Bay_Top_Band_" + key, a + 0.04, b - 0.04, TY0 - 0.015, TY0 + 0.005, BK["top"] - 0.12, BK["top"] - 0.02, M[mk], BODY_A, c=C_A)
paddle("REC", -3.62, 0.85, BODY_A, c=C_A)
paddle("ORG", -4.62, 1.2, BODY_A, c=C_A)
for yy in (TY0, TY1 - 0.08):
    box("Tamper_Rail", BK["x0"], BK["x1"], yy, yy + 0.08, BK["top"], BK["top"] + 0.06, M["steel"], BODY_A, c=C_A)
# tamper: trolley rides the wall-top rails, plate presses the pile down from above
TAMP = empty("TAMPER_TROLLEY", (-7.4, TCY, BK["top"] + 0.12), BODY_A, c=C_A)
box("Tamper_Beam", -7.55, -7.25, TY0 - 0.02, TY1 + 0.02, BK["top"] + 0.06, BK["top"] + 0.22, M["teal"], TAMP, c=C_A)
for yy in (TY0 + 0.05, TY1 - 0.05):
    cyl("Tamper_Trolley_Wheel", 0.07, 0.06, (-7.4, yy, BK["top"] + 0.11), M["steel"], rot=(math.pi / 2, 0, 0), parent=TAMP, c=C_A, verts=12)
PLATE = empty("TAMPER_PLATE", (-7.4, TCY, BK["top"] - 0.25), TAMP, c=C_A)
box("Tamper_Plate", -7.85, -6.95, TY0 + 0.12, TY1 - 0.12, BK["top"] - 0.3, BK["top"] - 0.22, M["steel"], PLATE, bevel=0.02, c=C_A)
for yy in (TY0 + 0.6, TY1 - 0.6):
    cyl("Tamper_Rod", 0.04, 0.5, (-7.4, yy, BK["top"] - 0.0), M["rim"], parent=PLATE, c=C_A, verts=10)
    cyl("Tamper_Cylinder", 0.07, 0.3, (-7.4, yy, BK["top"] + 0.08), M["teal"], parent=TAMP, c=C_A, verts=12)
# plow (tripper): V blade on a carriage that slides along the over-body belt and pushes material off into the bucket
PLOW_A = empty("PLOW_A", (-7.3, CCY, TOPI.z + BELT_T / 2), BODY_A, c=C_A)
def plow(parent, x, c):
    p0 = Vector((x + 0.35, CY1 - 0.05, TOPI.z + BELT_T / 2 + 0.16))
    p1 = Vector((x - 0.55, CY0 + 0.02, TOPI.z + BELT_T / 2 + 0.16))
    d = p1 - p0
    bpy.ops.mesh.primitive_cube_add(size=1, location=(p0 + p1) / 2)
    o = bpy.context.active_object
    o.name = "Plow_Blade"
    o.data.transform(Matrix.Diagonal((d.length, 0.04, 0.3, 1)))
    o.rotation_euler = (0, 0, math.atan2(d.y, d.x))
    finish(o, M["orange"], parent, 0, c)
    box("Plow_Carriage", x - 0.6, x + 0.4, CY0 - 0.1, CY1 + 0.1, TOPI.z + 0.62, TOPI.z + 0.7, M["steel"], parent, c=c)
    for yy in (CY0 - 0.08, CY1 + 0.08):
        beam("Plow_Hanger", (x - 0.1, yy, TOPI.z + 0.62), (x - 0.1, yy, TOPI.z + 0.3), 0.025, M["steel"], parent, c=c)
plow(PLOW_A, -7.3, C_A)
# conveyor supports at both ends of the bucket (the bucket unloads through its rear doors on its moving floor, no tipping)
for yy in (CY0 + 0.1, CY1 - 0.1):
    beam("Bucket_Conveyor_Post_F", (-3.5, yy, 1.0), (-3.5, yy, TOPI.z - BELT_T / 2), 0.055, M["steel"], BODY_A, c=C_A)
    beam("Bucket_Conveyor_Post_R", (-8.4, yy, 1.0), (-8.4, yy, TOPI.z - BELT_T / 2), 0.055, M["steel"], BODY_A, c=C_A)
for yy in (TY0 + 0.15, TY1 - 0.15):
    box("Tail_Lamp", -8.36, -8.32, yy - 0.1, yy + 0.1, 1.3, 1.5, M["redlamp"], BODY_A, c=C_A)
box("Rear_Arrow_Board", -8.5, -8.45, TY0 + 0.3, TY1 - 0.3, TOPI.z + 0.3, TOPI.z + 1.15, M["chev"], BODY_A, c=C_A)
for i in range(5):
    box("Arrow_Lamp", -8.52, -8.5, TY0 + 0.45 + i * 0.33, TY0 + 0.6 + i * 0.33, TOPI.z + 0.65, TOPI.z + 0.8, M["amber"], BODY_A, c=C_A)
box("Water_Tank_Mist", -3.5, -2.45, TY0 - 0.02, TY0 + 0.5, 0.45, 0.9, M["teal"], BODY_A, bevel=0.05, c=C_A)

# ================================================================ VARIANT B: transfer conveyor to towed trailer
CUR[0] = C_B
BODY_B = empty("BODY_B", (0, 0, 0), RIG, c=C_B)
HEND_B = -19.2
BIO_HATCH_B = bio_module(BODY_B, C_B, "_B")
box("Flat_Deck", -8.4, -2.4, TY0, TY1, 0.92, 1.05, M["steel"], BODY_B, c=C_B)
box("Battery_Module_B", -5.4, -3.7, TY0 + 0.1, TY1 - 0.1, 1.05, 2.3, M["pack"], BODY_B, bevel=0.08, c=C_B)
box("Battery_Module_B_Band", -5.41, -3.69, TY0 + 0.09, TY1 - 0.09, 1.55, 1.7, M["teal"], BODY_B, c=C_B)
box("Water_Tank_B", -8.2, -5.7, TY0 + 0.15, TY1 - 0.15, 1.05, 2.2, M["teal"], BODY_B, bevel=0.25, c=C_B)
box("Transfer_Conveyor_Bed", HEND_B, HEND_A, CY0, CY1, TOPI.z - BELT_T / 2, TOPI.z + BELT_T / 2, M["belt"], BODY_B, c=C_B)
box("Transfer_Wall_L", HEND_B, HEND_A, CY1 + 0.01, CY1 + 0.07, TOPI.z + 0.05, TOPI.z + 0.65, M["orange"], BODY_B, c=C_B)
box("Transfer_Lip_R", HEND_B, HEND_A, CY0 - 0.07, CY0 - 0.01, TOPI.z + 0.05, TOPI.z + 0.2, M["orange"], BODY_B, c=C_B)
box("Deck_Wall_R", HEND_A, -3.55, CY0 - 0.07, CY0 - 0.01, TOPI.z + 0.2, TOPI.z + 0.65, M["orange"], BODY_B, c=C_B)
PLOW_B = empty("PLOW_B", (-14.5, CCY, TOPI.z + BELT_T / 2), BODY_B, c=C_B)
plow(PLOW_B, -14.5, C_B)
x = HEND_A - 0.2
while x > HEND_B + 0.2:
    box("Cleat", x - 0.025, x + 0.025, CY0 + 0.03, CY1 - 0.03, TOPI.z + BELT_T / 2, TOPI.z + BELT_T / 2 + FLIGHT_H, M["flight"], BODY_B, c=C_B)
    x -= PITCH
for xx in (-3.5, -7.6):
    for yy in (CY0 + 0.1, CY1 - 0.1):
        beam("Transfer_Post", (xx, yy, 1.05), (xx, yy, TOPI.z - BELT_T / 2), 0.055, M["steel"], BODY_B, c=C_B)
beam("Transfer_Cantilever_Brace", (-8.2, CCY, 1.05), (-9.6, CCY, TOPI.z - 0.2), 0.06, M["steel"], BODY_B, c=C_B)
# the trailer section of the conveyor sits on the trailer and hinges over the hitch
for xx in (-10.25, -19.5):
    for yy in (CY0 + 0.1, CY1 - 0.1):
        beam("Trailer_Conveyor_Post", (xx, yy, 1.1), (xx, yy, TOPI.z - BELT_T / 2), 0.05, M["steel"], BODY_B, c=C_B)
cyl("Transfer_Hinge", 0.12, CY1 - CY0 + 0.3, (-9.7, CCY, TOPI.z - 0.2), M["teal"], rot=(math.pi / 2, 0, 0), parent=BODY_B, c=C_B)
# trailer: open-top walking-floor, pintle hitch
TR0, TR1 = -19.6, -10.2
box("Trailer_Floor", TR0, TR1, TY0, TY1, 0.95, 1.1, M["steel"], BODY_B, c=C_B)
for yy in (TY0, TY1 - 0.08):
    box("Trailer_Wall", TR0, TR1, yy, yy + 0.08, 1.1, 3.3, M["truck"], BODY_B, c=C_B)
box("Trailer_Front_Wall", TR1 - 0.08, TR1, TY0, TY1, 1.1, 3.3, M["truck"], BODY_B, c=C_B)
box("Trailer_Rear_Doors", TR0, TR0 + 0.08, TY0, TY1, 1.1, 3.3, M["truck"], BODY_B, c=C_B)
box("Trailer_Stripe_R", TR0, TR1, TY0 - 0.01, TY0, 1.6, 1.8, M["teal"], BODY_B, c=C_B)
box("Trailer_Stripe_L", TR0, TR1, TY1, TY1 + 0.01, 1.6, 1.8, M["teal"], BODY_B, c=C_B)
box("Trailer_Net_Frame", TR0, TR1, TY0, TY1, 3.3, 3.34, M["steel"], BODY_B, c=C_B).display_type = 'WIRE'
beam("Trailer_Drawbar", (TR1, TCY - 0.5, 0.9), (-8.7, TCY, 0.75), 0.06, M["steel"], BODY_B, c=C_B)
beam("Trailer_Drawbar", (TR1, TCY + 0.5, 0.9), (-8.7, TCY, 0.75), 0.06, M["steel"], BODY_B, c=C_B)
for ax in (-16.8, -18.1):
    for yy in (TY0 + 0.3, TY1 - 0.3):
        wheel("Trailer_Axle", ax, yy, True, BODY_B)
for yy in (TY0 + 0.15, TY1 - 0.15):
    box("Trailer_Tail_Lamp", TR0 - 0.04, TR0, yy - 0.1, yy + 0.1, 1.3, 1.5, M["redlamp"], BODY_B, c=C_B)
box("Trailer_Arrow_Board", TR0 - 0.08, TR0 - 0.04, TY0 + 0.3, TY1 - 0.3, 3.35, 4.2, M["chev"], BODY_B, c=C_B)
for i in range(5):
    box("Arrow_Lamp", TR0 - 0.1, TR0 - 0.08, TY0 + 0.45 + i * 0.33, TY0 + 0.6 + i * 0.33, 3.7, 3.85, M["amber"], BODY_B, c=C_B)
CUR[0] = C_RIG

# ================================================================ MODE SETUP
SHIFT = 0.0 if MODE == "left" else -0.45      # side-shift stroke used for right-shoulder work
def set_hidden(root, hide):
    stack = [root]
    while stack:
        o = stack.pop()
        o.hide_render = hide
        o.hide_viewport = hide
        stack += list(o.children)
set_hidden(MOD_R if MODE == "left" else MOD_L, True)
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
# head lateral float following small edge deviations (side-shift compliance)
for f in range(1, scn.frame_end + 1, 6):
    HEAD.location.y = TCY + SHIFT + 0.06 * math.sin(f / 23.0) + 0.03 * math.sin(f / 7.0)
    HEAD.keyframe_insert("location", index=1, frame=f)
BELT_V = 2.0  # m/s
def lerp(a, b, t):
    return a + (b - a) * t

PATH = [FOOT, TOPI, Vector((HEND_A, CCY, TOPI.z))]
SEG = [(PATH[0] - PATH[1]).length, (PATH[1] - PATH[2]).length]
def belt_point(s):
    if s <= SEG[0]:
        p = PATH[0].lerp(PATH[1], s / SEG[0]); tilt = INC
    else:
        p = PATH[1].lerp(PATH[2], min(1, (s - SEG[0]) / SEG[1])); tilt = 0.0
    return p, tilt

# ---- bucket heightfield: debris piles up where the plow drops it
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
def plow_x(f):
    # the plow only works the landfill and bulky bay; the other streams leave the belt at their paddles
    return lerp(BAYS["landfill"][0] + 0.45, BAYS["landfill"][1] - 0.35, 0.5 + 0.5 * math.sin(f / 37.0))
def stream_of(o, kind):
    if kind == "bio":
        return "bio"
    if kind in ("leaves", "brush"):
        return "organic"
    if kind == "litter" and not (o.name.startswith("Litter_Bag") or o.name.startswith("Cup")):
        return "recycle"
    return "landfill"
# where each diverted stream leaves the belt (x along the over-body run) and which paddle does it
DIVERT = {"bio": ("BIO", -3.17), "recycle": ("REC", -4.05), "organic": ("ORG", -5.2)}
PADDLE_FIRES = {k: [] for k in PADDLES}
VOL = {"litter": 0.01, "leaves": 0.06, "brush": 0.3, "bulky": 0.2, "bio": 0.12}

# ---- mid-shift prefill: the bucket already holds the earlier part of the day's pass (about 40% full)
for i in range(NX):
    for j in range(NY):
        xc = BX0 + (i + 0.5) * CW
        base = 0.42 if xc > -4.53 else (0.95 if xc > -6.43 else 0.78)
        HF[i][j] = base + 0.1 * math.sin(i * 1.7 + j * 2.3) + random.uniform(0, 0.08)
CUR[0] = C_A
PRE = []
for k in range(170):
    bay = random.choices(["recycle", "organic", "landfill"], [0.25, 0.4, 0.35])[0]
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

# plow sweeps the length of the bucket
for f in range(1, scn.frame_end + 1, 3):
    PLOW_A.location.x = plow_x(f)
    PLOW_A.keyframe_insert("location", index=0, frame=f)
PLOW_A_X0 = -7.3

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
        lx = lerp(LIP, FOOT.x, t)
        ly = lerp(y_i, CCY + random.uniform(-0.3, 0.3) * (h < 0.3), t if y_i > MY0 + SHIFT else min(1, t * 1.6))
        lz = lerp(z_i, FOOT.z + BELT_T / 2 + h / 2, t) + (0.25 * math.sin(t * math.pi) if kind != "bulky" else 0)
        o.location = (truck_x(f) + lx, ly, lz)
        o.keyframe_insert("location", frame=f)
    ly_belt = ly
    # phase 2: ride the belt until the bio gate or the plow
    f = f0 + 12
    s = 0.0
    landed = False
    st = stream_of(o, kind)
    while f <= scn.frame_end:
        p, tilt = belt_point(s)
        if st in DIVERT and s >= SEG[0] + (TOPI.x - DIVERT[st][1]):
            break
        if st == "landfill" and s > SEG[0] and p.x <= plow_x(f):
            break
        if s >= SEG[0] + SEG[1]:
            break
        q = p + Vector((math.sin(tilt), 0, math.cos(tilt))) * (BELT_T / 2 + h / 2)
        o.location = (truck_x(f) + q.x, ly_belt, q.z)
        o.rotation_euler = (r0.x, r0.y + tilt, rz)
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        f += 3
        s += BELT_V * 3 / FPS
    if f <= scn.frame_end and st in DIVERT:
        PADDLE_FIRES[DIVERT[st][0]].append(f)
    if f <= scn.frame_end:
        if bio:
            dxb = DIVERT["bio"][1]
            for t in (0.4, 0.75, 1.0):
                ff = f + int(t * 10)
                o.location = (truck_x(ff) + dxb, lerp(ly_belt, CY0 - 0.4, min(1, t * 1.4)), lerp(TOPI.z + 0.3, 2.9, t * t))
                o.keyframe_insert("location", frame=ff)
            o.scale = sc0
            o.keyframe_insert("scale", frame=f + 9)
            o.scale = (0, 0, 0)
            o.keyframe_insert("scale", frame=f + 10)
        else:
            # phase 3: swept off by its paddle (or the plow for landfill), falls into its bay and stays there
            if st in DIVERT:
                a, b = BAYS[st]
                dx = min(b - 0.2, max(a + 0.2, DIVERT[st][1] + random.uniform(-0.35, 0.35)))
            else:
                dx = plow_x(f)
            ly_land = random.uniform(BY0 + 0.2, BY1 - 0.2)
            zl = deposit(dx, ly_land, VOL[kind]) + h / 2
            o.rotation_euler = (r0.x, r0.y, rz + random.uniform(-1, 1))
            o.keyframe_insert("rotation_euler", frame=f + 4)
            for t in (0.35, 0.7, 1.0):
                ff = f + int(t * 12)
                o.location = (truck_x(ff) + dx, lerp(ly_belt, ly_land, t), lerp(TOPI.z + 0.3, zl, t * t))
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
        for fr, ang in ((f - 6, 0.0), (f + 3, 0.9), (f + 9, 0.9), (f + 18, 0.0)):
            if fr < 1:
                continue
            piv.rotation_euler = (0, 0, ang)
            piv.keyframe_insert("rotation_euler", frame=fr)
BIO_HATCH_A.keyframe_insert("rotation_euler", frame=1)
for f in PADDLE_FIRES["BIO"]:
    for fr, ang in ((f - 8, 0.0), (f, -1.2), (f + 16, -1.2), (f + 28, 0.0)):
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
    json.dump({"pick": pick_log, "lip": LIP, "fps": FPS, "v": V, "x_start": X_START,
               "mouth": [MY0, MY1], "belt": [CY0, CY1], "foot": list(FOOT), "top": list(TOPI),
               "hend_a": HEND_A, "hend_b": HEND_B, "reel_c": list(REEL_C), "mode": MODE, "shift": SHIFT,
               "wing_tip": list(WING_TIP), "pick": [PICK0, PICK1]}, fh, indent=1)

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
