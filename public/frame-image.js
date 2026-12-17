const maxBytes = 8 * 1024 * 1024
const maxPixels = 16 * 1024 * 1024

// Bound the source before the browser allocates decoded pixels. Restrict
// inputs to PNG and ordinary / progressive JPEG, never a URL or an SVG.
function checkSize(width, height) {
  if (!width || !height || width > 8192 || height > 8192 || width * height > maxPixels)
    throw RangeError('Image too large')
}

export function checkFrameImage(bytes, type) {
  if (bytes.byteLength > maxBytes || bytes.byteLength < 24) throw RangeError()
  const view = new DataView(bytes)
  if (
    type === 'image/png' &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  ) {
    checkSize(view.getUint32(16), view.getUint32(20))
    return
  }
  if (type === 'image/jpeg' && view.getUint16(0) === 0xffd8) {
    // Segment lengths include their own two bytes. Skip APP metadata by
    // length so a thumbnail cannot substitute its dimensions for the photo.
    let at = 2
    while (at < bytes.byteLength && view.getUint8(at++) === 0xff) {
      while (view.getUint8(at) === 0xff) at++
      const marker = view.getUint8(at++)
      const length = view.getUint16(at)
      if (length < 2 || at + length > bytes.byteLength) throw RangeError()
      if (marker === 0xc0 || marker === 0xc2) {
        if (length < 11) throw RangeError()
        checkSize(view.getUint16(at + 5), view.getUint16(at + 3))
        return
      }
      if (![0xc4, 0xdb, 0xdd, 0xfe].includes(marker) && (marker < 0xe0 || marker > 0xef)) break
      at += length
    }
  }
  throw RangeError()
}

// Retain only a small, unmounted canvas. No filename, encoded photo or
// metadata is placed in the document, office state or saved preferences.
export async function frameImage(file) {
  if (!file.size || file.size > maxBytes) throw RangeError()
  const bytes = await file.arrayBuffer()
  checkFrameImage(bytes, file.type)
  const bitmap = await createImageBitmap(new Blob([bytes], { type: file.type }))
  try {
    const { width, height } = bitmap
    checkSize(width, height)
    const scale = Math.min(1, 768 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d', { alpha: false })
    ctx.fillStyle = '#fff8e9'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    bitmap.close()
  }
}
