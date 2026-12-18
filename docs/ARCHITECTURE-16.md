# Rooms, galleries and the glass lift

Open **Layout → Room templates** in the example office. **Cove** puts two desks under a pair of exposed timber frames. **Atrium** has six desks, two of them across a lily court. Choose **All floors** and visit a worker through a window in the smaller building on the right. A desk visit or a trip to the board can now take a worker across either gallery. Zoom out from the observatory at Headquarters to see the lift landings below.

## How the floor changes

| Layout | Main slab | East pavilion |
| --- | ---: | ---: |
| Cottage | 2 desks | — |
| Studio | 3 or 4 desks | — |
| Four desks with a linked workspace folder | 3 desks | 1 desk |
| Five desks | 4 desks | 1 desk |
| Six desks | 4 desks | 2 desks |

These are **capacity** figures. Quiet projects may have fewer furnished desks. The pavilion has a setback until the sixth bay calls for a longer floor. Both versions share a rear gallery and a second bridge aligned with the glass lift. The meeting veranda and the small regional corner garden remain distinct from the new workspace.

A linked desktop workspace is detected from the existing workspace catalog. Only the presence of a link and a worker’s linked status affect placement. Existing seat numbers and saved bay choices have priority. A new linked worker gets first choice of the east pavilion when there is room. A linked project can still use the smaller layouts. Adding a link never starts a provider, reserves a session, or changes a checkout.

## Engineering notes

- [The floor contract](../public/wing-plan.js) preserves the original width and depth inputs for room codes, postcards and the capacity thresholds. Width describes the main slab. The pavilion adds 6.68 metres to its right. A separate extension keeps existing desks, window lighting, stairs and wall furniture in their original coordinates. Linking a workspace can change where a saved **bay** sits while preserving the numbered seat.
- [Allocation](../public/architect.js) scores real station positions. [Walking](../public/blocking.js) treats the garden, setback and open edges as solid exclusions in the existing visibility graph. Both connectors are step-free with a nominal width of 1.56 metres. The room camera, floor previews, arrival animation and elevator use the same plan.
- [Cutaway](../public/wing-interior.js), [terrain](../public/wing-grounds.js) and [exterior](../public/gallery-facade.js) share the structural dimensions. The cutaway batches seasonal planting, clerestory and railings into the existing surface draws. The building directory maps occupied windows to the correct slab and level. It remains a diagram of the seats. The campus preserves the project’s region and floor count and shows the HQ lift in miniature.
- [HQ](../public/hq-grounds.js) uses a single suspended span instead of a desk wing. An actual visiting worker arrives across it, draws up the meeting stool and settles into the existing notebook pose. Reduced motion presents the visitor seated immediately. Navigation and follow actions remain available during the walk.

## Verification

Run `node --test test/wing-plan.test.mjs test/architecture.test.mjs test/atelier.test.mjs test/building.test.mjs test/live-motion.test.mjs test/hq-visit.test.mjs test/veranda.test.mjs`. The fixtures exercise both approaches, reject paths through the garden, check real deck heights with downward rays in all six regions, and follow the HQ visitor from cab to chair on every level. Use `node scripts/check-navigation.mjs --channel msedge` for the browser navigation exercise. All fixtures are fictional. No provider credentials or live calls are required.
