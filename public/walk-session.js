// Who owns the camera and the keys while someone visits on foot. One table,
// so a late event can only do what its current state allows.
const moves = {
  outside: { enter: 'arriving' },
  arriving: { arrived: 'walking', leave: 'leaving', left: 'outside' },
  walking: { pause: 'paused', busy: 'busy', ride: 'riding', leave: 'leaving', left: 'outside' },
  paused: { resume: 'walking', busy: 'busy', leave: 'leaving', left: 'outside' },
  // A conversation, a sheet or a list has the keyboard. The feet stay put.
  busy: { free: 'walking', ride: 'riding', leave: 'leaving', left: 'outside' },
  // In the lift. It stops at a floor before anything else can happen.
  riding: { arrived: 'walking', leave: 'leaving', left: 'outside' },
  leaving: { left: 'outside' },
}

export function walkSession(changed = () => {}) {
  let mode = 'outside'
  return {
    get mode() {
      return mode
    },
    get active() {
      return mode !== 'outside'
    },
    /** True only when the event moved to another state. */
    send(event) {
      const next = moves[mode][event]
      if (!next) return false
      const from = mode
      mode = next
      changed(mode, from)
      return true
    },
  }
}
