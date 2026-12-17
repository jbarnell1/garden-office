// Bind the exact pending text without sending it for folder verification.
export async function briefFingerprint(goal, context) {
  const bytes = new TextEncoder().encode(JSON.stringify([goal, context]))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
