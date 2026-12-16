"""Round-2 EEVEE previews of the audited scene (run inside Blender after audit_salon.py).

Shows what the web shows: hides the salon furniture the web replaces with station GLBs,
keeps the audited characters and station GLBs, renders four PNGs into _previews/.
"""
import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:/web-game8/apps/nail-spa/scripts/blender"
OUT_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "client", "public", "assets", "models", "_previews"))
RIG_COLLECTION = "_audit_render"
# same list as INTERACTIVE_STATION_DUPLICATES in client/src/scene/environment/SpaRoom.tsx
WEB_HIDDEN = {
    "hair_wash_bed", "wash_basin_porcelain", "water_halo_ring", "water_surface", "spa_bed", "spa_bed_cushion",
    "hair_wash_bed_cushion", "spa_blanket_drape", "wash_blanket_drape", "neck_pillow", "neck_pillow_wash",
    "facial_steamer", "steamer_nozzle", "door_glass_panel",
}
SHOTS = [
    # name, camera, target, vertical fov, resolution, show characters
    ("audit_1_nail_front", (1.25, -2.35, 1.5), (3.45, -1.2, 1.12), 56, (512, 512), False),
    ("audit_2_nail_action", (1.75, -2.25, 1.32), (2.85, -1.2, 0.82), 50, (512, 512), True),
    ("audit_3_wash_spa", (0.0, 1.05, 3.2), (0.0, 2.85, 0.3), 78, (512, 512), True),
    ("audit_4_room_wide", (-3.55, -4.45, 3.05), (0.6, 0.8, 0.55), 74, (512, 910), True),
]


def ensure_rig():
    scene = bpy.context.scene
    coll = bpy.data.collections.get(RIG_COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(RIG_COLLECTION)
        scene.collection.children.link(coll)

    def light(name, kind, loc, energy, size=1.0, rot=(0, 0, 0), color=(1.0, 0.95, 0.9)):
        obj = bpy.data.objects.get(name)
        if obj is None:
            obj = bpy.data.objects.new(name, bpy.data.lights.new(name, kind))
            coll.objects.link(obj)
        obj.location, obj.rotation_euler = loc, rot
        obj.data.energy, obj.data.color = energy, color
        if kind == "AREA":
            obj.data.size = size
        return obj

    light("_AuditKey", "AREA", (0, 0, 3.3), 380, 6.0)
    light("_AuditFill", "AREA", (2.6, -1.2, 3.2), 90, 2.0)
    light("_AuditSun", "SUN", (0, 0, 5), 1.4, rot=(math.radians(40), math.radians(15), math.radians(30)))
    cam = bpy.data.objects.get("_AuditCam")
    if cam is None:
        cam = bpy.data.objects.new("_AuditCam", bpy.data.cameras.new("_AuditCam"))
        coll.objects.link(cam)
    scene.camera = cam
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.35
    try:
        scene.eevee.taa_render_samples = 32
    except AttributeError:
        pass
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (1.0, 0.95, 0.92, 1)
        bg.inputs[1].default_value = 0.45
    return cam


TEMPLATE_ARMATURES = {"C_Armature", "T_Armature"}


def parents(o):
    out = []
    while o.parent:
        o = o.parent
        out.append(o)
    return out


def split_audit_objects():
    """(template rigs to hide, station GLB objects to show, posed characters)."""
    coll = bpy.data.collections.get("_audit_chars")
    objs = [o for o in coll.all_objects if o is not None] if coll else []
    templates, stations, chars = [], [], []
    for o in objs:
        chain = [o.name] + [p.name for p in parents(o)]
        if any(n in TEMPLATE_ARMATURES for n in chain):
            templates.append(o)
        elif any(n.startswith("_st_") for n in chain):
            stations.append(o)
        elif o.type == "ARMATURE" or (o.type == "MESH" and any(p.type == "ARMATURE" for p in parents(o))):
            chars.append(o)
        else:
            templates.append(o)  # importer helpers (bone-shape icospheres, IK targets)
    return templates, stations, chars


def render_all():
    scene = bpy.data.scenes["Scene"]
    bpy.context.window.scene = scene
    cam = ensure_rig()
    os.makedirs(OUT_DIR, exist_ok=True)
    templates, _stations, chars = split_audit_objects()
    saved = {o.name: o.hide_render for o in scene.objects}
    try:
        for o in scene.objects:
            if o.name.startswith("Collider_") or o.name in WEB_HIDDEN:
                o.hide_render = True
        for o in templates:
            o.hide_render = True
        written = []
        for name, loc, target, fov, res, show_chars in SHOTS:
            for o in chars:
                o.hide_render = not show_chars
            cam.location = loc
            cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
            cam.data.sensor_fit = "VERTICAL"
            cam.data.angle = math.radians(fov)
            cam.data.clip_start = 0.05
            scene.render.resolution_x, scene.render.resolution_y = res
            scene.render.filepath = os.path.join(OUT_DIR, name + ".png")
            bpy.ops.render.render(write_still=True)
            written.append(scene.render.filepath)
        print("RENDERED " + " | ".join(written))
    finally:
        for o in scene.objects:
            if o.name in saved:
                o.hide_render = saved[o.name]


# decor QA shots: (name, camera, target, vertical fov or ortho scale, resolution, orthographic)
DECOR_SHOTS = [
    # dollhouse view over the (open-top) front wall: all three decorated walls, both floors, pedicure
    ("qa_decor_architecture", (0.6, -6.2, 10.5), (0.0, 0.3, 0.2), 50, (1100, 1200), False),
    ("qa_salon_top_layout", (0.0, 0.0, 12.0), (0.0, 0.0, 0.0), 10.4, (880, 1080), True),
]
DECOR_HIDDEN = {"spa_blanket_drape", "wash_blanket_drape", "water_halo_ring", "water_surface"}


def render_decor():
    """Renders the architecture / top-layout previews of the bare salon (no characters)."""
    scene = bpy.data.scenes["Scene"]
    bpy.context.window.scene = scene
    cam = ensure_rig()
    os.makedirs(OUT_DIR, exist_ok=True)
    saved = {o.name: o.hide_render for o in scene.objects}
    exposure = scene.view_settings.exposure
    scene.view_settings.exposure = 0.25
    written = []
    try:
        for o in scene.objects:
            if o.name.startswith("Collider_") or o.name in DECOR_HIDDEN or o.name == "door_glass_panel":
                o.hide_render = True
        coll = bpy.data.collections.get("_audit_chars")
        for o in (coll.all_objects if coll else []):
            o.hide_render = True
        for name, loc, target, lens, res, ortho in DECOR_SHOTS:
            cam.location = loc
            if ortho:
                cam.rotation_euler = (0.0, 0.0, 0.0)
                cam.data.type = "ORTHO"
                cam.data.ortho_scale = lens
            else:
                cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
                cam.data.type = "PERSP"
                cam.data.sensor_fit = "VERTICAL"
                cam.data.angle = math.radians(lens)
            cam.data.clip_start = 0.05
            cam.data.clip_end = 40.0
            scene.render.resolution_x, scene.render.resolution_y = res
            scene.render.filepath = os.path.join(OUT_DIR, name + ".png")
            bpy.ops.render.render(write_still=True)
            written.append(scene.render.filepath)
    finally:
        cam.data.type = "PERSP"
        scene.view_settings.exposure = exposure
        for o in scene.objects:
            if o.name in saved:
                o.hide_render = saved[o.name]
    print("RENDERED " + " | ".join(written))
    return written


if __name__ == "__main__":
    render_all()
