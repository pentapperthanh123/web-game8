"""Round-1 auto-fixes for salon_interior (run inside Blender, after build_nail_station.py).

- decimates the heaviest hidden/organic meshes to fit the 18.5k triangle budget
- applies object transforms so every mesh origin is (0, 0, 0)
- flips closed parts whose normals point inwards (signed volume < 0)
- writes the measured nail anchors / approach points and regenerates Collider_Auto_* boxes
"""
import json
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:/web-game8/apps/nail-spa/scripts/blender"
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import importlib  # noqa: E402

import nail_station_params as P  # noqa: E402

importlib.reload(P)

DECIMATE = {"spa_blanket_drape": 0.38, "wash_blanket_drape": 0.38, "monstera_plant": 0.62}
STATION_COLLIDERS = ["manicure_table", "nail_customer_chair", "nail_tech_stool", "nail_cart"]
SKIP_PREFIXES = ("Collider_", "_")


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def scene_meshes():
    return [o for o in bpy.data.scenes["Scene"].objects if o.type == "MESH" and not o.name.startswith("_")
            and all(c.name != "_audit_chars" and c.name != "_audit_render" for c in o.users_collection)]


def decimate():
    done = {}
    for name, ratio in DECIMATE.items():
        obj = bpy.data.objects.get(name)
        if obj is None or obj.get("decimated_ratio") == ratio:
            continue
        before = tris(obj)
        mod = obj.modifiers.new("audit_decimate", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        new_mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
        obj.modifiers.remove(mod)
        old = obj.data
        obj.data = new_mesh
        new_mesh.name = old.name
        if old.users == 0:
            bpy.data.meshes.remove(old)
        obj["decimated_ratio"] = ratio
        done[name] = (before, tris(obj))
    return done


def apply_transforms():
    fixed = []
    for obj in scene_meshes():
        if obj.name.startswith("Collider_"):
            continue
        if obj.matrix_world == Matrix.Identity(4):
            continue
        if obj.parent is not None:
            continue
        mw = obj.matrix_world.copy()
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        obj.data.transform(mw)
        obj.matrix_world = Matrix.Identity(4)
        fixed.append(obj.name)
    return fixed


def fix_inward_parts():
    """Flips every closed connected part whose signed volume is negative."""
    flipped = {}
    for obj in scene_meshes():
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        seen = set()
        to_flip = []
        for f in bm.faces:
            if f.index in seen:
                continue
            stack, part = [f], []
            seen.add(f.index)
            while stack:
                cur = stack.pop()
                part.append(cur)
                for e in cur.edges:
                    for nf in e.link_faces:
                        if nf.index not in seen:
                            seen.add(nf.index)
                            stack.append(nf)
            edges = {e for pf in part for e in pf.edges}
            if not all(len(e.link_faces) == 2 for e in edges):
                continue  # open part (walls, planes): orientation is deliberate
            vol = 0.0
            for pf in part:
                vs = [v.co for v in pf.verts]
                for i in range(1, len(vs) - 1):
                    vol += vs[0].dot(vs[i].cross(vs[i + 1])) / 6.0
            if vol < -1e-9:
                to_flip += part
        if to_flip:
            bmesh.ops.reverse_faces(bm, faces=to_flip)
            bm.to_mesh(obj.data)
            obj.data.update()
            flipped[obj.name] = len(to_flip)
        bm.free()
    return flipped


def count_inward_parts():
    bad = {}
    for obj in scene_meshes():
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        seen = set()
        for f in bm.faces:
            if f.index in seen:
                continue
            stack, part = [f], []
            seen.add(f.index)
            while stack:
                cur = stack.pop()
                part.append(cur)
                for e in cur.edges:
                    for nf in e.link_faces:
                        if nf.index not in seen:
                            seen.add(nf.index)
                            stack.append(nf)
            if not all(len(e.link_faces) == 2 for pf in part for e in pf.edges):
                continue
            vol = sum(pf.verts[0].co.dot(pf.verts[i].co.cross(pf.verts[i + 1].co)) / 6.0 for pf in part for i in range(1, len(pf.verts) - 1))
            if vol < -1e-9:
                bad[obj.name] = bad.get(obj.name, 0) + 1
        bm.free()
    return bad


def set_empty(name, location):
    obj = bpy.data.objects.get(name)
    if obj is None:
        obj = bpy.data.objects.new(name, None)
        bpy.data.scenes["Scene"].collection.objects.link(obj)
        obj.empty_display_size = 0.1
    obj.location = Vector(location)
    return obj


def write_anchors(measured):
    c, t = P.CUSTOMER, P.TECH
    set_empty("Anchor_NailCustomer", (measured["customer_group_xy"][0], measured["customer_group_xy"][1], c["seat_top"]))
    set_empty("Anchor_NailTech", (measured["tech_group_xy"][0], measured["tech_group_xy"][1], t["seat_top"]))
    set_empty("Anchor_NailHandTarget", tuple(measured["nail_centroid"]))
    set_empty("Approach_NailCustomer", (P.APPROACH_CUSTOMER[0], P.APPROACH_CUSTOMER[1], 0.0))
    set_empty("Approach_NailTech", (P.APPROACH_TECH[0], P.APPROACH_TECH[1], 0.0))


def collider_box(name, mn, mx):
    cname = f"Collider_Auto_{name}"
    old = bpy.data.objects.get(cname)
    if old is not None:
        mesh = old.data
        bpy.data.objects.remove(old, do_unlink=True)
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    size = mx - mn
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    me = bpy.data.meshes.new(cname)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(cname, me)
    bpy.data.scenes["Scene"].collection.objects.link(obj)
    obj.location = (mn + mx) / 2
    obj.display_type = "WIRE"
    obj.hide_render = True
    return obj


def regenerate_colliders():
    out = {}
    for name in STATION_COLLIDERS:
        obj = bpy.data.objects[name]
        cs = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
        mn = Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs)))
        mx = Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
        collider_box(name, mn, mx)
        out[name] = [round(v, 3) for v in (*mn, *mx)]
    return out


def fit_cushions(measured):
    """Moves the hidden salon cushions (the web reads their top as mattress height) to the fitted height."""
    moved = {}
    for key, fit in P.RECLINE.items():
        need = measured.get(f"{key}_cushion_top_needed")
        now = measured.get(f"{key}_cushion_top_now")
        if need is None or now is None or abs(need - now) < 0.002:
            continue
        obj = bpy.data.objects[fit["cushion"]]
        delta = need - now
        obj.data.transform(Matrix.Translation((0, 0, delta)))
        obj.data.update()
        moved[fit["cushion"]] = round(delta, 4)
    return moved


def run(measured=None):
    bpy.context.window.scene = bpy.data.scenes["Scene"]
    report = {"decimated": decimate(), "applied_transforms": apply_transforms(), "flipped_parts": fix_inward_parts()}
    if measured:
        write_anchors(measured)
        report["cushions_moved"] = fit_cushions(measured)
    report["colliders"] = regenerate_colliders()
    report["inward_parts_after"] = count_inward_parts()
    report["salon_tris"] = sum(tris(o) for o in scene_meshes())
    print("FIX_JSON " + json.dumps(report))
    return report


if __name__ == "__main__":
    run(globals().get("MEASURED"))
