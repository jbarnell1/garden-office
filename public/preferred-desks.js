import { isOpaque } from './contracts-identity.js'
// Preferences belong to the studio. The current checkout also works when
// the host feed omits worktree metadata for a single-folder project.
const valid = (key) => key === 'current' || isOpaque(key)
export function preferredDesks(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const homes = {}
  const used = new Set()
  for (const [key, desk] of Object.entries(input).slice(0, 50)) {
    if (!valid(key) || !Number.isInteger(desk) || desk < 1 || desk > 50 || used.has(desk)) continue
    homes[key] = desk
    used.add(desk)
  }
  return homes
}

// Only consult a preference when assigning a physical seat to a new parent.
// Never use it as the worker, host seat, board address or conversation key.
export function preferredDesk(person, homes) {
  if (person.parent) return
  const key = person.linked ? person.worktree : 'current'
  return Object.hasOwn(homes, key) ? homes[key] : undefined
}
