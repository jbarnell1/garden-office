import { validateSites } from './contracts-sites.js'
import { webAddress } from './web-address.js'

function validOrigin(value) {
  const parsed = webAddress(value)
  return !!parsed?.secure && parsed.origin === value && !parsed.host.includes('*') && value.length < 256
}
export const siteRules = (rows) => validateSites(rows, validOrigin)
