// Preserve the evidence in a permission request while making normally
// invisible direction overrides and control characters explicit.
export const permissionText = (value) =>
  String(value).replace(
    /[\p{Bidi_Control}\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\ufeff]/gu,
    (c) => '⟦U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '⟧',
  )

// File markers and changed lines may both begin with +++ or ---. Only
// interpret a prefix as an edit inside the range declared by a hunk.
export function patchLines(patch) {
  const rows = []
  let oldLine,
    newLine,
    left = 0,
    right = 0,
    added = 0,
    removed = 0
  const text = permissionText(patch.replaceAll('\r\n', '\n'))
  for (const line of text ? text.replace(/\n$/, '').split('\n') : []) {
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
    const row = { text: line, kind: 'meta' }
    if (line.startsWith('diff --git ')) {
      left = right = 0
      row.kind = 'file'
    } else if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[3])
      left = Number(hunk[2] ?? 1)
      right = Number(hunk[4] ?? 1)
      row.kind = 'hunk'
    } else if (line.startsWith('+') && right > 0) {
      row.kind = 'add'
      row.after = newLine++
      right--
      added++
    } else if (line.startsWith('-') && left > 0) {
      row.kind = 'remove'
      row.before = oldLine++
      left--
      removed++
    } else if (line.startsWith(' ') && left > 0 && right > 0) {
      row.kind = 'context'
      row.before = oldLine++
      row.after = newLine++
      left--
      right--
    }
    rows.push(row)
  }
  return { rows, added, removed }
}
