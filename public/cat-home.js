import * as T from './three.js'
import { sleepingCat } from './marmalade.js'
import { catDishes } from './cat-dishes.js'
import { catTree, swingFish } from './cat-tree.js'
import { walkingCat } from './cat-rig.js'
import { sofa, perch, dishes } from './cat-sites.js'
import { catTrip, napStart, napEnd, perchLanding, perchDeparture, tripLength, rugHeight } from './cat-trip.js'
import { catVisit } from './cat-trip.js'
import { pulse } from './gesture-beats.js'
import { officeCat } from './contracts-cat.js'

const curledPrints = [-0.188, -0.096, 0.062, 0.202]

// A visit can be scrubbed in Examples. In an occupied room Marmalade
// follows accumulated animation time, never the wall clock of a hidden tab.
export function catHome(root, id) {
  let sleeper = sleepingCat(id)
  const cat = new T.Group()
  sleeper.root.position.copy(sofa)
  cat.add(sleeper.root)
  const bowls = catDishes()
  bowls.root.position.copy(dishes)
  const tree = catTree()
  tree.position.set(perch.x, 0, perch.z)
  root.add(bowls.root, tree, cat)
  let walker,
    stroke = -Infinity,
    depart,
    detour,
    food = false,
    ready = 75,
    shadow,
    coatLight
  const prints = []
  function setCat(id, dispose) {
    const next = officeCat(id)
    if (next.id === sleeper.body.userData.catId) return
    // Retain the picking group, contact shadows and outing clock. The old
    // skin owns its skeleton. Release it before replacing either pose.
    dispose(cat)
    cat.clear()
    walker = undefined
    stroke = -Infinity
    sleeper = sleepingCat(next.id)
    coatLight?.(sleeper.root)
    cat.add(sleeper.root)
  }
  function invite(time, snack = !food) {
    if (depart !== undefined || !Number.isFinite(time)) return false
    food = snack
    detour = undefined
    depart = time
    return true
  }
  function pet(now, quiet = false) {
    if (quiet || !Number.isFinite(now) || now < stroke + 3.4) return false
    if (!walker?.root.visible && !sleeper.pet(now)) return false
    stroke = now
    return true
  }
  function shadeWith(shade, light) {
    coatLight = light
    shade(root, perch.x, perch.z, 0.85, 0.78, 0.46, 0.021)
    shade(root, dishes.x, dishes.z, 1.03, 0.51, 0.36, 0.021)
    shadow = shade(root, sofa.x, sofa.z, 0.72, 0.48, 0.36, 0.479)
    for (let i = 0; i < 4; i++) {
      const spot = shade(root, 0, 0, 0.22, 0.18, 0)
      spot.visible = false
      prints.push(spot)
    }
  }
  function placeShadow(p) {
    if (!shadow) return
    const height = p.z < 0.43 ? (p.x > 1.08 ? perch.y + 0.002 : 0.479) : rugHeight(p.z) + 0.002
    shadow.position.set(p.x, height, p.z)
    shadow.material.opacity = 0.36 * Math.max(0, 1 - (p.air ?? 0) * 2.5) ** 2
    shadow.rotation.z = p.yaw - Math.PI / 2
    const onTree = p.y >= perch.y && Math.hypot(p.x - perch.x, p.z - perch.z) < 0.18
    for (const [i, spot] of prints.entries()) {
      if (!p.paws) {
        // Reuse the walking shadows below the curled feet and tail. Let
        // each forepaw pull away from its own shadow as the cat kneads.
        const weights = sleeper.root.morphTargetInfluences
        const turn = sleeper.root.rotation.y
        const x = curledPrints[i]
        const z = i < 2 ? 0.133 + 0.045 * weights[i * 2] : i === 2 ? 0.159 : 0.104
        spot.position.set(
          p.x + x * Math.cos(turn) + z * Math.sin(turn),
          height,
          p.z + z * Math.cos(turn) - x * Math.sin(turn),
        )
        spot.visible = true
        spot.material.opacity = i < 2 ? 0.49 - 0.37 * weights[i * 2 + 1] : 0.38
        continue
      }
      const paw = p.paws?.[i]
      spot.visible = !!paw && p.rise > 0.85 && ((p.y < 0.1 && p.z > 0.43) || onTree)
      if (!spot.visible) continue
      const floor = onTree ? perch.y : rugHeight(paw.z)
      spot.position.set(paw.x + 0.012 * Math.sin(paw.yaw), floor + 0.002, paw.z + 0.012 * Math.cos(paw.yaw))
      spot.material.opacity = Math.max(0, 0.62 - 12 * Math.max(0, paw.y - floor))
    }
  }
  function update(
    time,
    reader = 0,
    quiet = false,
    glance = 0,
    tail = 0,
    now = time,
    { clip, free = false, snack = false, reply, plan, occupied, flock } = {},
  ) {
    if (quiet || clip !== undefined || time < depart) {
      ready = time + 75
      depart = undefined
    } else if (free && time >= ready && invite(time)) {
      if (plan) detour = catVisit(plan, occupied)
    }
    // A longer nap on the tree outside the short directed example.
    let t = clip,
      visit
    if (depart !== undefined) {
      let age = time - depart
      if (detour && age >= 3.5) {
        const elapsed = age - 3.5
        if (elapsed < detour.end) visit = detour.sample(elapsed)
        age -= Math.min(elapsed, detour.end)
      }
      const pause = food ? 47 : 68
      t = age < napStart ? age : Math.max(napStart, age - pause)
      if (t >= tripLength) {
        depart = undefined
        t = undefined
        ready = time + (food ? 165 : 224)
      }
    }
    const active = (!quiet || clip !== undefined) && t > 0 && t < tripLength
    const napping = active && t >= napStart && t <= napEnd
    if (quiet) stroke = -Infinity
    const pose = active && !napping ? (visit ?? catTrip(t, clip === undefined ? food : snack)) : null
    const leaving = t >= perchDeparture
    swingFish(tree, pose ? t - (leaving ? perchDeparture : perchLanding) : 0, leaving ? -0.66 : 1)
    sleeper.root.visible = !pose
    if (pose) {
      if (!walker) {
        walker = walkingCat(sleeper.body)
        coatLight?.(walker.root)
        cat.add(walker.root)
      }
      walker.root.visible = true
      const touch = now - stroke
      const tapped = touch >= 0 && touch < 2
      walker.pose(pose, tapped ? pulse(touch, 0, 0.45, 0.89, 2) : 0)
      bowls.update(pose.ripple)
      placeShadow(pose)
      return tapped || depart !== undefined
    }
    if (walker) walker.root.visible = false
    const site = napping ? perch : sofa
    sleeper.root.position.copy(site)
    const tapped = sleeper.update(
      clip ?? time,
      napping ? 0 : reader,
      quiet,
      napping ? 0 : glance,
      napping ? 0 : tail,
      now,
      napping ? undefined : reply,
      flock,
    )
    placeShadow(site)
    bowls.update(0)
    return tapped
  }
  const away = () => !sleeper.root.visible || sleeper.root.position.x === perch.x
  return { cat, tree, dishes: bowls.root, update, pet, invite, shadeWith, away, setCat }
}
