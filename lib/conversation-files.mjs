import { randomBytes } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'
import { conversationLimits, imageBase64Length } from '../public/contracts-conversation.js'

const signatures = [
  ['image/png', '89504e470d0a1a0a'],
  ['image/jpeg', 'ffd8ff'],
  ['image/gif', '474946383761'],
  ['image/gif', '474946383961'],
]
export function imageType(bytes) {
  const header = bytes.subarray(0, 12).toString('hex')
  return /^52494646.{8}57454250$/.test(header)
    ? 'image/webp'
    : signatures.find(([, sig]) => header.startsWith(sig))?.[0]
}

export function stageFile(files, { name, data }) {
  if (
    files.size >= conversationLimits.files ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 180 ||
    /[\p{Cc}\p{Cf}\/\\]/u.test(name) ||
    typeof data !== 'string' ||
    !data ||
    data.length > imageBase64Length
  )
    throw RangeError()
  const bytes = Buffer.from(data, 'base64')
  if (bytes.toString('base64') !== data) throw RangeError()
  const mimeType = imageType(bytes)
  const id = randomBytes(12).toString('hex')
  if (mimeType) files.set(id, { name, image: { mimeType, data } })
  else {
    if (bytes.length > conversationLimits.textBytes || bytes.includes(0)) throw RangeError()
    let text
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw RangeError()
    }
    files.set(id, { name, text })
  }
  return { name, id }
}

export function submittedFiles(files, refs = []) {
  if (!Array.isArray(refs) || refs.length > conversationLimits.files || new Set(refs).size !== refs.length)
    throw RangeError()
  const names = [],
    images = [],
    documents = []
  for (const id of refs) {
    if (!isOpaque(id) || !files.has(id)) throw RangeError()
    const item = files.get(id)
    names.push(item.name)
    if (item.image) images.push(item.image)
    else documents.push({ name: item.name, contents: item.text })
  }
  const appendix = documents.length ? '\n\nAttached files (JSON data):\n' + JSON.stringify(documents) : ''
  return { names, images, appendix }
}
