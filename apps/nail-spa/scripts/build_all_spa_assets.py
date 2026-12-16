"""
Blender (4.2+) pass over the Nail & Spa GLBs: validate, optionally clean the furniture, render previews.

    blender --background --factory-startup --python scripts/build_all_spa_assets.py -- [--cleanup-furniture] [--skip-render]

Run from apps/nail-spa. The GLBs themselves are built by the Node pipeline in scripts/modelkit
(see client/public/assets/models/README.md); this script never rebuilds the characters.

1. Imports each GLB into an empty scene and checks the brief's budgets (characters < 15k tris,
   each furniture file < 8k tris) and the node names the app looks up (bones, sockets, anchors,
   clips, shape keys). Missing names are listed; the exit code is 1 if anything fails.
2. --cleanup-furniture: on the static station files only, Merge by Distance 0.0005, recalculate
   normals, Shade Smooth + Weighted Normal, apply scale/rotation, then re-export the GLB.
3. Renders one 512x512 check image per file into client/public/assets/models/_previews/blender_*.png
   with EEVEE Next (or EEVEE / Workbench). Never Cycles: the build machine has an integrated GPU.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ROOT, "client", "public", "assets", "models")
PREVIEW_DIR = os.path.join(MODELS_DIR, "_previews")
PREVIEW_SIZE = 512
PREVIEW_ENGINES = ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH")
MERGE_DISTANCE = 0.0005
WEIGHTED_NORMAL_WEIGHT = 50
MAX_CHARACTER_TRIS = 15000
MAX_FURNITURE_TRIS = 8000
LOG_PREFIX = "[nail-spa/blender]"

TECHNICIAN_CLIPS = [
    "idle_welcome", "nail_prep", "nail_file", "nail_paint", "nail_detail", "nail_cure", "nail_showcase",
    "wash_rinse", "wash_massage", "wash_acupressure", "wash_halo_rinse", "wash_warm_towel", "wash_dry",
    "spa_steam", "spa_mask", "spa_massage", "spa_finish",
]

ASSETS = [
    {
        "file": "technician_rigged.glb",
        "max_tris": MAX_CHARACTER_TRIS,
        "is_furniture": False,
        "nodes": ["Head", "UpperArm.R", "Forearm.R", "Hand.R", "Hand.L", "Socket_Hand.R", "Socket_Hand.L"],
        "clips": TECHNICIAN_CLIPS,
        "shape_keys": [],
    },
    {
        "file": "customer_rigged.glb",
        "max_tris": MAX_CHARACTER_TRIS,
        "is_furniture": False,
        "nodes": ["Anchor_HeadTop", "Anchor_Face", "Anchor_Eye.L", "Anchor_Eye.R"]
        + [f"Anchor_Nail_{i}" for i in range(1, 6)]
        + [f"nail_{i}" for i in range(1, 6)],
        "clips": ["pose_nail_sit", "pose_recline"],
        "shape_keys": ["face_relax", "face_smile", "face_happy"],
    },
    {
        "file": "nail_station.glb",
        "max_tris": MAX_FURNITURE_TRIS,
        "is_furniture": True,
        "nodes": ["nail_station", "hand_cushion", "uv_lamp_light", "Anchor_NailHandTarget", "Anchor_CustomerNailSit", "Anchor_TechNailStand"],
        "clips": [],
        "shape_keys": [],
    },
    {
        "file": "hair_wash_station.glb",
        "max_tris": MAX_FURNITURE_TRIS,
        "is_furniture": True,
        "nodes": [
            "hair_wash_bed", "neck_pillow", "water_halo_ring", "water_surface", "hair_wash_shelf",
            "bottle_boket", "bottle_sachanh", "bottle_hoahong", "prop_warm_towel", "tool_shower_head",
            "Anchor_CustomerLie", "Anchor_TechStand", "Anchor_BasinCenter",
        ],
        "clips": [],
        "shape_keys": [],
    },
    {
        "file": "spa_station_props.glb",
        "max_tris": MAX_FURNITURE_TRIS,
        "is_furniture": True,
        "nodes": ["facial_station", "spa_tools", "tool_hair_dryer", "tool_nail_file", "tool_nail_brush", "prop_cucumber", "prop_gold_mask", "flower_petal"],
        "clips": [],
        "shape_keys": [],
    },
]


def log(message):
    print(f"{LOG_PREFIX} {message}", flush=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(file_name):
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, file_name))
    return list(bpy.context.scene.objects)


def mesh_objects(objects):
    return [obj for obj in objects if obj.type == "MESH"]


def triangle_count(objects):
    return sum(sum(len(poly.vertices) - 2 for poly in obj.data.polygons) for obj in mesh_objects(objects))


def object_and_bone_names(objects):
    names = {obj.name for obj in objects}
    for obj in objects:
        if obj.type == "ARMATURE":
            names.update(bone.name for bone in obj.data.bones)
    return names


def shape_key_names(objects):
    names = set()
    for obj in mesh_objects(objects):
        if obj.data.shape_keys:
            names.update(key.name for key in obj.data.shape_keys.key_blocks)
    return names


def validate(asset, objects):
    """Returns a list of problems (empty when the file meets the brief)."""
    problems = []
    tris = triangle_count(objects)
    if tris > asset["max_tris"]:
        problems.append(f"{tris} tris > {asset['max_tris']}")
    names = object_and_bone_names(objects)
    problems += [f"missing node {name}" for name in asset["nodes"] if name not in names]
    actions = {action.name for action in bpy.data.actions}
    problems += [f"missing clip {clip}" for clip in asset["clips"] if not any(action.startswith(clip) for action in actions)]
    keys = shape_key_names(objects)
    problems += [f"missing shape key {key}" for key in asset["shape_keys"] if key not in keys]
    log(f"{asset['file']}: {tris} tris, {len(mesh_objects(objects))} meshes, {len(problems)} problem(s)")
    return problems


def cleanup_furniture(objects):
    """Merge by Distance, recalculate normals, Shade Smooth + Weighted Normal, apply transforms."""
    for obj in mesh_objects(objects):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=MERGE_DISTANCE)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.shade_smooth()
        modifier = obj.modifiers.new("weighted_normal", "WEIGHTED_NORMAL")
        modifier.weight = WEIGHTED_NORMAL_WEIGHT
        modifier.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def export_glb(file_name):
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, file_name), export_format="GLB", export_apply=True, export_yup=True)
    log(f"re-exported {file_name}")


def pick_engine(scene):
    available = {item.identifier for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    for engine in PREVIEW_ENGINES:
        if engine in available:
            scene.render.engine = engine
            return engine
    raise RuntimeError(f"none of {PREVIEW_ENGINES} is available")


def frame_camera(scene, objects):
    """Three-quarter view that fits every mesh's world-space bounding box."""
    corners = [obj.matrix_world @ Vector(corner) for obj in mesh_objects(objects) for corner in obj.bound_box]
    if not corners:
        return
    low = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    high = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    center = (low + high) / 2
    distance = max(high - low) * 2.2
    bpy.ops.object.camera_add(location=center + Vector((distance * 0.55, -distance * 0.8, distance * 0.35)))
    camera = bpy.context.object
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    bpy.ops.object.light_add(type="SUN", location=(2, -2, 4), rotation=(math.radians(45), 0, math.radians(30)))


def render_preview(asset, objects):
    scene = bpy.context.scene
    engine = pick_engine(scene)
    scene.render.resolution_x = scene.render.resolution_y = PREVIEW_SIZE
    frame_camera(scene, objects)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, f"blender_{asset['file'].replace('.glb', '')}.png")
    bpy.ops.render.render(write_still=True)
    log(f"preview -> {scene.render.filepath} ({engine})")


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    should_cleanup = "--cleanup-furniture" in args
    should_render = "--skip-render" not in args
    failures = {}
    for asset in ASSETS:
        if not os.path.exists(os.path.join(MODELS_DIR, asset["file"])):
            failures[asset["file"]] = ["file not found"]
            continue
        reset_scene()
        objects = import_glb(asset["file"])
        problems = validate(asset, objects)
        if problems:
            failures[asset["file"]] = problems
        if should_cleanup and asset["is_furniture"]:
            cleanup_furniture(objects)
            export_glb(asset["file"])
        if should_render:
            render_preview(asset, objects)
    for file_name, problems in failures.items():
        log(f"FAIL {file_name}: {'; '.join(problems)}")
    log("done" if not failures else f"{len(failures)} file(s) failed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
