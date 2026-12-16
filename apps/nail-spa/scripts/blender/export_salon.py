"""Save a copy of the working scene and export the root objects of "Scene" as salon_interior.glb.

Run inside Blender (bl_socket.py export, or headless.py). Character GLBs are not touched.
"""
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
SCENE_COPY = os.path.join(HERE, "scenes", "salon_scene.blend")
OUT_GLB = os.path.normpath(os.path.join(HERE, "..", "..", "client", "public", "assets", "models", "salon_interior.glb"))


def run():
    scene = bpy.data.scenes["Scene"]
    if bpy.context.window:
        bpy.context.window.scene = scene
    bpy.ops.wm.save_as_mainfile(filepath=SCENE_COPY, copy=True)
    root_objects = list(scene.collection.objects)
    for obj in scene.objects:
        obj.select_set(False)
    for obj in root_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root_objects[0]
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_materials="EXPORT",
    )
    print("EXPORTED", len(root_objects), "objects", os.path.getsize(OUT_GLB), "bytes ->", OUT_GLB)


if __name__ == "__main__":
    run()
