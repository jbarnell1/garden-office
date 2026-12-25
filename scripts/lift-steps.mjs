// Into the lift and up to its buttons, for the walkthroughs. The page has
// `visit.walk` with `put` and `visit.engine`.
export const heights = { up: 1.43, down: 1.29, list: 1.15 }

/** Turn to one button, the way someone would with the mouse. */
export const aimAt = (page, button) =>
  page.evaluate((y) => {
    const { walk, engine } = globalThis.visit, a = walk.at, [x, z] = engine.room.lift
    const dx = x - 0.2 - a.x, dz = z - 0.66 - a.z
    walk.put({ yaw: Math.atan2(dx, dz), pitch: Math.atan2(y - a.y, Math.hypot(dx, dz)) })
  }, heights[button])

/** From the lift's doorway: step in and open the list of floors. */
export async function chooseFloor(page, floor) {
  const aboard = () => {
    const { walk, engine } = globalThis.visit
    return walk.at.mode === 'walking' && walk.at.x > engine.room.lift[0] - 0.5
  }
  if (!(await page.evaluate(aboard))) await page.keyboard.press('e')
  await page.waitForFunction(aboard)
  // The last of the walk turns to the panel by itself.
  await page.waitForFunction(() => globalThis.visit.walk.at.facing?.button)
  await page.waitForTimeout(500)
  await aimAt(page, 'list')
  await page.waitForFunction(() => globalThis.visit.walk.at.facing?.button === 'list')
  await page.keyboard.press('e')
  await page.fill('#walk-list input', 'floor ' + floor)
  await page.keyboard.press('Enter')
}
