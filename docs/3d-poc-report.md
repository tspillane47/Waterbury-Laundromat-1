# 3D study measurements

Phase 1 only. The store model was not started.

Measured on 10 December 2026, America/New_York, in headless Chrome on this Mac, served from the repo over localhost. Three.js is pinned at 0.187.0.

## Budgets

| Budget | Measured | Result |
| --- | --- | --- |
| 3D bundle under 250 KB gzipped | 145,327 bytes gzipped (582,098 bytes raw) | Met |
| Under 8,000 triangles per machine | Washer 2,028. Dryer stack 3,744 | Met |
| Under 15 draw calls per machine | Washer 11. Dryer stack 14 | Met |
| At least 55 fps on desktop | 60 fps while a drum was turning | Met |
| At least 30 fps on a mid-range phone | Not measured. No phone was attached | Not verified |

The whole scene, room included, was 34 draw calls and 5,850 triangles.

`?perf=1` reported 2,592 KB of texture memory while the washer was white, and 2,848 KB after the stainless finish (the brush normal map). Those figures are uncompressed canvas uploads. Every canvas is 512 px or smaller. There are no texture files. The room reflection target is separate and is not in that number.

The dynamic import of the 3D bundle took about 44 ms from localhost. That is a local disk read, not a phone network.

## How the fps number was taken

The renderer draws a frame when the camera moves, a drum is turning, or a status changes, then it sleeps. The 60 fps figure is from a half-second window while the washer and the lower dryer pocket were running. When every machine is idle the loop stops, and the on-screen counter can drop because it only counts frames that were actually drawn. That drop is the idle behavior, not a missed budget.

The desktop number is headless Chrome on this Mac. A phone-sized window on the same machine would still use the desktop GPU, so it was not used as a stand-in for the phone budget.

## Interaction checks

- Overhead, perspective, and dryer close-up eased to the expected camera poses. Reset returned to the starting view after a wheel zoom.
- Mouse wheel zoom moved the camera in. A two-finger pinch moved it in further (camera z from 2.55 to 1.63). A right-button drag panned the target.
- Open left the drum angles unchanged over 450 ms. Running advanced the washer and the lower pocket and left the upper pocket still.
- Selecting the washer and then the upper dryer pocket updated the selection id. The body uses a soft emissive lift. There is no outline.
- `?force2d=1` showed "3D is off for this link. The floor plan is the one to use." and did not request `three.min.js`.
- Chrome launched with 3D APIs disabled showed "This device cannot draw the 3D view. The floor plan still works.", drew no canvas, and did not request `three.min.js`.

## Left for review

The machines are procedural, on a patch of tile in front of a blue wall and a wood wainscot. The stainless switch is the same washer, not a third machine. Judge the materials from `docs/poc-screenshots/` before any more of the store is built.
