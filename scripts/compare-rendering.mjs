// Matched pictures and draw times with one rendering technique on and off.
// Fictional offices only. Usage: node scripts/compare-rendering.mjs [directory] [--channel msedge] [--only maple,leaves]
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const args = process.argv.slice(2)
const at = args.indexOf('--channel')
const channel = at < 0 ? undefined : args.splice(at, 2)[1]
const only = args.indexOf('--only')
const names = only < 0 ? undefined : args.splice(only, 2)[1].split(',')
const [directory] = args

// Each pair changes one line of the served copy. Every other byte matches.
const techniques = {
  maple: {
    file: 'regional-groves.js',
    from: 'if (near) return paintMaple(',
    to: 'if (false) return paintMaple(',
    views: [{ region: 'kyoto' }, { region: 'kyoto', season: 'Autumn', az: 0.9, el: 0.12 }],
  },
  grain: {
    file: 'terrace-material.js',
    from: 'if(strength>0.) {',
    to: 'if(false) {',
    views: [{ region: 'cascadia' }, { region: 'kyoto', near: 'garden' }],
  },
  refraction: {
    file: 'terrace-material.js',
    from: '  if(depth>0.) {',
    to: '  if(false) {',
    views: [{ region: 'kyoto' }, { region: 'kyoto', near: 'garden' }],
  },
  leaves: {
    file: 'hillside.js',
    from: 'shade+=color*vec3(1.05,.88,.42)*',
    to: 'shade+=0.*color*',
    views: [{ region: 'kyoto', minutes: 960, el: 0.12 }, { region: 'cascadia', minutes: 960, az: 0.9, el: 0.12 }],
  },
  shadows: {
    file: 'soft-shadow.js',
    from: 'export function softenShadows() {',
    to: 'export function softenShadows() {\n  return',
    views: [{ region: 'cascadia', minutes: 920 }, { region: 'kyoto', near: 'garden', minutes: 920 }],
  },
  ...Object.fromEntries(
    // The whole finish, then each part of it alone.
    [['finish', '0, 0, 0, 0'], ['shade', '0, 1, 1, 1'], ['beams', '1, 0, 1, 1'], ['color', '1, 1, 1, 0']].map(([name, parts]) => [
      name,
      {
        file: 'picture-finish.js',
        ...(name === 'finish'
          ? { from: 'if (failed) return', to: 'return' }
          : { from: 'new T.Vector4(1, 1, 1, 1)', to: `new T.Vector4(${parts})` }),
        views: [{ region: 'cascadia', minutes: 920 }, { region: 'atlantic', minutes: 700 }],
      },
    ]),
  ),
  thin: {
    file: 'room-light.js',
    from: 'const leaf = mat.side',
    to: 'const leaf = false && mat.side',
    views: [{ region: 'kyoto', near: 'garden', minutes: 920 }, { region: 'cascadia', minutes: 920 }],
  },
  water: {
    file: 'room-light.js',
    from: 'if (!garden || strength <= 0)',
    to: 'if (true)',
    views: [{ region: 'kyoto', near: 'garden' }, { region: 'venice', near: 'garden' }],
  },
  prism: {
    file: 'terrace-material.js',
    from: 'vec3(-.045,0.,.045)',
    to: 'vec3(0.)',
    views: [{ region: 'kyoto', near: 'garden' }, { region: 'venice', near: 'garden' }],
  },
  vines: {
    file: 'promenade.js',
    from: 'if (!facade) plantEdge(',
    to: 'if (false) plantEdge(',
    views: [{ region: 'kyoto' }, { region: 'atlantic', season: 'Autumn' }],
  },
  rails: {
    file: 'promenade.js',
    from: '    if (!facade) {\n      // Every bay',
    to: '    if (false) {\n      // Every bay',
    views: [{ region: 'atlantic' }, { region: 'venice' }],
  },
  petals: {
    file: 'drifting-petals.js',
    from: 'if (!plan.frontage) return () => {}',
    to: 'return () => {}',
    views: [{ region: 'kyoto', near: 'garden' }, { region: 'atlantic', season: 'Autumn', near: 'garden' }],
  },
}

async function render(browser, patch, views) {
  const site = await assembleSite()
  site.set('compare.html', '<!DOCTYPE html><canvas style="width:1200px;height:750px"></canvas>')
  if (patch) {
    const source = site.get(patch.file).toString().replaceAll('\r\n', '\n')
    if (source.split(patch.from).length !== 2) throw Error('Cannot switch off ' + patch.from)
    site.set(patch.file, Buffer.from(source.replace(patch.from, () => patch.to)))
  }
  const { page, base, issues } = await fixturePage(browser, site, { width: 1220, height: 770 })
  try {
    await page.goto(base + 'compare.html')
    const result = await page.evaluate(async (views) => {
      const { createStudio } = await import('./scene.js')
      const { buildOffice } = await import('./work.js')
      const canvas = document.querySelector('canvas')
      const engine = createStudio(canvas)
      const gl = canvas.getContext('webgl2')
      const copy = document.createElement('canvas')
      const out = []
      for (const v of views) {
        const roles = ['intake', 'review', 'studio', 'github', 'planning', 'teams']
        const { floors } = buildOffice('canopy', { width: 12.8, depth: 10.4, roles })
        const { plan, people } = floors[0]
        engine.preparePortraits(floors)
        engine.rebuild(plan, v.season ?? 'Spring', v.region, { ...plan, groundFloor: plan })
        engine.orbit(-1e4, -1e4)
        engine.orbit(((v.az ?? 0.39) - 0.07) / 0.008, (v.el ?? 0.35) / 0.006)
        const frame = {
          dt: 1 / 60, now: 1, t: 1, minutes: v.minutes ?? 800, setting: 'hillside', instant: true,
          quiet: true, occupied: people, level: 0, byWindow: v.near ?? false,
        }
        engine.render(frame)
        engine.render(frame)
        copy.width = canvas.width
        copy.height = canvas.height
        const context = copy.getContext('2d', { willReadFrequently: true })
        context.drawImage(canvas, 0, 0)
        const image = copy.toDataURL('image/png')
        // Reading one pixel back waits for the graphics processor.
        const pixel = new Uint8Array(4)
        const times = []
        for (let i = 0; i < 60; i++) {
          const start = performance.now()
          engine.render(frame)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          times.push(performance.now() - start)
        }
        out.push({ image, ms: times.sort((a, b) => a - b)[30] })
      }
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return { out, gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL) }
    }, views)
    if (issues.length) throw Error(issues.join('\n'))
    return result
  } finally {
    await page.close()
  }
}

async function difference(page, a, b) {
  return page.evaluate(
    async (sources) => {
      const images = await Promise.all(
        sources.map(async (src) => createImageBitmap(await (await fetch(src)).blob())),
      )
      const { width, height } = images[0]
      const sheet = document.createElement('canvas')
      sheet.width = width * 2
      sheet.height = height
      const context = sheet.getContext('2d')
      images.forEach((image, i) => context.drawImage(image, i * width, 0))
      const [x, y] = [0, width].map((left) => context.getImageData(left, 0, width, height).data)
      let changed = 0
      for (let i = 0; i < x.length; i += 4)
        if (Math.max(...[0, 1, 2].map((n) => Math.abs(x[i + n] - y[i + n]))) > 7) changed++
      return { share: changed / (width * height), sheet: sheet.toDataURL('image/jpeg', 0.92).split(',')[1] }
    },
    [a, b],
  )
}

let gpu
const browser = await chromium.launch({ channel })
try {
  if (directory) await mkdir(directory, { recursive: true })
  const blank = await browser.newPage()
  // One technique at a time, so the pair never competes for the processor.
  for (const [name, { views, ...patch }] of Object.entries(techniques)) {
    if (names && !names.includes(name)) continue
    // Bracket one version with the other, so warming up favours neither.
    const first = await render(browser, patch, views)
    const on = await render(browser, undefined, views)
    const again = await render(browser, undefined, views)
    const off = await render(browser, patch, views)
    const best = (a, b, i) => Math.min(a.out[i].ms, b.out[i].ms).toFixed(1)
    for (const [i, view] of views.entries()) {
      const { share, sheet } = await difference(blank, off.out[i].image, on.out[i].image)
      if (directory) await writeFile(join(directory, `${name}-${i + 1}.jpg`), Buffer.from(sheet, 'base64'))
      console.log(
        `${name} ${JSON.stringify(view)}: ${(share * 100).toFixed(1)}% of pixels change,`,
        `${best(first, off, i)} ms without, ${best(on, again, i)} ms with`,
      )
    }
    gpu = on.gpu
  }
  console.log(gpu)
} finally {
  await browser.close()
}
