import { ambientSchedule } from './ambient-action.js'
import { crewCount, crewRequest } from './crew.js'

// A brief receipt stays with its observed participant. It never replaces
// the worker's name or a request that needs the user's attention.
export function receipt(id, connections, now) {
  const e = connections.find((row) => row.expires > now && (row.from === id || row.to === id))
  if (!e) return ''
  if (e.finishedBetweenPolls) return e.to === id ? e.finishedBetweenPolls + ' finished' : ''
  const sent = e.from === id
  const peer = sent ? e.b : e.a
  if (!peer) return ''
  const place = peer.name + (e.across ? ' · F' + (peer.level + 1) : '')
  if (e.source === 'Teammate started') return (sent ? 'Teammate · ' : 'Lead · ') + place
  if (e.source === 'Teammate finished') return sent ? 'Finished → ' + place : peer.name + ' finished'
  const verb = {
    deliver: 'Handoff',
    brief: 'Briefing',
    review: 'Review',
    visit: e.source?.includes('reply') ? 'Reply' : 'Request',
  }[e.kind]
  return verb ? verb + (sent ? ' → ' : ' ← ') + place : ''
}

const margin = 6
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi))
const overlaps = (a, b) =>
  a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

// Fit at most six actual button rectangles between the camera controls.
// Try the natural anchor first. If people converge, try the nearest side
// or a higher row, keeping a small clear area around the other faces.
export function placeTags(rows, { width, top, bottom }) {
  const positions = new Map()
  const visible = rows.filter(
    (r) =>
      r.opacity >= 0.16 &&
      r.left >= 0 &&
      r.left <= width &&
      r.top >= 0 &&
      r.top < bottom &&
      r.w > 0 &&
      r.h > 0 &&
      r.w <= width - margin * 2,
  )
  const faces = visible.map((r) => ({ x: r.left - 12, y: r.top + margin, w: 24, h: 28 }))
  const placed = []
  for (const row of visible.sort((a, b) => b.priority - a.priority || a.index - b.index)) {
    const { w, h, left } = row
    const anchor = left - w / 2
    const base = row.top - h
    if (row.top < top + h - 8 || h > bottom - top) continue
    const natural = { x: clamp(anchor, margin, width - margin - w), y: Math.max(top, base), w, h }
    const blockers = [...placed, ...faces]
    let best,
      obscuresFace,
      cost = Infinity
    function consider(x, y, beside = false) {
      if (y < top || y + h > bottom || (!beside && y > natural.y) || x < margin || x + w > width - margin)
        return
      const candidate = { x, y, w, h }
      if (placed.some((r) => overlaps(candidate, r))) return
      const covers = faces.some((face) => overlaps(candidate, face))
      const crosses = y < base - h && faces.some(
        (face) => face.y < row.top && face.y > y + h && Math.abs(face.x + 12 - left) < 12,
      )
      const penalty = (x - anchor) ** 2 * 1.35 + (y - base) ** 2 + (crosses ? h * h * 6 : 0)
      // Resolve a stack sideways before drawing through a face. Retain a
      // fallback for very dense groups where every slot overlaps a person.
      if (!best || (obscuresFace && !covers) || (covers === obscuresFace && penalty < cost)) {
        obscuresFace = covers
        best = candidate
        cost = penalty
      }
    }
    consider(natural.x, natural.y)
    if (!best || obscuresFace) {
      for (const box of blockers) {
        if (!overlaps(natural, box)) continue
        consider(box.x - w - margin, natural.y)
        consider(box.x + box.w + margin, natural.y)
      }
      for (const box of placed) {
        consider(natural.x, box.y - h - margin)
        if (box.y <= natural.y && box.y >= base - h - margin) {
          consider(box.x - w - margin, box.y)
          consider(box.x + box.w + margin, box.y)
        }
      }
      // On a foreshortened floor the nearest clear spot can be beside
      // the front worker. Avoid a long leader through the person behind.
      if (h <= 30) {
        for (const face of faces) {
          if (face.y >= row.top || face.y + face.h + margin < base) continue
          const y = face.y + face.h + margin
          if (y > row.top + 14) continue
          consider(Math.ceil(left + 12 + margin), y, true)
          consider(Math.floor(left - 12 - margin - w), y, true)
        }
      }
      // If two faces line up with a caption, lift it above both.
      for (const face of faces) if (face.y < base + h) consider(natural.x, face.y - h - margin)
    }
    if (!best) continue
    positions.set(row.index, best)
    placed.push(best)
  }
  return positions
}

export function nameTags(root, redraw) {
  const schedule = ambientSchedule()
  let poses
  const stage = root.parentElement
  const top = stage.parentElement.querySelector('.top')
  const bottom = stage.parentElement.querySelector('.under')
  const sizes = new WeakMap()
  let bounds
  const observer = new ResizeObserver(() => {
    bounds = null
    redraw()
  })
  for (const el of [stage, top, bottom]) observer.observe(el)
  // Font loading and viewport changes can resize a name after first paint.
  const resized = new ResizeObserver((entries) => {
    for (const { target } of entries) sizes.delete(target)
    redraw()
  })

  // An empty desk can keep a quiet tag for someone who is away. A free desk
  // is a place for keyboard focus only, so it never crowds the people nearby.
  function sync(people, selected, enabled, desks = []) {
    while (root.children.length > people.length) {
      resized.unobserve(root.lastChild)
      root.lastChild.remove()
    }
    people.forEach((p, i) => {
      let button = root.children[i]
      const place = p ? undefined : desks[i]
      if (!button || button.dataset.worker !== (p ?? place)?.id) {
        const next = document.createElement('button')
        next.className = 'label'
        if (place) next.dataset.free = i
        else next.dataset.person = i
        if (p || place) next.dataset.worker = (p ?? place).id
        next.innerHTML = '<span></span><i class="crew" hidden></i><small></small>'
        if (button) {
          resized.unobserve(button)
          button.replaceWith(next)
        } else root.append(next)
        button = next
        resized.observe(button)
      }
      button.hidden = place ? false : !p || !enabled
      if (place) {
        button.classList.toggle('away', !!place.name && enabled)
        button.classList.toggle('free', !place.name || !enabled)
        button.firstChild.textContent = place.name ?? 'Free desk'
        button.lastChild.textContent = place.name ? 'Away' : ''
        button.ariaLabel = place.name
          ? place.name + ' · Away from desk ' + place.number
          : 'Desk ' + place.number + ' is free · Bring someone in'
      }
      button.classList.toggle('on', !!p && p.id === selected)
      sizes.delete(button)
    })
  }

  function update(people, { name, news = () => '', connections, standup, disconnected, motion, room, action, inspecting, now = Date.now() }) {
    // Give a handoff, speaker or an actual request precedence. Fit the
    // occasional aside in the same collision-aware button as its person's name.
    const candidates = []
    if (room && !standup && !disconnected) {
      people.forEach((p, i) => {
        const button = root.children[i]
        if (!p || !button || button.hidden || button.style.visibility === 'hidden' ||
            button.dataset.worker !== p.id || receipt(p.id, connections, now)) return
        const cue = action(p, i, poses?.[i], now)
        if (cue) candidates.push({ ...cue, id: p.id })
      })
    }
    const aside = schedule(room, candidates, now, inspecting)
    for (const [i, p] of people.entries()) {
      const button = root.children[i]
      if (!p || !button || button.hidden) continue
      const ask = !disconnected && p.type === 'waiting'
      const cue = aside?.id === p.id ? aside : undefined
      const note = cue?.short ?? (
        ask || disconnected || standup
          ? ''
          : (p.type === 'idle' && p.dependency) || receipt(p.id, connections, now))
      const title = (!disconnected && p.claudeName) || name(p)
      const speaking = standup?.speaker === i
      const crew = disconnected ? undefined : p.crew
      const helping = crew ? '+' + crew.count : ''
      const label = [title, cue?.full ?? (ask ? crewRequest(p) || 'Needs you' : note), crew && crewCount(crew), news(p)].filter(Boolean).join(' · ')
      if (
        button.ariaLabel === label &&
        button.firstChild.textContent === title &&
        button.lastChild.textContent === note &&
        button.children[1].textContent === helping &&
        button.classList.contains('aside-note') === !!cue &&
        button.classList.contains('speaking') === speaking &&
        button.classList.contains('ask') === ask &&
        button.classList.contains('quiet-speaker') === !motion
      )
        continue
      button.classList.toggle('speaking', speaking)
      button.classList.toggle('quiet-speaker', !motion)
      button.classList.toggle('message', !!note)
      button.classList.toggle('aside-note', !!cue)
      button.classList.toggle('ask', ask)
      button.firstChild.textContent = title
      button.lastChild.textContent = note
      button.children[1].textContent = helping
      button.children[1].hidden = !crew
      button.ariaLabel = label
      sizes.delete(button)
      redraw()
    }
  }

  function draw(labels, actors) {
    poses = actors
    if (!bounds)
      bounds = {
        width: stage.clientWidth,
        top: top.offsetTop + top.offsetHeight + margin,
        // Without a toolbar, as on foot, names can use the whole height.
        bottom: (bottom.offsetTop || stage.clientHeight) - margin,
      }
    const rows = []
    for (const [index, label] of labels.entries()) {
      const button = root.children[index]
      if (!button || button.hidden) continue
      if (!sizes.has(button)) sizes.set(button, { w: button.offsetWidth, h: button.offsetHeight })
      if (button.classList.contains('free')) {
        const { w, h } = sizes.get(button)
        const x = clamp(label.left - w / 2, margin, bounds.width - margin - w)
        const y = clamp(label.top - h, bounds.top, bounds.bottom - h)
        const off = label.left < 0 || label.left > bounds.width || label.top < 0 || label.top > bounds.bottom + h
        button.style.visibility = off ? 'hidden' : ''
        button.style.opacity = ''
        button.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
        continue
      }
      const priority = button.classList.contains('away') ? -1 : button.classList.contains('ask')
        ? 4
        : button.classList.contains('speaking')
          ? 3
          : button.classList.contains('on')
            ? 2
            : button.classList.contains('message')
              ? 1
              : 0
      rows.push({ index, button, priority, ...label, ...sizes.get(button) })
    }
    const positions = placeTags(rows, bounds)
    for (const { index, button, opacity, left, top } of rows) {
      const box = positions.get(index)
      button.style.visibility = box ? '' : 'hidden'
      if (!box) continue
      button.style.opacity = String(opacity)
      button.style.transform = `translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px)`
      const beside = box.y + box.h > top + 8
      button.classList.toggle('beside', beside)
      const dx = left - box.x - box.w / 2,
        dy = top - box.y - (beside ? 0 : box.h)
      const length = Math.hypot(dx, dy)
      button.style.setProperty('--stem', length > 14 ? (length - 4).toFixed(1) + 'px' : '0px')
      button.style.setProperty('--angle', Math.atan2(-dx, dy).toFixed(3) + 'rad')
    }
  }
  return { sync, update, draw }
}
