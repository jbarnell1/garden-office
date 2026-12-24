import * as T from './three.js'
import { atelierKit, turn } from './atelier-kit.js'

// The floor and ceiling of the lift car. From across the room it is a glass
// box with a lit lid. Somebody riding in it has both an arm's length away.
const oak = [0xd9ab77, 0xc99762, 0xe3bb8a]
const walnut = 0x7d4f35, brass = 0xbd905d, green = 0x3f6a5e, cream = 0xf3e4c4

/** Basket-weave parquet around a turned medallion, level with the sill. */
function parquet() {
  const kit = atelierKit()
  const tile = 0.19, slat = tile / 3
  kit.add(new T.BoxGeometry(1.15, 0.012, 1.34), walnut, 0, 0.007, 0)
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 7; j++)
      for (let n = -1; n <= 1; n++) {
        const turned = (i + j) % 2
        const x = (i - 2.5) * tile, z = (j - 3) * tile
        kit.add(
          new T.BoxGeometry(turned ? tile - 0.004 : slat - 0.004, 0.004, turned ? slat - 0.004 : tile - 0.004),
          oak[(i * 5 + j * 3 + n + 1) % 3],
          x + (turned ? 0 : n * slat), 0.014, z + (turned ? n * slat : 0),
        )
      }
  kit.add(turn([[255, 15.4, walnut], [255, 16.6, walnut], [244, 16.8, brass], [236, 16.8, brass], [235, 16.8, green], [148, 16.8, green], [147, 16.8, brass], [140, 16.8, brass], [139, 16.8, cream], [0.1, 16.8, cream]], 48), 0, 0, 0, 0)
  // Eight points of a compass, so it's easy to tell which way you turned.
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 0.17 : 0.225, a = (i * Math.PI) / 4
    const point = new T.ConeGeometry(0.032, long, 4).scale(1, 1, 0.02).rotateX(Math.PI / 2).translate(0, 0, long / 2)
    kit.add(point, i % 2 ? brass : walnut, 0, 0.0173, 0, 0, a, 0)
  }
  return kit
}
/** Slats with the light behind them, and a round opal lamp in the middle. */
function canopy() {
  const kit = atelierKit()
  for (const s of [-1, 1]) {
    kit.block(0.07, 0.05, 1.5, 0.01, 0xb98452, s * 0.64, 2.268, 0)
    kit.block(1.26, 0.05, 0.07, 0.01, 0xb98452, 0, 2.268, s * 0.725)
  }
  for (let i = 0; i < 9; i++) kit.block(0.1, 0.022, 1.42, 0.006, oak[(i * 2) % 3], (i - 4) * 0.136, 2.27, 0)
  kit.add(turn([[196, 2262, brass], [206, 2252, brass], [206, 2240, brass], [190, 2234, brass], [176, 2240, brass], [176, 2262, brass]].reverse(), 48), 0, 0, 0, 0)
  return kit
}
export function liftLining(cab, map) {
  const floor = parquet().bake({ map })
  floor.name = 'Lift floor'
  floor.castShadow = false
  const ceiling = canopy().bake({ map })
  ceiling.name = 'Lift ceiling'
  ceiling.castShadow = false
  // The lamp lights the car, and the underside of a slat sees all of it.
  ceiling.material.emissive.set(0x4a3220)
  const lamp = new T.Mesh(new T.CircleGeometry(0.182, 40), new T.MeshBasicMaterial({ color: 0xfff6dc }))
  lamp.rotation.x = Math.PI / 2
  lamp.position.y = 2.244
  for (const part of [floor, ceiling, lamp]) part.position.x += 0.012
  cab.add(floor, ceiling, lamp)
}
