"""Drive the salon pipeline in a live Blender through the blender-mcp addon socket (127.0.0.1:9876).

Open Blender, enable the "MCP for Blender" addon and press "Connect to MCP server", then:

    python bl_socket.py scene              # scene summary
    python bl_socket.py build              # rebuild the manicure corner (build_nail_station.py)
    python bl_socket.py audit              # round-1 geometry/contact audit, prints AUDIT_JSON
    python bl_socket.py fix-loop           # audit -> fix_salon_scene.py with the measurements -> audit
    python bl_socket.py render             # round-2 EEVEE renders into client/public/assets/models/_previews
    python bl_socket.py export             # save scenes/salon_scene.blend + export salon_interior.glb
    python bl_socket.py exec my_snippet.py # run any bpy snippet

Set PYTHONUTF8=1 on Windows (the scripts print Vietnamese/emoji). Without the socket, use
headless.py with `blender -b` instead.
"""
import json
import os
import socket
import sys

HOST, PORT = "127.0.0.1", 9876
TIMEOUT_S = 900
HERE = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")

RUN_FILE = """
import io, contextlib
def run_file(name, extra=None, quiet=False):
    path = {here!r} + "/" + name
    g = {{"bpy": bpy, "__name__": "__main__", "__file__": path}}
    if extra:
        g.update(extra)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(compile(open(path, encoding="utf-8").read(), path, "exec"), g)
    return buf.getvalue()
"""

COMMANDS = {
    "build": """
bpy.context.window.scene = bpy.data.scenes["Scene"]
print(run_file("build_nail_station.py"))
""",
    "audit": """
print(run_file("audit_salon.py"))
""",
    "fix-loop": """
import json
out = run_file("audit_salon.py")
measured = json.loads(out.split("AUDIT_JSON ", 1)[1].splitlines()[0])
fix = run_file("fix_salon_scene.py", {"MEASURED": measured})
print("FIX_JSON", fix.split("FIX_JSON ", 1)[1].splitlines()[0])
out = run_file("audit_salon.py")
print("AUDIT_JSON", out.split("AUDIT_JSON ", 1)[1].splitlines()[0])
""",
    "render": """
out = run_file("render_audit.py")
print("\\n".join(l for l in out.splitlines() if l.startswith("RENDERED")))
""",
    "export": """
print(run_file("export_salon.py"))
""",
}


def send(command):
    sock = socket.create_connection((HOST, PORT), timeout=TIMEOUT_S)
    sock.sendall(json.dumps(command).encode("utf-8"))
    buffer = b""
    while True:
        chunk = sock.recv(65536)
        if not chunk:
            break
        buffer += chunk
        try:
            return json.loads(buffer.decode("utf-8"))
        except ValueError:
            continue
    return json.loads(buffer.decode("utf-8"))


def main(argv):
    if len(argv) < 2 or argv[1] in ("-h", "--help"):
        print(__doc__)
        return 1
    action = argv[1]
    if action == "scene":
        reply = send({"type": "get_scene_info", "params": {}})
    else:
        if action == "exec":
            code = open(argv[2], encoding="utf-8").read()
        elif action in COMMANDS:
            code = RUN_FILE.format(here=HERE) + COMMANDS[action]
        else:
            print(f"unknown command {action!r}\n{__doc__}")
            return 1
        reply = send({"type": "execute_code", "params": {"code": code}})
    result = reply.get("result")
    if isinstance(result, dict) and "result" in result:
        print(result["result"])
    else:
        print(json.dumps(reply, ensure_ascii=False, indent=1))
    return 0 if reply.get("status", "success") == "success" else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
