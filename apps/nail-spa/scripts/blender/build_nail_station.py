"""Rebuilds the manicure station inside the open salon_interior scene (run inside Blender).

Run through the Blender MCP `execute_blender_code` (or `blender --python`), after
`nail_station_params.py` is importable (this file adds its own folder to sys.path).
Objects keep the names the web app expects; every mesh is rebuilt from scratch, so the
script can be re-run after a parameter change.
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

import nail_station_params as P  # noqa: E402

importlib.reload(P)

STATION_OBJECTS = [
    "manicure_table", "nail_customer_chair", "nail_tech_stool", "nail_pillow", "uv_lamp", "uv_lamp_light",
    "nail_desk_lamp", "nail_tray", "nail_cart", "led_round_mirror", "wall_polish_rack", "nail_wall_shelf", "nail_rug",
]
ROSE_GOLD_HEX = "#D9A79C"
CHAIR_HEX = "#F4C2D0"
STOOL_CUSHION_HEX = "#F8F1E6"
SMOOTH_ANGLE = math.radians(38)
STOOL_SEAT_R = 0.15
STOOL_BACK_OFFSET = 0.035  # seat centre behind the pelvis so the hanging calves clear its front edge
STOOL_BASE_R = 0.22


# ---------------------------------------------------------------- materials
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_color):
    h = hex_color.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def material(name, hex_color=None, roughness=None, metallic=None, emission=None):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        if hex_color:
            bsdf.inputs["Base Color"].default_value = hex_rgba(hex_color)
        if roughness is not None:
            bsdf.inputs["Roughness"].default_value = roughness
        if metallic is not None:
            bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None:
            bsdf.inputs["Emission Color"].default_value = hex_rgba(emission[0])
            bsdf.inputs["Emission Strength"].default_value = emission[1]
    mat.use_backface_culling = True
    return mat


def prepare_materials():
    material("mat_ms_rg", ROSE_GOLD_HEX, 0.25, 0.75)
    material("mat_ms_chair", CHAIR_HEX, 0.85, 0.0)
    material("mat_ms_leather", STOOL_CUSHION_HEX, 0.45, 0.0)
    material("mat_ms_wheel", "#3A3236", 0.5, 0.0)
    material("mat_ms_uv_glow", "#B38CFF", 0.3, 0.0, ("#B38CFF", 1.2))


# ---------------------------------------------------------------- mesh builder
class Builder:
    """Accumulates primitives into one bmesh; each primitive gets one material slot."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.slots = []

    def _slot(self, mat_name):
        if mat_name not in self.slots:
            self.slots.append(mat_name)
        return self.slots.index(mat_name)

    def _tag(self, before, mat_name, smooth=True):
        idx = self._slot(mat_name)
        for f in self.bm.faces:
            if f not in before:
                f.material_index = idx
                f.smooth = smooth

    def _new_verts(self, before_v):
        return [v for v in self.bm.verts if v not in before_v]

    def box(self, size, center, mat, bevel=0.0, segments=1, rot_z=0.0, smooth=True):
        bf, bv = set(self.bm.faces), set(self.bm.verts)
        ret = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = ret["verts"]
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=verts)
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
        verts = self._new_verts(bv)
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(center)) @ Matrix.Rotation(rot_z, 4, "Z"), verts=verts)
        self._tag(bf, mat, smooth)
        return verts

    def cyl(self, r1, r2, depth, center, mat, segments=12, rot=None, smooth=True, caps=True):
        """Cylinder / cone along local Z centred at `center`; `rot` is a 4x4 rotation matrix."""
        bf, bv = set(self.bm.faces), set(self.bm.verts)
        bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segments, radius1=r1, radius2=r2, depth=depth)
        verts = self._new_verts(bv)
        m = Matrix.Translation(Vector(center)) @ (rot if rot is not None else Matrix.Identity(4))
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        self._tag(bf, mat, smooth)
        return verts

    def rod(self, p0, p1, r, mat, segments=8, r_end=None):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        return self.cyl(r, r if r_end is None else r_end, d.length, (p0 + p1) / 2, mat, segments, rot)

    def sphere(self, radius, center, mat, scale=(1, 1, 1), u=12, v=8):
        bf, bv = set(self.bm.faces), set(self.bm.verts)
        bmesh.ops.create_uvsphere(self.bm, u_segments=u, v_segments=v, radius=radius)
        verts = self._new_verts(bv)
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(center)) @ Matrix.Diagonal(Vector(scale)).to_4x4(), verts=verts)
        self._tag(bf, mat)
        return verts

    def torus(self, major, minor, center, mat, rot=None, seg_major=32, seg_minor=8):
        bf, bv = set(self.bm.faces), set(self.bm.verts)
        rings = []
        for i in range(seg_major):
            a = 2 * math.pi * i / seg_major
            ring = []
            for j in range(seg_minor):
                b = 2 * math.pi * j / seg_minor
                r = major + minor * math.cos(b)
                ring.append(self.bm.verts.new((r * math.cos(a), r * math.sin(a), minor * math.sin(b))))
            rings.append(ring)
        for i in range(seg_major):
            r0, r1 = rings[i], rings[(i + 1) % seg_major]
            for j in range(seg_minor):
                self.bm.faces.new((r0[j], r1[j], r1[(j + 1) % seg_minor], r0[(j + 1) % seg_minor]))
        verts = self._new_verts(bv)
        m = Matrix.Translation(Vector(center)) @ (rot if rot is not None else Matrix.Identity(4))
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        self._tag(bf, mat)
        return verts

    def slab(self, outline, z0, z1, mat, chamfer=0.0):
        """Extrudes a CCW 2D outline (list of (x, y)) from z0 to z1, optional chamfered top."""
        bf, bv = set(self.bm.faces), set(self.bm.verts)
        base = [self.bm.verts.new((x, y, z0)) for x, y in outline]
        face = self.bm.faces.new(base)
        top_h = (z1 - z0) - chamfer
        ret = bmesh.ops.extrude_face_region(self.bm, geom=[face])
        new_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
        top = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)][0]
        bmesh.ops.translate(self.bm, vec=(0, 0, top_h), verts=new_verts)
        if chamfer > 0:
            bmesh.ops.inset_region(self.bm, faces=[top], thickness=chamfer, depth=chamfer, use_even_offset=True)
        bmesh.ops.reverse_faces(self.bm, faces=[face])
        self._tag(bf, mat)
        return self._new_verts(bv)

    def finish(self, location=(0, 0, 0)):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.00005)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        old = bpy.data.objects.get(self.name)
        if old is not None:
            old_mesh = old.data
            bpy.data.objects.remove(old, do_unlink=True)
            if old_mesh and old_mesh.users == 0:
                bpy.data.meshes.remove(old_mesh)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for mat_name in self.slots:
            me.materials.append(bpy.data.materials.get(mat_name) or material(mat_name, "#FF00FF"))
        for poly in me.polygons:
            poly.use_smooth = True
        try:
            me.set_sharp_from_angle(angle=SMOOTH_ANGLE)
        except AttributeError:
            pass
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = location
        return obj


def rot_x(deg):
    return Matrix.Rotation(math.radians(deg), 4, "X")


def rot_y(deg):
    return Matrix.Rotation(math.radians(deg), 4, "Y")


def rot_z(deg):
    return Matrix.Rotation(math.radians(deg), 4, "Z")


def arc(cx, cy, r, a0, a1, steps):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]


# ---------------------------------------------------------------- pieces
def table_outline():
    t = P.TABLE
    x0, x1, y0, y1, r = t["min_x"], t["max_x"], t["min_y"], t["max_y"], t["corner_r"]
    pts = []
    pts += arc(x0 + r, y0 + r, r, 180, 270, 4)
    pts += arc(x1 - r, y0 + r, r, 270, 360, 4)
    h, d = t["cut_half_chord"], t["cut_depth"]
    radius = (h * h + d * d) / (2 * d)
    cx = x1 + radius - d
    theta0 = math.asin(h / radius)
    steps = 12
    for i in range(steps + 1):
        th = -theta0 + 2 * theta0 * i / steps
        pts.append((cx - radius * math.cos(th), P.TECH["y"] + radius * math.sin(th)))
    pts += arc(x1 - r, y1 - r, r, 0, 90, 4)
    pts += arc(x0 + r, y1 - r, r, 90, 180, 4)
    clean = []
    for p in pts:
        if not clean or (Vector(p) - Vector(clean[-1])).length > 1e-4:
            clean.append(p)
    if (Vector(clean[0]) - Vector(clean[-1])).length < 1e-4:
        clean.pop()
    return clean


def grate_center():
    return (2.715, P.CUSTOMER["y"])


def build_table():
    t = P.TABLE
    b = Builder("manicure_table")
    top_z, th = t["top_z"], t["thickness"]
    b.slab(table_outline(), top_z - th, top_z, "mat_ms_marble", chamfer=0.006)
    # rose-gold edge band under the top
    # cabinet with three drawers at the north end (fronts face the room, -X)
    cy0, cy1 = t["cabinet_min_y"], t["max_y"] - 0.02
    cx0, cx1 = t["min_x"] + 0.025, t["max_x"] - 0.03
    b.box((cx1 - cx0, cy1 - cy0, top_z - th - 0.03), ((cx0 + cx1) / 2, (cy0 + cy1) / 2, (top_z - th + 0.03) / 2), "mat_ms_drawer", bevel=0.006)
    b.box((cx1 - cx0 + 0.01, cy1 - cy0 + 0.01, 0.03), ((cx0 + cx1) / 2, (cy0 + cy1) / 2, 0.015), "mat_ms_rg", bevel=0.004)
    drawer_h = (top_z - th - 0.06) / 3
    for i in range(3):
        zc = 0.045 + drawer_h * (i + 0.5)
        b.box((0.012, cy1 - cy0 - 0.03, drawer_h - 0.014), (cx0 - 0.004, (cy0 + cy1) / 2, zc), "mat_ms_drawer", bevel=0.004)
        b.rod((cx0 - 0.02, (cy0 + cy1) / 2 - 0.07, zc + drawer_h * 0.18), (cx0 - 0.02, (cy0 + cy1) / 2 + 0.07, zc + drawer_h * 0.18), 0.006, "mat_ms_rg", 6)
        for s in (-0.07, 0.07):
            b.rod((cx0 - 0.004, (cy0 + cy1) / 2 + s, zc + drawer_h * 0.18), (cx0 - 0.02, (cy0 + cy1) / 2 + s, zc + drawer_h * 0.18), 0.005, "mat_ms_rg", 6)
    # open rose-gold leg frame at the south end
    ly = t["min_y"] + 0.05
    for lx in (t["min_x"] + 0.05, t["max_x"] - 0.05):
        b.rod((lx, ly, 0.0), (lx, ly, top_z - th), 0.014, "mat_ms_rg", 10)
        b.cyl(0.022, 0.022, 0.01, (lx, ly, 0.005), "mat_ms_rg", 10)
    b.rod((t["min_x"] + 0.05, ly, 0.12), (t["max_x"] - 0.05, ly, 0.12), 0.009, "mat_ms_rg", 8)
    b.rod((t["min_x"] + 0.05, ly, top_z - th - 0.02), (t["max_x"] - 0.05, ly, top_z - th - 0.02), 0.009, "mat_ms_rg", 8)
    # long top rails under the customer edge (rose-gold trim visible from the room)
    b.rod((t["min_x"] + 0.03, ly, top_z - th - 0.012), (t["min_x"] + 0.03, cy0, top_z - th - 0.012), 0.008, "mat_ms_rg", 8)
    # recessed nail-dust grate (rose-gold frame + slats)
    gx, gy = grate_center()
    gw_x, gw_y = 0.20, 0.34
    zg = top_z + 0.0006
    b.box((gw_x, gw_y, 0.0012), (gx, gy, zg), "mat_ms_grate")
    for sx in (-1, 1):
        b.box((0.012, gw_y + 0.012, 0.003), (gx + sx * gw_x / 2, gy, top_z + 0.0015), "mat_ms_rg")
    for sy in (-1, 1):
        b.box((gw_x + 0.012, 0.012, 0.003), (gx, gy + sy * gw_y / 2, top_z + 0.0015), "mat_ms_rg")
    for i in range(1, 8):
        y = gy - gw_y / 2 + gw_y * i / 8
        b.box((gw_x - 0.01, 0.004, 0.0016), (gx, y, top_z + 0.0012), "mat_ms_rg")
    return b.finish()


def build_customer_chair():
    c = P.CUSTOMER
    x_c, y_c, seat = c["pelvis_x"], c["y"], c["seat_top"]
    b = Builder("nail_customer_chair")
    seat_cx = x_c - 0.15
    b.box((0.46, 0.50, 0.10), (seat_cx, y_c, seat - 0.05), "mat_ms_chair", bevel=0.035, segments=2)
    b.sphere(1.0, (seat_cx + 0.02, y_c, seat - 0.004), "mat_ms_chair", scale=(0.19, 0.21, 0.016), u=10, v=4)
    # scalloped shell back + arms (vỏ sò)
    shell_cx = x_c - 0.09
    r_in, r_out = 0.25, 0.31
    a_max = math.radians(105)
    steps = 28
    bm = b.bm
    bf, bv = set(bm.faces), set(bm.verts)
    rings = []
    for i in range(steps + 1):
        th = -a_max + 2 * a_max * i / steps
        rib = 0.5 + 0.5 * math.cos(th * 12)
        h_top = 0.62 + 0.26 * math.cos(th * (math.pi / 2) / a_max) ** 1.4 + 0.018 * rib
        ro = r_out + 0.012 * rib
        dx, dy = -math.cos(th), math.sin(th)
        z0 = seat - 0.09
        ring = [
            bm.verts.new((shell_cx + dx * r_in, y_c + dy * r_in, z0)),
            bm.verts.new((shell_cx + dx * ro, y_c + dy * ro, z0)),
            bm.verts.new((shell_cx + dx * ro, y_c + dy * ro, h_top - 0.02)),
            bm.verts.new((shell_cx + dx * (r_in + ro) / 2, y_c + dy * (r_in + ro) / 2, h_top)),
            bm.verts.new((shell_cx + dx * r_in, y_c + dy * r_in, h_top - 0.02)),
        ]
        rings.append(ring)
    n = len(rings[0])
    for i in range(steps):
        a, bb = rings[i], rings[i + 1]
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], bb[(j + 1) % n], bb[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    b._tag(bf, "mat_ms_chair")
    # piping along the shell rim
    # tapered rose-gold legs
    for sx, sy in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        top = (seat_cx + sx * 0.16, y_c + sy * 0.18, seat - 0.10)
        foot = (seat_cx + sx * 0.22, y_c + sy * 0.24, 0.0)
        b.rod(top, foot, 0.014, "mat_ms_rg", 8, r_end=0.009)
        b.cyl(0.013, 0.013, 0.008, (foot[0], foot[1], 0.004), "mat_ms_rg", 8)
    b.box((0.36, 0.40, 0.02), (seat_cx, y_c, seat - 0.11), "mat_ms_rg", bevel=0.006)
    return b.finish()


def build_tech_stool():
    t = P.TECH
    cx, cy, top = t["pelvis_x"] + STOOL_BACK_OFFSET, t["y"], t["seat_top"]
    b = Builder("nail_tech_stool")
    b.cyl(STOOL_SEAT_R, STOOL_SEAT_R - 0.006, 0.058, (cx, cy, top - 0.036), "mat_ms_leather", 16)
    b.cyl(STOOL_SEAT_R - 0.006, STOOL_SEAT_R - 0.03, 0.007, (cx, cy, top - 0.0035), "mat_ms_leather", 16)
    b.cyl(STOOL_SEAT_R + 0.004, STOOL_SEAT_R + 0.004, 0.014, (cx, cy, top - 0.072), "mat_ms_rg", 16)
    b.cyl(0.024, 0.024, top - 0.13, (cx, cy, (top - 0.08 + 0.05) / 2), "mat_ms_steel", 8)
    b.cyl(0.04, 0.032, 0.05, (cx, cy, 0.085), "mat_ms_rg", 8)
    for i in range(5):
        a = math.radians(36 + 72 * i)
        end = (cx + STOOL_BASE_R * math.cos(a), cy + STOOL_BASE_R * math.sin(a))
        b.rod((cx, cy, 0.085), (end[0], end[1], 0.06), 0.012, "mat_ms_rg", 6)
        rot = rot_z(math.degrees(a) + 90) @ rot_y(90)
        b.cyl(0.028, 0.028, 0.022, (end[0], end[1], 0.03), "mat_ms_wheel", 8, rot)
        b.box((0.03, 0.02, 0.012), (end[0], end[1], 0.056), "mat_ms_rg", rot_z=a)
    return b.finish()


def build_pillow():
    c = P.CUSTOMER
    b = Builder("nail_pillow")
    cx, cy = 2.725, c["y"]
    verts = b.box((0.12, 0.24, 0.024), (cx, cy, P.TABLE["top_z"] + 0.0012 + 0.012), "mat_ms_pillow", bevel=0.009, segments=3)
    # wedge: lower on the customer side so the forearm drapes over it
    x_front = cx - 0.06
    for v in verts:
        if v.co.z > P.TABLE["top_z"] + 0.012:
            k = max(0.0, min(1.0, (v.co.x - x_front) / 0.045))
            v.co.z -= 0.012 * (1 - k)
    return b.finish()


def build_uv_lamp():
    b = Builder("uv_lamp")
    cx, cy, z = 2.74, -0.86, P.TABLE["top_z"]
    b.box((0.20, 0.17, 0.012), (cx, cy, z + 0.006), "mat_ms_pearl", bevel=0.004)
    bm = b.bm
    bf, bv = set(bm.faces), set(bm.verts)
    rings = []
    segs = 12
    for i in range(segs + 1):
        a = math.pi * i / segs
        ring = []
        for half_x in (-0.1, 0.1):
            for r in (0.085, 0.075):
                ring.append(bm.verts.new((cx + half_x, cy + r * math.cos(a), z + 0.012 + r * 1.15 * math.sin(a))))
        rings.append(ring)
    for i in range(segs):
        a, c2 = rings[i], rings[i + 1]
        # ring order: [x0 outer, x0 inner, x1 outer, x1 inner]
        bm.faces.new((a[0], a[2], c2[2], c2[0]))
        bm.faces.new((a[1], c2[1], c2[3], a[3]))
        bm.faces.new((a[0], c2[0], c2[1], a[1]))
        bm.faces.new((a[2], a[3], c2[3], c2[2]))
    b._tag(bf, "mat_ms_pearl")
    lamp = b.finish()
    g = Builder("uv_lamp_light")
    g.box((0.16, 0.10, 0.004), (cx, cy, z + 0.012 + 0.075 * 1.15 - 0.006), "mat_ms_uv_glow")
    g.finish()
    return lamp


def build_desk_lamp():
    b = Builder("nail_desk_lamp")
    top = P.TABLE["top_z"]
    base = (3.015, -0.70)
    b.box((0.05, 0.05, 0.05), (base[0] + 0.012, base[1], top - 0.005), "mat_ms_rg", bevel=0.006)
    pts = [(base[0], base[1], top + 0.02), (base[0], base[1], 0.96), (2.975, -0.76, 1.06), (2.90, -0.85, 1.10), (2.83, -0.92, 1.08)]
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod(p0, p1, 0.009, "mat_ms_rg", 6)
    b.sphere(0.012, pts[1], "mat_ms_rg", u=6, v=4)
    head = Vector((2.80, -0.95, 1.05))
    rot = (Vector(pts[-1]) - head).to_track_quat("Z", "Y").to_matrix().to_4x4()
    b.cyl(0.05, 0.022, 0.065, head, "mat_ms_pearl", 16, rot)
    b.cyl(0.042, 0.042, 0.004, head - (Vector(pts[-1]) - head).normalized() * 0.03, "mat_ms_lamp_glow", 16, rot)
    return b.finish()


def build_tray():
    top = P.TABLE["top_z"]
    b = Builder("nail_tray")
    tx, ty = 2.70, -1.58
    b.box((0.22, 0.28, 0.006), (tx, ty, top + 0.003), "mat_ms_rg", bevel=0.002)
    for sx in (-1, 1):
        b.box((0.006, 0.28, 0.016), (tx + sx * 0.107, ty, top + 0.008), "mat_ms_rg")
    for sy in (-1, 1):
        b.box((0.22, 0.006, 0.016), (tx, ty + sy * 0.137, top + 0.008), "mat_ms_rg")
    z = top + 0.006
    # soak bowl with pink water
    b.cyl(0.045, 0.034, 0.036, (2.645, -1.515, z + 0.018), "mat_ms_porcelain", 12)
    b.cyl(0.04, 0.04, 0.002, (2.645, -1.515, z + 0.03), "mat_ms_water_pink", 12)
    # polish: rose / wine / nude + clear topcoat
    for (bx, by), body in zip(((2.735, -1.47), (2.775, -1.47), (2.735, -1.51), (2.775, -1.51)), ("mat_ms_b_rose", "mat_ms_b_wine", "mat_ms_b_nude", "mat_ms_glass")):
        b.cyl(0.016, 0.015, 0.042, (bx, by, z + 0.021), body, 8)
        b.cyl(0.008, 0.008, 0.03, (bx, by, z + 0.057), "mat_ms_b_cream" if body == "mat_ms_glass" else "mat_ms_oak_dark", 8)
    # brush cup with brushes
    b.cyl(0.028, 0.026, 0.07, (2.645, -1.655, z + 0.035), "mat_ms_porcelain", 12)
    for i, (dx, dy) in enumerate(((-0.01, -0.006), (0.008, -0.01), (0.0, 0.01), (0.012, 0.006))):
        p0 = Vector((2.645 + dx, -1.655 + dy, z + 0.03))
        p1 = p0 + Vector((dx * 2.5, dy * 2.5, 0.1))
        b.rod(p0, p1, 0.0035, "mat_ms_oak_dark" if i % 2 else "mat_ms_rg", 6)
        b.rod(p1, p1 + (p1 - p0).normalized() * 0.018, 0.004, "mat_ms_b_blush", 6, r_end=0.001)
    # nail file + clipper
    b.box((0.016, 0.13, 0.004), (2.745, -1.625, z + 0.002), "mat_ms_oak_dark", rot_z=math.radians(8))
    b.box((0.016, 0.055, 0.009), (2.785, -1.67, z + 0.0045), "mat_ms_steel", bevel=0.003)
    return b.finish()


def build_cart():
    b = Builder("nail_cart")
    cx, cy, w, d, h = 2.86, -0.36, 0.36, 0.28, 0.66
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = cx + sx * (w / 2 - 0.012), cy + sy * (d / 2 - 0.012)
            b.rod((px, py, 0.05), (px, py, h), 0.009, "mat_ms_rg", 8)
            b.sphere(0.022, (px, py, 0.024), "mat_ms_wheel", u=6, v=4)
    for zs in (0.28, h - 0.01):
        b.box((w, d, 0.02), (cx, cy, zs), "mat_ms_oak", bevel=0.004)
    b.rod((cx - w / 2 + 0.01, cy + d / 2 - 0.012, h + 0.04), (cx + w / 2 - 0.01, cy + d / 2 - 0.012, h + 0.04), 0.008, "mat_ms_rg", 8)
    for sx in (-1, 1):
        b.rod((cx + sx * (w / 2 - 0.012), cy + d / 2 - 0.012, h), (cx + sx * (w / 2 - 0.012), cy + d / 2 - 0.012, h + 0.04), 0.008, "mat_ms_rg", 8)
    for i in range(3):
        b.cyl(0.035, 0.035, 0.2, (cx - 0.1 + i * 0.1, cy, 0.29 + 0.045), "mat_ms_towel", 8, rot_x(90))
    for i, mat in enumerate(("mat_ms_b_lilac", "mat_ms_b_coral", "mat_ms_b_cream")):
        b.cyl(0.022, 0.02, 0.09, (cx - 0.1 + i * 0.05, cy - 0.06, h + 0.045), mat, 8)
        b.cyl(0.01, 0.01, 0.03, (cx - 0.1 + i * 0.05, cy - 0.06, h + 0.105), "mat_ms_rg", 6)
    b.box((0.12, 0.09, 0.05), (cx + 0.09, cy + 0.04, h + 0.025), "mat_ms_oak_dark", bevel=0.006)
    return b.finish()


def build_mirror():
    b = Builder("led_round_mirror")
    cx, cy, cz = P.WALL_X - 0.012, P.CUSTOMER["y"], 1.52
    along_x = rot_y(90)
    b.cyl(0.41, 0.41, 0.022, (cx, cy, cz), "mat_ms_rg", 32, along_x)
    b.cyl(0.38, 0.38, 0.006, (cx - 0.012, cy, cz), "mat_ms_mirror_gl", 32, along_x)
    b.torus(0.392, 0.011, (cx - 0.014, cy, cz), "mat_ms_mirror_led", along_x, seg_major=32, seg_minor=4)
    return b.finish()


BOTTLE_MATS = ["mat_ms_b_rose", "mat_ms_b_nude", "mat_ms_b_wine", "mat_ms_b_blush", "mat_ms_b_lilac", "mat_ms_b_coral", "mat_ms_b_mint", "mat_ms_b_cream"]


def build_polish_rack():
    b = Builder("wall_polish_rack")
    x_back, depth = P.WALL_X, 0.10
    y0, y1, z0, z1 = -2.42, -1.72, 1.02, 2.05
    xc = x_back - depth / 2
    for y in (y0, y1):
        b.box((depth, 0.014, z1 - z0), (xc, y, (z0 + z1) / 2), "mat_ms_rg")
    shelves = [1.05, 1.31, 1.57, 1.83]
    for k, zs in enumerate(shelves):
        b.box((depth, y1 - y0, 0.008), (xc, (y0 + y1) / 2, zs), "mat_ms_rg")
        b.rod((x_back - depth + 0.006, y0, zs + 0.03), (x_back - depth + 0.006, y1, zs + 0.03), 0.0045, "mat_ms_rg", 6)
        for i in range(7):
            by = y0 + 0.06 + i * ((y1 - y0 - 0.12) / 6)
            mat = BOTTLE_MATS[(i + k * 3) % len(BOTTLE_MATS)]
            b.cyl(0.017, 0.016, 0.05, (xc - 0.005, by, zs + 0.004 + 0.025), mat, 6)
            b.cyl(0.008, 0.008, 0.028, (xc - 0.005, by, zs + 0.004 + 0.064), "mat_ms_oak_dark", 4)
    b.box((depth, y1 - y0 + 0.014, 0.012), (xc, (y0 + y1) / 2, z1 - 0.006), "mat_ms_rg")
    b.box((0.006, y1 - y0, 0.02), (x_back - 0.003, (y0 + y1) / 2, z0 + 0.01), "mat_ms_rg")
    return b.finish()


def build_wall_shelf():
    b = Builder("nail_wall_shelf")
    x_back, depth = P.WALL_X, 0.12
    y0, y1, zs = -0.92, -0.44, 1.10
    xc = x_back - depth / 2
    b.box((depth, y1 - y0, 0.024), (xc, (y0 + y1) / 2, zs), "mat_ms_oak", bevel=0.004)
    top = zs + 0.012
    # vase with dried flowers
    vx, vy = xc - 0.005, -0.84
    b.cyl(0.03, 0.022, 0.12, (vx, vy, top + 0.06), "mat_ms_porcelain", 10)
    for i, (dx, dy, hgt) in enumerate(((0.0, 0.0, 0.2), (-0.02, 0.025, 0.17), (0.015, -0.03, 0.18), (-0.01, -0.012, 0.22), (0.02, 0.02, 0.16))):
        p0 = Vector((vx, vy, top + 0.1))
        p1 = Vector((vx + dx * 2, vy + dy * 2, top + 0.1 + hgt))
        b.rod(p0, p1, 0.003, "mat_ms_sage", 5)
        b.sphere(0.018 if i % 2 else 0.014, p1, "mat_ms_dried", scale=(1, 1, 1.4), u=6, v=4)
    # candle in a glass with a glow
    b.cyl(0.032, 0.032, 0.07, (xc, -0.70, top + 0.035), "mat_ms_candle", 10)
    b.sphere(0.008, (xc, -0.70, top + 0.082), "mat_ms_lamp_glow", scale=(1, 1, 1.8), u=8, v=6)
    # nail sample board leaning on the wall
    board_x = x_back - 0.03
    tilt = rot_y(-12)
    b.box((0.012, 0.16, 0.13), (board_x, -0.53, top + 0.066), "mat_ms_canvas", rot_z=0.0)
    for i in range(10):
        row, col = divmod(i, 5)
        b.box((0.004, 0.016, 0.024), (board_x - 0.008, -0.59 + col * 0.03, top + 0.10 - row * 0.05), BOTTLE_MATS[i % len(BOTTLE_MATS)], bevel=0.003)
    del tilt
    return b.finish()


def build_rug():
    b = Builder("nail_rug")
    cx, cy = P.STATION_ORIGIN
    b.cyl(1.10, 1.10, 0.012, (cx, cy, 0.006), "mat_ms_rug", 40)
    return b.finish()


def build_all():
    prepare_materials()
    built = [
        build_table(), build_customer_chair(), build_tech_stool(), build_pillow(), build_uv_lamp(), build_desk_lamp(),
        build_tray(), build_cart(), build_mirror(), build_polish_rack(), build_wall_shelf(), build_rug(),
    ]
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in built}
    print("built", tris, "total", sum(tris.values()))
    return built


if __name__ == "__main__":
    build_all()
