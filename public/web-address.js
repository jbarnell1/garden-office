// Use the same URL parser and canonical origin on both sides of the bridge.
// Deliberately omit operating-system handlers, credentials and relative paths.
export function webAddress(raw) {
  if (
    typeof raw !== 'string' ||
    !raw ||
    raw.length > 4096 ||
    /[\x00-\x20\x7f\\\u202a-\u202e\u2066-\u2069]/u.test(raw) ||
    !/^https?:\/\/[^/?#]/i.test(raw) ||
    /^https?:\/\/[^/?#]*@/i.test(raw)
  )
    return
  try {
    const url = new URL(raw)
    if (url.username || url.password || !url.hostname || url.href.length > 4096) return
    return {
      href: url.href,
      origin: url.origin,
      host: url.host,
      secure: url.protocol === 'https:',
      github: url.origin === 'https://github.com',
    }
  } catch {}
}
