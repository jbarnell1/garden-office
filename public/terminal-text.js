// Never persist a pane's contents. Only a user-selected, editable excerpt leaves it.
const controls =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu
export const excerptLimit = 4000
export const pasteLimit = 16000

export function plain(value) {
  return String(value).replace(/\r\n?/g, '\n').replace(controls, '')
}
export function excerpt(value) {
  const clean = plain(value)
  return {
    text: clean.slice(0, excerptLimit).replace(/[\ud800-\udbff]$/, ''),
    clipped: clean.length > excerptLimit,
    sensitive:
      /\b(?:secret|token|password|authorization|api[-_ ]?key|bearer)\b|PRIVATE KEY|(?:gh[pousr]_|sk-|AKIA)[\w-]{10}/i.test(
        clean,
      ),
  }
}
export function quote(value) {
  return plain(value)
    .trim()
    .split('\n')
    .map((line) => '> ' + line)
    .join('\n')
}
export function pastePolicy(value) {
  if (value.length > pasteLimit) return 'too long'
  return /[\n\r\t]/.test(value) || plain(value) !== value ? 'review' : 'paste'
}

// Rehearsal data only. No filesystem, subprocess, clipboard or history access.
export function exampleReply(line) {
  switch (line.trim()) {
    case 'pwd':
      return '/examples/canopy'
    case 'git status':
      return 'On branch orchard\nChanges ready for review\n  modified: calendar.js\n  modified: planting.md'
    case 'git diff --stat':
      return 'calendar.js   |  6 ++++--\nplanting.md   |  3 ++-\n2 files changed, 6 insertions, 3 deletions'
    case 'npm test':
      return '✓ Each variety keeps its planting window\n✓ Dates follow local time\n2 checks passed'
    case 'gh pr list':
      return '#42   Keep planting dates in season   orchard   Ready for review'
    case 'claude':
      return 'Iris is ready to review the planting calendar.'
    case 'help':
      return 'Try git status, git diff --stat, gh pr list, npm test, pwd or claude.'
    default:
      return line.trim() ? 'This is a practice terminal. Type help to see examples.' : ''
  }
}
