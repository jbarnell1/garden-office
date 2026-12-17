import { validProvider } from '../public/contracts-conversation.js'
import { isOpaque } from '../public/contracts-identity.js'

// The client identifies a current visit. Only the service selects the
// character, which can inherit a previous look across reviewed passes.
// This preference is never read by launch, resume or dispatch.
export async function passPreference(body, chats, prefs, signal) {
  if (
    !isOpaque(body?.id) ||
    !isOpaque(body.turn) ||
    Object.keys(body).some((key) => !['id', 'turn', 'provider'].includes(key)) ||
    ('provider' in body && body.provider !== null && !validProvider(body.provider))
  )
    throw RangeError()
  await prefs.flush()
  const settings = await prefs.load(true)
  const { rows } = await chats.request({ action: 'status' }, signal)
  const row = rows?.find((row) => row.id === body.id && row.turn === body.turn)
  if (
    signal?.aborted ||
    !isOpaque(row?.character) ||
    row.team ||
    row.passPending ||
    !((row.state === 'idle' && row.hasReply) || isOpaque(row.checkpoint))
  )
    return
  const inherited = isOpaque(row.previousCharacter) && !settings.studio?.cast?.['chat:' + row.character]
  const key = inherited ? row.previousCharacter : row.character
  if (!('provider' in body)) return { provider: settings.fallbacks?.[key] ?? null }
  if (body.provider === row.provider) throw RangeError()
  await prefs.save({ key, provider: body.provider }, 'fallbacks')
  return { provider: body.provider }
}
