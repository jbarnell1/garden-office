import { icon } from './studio-ui.js'

// Keep the way home in the same place in every full-screen visit.
export function visitMast(title, campus = false, map = false) {
  return `<div class="visit-mast">
    <button class="pill ${map ? 'campus-close' : ''}" ${map ? 'data-act="close" aria-label="Leave campus"' : 'data-hq-out'}>${icon('arrow-left')} Office</button>
    <b>${title}</b>
    ${campus ? '<button class="pill" data-hq-campus>Campus ' + icon('arrow-up-right') + '</button>' : ''}
  </div>`
}
