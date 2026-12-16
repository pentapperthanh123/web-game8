"""Adds the reception / changing-nook zones and the door path markers to salon_interior (run inside Blender).

Blender coordinates (three.js = (x, z, -y)). Re-runnable: every object is rebuilt by name.
- reception_counter: curved oak-slat counter with a white stone top, POS tablet, vase and menu board,
  on the left wall between the waiting sofa and the spa zone (front faces the room, the receptionist stands
  between it and the wall under the neon sign); monstera_plant moved into the corner beside it.
- changing_nook: curved rose-gold curtain rod on the back wall with tied-back pastel voile curtains;
  the back-wall shelves move right to make room.
- door_glass_panel origin moved onto its hinge edge; Spawn_Outside / Approach_Door_* / Approach_Reception /
  Anchor_ChangingRoom / Approach_ChangingRoom / Anchor_Reception empties.
- wall_polish_rack rebuilt (Z 1.02 - 2.05); Collider_Auto_* for the new and moved furniture.
- hidden web duplicates (blanket drapes, halo ring, water surface) move to the non-exported _audit_props collection.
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

BACK_WALL_Y = 4.98
DOOR_HINGE = Vector((-1.72, -4.815, 0.0))
DOOR_LINE_X = -1.2

# built around the local origin with the curved front towards -Y, then turned to face +X (the room)
COUNTER = {"cx": 0.0, "cy": 0.0, "w": 0.90, "d": 0.45, "h": 0.92, "bulge": 0.06, "world": (-3.075, 0.75), "rot_deg": 90.0}
# corner between the wall, the sofa and the counter's south end; the north end stays open for the receptionist
MONSTERA = {"cx": -3.77, "cy": 0.18, "width": 0.42, "height": 0.95}
NOOK = {"cx": 0.0, "half_w": 0.375, "depth": 0.75, "rod_z": 2.05, "tie_deg": 40.0, "tie_z": 0.95}
SHELF_SHIFT_X = 0.93  # back-wall shelf + its decor move right, out of the nook

MARKERS = {
    "Spawn_Outside": (DOOR_LINE_X, -5.95),
    "Approach_Door_Outside": (DOOR_LINE_X, -5.30),
    "Approach_Door_Inside": (DOOR_LINE_X, -4.20),
    "Approach_Reception": (-2.42, 0.75),
    "Waypoint_Reception": (-2.42, 0.75),
    "Anchor_Reception": (-3.62, 0.80),
    "Approach_ReceptionStaff": (-3.55, 1.66),
    "Anchor_ChangingRoom": (NOOK["cx"], 4.60),
    "Approach_ChangingRoom": (NOOK["cx"], 3.85),
}
AUDIT_ONLY = ["spa_blanket_drape", "wash_blanket_drape", "water_halo_ring", "water_surface"]


def materials():
    m = NS.material
    m("mat_rc_oak", "#D9B48C", 0.55, 0.0)
    m("mat_rc_stone", "#F4F1EC", 0.3, 0.0)
    m("mat_rc_screen", "#2D2B36", 0.2, 0.0, ("#9FB8FF", 0.35))
    m("mat_rc_vase", "#F2E6E9", 0.2, 0.0)
    m("mat_rc_flower", "#F5AFC4", 0.6, 0.0)
    m("mat_rc_flower_w", "#FFF6F0", 0.6, 0.0)
    m("mat_rc_leaf", "#8DB58A", 0.6, 0.0)
    m("mat_rc_board", "#FBF4EE", 0.8, 0.0)
    m("mat_rc_ink", "#C98B95", 0.7, 0.0)
    voile = m("mat_nook_voile", "#F2B8CB", 0.85, 0.0)
    voile.use_backface_culling = False
    m("mat_nook_rug", "#F3E3EA", 0.95, 0.0)
    m("mat_nook_mirror", "#DCE7EE", 0.05, 0.9)


# ---------------------------------------------------------------- reception
def counter_front_y(x_local):
    """Front face of the counter (towards -y), bulging out at the centre."""
    c = COUNTER
    t = x_local / (c["w"] / 2)
    return -c["d"] / 2 - c["bulge"] * (1 - t * t)


def build_counter():
    c = COUNTER
    b = NS.Builder("reception_counter")
    cx, cy, w, d, h = c["cx"], c["cy"], c["w"], c["d"], c["h"]
    top_t = 0.04
    body_h = h - top_t
    # carcass with a curved front just behind the slats, and a recessed rose-gold toe kick
    steps = 14
    inner = [(cx - w / 2 + 0.02 + k * (w - 0.04) / steps, cy + counter_front_y(-w / 2 + 0.02 + k * (w - 0.04) / steps) + 0.03)
             for k in range(steps + 1)]
    b.slab(inner + [(cx + w / 2 - 0.02, cy + d / 2), (cx - w / 2 + 0.02, cy + d / 2)], 0.06, body_h, "mat_rc_oak")
    b.box((w - 0.1, d - 0.12, 0.06), (cx, cy + 0.03, 0.03), "mat_ms_rg")
    # curved slatted front
    n = 17
    for i in range(n):
        xl = -w / 2 + 0.03 + i * (w - 0.06) / (n - 1)
        yf = counter_front_y(xl) + 0.018
        ang = math.atan(2 * c["bulge"] * xl / (w / 2) ** 2)
        b.box((0.036, 0.03, body_h - 0.02), (cx + xl, cy + yf, 0.02 + (body_h - 0.02) / 2), "mat_rc_oak", rot_z=ang)
    # stone top following the curved front
    front = [(cx + (-w / 2 - 0.01) + k * (w + 0.02) / steps, cy + counter_front_y(-w / 2 + k * w / steps) - 0.02) for k in range(steps + 1)]
    outline = front + [(cx + w / 2 + 0.01, cy + d / 2 + 0.01), (cx - w / 2 - 0.01, cy + d / 2 + 0.01)]
    b.slab(outline, body_h, h, "mat_rc_stone", chamfer=0.006)
    # POS tablet on a rose-gold stand (screen faces the guest)
    tx, ty = cx + 0.28, cy - 0.02
    b.cyl(0.05, 0.05, 0.008, (tx, ty, h + 0.004), "mat_ms_rg", 12)
    b.rod((tx, ty, h + 0.008), (tx, ty + 0.03, h + 0.11), 0.008, "mat_ms_rg", 6)
    before = set(b.bm.verts)
    b.box((0.24, 0.012, 0.17), (0, 0, 0), "mat_ms_rg")
    b.box((0.22, 0.004, 0.15), (0, -0.007, 0), "mat_rc_screen")
    moved = [v for v in b.bm.verts if v not in before]
    bmesh.ops.transform(b.bm, matrix=Matrix.Translation((tx, ty + 0.03, h + 0.15)) @ NS.rot_x(-20), verts=moved)
    # vase with fresh flowers
    vx, vy = cx - 0.36, cy + 0.06
    b.cyl(0.045, 0.06, 0.16, (vx, vy, h + 0.08), "mat_rc_vase", 12)
    b.cyl(0.06, 0.03, 0.05, (vx, vy, h + 0.185), "mat_rc_vase", 12)
    for k in range(5):
        a = k * 2 * math.pi / 5
        r = 0.05 if k % 2 else 0.035
        top = (vx + r * math.cos(a), vy + r * math.sin(a), h + 0.31 + 0.03 * math.sin(k * 1.7))
        b.rod((vx, vy, h + 0.2), top, 0.003, "mat_rc_leaf", 4)
        b.sphere(0.03, top, "mat_rc_flower" if k % 3 else "mat_rc_flower_w", u=6, v=4)
    for k in range(3):
        a = k * 2.1 + 0.4
        b.sphere(0.035, (vx + 0.06 * math.cos(a), vy + 0.06 * math.sin(a), h + 0.25), "mat_rc_leaf", scale=(1.6, 0.6, 0.3), u=6, v=4)
    # small A-frame menu board facing the guest
    mx, my = cx - 0.05, cy - 0.08
    board = NS.rot_x(-12)
    before = set(b.bm.verts)
    b.box((0.2, 0.012, 0.26), (0, 0, 0.13), "mat_rc_board", bevel=0.003)
    b.box((0.22, 0.016, 0.012), (0, 0, 0.262), "mat_rc_oak")
    for k in range(4):
        b.box((0.13 - k * 0.02, 0.003, 0.012), (0, -0.008, 0.2 - k * 0.045), "mat_rc_ink")
    new = [v for v in b.bm.verts if v not in before]
    bmesh.ops.transform(b.bm, matrix=Matrix.Translation((mx, my, h)) @ board, verts=new)
    b.rod((mx, my + 0.05, h + 0.235), (mx, my + 0.13, h), 0.005, "mat_rc_oak", 4)
    place = Matrix.Translation((*c["world"], 0.0)) @ Matrix.Rotation(math.radians(c["rot_deg"]), 4, "Z")
    bmesh.ops.transform(b.bm, matrix=place, verts=list(b.bm.verts))
    return b.finish()


def move_monstera():
    """Fits the plant into the target footprint / height (idempotent: it always fits the current bounds)."""
    obj = bpy.data.objects["monstera_plant"]
    mn, mx = bbox(obj)
    pivot = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    sxy = MONSTERA["width"] / max(mx.x - mn.x, mx.y - mn.y)
    sz = MONSTERA["height"] / (mx.z - mn.z)
    target = Vector((MONSTERA["cx"], MONSTERA["cy"], 0.0))
    m = Matrix.Translation(target) @ Matrix.Diagonal((sxy, sxy, sz, 1.0)) @ Matrix.Translation(-pivot) @ obj.matrix_world
    obj.data.transform(m)
    obj.matrix_world = Matrix.Identity(4)
    obj.data.update()
    mn, mx = bbox(obj)
    return [round(v, 3) for v in (*mn, *mx)]


# ---------------------------------------------------------------- changing nook
def nook_point(theta):
    """Rod path: half ellipse from the wall (theta 0 / pi) to the front (theta pi/2)."""
    n = NOOK
    return Vector((n["cx"] + n["half_w"] * math.cos(theta), BACK_WALL_Y - n["depth"] * math.sin(theta), 0.0))


def curtain(b, t0, t1, tie_t):
    """Gathered voile panel hanging from the rod between t0..t1 (radians), pinched at tie_t at the tie height."""
    n = NOOK
    cols, levels = 9, [0.03, 0.45, n["tie_z"], 1.45, n["rod_z"] - 0.03]
    tie = nook_point(tie_t)
    grid = []
    for li, z in enumerate(levels):
        row = []
        pinch = {0: 0.35, 1: 0.6, 2: 0.85, 3: 0.45, 4: 0.0}[li]
        for ci in range(cols):
            t = t0 + (t1 - t0) * ci / (cols - 1)
            p = nook_point(t)
            p = p.lerp(Vector((tie.x, tie.y, 0)), pinch)
            wave = 0.04 * (1 - pinch * 0.7) * (1 if ci % 2 else -1)
            normal = Vector((math.cos(t), -math.sin(t) * n["depth"] / n["half_w"], 0)).normalized()
            p = p + normal * wave
            row.append(b.bm.verts.new((p.x, p.y, z)))
        grid.append(row)
    idx = b._slot("mat_nook_voile")
    for li in range(len(levels) - 1):
        for ci in range(cols - 1):
            f = b.bm.faces.new((grid[li][ci], grid[li][ci + 1], grid[li + 1][ci + 1], grid[li + 1][ci]))
            f.material_index = idx
            f.smooth = True


def build_nook():
    n = NOOK
    b = NS.Builder("changing_nook")
    steps = 10
    pts = [nook_point(math.pi * k / steps) for k in range(steps + 1)]
    for k in range(steps):
        b.rod((pts[k].x, pts[k].y + (0.0 if k else -0.02), n["rod_z"]), (pts[k + 1].x, pts[k + 1].y - (0.02 if k == steps - 1 else 0.0), n["rod_z"]), 0.012, "mat_ms_rg", 6)
    for p in (pts[0], pts[-1]):
        b.cyl(0.03, 0.03, 0.012, (p.x, BACK_WALL_Y - 0.006, n["rod_z"]), "mat_ms_rg", 10, rot=NS.rot_x(90))
    tie = math.radians(n["tie_deg"])
    curtain(b, 0.02, tie + math.radians(15), tie)
    curtain(b, math.pi - tie - math.radians(15), math.pi - 0.02, math.pi - tie)
    for t in (tie, math.pi - tie):
        p = nook_point(t)
        b.torus(0.05, 0.009, (p.x, p.y, n["tie_z"]), "mat_ms_rg", seg_major=10, seg_minor=4)
        b.sphere(0.022, (p.x, p.y - 0.04, n["tie_z"] - 0.02), "mat_rc_flower", u=6, v=4)
    # inside: round rug, full-length mirror with rose-gold frame, wall hook with a robe hanger
    b.cyl(0.33, 0.33, 0.01, (n["cx"], BACK_WALL_Y - 0.36, 0.005), "mat_nook_rug", 16)
    b.box((0.44, 0.02, 1.36), (n["cx"], BACK_WALL_Y - 0.012, 0.98), "mat_ms_rg", bevel=0.008)
    b.box((0.38, 0.006, 1.3), (n["cx"], BACK_WALL_Y - 0.025, 0.98), "mat_nook_mirror")
    hx = n["cx"] + 0.28
    b.box((0.06, 0.02, 0.02), (hx, BACK_WALL_Y - 0.01, 1.72), "mat_ms_rg")
    b.rod((hx, BACK_WALL_Y - 0.02, 1.72), (hx, BACK_WALL_Y - 0.08, 1.76), 0.006, "mat_ms_rg", 6)
    return b.finish()


def shift_back_shelves():
    obj = bpy.data.objects["salon_wall_decor"]
    if obj.get("shelves_shifted"):
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    picked = [v for v in bm.verts if v.co.y > 4.75 and -0.5 < v.co.x < 0.5 and 1.55 < v.co.z < 2.45]
    bmesh.ops.translate(bm, vec=(SHELF_SHIFT_X, 0, 0), verts=picked)
    bm.to_mesh(obj.data)
    bm.free()
    obj["shelves_shifted"] = True
    return len(picked)


# ---------------------------------------------------------------- door, markers, colliders
def door_origin_to_hinge():
    door = bpy.data.objects["door_glass_panel"]
    if (door.matrix_world.translation - DOOR_HINGE).length < 1e-4:
        return "already"
    door.data.transform(Matrix.Translation(-(DOOR_HINGE - door.matrix_world.translation)))
    door.matrix_world = Matrix.Translation(DOOR_HINGE)
    return [round(v, 3) for v in door.location]


def place_markers():
    scene = bpy.data.scenes["Scene"]
    for name, (x, y) in MARKERS.items():
        e = bpy.data.objects.get(name)
        if e is None:
            e = bpy.data.objects.new(name, None)
            e.empty_display_type = "PLAIN_AXES"
            e.empty_display_size = 0.2
            scene.collection.objects.link(e)
        e.location = (x, y, 0.0)


def bbox(obj):
    cs = [obj.matrix_world @ v.co for v in obj.data.vertices] if obj.type == "MESH" else [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    return (Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs))),
            Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs))))


def colliders():
    out = {}
    for name in ("reception_counter", "monstera_plant"):
        mn, mx = bbox(bpy.data.objects[name])
        if name == "monstera_plant":  # leaves overhang: the pot footprint is what blocks walking
            c = (mn + mx) / 2
            mn, mx = Vector((c.x - 0.15, c.y - 0.15, 0)), Vector((c.x + 0.15, c.y + 0.15, 1.0))
        FX.collider_box(name, mn, mx)
        out[name] = [round(v, 3) for v in (*mn, *mx)]
    n = NOOK
    tie = math.radians(n["tie_deg"])
    for side, t in (("L", math.pi - tie), ("R", tie)):
        p = nook_point(t)
        x0, x1 = sorted((p.x, n["cx"] + (n["half_w"] if side == "R" else -n["half_w"])))
        mn, mx = Vector((x0 - 0.05, p.y - 0.05, 0)), Vector((x1 + 0.03, BACK_WALL_Y, 2.05))
        FX.collider_box(f"changing_nook_{side}", mn, mx)
        out[f"changing_nook_{side}"] = [round(v, 3) for v in (*mn, *mx)]
    stale = bpy.data.objects.get("Collider_Auto_monstera")
    if stale is not None:
        bpy.data.objects.remove(stale, do_unlink=True)
    return out


def move_audit_only():
    coll = bpy.data.collections.get("_audit_props") or bpy.data.collections.new("_audit_props")
    scene = bpy.data.scenes["Scene"]
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    moved = []
    for name in AUDIT_ONLY:
        obj = bpy.data.objects.get(name)
        if obj is None or coll in obj.users_collection:
            continue
        coll.objects.link(obj)
        for c in list(obj.users_collection):
            if c != coll:
                c.objects.unlink(obj)
        moved.append(name)
    return moved


def root_tris():
    scene = bpy.data.scenes["Scene"]
    total = 0
    for obj in scene.collection.objects:
        if obj.type == "MESH" and not obj.name.startswith("Collider_"):
            total += sum(len(p.vertices) - 2 for p in obj.data.polygons)
    return total


def build_all():
    bpy.context.window.scene = bpy.data.scenes["Scene"]
    NS.prepare_materials()
    materials()
    old_collider = bpy.data.objects.get("Collider_Auto_reception_counter")
    if old_collider is not None:
        bpy.data.objects.remove(old_collider, do_unlink=True)
    counter = build_counter()
    report = {
        "counter_tris": sum(len(p.vertices) - 2 for p in counter.data.polygons),
        "monstera": move_monstera(),
        "nook_tris": sum(len(p.vertices) - 2 for p in build_nook().data.polygons),
        "shelf_verts_shifted": shift_back_shelves(),
        "rack_tris": sum(len(p.vertices) - 2 for p in NS.build_polish_rack().data.polygons),
        "door": door_origin_to_hinge(),
        "audit_only": move_audit_only(),
    }
    place_markers()
    report["colliders"] = colliders()
    report["root_tris"] = root_tris()
    print("ZONES_JSON", report)
    return report


if __name__ == "__main__":
    build_all()
