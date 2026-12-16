import { digest } from './events.mjs'

export const windowKey = /^[1-9]\d{0,9}:[1-9]\d{0,18}:[1-9]\d{0,15}$/
export const windowFingerprint = (key) => digest('window-v1', key)
export const fingerprint = (server, pane, processId) => digest('tmux-v1', server, pane, processId)

// Environment only. Never inspect the hook payload or persist the tmux socket,
// process IDs, pane identifier, or the CLI's actual session ID.
export function returnTarget(env = process.env) {
  if (env.GARDEN_RETURN?.startsWith('window:')) {
    const key = env.GARDEN_RETURN.slice(7)
    return windowKey.test(key) ? windowFingerprint(key) : undefined
  }
  const launch = /^tmux:([1-9]\d{0,9})$/.exec(env.GARDEN_RETURN || '')
  if (!launch || !/^%\d{1,10}$/.test(env.TMUX_PANE)) return
  const server = /,([1-9]\d{0,9}),\d+$/.exec(env.TMUX || '')
  if (server) return fingerprint(server[1], env.TMUX_PANE, launch[1])
}
