// Drift in the margins only, leaving the office legible.
const canvas = document.querySelector('#weather')
const ctx = canvas.getContext('2d')
let frame,
  prev = 0,
  current = ''
let particles = []
function draw(t) {
  frame = requestAnimationFrame(draw)
  if (t - prev < 42) return
  prev = t
  const w = canvas.width,
    h = canvas.height
  ctx.clearRect(0, 0, w, h)
  for (const p of particles) {
    p.y += p.v
    if (p.y > 1.02) p.y = -0.01
    if (p.y < -0.02) p.y = 1.01
    const x = p.x * w + Math.sin(t * 0.00065 + p.phase) * 19
    const y = p.y * h
    if (y / h > 0.24 && y / h < 0.76 && x > w * 0.06 && x < w * 0.94) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(t * 0.0005 + p.phase)
    ctx.scale(p.r, p.r)
    ctx.fillStyle = p.color
    ctx.beginPath()
    if (current === 'Winter' || current === 'Summer')
      ctx.arc(0, 0, current === 'Winter' ? 2.7 : 1.5, 0, Math.PI * 2)
    else {
      ctx.moveTo(0, -7)
      ctx.bezierCurveTo(6, 0, 3, 4, 0, 7)
      ctx.bezierCurveTo(-5, 4, -5, -1, 0, -7)
    }
    ctx.fill()
    ctx.restore()
  }
}
function resize() {
  canvas.width = canvas.clientWidth
  canvas.height = canvas.clientHeight
}
new ResizeObserver(resize).observe(canvas)
export function weather(s, on) {
  if (current === s && Boolean(frame) === on) return
  cancelAnimationFrame(frame)
  frame = null
  current = s
  resize()
  if (!on) return
  particles = Array.from({ length: s === 'Winter' ? 65 : 26 }, () => ({
    x: Math.random(),
    y: Math.random(),
    phase: Math.random() * 7,
    color: { Winter: '#fff', Summer: '#ffcf60', Autumn: '#c7743990', Spring: '#e9949980' }[s],
    r: 0.55 + Math.random() * 0.65,
    v: (0.0006 + 0.0008 * Math.random()) * (s === 'Summer' ? -0.25 : 1),
  }))
  frame = requestAnimationFrame(draw)
}
