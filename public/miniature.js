import { floorPlan } from './blocking.js'
import { esc, icon } from './studio-ui.js'

// A paper model of the same metres and furniture positions as the walkable room.
// The small overhead view is independent of the main renderer and camera.
const pt = (x, z, h = 0) => [x - z * 0.57, x * 0.29 + z * 0.54 - h].map((n) => +n.toFixed(2)).join(',')
const face = (fill, ...points) => `<polygon fill="${fill}" points="${points.join(' ')}"/>`
function block(x, z, w, d, h, top, front = '#d49b72', side = '#b87c60', y = 0) {
  const l = x - w / 2,
    r = x + w / 2,
    a = z - d / 2,
    b = z + d / 2
  const f = pt(l, b, h + y),
    g = pt(r, b, h + y),
    k = pt(r, a, h + y)
  return (
    face(side, k, g, pt(r, b, y), pt(r, a, y)) +
    face(front, f, g, pt(r, b, y), pt(l, b, y)) +
    face(top, pt(l, a, h + y), k, g, f)
  )
}
function plant(x, z, scale = 1, h = 0) {
  return `<g transform="translate(${pt(x, z, h)}) scale(${scale})">
    <ellipse rx=".8" ry=".4" fill="#59371f20"/>
    <path fill="#d58e65" d="M-.42-.61h.84L.3-.05Q0 .14-.3-.05Z"/>
    <ellipse cy="-.61" rx=".43" ry=".19" fill="#804e39"/>
    <path fill="#478464" d="M0-.53C-.84-.58-.87-1.25-.93-1.55Q-.15-1.4 0-.53M0-.53Q-.7-1.8 0-2.32Q.51-1.83 0-.53"/>
    <path fill="#84ad69" d="M0-.53Q-.21-1.75.92-1.85Q.9-.8 0-.53M0-.53Q-.78-1.02-.5-1.92Q.35-1.37 0-.53"/>
    <path fill="#bbce77" d="M0-.54Q.08-1.49.6-1.44Q.78-.8 0-.54"/>
  </g>`
}
function desk(x, z, occupied, waiting) {
  const color = waiting ? '#f5ac37' : occupied ? '#528578' : '#abaaa3'
  return `<g class="modelDesk">
    <ellipse cx=".12" cy=".2" rx="1.38" ry=".53" transform="translate(${pt(x, z)}) rotate(16)" fill="#86534322"/>
    ${block(x, z - 0.7, 0.8, 0.65, 0.8, color, color, '#7b7166')}
    ${block(x, z - 1, 0.84, 0.18, 0.86, color, color, '#5c6256', 0.44)}
    ${block(x, z, 1.9, 0.6, 0.65, '#efcc9c', '#daa97b', '#bf8758')}
    ${block(x, z, 2.06, 0.86, 0.18, '#ffdfac', '#edbb88', '#c88d60', 0.65)}
    ${block(x, z + 0.06, 0.98, 0.15, 0.63, '#587571', occupied ? '#45696a' : '#999a8d', '#405754', 0.83)}
    ${block(x + 0.72, z + 0.1, 0.32, 0.33, 0.09, '#fffdf4', '#ebc7a1', '#b69b7e', 0.83)}
    ${waiting ? `<circle cx="0" cy="0" r=".57" transform="translate(${pt(x, z, 2)})" stroke="#fff5ce" stroke-width=".17" fill="#e89018"/>` : ''}
  </g>`
}
export function miniature({ plan, people }, offline = false) {
  const p = floorPlan(plan),
    w = p.width / 2,
    d = p.depth / 2
  const W = w + d * 0.57 + 0.7,
    H = w * 0.29 + d * 0.54 + 1.55
  const glass = '#c8ded4',
    sill = '#e5b68c'
  let art = `<g transform="translate(.25 .38)" opacity=".12">${block(0, 0, 2 * w, 2 * d, 0.25, '#725439', '#725439', '#725439', -0.25)}</g>`
  art += block(0, 0, 2 * w, 2 * d, 0.32, p.floor ? '#f7e0ca' : '#faedd7', sill, '#bf8c6d', -0.32)
  art +=
    block(0, -d, p.width, 0.12, 2.12, sill, glass) + block(-w, 0, 0.12, p.depth, 2.12, sill, glass, '#aecbc4')
  for (let x = -w; x < w; x += 2.3) art += block(x, -d, 0.12, 0.12, 2.14, '#ffedcc')
  for (let z = -d; z <= d; z += 2.3) art += block(-w, z, 0.12, 0.12, 2.14, '#ffedcc')
  // Window light and a pinboard on the back wall.
  for (let x = 2 - w; x < w - 1.55; x += 2.3)
    art += face('#fffde858', pt(x, -d), pt(x + 1.55, -d), pt(x - 0.4, 1), pt(x - 1.95, 1))
  art += block(0, -d + 0.14, 2.55, 0.16, 1.25, '#d29f70', '#f6cd93', '#be8f63', 0.5)
  for (const [i, c] of ['#f7faf4', '#efa089', '#fffced'].entries())
    art += block((i - 1) * 0.72, -d + 0.26, 0.51, 0.1, 0.57, '#f3dcc5', c, c, 0.75 + (i % 2) * 0.2)
  art +=
    block(...p.nook, 2.32, 0.85, 0.69, '#f0bca0', '#e79a84') + block(...p.cafe, 0.68, 2.4, 0.92, '#fffaf0')
  art += plant(w - 0.6, -d + 0.63, 0.77)
  const items = p.desks.map(([x, z], i) => ({
    x,
    z,
    art: desk(x, z, !!people[i], !offline && people[i]?.type === 'waiting'),
  }))
  if (p.garden)
    items.push({
      x: p.bed[0],
      z: p.bed[1],
      art: p.floor ? block(...p.bed, 1.5, 1.5, 0.83, '#fffaea') : plant(...p.bed, 1.32),
    })
  items.sort((a, b) => a.z - b.z || a.x - b.x)
  art += items.map((item) => item.art).join('')
  if (p.glass)
    art += `<g opacity=".55">${block(p.study.x + 1.35, p.study.z, 2.7, 0.09, 1.6, '#89b5b1', '#b7dbd7')}</g>`
  art += `<ellipse transform="translate(${pt(...p.table)}) rotate(15)" rx="1.9" ry="1" fill="#e49f894a"/>`
  for (const stool of p.stools) art += block(...stool, 0.65, 0.7, 0.5, '#fab99b', '#d88f76')
  art += block(...p.table, 1.35, 1.1, 0.82, '#fffcdf')
  art += plant(p.table[0], p.table[1] - 0.2, 0.38, 0.82)
  art += plant(-w + 0.72, d - 0.66) + plant(0.24, d - 0.29, 0.65)
  return `<svg class="miniature" aria-hidden="true" viewBox="${-W} ${-H - 1} ${2 * W} ${2 * H}">${art}</svg>`
}

export function floorCards(floors, level, offline) {
  return floors
    .map((floor, i) => {
      const occupants = floor.people.filter(Boolean)
      const waiting = offline ? [] : occupants.filter((p) => p.type === 'waiting').map((p) => p.name)
      const names = occupants.map((p) => p.name)
      const here = level === i
      return `<button data-level="${i}" ${here ? 'aria-current="location"' : ''}>
      ${miniature(floor, offline)}
      <span><small>Floor ${String(i + 1).padStart(2, '0')}${here ? ' · Here' : ''}</small>
      <b>${esc(floor.plan.name)}</b>
      <span>${esc(names.join(' · ') || 'Open desks')}</span>
      ${waiting.length ? `<strong>Needs you · ${esc(waiting.join(', '))}</strong>` : ''}</span>
      ${icon(here ? 'check' : 'chevron-right', 16)}
    </button>`
    })
    .join('')
}
