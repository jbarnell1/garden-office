import { timeLabel } from './core.js'
import icons from './icons.js'

export const esc = (s) => String(s).replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const validPortrait = (src) =>
  typeof src === 'string' && /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(src)
export const icon = (id, n = 17) =>
  `<svg width="${n}" height="${n}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${icons[id] || ''}</svg>`
export const secondary = (id, title, symbol = '') =>
  `<button class="secondary" data-act="${id}">${symbol ? icon(symbol) : ''}${title}</button>`

export const range = (id, title, min, max, step, value) =>
  `<label class="formrow">${title}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output>${display(id, value)}</output></label>`
export function display(id, v) {
  if (id === 'volume') return v + '%'
  return id === 'hour' ? timeLabel(v) : Number(v).toFixed(id === 'deskShift' ? 2 : 1) + ' m'
}
export const check = (id, title, val) =>
  `<label class="formrow">${title}<input id="${id}" type="checkbox" ${val ? 'checked' : ''}></label>`
