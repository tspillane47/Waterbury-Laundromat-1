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

## Phase 2. Model library

Build the repeated machines as parametric factories, still not placed in the real room.

Models:

- White and stainless front load washers at 20, 30, 40, 45, and 60 lb, same door language, size changed from config.
- Huebsch stacked dryer, two pockets, shared by all eight stacks.
- Simple versions of the counter, soap and change boxes, chairs, and the storefront, only as solid masses. No product labels that invent brands.

Acceptance:

- Each factory takes a config object. No one off mesh for a single painted number.
- Shared geometries across instances. Materials cloned only where color or glow must differ.
- Triangle and draw call budgets from phase 1 still hold per machine type.
- Side by side check against the reference photos for door size, panel, and handle. Photos stay outside git.

## Phase 3. Room and exact layout

Place every machine from `window.MACHINES` and the fixtures from `window.FIXTURES`.

Acceptance:

- Diagram `x, y, w, h` map to the floor with one scale constant. Relative positions match the registry. Facing matches `front`, `back`, and `into-room`.
- Each dryer stack is one cabinet. Top and bottom pockets keep their painted numbers and ids.
- The room reads as the real plan: front island, middle island, back wall, right wall, counter, entrance toward the street.
- Overhead view matches the flat plan's arrangement closely enough to check a number by eye.
- Still no live fetch. Sample status is allowed for lighting checks.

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
