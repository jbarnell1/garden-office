// Serve only the assembled demo from memory for browser regressions. No
// localhost server, external assets, real accounts or provider callbacks.
export async function fixturePage(browser, files, viewport, touch = false) {
  const base = 'https://garden-office.invalid/garden-office/'
  const types = {
    html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2',
    json: 'application/json', png: 'image/png', webp: 'image/webp',
  }
  const page = await browser.newPage({
    viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', offline: true,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.stack))
  page.on('dialog', (dialog) => { issues.push('Unexpected dialog'); return dialog.dismiss() })
  await page.route('**/*', (route) => {
    const request = route.request()
    const url = request.url()
    const path = url.startsWith(base) ? url.slice(base.length) || 'index.html' : ''
    const body = files.get(path)
    const contentType = types[path.split('.').at(-1)]
    if (request.method() === 'GET' && body && contentType) return route.fulfill({ body, contentType })
    issues.push('Unexpected request outside the assembled static site')
    return route.abort()
  })
  return { page, base, issues }
}
