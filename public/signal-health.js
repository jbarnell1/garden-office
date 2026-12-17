// A quiet host is indistinguishable from a removed hook. Report observations,
// never installation, authentication, or permission state.
export function signalHealth(events, host, since, now = Date.now()) {
  if (!events) return { status: 'offline', label: 'Feed unavailable' }
  const latest = events.findLast((e) => e.host === host)
  if (!latest) return { status: 'empty', label: 'No signals yet' }
  const age = now - latest.at
  const recent = age <= 300_000
  return {
    status: recent ? 'recent' : 'quiet',
    label:
      age < 60_000
        ? 'Just now'
        : age < 3_600_000
          ? Math.floor(age / 60_000) + ' min ago'
          : Math.floor(age / 3_600_000) + ' h ago',
    fresh: latest.at > since,
    latest,
  }
}
