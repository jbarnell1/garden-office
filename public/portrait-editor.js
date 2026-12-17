import { locations } from './climate.js'
import { icon } from './studio-ui.js'
import { officeCat } from './contracts-cat.js'

const imageData = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

// Only the current outfit and these two preset ids enter the camera.
// The image is never read back from the live office canvas or stored.
export function portraitEditor({ sheet, modal, look, region, render, desktop, cat }) {
  const poses = { wave: 'Wave', coffee: 'Coffee', cat: officeCat(cat).name }
  const canCopy = !!(navigator.clipboard?.write && window.ClipboardItem)
  sheet(
    'Portrait studio',
    `<div id="portrait-studio">
    <div class="portrait-frame">
      <img alt="" hidden>
      <span role="status">Setting the scene…</span>
    </div>
    <div class="portrait-poses" role="group" aria-label="Pose">
      ${Object.entries(poses)
        .map(([id, label]) => `<button data-pose="${id}">${label}</button>`)
        .join('')}
    </div>
    <div class="between">
      <select aria-label="Portrait background">
       ${Object.entries(locations)
         .map(([id, label]) => `<option value="${id}" ${region === id ? 'selected' : ''}>${label}</option>`)
         .join('')}
      </select>
      <small>1,200 × 1,200 · PNG</small>
    </div>
    <div class="portrait-actions">
     ${canCopy ? `<button class="${desktop ? 'primary' : 'secondary'}" data-copy-print disabled>${icon('copy', 15)} Copy image</button>` : ''}
     ${!desktop ? `<button class="primary" data-save-print disabled>${icon('download', 15)} Save PNG</button>` : ''}
    </div>
    <small role="status">Only the illustration is included.</small>
 </div>`,
  )
  const root = modal.querySelector('#portrait-studio')
  const img = root.querySelector('img')
  const note = root.querySelector('small[role=status]')
  const place = root.querySelector('select')
  const prompt = root.querySelector('span[role=status]')
  const buttons = root.querySelectorAll('[data-pose]')
  const actions = root.querySelectorAll('.portrait-actions button')
  let pose = 'wave',
    generation = 0,
    file = null
  const current = (id) => id === generation && root.isConnected && modal.open
  async function preview() {
    const id = ++generation
    const selected = { pose, region: place.value, cat: officeCat(cat).id }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.pose === pose))
    for (const action of actions) action.disabled = true
    file = null
    note.textContent = 'Only the illustration is included.'
    prompt.textContent = 'Setting the scene…'
    root.setAttribute('aria-busy', 'true')
    try {
      // Yield to paint and collapse rapidly repeated choices before rendering.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      if (!current(id)) return
      const print = await render(look, selected)
      if (!current(id)) return
      const url = await imageData(print)
      if (!current(id)) return
      img.src = url
      img.alt = poses[pose] + ' portrait in ' + locations[selected.region]
      img.hidden = false
      file = print
      prompt.textContent = ''
      for (const action of actions) action.disabled = false
      if (!actions.length) note.textContent = 'Use the browser edition to save this portrait.'
    } catch {
      if (!current(id)) return
      img.hidden = true
      prompt.textContent = 'Couldn’t render this portrait. Choose a pose to try again.'
    } finally {
      if (current(id)) root.setAttribute('aria-busy', 'false')
    }
  }
  for (const button of buttons)
    button.onclick = () => {
      pose = button.dataset.pose
      preview()
    }
  place.onchange = preview
  root.querySelector('[data-save-print]')?.addEventListener('click', () => {
    if (!file) return
    const link = document.createElement('a')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download = 'garden-office-' + place.value + '-' + pose + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  })
  root.querySelector('[data-copy-print]')?.addEventListener('click', async () => {
    const id = generation
    if (!file) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      if (current(id)) note.textContent = 'Portrait copied.'
    } catch {
      if (current(id))
        note.textContent = desktop
          ? 'Copy unavailable. Try the browser edition.'
          : 'Copy unavailable. Try Save PNG.'
    }
  })
  modal.addEventListener(
    'close',
    () => {
      file = null
      generation++
      img.removeAttribute('src')
    },
    { once: true },
  )
  preview()
}
