import { esc, validPortrait } from './studio-ui.js'
import { peoplePractice } from './people-practice.js'
import { morningExample } from './maya-example.js'
import { localIntake } from './maya-local.js'

export function headquartersDesk(options) {
  const { modal, example, portraits, project, board } = options
  function open(resume) {
    options.panel(
      'Reception',
      `<section id="headquarters">
   <div class="hq-right">
    <div class="hq-host">
     ${validPortrait(portraits[0]) ? `<img src="${portraits[0]}" alt="">` : ''}
     <div><b>Maya</b><small>Chief of staff · ${example ? 'Fictional morning' : esc(project)}</small></div>
    </div>
    <div class="hq-story" tabindex="-1"></div>
    <div class="hq-nav"><button data-home>Start over</button><button data-hq-people>People</button><button data-hq-board>Planning board</button>${options.home ? '<button data-hq-arrivals>Desk shortcuts</button>' : ''}</div>
   </div>
  </section>`,
    )
    const root = modal.querySelector('#headquarters')
    if (options.home) root.querySelector('[data-hq-arrivals]').onclick = () => options.home.open(true)
    const story = root.querySelector('.hq-story')
    const active = () => root.isConnected && modal.open && (example || options.available())
    const page = (html, actions = {}, initial = false) => {
      if (!active()) return
      options.invite()
      story.innerHTML = html
      root.querySelector('[data-home]').hidden = initial
      for (const [id, callback] of Object.entries(actions)) {
        const el = story.querySelector('[data-' + id + ']')
        if (el)
          el.onclick = () => {
            if (active()) callback()
          }
      }
      root.closest('.hq-panel').scrollTop = 0
      if (!initial) story.focus({ preventScroll: true })
    }
    const people = (profile) =>
      peoplePractice({
        sheet: options.panel,
        back: open,
        example,
        portraits,
        profile: typeof profile === 'string' ? profile : undefined,
      })
    root.querySelector('[data-hq-people]').onclick = people
    root.querySelector('[data-hq-board]').onclick = board
    root.querySelector('[data-home]').onclick = open
    const ctx = {
      ...options,
      open,
      people,
      root,
      story,
      page,
      active,
      present: (row, follow) => options.invite(root, row, follow),
    }
    if (example) morningExample(ctx)
    else localIntake(ctx, resume)
    modal.scrollTop = 0
    story.focus({ preventScroll: true })
  }
  open()
}
