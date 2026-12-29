import { pageLimit, environmentName } from './contracts-sites.js'
import { siteIcon } from './connected-sites.js'
import { icon } from './studio-ui.js'

// Only one page may occupy the native overlay. Parked documents stay alive,
// with their original conversation identity and independent browsing position.
const pages = new Map()
let desk = {},
  current,
  button,
  list,
  owner
export const showing = () => !!current
export const full = () => pages.size >= pageLimit
export const owns = (id) => pages.has(id)
export const surfaceEvent = (id, state, host) => pages.get(id)?.receive(state, host)
export function existing(url) {
  return [...pages.values()].find((item) => item.desk.id === desk.id && item.url === url)
}
export function closePages() {
  for (const item of pages.values()) item.close(true)
}
export function register(item) {
  item.desk = { id: desk.id, name: desk.name }
  pages.set(item.id, item)
  activate(item.id)
}
export function activate(id) {
  current = id
  withdraw()
}
export function release(id, keep = false) {
  if (current === id) current = undefined
  if (!keep) pages.delete(id)
  refresh()
}
function withdraw() {
  owner?.removeEventListener('close', refresh)
  list?.remove()
  button?.remove()
  list = button = owner = undefined
}
export function closeExamples() {
  for (const item of pages.values()) if (item.example) item.close(true)
}
export function deskChanged(event) {
  desk = event.detail ?? {}
  refresh()
}
function refresh() {
  withdraw()
  if (current || !pages.size) return
  const items = Array.from(pages.values()).sort(
    (a, b) => Number(b.desk.id === desk.id) - Number(a.desk.id === desk.id),
  )
  owner = Array.from(document.querySelectorAll('dialog:modal')).at(-1) ?? document.body
  owner.addEventListener('close', refresh, { once: true })
  button = document.createElement('button')
  button.type = 'button'
  button.className = 'ws-return'
  button.innerHTML = icon('layers', 17)
  button.title = items.length === 1 ? 'Return to ' + items[0].label : items.length + ' pages at your desk'
  button.setAttribute('aria-label', button.title)
  if (desk.head?.isConnected && owner === document.body) {
    button.append(String(items.length))
    desk.head.querySelector('[data-chat=focus]').before(button)
  } else {
    button.popover = 'manual'
    button.append(button.title)
    owner.append(button)
    button.showPopover()
  }
  if (items.length === 1) {
    button.onclick = items[0].resume
    return
  }
  list = document.createElement('div')
  list.className = 'ws-stack'
  list.popover = 'auto'
  list.setAttribute('role', 'group')
  list.setAttribute('aria-label', 'Set aside at your desk')
  for (const item of items) {
    const row = document.createElement('button')
    row.type = 'button'
    row.dataset.platform = item.info.service ?? ''
    row.innerHTML =
      (item.document ? icon('file-text', 19) : siteIcon(item.info.service, 19)) + '<span><b></b><small></small></span>' + icon('arrow-up-right')
    row.querySelector('b').textContent = item.label
    row.querySelector('small').textContent = [
      item.desk.name,
      environmentName(item.info.environment),
      item.host,
    ]
      .filter(Boolean)
      .join(' · ')
    row.title = item.document ? item.label : item.url
    row.onclick = item.resume
    list.append(row)
  }
  owner.append(list)
  if (!button.popover) {
    list.classList.add('ws-near')
    const anchor = button,
      panel = list
    list.addEventListener('beforetoggle', (event) => {
      if (event.newState !== 'open') return
      const rect = anchor.getBoundingClientRect()
      panel.style.setProperty('--ws-top', Math.max(8, Math.min(innerHeight * 0.27, rect.bottom + 8)) + 'px')
      panel.style.setProperty(
        '--ws-right',
        Math.max(12, Math.min(innerWidth - 370, innerWidth - rect.right - 40)) + 'px',
      )
    })
  }
  button.popoverTargetElement = list
  const popover = list
  list.addEventListener('toggle', () => {
    if (popover.matches(':popover-open')) popover.querySelector('button').focus()
  })
}
