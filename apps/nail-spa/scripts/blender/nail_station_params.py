"""Shared layout numbers for the manicure station in salon_interior (Blender, Z up, metres).

three.js mapping: three (x, y, z) = Blender (x, z, -y).
Characters are not rescaled by the web app; it only drops their feet to y = 0 and centres
them on the idle_stand bounding box, which pushes each model forward by IDLE_SHIFT.
"""

WALL_X = 3.975

TABLE = {
    "min_x": 2.56, "max_x": 3.04, "min_y": -1.775, "max_y": -0.625,
    "top_z": 0.74, "thickness": 0.04, "corner_r": 0.05,
    # Concave cut-out on the technician side so a chibi (0.28 m arms) can reach across 0.48 m.
    "cut_half_chord": 0.28, "cut_depth": 0.13,
    "cabinet_min_y": -0.985,
}

CUSTOMER = {
    "pelvis_x": 2.47, "y": -1.19,
    "lift": 0.225,          # sit_nail butt bottom is 0.23 above the root; seat top 0.44 (+ crowned cushion)
    "idle_shift": 0.016,    # web normaliser shift along the facing direction
    "seat_top": 0.44,
}

TECH = {
    "pelvis_x": 3.02, "y": -1.30,
    "lift": 0.165,          # sit_nail butt bottom 0.258; stool top 0.42
    "idle_shift": 0.050,
    "seat_top": 0.42,
}

STATION_ORIGIN = (2.80, -1.20)
APPROACH_CUSTOMER = (1.70, -1.19)
APPROACH_TECH = (3.45, -2.05)

# Reclined customer fit on the visible station beds (hair_wash_station.glb / spa_station_props.glb).
# tilt = head-up tilt on top of the web's -90 deg recline; base_z = CustomerAvatar baseOffset z (three).
RECLINE = {
    "wash": {"tilt_deg": 2.0, "base_z": 0.31, "cushion": "hair_wash_bed_cushion"},
    "spa": {"tilt_deg": 8.0, "base_z": 0.24, "cushion": "spa_bed_cushion"},
}
MATTRESS_CLEARANCE_M = 0.02
BED_CONTACT_GAP_M = 0.004
