import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { recommend, sampleSummary } from '../lib/staffing.mjs'

const source = new URL('../public/', import.meta.url)

// Both editions use the same static API, sample office and file filters.
// A private rehearsal is hashed in memory before anything is written.
export async function assembleSite(tracked) {
  const files = new Map()
  const write = (path, content) => files.set(path, Buffer.from(content))
  for (const dir of ['', 'assets/']) {
    for (const file of await readdir(new URL(dir, source), { withFileTypes: true })) {
      if (
        (tracked && !tracked.has('public/' + dir + file.name)) ||
        !file.isFile() ||
        !/^[\w-]+\.(?:js|css|webp|svg|png|woff2)$/.test(file.name) ||
        file.name === 'api.js'
      )
        continue
      write(dir + file.name, await readFile(new URL(dir + file.name, source)))
    }
  }
  const policy =
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'none'"
  for (const [from, to] of [
    ['studio.html', 'index.html'],
    ['index.html', 'classic.html'],
  ]) {
    const html = (await readFile(new URL(from, source), 'utf8'))
      .replace(
        '<head>',
        `<head>
    <meta http-equiv="Content-Security-Policy" content="${policy}">
    <meta name="description" content="Explore a miniature 3D office for Claude Code and Codex. Try a handoff across floors with a fictional team.">`,
      )
      .replaceAll('href="index.html"', 'href="classic.html"')
      .replaceAll('href="studio.html"', 'href="./"')
      .replace(/<title>.*?<\/title>/, '<title>Garden Office · Interactive demo</title>')
    write(to, html)
  }
  write('morning.js', await readFile(new URL('morning.mjs', import.meta.url), 'utf8'))
  write('walkthrough.js', await readFile(new URL('walkthrough.mjs', import.meta.url), 'utf8'))
  const api = (await readFile(new URL('pages-api.mjs', import.meta.url), 'utf8'))
    .replace('./walkthrough.mjs', './walkthrough.js')
    .replace('./morning.mjs', './morning.js')
  write(
    'api.js',
    api +
      `
import { chapterFor } from './inside.js'
let plans
export const request=await createDemo(async size=>{
  plans??=fetch('./plans.json').then(r=>r.json())
  return (await plans)[size]
},['#tour','#morning','#firstday'].includes(location.hash),['#morning','#firstday'].includes(location.hash),!!chapterFor(location.hash))
`,
  )
  const sizes = ['auto', ...Array.from({ length: 50 }, (_, i) => i + 1)]
  const plans = Object.fromEntries(
    sizes.map((size) => [size, { ...recommend(sampleSummary, size), summary: sampleSummary }]),
  )
  write('plans.json', JSON.stringify(plans))
  write('.nojekyll', '')
  for (const file of [
    'LICENSE',
    'docs/THREE-LICENSE.txt',
    'docs/DMSANS-LICENSE.txt',
    'docs/FRAUNCES-LICENSE.txt',
    'docs/LUCIDE-LICENSE.txt',
  ])
    write(file.split('/').at(-1), await readFile(new URL('../' + file, import.meta.url)))
  return files
}

export async function writeSite(output, files) {
  await mkdir(new URL('assets/', output), { recursive: true })
  for (const [name, contents] of files) await writeFile(new URL(name, output), contents)
}
