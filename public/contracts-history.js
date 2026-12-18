// A fixed vocabulary keeps local repository paths and Git errors off the board.
/** @param {{ areas: string[], days: number }} overlap */
export function overlapNote({ areas, days }) {
  return `${areas.join(' and ')} changed in separate folders on ${days} shared UTC days. Check whether they share a boundary before splitting the work.`
}

/** @param {{ status?: string, issue?: string, repositories?: {linked:number,included:number,skipped:number,root:boolean} }} summary */
export function historyNote(summary) {
  const scope = summary.repositories
  if (summary.status === 'unavailable') {
    if (summary.issue === 'git') return 'Git could not start. Check the desktop app’s access to Git.'
    if (summary.issue === 'size') return 'Recent changes are too large for a local history preview.'
    if (summary.issue === 'timeout') return 'Git took too long. Try the history check again.'
    if (scope?.skipped) return 'No linked repository was readable. Check the links in Workspace folders.'
    if (summary.issue === 'folder')
      return 'This folder has no Git history. Open a repository or link one in Workspace folders on desktop.'
    return 'Git could not read this project. Check the checkout and its permissions.'
  }
  if (!scope) return ''
  if (!scope.included)
    return 'Only this project contributed. Check the linked folders for a readable repository.'
  const source = scope.root ? 'Checked this project and ' : 'Checked '
  const linked =
    scope.linked === 1 ? 'one linked folder' : scope.included + ' of ' + scope.linked + ' linked folders'
  return source + linked + '.' + (scope.root || scope.included > 1 ? ' Shared commits count once.' : '')
}
