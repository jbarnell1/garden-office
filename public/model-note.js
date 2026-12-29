import { modelName } from './contracts-models.js'
import { icon } from './studio-ui.js'

const names = new Intl.ListFormat('en', { type: 'conjunction' })

/** Who could move to a newer model right now, and which one.
 * @param {Array<{id:string, model:string}>} news @param {any[]} rows */
export function modelOffer(news, rows) {
  for (const item of news ?? []) {
    const people = rows.filter((row) => row.newer?.note === item.id && row.state === 'idle' && !row.team)
    if (people.length) return { ...item, people }
  }
}

// A quiet card when a provider brings a newer version of a model somebody
// here is using. Nobody moves until their person says so.
/** @param {{root:HTMLElement, nameOf:(row:any)=>string, move:(row:any)=>Promise<unknown>, seen:(note:string)=>Promise<unknown>}} ports */
export function modelNote({ root, nameOf, move, seen }) {
  let shown = '',
    offer,
    moving = false,
    quiet = true,
    failed = ''
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('button')
    if (!button || !offer || moving) return
    const { id, people } = offer
    if (button.dataset.model === 'later') {
      offer = undefined
      paint()
      return void seen(id).catch(() => {})
    }
    const chosen = button.dataset.model === 'one' ? people.slice(0, 1) : people
    moving = true
    failed = ''
    paint()
    const stayed = []
    // One at a time. Each closes one connection and opens another.
    for (const row of chosen) await move(row).catch(() => stayed.push(nameOf(row)))
    moving = false
    if (stayed.length) failed = names.format(stayed) + (stayed.length > 1 ? ' are' : ' is') + ' still on the earlier model.'
    paint()
  })
  function paint() {
    root.hidden = quiet || !offer
    if (root.hidden) {
      shown = ''
      return root.replaceChildren()
    }
    const who = offer.people.map(nameOf)
    const state = JSON.stringify([offer.id, who, moving, failed])
    if (state === shown) return
    shown = state
    root.innerHTML = `${icon('sprout', 20)}<div><b></b><p></p><div class="model-moves"></div></div>`
    root.querySelector('b').textContent = modelName(offer.model) + ' is here'
    root.querySelector('p').textContent = moving
      ? 'Moving…'
      : failed ||
        (who.length === 1
          ? `${who[0]} is resting and can move over with the conversation so far.`
          : `${names.format(who.length > 3 ? [...who.slice(0, 2), who.length - 2 + ' others'] : who)} are resting and can move over with their conversations.`)
    const add = (key, text) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.model = key
      button.textContent = text
      button.disabled = moving
      root.querySelector('.model-moves').append(button)
    }
    add('one', 'Move ' + who[0])
    if (who.length > 1) add('all', who.length === 2 ? 'Move both' : 'Move all ' + who.length)
    add('later', 'Not now')
  }
  return {
    update(next) {
      if (!moving) offer = next
      paint()
    },
    hush(value) {
      if (quiet === value) return
      quiet = value
      paint()
    },
  }
}
