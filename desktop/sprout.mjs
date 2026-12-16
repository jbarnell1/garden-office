import { Menu, nativeImage, Notification, Tray } from 'electron'
import { fileURLToPath } from 'node:url'

const mac = process.platform === 'darwin'
function icon(name) {
  const image = nativeImage.createFromPath(
    fileURLToPath(new URL('./assets/' + name + '.png', import.meta.url)),
  )
  if (image.isEmpty()) throw Error('Missing tray asset.')
  if (mac) image.setTemplateImage(true)
  return image
}

export function sprout({ testing = false } = {}) {
  const normal = icon(mac ? 'SproutTemplate' : 'Sprout')
  const attention = mac ? normal : icon('Attention')
  let tray
  if (!testing) {
    try {
      tray = new Tray(normal)
    } catch {
      // A machine without a notification area still has the View menu.
      console.warn('Garden Office could not open a tray icon.')
    }
  }
  return {
    supported: !testing && Notification.isSupported(),
    onActivate(show) {
      // On Mac the primary click opens the menu. Windows also supports
      // opening the current view directly with the left mouse button.
      if (process.platform === 'win32') tray?.on('click', show)
    },
    update(count, items) {
      if (!tray) return
      const title = count ? ' · ' + count + (count === 1 ? ' request' : ' requests') : ''
      tray.setToolTip('Garden Office' + title)
      if (mac) tray.setTitle(count ? String(count) : '', { fontType: 'monospacedDigit' })
      else tray.setImage(count ? attention : normal)
      tray.setContextMenu(Menu.buildFromTemplate(items))
    },
    notify(click, failed) {
      if (testing) throw Error('Tests must never contact the notification service.')
      try {
        const note = new Notification({
          title: 'Garden Office',
          body: 'Someone needs your attention.',
          silent: true,
        })
        note.once('click', click)
        note.once('failed', failed)
        note.show()
        return () => {
          note.removeListener('click', click)
          note.removeListener('failed', failed)
          note.close()
        }
      } catch {
        failed()
      }
    },
    destroy() {
      tray?.destroy()
      tray = undefined
    },
  }
}
