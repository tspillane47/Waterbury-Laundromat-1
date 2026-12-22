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

The page is the customer chrome on top of the phase 4 scene: summary, filters, a map or list, and a small popover next to the tapped machine. Status still comes from `statusClient.js`. Idle is "Not running". Coin only stays "Coin only, status not tracked". The words Open and Available are not used.

Summary, at the top: "Washers: X not running, Y running" and the same for dryers. Not running means idle only. Running includes the amber state (10 minutes or less). Coin only, offline, and unknown are in neither count, so the two numbers do not add up to every machine. "Next washer done in N min" (or dryer) shows the soonest running machine and hides when nothing is running. The phase 4 Live badge stays.

Filters are one scrolling row of chips: All, Washers, Dryers, Not running, Running, Card accepted, Coin only. Type, status, and payment each keep one choice, and the choices combine. Size opens a small sheet: 20 lb, 30 lb, 40 lb and up, from `sizeLb`. Machines that do not match are dimmed, not removed, so the room stays readable. Matches get a lighter rim. The line under the chips says "6 machines", or "1 machine". If none match, the map and the list say "No machines match. Try a different filter."

Popover, not a panel (updated after the phase 6 review): tapping a machine on the map opens a small callout right beside it. It has four short lines: the number and size, the status with time left, the price already stored on the machine, and the "Report a problem" text link, plus an X. It never covers the tapped machine. It tries the right side first, then left, above, and below, keeps its side while it still fits, and is clamped inside the map. A small pointer shows which machine it belongs to. It follows the machine as the camera moves. A tap on the map does not move the camera. Close it with the X, a second tap on the machine, a tap on empty floor, or Escape. Taps on the callout itself do not reach the map. Picking from the list switches to the map, eases the camera to that machine, and opens the same popover. The old side panel and bottom sheet are gone, along with the history entry they used. `prefers-reduced-motion` snaps the camera instead of easing. Top view, Reset, and the swipe-to-tilt start are unchanged.

When there is no 3D map on screen (the flat view, `?force2d=1`, or a device without WebGL), tapping a list row opens the same details inline, directly under that row, and tapping it again closes them.

The list is one row per machine: painted number, type, size, a status dot plus the status words, time left, and the price already stored on the machine. Sort is Time left (soonest running first, then not running, then the rest), Number, or Size. The list does not need WebGL. `?force2d=1` opens on the list, does not download Three.js, and still filters, sorts, and opens the inline details. The text message link works there too.

Popover content: machine name with painted number (and top or bottom for a stacked dryer), size, a status dot with the status words and time left, the price line from `prices`, and "Report a problem", an `sms:` link to +1 802 391 4447 with the machine name filled in. The long details (brand, card or coin, row position, a "good for" line) are no longer shown. Do not invent a `goodFor` field.

Photos still have slots in `data/machine-photos.js`, each a type, size, and brand with `src` pointed at `images/machines/`. Every `src` is empty and the popover does not show photos. Nothing from `images/Store map/` is used.

Filtering and selecting repaint the existing machines. They do not rebuild the scene. `?perf=1` still works.

Measured in headless Chrome on this Mac, 13 Dec 2026, with `?mock=1` and `?perf=1`, while the camera moved. These rows were measured with the earlier panel and the scene has not changed since. This is a desktop GPU, not a phone.

| View | Pixel ratio | Draws | Triangles | fps |
| --- | --- | --- | --- | --- |
| 1280 x 800 | 1 | 52 | 33,948 | 60 |
| 390 x 844 | 2 | 48 | 33,900 | 60 |

Files: `poc-3d-phase5.html`, `assets/three/phase5-boot.js`, `assets/three/phase5.css`, `assets/three/popover.js`, `assets/three/popover.css`, `assets/three/customerState.js`, `assets/three/customerChrome.js`, `assets/three/customerView.js`, `data/machine-photos.js`. `cameraRig.js` gained a `focus` method so the camera can ease to one machine. Phases 2 to 4 do not call it.

## Phase 6. Machines page, fallback, and phone performance

Done on this branch. The live page is `/machines` (`machines.html`). It keeps the existing headline, intro, How it works, Machine guide, Good to know, nav, and footer. The old floor plan block is the flat view inside the same page. `machines-classic.html` is a copy of the page from before this phase, with `noindex`, and it is disallowed in `robots.txt`. It is not in the nav and not in `sitemap.xml`. Open it when you want the previous page back without a deploy rollback.

The 3D view has the phase 5 summary, filters, Map and List toggle, and popover. Status comes from the same `statusClient.js` used by the study pages. That client also feeds the flat plan through `window.__applyFloorStatus`, so the SVG does not poll on its own while this page is open. `machines-classic.html` does not set that hold, so the classic page still polls `/api/status` itself. `floorplan.js` is unchanged aside from that optional hold.

Three.js loads only on this page, and only after the window `load` event plus an idle callback, and only when the page is actually starting 3D. The import is `customerView.js`, which pulls `assets/vendor/three.min.js`. `?force2d=1` and a failed capability check never request that file. Other pages do not link the boot script.

### Quality tiers

`assets/three/gate.js` picks one tier. It does not treat a missing `deviceMemory` as weak, because Safari does not expose it.

| Tier | When | Pixel ratio cap | Extras |
| --- | --- | --- | --- |
| high | WebGL2, memory missing or above 4 GB, more than 2 cores | 2 | Antialiasing, all glow pools, room environment |
| medium | Memory is 3 or 4 GB, or WebGL1 only | 1.5 | No antialiasing, two glow pools, room environment |
| low | Memory is 2 GB or less, or 2 cores or fewer | 1.5 | No antialiasing, no glow pools, no room environment |

Estimates from that logic, not from a device in hand:

- A modern iPhone (no `deviceMemory`, 4 or 6 cores, WebGL2) gets **high**.
- A mid range Android that reports 4 GB gets **medium**, even with many cores.
- An older phone that reports 2 GB or 2 cores gets **low**.

The flat plan is used instead of a 3D tier when there is no WebGL, the renderer name looks like software (SwiftShader, llvmpipe, softpipe, basic render), Save-Data is on, `prefers-reduced-data` is reduce, memory is under 2 GB, or there is only one CPU core. `?webgl=0` is the test override for "no WebGL". After the first render, a 1 second frame probe switches to the flat plan if the result is under 24 fps. `?force3d=1` skips that probe and the capability failures, and still falls back if creating the scene throws. `?force2d=1` wins over `?force3d=1`. `?perf=1` still draws the frame counter.

### Fallback rules

The flat plan is on screen immediately, in a box with a reserved height (`70vh` on a phone, at least 640px on a wide screen). The 3D canvas fades in over it. If the 3D view is still loading after 1 second, the page says "Loading the 3D room". There is no empty navy box.

Buttons labeled "3D view" and "Flat view" stay in a sticky bar with Top view, Reset, Map, and List. The choice is stored as `wl-machines-view` in `localStorage`, inside try/catch. Query flags override the saved choice and do not overwrite it.

A vertical finger drag on the top-down map scrolls the page (`touch-action: pan-y`). After a machine is focused, the view takes touch so you can look around, and the bar says "Top view and Flat view leave look-around." Top view returns the map to pan-y. Rendering pauses when the tab is hidden or the viewer is off screen. Switching to Flat view disposes the renderer, materials, textures, and the geometries created for that scene. The shared unit geometries stay so the next 3D start can reuse them. Leaving the page disposes those too.

If the WebGL context is lost, the page shows "The 3D view stopped. Showing the flat plan." and does not reload. The 3D view button can try again. A thrown scene does the same with "The 3D view did not start."

The page still has the headline, the intro, a noscript line, and a plain list of machine types and prices in the HTML. The canvas has an accessible name and a text summary. Status words stay in the HTML.

### Go-live checklist

Do not merge `three-d-twin` until this list is accepted.

- Read `machines.html` on a phone in the store, on Wi-Fi and on a cellular connection. Confirm the 3D view or the flat plan appears, and that the page still scrolls.
- Confirm `/api/status` on the production domain, with no `?mock=1`. Idle card machines say "Not running". Coin machines stay gray.
- Compare `/machines-classic` with `/machines`. The classic page is the rollback. It stays out of the nav and the sitemap.
- Decide whether dryer rows should be trusted (`DRYER_STATUS_TRUSTED` in `statusClient.js`). The default is still on.
- The 3D room shifts machines 30 diagram units toward the front. The flat plan still uses `data/machines.js` as drawn, so the two views do not line up exactly. Do not edit that data file just to match, unless someone measures the room.
- Keep `assets/vendor/three.min.js` in the repo. There is no Vercel build step.
- After merge, request indexing for `/machines` only. Leave `machines-classic` disallowed.

## Phase 7. Optional extras

Only after the twin is accepted.

- `outOfService` on a machine in the data file, shown as "Out of service".
- A quieter "almost done" treatment inside the amber state.
- Measured store dimensions replacing the diagram scale, once someone measures the room.
- Nothing in this phase is required for the customer view.

## Out of scope until a later explicit request

Replacing the flat SVG, editing FasCard credentials, adding a Vercel build, or copying files out of `images/Store map/`.

## Running machine effects

- Washer doors show spiraling blue water with white foam while running. Dryer doors show colorful cloth blobs tumbling in a circle. Both are small shaders in `assets/three/models/swirl.js`, one instanced mesh per door set, hidden unless a machine in the set is running.
- Start buttons on a running machine chase (one lit at a time). Idle machines show a steady soft green button. Offline and unknown machines are dark.
- Quality tiers: high animates every frame, medium animates at about 30 fps, low and reduced motion show a still frame.
- Test a tier with `?tier=high`, `?tier=medium`, or `?tier=low` on machines.html.
- Not yet measured on a real phone. Check frame rate there.

## Store details from the owner's photos

Drawn in `assets/three/models/details.js` (customerView only), using the plan coordinates:

- Washers 1 to 4 are white enamel. Every other washer is stainless (`isSteel` in storeMath.js).
- Black runner mats in front of every machine row, one per aisle, plus mats at the entrance, the office door, and the wall chairs.
- Black skirt under both islands, a black bulkhead strip in the gap between the two back to back rows, and one black post at the left end of the middle island.
- Two navy leather armchairs turned toward a rustic wooden side table with a book. Four molded blue chairs on a black rail along the left wall.
- Back wall: Soap Center cabinet, Change machine, white office door, black door left of the right wall dryers.
- Corner TV above the dryers, two wall fans on the back wall, spider plant hanging in the right front window pane.

### Needs owner check

- Black "bulkheads": built as the strip between back to back rows plus the end post. Tell me if you meant something else.
- A second black post (photos show one near the counter end, back of the room).
- Black door width and exact spot (squeezed between washer 18 and the dryers).
- Fan spots (above Soap Center and above washer 18) and the TV spot (above dryer 15).
- The small table between the two pairs of blue wall chairs is not drawn.
- Windows above washers 15 to 18, the wall AC units, and the neon sign are not drawn.
- The cutaway walls are low, so the TV and fans sit on short black brackets above the wall top.

### Overhead light

Soft light pools on the floor where ceiling strips would be, and gentle shade along the walls, in `addOverheadLight` (details.js). Flat decals only, no fixtures drawn. Fewer pools on the low tier.

### Hourglass shading and popover timer

- Idle, coin only and unknown machines have no border. Offline machines keep a red border. The selected machine gets a pale border.
- A running machine gets a translucent neon tint over its top (blue, amber for 10 minutes or less) that drains toward the back edge with a bright level line. Same fill estimate as the door fill. Code is in `models/topFrames.js`.
- The popover closes by itself after 4 seconds. Hover or touch on it holds it open, and it closes 2 seconds after the pointer leaves (`POP_MS` in customerView.js).
- A running machine also gets a soft neon shell around its whole body (30% opacity). Its height drops with the same fill, so the machine reads as running from any angle (`shell` in `models/topFrames.js`).

### Wall photo pass (bench, AC units, props)

- Wall bench moved to y 730 to 1010 (3D only, `BENCH_Y` in layoutShift.js), closer to the door. Two seats, a pale blue built-in platform, two seats, on one black beam, backs to the wall.
- Two wall air conditioners on the left wall (over the lost and found and over the magazine stand), a dome camera, and the LOST & FOUND sign.
- Lost and found corner: dark tote with lid, blue crate behind it, broom and dustpan. Red magazine stand with SEVEN DAYS header between the bench and the door.
- Two off-white folding tables at the right ends of the washer islands, long side facing the dryers, with folded towels.
- The garment carts with hanging poles were removed. One small blue laundry cart now sits by the magazine stand, on the door side. Code is in `models/props.js`.
- Magazine stand is scaled to 2.5 ft (0.76 m) including its header (`STAND_SCALE`). The AC units are flush with the wall (about 5 cm proud) with a tiny pulsing red light. The two back wall fans spin and sweep side to side (`addFan` tick in details.js, only while someone is touching the map or has a machine open, and off in reduced motion).
- Needs owner check: exact positions of the tote and crate (photo shows a dark tote with a blue crate behind it), cart spots, table spots.

### Sleeker viewer (Dec 21)

- Removed the 3D/Flat toggle, the Map/List toggle, the filter chips, the size sheet and the match count from machines.html. The list view markup and CSS are gone. The flat plan stays only as an automatic fallback when 3D cannot run (`?force2d=1` shows it). A saved "flat" choice from the old toggle is ignored now.
- Camera control is one glass pill: Tilt to 3D (glowing blue), Top view, Reset. Status tiles, live badge and a small color legend (running, 10 min or less, out of order) replace the old key text. Amber is no longer used on buttons.
- Phone layout: the three camera buttons share one row, tiles are two columns, live badge full width.

### Lived-in pass (Dec 21)

- TV moved to the front right corner, above the dryers and angled toward the room (`addCornerTv` in details.js). It plays a looping surfer clip drawn on a canvas (`models/tvSurf.js`). It only animates while someone is touching the map or has a machine open, and freezes about 6 seconds after the last touch (same gate as the fans). Still in reduced motion.
- Hanging spider plant in the SELF-SERVE LAUNDROMAT window pane (`models/spiderPlant.js`): arching striped leaves, runners with baby plantlets, white hanging pot with chains. Built in the scene root so the low front wall does not squash it.
- WATERBURY laundromat neon sign now glows white with a blue hue: halo behind the sign, soft wash on the floor, gentle pulse (`addFrontArt`, only while interacting).
- Coffee mug with rising steam on the wooden table between the armchairs, next to a folded newspaper (`addCoffee`, `addNewspaper` in props.js). Two magazines lie on the pale platform between the wall seats.
- Spider plant trimmed to a smaller, tighter size. Two small black trash cans with clear plastic bags: one beside the left armchair, one at the far end of the wall seats (`addTrashCan`).
- Counter: Tide style orange jug with a TIDE label, two folded stacks (towels, shirts), two open dryer sheet boxes (blue and green). Lined up neatly on the long section (`addCounterProps`).
- Needs owner check: TV spot, counter item positions, the jug is a generic orange jug labeled TIDE and the dryer sheet boxes are generic blue and green.

### Photo accuracy pass (Dec 22)

- Side walls are now full height (2.4 m) with the 1.1 m wood wainscot and white chair rail, so the painted art shows. They still drop away when the camera is on their side.
- Back wall: full height white office door with a sign, four light blue notices, a white window with shades, round clock. Painted bubbles on the side and back walls and the clothesline mural over the counter (`models/wallArt.js`).
- Counter notch at the wall end with a low step, mat, tall wall panel and a chain with a "Security Cameras In Use" sign (`addCounterNotch` in `models/safety.js`). `COUNTER_NOTCH` in `storeMath.js`.
- Red neon EXIT sign over the door, two fire extinguishers on the black posts, yellow wet floor sign on the middle island bulkhead. Black island ends and posts are narrower.
- AC units, lost and found sign, camera dome and wall logo moved up to match the taller walls.
- Needs owner check: window and sign positions on the back wall, wet floor sign spot, which armchair gets the trash can.

### Follow-up pass (Dec 22)

- Back to back spine is thicker. Black island ends use a low casing so more of the end washer sides show, with a slim post.
- Second back wall window; the four notices are evenly spaced in one row above the door and first window.
- Wet floor sign is a rounded bubble pyramid. Counter notch wood matches the counter wood.
- Two laundry sacks with drawstrings lean on the counter (`models/counterExtras.js`). Teal bowl of change and dollar bills at the north end of the counter.
- Counter props were sitting 3 cm into the counter top; fixed.
- Needs owner check: which end of the counter the change bowl belongs on.
- Laundry sacks moved behind the counter. Two black bill acceptors on the change machine, each with a tiny neon green button that blinks only while interacting (`addBillAcceptors` in `models/counterExtras.js`).
