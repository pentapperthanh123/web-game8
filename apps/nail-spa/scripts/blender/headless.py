"""Run one pipeline script in background Blender (no addon socket needed) and capture its output.

    blender -b scenes/salon_scene.blend --python headless.py -- audit_salon.py [out.txt]

The Microsoft Store build of Blender cannot be started from its WindowsApps folder; call the
app alias instead: %LOCALAPPDATA%/Microsoft/WindowsApps/BlenderFoundation.Blender_<id>/blender-launcher.exe.
That launcher detaches, so the output goes to a file (default: <script>.out.txt next to this file)
and ends with HEADLESS_DONE. Work on a copy of the .blend if the script edits the scene.
"""
import os
import sys
import traceback

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if not args:
    raise SystemExit("usage: blender -b <file.blend> --python headless.py -- <script.py> [out.txt]")
script = os.path.join(HERE, args[0])
out_path = args[1] if len(args) > 1 else os.path.join(HERE, os.path.splitext(args[0])[0] + ".out.txt")

with open(out_path, "w", encoding="utf-8") as out:
    sys.stdout = out
    sys.stderr = out
    try:
        exec(compile(open(script, encoding="utf-8").read(), script, "exec"), {"bpy": bpy, "__name__": "__main__", "__file__": script})
    except Exception:
        traceback.print_exc()
    print("HEADLESS_DONE")
    out.flush()
