// The renderer has no Node access. The only additions to this page are the
// bundled assets handed out by the trusted desktop preload, loaded on demand.
let loading
export function loadTerminal(api) {
  if (loading) return loading
  function load(path, css = false) {
    const url = new URL(path, location.href)
    if (url.origin !== location.origin || !path) throw Error('Missing terminal asset')
    return new Promise((resolve, reject) => {
      const asset = document.createElement(css ? 'link' : 'script')
      if (css) Object.assign(asset, { rel: 'stylesheet', href: url.href })
      else asset.src = url.href
      asset.onload = resolve
      asset.onerror = reject
      document.head.append(asset)
    })
  }
  loading = (async () => {
    const { script, css, fit, search } = await api.assets()
    await Promise.all([load(script), load(css, true)])
    await Promise.all([load(fit), load(search)])
    if (!window.Terminal || !window.FitAddon || !window.SearchAddon) throw Error('Terminal unavailable')
  })().catch((err) => {
    loading = undefined
    throw err
  })
  return loading
}

const theme = {
  background: '#20332f',
  foreground: '#fff8e6',
  cursor: '#ffc999',
  selectionBackground: '#526e61',
  black: '#192622',
  red: '#ffab99',
  green: '#a4dbaf',
  yellow: '#ffdf97',
  blue: '#98ccff',
  magenta: '#efb4e8',
  cyan: '#96ded8',
  white: '#f8f2e7',
  brightBlack: '#a2b6ac',
  brightRed: '#ffc8b5',
  brightGreen: '#beefb5',
  brightYellow: '#ffe9af',
  brightBlue: '#c8e1ff',
  brightMagenta: '#ffd3f8',
  brightCyan: '#b2ffed',
  brightWhite: '#ffffff',
}

export function terminalSurface({ api, pane, host, size, review, selected, active, failed, screenReader }) {
  const term = new window.Terminal({
    theme,
    fontSize: size,
    fontFamily: '"Cascadia Mono", Menlo, Consolas, monospace',
    lineHeight: 1.18,
    scrollback: 4000,
    cursorBlink: false,
    screenReaderMode: screenReader,
    allowProposedApi: false,
    allowTransparency: false,
    linkHandler: { activate() {} },
    rightClickSelectsWord: true,
  })
  const fit = new window.FitAddon.FitAddon()
  const search = new window.SearchAddon.SearchAddon()
  term.loadAddon(fit)
  term.loadAddon(search)
  term.open(host)
  term.textarea?.setAttribute('aria-label', 'Terminal in ' + pane.path)
  let disposed = false,
    frame,
    composing = 0,
    paste = false
  const live = () => !disposed && pane.exitCode === undefined
  // The parser can emit data in response to control sequences, even while
  // the pane is hidden. Only user input to this pane goes to the broker.
  const inputs = new Set([
    'keydown',
    'keypress',
    'keyup',
    'input',
    'wheel',
    'mousedown',
    'mouseup',
    'mousemove',
    'compositionend',
  ])
  const defer = (e) => {
    if (e.isTrusted) composing = performance.now() + 100
  }
  host.addEventListener('compositionend', defer, true)
  host.addEventListener(
    'keydown',
    (e) => {
      if (e.keyCode === 229) defer(e)
    },
    true,
  )
  host.addEventListener(
    'paste',
    (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (live() && active() && e.isTrusted) review(e.clipboardData?.getData('text/plain') || '')
    },
    true,
  )
  host.addEventListener('drop', (e) => e.preventDefault())
  term.onSelectionChange(() => selected(term.getSelection()))
  term.onData((data) => {
    const event = window.event
    const permitted = event?.isTrusted && inputs.has(event.type) && host.contains(event.target)
    const ime = performance.now() < composing && !/[\x00-\x1f\x80-\x9f]/.test(data)
    if (!live() || !active() || (!permitted && !paste && !ime)) return
    api.input(pane.id, data).then((accepted) => {
      if (!accepted) failed()
    }, failed)
  })
  term.onResize(({ cols, rows }) => {
    if (live()) api.resize(pane.id, cols, rows).catch(failed)
  })
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (!disposed && host.clientWidth > 50 && host.clientHeight > 40) fit.fit()
    })
  }
  const observer = new ResizeObserver(schedule)
  observer.observe(host)
  return {
    focus: () => term.focus(),
    fit: schedule,
    resize(v, reader) {
      term.options.fontSize = v
      term.options.screenReaderMode = reader
      schedule()
    },
    find(value, back) {
      if (!value) {
        search.clearDecorations()
        term.clearSelection()
        return true
      }
      return back ? search.findPrevious(value) : search.findNext(value)
    },
    paste(value) {
      if (!live()) return
      paste = true
      try {
        term.paste(value)
      } finally {
        paste = false
      }
    },
    write(data, done) {
      term.write(data, done)
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      term.dispose()
    },
  }
}
