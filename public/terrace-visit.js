// Room gestures are local to the visit. Time here is the same paused,
// motion-aware clock as the koi. No transcript, dispatch or provider work.
export function terraceVisit() {
  let libraryLit = true,
    bowlLit = true,
    gathered = -Infinity,
    waterRegion
  function action({ region, level, byWindow, rain, motion }, now) {
    const outside = byWindow === 'garden' || byWindow === 'seat'
    if (region === 'cascadia') {
      if (!byWindow)
        return {
          title: libraryLit ? 'Put out the library fire' : 'Light the library fire',
          use() {
            libraryLit = !libraryLit
            return libraryLit ? 'Library fire lit.' : 'Library fire out.'
          },
        }
      if (outside && !level && !rain)
        return {
          title: bowlLit ? 'Put out the fire bowl' : 'Light the fire bowl',
          use() {
            bowlLit = !bowlLit
            return bowlLit ? 'Fire bowl lit.' : 'Fire bowl out.'
          },
        }
    }
    if (outside && !level && ['kyoto', 'venice', 'cape'].includes(region) && motion) {
      const fish = region === 'kyoto'
      const ready = waterRegion !== region || now - gathered >= (fish ? 18 : 5)
      return {
        title: fish
          ? ready
            ? 'Call the koi'
            : 'Watching the koi'
          : ready
            ? 'Ripple the water'
            : 'Watching the ripples',
        use() {
          if (ready) {
            gathered = now
            waterRegion = region
            return fish ? 'The koi are gathering by the bridge.' : 'Ripples spread across the water.'
          }
        },
      }
    }
  }
  return {
    action,
    frame(now, region) {
      const age = now - gathered
      return {
        libraryLit,
        bowlLit,
        rippleAge: waterRegion === region && age >= 0 && age < 18 ? age : undefined,
      }
    },
  }
}
