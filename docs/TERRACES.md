# Six terraces in Garden Office

Choose a picture below, then press **V** or select the terrace beside the front steps. Press **Esc** to return to your room. Each link opens a fictional team. These views work without connecting an agent.

[![A cedar lounge at sunset, with a fire bowl between two window seats](screenshots/cedar-lounge.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.partly.966.64.52.2.7.ipsgrt)

**Cascadia.** From the room, click the arched green tile fireplace in the library. On the terrace, click the copper-rimmed bowl. **F** operates whichever fire is in view. The outside flame goes out in [rain](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.rain.535.64.52.2.7.ipsgrt). Visit the floor above for tea under the lights.

[![Koi beside the timber veranda, footbridge and stone lantern](screenshots/koi-garden.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.kyoto.Spring.clear.920.64.52.2.7.irgspt)

**Kyoto.** Watch for the bamboo spout tipping. Tap the open water or press **F** to call the koi. They turn, gather near the crossing, then find their way back. Another tap during the 18-second visit lets them finish their turn.

| [SoCal](https://jbarnell1.github.io/garden-office/#postcard=1.socal.Summer.clear.805.73.57.3.6.isgpr) | [New England](https://jbarnell1.github.io/garden-office/#postcard=1.atlantic.Winter.snow.960.55.50.1.7.psgr) |
| --- | --- |
| [![Citrus trees in the sun court](../public/card-socal.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.socal.Summer.clear.805.73.57.3.6.isgpr) | [![A book and lamp on the reading porch](../public/card-atlantic.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.atlantic.Winter.snow.960.55.50.1.7.psgr) |
| Follow the tiled arcade out to the citrus trees and fountain. | Find the model schooner, open book and hydrangeas beside the Adirondack chair. |

| [Venice](https://jbarnell1.github.io/garden-office/#postcard=1.venice.Spring.clear.920.64.52.2.7.irgspt) | [Cape Town](https://jbarnell1.github.io/garden-office/#postcard=1.cape.Spring.clear.920.64.52.2.7.irgspt) |
| --- | --- |
| [![Gondola below the canal arcade](../public/card-venice.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.venice.Spring.clear.920.64.52.2.7.irgspt) | [![Penguins at the tidal pool](../public/card-cape.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.cape.Spring.clear.920.64.52.2.7.irgspt) |
| Touch the canal or press **F** to send ripples past the gondola. Watch the gulls on the quay. | Try the same gesture from the timber lookout while the penguins rest on the granite. |

## Design review

The first comparison caught a ground-floor planning studio showing an upstairs book nook. The room arrangement now stays independent of the physical storey. The office and whole-building model use the same regional geometry. The hill supplies the piers and contact shadows. Each entry keeps the existing desk coordinates, including custom layouts. Agents keep their assigned desks. Milestone 21 added short visits to the terrace furniture.

The [visit controls](../public/terrace-visit.js) live in memory. They send no messages and start no work. Reduced motion holds the wildlife and water still. The fireplace and bowl can still be switched on and off. Water reflections and glow are stylized effects. No extra scene camera or dynamic point light is required.

### Repeating the checks

Run `node --test test/terrace.test.mjs test/courtyard.test.mjs test/hearth.test.mjs test/garden-visit.test.mjs` for model geometry, landing alignment, weather and interaction checks. Run `node scripts/check-gardens.mjs --channel msedge` with Playwright and Edge installed for the fictional browser walkthrough. Pass `--shots` with an existing directory to capture the room, close view, building and campus.

The review included all six regions at normal, low, close and building views, a 390-pixel reduced-motion visit, spring rain, late afternoon and winter snow. Ground-floor terrace measurements below include animals and water. They exclude the surrounding office. The test limit is seven meshes and fewer than 35,000 triangles each.

| Studio | Meshes | Triangles |
| --- | ---: | ---: |
| Cascadia | 2 | 16,222 |
| Kyoto | 7 | 33,286 |
| SoCal | 1 | 19,348 |
| New England | 1 | 22,156 |
| Venice | 7 | 34,182 |
| Cape Town | 6 | 33,870 |

## Milestone 21 checks

The garden sits in a court inside the building. A curved walk goes all the way around it, past the steps and into the café, in both **Meeting terrace** settings. Run `node scripts/capture-gardens.mjs <directory> --channel msedge` to retake the regional pictures from the fictional demo.

| Region | Terrace break | Terrace review |
| --- | --- | --- |
| Cascadia | A mug by the fire | Two people by the fire, or over tea upstairs |
| Kyoto | A pause to watch the koi | A conversation beside the crossing or in the tea room |
| SoCal | A stretch by the fountain | A standing conversation in the shade |
| New England | Reading in the Adirondack chair | Sharing notes on the porch |
| Venice | A pause by the canal | A canal-side check-in, or a café table upstairs |
| Cape Town | A lookout break near the penguins | Notes at the lookout or upstairs |

In a review, two people share one notebook. Its author opens it toward the reviewer and follows a line on the page. The reviewer listens, then points at the same page, and both look up and agree. People on their feet turn to face each other. The order is always the same and says nothing about the actual review.

![An author explaining a page over tea in Cascadia, and a reviewer pointing at the notebook on the Cape Town daybed](screenshots/terrace-notebook.webp)

With Playwright and Edge installed, run these checks against the fictional office:

- `node scripts/check-depth.mjs --channel msedge` sweeps the camera through low angles in all six regions.
- `node scripts/check-visits.mjs --channel msedge` plays a break and a review in all six regions. It takes a free seat, rides the lift to a review upstairs and back, selects a desk during a visit, confirms that rain hides the clips and checks that the player fits a short window. Add `--shots` with an existing directory to keep pictures.
- `node scripts/check-exchanges.mjs --channel msedge` starts a real local office in a disposable project with recorded sample sessions. A review goes outside, a permission request ends it, a quick reply stays indoors and a lasting exchange goes out. A followed review rides the lift, meets on the terrace upstairs and comes home. A permission request during that visit returns the viewer to the right floor.
- `node scripts/check-memory.mjs --channel msedge` moves through regions, seasons, floors, layouts, outfits, decor, unused lift rides and the campus in one tab. It counts live WebGL objects until three laps in a row add none.
- `node --test test/working-session.test.mjs` poses the real characters in all 12 terrace places and measures where each finger points.
- `node --test test/terrace-walk.test.mjs test/canopy-view.test.mjs` covers routes, seats, lift visitors, lasting exchanges, foot height, interruptions, break timing and tree placement.

In the whole-building view the walk adds one mesh of 6,934 to 7,972 triangles per storey, depending on the region and width. A desktop [frame comparison](../scripts/check-frames.mjs) ran the Milestone 20 commit and this layout in turn on one Windows computer.

| View | Milestone 20 | Milestone 21 |
| --- | ---: | ---: |
| Office | 30.2 fps, 138 ms of script per second | 29.9 fps, 144 ms |
| Moving camera | 60.1 fps, 245 ms | 60.1 fps, 271 ms |
| Whole building | 30.0 fps, 259 ms | 29.9 fps, 265 ms |

The revised floor plan with its court, steps and lounge was measured the same way against the commit before it.

| View | Before the courtyard plan | With it |
| --- | ---: | ---: |
| Office | 30.2 fps, 148 ms of script per second | 30.2 fps, 154–171 ms |
| Moving camera | 59.8 fps, 290 ms | 59.5–59.7 fps, 299–334 ms |
| Whole building | 29.9 fps, 278 ms | 30.0–30.2 fps, 271 ms |

### Memory over a long day

No tested route kept growing. Changing outfits took the longest to level off, at 14 laps, because each face keeps its own character ready. The same check on the Milestone 20 commit finished nine of the ten routes before the fault described below stopped it. These are the peaks from those nine:

| Peak | Milestone 20 | Milestone 21 |
| --- | ---: | ---: |
| Geometry buffers | 135.2 MB | 136.8 MB |
| Live buffers | 4,422 | 4,430 |
| Textures | 307 | 307 |

JavaScript memory after an identical 12-step tour was 27.9 MB, against 28.8 MB for Milestone 21. The browser keeps or frees one block of about 10 MB at its own pace, so single readings can differ by that much. The check also found an older fault. Leaving before a prepared lift ride started could raise an error while its materials were still compiling. That no longer happens.

### Rendering comparisons

`node scripts/compare-rendering.mjs <directory> --channel msedge` renders the same view with one technique off and on, then counts the pixels that change. It repeats each version in balanced order to time it.

| Technique | Pixels changed | Decision |
| --- | ---: | --- |
| Branching maples and cherries | 9.7–10.4% in the room view | Adopted. Trunks and open sky replace solid clumps. |
| Backlit leaves | 5.6% in Kyoto, 2.5% in Cascadia, at low sun | Adopted. Blossom and fir glow against the light, while bark stays dark. |
| Wood grain on the terrace | None in the room view, 3.3% up close | Kept for the close view. It fades out with distance. |
| Refraction in the pond | 0.3% in the room view, 2.3% up close | Kept for the close view. The bridge and shore stay still. |
| Contact shade under terrace furniture | 0.1% in the room view, 1.1% up close | Dropped. The filtered shadows already ground the furniture. |
| Extra valley mist at low sun | 0.6–1.3% | Dropped. No visible gain over the existing haze. |

![The same cherry trees as solid clumps, then with branches and separate blossoms](screenshots/compare-maple.webp)

![Kyoto near sunset without and with light passing through the blossom](screenshots/compare-leaves.webp)

On an RTX 4070 SUPER a frame took between 3 and 8 ms with or without each adopted technique. The differences were within the variation between runs.

These runs used simulated workers. A live provider and a physical phone have not been tried for this milestone.

[User guide](GUIDE.md#how-the-landscape-works) · [Architecture](ARCHITECTURE.md) · [Milestone 20](../PLAN.md#20-architecture-atmosphere-and-life) · [Milestone 21](../PLAN.md#21-life-on-the-terraces)
