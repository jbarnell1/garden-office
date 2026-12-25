import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// One small, private JSON file beside the app's own settings. A missing file
// is an ordinary first visit. Anything unexpected is an error for the caller.
export function privateFile(directory, name) {
  const file = join(directory, name)
  return {
    read() {
      try {
        const stat = lstatSync(file)
        if (!stat.isFile() || stat.size > 256 * 1024) throw Error('Unexpected settings file')
        return JSON.parse(readFileSync(file, 'utf8'))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    },
    save(value) {
      const tmp = file + '.' + randomUUID()
      writeFileSync(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
      try {
        renameSync(tmp, file)
      } catch (error) {
        unlinkSync(tmp)
        throw error
      }
    },
  }
}
