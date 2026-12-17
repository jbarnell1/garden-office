// Sources identify a reviewed adapter. Never treat an event as a command.
export const mailSources = Object.freeze({
  teams: 'Microsoft Teams',
  slack: 'Slack',
  jira: 'Jira Cloud',
  github: 'GitHub',
  argo: 'Argo CD',
  firebolt: 'Firebolt relay',
})
/** @param {unknown} key */
export const sourceAllowed = (key) => typeof key === 'string' && Object.hasOwn(mailSources, key)
export const receiptChoices = Object.freeze({
  received: 'Received',
  reviewed: 'Reviewed',
  blocked: 'Blocked',
})
/** @param {unknown} value */
export const validReceipt = (value) => typeof value === 'string' && Object.hasOwn(receiptChoices, value)
/** @param {unknown} text @param {number} max */
export const validMailText = (text, max) =>
  typeof text === 'string' && text.length <= max && !!text.trim() && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(text)
/** @param {unknown} id */
export const validMailId = (id) => typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(id)
