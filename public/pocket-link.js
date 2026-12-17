// One short-lived WebRTC data channel. Signaling is a manual exchange between
// the user's own devices. No signaling service, relay, tracks, or persistence.
const label = 'garden-office-counts-v1'
const states = ['working', 'waiting', 'idle', 'error']
const maxCode = 32768
const pairingMs = 5 * 60_000
const viewingMs = 60 * 60_000
const staleMs = 60_000

export function pocketCounts(rows) {
  const counts = { working: 0, waiting: 0, idle: 0, error: 0 }
  for (const row of rows) if (states.includes(row.state)) counts[row.state]++
  return counts
}

// Reconstruct a fixed shape at BOTH ends. Never serialize an office row.
export function countPacket(value) {
  const values = states.map((key) => value?.[key])
  if (values.some((n) => !Number.isSafeInteger(n) || n < 0) || values.reduce((a, b) => a + b, 0) > 24)
    throw Error()
  return Object.fromEntries(states.map((key, i) => [key, values[i]]))
}

function privateAddress(address) {
  if (/^[\da-f-]{8,64}\.local\.?$/i.test(address)) return true
  if (/^(?:f[cd][\da-f]{2}|fe[89ab][\da-f]):[\da-f:]{2,39}$/i.test(address)) {
    try {
      return new URL('https://[' + address + ']').hostname.startsWith('[')
    } catch {
      return false
    }
  }
  const parts = address.split('.')
  if (parts.length !== 4 || parts.some((s) => !/^(?:0|[1-9]\d{0,2})$/.test(s) || +s > 255)) return false
  const [a, b] = parts.map(Number)
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)
}

// Only an application channel with local UDP host candidates. Do not pass
// supplied URLs, arbitrary media sections or unrecognized attributes to ICE.
export function localDescription(sdp) {
  if (typeof sdp !== 'string' || sdp.length > maxCode || /[^\x20-\x7e\r\n]/.test(sdp)) throw Error()
  const out = []
  let media = 0,
    candidates = 0,
    fingerprint
  for (const line of sdp.split(/\r?\n/)) {
    if (!line) continue
    if (line.startsWith('a=candidate:')) {
      const parts = line.split(' ')
      if (
        parts[1] !== '1' ||
        parts[2]?.toLowerCase() !== 'udp' ||
        parts[6] !== 'typ' ||
        parts[7] !== 'host' ||
        !privateAddress(parts[4]) ||
        !/^\d{4,5}$/.test(parts[5]) ||
        +parts[5] < 1024 ||
        +parts[5] > 65535 ||
        !/^a=candidate:[\w+/-]{1,64}$/.test(parts[0]) ||
        !/^\d{1,10}$/.test(parts[3]) ||
        candidates >= 16
      )
        continue
      out.push(parts.slice(0, 8).join(' '))
      candidates++
    } else if (line.startsWith('a=fingerprint:')) {
      if (fingerprint || !/^a=fingerprint:sha-256 (?:[\da-f]{2}:){31}[\da-f]{2}$/i.test(line)) throw Error()
      fingerprint = line.split(' ')[1].toUpperCase()
      out.push(line)
    } else if (line.startsWith('m=')) {
      if (!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(line) || ++media !== 1) throw Error()
      out.push('m=application 9 UDP/DTLS/SCTP webrtc-datachannel')
    } else if (line.startsWith('c=')) out.push('c=IN IP4 0.0.0.0')
    else if (line.startsWith('o=')) out.push('o=- 1 1 IN IP4 0.0.0.0')
    else if (
      /^(?:v=0|s=-|t=0 0|a=group:BUNDLE [\w-]+|a=mid:[\w-]+|a=ice-(?:ufrag|pwd):[\w+/-]{4,256}|a=ice-options:trickle|a=setup:(?:actpass|active|passive)|a=sctp-port:\d{1,5}|a=max-message-size:\d{1,10}|a=end-of-candidates)$/.test(
        line,
      )
    )
      out.push(line)
  }
  if (!candidates || !media || !fingerprint || out.length > 46) throw Error()
  return { sdp: out.join('\r\n') + '\r\n', fingerprint }
}

const prefix = (type) => (type === 'offer' ? 'garden-invite-1.' : 'garden-answer-1.')
export function readCode(code, type) {
  const start = prefix(type)
  if (typeof code !== 'string' || code.length > maxCode || !code.trim().startsWith(start)) throw Error()
  const { sdp } = localDescription(atob(code.trim().slice(start.length)))
  return { type, sdp }
}

async function matchPhrase(peer) {
  // Compare the two actual DTLS certificate fingerprints, in offer order.
  const ids = [peer.localDescription, peer.remoteDescription]
    .sort((a) => (a.type === 'offer' ? -1 : 1))
    .map(({ sdp }) => localDescription(sdp).fingerprint)
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ids.join('/')))
  return Array.from(new Uint8Array(bytes, 0, 6), (n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .match(/.{4}/g)
    .join(' · ')
}

function link(office, callbacks) {
  let peer,
    channel,
    closed = false,
    paired = false,
    compared = false,
    accepted = false
  let expires, deadline, freshness, freshUntil
  let lastPacket, sentAt
  function close() {
    if (closed) return
    closed = true
    clearTimeout(expires)
    clearTimeout(freshness)
    channel?.close()
    peer?.close()
    callbacks.ended()
  }
  function alive() {
    if (!closed && (Date.now() >= deadline || Date.now() >= freshUntil)) close()
    return !closed
  }
  function limit(ms) {
    clearTimeout(expires)
    deadline = Date.now() + ms
    expires = setTimeout(close, ms)
  }
  function fresh() {
    clearTimeout(freshness)
    freshUntil = Date.now() + staleMs
    freshness = setTimeout(close, staleMs)
  }
  function attach(ch) {
    if (channel || !alive() || ch.label !== label) {
      ch.close()
      close()
      return
    }
    channel = ch
    ch.onclose = ch.onerror = close
    ch.onmessage = ({ data }) => {
      if (!alive() || office || !compared || typeof data !== 'string' || data.length > 128) return close()
      try {
        const counts = countPacket(JSON.parse(data))
        if (!paired) {
          paired = true
          limit(viewingMs)
        }
        fresh()
        callbacks.update(counts)
      } catch {
        close()
      }
    }
    ch.onopen = async () => {
      try {
        const phrase = await matchPhrase(peer)
        if (!alive()) return
        compared = true
        callbacks.compare(phrase)
      } catch {
        close()
      }
    }
  }
  function begin() {
    if (peer || closed) throw Error()
    limit(pairingMs)
    peer = new RTCPeerConnection({ iceServers: [] })
    peer.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) close()
    }
    peer.ondatachannel = ({ channel }) => attach(channel)
    if (office) attach(peer.createDataChannel(label))
  }
  async function gather(description) {
    await peer.setLocalDescription(description)
    if (peer.iceGatheringState !== 'complete')
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(reject, 12000)
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === 'complete') {
            clearTimeout(timeout)
            resolve()
          }
        }
      })
    if (!alive()) throw Error()
    const code = prefix(description.type) + btoa(localDescription(peer.localDescription.sdp).sdp)
    if (code.length > maxCode) throw Error()
    return code
  }
  async function run(action) {
    try {
      await action()
    } catch {
      close()
      throw Error('Pairing unavailable')
    }
  }
  if (!office)
    return {
      close,
      join: (code) =>
        run(async () => {
          const offer = readCode(code, 'offer')
          begin()
          await peer.setRemoteDescription(offer)
          callbacks.answer(await gather(await peer.createAnswer()))
        }),
    }
  return {
    close,
    start: () =>
      run(async () => {
        begin()
        callbacks.invite(await gather(await peer.createOffer()))
      }),
    accept: (code) =>
      run(async () => {
        if (!peer || accepted || !alive()) throw Error()
        accepted = true
        await peer.setRemoteDescription(readCode(code, 'answer'))
      }),
    approve() {
      if (!alive() || !compared || paired || channel?.readyState !== 'open') return false
      paired = true
      limit(viewingMs)
      fresh()
      return true
    },
    update(counts) {
      if (!paired || !alive()) return
      try {
        if (channel.readyState !== 'open' || channel.bufferedAmount > 4096) return close()
        // Streamed text and tool events can trigger many status updates.
        // Suppress unchanged counts between occasional liveness signals.
        const packet = JSON.stringify(countPacket(counts))
        const now = Date.now()
        if (packet === lastPacket && now - sentAt < 15000) return
        channel.send(packet)
        lastPacket = packet
        sentAt = now
        fresh()
      } catch {
        close()
      }
    },
  }
}
export const phoneLink = (callbacks) => link(false, callbacks)
export const officeLink = (callbacks) => link(true, callbacks)
