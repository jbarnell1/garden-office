import { webAddress } from '../public/web-address.js'
import { privateFile } from './private-file.mjs'

// Which sign-in pages a person agreed to, per remembered session. Addresses
// only: the session itself keeps cookies, and nothing here can sign anyone in.
const pageLimit = 24
const profile = /^(?:github|[a-f0-9]{64})-(?:work|personal)$/
const valid = (origin) => {
  const link = webAddress(origin)
  return !!link?.secure && link.origin === origin
}
export function signInMemory(directory) {
  const sets = new Map()
  let file
  const disk = () => (file ??= privateFile(directory(), 'garden-sign-in.json'))
  function all() {
    const value = disk().read()
    return Object.fromEntries(
      Object.entries(value && typeof value === 'object' ? value : {})
        .filter(([key, list]) => profile.test(key) && Array.isArray(list))
        .map(([key, list]) => [key, list.filter(valid).slice(-pageLimit)]),
    )
  }
  // Losing this file only means being asked again.
  function save(key, list) {
    try {
      const { [key]: _old, ...rest } = all()
      disk().save(list.length ? { ...rest, [key]: list } : rest)
    } catch {
      console.warn('Could not save the sign-in pages.')
    }
  }
  return {
    /** The live set for one session. A temporary visit gets its own, unsaved. */
    read(key) {
      if (!key) return new Set()
      if (!sets.has(key)) {
        let list = []
        try {
          list = all()[key] ?? []
        } catch {}
        sets.set(key, new Set(list))
      }
      return sets.get(key)
    },
    add(key, set, origin) {
      if (!valid(origin)) return
      set.add(origin)
      if (key) save(key, [...set].slice(-pageLimit))
    },
    forget(key) {
      sets.get(key)?.clear()
      save(key, [])
    },
  }
}
