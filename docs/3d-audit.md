# 3D audit

Date: 9 December 2026. Branch: `three-d-twin`. This pass is read only. No page, API, or machine data was changed to produce it.

Recommendation up front: Three.js is appropriate for a realistic digital twin, with a hard fallback to the current floor plan. The proof of concept in this phase is what decides whether the materials are good enough to continue. Details are in section 4.

## 1. How the floor plan is drawn today

Everything the customer sees on Live Machine Availability is DOM plus one SVG. There is no WebGL scene and no CSS 3D transform on the machines. A second canvas, `#planBubbles`, only paints decorative bubbles behind the plan.

| Feature | What draws it | Where |
| --- | --- | --- |
| Flat view | SVG rectangles, circles, and text in diagram coordinates | `drawFlat`, `drawFlatRoom`, `drawFixtures`, `drawMachines`, `drawWasher`, `drawStack`, `drawPocket` in `floorplan.js` |
| Tilted view | The same SVG, rebuilt each frame from a software projection | `drawOrbit`, `project`, `appendBox`, `drawOrbitMachines`, `drawOrbitWasher`, `drawOrbitStack` |
| Orbit | Four fixed yaw stops, 90 degrees apart, eased over 520 ms by rewriting the SVG | `turnCamera`, `yaw`, `sideName`, buttons `#orbitLeft` and `#orbitRight` |
| Zoom | CSS width on `#floorSvg` from 75% to 225%, not a camera | `applyZoom`, `#zoomIn`, `#zoomOut` |
| Price tags | Extra SVG text and pills when Show prices is on | `drawPriceTag`, `showPrices` |
| Popover | A `position: fixed` dialog, `#machinePop`, outside the SVG | `popover`, `fillPopover`, `placePopover` |
| Running animation | CSS on classes the script toggles (`is-running`, `is-burst`) | `assets/floor.css` plus `paintLive`, `refreshLiquids`, `tickMotion` |
| Live summary | Text in `#liveSummary` | `paintLive` |

`machines.html` holds the toolbar and the empty `<svg id="floorSvg">`. `assets/floor.css` styles the plan, the gold selected glow (`drop-shadow`, no box), the blue liquid, the door water, the button chase, and the shake. `prefers-reduced-motion` turns those animations off. `?demo=1` fakes five running card machines and never calls `/api/status`.

Flat mode maps `x, y, w, h` straight into the SVG. The front of the store is the bottom of the drawing. Tilted mode is not a 3D engine. `project(x, y, z)` rotates the plan around the floor center by `yaw`, squashes depth by 0.34, and subtracts height. Faces are sorted by depth (`enqueue` / `queue.sort`) and drawn as polygons. `faceVisible` drops faces that point away from the camera. Orbit is only those four yaws: Front, Right side, Back, Left side. The script redraws the entire SVG on every animation frame of a turn.

Selected machines get the class `is-selected`. The popover is anchored to the machine on screen and follows scroll, resize, and orbit. It shows the painted number, size, status, and price.

## 2. Machine registry

`data/machines.js` publishes `window.MACHINES`, `window.FIXTURES`, `window.FLOOR`, and `window.ALMOST_DONE_MINUTES` (5). It is a classic script, not a module. The file says the coordinates are diagram coordinates, not measured dimensions.

`window.FLOOR`:

- `viewBox`: `"0 0 1000 1320"`
- `room`: `{ x: 32, y: 44, w: 936, h: 1088 }`
- `floor`: `{ x: 50, y: 62, w: 900, h: 1052 }`

Units are arbitrary diagram units. Larger `y` is toward the street. Nothing in the file is meters or inches.

Each machine record:

| Field | Meaning |
| --- | --- |
| `id` | `washer-N` or `dryer-N` |
| `paintedNumber` | The number on the machine |
| `fascardId` | FasCard `MachNo`, or `null` |
| `hasCard` | Card machine when true. False means coin only |
| `type` | `washer` or `dryer` |
| `sizeLb` | 20, 30, 40, 45, 60 for washers. Dryers are 30 |
| `brand` | Huebsch, Speed Queen, or Wascomat |
| `facing` | `front` (toward the street), `back` (toward the back wall), or `into-room` (right wall, doors face the aisle) |
| `row` | `front-island`, `middle-island`, `back-wall`, or `right-wall` |
| `stack` | Shared id for a dryer pair, or `null` |
| `stackPosition` | `top` or `bottom`, or `null` |
| `x`, `y` | Top left of the footprint |
| `w`, `h` | Footprint size |
| `prices` | `{ kind: "single" }`, `{ kind: "temps" }`, or `{ kind: "timed", steps }` |
| `fascardIdConfirmed` | Set only on front dryers 9 through 16 |

Card mapping, from `cardInfo`:

- Washers 1 to 4: coin only
- Washers 5 to 18: `fascardId` equals the painted number
- Washer 19, 20, 21 map to FasCard 20, 21, 22
- Dryers painted 1 to 8: coin only (rear bank)
- Dryers painted 9 to 16: FasCard 109 to 116

That is 25 card machines (17 washers, 8 dryers) and 12 coin machines (4 washers, 8 dryers).

Stacked dryers are two records that share one footprint. `dryerStack` writes the same `x, y, w, h` (82 by 72) on both pockets. Odd painted numbers are the top pocket, even numbers are the bottom. There are eight stacks on the right wall, all `facing: "into-room"`, all Huebsch 30 lb: rear 1/2, 3/4, 5/6, 7/8 and front 9/10, 11/12, 13/14, 15/16. The 3D model has to treat the pair as one cabinet with two selectable doors. The registry does not store a separate height for each pocket.

Fixtures are boxes (soap, change, back office), the service counter, chairs, a table, the storefront windows, and the entrance. They use the same diagram coordinates.

There is no `outOfService` flag yet. The later plan adds that as an explicit data flag. Coin only is already `hasCard: false`.

## 3. How the page consumes `/api/status`

`floorplan.js` sets `statusUrl` to `"/api/status"`. `startLive` fetches immediately and then every 30 seconds, and only while the tab is visible. `?demo=1` returns before any fetch.

`acceptLive` ignores the payload unless `ok` is true, `updatedAt` is a string, and `machines` is an array. If `updatedAt` is older than 3 minutes, live status is cleared. `serverTime` sets `clockOffset` so the countdown uses the server clock. Each row is kept only when `state` is `running`, `idle`, `offline`, or `unknown`. The client also keeps `minutesLeft`, `finishAt`, and `startAt` when those fields are strings or numbers. Today the API sends `finishAt` and does not send `startAt`. The hourglass then falls back to `minutesLeft` divided by a size estimate (`CYCLE_ESTIMATE`).

`remainingMinutes` prefers `finishAt` minus the adjusted clock, and rounds up to the next minute.

The API (`api/status.js`) does not change in this project. What it returns today:

- Failure or missing env: `{ ok: false }`
- Success: `{ ok: true, updatedAt, serverTime, machines }`
- Each machine: `{ id, state, minutesLeft }` and `finishAt` when FasCard's finish time is still in the future
- `id` is FasCard `MachNo`, not the painted number
- `state` is `running` (FasCard status 3, or status 2 with a finish time inside 3 hours), `idle` (status 2), `offline` (status 0 or 1), or `unknown`
- `minutesLeft` is set only when the finish time is inside the next 3 hours and the status is 2 or 3
- Cache is 30 seconds. Secrets stay in `FASCARD_USER`, `FASCARD_PASS`, and `FASCARD_LOCATION`. Two upstream calls: auth token, then machines.

The current picture uses running and offline only. Idle card machines look the same as machines with no row. Coin machines never read this map. The new status colors in the plan are a later phase. They are not in the live page.

## 4. Is Three.js appropriate?

Yes, for the quality bar in the brief, with the limits below.

The tilted view cannot become an architectural visualization by more SVG work. It has no real camera, no materials, no reflections, and no drum you can see through round glass. The doors are polygons on a squashed plan. Apple Maps style buildings need a perspective camera, image based lighting, and meshes. That is what Three.js is for.

Evidence for the choice:

- Bundle. A tree shaken build of the renderer, the geometries this proof uses, standard and physical materials, `RoundedBoxGeometry`, `RoomEnvironment` with `PMREMGenerator`, and `OrbitControls` is the right scope. The budget is 250 KB gzipped. The measured size is in the proof of concept report. The full unshaken Three.js build would be too large. We do not ship that.
- Mobile risk. A whole store of unique high poly machines, real time shadows, and transmission glass would miss 30 fps on a mid range phone. The proof keeps shadows off, skips transmission, caps the pixel ratio, and draws only when something moves. The full store is a later phase and must instance repeated machines. Two machines in this proof are a fair test of materials, not of a 37 machine scene.
- Fallback. The SVG floor plan already works on every phone and is the source of truth for layout and live status. If WebGL2 is missing, or `?force2d=1` is set, the proof does not download Three.js. Phase 6 keeps that link. A weak device can stay on `/machines` forever.
- Pre rendered stills instead of Three.js. Gain: tiny runtime, stable battery, no GPU bugs, easier to art direct one frame. Loss: free orbit, pinch zoom around the real room, a drum that turns only while a machine is running, and a material that responds to the room. Status can be an HTML overlay on stills, but every new camera angle is another render, and a close up of one machine is a different set of images from the wide shot. Thirty seven machines times several angles times five states is the wrong thing to paint by hand. Stills are a good fallback for a fixed hero view. They are a poor replacement for a twin the customer can walk.

So: Three.js for the twin, the current page as the fallback, stills only if a later phase needs a locked camera for the weakest phones.

## 5. How to ship Three.js with no Vercel build

Vercel serves this site as static files plus `api/status.js`. Do not add an install or build command to the project.

Recommended path, and the one this branch uses:

1. `tools/three-build/` has its own `package.json`. It is not the site's package. Dependencies are pinned: `three` and `esbuild`.
2. `tools/three-build/entry.js` exports only the symbols the proof imports.
3. `npm run build` in that folder runs esbuild and writes one minified ES module to `assets/vendor/three.min.js`. That file is committed.
4. `.vercelignore` lists `tools/` so Vercel never uploads or runs the bundler.
5. `tools/three-build/.gitignore` ignores `node_modules`. Those files are not committed.
6. The page loads the module with a dynamic `import()` only after `capability.js` allows it.

Pinned version: Three.js `0.187.0`. esbuild `0.28.2`. Recorded in `tools/three-build/package.json`.

## 6. What this phase does not do

No change to `api/status.js`, `data/machines.js`, `floorplan.js`, `machines.html`, the hero, the nav, or the sitemap. No file from `images/Store map/` is copied into the repo. The photos are reference for proportion and color only. Phase 2 does not start in this branch.
