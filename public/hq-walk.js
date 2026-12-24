import { departmentPlan, departments } from './hq-visit.js'

// Headquarters for someone on foot. The hosts are illustrated characters at
// fixed desks, so nothing here can name a project, a session or a permission.
// The room is borrowed from the office and always handed back.
const tall = departments.length

/**
 * @param {{
 *   engine: any, landscape: any, options: any,
 *   open: (department: number) => void, run: (action: string) => void, invalidate: () => void
 * }} ports
 */
export function headquartersOnFoot({ engine, landscape, options, open, run, invalidate }) {
  let room
  const plan = () => departmentPlan(room.level)
  function show(level) {
    room.level = level
    const next = plan()
    room.occupied = next.stations.map((_, i) => i === 0)
    room.calm = next.stations.map(() => 'idle')
    room.greet = undefined
    engine.rebuild(next, landscape.air.ground, landscape.air.region, { ...next, floor: 0 })
  }
  function enter(level = 0) {
    room ??= { restore: engine.borrowRoom(), night: 0, sky: false }
    show(level)
  }
  function leave() {
    if (!room) return
    const { restore } = room
    room = undefined
    restore()
  }
  return {
    enter,
    leave,
    /** Give the room back for as long as the office rearranges itself. */
    suspend() {
      if (!room) return
      const { level, night, sky } = room
      leave()
      return () => {
        enter(level)
        Object.assign(room, { night, sky })
      }
    },
    get active() {
      return !!room
    },
    get occupied() {
      return room.occupied
    },
    get level() {
      return room.level
    },
    changeFloor: (n) => show(Math.max(0, Math.min(tall - 1, n))),
    floors: () => departments.map((d) => d.name),
    hosts: () =>
      departments.map((d, level) => ({ id: 'host-' + level, name: d.host, level, index: 0, ask: false, detail: d.role })),
    visit(id) {
      const level = departments.findIndex((_, i) => 'host-' + i === id)
      if (level < 0) return false
      room.greet = room.time
      open(level)
      return true
    },
    describe({ index, action }) {
      const { host, action: purpose } = departments[room.level]
      if (index !== undefined) return index === 0 ? { title: 'Talk to ' + host } : undefined
      if (action === 'lift') return { title: 'Step into the lift' }
      if (['exhibit', 'gather'].includes(action)) return { title: purpose }
      if (action === 'telescope') return { title: room.sky ? 'Bring back the day' : 'See the night sky' }
      return {
        board: { title: 'Planning board' },
        records: { title: 'Look through the records' },
        light: { title: 'Light and landscape' },
      }[action]
    },
    use({ action }) {
      if (['exhibit', 'gather'].includes(action)) return open(room.level)
      if (action === 'telescope') room.sky = !room.sky
      else if (action === 'board') open(1)
      else run(action)
      invalidate()
    },
    /** One frame, on the office's own clock. */
    draw({ dt, now, eye, player }) {
      room.time = now
      const target = room.sky ? 1 : 0
      room.night = options.motion ? target + (room.night - target) * Math.exp(-dt * 3) : target
      if (Math.abs(room.night - target) < 0.001) room.night = target
      const minutes = landscape.minutes()
      return engine.render({
        dt, now, eye, player,
        t: 0,
        ambientTime: now,
        minutes: minutes + (Math.max(minutes, 1020) - minutes) * room.night,
        air: { ...landscape.atmosphere(now), skyWatch: room.night },
        level: room.level,
        floors: tall,
        setting: 'hillside',
        weather: options.weather,
        occupied: room.occupied,
        observed: room.calm,
        visitAge: room.greet === undefined ? undefined : now - room.greet,
        instant: !options.motion,
        quiet: !options.motion,
        labels: false,
      })
    },
  }
}
