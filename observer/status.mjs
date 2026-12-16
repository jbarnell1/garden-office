// A voluntary, local bulletin board. This module never touches the hook feed,
// agent sessions, prompts, settings or network.
import { createHash, randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { stageKinds, stageLabel } from '../public/review-stages.js'
import { openDecisions, ownerSeat } from '../public/decisions.js'

const kinds = ['status', 'request', 'reply', 'review', 'brief', 'deliver', ...stageKinds]
const lifetime = 12 * 60 * 60 * 1000
const limit = 120
const maxBytes = 2048
const filePattern = /^(\d{13})-([0-9a-f]{24})\.(json|part)$/
const validSeat = (n) => Number.isInteger(n) && n >= 1 && n <= 50
const keys = ['seat', 'to', 'kind', 'text', 'result', 'replyTo']

function message(input) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((k) => !keys.includes(k))
  )
    throw new RangeError('Unexpected update fields.')
  const { seat, to, kind, result, replyTo } = input
  const answer = seat === ownerSeat && kind === 'reply'
  if ((!validSeat(seat) && !answer) || !kinds.includes(kind))
    throw new RangeError('Choose a seat from 1 to 50 and a valid kind.')
  if (answer ? typeof replyTo !== 'string' || !/^[0-9a-f]{24}$/.test(replyTo) : replyTo !== undefined)
    throw new RangeError('Only an owner reply takes a request ID. Use --reply-to <id>.')
  const stage = stageLabel(input)
  if (kind === 'checks' && !stage) throw new RangeError('Checks require --result pass or --result fail.')
  if (kind !== 'checks' && result !== undefined) throw new RangeError('Only checks accept --result.')
  if (stage) {
    if (to !== undefined) throw new RangeError('A review stage belongs to the reporting seat. Omit --to.')
  } else if ((to !== undefined || kind !== 'status') && !(kind === 'request' && to === ownerSeat)) {
    if (!validSeat(to) || seat === to) throw new RangeError('Choose a different target seat from 1 to 50.')
  }
  const text = input.text === undefined && stage ? stage : input.text
  // Reject control characters, unpaired surrogates and bidirectional overrides.
  if (
    typeof text !== 'string' ||
    text.length > 1024 ||
    /[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(text)
  )
    throw new RangeError('Use one line of plain text.')
  const clean = text.trim().normalize('NFC')
  if (!clean || [...clean].length > 280 || !/[^\s\p{Cf}]/u.test(clean))
    throw new RangeError('Write an update of 1 to 280 characters.')
  return {
    seat,
    ...(to !== undefined && { to }),
    kind,
    ...(result && { result }),
    ...(replyTo && { replyTo }),
    text: clean,
  }
}

async function directory(project, create = false) {
  if (typeof project !== 'string' || !project.trim()) throw new RangeError('Choose a project folder.')
  const root = await realpath(resolve(project))
  if (!(await lstat(root)).isDirectory()) throw new RangeError('Choose a project folder.')
  const id = createHash('sha256')
    .update(process.platform === 'win32' ? root.toLowerCase() : root)
    .digest('hex')
    .slice(0, 32)
  let dir = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  if (!isAbsolute(dir)) throw new RangeError('GARDEN_OFFICE_HOME must be an absolute path.')
  for (const part of ['', 'updates', id]) {
    dir = join(dir, part)
    if (create) await mkdir(dir, { recursive: true, mode: 0o700 })
    let info
    try {
      info = await lstat(dir)
    } catch (err) {
      if (err.code === 'ENOENT') return
      throw err
    }
    if (
      !info.isDirectory() ||
      (process.platform !== 'win32' &&
        (info.uid !== process.getuid() || (part && info.mode & 0o077) || info.mode & 0o022))
    ) {
      throw new Error('Choose a private local updates directory.')
    }
  }
  return dir
}

async function remove(file, clear = false) {
  try {
    await unlink(file)
  } catch (err) {
    // Windows sometimes reports a sharing violation while another publisher
    // removes the same file. Retry pruning on the next read, but surface any
    // actual failure to clear data at the user's request.
    if (err.code !== 'ENOENT' && (clear || !['EPERM', 'EBUSY'].includes(err.code))) throw err
  }
}

async function entries(dir, clear = false) {
  const files = await readdir(dir, { withFileTypes: true })
  const now = Date.now()
  const keep = []
  const trash = []
  for (const file of files) {
    if (file.isFile() && /^[0-9a-f]{24}\.replying$/.test(file.name)) {
      const info = await lstat(join(dir, file.name)).catch(() => undefined)
      if (clear || info?.mtimeMs < now - 60_000) trash.push(file.name)
      continue
    }
    const match = file.isFile() && file.name.match(filePattern)
    if (!match) continue
    const at = Number(match[1])
    if (clear || at <= now - lifetime || at > now || (match[3] === 'part' && at < now - 60_000)) {
      trash.push(file.name)
    } else if (match[3] === 'json') keep.push(file.name)
  }
  // Names start with epoch milliseconds. Use ID as a stable same-millisecond tiebreaker.
  keep.sort()
  if (keep.length > limit) trash.push(...keep.splice(0, keep.length - limit))
  for (const name of trash) await remove(join(dir, name), clear)
  return keep
}

async function load(dir, name) {
  const [, time, id] = name.match(filePattern)
  let file
  try {
    file = await open(join(dir, name), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    const info = await file.stat()
    if (
      !info.isFile() ||
      info.size > maxBytes ||
      info.nlink !== 1 ||
      (process.platform !== 'win32' && (info.mode & 0o077 || info.uid !== process.getuid()))
    )
      return
    const data = JSON.parse(await file.readFile('utf8'))
    return { id, at: Number(time), ...message(data) }
  } catch (err) {
    if (err instanceof SyntaxError || err instanceof RangeError || ['ENOENT', 'ELOOP'].includes(err.code))
      return
    throw err
  } finally {
    await file?.close()
  }
}

export async function readUpdates(project) {
  const dir = await directory(project)
  if (!dir) return []
  return readBoard(dir)
}

async function readBoard(dir) {
  const files = await entries(dir)
  const result = []
  for (let i = 0; i < files.length; i += 12) {
    const rows = await Promise.all(files.slice(i, i + 12).map((name) => load(dir, name)))
    result.push(...rows.filter(Boolean))
  }
  return result
}

export async function publishUpdate(project, input, { enabled = false } = {}) {
  if (enabled !== true) throw new RangeError('Enable local updates explicitly.')
  const data = message(input)
  const dir = await directory(project, !data.replyTo)
  if (!data.replyTo) return append(dir, data)
  if (!dir) throw new RangeError('The question is no longer available.')
  // A second viewer or CLI can be answering concurrently. Only the holder
  // of this question's short-lived lock can validate and publish its reply.
  const lock = join(dir, data.replyTo + '.replying')
  try {
    await writeFile(lock, '', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new RangeError('A reply is already being posted.')
    throw error
  }
  try {
    const question = openDecisions(await readBoard(dir)).find((row) => row.id === data.replyTo)
    if (!question || question.seat !== data.to) throw new RangeError('Check the open question and its seat.')
    return await append(dir, data)
  } finally {
    await remove(lock)
  }
}

async function append(dir, data) {
  const id = randomBytes(12).toString('hex')
  const at = Date.now()
  const base = join(dir, at + '-' + id)
  // One immutable file per update. A single rename publishes the finished
  // document, so independent host processes never overwrite one another.
  await writeFile(base + '.part', JSON.stringify(data), { flag: 'wx', mode: 0o600 })
  try {
    await rename(base + '.part', base + '.json')
  } catch (err) {
    await remove(base + '.part')
    throw err
  }
  await entries(dir)
  return { id, at, ...data }
}

export async function clearUpdates(project) {
  const dir = await directory(project)
  if (dir) await entries(dir, true)
}

const help = [
  'node observer/status.mjs --enable --project <folder> --seat <n> --kind <kind> [--to <n>] --text "Short note"',
  'node observer/status.mjs --enable --project <folder> --seat <n> --kind checks --result pass|fail [--text "Detail"]',
  'node observer/status.mjs --enable --project <folder> --seat <n> --kind ready|rework|blocked [--text "Detail"]',
  'node observer/status.mjs --enable --project <folder> --seat <n> --inbox',
  'node observer/status.mjs --enable --project <folder> --seat <n> --to owner --kind request --text "Question"',
  'node observer/status.mjs --enable --project <folder> --seat owner --inbox',
  'node observer/status.mjs --enable --project <folder> --seat owner --to <n> --kind reply --reply-to <id> --text "Answer"',
  'node observer/status.mjs --enable --project <folder> --clear',
  'Kinds: ' +
    kinds.join(', ') +
    '. Status accepts --to, stages omit it and other notes require it. Seats are 1 to 50.',
  'GARDEN_UPDATES=1 enables the CLI. GARDEN_SEAT sets the default seat. See docs/STATUS.md.',
].join('\n')

function seatNumber(value) {
  if (value === ownerSeat) return ownerSeat
  if (!/^(?:[1-9]|[1-4]\d|50)$/.test(value)) throw new RangeError('Choose a seat from 1 to 50.')
  return Number(value)
}

async function cli() {
  const str = { type: 'string' },
    flag = { type: 'boolean' }
  let args
  try {
    args = parseArgs({
      options: {
        enable: flag,
        help: flag,
        clear: flag,
        inbox: flag,
        project: str,
        seat: str,
        to: str,
        kind: str,
        result: str,
        text: str,
        'reply-to': str,
      },
    }).values
  } catch {
    throw new RangeError(help)
  }
  if (args.help) return console.log(help)
  if (!args.enable && process.env.GARDEN_UPDATES !== '1')
    throw new RangeError('Updates are opt-in. Pass --enable or set GARDEN_UPDATES=1.')
  if (
    !args.project ||
    ((args.clear || args.inbox) &&
      [args.text, args.to, args.kind, args.result, args['reply-to']].some((value) => value !== undefined))
  )
    throw new RangeError(help)
  if (args.clear) {
    if (args.inbox || args.seat !== undefined) throw new RangeError(help)
    await clearUpdates(args.project)
    return console.log('{"cleared":true}')
  }
  const seat = seatNumber(args.seat ?? process.env.GARDEN_SEAT)
  if (args.inbox) {
    const messages = await readUpdates(args.project)
    if (seat === ownerSeat) return console.log(JSON.stringify(openDecisions(messages)))
    return console.log(JSON.stringify(messages.filter((row) => row.to === seat)))
  }
  const to = args.to === undefined ? undefined : seatNumber(args.to)
  const sent = await publishUpdate(
    args.project,
    { seat, to, kind: args.kind, text: args.text, result: args.result, replyTo: args['reply-to'] },
    { enabled: true },
  )
  console.log(JSON.stringify({ id: sent.id, at: sent.at }))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch((err) => {
    console.error(err instanceof RangeError ? err.message : 'Could not access the local project updates.')
    process.exitCode = 1
  })
}
