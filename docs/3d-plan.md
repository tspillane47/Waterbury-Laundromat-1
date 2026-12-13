# 3D twin plan

The twin is a realistic view of the same store the SVG plan already describes. Layout, painted numbers, facing, and FasCard ids stay in `data/machines.js`. The SVG page on `/machines` remains the fallback and is not removed in these phases.

Status colors, for every phase that shows live or sample status:

| Shown state | Rule | Customer label |
| --- | --- | --- |
| Blue | Running, more than 10 minutes left | Minutes left, for example "24 min" |
| Amber | Running, 10 minutes or less left | Minutes left, for example "6 min" |
| Green | Idle, and it has been idle for at least 10 minutes | Open |
| Just finished | The machine was running and has just gone idle | Just finished |
| Gray | Unknown, coin only, or no row in the payload | No live status |
| Red | FasCard offline, or `outOfService: true` on the machine record | Offline. Say "Out of service" only when the data flag is set |

Coin only machines are never shown as Open. FasCard idle does not prove the drum is empty, so a fresh idle after a running cycle stays on "Just finished" for a short time (about 3 minutes) before it can become Open. That memory lives in the browser. The API does not send a finished time today, and this plan does not add one.

The current SVG plan uses a 5 minute "almost done" estimate and does not use these colors. Leave that page alone until a phase explicitly replaces its tilted view.

## Phase 1. Audit and proof of concept

Done in this branch before any store wide model.

Acceptance:

- `docs/3d-audit.md` answers how the plan, the registry, and `/api/status` work, and records the Three.js recommendation.
- `poc-3d.html` is not linked from the nav or the sitemap, and it sends `noindex`.
- One white 20 lb washer and one stacked dryer, procedural, with a stainless material switch on the washer.
- Orbit, pinch zoom, pan, reset, overhead, and perspective.
- Washer and each dryer pocket select on their own, with a soft glow and no box.
- Five sample states, minutes on running machines, drum turns only while running.
- `?force2d=1` and a browser without WebGL2 never download the Three.js file.
- Bundle, triangles, draw calls, and frame rate are measured and written down.
- No existing page, API, or machine value changes. Nothing from `images/Store map/` is committed.

## Phase 2. Model library and top-down camera

Done on this branch. The test page is `poc-3d-phase2.html`. It is not in the nav or the sitemap, and it sends `noindex`.

What the page shows:

- All 37 machines from `data/machines.js` on a plain dark gray floor. No walls. Walls stay in phase 3.
- One procedural builder per type, driven by the machine record: size, brand, facing, stack, and type. Front loaders scale with `sizeLb`. Stacked dryer pockets match the phase 1 cabinet, with one control band between the doors.
- A single dryer builder exists. The registry has no single dryers, so the page places none.
- Fixtures that are actually in the data: soap, change, office, the L counter, chairs, armchairs, the table, a low storefront strip, the entrance, and the plan labels. No invented kiosk.
- A number plate on the top face, bottom right, the same corner the flat plan uses. Stacked pockets split that top in half.
- `setStatus(id, state, minutesLeft)` paints the top edge and the door. Blue is running, amber is 10 minutes or less, green is Open, gray is unknown or coin only, red is offline. Coin only machines stay gray. A running door has a blue fill that follows minutes left over the cycle estimate.
- The camera opens straight down, framed to the whole floor on a phone and on a desktop. The first vertical drag eases to about 55 degrees over 600 ms, then orbit, pinch, and pan take over. Top view and Reset return to the flat start. A second tap in the same spot does too. `prefers-reduced-motion` snaps.
- Tapping a machine shows a small popover with status and time left. The page does not scroll.
- The test page has sample buttons: all idle, random mix, all running, one offline.
- The view redraws only when the camera moves, a status changes, or a transition is running. `?perf=1` and `?force2d=1` still work. `?force2d=1` does not download Three.js.

Files:

- `poc-3d-phase2.html`, `assets/three/phase2.css`, `assets/three/phase2-boot.js`
- `assets/three/storeView.js`, `storeMath.js`, `storeMaterials.js`, `cameraRig.js`
- `assets/three/models/frontLoader.js`, `stackDryer.js`, `singleDryer.js`, `doorKit.js`, `topFrames.js`, `numberLabels.js`, `fixtures.js`, `geos.js`, `instanceUtil.js`
- `tools/three-build/entry.js` and `assets/vendor/three.min.js`, rebuilt so the bundle exports `InstancedMesh`

Measured in headless Chrome on this Mac, 13 Dec 2026. This is a desktop GPU, not a phone.

| View | Pixel ratio | Draws | Triangles | fps while the camera eased |
| --- | --- | --- | --- | --- |
| 1280 x 800 | 1 | 46 | 33,370 | 60 |
| 390 x 844 | 2 | 46 | 33,370 | 62 |

The scene is 21 washers, 8 dryer stacks, 0 single dryers, 19 fixture meshes. Load of the view module was about 50 to 150 ms. A physical mid range phone was not in the test, so the 50 fps phone target is not confirmed.

Problems found:

- Finish is not in the data. The page treats Wascomat, and Speed Queen at 40 lb and up, as brushed steel. Huebsch and the smaller Speed Queens stay white. Phase 3 should confirm that with the owner.
- The entrance record has no `y`. The slab uses the same street edge as the flat plan (`floor.y + floor.h`). The storefront is a low glass strip, not a wall.
- Dryer number plates are small in the full store frame. They read clearly once the view is closer. Washer numbers read in the full frame.
- The fps overlay used to fall after the camera stopped, because an idle on demand loop draws no frames. It now ignores those gaps and reports the rate while frames are actually drawing.

## Phase 3 readiness

The machines, fixtures, scale (`0.01` m per diagram unit), and facing helpers already match the registry. Phase 3 should add walls around `floorBounds` without moving those objects. Keep the same camera fit, and add a little margin so a wall does not clip the frame. `setStatus` is the seam for live data in phase 4. Do not fetch `/api/status` until that phase. Confirm the steel assumption before locking materials. Entrance height and the window strip are placeholders.

## Phase 3. Room shell and exact layout

Done on this branch. The test page is `poc-3d-phase3.html`. It is not in the nav or the sitemap, and it sends `noindex`. Phase 2 stays as it was.

The room footprint is one config in `assets/three/room.js`, taken from `window.FLOOR` (scale `0.01` m per diagram unit):

| | Diagram | Meters |
| --- | --- | --- |
| Room | x 32, y 44, w 936, h 1088 | 9.36 by 10.88, origin at 0.32, 0.44 |
| Open floor | x 50, y 62, w 900, h 1052 | 9.00 by 10.52, origin at 0.50, 0.62 |
| Wall thickness | room edge to floor edge, 18 units | 0.18 |

Cutaway heights, easy to change in that same config: side and back walls 1.15 m, wood wainscot 0.46 m, white trim 0.04 m. The front storefront is taller, 1.85 m, with a 0.16 m sill and glass up to 1.52 m. These heights are a low cutaway, not a measured ceiling. The wall nearest the camera drops when the view is tilted, so it does not block the room. Overhead, every wall stays up. The camera bounds include the outer room plus 0.22 m, so the top view fits the front wall on a phone and on a desktop.

The floor is gray tile with grout, a light gloss, and warm light pools. A cool pool sits inside the front glass. Contact shadows are flat circles, not shadow maps. Status colors stay on unlit materials, so the blue walls do not tint them.

The storefront and the closed entry door use the `storefront` and `entrance` records. The door has no `y` in the data, so it sits on the street edge of the open floor, the same place the flat plan uses. Plan labels are text, not objects, so this page does not draw them.

`?overlay=1` draws the machine, floor, and room outlines in the top view. The console reports `layout check: 0 differences` for all 37 machines against `x`, `y`, `w`, and `h`.

Files:

- `poc-3d-phase3.html`, `assets/three/phase3-boot.js`, `assets/three/room.js`, `assets/three/roomView.js`

Measured in headless Chrome on this Mac, 13 Dec 2026. This is a desktop GPU, not a phone.

| View | Pixel ratio | Draws | Triangles | fps while the camera eased |
| --- | --- | --- | --- | --- |
| 1280 x 800, overlay on | 1 | 64 | 35,888 | 62 |
| 390 x 844 | 2 | 63 | 34,016 | 62 |

`?force2d=1` does not download Three.js. A physical mid range phone was not in the test.

Suggested additions, visible in the store photos and not added, because they are not in `data/machines.js`:

- Drop ceiling and the fluorescent panels
- Wall mural, bubble graphics, the painted clothesline, and the name on the glass
- Wall fans, the wall clock, and the window air conditioners
- Lost and found sign and the other posted notices
- The interior white door and the small windows on the back wall (the data has an office box, not a door)
- Floor mats, the hanging plant, magazines, and the trash can
- The security camera and the folding rack above the counter
- Printed graphics on the soap and change machines (the boxes themselves are already in the scene)

## Phase 4 readiness

`setStatus(id, state, minutesLeft)` on the phase 3 page is the seam. Do not fetch `/api/status` until phase 4. Join rows on `fascardId`. Coin only machines already stay gray inside `resolveStatus`. "Just finished" is still not implemented. The poll rules below stay the same. Status colors are unlit, so a live update will not pick up the wall color.

## Phase 4. Live status

Connect the twin to the same `/api/status` the SVG page uses. Do not change the function.

Acceptance:

- Poll on load and every 30 seconds while visible. Stop when hidden. Ignore a payload that is not `ok`, or whose `updatedAt` is older than 3 minutes.
- Join on `fascardId`, never on painted number.
- Colors follow the table at the top of this plan. Coin only stays gray.
- "Just finished" uses a local timer after a machine leaves `running`. It does not require a new API field.
- Minutes count down from `finishAt` and `serverTime`, same idea as `remainingMinutes` in `floorplan.js`.
- A failed fetch leaves machines gray rather than inventing Open.

## Phase 5. Customer interface

The view a customer would actually use, still behind a review before it replaces Tilted.

Acceptance:

- Tap selects one washer or one dryer pocket. The existing popover content (number, size, price, status) can move to a panel that does not cover the machine.
- Reset, overhead, and a default aisle view. Orbit stays available.
- Labels are readable at phone width. Tap targets stay at least 44 px.
- Copy has no em dashes. No claim that a machine is empty unless the rules above say Open.
- The SVG flat plan remains one tap away.

## Phase 6. Performance and fallback

Acceptance:

- On demand rendering, pixel ratio cap, hidden tab pause, and dispose stay in place on the full scene.
- A mid range phone class budget: at least 30 fps with the full room, or the page offers the SVG plan instead of dropping frames.
- `?force2d=1`, no WebGL2, and a failed shader compile show the fallback and do not keep a broken canvas on screen.
- Optional pre rendered wide shot only if the full scene misses the phone budget. It would be a fixed camera with HTML status labels. It would not replace selection of a single pocket.

## Phase 7. Optional extras

Only after the twin is accepted.

- `outOfService` on a machine in the data file, shown as "Out of service".
- A quieter "almost done" treatment inside the amber state.
- Measured store dimensions replacing the diagram scale, once someone measures the room.
- Nothing in this phase is required for the customer view.

## Out of scope until a later explicit request

Replacing the flat SVG, editing FasCard credentials, adding a Vercel build, or copying files out of `images/Store map/`.
