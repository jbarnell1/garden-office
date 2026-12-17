# Art and asset notes

The 3D studio uses furniture, characters, plants and coastal geometry constructed in Three.js. The [regional illustrations](LANDSCAPES.md) form the horizon. See the [Three.js license](THREE-LICENSE.txt). The screenshots in this repository show the fictional Canopy project running in a browser.

## Movement in the studio

The characters lean over planted feet before leaving their seats. Their knees soften near full extension, and the shoulders and hips rotate in opposite directions during a walk. The main references were [the phases of walking](https://now.aapmr.org/biomechanics-normal-gait/) and [the transfer of weight when standing up](https://pmc.ncbi.nlm.nih.gov/articles/PMC11944210/).

[Marmalade](https://jbarnell1.github.io/garden-office/#marmalade) shares the same striped coat and face between two rigs. The resting pose can breathe, knead the blanket and respond to a tap. When she gets up, a skinned mesh carries her spine, neck, four legs and tail. Her feet target points in the room as she turns. The standing mesh lifts the belly and rounds the haunches. As Marmalade leaves the bowls she steps back before turning toward the perch. The jumps use a gravity curve with separate contact times for the forepaws and hind paws. See the references on [landing mechanics](https://pmc.ncbi.nlm.nih.gov/articles/PMC6721424/) and [lapping water](https://pubmed.ncbi.nlm.nih.gov/21071630/).

The path, camera and secondary motion all use elapsed scene time. Scrub the example backwards to check the paw contacts, toy swing and water rings. Local sessions use the same path with a longer rest on the perch and leave the camera alone.

## Credits

The studio models and animates the rooms, people and cat in 3D. See [landscape notes](LANDSCAPES.md) for the generated backgrounds. No reference repository art is included. The design uses cream travertine, timber, glass, live plants and directional light. The concept studies used during design are outside the runtime. The project's own artwork is distributed under the repository license to the extent the contributors hold rights in it.

DM Sans and Fraunces were bundled from Fontsource under the SIL Open Font License. See [DM Sans](DMSANS-LICENSE.txt) and [Fraunces](FRAUNCES-LICENSE.txt). The SVG paths in public/icons.js come from Lucide Static, covered by the [Lucide and Feather notices](LUCIDE-LICENSE.txt). All fonts, images and icons are served from this checkout.
