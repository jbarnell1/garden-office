import { esc, icon, validPortrait } from './studio-ui.js'
import { peoplePractice } from './people-practice.js'
import { morningExample } from './maya-example.js'
import { localIntake } from './maya-local.js'

let print
export function headquartersDesk(options) {
  const { sheet, modal, example, portraits, picture, project, board } = options
  function open(resume) {
    sheet(
      'Headquarters',
      `<section id="headquarters">
   <div class="hq-garden">
    <div class="hq-island" aria-hidden="true"></div>
    <button data-hq-people class="hq-pin">${icon('sprout', 15)} People &amp; practice</button>
   </div>
   <div class="hq-right">
    <div class="hq-host">
     ${validPortrait(portraits[3]) ? `<img src="${portraits[3]}" alt="">` : ''}
     <div><b>Maya</b><small>Chief of staff · ${example ? 'Fictional morning' : esc(project)}</small></div>
    </div>
    <div class="hq-story" tabindex="-1"></div>
    <div class="hq-nav"><button data-home>Reception</button><button data-hq-board>Planning board</button></div>
   </div>
  </section>`,
    )
    const root = modal.querySelector('#headquarters')
    const story = root.querySelector('.hq-story')
    const active = () => root.isConnected && modal.open && (example || options.available())
    const page = (html, actions = {}, initial = false) => {
      if (!active()) return
      story.innerHTML = html
      for (const [id, callback] of Object.entries(actions)) {
        const el = story.querySelector('[data-' + id + ']')
        if (el)
          el.onclick = () => {
            if (active()) callback()
          }
      }
      modal.scrollTop = 0
      if (!initial) story.focus({ preventScroll: true })
    }
    print ??= picture().catch(() => {
      print = undefined
    })
    print.then((canvas) => {
      if (canvas && active()) root.querySelector('.hq-island').append(canvas)
    })
    const people = () => peoplePractice({ sheet, back: open, example, portraits })
    root.querySelector('[data-hq-people]').onclick = people
    root.querySelector('[data-hq-board]').onclick = board
    root.querySelector('[data-home]').onclick = open
    const ctx = { ...options, open, people, root, story, page, active }
    if (example) morningExample(ctx)
    else localIntake(ctx, resume)
    modal.scrollTop = 0
    story.focus({ preventScroll: true })
  }
  open()
}
