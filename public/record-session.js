import { reverseTitle } from './b-sides.js'
import { records } from './score.js'

// The hosted demo can point at a sleeve. The link never supplies a
// playback flag, level, external file or machine-specific setting.
export function recordLink(hash) {
  if (hash === '#listen') return 'auto'
  if (typeof hash !== 'string' || !hash.startsWith('#listen=')) return
  const id = hash.slice('#listen='.length)
  if (Object.hasOwn(records, id)) return id
}

// Picking a sleeve loads it silently. Only a power gesture starts the
// turntable. Leave any window sounds that were already playing in place.
export function recordSession(sounds) {
  let selected = 'auto'
  let ownsMix = false
  let reverse = false
  const spinning = () => sounds.enabled && sounds.station !== 'off'

  function choose(id, air, sideB = false) {
    if (id !== 'auto' && !Object.hasOwn(records, id)) return
    selected = id
    reverse = sideB
    if (spinning()) sounds.select(id, air, reverse)
  }
  function flip(air) {
    if (spinning()) {
      if (ownsMix || sounds.volume === 0) sounds.toggle(air)
      else sounds.select('off', air)
      return
    }
    ownsMix = !sounds.enabled
    if (ownsMix) sounds.toggle(air)
    if (sounds.enabled) sounds.select(selected, air, reverse)
    if (ownsMix && sounds.enabled && !spinning()) sounds.toggle(air)
  }
  function landscape(air) {
    if (!sounds.enabled && !sounds.volume) sounds.setVolume(32)
    sounds.toggle(air)
  }
  return {
    get follows() {
      return selected === 'auto'
    },
    record: (air) => (selected === 'auto' ? air.region : selected),
    get sideB() {
      return reverse
    },
    title(air) {
      const id = selected === 'auto' ? air.region : selected
      return reverse ? reverseTitle(id) : records[id].title
    },
    sleeve(id, air) {
      const current = selected === 'auto' ? air.region : selected
      choose(id, air, id === current && !reverse)
    },
    spinning,
    choose,
    flip,
    landscape,
    mute(air) {
      if (sounds.enabled) sounds.toggle(air)
    },
  }
}
