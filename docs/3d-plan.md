# 3D twin plan

The twin is a realistic view of the same store the SVG plan already describes. Layout, painted numbers, facing, and FasCard ids stay in `data/machines.js`. The SVG page on `/machines` remains the fallback and is not removed in these phases.

Status colors, for every phase that shows live or sample status:

| Shown state | Rule | Customer label |
| --- | --- | --- |
| Blue | Running, more than 10 minutes left | Minutes left, for example "24 min" |
| Amber | Running, 10 minutes or less left | Minutes left, for example "6 min" |
| Green | Idle | Not running |
| Just finished | The machine was running and has just gone idle | Just finished |
| Gray | Unknown, missing from the feed, or coin only | "Status unavailable", or "Coin only, status not tracked" |
| Red | FasCard offline, or `outOfService: true` on the machine record | Offline |

Coin only machines are never shown as Not running. FasCard idle does not prove the drum is empty. A "Just finished" hold is not in the 3D scene yet. The API does not send a finished time today, and this plan does not add one.

The 3D scene never says Open or Available for idle, because idle does not mean the machine is empty. The current SVG plan uses a 5 minute "almost done" estimate and does not use these colors. Leave that page alone until a phase explicitly replaces its tilted view.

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

## Front gap

The 3D room used to leave a long empty stretch between the front seating and the first washer row. In `data/machines.js` units (100 units = 1 m = 3.28 ft):

| | Units | Feet |
| --- | --- | --- |
| Inside face of the front wall to the front edge of washers 1 to 4 | 370 | 12.1 |
| Back edge of the armchairs to that same washer edge | 260 | 8.5 |

The flat plan draws those same coordinates, so the 2D page has the same gap. The reference map image is marked not to scale and looks tighter than the numbers. The photos show dryers 15 and 16 already at the front window, with a walkway of several feet between the armchairs and washers 1 to 4, not an empty hall.

`layoutFrontShift` in `assets/three/layoutShift.js` moves the machine block toward the street without editing `data/machines.js`. The default is 30 units (1.0 ft). Soap, change, and the office move with the block, and the back wall comes forward by the same amount, so the back aisle stays as it was. The counter, chairs, windows, and door stay. The slider stops at 34. Past that, dryers 13 to 16 would cross the glass. A one-machine-depth gap in front of the chairs would need about 178 units, which the photos do not support and the front dryers cannot spare.

`?tune=1` on the phase 3, 4, and 5 pages shows the slider and a Copy value button. `?overlay=1` logs `layout shift: 30 units toward the front` and `layout check: 0 differences`. The outlines include that shift, so the 30 units are not counted as a mismatch. `machines.html` has no 3D view, so it has no slider.

## Phase 4 readiness

`setStatus(id, state, minutesLeft)` on the phase 3 page is the seam. Do not fetch `/api/status` until phase 4. Join rows on `fascardId`. Coin only machines already stay gray inside `resolveStatus`. "Just finished" is still not implemented. The poll rules below stay the same. Status colors are unlit, so a live update will not pick up the wall color.

## Phase 4. Live status

Done on this branch. The test page is `poc-3d-phase4.html`. It is not in the nav or the sitemap, and it sends `noindex`. Phases 2 and 3 stay as they were. `api/status.js` was not changed.

The client is `assets/three/statusClient.js`. It fetches `GET /api/status` on load and every 30 seconds while the tab is visible, pauses while hidden, and fetches again as soon as the tab is visible. A request times out after 8 seconds. A bad payload or a thrown error stays out of the render loop.

The response used today is `ok`, `updatedAt`, `serverTime`, and `machines[]` with `id`, `state`, `minutesLeft`, and `finishAt` when a finish time is still ahead. `id` is the FasCard id. Each machine is joined with `fascardId` from `data/machines.js`. The client does not hardcode painted numbers. Washers 19, 20, and 21 and dryers 9 through 16 pick up the ids already stored on those records.

Stale rules:

- The last good payload is kept.
- A failed fetch keeps showing that payload and marks the badge stale.
- If the payload is older than 2 minutes, or there has never been a good fetch, every tracked machine is gray with "Status unavailable".
- Between fetches, minutes left count down locally. When `finishAt` is present on a running row, the countdown uses that time and `serverTime`. A finish time in the past on an idle row is not shown as running.
- The corner badge says "Live. Updated X sec ago" with a green dot, or "Offline data, last updated X min ago" when the feed is stale.

Labels: running is blue, or amber at 10 minutes or less, with "X min left". Idle is green "Not running". Offline, including `outOfService` on the record, is red "Offline". Unknown or missing is gray "Status unavailable". Coin only machines stay gray: "Coin only, status not tracked".

`DRYER_STATUS_TRUSTED` at the top of `statusClient.js` defaults to true. Set it to false and every card dryer turns gray with "Dryer status not available". Coin dryers stay on the coin only line. Dryers that have never reported running still follow the same rules. An idle dryer says "Not running".

The door fill is an estimate. The feed has no start time, so the level is minutes left divided by the longest minutes left seen for that machine during the current cycle, and it falls back to `TYPICAL_CYCLE_MINUTES` in the same file. The level eases to the new value. Exact fill needs a `startAt` field in the API later.

`?mock=1` feeds a mix of running, amber, idle, offline, and missing rows through that same client. `?mock=stale` simulates a failed feed with data already 3 minutes old. With no flag, a local page that cannot reach `/api/status` goes gray. The status buttons from phase 2 show only for `?mock=1` or `?demo=1`. On the Vercel preview, the real `/api/status` is used with no flag.

A check of all 37 machines on `?mock=1` resolved every one: 12 coin only, and the other 25 each had a status. Washer 21 (FasCard 22) came back running. Dryer 9 (FasCard 109) came back unavailable because that mock row is omitted, which is the missing-feed case, not a lookup by painted number 9.

Measured in headless Chrome on this Mac, 13 Dec 2026, with `?mock=1` and `?perf=1`. This is a desktop GPU, not a phone.

| View | Pixel ratio | Draws | Triangles | fps while the camera eased |
| --- | --- | --- | --- | --- |
| 1280 x 800 | 1 | 63 | 34,064 | 60 |
| 390 x 844 | 2 | 63 | 34,064 | 62 |

Files: `poc-3d-phase4.html`, `assets/three/phase4-boot.js`, `assets/three/phase4.css`, `assets/three/statusClient.js`, `assets/three/liveView.js`.

## Phase 5 readiness

The live colors, the popover (number, size, status, time left, and the price already on the machine record), and `getStatus(machineId)` are in place. Phase 5 is the customer view: filters, a list, and a details panel with photos. Do not fetch a new status shape for that. Keep the coin only and "Not running" rules. The flat SVG plan stays one tap away.

## Phase 5. Customer interface

Done on this branch. The test page is `poc-3d-phase5.html`. It is not in the nav or the sitemap, and it sends `noindex`. Phases 2, 3, and 4 stay as they were. `api/status.js` and `data/machines.js` were not changed.

The page is the customer chrome on top of the phase 4 scene: summary, filters, a map or list, and a details panel. Status still comes from `statusClient.js`. Idle is "Not running". Coin only stays "Coin only, status not tracked". The words Open and Available are not used.

Summary, at the top: "Washers: X not running, Y running" and the same for dryers. Not running means idle only. Running includes the amber state (10 minutes or less). Coin only, offline, and unknown are in neither count, so the two numbers do not add up to every machine. "Next washer done in N min" (or dryer) shows the soonest running machine and hides when nothing is running. The phase 4 Live badge stays.

Filters are one scrolling row of chips: All, Washers, Dryers, Not running, Running, Card accepted, Coin only. Type, status, and payment each keep one choice, and the choices combine. Size opens a small sheet: 20 lb, 30 lb, 40 lb and up, from `sizeLb`. Machines that do not match are dimmed, not removed, so the room stays readable. Matches get a lighter rim. The line under the chips says "6 machines", or "1 machine". If none match, the map and the list say "No machines match. Try a different filter."

List versus sheet: tapping a list row does both. It switches to the map, eases the camera onto that machine, and opens the details panel. The map shows where it is. The panel has the facts. On a phone the panel is a bottom sheet about 45 percent of the screen, so the 3D view stays visible above it. Drag the handle down, tap Close, or press the phone Back button to dismiss it. Back uses a history entry, so the first press closes the sheet and the next press leaves the page. On a desktop the same panel sits on the right. Escape closes it too. `prefers-reduced-motion` snaps the camera instead of easing. Top view, Reset, and the swipe-to-tilt start are unchanged.

The list is one row per machine: painted number, type, size, a status dot plus the status words, time left, and the price already stored on the machine. Sort is Time left (soonest running first, then not running, then the rest), Number, or Size. The list does not need WebGL. `?force2d=1` opens on the list, does not download Three.js, and still filters, sorts, and opens the sheet. The text message link works there too.

Details: painted number, type, size, brand, status words and color, time left, the price table from `prices`, card or coin, and the row or stack position. A "good for" line renders only when the machine record has `goodFor`. No record has that field today, so the line is absent. Do not invent one. "Report a problem" is an `sms:` link to +1 802 391 4447 with the machine name filled in.

Photos live in `data/machine-photos.js`. Each slot is a type, size, and brand, with `src` pointed at `images/machines/` once a real photo exists. Every `src` is empty for now. The panel shows "Photo coming" instead of a broken image. Nothing from `images/Store map/` is used.

Filtering and selecting repaint the existing machines. They do not rebuild the scene. `?perf=1` still works.

Measured in headless Chrome on this Mac, 13 Dec 2026, with `?mock=1`, `?perf=1`, and the details panel open, while the camera moved. This is a desktop GPU, not a phone.

| View | Pixel ratio | Draws | Triangles | fps |
| --- | --- | --- | --- | --- |
| 1280 x 800, side panel open | 1 | 52 | 33,948 | 60 |
| 390 x 844, bottom sheet open | 2 | 48 | 33,900 | 60 |

Files: `poc-3d-phase5.html`, `assets/three/phase5-boot.js`, `assets/three/phase5.css`, `assets/three/customerState.js`, `assets/three/customerChrome.js`, `assets/three/customerView.js`, `data/machine-photos.js`. `cameraRig.js` gained a `focus` method so the camera can ease to one machine. Phases 2 to 4 do not call it.

## Phase 6 readiness

The list already runs with no WebGL, which is the fallback path. `?force2d=1` skips the Three.js download and keeps filters, the list, the sheet, and the text message link. The scene still renders on demand, caps the pixel ratio, and pauses while the tab is hidden. Phase 6 is the phone performance pass and the choice to offer the SVG plan when a real phone cannot hold frame rate, then wiring this view into the machines page. Do not replace `/machines` until that review. Keep the coin only and "Not running" rules.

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
