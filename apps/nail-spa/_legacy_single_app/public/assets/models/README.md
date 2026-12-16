# Nail & Spa — 3D models

The app loads these files at runtime. Anything missing falls back to the procedural
stylized model in `src/scene/models/` (same object names), so the app runs without them.

| File | Tris | Contents |
|---|---|---|
| `technician_rigged.glb` | 13.7k | Skinned technician (pastel pink/cream apron), 22 bones: `Root`, `Pelvis`, `Spine`, `Chest`, `Neck`, `Head`, `Shoulder.L/R`, `UpperArm.L/R`, `Forearm.L/R`, `Hand.L/R`, legs; sockets `Socket_Hand.L/R`. 17 work clips: `idle_welcome`, `nail_prep`, `nail_file`, `nail_paint`, `nail_detail`, `nail_cure`, `nail_showcase`, `wash_rinse`, `wash_massage`, `wash_acupressure`, `wash_halo_rinse`, `wash_warm_towel`, `wash_dry`, `spa_steam`, `spa_mask`, `spa_massage`, `spa_finish`; plus `idle`, `walk`. |
| `customer_rigged.glb` | 12.5k | Skinned customer in a spa robe (shoulders/chest covered, hidden skin under the robe removed). Hold clips `pose_recline`, `pose_nail_sit`, `pose_stand`; morph targets `face_relax` (closed eyes + blush), `face_smile`, `face_happy` on `face_expressions`; nails `nail_1`…`nail_5` (roughness 0.08, clearcoat 1); anchors `Anchor_HeadTop`, `Anchor_Face`, `Anchor_Eye.L/R`, `Anchor_Nail_1…5`. |
| `salon_interior.glb` | 18.0k | Room shell, reception, lounge, partitions and the **manicure corner** (built by `scripts/blender/build_nail_station.py`): 1.15×0.48×0.74 m stone-top `manicure_table` with a rose-gold dust grate and a cut-out for the technician, 3-drawer cabinet, pink shell armchair `nail_customer_chair` (seat 0.44 m), 5-wheel `nail_tech_stool` (0.42 m), `nail_pillow`, `uv_lamp` / `uv_lamp_light`, `nail_desk_lamp`, `nail_tray`, `nail_cart`, `led_round_mirror`, 4-tier `wall_polish_rack` (Z 1.05–2.05 m), `nail_wall_shelf`, round `nail_rug`; anchors `Anchor_NailCustomer`, `Anchor_NailTech`, `Anchor_NailHandTarget`, `Approach_NailCustomer`, `Approach_NailTech`; `Collider_Auto_*` boxes; hidden mattress-top markers `hair_wash_bed_cushion` / `spa_bed_cushion`. Checked by `scripts/blender/audit_salon.py` (geometry, contact, corridors) and `render_audit.py` (`_previews/audit_*.png`). |
| `nail_station.glb` | 1.6k | *Legacy — no longer rendered: the manicure corner lives in `salon_interior.glb`; only the model-source summary still reads it.* |
| `hair_wash_station.glb` | 6.8k | `hair_wash_station`: `hair_wash_bed` with an integrated porcelain basin (Ø 0.62 m, 0.28 m deep), `neck_pillow`, `water_surface`, rose-gold `water_halo_ring`, docked `tool_shower_head`; 3-tier `hair_wash_shelf` with `bottle_boket` (amber), `bottle_sachanh` (yellow-green), `bottle_hoahong` (pastel pink), herbal bowl, wooden ladle, `prop_warm_towel`, towels, basket; anchors `Anchor_CustomerLie`, `Anchor_TechStand`, `Anchor_BasinCenter`, `guest_head_anchor`, `faucet_tip`. |
| `spa_station_props.glb` | 4.2k | Two groups. `facial_station`: reclined facial bed, headrest, steamer (`steamer_nozzle`), anchors `Anchor_CustomerLie`, `Anchor_TechStand`. `spa_tools`: `tool_shower_head`, `tool_hair_dryer`, `tool_nail_file`, `tool_nail_brush`, `prop_cucumber`, `prop_gold_mask`, `flower_petal`. |
| `characters/spa_tech.vrm` | – | Optional VRM technician (character "VRM Chibi"). |
| `_previews/*.png` | – | 512×512 check renders: characters, poses, expressions, the three stations. |

Conventions: +Y up, 1 unit = 1 m, scale/rotation applied, characters 1.15 m tall with the
origin at the heels. Hand tools have their origin at the grip and the working end along −Z.
three.js strips `.` from node names on load (`Socket_Hand.R` → `Socket_HandR`); look nodes up
with `findRigNode` (`src/core/rigNames.ts`).

## Rebuilding

The GLBs were built from the source scans `chibi_blonde_office_boss.glb` and
`chibi_spa_day.glb` by the Node pipeline in `scripts/modelkit/`. It has its own
`package.json` and is not part of the pnpm workspace:

```
cd apps/nail-spa/scripts/modelkit
npm install
node decimate.mjs ../../public/assets/models/chibi_blonde_office_boss.glb boss 11800
node decimate.mjs ../../public/assets/models/chibi_spa_day.glb spa 11000
node buildTechnician.mjs
node buildCustomer.mjs
node buildProps.mjs        # bundles the app's station builders → the three station GLBs
```

`server.mjs` and `shoot.mjs` render headless check images with the viewer in `viewer/`
(port 8799; needs the Playwright chromium-1140 build).

`scripts/build_all_spa_assets.py` is the Blender pass: it imports the five GLBs, checks the
budgets and the node / clip / shape-key names the app uses, can clean the static furniture
(`--cleanup-furniture`: Merge by Distance 0.0005, recalculated normals, Shade Smooth + Weighted
Normal) and renders `_previews/blender_*.png` at 512 px with EEVEE Next / EEVEE / Workbench:

```
blender --background --factory-startup --python scripts/build_all_spa_assets.py -- [--cleanup-furniture] [--skip-render]
```

Blender could not be run on the build machine, so the `blender_*.png` previews do not exist yet;
the other `_previews` images come from the three.js viewer (`shoot.mjs`).

## Salon interior pipeline (Blender 5.3)

`scripts/blender/` rebuilds and checks the manicure corner of `salon_interior.glb`:

| File | Role |
|---|---|
| `nail_station_params.py` | Shared numbers: table, seats, anchors, recline fit (mirrored in `src/constants/scene.ts`). |
| `build_nail_station.py` | Builds the manicure corner meshes. |
| `audit_salon.py` | Round 1: tri budgets, origins, normals, contacts, penetrations, corridors, recline body profile → `AUDIT_JSON`. |
| `fix_salon_scene.py` | Auto-fixes from the audit (anchors, cushions, colliders, decimation). |
| `render_audit.py` | Round 2: EEVEE renders `_previews/audit_*.png`. |
| `export_salon.py` | Saves `scenes/salon_scene.blend` and exports `salon_interior.glb`. |
| `bl_socket.py` | Runs the above in a live Blender through the blender-mcp addon (port 9876). |
| `headless.py` | Runs one script with `blender -b` when the addon is not connected. |
| `scenes/` | `salon_scene.blend` (current working scene), `salon_scene_before.blend` (before the manicure rebuild). |
| `backup/original/` | GLBs as they were before the rebuild. |

```
cd apps/nail-spa/scripts/blender
python bl_socket.py fix-loop && python bl_socket.py render && python bl_socket.py export
```

Round 3 (browser) lives in `scripts/qa/`: start `pnpm dev:server` and the nail-spa dev server, then
`npm install && node shoot_web.mjs all` writes `_previews/web_*.png` and fails on any console error.
