// Optional artwork build step. Ships as raster assets so a viewer needs
// neither ImageMagick nor a network request to draw its native controls.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const directory = new URL('./assets/', import.meta.url)
mkdirSync(directory, { recursive: true })
execFileSync(
  'magick',
  [
    '-background',
    'none',
    '-density',
    '192',
    fileURLToPath(new URL('./art/AppIcon.svg', import.meta.url)),
    '-resize',
    '1024x1024',
    '-strip',
    'PNG32:' + fileURLToPath(new URL('AppIcon.png', directory)),
  ],
  { windowsHide: true },
)
execFileSync(
  'magick',
  [
    fileURLToPath(new URL('AppIcon.png', directory)),
    '-define',
    'icon:auto-resize=256,128,64,48,32,24,16',
    fileURLToPath(new URL('AppIcon.ico', directory)),
  ],
  { windowsHide: true },
)
function render(name, size, art) {
  const path = fileURLToPath(new URL(name + '.png', directory))
  const scale = size + 'x' + size
  execFileSync(
    'magick',
    ['-background', 'none', '-density', '960', 'svg:-', '-resize', scale, '-strip', 'PNG32:' + path],
    {
      input:
        '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
        art +
        '</svg>',
      windowsHide: true,
    },
  )
}

// Optical sizes for the sprout on public/mark.svg. A wider stem and an
// open notch keep the silhouette readable on low-density displays.
function sprout(color, sun, radius = 4) {
  return (
    '<path fill="' +
    color +
    '" d="M21 40C5 36 3 26 3 18C19 19 23 26 22 35L11 25ZM25 27C18 12 30 4 45 3C44 20 37 28 27 29L39 11Z"/>' +
    '<path d="M19 34Q23 39 23 44Q23 28 32 21" stroke="' +
    color +
    '" fill="none" stroke-width="3.8" stroke-linecap="round"/>' +
    '<circle fill="' +
    sun +
    '" cx="11" cy="9" r="' +
    radius +
    '"/>'
  )
}
for (const [scale, suffix] of [
  [1, ''],
  [2, '@2x'],
]) {
  render('SproutTemplate' + suffix, 18 * scale, sprout('#000', '#000', 5))
  const background = '<rect x="1" y="1" width="46" height="46" rx="14" fill="#225946"/>'
  const leaves = '<g transform="translate(4 5) scale(.82)">' + sprout('#f1f9e4', '#e9a85b') + '</g>'
  const dot = '<circle fill="#ffba46" stroke="#583f23" stroke-width="2" cx="11" cy="11" r="10"/>'
  render('Sprout' + suffix, 16 * scale, background + leaves)
  render('Attention' + suffix, 16 * scale, background + leaves + dot)
}
