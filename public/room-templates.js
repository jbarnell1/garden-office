import { capacityOf, generate, sampleRoles } from './architect.js'
import { miniature } from './miniature.js'
import { readRoomCode, roomCode } from './room-code.js'
import { icon } from './studio-ui.js'

export const roomTemplates = [
  {
    name: 'Cove',
    plan: { width: 10.8, depth: 8.8, deskShift: 0.14, glass: true, garden: true, veranda: true },
    decor: { gallery: 'terrarium', planter: 'herbs', rug: 'quilt', nook: 'moss' },
  },
  {
    name: 'Loft',
    plan: { width: 13.8, depth: 10.4, deskShift: -0.14, glass: false, garden: false },
    decor: { gallery: 'vinyl', rug: 'sunrise', nook: 'rose' },
  },
  {
    name: 'Atrium',
    plan: { width: 17.2, depth: 12.4, deskShift: 0, glass: true, garden: true },
    decor: { gallery: 'model', planter: 'lanterns', rug: 'tide', nook: 'indigo' },
  },
]

export function roomControls() {
  return `<details id="room-templates">
    <summary>${icon('layout-grid', 16)} Room templates ${icon('chevron-down', 16)}</summary>
    <div class="room-row"></div>
    <div class="postcard-tools">
      <button type="button" data-copy-room>${icon('copy', 15)} Copy code</button>
      <button type="button" data-open-room>Paste code</button>
      <button type="button" data-undo-room aria-label="Undo room preview" hidden>Undo</button>
    </div>
    <div class="postcard-import" hidden>
      <input type="text" aria-label="Room code" placeholder="room-1.…" maxlength="64" autocomplete="off" spellcheck="false">
      <button type="button" data-read-room>Preview</button>
    </div>
    <div class="room-status" role="status"></div>
    <small>Room codes carry only the floor shape and furnishings. Your team, floor names and scenery stay here.</small>
  </details>`
}

function thumbnail({ name, plan }, i) {
  const seats = capacityOf(plan.width, plan.depth)
  const floor = generate(name, 0, sampleRoles.slice(0, seats), plan)
  return `<button type="button" data-room="${i}" aria-pressed="false" aria-label="${name}, ${seats} desks per floor">
    ${miniature({ plan: floor, people: [] }, true)}<b>${name}</b><span>${seats} per floor</span>
  </button>`
}

export function bindRooms(panel, { current, preview }) {
  const row = panel.querySelector('.room-row')
  const undo = panel.querySelector('[data-undo-room]')
  const field = panel.querySelector('input')
  const note = panel.querySelector('[role=status]')
  let restore,
    revision = 0
  panel.ontoggle = () => {
    if (panel.open && !row.childElementCount) row.innerHTML = roomTemplates.map(thumbnail).join('')
  }
  function showField(text) {
    field.parentElement.hidden = false
    field.value = text
    field.focus()
    field.select()
  }
  function clear(active) {
    revision++
    for (const button of row.children) button.setAttribute('aria-pressed', String(button === active))
    restore = undefined
    undo.hidden = field.parentElement.hidden = true
    field.value = note.textContent = ''
  }
  function select(button) {
    const room = button ? roomTemplates[+button.dataset.room] : readRoomCode(field.value.trim())
    if (!room) {
      note.textContent = 'Use a complete room code starting with room-1.'
      return
    }
    // One undo returns to the draft before the first preview, even when
    // several rooms were compared. The editor owns the draft and its metadata.
    const previous = restore
    const revert = preview(room)
    clear(button)
    restore = previous ?? revert
    undo.hidden = false
    if (!button) undo.focus()
    note.textContent = 'Preview on all floors. Choose Apply layout to keep it.'
  }
  panel.onclick = async (e) => {
    const button = e.target.closest('button')
    if (!button) return
    e.stopPropagation()
    const ticket = ++revision
    if (button.hasAttribute('data-room')) select(button)
    if (button.hasAttribute('data-read-room')) select()
    if (button.hasAttribute('data-open-room')) {
      note.textContent = ''
      showField('')
    }
    if (button === undo && restore) {
      restore()
      clear()
      panel.querySelector('summary').focus()
      note.textContent = 'Previous room restored.'
    }
    if (button.hasAttribute('data-copy-room')) {
      const { plan, decor } = current()
      let code
      try {
        code = roomCode(plan, decor)
      } catch {
        note.textContent = 'Check the room size and furnishings before copying.'
        return
      }
      try {
        await navigator.clipboard.writeText(code)
        if (ticket === revision) note.textContent = 'Room code copied. Paste it in another office to preview.'
      } catch {
        if (ticket !== revision) return
        showField(code)
        note.textContent = 'Code selected. Copy it with your keyboard.'
      }
    }
  }
  field.onkeydown = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    select()
  }
  return clear
}
