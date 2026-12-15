// Address names by physical level. An empty upper floor may reopen later.
export function floorNames(input) {
  if (!Array.isArray(input)) return []
  const names = Array.from(input.slice(0, 25), (value) =>
    typeof value === 'string'
      ? Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim())
          .slice(0, 20)
          .join('')
      : '',
  )
  while (names.length && !names.at(-1)) names.pop()
  return names
}

const trees = [
  'Cedar',
  'Willow',
  'Maple',
  'Laurel',
  'Aspen',
  'Pine',
  'Alder',
  'Linden',
  'Hazel',
  'Birch',
  'Elm',
  'Olive',
  'Spruce',
  'Beech',
  'Oak',
  'Juniper',
  'Rowan',
  'Cypress',
  'Cherry',
  'Poplar',
  'Fir',
  'Hemlock',
  'Dogwood',
  'Redwood',
  'Chestnut',
]

// Room styling and purpose are independent. A drafting table alone doesn't
// make a floor a planning department.
export function roomName(roles) {
  if (roles.includes('planning')) return 'Planning loft'
  if (roles.includes('intake')) return 'Garden studio'
  if (roles.includes('github')) return 'Code workshop'
  if (roles.includes('teams')) return 'Team lounge'
  if (roles.includes('review')) return 'Review room'
  return 'Garden studio'
}

export function nameFloors(floors, names) {
  const custom = floorNames(names)
  const taken = new Set(custom.slice(0, floors.length).map((name) => name.toLowerCase()))
  for (const [level, { plan }] of floors.entries()) {
    let name = plan.name
    if (taken.has(name.toLowerCase())) {
      const room = name.split(' ').at(-1)
      const tree = trees.find((t) => !taken.has((t + ' ' + room).toLowerCase()))
      name = tree ? tree + ' ' + room : 'Floor ' + (level + 1)
    }
    plan.name = custom[level] || name
    taken.add(plan.name.toLowerCase())
  }
}
