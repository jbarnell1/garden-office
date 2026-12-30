import { homeReview } from './home-review.js'
import { rehearsal, dressRehearsal } from './home-rehearsal.js'
import { terminalDrawer } from './terminal-drawer.js'
import { icon } from './studio-ui.js'

export function homeTools({
  project,
  modal,
  sheet,
  context,
  draft,
  visit,
  manual,
  portrait,
  beforeSwitch,
  changed,
  busy,
  restage,
}) {
  const demo = !!project.hosted
  const app = !demo && !project.simulation && window.gardenDesktop
  const available = demo || !!app?.intake
  const tools = document.querySelector('#home-tools')
  if (!available) return
  const request = demo ? rehearsal() : app.intake
  let links = [],
    snapshot,
    update = 0,
    labels = []
  const terminal =
    demo || project.explicit
      ? terminalDrawer({
          demo,
          context: () => ({ ...context(), arrivals: links }),
          draft,
          busy,
          async seat({ session, pane }) {
            if (!demo && !(await app.terminal.links())?.some((r) => r.pane === pane && r.session === session))
              return
            visit({ session, name: demo ? 'Iris' : undefined })
          },
          onChange({ open, expanded }) {
            document.body.classList.toggle('terminal-visible', open)
            document.body.classList.toggle('terminal-full', expanded)
            const button = tools.querySelector('[data-command=terminal]')
            if (button) {
              button.setAttribute('aria-expanded', String(open))
              button.title = 'Terminal · ' + terminal.shortcut
            }
            if (open) void updateLinks()
            changed()
          },
        })
      : undefined
  tools.hidden = false
  tools.innerHTML =
    `<button data-command="home" title="Bring in my work" aria-label="Bring in my work">${icon('sprout', 17)}<span>Bring in my work</span></button>` +
    (terminal?.available
      ? `<button data-command="terminal" aria-label="Terminal" title="Terminal · ${terminal.shortcut}" aria-expanded="false">${icon('code-2', 19)}</button>`
      : '')
  const trigger = tools.querySelector('[data-command=home]')
  async function updateLinks() {
    if (!app?.terminal || !project.explicit || document.hidden) return
    const found = await app.terminal.links().catch(() => undefined)
    if (!Array.isArray(found)) return
    links = found.map((r) => ({ ...r, name: context().name(r.session) || 'agent' }))
    terminal?.refresh()
  }
  async function refresh() {
    const seq = ++update
    if (demo) {
      const data = await request({ action: 'discover' })
      if (seq !== update) return
      labels = data.candidates.filter((c) => c.placed)
      restage()
      return
    }
    if (!project.explicit) return
    const result = await request({ action: 'display' }).catch(() => null)
    if (seq === update) labels = result?.labels ?? []
  }
  const review = homeReview({
    demo,
    modal,
    sheet,
    request: async (req) => {
      const result = await request(req)
      if (req.action === 'discover' && result?.status === 'ok') snapshot = result
      return result
    },
    portrait,
    manual: demo ? undefined : manual,
    advice: app?.intakeAdvice,
    changed: refresh,
    terminal: terminal?.available ? () => terminal.toggle() : undefined,
    async visit(row) {
      const office = snapshot?.offices.find((o) => o.id === row.origin)
      if (demo || office?.active) return visit(row)
      if (!office) return
      await beforeSwitch()
      await app.visitProject(office.id, false, row.id)
    },
  })
  const open = (pins = false) => {
    terminal?.hide()
    trigger.dataset.news = 'false'
    return review(pins)
  }
  if (project.explicit && app) {
    void refresh()
    app.onResting((on) => {
      if (!on) void refresh()
    })
    app.onHomeVisit?.(async (id) => {
      const result = await request({ action: 'displayVisit', id }).catch(() => null)
      if (!result?.row || busy()) return
      await refresh()
      visit(result.row)
    })
    setInterval(updateLinks, 6000)
    setInterval(async () => {
      if (document.hidden || busy()) return
      const result = await request({ action: 'arrivals' }).catch(() => null)
      if (!result?.arrivals?.length) return
      trigger.dataset.news = 'true'
      trigger.title = 'New arrivals · Review with Maya'
      if (result.arrivals.some((r) => r.placed)) await refresh()
    }, 30000)
  }
  return {
    open,
    terminal,
    dress(office) {
      if (demo && labels.length) dressRehearsal(office, labels)
    },
    mark(rows) {
      for (const p of rows) {
        const saved = labels.find((r) => r.session === p.id && r.provider === p.host)
        if (!saved || p.parent) continue
        if (saved.alias) p.name = saved.alias
        if (saved.role && p.role === 'Session') p.role = saved.role
      }
    },
    async here() {
      await updateLinks()
      const row = links.find((r) => r.session === context().selected)
      return row ? terminal.view(row.pane) : terminal.newHere()
    },
  }
}
