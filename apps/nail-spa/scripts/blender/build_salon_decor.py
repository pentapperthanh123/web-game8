"""Architectural decor + pedicure corner for salon_interior (run inside Blender after build_salon_zones.py).

Blender coordinates (three.js = (x, z, -y)); room inner walls: x = +-4.0, back y = 5.0, glass front y = -4.8.
Re-runnable: every object is rebuilt by name.
- salon_floor: warm oak for the dry zone (lobby, lounge, nail), light terrazzo tiles for the wet / treatment
  zone (wash + spa, back of the room), a rose-gold divider strip between them; the lounge rug is kept.
- wainscoting: slim raised moulding frames on the lower pink wall (Z 0.15 - 0.95) of the left, back and right walls.
- arched_wall_niches: oak arches with a warm LED line, a shelf, a ceramic jar, a candle and an oil bottle
  (behind the waiting sofa and in the spa zone).
- neon_salon_sign: glowing "Nail & Spa" + lotus on an acrylic panel, on the wall behind the reception counter.
- pendant_lamps: four frosted warm pendants (shade bottom Z 2.65) over reception, nail table, wash bed, spa bed.
- decor_plants: fiddle-leaf figs in rattan baskets and a pampas basket in the empty corners.
- pedicure_station: oak + marble plinth with a porcelain foot basin (rose-gold faucet, turquoise water),
  pastel leather armchair, low technician stool and a foot rest; Anchor_/Approach_Pedicure* and colliders.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:/web-game8/apps/nail-spa/scripts/blender"
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import importlib  # noqa: E402

import build_nail_station as NS  # noqa: E402
import fix_salon_scene as FX  # noqa: E402

importlib.reload(NS)
importlib.reload(FX)

WALL_X, BACK_Y, FRONT_Y, CEILING_Z = 4.0, 5.0, -4.8, 3.4
WET_BOUNDARY = {"left_y": 1.65, "right_y": 0.89, "step_x": 0.76}  # wet zone = y above these lines
TILE_M = 0.6
WAINSCOT = {"z0": 0.18, "z1": 0.88, "bar": 0.035, "depth": 0.012, "pitch": 0.95, "gap": 0.13}
# wall spans (wall, u0, u1) left free of tall wall-mounted pieces; the nook mirror sits at x -0.45..0.45
WAINSCOT_SPANS = [("left", -4.70, 3.95), ("back", -3.0, -0.5), ("back", 0.5, 3.92), ("right", -4.70, 4.92)]
NICHES = [("left", -1.58), ("back", -1.42)]
NEON = {"wall": "left", "u": 0.95, "z": 1.78, "w": 0.96, "h": 0.56}
PENDANTS = [(-3.05, 0.75), (2.8, -1.2), (2.0, 2.35), (-2.2, 2.65)]
PENDANT_BOTTOM_Z = 2.65
PLANTS = [("fig", (-3.62, -4.38), 1.25), ("fig", (3.62, 4.62), 1.15), ("pampas", (3.72, 0.55), 0.95)]

PEDI = {
    "seat": (3.45, -3.20, 0.42),     # customer pelvis on the cushion, facing -X
    "basin": (3.24, -3.20),          # sit_nail feet hang 0.13..0.25 m in front of the pelvis
    "basin_r": 0.17, "rim_z": 0.37, "water_z": 0.345,
    "plinth": (2.98, 3.86, -3.55, -2.85, 0.10),
    "stool": (2.80, -3.20, 0.34),    # technician, facing +X towards the feet
}
PEDI_MARKERS = {
    "Anchor_PedicureCustomer": ((3.45, -3.20, 0.42), -90.0),
    "Anchor_PedicureTech": ((2.80, -3.20, 0.34), 90.0),
    "Anchor_PedicureBasin": ((3.24, -3.20, 0.345), 0.0),
    "Approach_PedicureCustomer": ((2.95, -2.45, 0.0), -90.0),
    "Approach_PedicureTech": ((2.30, -3.20, 0.0), 90.0),
}
AUDIT_ONLY = ["facial_steamer", "steamer_nozzle", "wash_basin_porcelain"]
REMOVED = ["reception_sign"]
OBJECTS = ["wainscoting", "arched_wall_niches", "neon_salon_sign", "pendant_lamps", "decor_plants", "pedicure_station"]


def materials():
    m = NS.material
    m("mat_floor_oak", "#D9B99B", 0.45, 0.0)
    m("mat_floor_terrazzo", "#EFECE6", 0.28, 0.0)
    m("mat_floor_grout", "#DDD6CC", 0.4, 0.0)
    m("mat_wainscot", "#FFF7F1", 0.5, 0.0).use_backface_culling = False
    m("mat_niche_back", "#F6E4DF", 0.7, 0.0)
    m("mat_niche_led", "#FFD9A0", 0.4, 0.0, ("#FFC97A", 2.5))
    m("mat_candle_flame", "#FFE2A6", 0.4, 0.0, ("#FFB65C", 4.0))
    m("mat_neon_pink", "#FF8FB8", 0.3, 0.0, ("#FF7FB0", 4.0))
    m("mat_neon_cream", "#FFE6B0", 0.3, 0.0, ("#FFD58A", 3.0))
    m("mat_neon_panel", "#FBF1F2", 0.15, 0.0)
    m("mat_pendant_glass", "#FFF2DE", 0.45, 0.0, ("#FFD49A", 1.6))
    m("mat_pendant_cord", "#3A3236", 0.6, 0.0)
    m("mat_fig_leaf", "#5E8F55", 0.55, 0.0).use_backface_culling = False
    m("mat_fig_trunk", "#7A5A44", 0.8, 0.0)
    m("mat_rattan", "#C9A06A", 0.8, 0.0)
    m("mat_pampas", "#F1E3CC", 0.9, 0.0)
    m("mat_ped_marble", "#F3F0EB", 0.25, 0.0)
    m("mat_ped_porcelain", "#FBFBFA", 0.15, 0.0)
    m("mat_ped_water", "#8FD9D0", 0.05, 0.0, ("#7FD3C8", 0.25))
    m("mat_ped_leather", "#F3D3DB", 0.45, 0.0)
    m("mat_ceramic_jar", "#E9D8CF", 0.3, 0.0)


def wall_matrix(wall, u):
    """Wall-local frame: x = along the wall, y = out of the wall into the room, z = up."""
    if wall == "left":
        return Matrix.Translation((-WALL_X, u, 0)) @ Matrix.Rotation(math.radians(-90), 4, "Z")
    if wall == "right":
        return Matrix.Translation((WALL_X, u, 0)) @ Matrix.Rotation(math.radians(90), 4, "Z")
    return Matrix.Translation((u, BACK_Y, 0)) @ Matrix.Rotation(math.radians(180), 4, "Z")


def rod_open(b, p0, p1, r, mat, segments=6):
    """Rod without end caps (for chained segments whose ends are hidden)."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return b.cyl(r, r, d.length, (p0 + p1) / 2, mat, segments, rot, caps=False)


def frame_ring(b, width, z0, z1, bar, depth, mat):
    """Rectangular moulding frame in wall-local space: front face + outer and inner sides (24 tris)."""
    xo, xi = width / 2, width / 2 - bar
    zo0, zo1, zi0, zi1 = z0, z1, z0 + bar, z1 - bar
    outer = [(-xo, zo0), (xo, zo0), (xo, zo1), (-xo, zo1)]
    inner = [(-xi, zi0), (xi, zi0), (xi, zi1), (-xi, zi1)]
    of = [b.bm.verts.new((x, depth, z)) for x, z in outer]
    inf = [b.bm.verts.new((x, depth, z)) for x, z in inner]
    ow = [b.bm.verts.new((x, 0.0, z)) for x, z in outer]
    iw = [b.bm.verts.new((x, 0.0, z)) for x, z in inner]
    idx = b._slot(mat)
    quads = []
    for i in range(4):
        j = (i + 1) % 4
        quads.append((of[i], of[j], inf[j], inf[i]))      # front
        quads.append((ow[i], ow[j], of[j], of[i]))        # outer side
        quads.append((inf[i], inf[j], iw[j], iw[i]))      # inner side
    for q in quads:
        f = b.bm.faces.new(q)
        f.material_index = idx
        f.smooth = False


def strip_old_pendants():
    """Drops the three ceiling pendants baked into salon_wall_decor (replaced by pendant_lamps)."""
    obj = bpy.data.objects["salon_wall_decor"]
    names = [m.name if m else "" for m in obj.data.materials]
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    pool, doomed = set(bm.faces), []
    while pool:
        seed = pool.pop()
        stack, group = [seed], [seed]
        while stack:
            f = stack.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g in pool:
                        pool.remove(g)
                        stack.append(g)
                        group.append(g)
        zmin = min(v.co.z for f in group for v in f.verts)
        if zmin > 2.4 and names[group[0].material_index] in ("mat_rose_gold", "mat_led_warm", "mat_cream_velvet"):
            doomed.extend(group)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    return len(doomed)


class Placed:
    """Builds a group in a local frame, then moves just its vertices into place."""

    def __init__(self, b, matrix):
        self.b, self.matrix = b, matrix

    def __enter__(self):
        self.before = set(self.b.bm.verts)
        return self.b

    def __exit__(self, *exc):
        new = [v for v in self.b.bm.verts if v not in self.before]
        bmesh.ops.transform(self.b.bm, matrix=self.matrix, verts=new)


# ---------------------------------------------------------------- floor
def build_floor():
    wb = WET_BOUNDARY
    b = NS.Builder("salon_floor")
    lx, ry, sx = wb["left_y"], wb["right_y"], wb["step_x"]
    dry = [(-WALL_X, -BACK_Y), (WALL_X, -BACK_Y), (WALL_X, ry), (sx, ry), (sx, lx), (-WALL_X, lx)]
    wet = [(-WALL_X, lx), (sx, lx), (sx, ry), (WALL_X, ry), (WALL_X, BACK_Y), (-WALL_X, BACK_Y)]
    b.slab(dry, -0.04, 0.0, "mat_floor_oak")
    b.slab(wet, -0.04, 0.0, "mat_floor_terrazzo")
    # tile joints of the terrazzo zone
    g, z = 0.008, 0.0015
    y = ry + TILE_M
    while y < BACK_Y - 0.05:
        x0 = -WALL_X if y > lx else sx
        b.box((WALL_X - x0, g, 0.002), ((x0 + WALL_X) / 2, y, z), "mat_floor_grout", smooth=False)
        y += TILE_M
    x = -WALL_X + TILE_M
    while x < WALL_X - 0.05:
        y0 = lx if x < sx else ry
        b.box((g, BACK_Y - y0, 0.002), (x, (y0 + BACK_Y) / 2, z), "mat_floor_grout", smooth=False)
        x += TILE_M
    # rose-gold divider strip along the dry / wet border
    s, h = 0.03, 0.004
    b.box((sx + WALL_X, s, h), ((sx - WALL_X) / 2, lx, h / 2), "mat_ms_rg", smooth=False)
    b.box((s, lx - ry + s, h), (sx, (lx + ry) / 2, h / 2), "mat_ms_rg", smooth=False)
    b.box((WALL_X - sx, s, h), ((sx + WALL_X) / 2, ry, h / 2), "mat_ms_rg", smooth=False)
    # lounge rug (kept from the original floor)
    b.cyl(1.25, 1.25, 0.01, (-2.5, -0.95, 0.005), "mat_rug_pastel", 20)
    return b.finish()


# ---------------------------------------------------------------- walls
def build_wainscoting():
    w = WAINSCOT
    b = NS.Builder("wainscoting")
    count = 0
    for wall, u0, u1 in WAINSCOT_SPANS:
        n = max(1, int((u1 - u0 + w["gap"]) // w["pitch"]))
        width = (u1 - u0 - (n - 1) * w["gap"]) / n
        for i in range(n):
            c = u0 + width / 2 + i * (width + w["gap"])
            with Placed(b, wall_matrix(wall, c)):
                frame_ring(b, width, w["z0"], w["z1"], w["bar"], w["depth"], "mat_wainscot")
            count += 1
    obj = b.finish()
    obj["frames"] = count
    return obj


def arch_points(half_w, z_spring, steps):
    return [(half_w * math.cos(math.pi * k / steps), z_spring + half_w * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def build_niches():
    b = NS.Builder("arched_wall_niches")
    half_w, z0, z_spring, depth = 0.25, 0.98, 1.83, 0.12
    for wall, u in NICHES:
        with Placed(b, wall_matrix(wall, u)):
            # back panel (arch outline), drawn in X/Z just off the wall
            pts = [(half_w, z0)] + arch_points(half_w, z_spring, 6) + [(-half_w, z0)]
            face = b.bm.faces.new([b.bm.verts.new((x, 0.006, z)) for x, z in pts])
            face.material_index = b._slot("mat_niche_back")
            # oak arch frame + side posts + sill, warm LED line inside the arch
            arc = arch_points(half_w + 0.02, z_spring, 6)
            for (x0, zz0), (x1, zz1) in zip(arc, arc[1:]):
                rod_open(b, (x0, depth / 2, zz0), (x1, depth / 2, zz1), 0.026, "mat_rc_oak", 6)
            for sx in (-1, 1):
                b.box((0.05, depth, z_spring - z0), (sx * (half_w + 0.02), depth / 2, (z0 + z_spring) / 2), "mat_rc_oak", smooth=False)
            b.box((2 * half_w + 0.1, depth + 0.02, 0.04), (0, depth / 2 + 0.01, z0 - 0.02), "mat_rc_oak", smooth=False)
            led = [(half_w - 0.025, z0 + 0.05)] + arch_points(half_w - 0.025, z_spring, 6) + [(-(half_w - 0.025), z0 + 0.05)]
            for (x0, zz0), (x1, zz1) in zip(led, led[1:]):
                rod_open(b, (x0, 0.02, zz0), (x1, 0.02, zz1), 0.008, "mat_niche_led", 4)
            shelf_z = z0 + 0.42
            b.box((2 * half_w - 0.02, depth - 0.02, 0.025), (0, depth / 2, shelf_z), "mat_rc_oak", smooth=False)
            # objects: ceramic jar + candle on the sill, oil bottle on the shelf
            b.cyl(0.055, 0.04, 0.16, (-0.1, 0.06, z0 + 0.08), "mat_ceramic_jar", 10)
            b.cyl(0.035, 0.035, 0.07, (0.1, 0.06, z0 + 0.035), "mat_wainscot", 8)
            b.sphere(0.012, (0.1, 0.06, z0 + 0.085), "mat_candle_flame", scale=(1, 1, 1.6), u=6, v=4)
            b.cyl(0.03, 0.03, 0.09, (0.04, 0.06, shelf_z + 0.058), "mat_serum_amber", 8)
            b.cyl(0.01, 0.01, 0.04, (0.04, 0.06, shelf_z + 0.12), "mat_ms_rg", 6)
            b.cyl(0.04, 0.03, 0.1, (-0.11, 0.06, shelf_z + 0.063), "mat_pot_ceramic", 8)
    return b.finish()


def text_mesh(body, size):
    """Flat extruded text as (verts, faces) in the X/Y plane, centred, facing +Z."""
    cu = bpy.data.curves.new("_neon_text", "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = 0.002  # a closed shell keeps the normals outward after recalc
    cu.resolution_u = 2
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    obj = bpy.data.objects.new("_neon_text", cu)
    bpy.context.scene.collection.objects.link(obj)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    verts = [v.co.copy() for v in me.vertices]
    faces = [list(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    return verts, faces


def add_mesh(b, verts, faces, mat, matrix):
    bv = [b.bm.verts.new(matrix @ v) for v in verts]
    idx = b._slot(mat)
    for f in faces:
        try:
            face = b.bm.faces.new([bv[i] for i in f])
        except ValueError:
            continue
        face.material_index = idx
        face.smooth = False


def build_neon():
    n = NEON
    b = NS.Builder("neon_salon_sign")
    upright = Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
    with Placed(b, wall_matrix(n["wall"], n["u"])):
        b.box((n["w"], 0.012, n["h"]), (0, 0.04, n["z"]), "mat_neon_panel", smooth=False)
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.cyl(0.012, 0.012, 0.034, (sx * (n["w"] / 2 - 0.05), 0.017, n["z"] + sz * (n["h"] / 2 - 0.05)), "mat_ms_rg", 6, rot=NS.rot_x(90))
        verts, faces = text_mesh("Nail & Spa", 0.15)
        add_mesh(b, verts, faces, "mat_neon_pink", Matrix.Translation((0, 0.049, n["z"] - 0.1)) @ upright)
        # minimal lotus: five glowing petals fanned above the text
        for k in range(5):
            a = math.radians(-50 + 25 * k)
            length = 0.075 if k == 2 else 0.06
            c = Vector((math.sin(a) * length * 0.75, 0.05, n["z"] + 0.09 + math.cos(a) * length * 0.75))
            before = set(b.bm.verts)
            b.sphere(1.0, (0, 0, 0), "mat_neon_cream", scale=(0.018, 0.006, length * 0.62), u=6, v=4)
            new = [v for v in b.bm.verts if v not in before]
            bmesh.ops.transform(b.bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(a, 4, "Y"), verts=new)
        b.box((0.16, 0.006, 0.008), (0, 0.05, n["z"] + 0.05), "mat_neon_cream", smooth=False)
    return b.finish()


def build_pendants():
    b = NS.Builder("pendant_lamps")
    top = PENDANT_BOTTOM_Z + 0.26
    for x, y in PENDANTS:
        b.cyl(0.06, 0.06, 0.02, (x, y, CEILING_Z - 0.01), "mat_ms_rg", 8, caps=False)
        rod_open(b, (x, y, CEILING_Z), (x, y, top + 0.03), 0.004, "mat_pendant_cord", 3)
        b.cyl(0.03, 0.025, 0.04, (x, y, top + 0.01), "mat_ms_rg", 6, caps=False)
        b.cyl(0.19, 0.07, 0.24, (x, y, PENDANT_BOTTOM_Z + 0.12), "mat_pendant_glass", 12)
        b.cyl(0.195, 0.195, 0.012, (x, y, PENDANT_BOTTOM_Z + 0.006), "mat_ms_rg", 12, caps=False)
    return b.finish()


# ---------------------------------------------------------------- plants
def rattan_basket(b, x, y, r, h):
    b.cyl(r * 0.85, r, h, (x, y, h / 2), "mat_rattan", 12, caps=False)
    for k in range(2):
        rr = r * (0.9 + 0.08 * k) + 0.004
        b.cyl(rr, rr, 0.03, (x, y, h * (0.35 + 0.4 * k)), "mat_ms_leather", 12, caps=False)
    b.cyl(r * 0.97, r * 0.97, 0.02, (x, y, h - 0.02), "mat_fig_trunk", 12)


def leaf(b, base, direction, size, mat):
    """Round fiddle-leaf: a bent diamond (4 tris), double sided."""
    d = Vector(direction).normalized()
    side = d.cross(Vector((0, 0, 1)))
    if side.length < 1e-3:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(d).normalized()
    p0 = Vector(base)
    tip = p0 + d * size
    mid = p0 + d * size * 0.5 + up * size * 0.08
    l, r = mid + side * size * 0.32, mid - side * size * 0.32
    vs = [b.bm.verts.new(v) for v in (p0, l, tip, r, mid + up * size * 0.03)]
    idx = b._slot(mat)
    for tri in ((0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)):
        f = b.bm.faces.new([vs[i] for i in tri])
        f.material_index = idx
        f.smooth = True


def build_plants():
    b = NS.Builder("decor_plants")
    for kind, (x, y), height in PLANTS:
        rattan_basket(b, x, y, 0.2 if kind == "fig" else 0.16, 0.32 if kind == "fig" else 0.26)
        if kind == "fig":
            b.cyl(0.018, 0.012, height - 0.4, (x + 0.01, y, 0.3 + (height - 0.4) / 2), "mat_fig_trunk", 5, caps=False)
            for k in range(14):
                a = k * 2.4
                z = 0.62 + (height - 0.62) * (k / 13)
                base = (x + 0.01 + 0.02 * math.cos(a), y + 0.02 * math.sin(a), z)
                direction = (math.cos(a), math.sin(a), 0.35 + 0.25 * (k / 13))
                leaf(b, base, direction, 0.21 - 0.05 * (k / 13), "mat_fig_leaf")
        else:
            for k in range(6):
                a = k * 1.05
                tilt = 0.16 + 0.04 * (k % 3)
                top = (x + tilt * math.cos(a), y + tilt * math.sin(a), height - 0.05 * (k % 2))
                rod_open(b, (x, y, 0.24), top, 0.004, "mat_fig_trunk", 3)
                b.sphere(1.0, top, "mat_pampas", scale=(0.035, 0.035, 0.11), u=5, v=4)
    return b.finish()


# ---------------------------------------------------------------- pedicure
def build_pedicure():
    p = PEDI
    b = NS.Builder("pedicure_station")
    x0, x1, y0, y1, ph = p["plinth"]
    cy = (y0 + y1) / 2
    # oak plinth with a marble top
    b.box((x1 - x0, y1 - y0, ph - 0.025), ((x0 + x1) / 2, cy, (ph - 0.025) / 2), "mat_rc_oak", smooth=False)
    b.box((x1 - x0 + 0.02, y1 - y0 + 0.02, 0.025), ((x0 + x1) / 2, cy, ph - 0.0125), "mat_ped_marble", smooth=False)
    b.box((x1 - x0 - 0.06, 0.012, 0.004), ((x0 + x1) / 2, y0 - 0.006, ph - 0.03), "mat_ms_rg", smooth=False)
    # porcelain foot basin standing on the plinth, turquoise water, rose-gold rim and faucet
    bx, by = p["basin"]
    r, rim, water = p["basin_r"], p["rim_z"], p["water_z"]
    b.cyl(r * 0.82, r + 0.02, rim - ph, (bx, by, (ph + rim) / 2), "mat_ped_porcelain", 16, caps=False)
    b.torus(r + 0.01, 0.014, (bx, by, rim), "mat_ped_porcelain", seg_major=16, seg_minor=4)
    b.cyl(r + 0.026, r + 0.026, 0.008, (bx, by, rim - 0.016), "mat_ms_rg", 16, caps=False)
    b.cyl(r - 0.002, r - 0.002, 0.006, (bx, by, water - 0.003), "mat_ped_water", 16)
    fx, fy = bx + 0.02, by + r + 0.07
    pts = [(fx, fy, ph), (fx, fy, rim + 0.16), (fx, fy - 0.05, rim + 0.2), (fx, fy - 0.11, rim + 0.17), (fx, fy - 0.13, rim + 0.11)]
    for a, c in zip(pts, pts[1:]):
        rod_open(b, a, c, 0.011, "mat_ms_rg", 6)
    b.cyl(0.03, 0.03, 0.02, (fx, fy, ph + 0.01), "mat_ms_rg", 10)
    b.rod((fx + 0.03, fy, rim + 0.05), (fx + 0.07, fy, rim + 0.07), 0.006, "mat_ms_rg", 6)
    # pastel leather armchair, facing -X towards the basin
    sx, sy, sz = p["seat"]
    seat_x0, seat_x1 = sx - 0.14, sx + 0.17
    b.cyl(0.11, 0.14, 0.06, (sx + 0.02, sy, ph + 0.03), "mat_ms_rg", 14)
    b.cyl(0.04, 0.04, sz - ph - 0.12, (sx + 0.02, sy, ph + 0.06 + (sz - ph - 0.12) / 2), "mat_ms_rg", 8)
    b.box((seat_x1 - seat_x0 + 0.06, 0.5, 0.08), ((seat_x0 + seat_x1) / 2 + 0.03, sy, sz - 0.1), "mat_ped_leather", bevel=0.025)
    b.box((seat_x1 - seat_x0, 0.44, 0.06), ((seat_x0 + seat_x1) / 2, sy, sz - 0.03), "mat_ms_leather", bevel=0.025, segments=2)
    back = Matrix.Translation((seat_x1 + 0.04, sy, sz + 0.3)) @ NS.rot_y(-12)
    before = set(b.bm.verts)
    b.box((0.1, 0.52, 0.66), (0, 0, 0), "mat_ped_leather", bevel=0.04, segments=2)
    b.box((0.04, 0.4, 0.5), (-0.06, 0, 0.02), "mat_ms_leather", bevel=0.018)
    new = [v for v in b.bm.verts if v not in before]
    bmesh.ops.transform(b.bm, matrix=back, verts=new)
    for side in (-1, 1):
        b.box((seat_x1 - seat_x0 + 0.08, 0.08, 0.2), ((seat_x0 + seat_x1) / 2 + 0.03, sy + side * 0.27, sz + 0.02), "mat_ped_leather", bevel=0.03)
    # foot rest beside the basin
    b.box((0.16, 0.12, 0.08), (bx - 0.05, y0 + 0.09, ph + 0.04), "mat_ms_rg", smooth=False)
    b.box((0.18, 0.13, 0.05), (bx - 0.05, y0 + 0.09, ph + 0.105), "mat_ped_leather", bevel=0.015)
    # low technician stool on the floor
    tx, ty, tz = p["stool"]
    b.cyl(0.14, 0.14, 0.06, (tx, ty, tz - 0.03), "mat_ms_leather", 14)
    b.cyl(0.145, 0.145, 0.02, (tx, ty, tz - 0.045), "mat_ped_leather", 14, caps=False)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        rod_open(b, (tx + 0.09 * math.cos(a), ty + 0.09 * math.sin(a), tz - 0.06), (tx + 0.12 * math.cos(a), ty + 0.12 * math.sin(a), 0.0), 0.012, "mat_rc_oak", 4)
    # towel roll + nail-polish tray on the plinth corner
    b.cyl(0.035, 0.035, 0.14, (x0 + 0.1, y1 - 0.08, ph + 0.035), "mat_wainscot", 8, rot=NS.rot_y(90))
    b.box((0.16, 0.1, 0.015), (x0 + 0.1, y1 - 0.2, ph + 0.0075), "mat_ms_rg", smooth=False)
    for k in range(3):
        b.cyl(0.013, 0.013, 0.045, (x0 + 0.05 + 0.05 * k, y1 - 0.2, ph + 0.037), ("mat_ms_b_rose", "mat_ms_b_mint", "mat_ms_b_coral")[k], 6)
    return b.finish()


# ---------------------------------------------------------------- markers, colliders, budget
def place_markers():
    scene = bpy.data.scenes["Scene"]
    for name, ((x, y, z), rot) in PEDI_MARKERS.items():
        e = bpy.data.objects.get(name)
        if e is None:
            e = bpy.data.objects.new(name, None)
            e.empty_display_type = "PLAIN_AXES"
            e.empty_display_size = 0.2
            scene.collection.objects.link(e)
        e.rotation_mode = "XYZ"
        e.location = (x, y, z)
        e.rotation_euler = (0.0, 0.0, math.radians(rot))


def colliders():
    out = {}
    x0, x1, y0, y1, _ = PEDI["plinth"]
    boxes = {
        "Pedicure": ((x0, y0, 0.0), (WALL_X, y1, 1.1)),
        "pedicure_stool": ((PEDI["stool"][0] - 0.14, PEDI["stool"][1] - 0.14, 0.0), (PEDI["stool"][0] + 0.14, PEDI["stool"][1] + 0.14, 0.34)),
    }
    for kind, (x, y), _ in PLANTS:
        r = 0.2 if kind == "fig" else 0.16
        boxes[f"plant_{kind}_{x:+.1f}_{y:+.1f}".replace(".", "_")] = ((x - r, y - r, 0.0), (x + r, y + r, 1.0))
    for name, (mn, mx) in boxes.items():
        FX.collider_box(name, Vector(mn), Vector(mx))
        out[name] = [round(v, 3) for v in (*mn, *mx)]
    return out


def tidy():
    coll = bpy.data.collections.get("_audit_props") or bpy.data.collections.new("_audit_props")
    scene = bpy.data.scenes["Scene"]
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    for name in AUDIT_ONLY:
        obj = bpy.data.objects.get(name)
        if obj is not None and coll not in obj.users_collection:
            coll.objects.link(obj)
            for c in list(obj.users_collection):
                if c != coll:
                    c.objects.unlink(obj)
    strip_old_pendants()
    for name in REMOVED:
        obj = bpy.data.objects.get(name)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)
        col = bpy.data.objects.get(f"Collider_Auto_{name}")
        if col is not None:
            bpy.data.objects.remove(col, do_unlink=True)


def tri_report():
    scene = bpy.data.scenes["Scene"]
    per = {}
    for obj in scene.collection.objects:
        if obj.type == "MESH":
            per[obj.name] = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    visible = sum(v for k, v in per.items() if not k.startswith("Collider_"))
    return visible, sum(per.values()), dict(sorted(((k, v) for k, v in per.items() if not k.startswith("Collider_")), key=lambda kv: -kv[1])[:14])


def build_all():
    bpy.context.window.scene = bpy.data.scenes["Scene"]
    NS.prepare_materials()
    materials()
    tidy()
    built = [build_floor(), build_wainscoting(), build_niches(), build_neon(), build_pendants(), build_plants(), build_pedicure()]
    place_markers()
    report = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in built}
    report["wainscot_frames"] = bpy.data.objects["wainscoting"]["frames"]
    report["colliders"] = colliders()
    visible, with_colliders, top = tri_report()
    report.update({"visible_tris": visible, "tris_with_colliders": with_colliders, "top": top})
    print("DECOR_JSON", report)
    return report


if __name__ == "__main__":
    build_all()
