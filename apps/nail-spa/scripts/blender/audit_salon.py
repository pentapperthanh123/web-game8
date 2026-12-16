"""Round-1 self-audit for salon_interior + the two rigged chibis (run inside Blender).

Places customer_rigged / technician_rigged exactly the way the web app does (feet on the
floor, idle-bbox centring shift, station lift), poses them, runs a 3-bone IK for the
technician's working hand and reports budgets, materials, normals and contact/penetration
numbers. Prints one JSON line prefixed with AUDIT_JSON.
"""
import json
import math
import os
import re
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:/web-game8/apps/nail-spa/scripts/blender"
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import importlib  # noqa: E402

import nail_station_params as P  # noqa: E402

importlib.reload(P)

MODELS_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "client", "public", "assets", "models"))
AUDIT_COLLECTION = "_audit_chars"
SALON_TRI_BUDGET = 20000
CHARACTER_TRI_BUDGET = 13000
NORTH_WALL_Y = 4.975
NAIL_ANCHORS = [f"Anchor_Nail_{i}" for i in range(1, 6)]


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def salon_objects(scene):
    return [o for o in scene.objects if not o.name.startswith("_") and (o.users_collection[0].name != AUDIT_COLLECTION)]


# ------------------------------------------------------------------ characters
def import_character(filename, prefix):
    """Imports a rigged GLB into the audit collection once and returns its armature."""
    coll = bpy.data.collections.get(AUDIT_COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(AUDIT_COLLECTION)
        bpy.context.scene.collection.children.link(coll)
    existing = bpy.data.objects.get(prefix + "Armature")
    if existing:
        return existing
    before = set(bpy.data.objects)
    actions_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, filename))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        coll.objects.link(o)
    arm = next(o for o in new if o.type == "ARMATURE")
    arm.name = prefix + "Armature"
    for a in set(bpy.data.actions) - actions_before:
        a.name = prefix + re.sub(r"\.\d{3}$", "", a.name)
    return arm


def reset_audit():
    """Drops every audit object/action so characters are re-imported with clean clip names."""
    coll = bpy.data.collections.get(AUDIT_COLLECTION)
    if coll:
        for o in list(coll.all_objects):
            bpy.data.objects.remove(o, do_unlink=True)
    scratch = bpy.data.scenes.get("CharCheck")
    if scratch:
        for o in list(scratch.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.scenes.remove(scratch)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def character_parts(arm):
    return [arm] + [o for o in bpy.data.objects if o.parent == arm or (o.parent and o.parent.parent == arm)]


def spawn(arm, tag):
    """Independent copy of an imported character (shared mesh data, own pose)."""
    coll = bpy.data.collections[AUDIT_COLLECTION]
    name = f"{tag}_Armature"
    old = bpy.data.objects.get(name)
    if old:
        for o in character_parts(old):
            bpy.data.objects.remove(o, do_unlink=True)
    mapping = {}
    for o in character_parts(arm):
        c = o.copy()
        c.name = f"{tag}_{o.name}"
        if c.animation_data:
            c.animation_data_clear()
        coll.objects.link(c)
        mapping[o] = c
    for o, c in mapping.items():
        if o.parent in mapping:
            c.parent = mapping[o.parent]
            c.parent_type = o.parent_type
            c.parent_bone = o.parent_bone
            c.matrix_parent_inverse = o.matrix_parent_inverse.copy()
        for m in c.modifiers:
            if m.type == "ARMATURE" and m.object in mapping:
                m.object = mapping[m.object]
    new_arm = mapping[arm]
    new_arm.name = name
    for pb in new_arm.pose.bones:
        for con in list(pb.constraints):
            pb.constraints.remove(con)
    return new_arm


def set_action(arm, prefix, action_name):
    act = bpy.data.actions[prefix + action_name]
    arm.animation_data_create()
    arm.animation_data.action = act
    try:
        if len(act.slots):
            arm.animation_data.action_slot = act.slots[0]
    except AttributeError:
        pass
    return act


def idle_shift(arm, prefix):
    """Centre of the idle_stand bbox (model space) - the web normaliser subtracts it."""
    set_action(arm, prefix, "idle_stand")
    bpy.context.scene.frame_set(1)
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in character_parts(arm):
        if o.type != "MESH":
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        local = arm.matrix_world.inverted() @ e.matrix_world
        pts += [local @ v.co for v in me.vertices]
        e.to_mesh_clear()
    return Vector(((min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2, 0))


def place(arm, group_xy, yaw_deg, lift, shift):
    """group_xy = web group position; the model is offset by -shift in its own frame."""
    rot = Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    offset = rot @ Vector((-shift.x, -shift.y, 0))
    arm.matrix_world = Matrix.Translation(Vector((group_xy[0], group_xy[1], lift)) + offset) @ rot


def group_for(pelvis_xy, yaw_deg, shift):
    offset = Matrix.Rotation(math.radians(yaw_deg), 4, "Z") @ Vector((-shift.x, -shift.y, 0))
    return (pelvis_xy[0] - offset.x, pelvis_xy[1] - offset.y)


def evaluated_points(arm, exclude_groups=()):
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in character_parts(arm):
        if o.type != "MESH":
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        names = [g.name for g in o.vertex_groups]
        for v in me.vertices:
            if exclude_groups and v.groups:
                g = max(v.groups, key=lambda g: g.weight)
                if g.group < len(names) and names[g.group] in exclude_groups:
                    continue
            pts.append(e.matrix_world @ v.co)
        e.to_mesh_clear()
    return pts


def character_bvh(arm):
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in character_parts(arm):
        if o.type != "MESH":
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        tmp = bmesh.new()
        tmp.from_mesh(me)
        bmesh.ops.transform(tmp, matrix=e.matrix_world, verts=tmp.verts)
        tmp_me = bpy.data.meshes.new("_tmp_audit")
        tmp.to_mesh(tmp_me)
        tmp.free()
        bm.from_mesh(tmp_me)
        bpy.data.meshes.remove(tmp_me)
        e.to_mesh_clear()
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def object_bvh(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def penetration(points, obj, max_probe=0.25):
    """Deepest point of `points` inside the closed mesh `obj` (0 when none is inside)."""
    tree = object_bvh(obj)
    deepest = 0.0
    up = Vector((0, 0, 1))
    for p in points:
        loc, normal, _i, dist = tree.find_nearest(p, max_probe)
        if loc is None:
            continue
        if (p - loc).dot(normal) < 0:  # behind the nearest face -> inside
            hits = 0
            origin = p.copy()
            for _ in range(8):
                hit = tree.ray_cast(origin, up)
                if hit[0] is None:
                    break
                hits += 1
                origin = hit[0] + up * 1e-5
            if hits % 2 == 1:
                deepest = max(deepest, dist)
    return deepest


def nail_centroid(arm):
    pts = [o.matrix_world.translation.copy() for o in character_parts(arm) if o.type == "EMPTY" and "Anchor_Nail_" in o.name]
    return sum(pts, Vector()) / len(pts) if pts else None


IK_GOAL_START_M = 0.03
IK_GOAL_STEP_M = 0.005
HAND_CLEARANCE_MIN_M = 0.02
WORK_HAND_GROUPS = ("Hand.R", "Fingers.R", "Thumb.R", "Forearm.R")


def seat_gap(arm, seat_obj, step=0.02):
    """Min vertical gap between the seat's top surface and the body right above it."""
    body = character_bvh(arm)
    seat_tree = object_bvh(seat_obj)
    pel = arm.matrix_world @ arm.pose.bones["Pelvis"].head
    best = None
    for ix in range(-8, 9):
        for iy in range(-8, 9):
            x, y = pel.x + ix * step, pel.y + iy * step
            top = seat_tree.ray_cast(Vector((x, y, 2.0)), Vector((0, 0, -1)), 3.0)
            if top[0] is None or top[0].z < 0.3:
                continue
            hit = body.ray_cast(top[0] - Vector((0, 0, 0.05)), Vector((0, 0, 1)), 0.4)
            if hit[0] is None:
                continue
            gap = hit[0].z - top[0].z
            best = gap if best is None else min(best, gap)
    return round(best, 4) if best is not None else None


def nail_surface_points(cust, nails):
    pts = []
    for o in character_parts(cust):
        if o.type == "MESH" and o.name.split(".")[0].split("_", 1)[-1].startswith("nail_"):
            pts += [o.matrix_world @ v.co for v in o.data.vertices]
    fingers = evaluated_points(cust)
    pts += [p for p in fingers if (p - nails).length < 0.06]
    return pts


def hand_clearance(tech, targets):
    dg = bpy.context.evaluated_depsgraph_get()
    hand = []
    for o in character_parts(tech):
        if o.type != "MESH":
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        names = [g.name for g in o.vertex_groups]
        for v in me.vertices:
            if v.groups:
                g = max(v.groups, key=lambda g: g.weight)
                if g.group < len(names) and names[g.group] in WORK_HAND_GROUPS:
                    hand.append(e.matrix_world @ v.co)
        e.to_mesh_clear()
    if not hand or not targets:
        return 0.0
    from mathutils.kdtree import KDTree
    kd = KDTree(len(hand))
    for i, p in enumerate(hand):
        kd.insert(p, i)
    kd.balance()
    return min(kd.find(p)[2] for p in targets)


def solve_tech_ik(arm, target, prefix):
    """3-bone IK (UpperArm, Forearm, Hand) pulling Socket_Hand.R onto `target`."""
    emp = bpy.data.objects.get("_audit_ik_target")
    if emp is None:
        emp = bpy.data.objects.new("_audit_ik_target", None)
        bpy.data.collections[AUDIT_COLLECTION].objects.link(emp)
    emp.location = target
    pb = arm.pose.bones["Socket_Hand.R"]
    for con in list(pb.constraints):
        pb.constraints.remove(con)
    ik = pb.constraints.new("IK")
    ik.target = emp
    ik.chain_count = 4
    ik.use_tail = False
    bpy.context.view_layer.update()
    head = arm.matrix_world @ arm.pose.bones["Socket_Hand.R"].head
    return head


# ------------------------------------------------------------------ checks
def check_scene(scene, report):
    objs = salon_objects(scene)
    meshes = [o for o in objs if o.type == "MESH"]
    report["salon_tris"] = sum(tris(o) for o in meshes)
    report["salon_tri_budget_ok"] = report["salon_tris"] < SALON_TRI_BUDGET
    report["vertex_color_meshes"] = [o.name for o in meshes if len(o.data.color_attributes)]
    report["non_identity_origins"] = [o.name for o in meshes if o.matrix_world.translation.length > 1e-4 and not o.name.startswith("Collider_")]
    floor = bpy.data.objects.get("salon_floor")
    report["floor_top_z"] = round(max((floor.matrix_world @ v.co).z for v in floor.data.vertices), 4) if floor else None
    import fix_salon_scene
    importlib.reload(fix_salon_scene)
    flipped = fix_salon_scene.count_inward_parts()
    report["inward_normals"] = flipped


def check_characters(report):
    for fname, prefix in (("customer_rigged.glb", "C_"), ("technician_rigged.glb", "T_")):
        arm = import_character(fname, prefix)
        meshes = [o for o in character_parts(arm) if o.type == "MESH"]
        report[f"{prefix}tris"] = sum(tris(o) for o in meshes)
        report[f"{prefix}vertex_colors"] = [o.name for o in meshes if len(o.data.color_attributes)]
        report[f"{prefix}flat_faces"] = sum(1 for o in meshes for p in o.data.polygons if not p.use_smooth)
        report[f"{prefix}clips"] = sorted(a.name[len(prefix):] for a in bpy.data.actions if a.name.startswith(prefix))


def audit_nail(report):
    c, t = P.CUSTOMER, P.TECH
    cust = spawn(bpy.data.objects["C_Armature"], "NailCustomer")
    tech = spawn(bpy.data.objects["T_Armature"], "NailTech")
    c_shift = idle_shift(cust, "C_")
    t_shift = idle_shift(tech, "T_")
    report["customer_idle_shift"] = [round(c_shift.x, 4), round(c_shift.y, 4)]
    report["tech_idle_shift"] = [round(t_shift.x, 4), round(t_shift.y, 4)]
    # the web places the group; the model (pelvis) sits -shift away from it in model space
    c_group = group_for((c["pelvis_x"], c["y"]), 90, c_shift)
    t_group = group_for((t["pelvis_x"], t["y"]), -90, t_shift)
    report["customer_group_xy"] = [round(v, 4) for v in c_group]
    report["tech_group_xy"] = [round(v, 4) for v in t_group]
    set_action(cust, "C_", "sit_nail")
    # technician_rigged has no seated clip: the web retargets the customer's sit_nail rotations
    set_action(tech, "C_", "sit_nail")
    place(cust, c_group, 90, c["lift"], c_shift)
    place(tech, t_group, -90, t["lift"], t_shift)
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()
    pelvis_c = cust.matrix_world @ cust.pose.bones["Pelvis"].head
    pelvis_t = tech.matrix_world @ tech.pose.bones["Pelvis"].head
    report["customer_pelvis"] = [round(v, 3) for v in pelvis_c]
    report["tech_pelvis"] = [round(v, 3) for v in pelvis_t]

    nails = nail_centroid(cust)
    report["nail_centroid"] = [round(v, 4) for v in nails]
    target_anchor = bpy.data.objects.get("Anchor_NailHandTarget")
    report["hand_to_anchor_m"] = round((nails - target_anchor.location).length, 4) if target_anchor else None

    # customer hand resting on the pillow: lowest hand vertex vs pillow surface below it
    hand_pts = evaluated_points(cust)
    pillow_tree = object_bvh(bpy.data.objects["nail_pillow"])
    lowest = None
    for p in hand_pts:
        if abs(p.y - nails.y) < 0.06 and nails.x - 0.09 < p.x < nails.x + 0.03 and p.z < 0.86:
            hit = pillow_tree.ray_cast(p + Vector((0, 0, 0.05)), Vector((0, 0, -1)), 0.2)
            if hit[0] is not None:
                gap = p.z - hit[0].z
                lowest = gap if lowest is None else min(lowest, gap)
    report["hand_pillow_gap_m"] = round(lowest, 4) if lowest is not None else None

    # seat contact: rays from the seat top up into the body (smallest gap = where she rests)
    for arm, seat_name, key in ((cust, "nail_customer_chair", "customer_seat_gap_m"), (tech, "nail_tech_stool", "tech_seat_gap_m")):
        report[key] = seat_gap(arm, bpy.data.objects[seat_name])

    # technician working hand: raise the IK goal until the hand surface clears the nails by >= 0.02 m
    nail_pts = nail_surface_points(cust, nails)
    goal_lift = IK_GOAL_START_M
    clearance = 0.0
    socket = None
    for _ in range(12):
        goal = nails + Vector((0, 0, goal_lift))
        socket = solve_tech_ik(tech, goal, "T_")
        clearance = hand_clearance(tech, nail_pts)
        if clearance >= HAND_CLEARANCE_MIN_M:
            break
        goal_lift += IK_GOAL_STEP_M
    report["tech_ik_goal_lift_m"] = round(goal_lift, 4)
    report["tech_socket_to_goal_m"] = round((socket - goal).length, 4)
    report["tech_hand_to_nail_clearance_m"] = round(clearance, 4)
    report["tech_hand_xy_offset_m"] = round((Vector((socket.x, socket.y)) - Vector((nails.x, nails.y))).length, 4)

    # penetrations (character points inside furniture)
    forbidden = {
        "customer": (cust, ["manicure_table", "uv_lamp", "nail_tray", "nail_desk_lamp", "nail_cart", "nail_tech_stool"]),
        "tech": (tech, ["manicure_table", "uv_lamp", "nail_tray", "nail_desk_lamp", "nail_cart", "nail_customer_chair", "nail_pillow"]),
    }
    pen = {}
    for who, (arm, names) in forbidden.items():
        pts = evaluated_points(arm)
        for n in names:
            depth = penetration(pts, bpy.data.objects[n])
            if depth > 0.002:
                pen[f"{who}->{n}"] = round(depth, 4)
    pen_soft = {}
    for who, arm, n in (("customer", cust, "nail_customer_chair"), ("customer", cust, "nail_pillow"), ("tech", tech, "nail_tech_stool")):
        depth = penetration(evaluated_points(arm), bpy.data.objects[n])
        pen_soft[f"{who}->{n}"] = round(depth, 4)
    report["penetrations"] = pen
    report["soft_contacts"] = pen_soft
    overlap = character_bvh(cust).overlap(character_bvh(tech))
    report["customer_tech_overlap_tris"] = len(overlap)
    return cust, tech


RECLINE_X_RAD = -math.pi / 2 + 0.14
MATTRESS_CLEARANCE_M = 0.02
# web station origins (three [x, 0, z] -> Blender (x, -z)) and CustomerAvatar baseOffset z
RECLINE_STATIONS = {
    "wash": {"file": "hair_wash_station.glb", "root": "hair_wash_station", "origin": (2.0, 2.65), "base_z": 0.45, "cushion": "hair_wash_bed_cushion"},
    "spa": {"file": "spa_station_props.glb", "root": "facial_station", "origin": (-2.2, 2.65), "base_z": 0.52, "cushion": "spa_bed_cushion"},
}


def import_station(filename, root_name, tag, origin_xy):
    coll = bpy.data.collections[AUDIT_COLLECTION]
    key = f"{tag}_root"
    existing = bpy.data.objects.get(key)
    if existing is None:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, filename))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)
        root = next(o for o in new if o.name.split(".")[0] == root_name)
        for o in new:
            if o is not root and o.parent is None:
                for c in list(o.users_collection):
                    c.objects.unlink(o)
                bpy.data.objects.remove(o)
        root.name = key
        existing = root
    existing.location = (origin_xy[0], origin_xy[1], 0.0)
    bpy.context.view_layer.update()
    return existing, [o for o in existing.children_recursive if o.type == "MESH"]


TORSO_GROUPS = ("Pelvis", "Spine", "Chest")
HEAD_GROUPS = ("Head", "Neck", "Hair", "Ear.L", "Ear.R")


def bed_tree(meshes):
    bm = bmesh.new()
    for m in meshes:
        if any(k in m.name for k in ("water", "halo", "shower", "bottle", "towel", "shelf", "basket", "steamer", "tool", "ladle", "bowl")):
            continue
        tmp = bmesh.new()
        tmp.from_mesh(m.data)
        bmesh.ops.transform(tmp, matrix=m.matrix_world, verts=tmp.verts)
        me = bpy.data.meshes.new("_tmp_bed")
        tmp.to_mesh(me)
        tmp.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def grouped_points(arm):
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in character_parts(arm):
        if o.type != "MESH":
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        names = [g.name for g in o.vertex_groups]
        for v in me.vertices:
            g = max(v.groups, key=lambda g: g.weight).group if v.groups else -1
            out.append((e.matrix_world @ v.co, names[g] if 0 <= g < len(names) else ""))
        e.to_mesh_clear()
    return out


def down_gaps(tree, pts):
    res = []
    for p, g in pts:
        hit = tree.ray_cast(p + Vector((0, 0, 1.0)), Vector((0, 0, -1)), 2.0)
        if hit[0] is not None:
            res.append((p.z - hit[0].z, g))
    return res


def audit_recline(report):
    for key, st in RECLINE_STATIONS.items():
        fit = P.RECLINE[key]
        root, meshes = import_station(st["file"], st["root"], f"_st_{key}", st["origin"])
        tree = bed_tree(meshes)
        cust = spawn(bpy.data.objects["C_Armature"], f"{key.title()}Customer")
        shift = idle_shift(cust, "C_")
        set_action(cust, "C_", "recline_bed")
        bpy.context.scene.frame_set(1)
        base = Vector((st["origin"][0], st["origin"][1] - fit["base_z"], 0.0))
        tilt = -math.pi / 2 + math.radians(fit["tilt_deg"])
        cust.matrix_world = Matrix.Translation(base) @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Translation(Vector((-shift.x, -shift.y, 0)))
        bpy.context.view_layer.update()
        min_z0 = min(p.z for p, _ in grouped_points(cust))
        # what the web does: bbox bottom = hidden salon cushion top + clearance
        cushion = bpy.data.objects[fit["cushion"]]
        mattress_top = max((cushion.matrix_world @ Vector(c)).z for c in cushion.bound_box)
        web_lift = mattress_top + P.MATTRESS_CLEARANCE_M - min_z0
        # where the body actually rests on the visible bed
        gaps0 = down_gaps(tree, grouped_points(cust))
        fit_lift = P.BED_CONTACT_GAP_M - min(g for g, _ in gaps0)
        report[f"{key}_cushion_top_now"] = round(mattress_top, 4)
        report[f"{key}_cushion_top_needed"] = round(fit_lift + min_z0 - P.MATTRESS_CLEARANCE_M, 4)
        cust.matrix_world = Matrix.Translation(Vector((0, 0, web_lift))) @ cust.matrix_world
        bpy.context.view_layer.update()
        pts = grouped_points(cust)
        gaps = down_gaps(tree, pts)
        torso = sorted(g for g, grp in gaps if grp in TORSO_GROUPS)
        report[f"{key}_back_contact_gap_m"] = round(torso[0], 4) if torso else None
        report[f"{key}_torso_p10_gap_m"] = round(torso[len(torso) // 10], 4) if torso else None
        report[f"{key}_min_body_gap_m"] = round(min(g for g, _ in gaps), 4)
        head = cust.matrix_world @ cust.pose.bones["Head"].head
        report[f"{key}_head_xyz"] = [round(v, 3) for v in head]
        deep = {}
        for m in meshes:
            d = penetration([p for p, _ in pts], m, 0.08)
            if d > 0.01:
                deep[m.name.split(".")[0]] = round(d, 4)
        report[f"{key}_penetrations"] = deep
        report[f"{key}_body_profile"] = body_profile(pts, st["origin"], mattress_top)
        if key == "spa":
            report.update(steamer_report(meshes))


def body_profile(pts, origin_xy, mattress_top, band=0.05):
    """Highest body point above the mattress per band along the bed, in web station-local Z
    (three z = -(blender y - origin y)); the active blanket (BedBlanketDrape) is fitted to it."""
    bands = {}
    for p, grp in pts:
        if grp in HEAD_GROUPS:
            continue
        z = -(p.y - origin_xy[1])
        k = round(math.floor(z / band) * band + band / 2, 3)
        bands[k] = max(bands.get(k, -1.0), p.z - mattress_top)
    return {k: round(v, 3) for k, v in sorted(bands.items())}


def steamer_report(meshes):
    """The nozzle (head + collar) must touch the steamer arm: gap between their surfaces."""
    from mathutils.kdtree import KDTree
    by = {m.name.split(".")[0]: m for m in meshes}
    out = {}
    pairs = (("steamer_head", "steamer_weld_collar"), ("steamer_weld_collar", "steamer_arm"), ("steamer_arm", "steamer_tank"), ("steamer_pole", "steamer_foot"), ("steamer_tank", "steamer_pole"))
    for a, b in pairs:
        if a not in by or b not in by:
            continue
        bv = [by[b].matrix_world @ v.co for v in by[b].data.vertices]
        kd = KDTree(len(bv))
        for i, v in enumerate(bv):
            kd.insert(v, i)
        kd.balance()
        tree_b = object_bvh(by[b])
        d = min(kd.find(by[a].matrix_world @ v.co)[2] for v in by[a].data.vertices)
        inside = penetration([by[a].matrix_world @ v.co for v in by[a].data.vertices], by[b], 0.05) > 0
        out[f"steamer_gap_{a}->{b}_m"] = 0.0 if inside else round(d, 4)
        del tree_b
    return out


def corridor_report(report):
    """Free width between station colliders and the nearest walls / neighbours."""
    def bbox(name):
        o = bpy.data.objects[name]
        cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
        return [min(c.x for c in cs), min(c.y for c in cs), max(c.x for c in cs), max(c.y for c in cs)]
    stool = bbox("nail_tech_stool")
    chair = bbox("nail_customer_chair")
    report["corridor_behind_tech_m"] = round(P.WALL_X - stool[2], 3)
    report["corridor_table_to_partition_m"] = round(bpy.data.objects["wood_slat_partition"].matrix_world.translation.y + bbox("wood_slat_partition")[1] - bbox("nail_cart")[3], 3)
    report["table_back_to_wall_m"] = round(P.WALL_X - P.TABLE["max_x"], 3)
    report["chair_back_x"] = round(chair[0], 3)
    report["corridor_behind_wash_basin_m"] = round(NORTH_WALL_Y - bbox("wash_basin_porcelain")[3], 3)


def run():
    scene = bpy.data.scenes["Scene"]
    bpy.context.window.scene = scene
    report = {}
    if globals().get("FRESH", True):
        reset_audit()
    check_scene(scene, report)
    check_characters(report)
    audit_nail(report)
    audit_recline(report)
    corridor_report(report)
    print("AUDIT_JSON " + json.dumps(report))
    return report


if __name__ == "__main__":
    run()
