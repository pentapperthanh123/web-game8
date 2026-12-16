"""Walkway widths of salon_interior (run inside Blender): for every Approach_* / Waypoint_* marker, the
narrowest free width on the widest route from Approach_Door_Inside (a max-min path over a 5 cm grid).

Obstacles are the Collider_Auto_* boxes plus the walls. The last 0.45 m around each marker is ignored:
markers sit next to furniture on purpose (the characters dock from there).
"""
import heapq
import math

import bpy
from mathutils import Vector

CELL = 0.05
MIN_X, MAX_X, MIN_Y, MAX_Y = -4.0, 4.0, -4.8, 5.0
START = "Approach_Door_Inside"
ARRIVAL_IGNORE_M = 0.45
TARGET_PREFIXES = ("Approach_", "Waypoint_Reception", "Waypoint_Hallway", "Waypoint_Wash")


def boxes():
    out = []
    for o in bpy.data.scenes["Scene"].collection.objects:
        if not o.name.startswith("Collider_Auto_") or o.type != "MESH":
            continue
        cs = [o.matrix_world @ v.co for v in o.data.vertices]
        out.append((o.name, min(c.x for c in cs), min(c.y for c in cs), max(c.x for c in cs), max(c.y for c in cs)))
    return out


def clearance_grid(obstacles):
    cols = int(round((MAX_X - MIN_X) / CELL))
    rows = int(round((MAX_Y - MIN_Y) / CELL))
    grid = [[0.0] * cols for _ in range(rows)]
    for r in range(rows):
        y = MIN_Y + (r + 0.5) * CELL
        for c in range(cols):
            x = MIN_X + (c + 0.5) * CELL
            d = min(x - MIN_X, MAX_X - x, y - MIN_Y, MAX_Y - y)
            for _, x0, y0, x1, y1 in obstacles:
                dx = max(x0 - x, 0.0, x - x1)
                dy = max(y0 - y, 0.0, y - y1)
                d = min(d, math.hypot(dx, dy))
            grid[r][c] = d
    return grid, cols, rows


def widest_route_width(grid, cols, rows, start, goal):
    """Max over paths of the min clearance (x2 = free width); cells near the goal are not limiting."""
    def cell(p):
        return (min(rows - 1, max(0, int((p.y - MIN_Y) / CELL))), min(cols - 1, max(0, int((p.x - MIN_X) / CELL))))

    s, g = cell(start), cell(goal)
    best = {s: grid[s[0]][s[1]]}
    heap = [(-best[s], s)]
    while heap:
        neg, (r, c) = heapq.heappop(heap)
        width = -neg
        if (r, c) == g:
            return round(2 * width, 3)
        if width < best.get((r, c), -1):
            continue
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if not (0 <= nr < rows and 0 <= nc < cols):
                continue
            y, x = MIN_Y + (nr + 0.5) * CELL, MIN_X + (nc + 0.5) * CELL
            near_goal = math.hypot(x - goal.x, y - goal.y) < ARRIVAL_IGNORE_M
            near_start = math.hypot(x - start.x, y - start.y) < ARRIVAL_IGNORE_M
            local = 9.0 if (near_goal or near_start) else grid[nr][nc]
            w = min(width, local)
            if w > best.get((nr, nc), -1):
                best[(nr, nc)] = w
                heapq.heappush(heap, (-w, (nr, nc)))
    return 0.0


def run():
    obstacles = boxes()
    grid, cols, rows = clearance_grid(obstacles)
    start = bpy.data.objects[START].matrix_world.translation
    report = {}
    for o in bpy.data.scenes["Scene"].collection.objects:
        if o.type == "EMPTY" and o.name.startswith(TARGET_PREFIXES) and o.name != START:
            report[o.name] = widest_route_width(grid, cols, rows, start, o.matrix_world.translation)
    print("CORRIDOR_JSON", dict(sorted(report.items(), key=lambda kv: kv[1])))
    return report


if __name__ == "__main__":
    run()
