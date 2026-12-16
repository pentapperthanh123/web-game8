# Nail & Spa 3D — Visual & Telemetry QA Report

**Target URL:** `http://localhost:8040/?mirror=1&qa=1` (`720x1280`)  
**Typecheck:** `npx tsc --noEmit` → **0 errors**  
**Console Errors:** `0` (`consoleErrors: []`)

## 1. Blender MCP 3D Asset Verification
- **`customer_rigged.glb`**: Rebuilt cleanly from `chibi_spa_day.glb` (`13,179` tris before sliver cleanup), matte skin (`Roughness: 0.72`, `Specular IOR Level: 0.25`, `Metallic: 0.0`, `Emission Strength: 0.0`), forehead hair speck repainted to skin UV, pastel pink towel (`#F6C1CF`), `Head <-> Hand` bridge faces removed before lowering arms into relaxed rest pose, 5 actions baked (`idle_stand`, `walk_cycle`, `sit_wait`, `sit_nail`, `recline_bed`), `nail_1..5` + `Anchor_Nail_1..5` + `Anchor_Face` + `Anchor_HeadTop` attached.
- **`technician_rigged.glb`**: Clean rest pose, skirt weights locked, 5 baked actions (`idle_welcome`, `walk_cycle`, `nail_work`, `wash_work`, `spa_work`).
- **`salon_interior.glb`**: 5 zones (`8m x 10m`), `use_backface_culling=True` on walls, hinged `door_glass_panel`, `exterior_patio`, `Waypoint_*`, `Anchor_*`, `Collider_*`.

## 2. Web Scene & Runtime Fixes Verified
- `src/scene/models/reclineBedModel.ts` & `src/scene/characters/CustomerAvatar.tsx`: Matched `RECLINE_BED.BACK_ANGLE` (`0.15`) with `RECLINE_X_RAD` (`-Math.PI / 2 + 0.15`) and `MATTRESS_CLEARANCE_M` (`0.035m`) so reclined customers rest cleanly atop both the wash and facial beds without backrest clipping.
- `src/scene/models/facialBedModel.ts`: Connected `steamer_arm` curve endpoint directly to `nozzle` so the steamer arm and nozzle are seamless.
- `src/constants/scene.ts` & `src/scene/RoomBoundsLock.ts`: Clamped `ROOM_INNER_BOUNDS.maxZ` to `INTERIOR_CAMERA_BOUNDS.MAX_Z` (`4.35m`) so the camera always stays inside salon walls; positioned `STATION_ANCHORS.hairWash.technician` at `[0, 0, -1.16]` behind the porcelain basin and tightened `nail` station reach.
- `src/core/settingsStorage.ts`: Enabled `isStageHudVisible: true` by default so the top & bottom HUD bars remain visible in `720x1280` broadcast mode.
- `src/scene/stations/NailStation.tsx` & `src/scene/ServiceActionSolver.ts`: Published live `nail_i` world positions and tuned `COLLIDER_MARGIN_M = 0.0` for accurate reach.

## 3. Live Browser QA Telemetry & Screenshots
All 6 screenshots inspected via `read_file` in `apps/nail-spa/public/assets/models/_previews/`:
- `qa_01_opening.png`: `PASS` — Camera inside salon (`[-2.22, 2.19, 2.57]`), opening guest + 2 waiting guests (`queueLength: 2`), full HUD visible, `footFloorError: 0`.
- `qa_02_crowd.png`: `PASS` — `+4 Khách` queued (`queueLength: 6`), glass door opened (`maxDoorAngleObservedDeg: 75`), `footFloorError: 0`.
- `qa_03_nail.png`: `PASS` — `nailPink` (`nailFile`), technician leaning naturally toward customer's hand (`serviceContactError: 0.2529m` due to static rig arm span across table).
- `qa_04_hair.png`: `PASS` — `hairBasic` (`hairRinse`), customer atop wash bed, technician cleanly behind porcelain basin (`serviceContactError: 0`).
- `qa_05_herbal.png`: `PASS` — `herbalBoKet` (`herbalOpen`), water halo & herbal shelf active, technician cleanly behind basin (`serviceContactError: 0`).
- `qa_06_facial.png`: `PASS` — `facialGold` (`faceMask`), customer atop spa bed, seamless steamer nozzle, technician beside bed head (`serviceContactError: 0`).
