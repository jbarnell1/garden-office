// A matched result contains no URL. Build a link only to the reviewed
// GitHub.com slug. Re-reading {tree} consults local Git, never the CLI API.
/**
 * @param {{demo: boolean, repo: string, number: number}} target
 * @param {{status: string, number?: number} | null | undefined} result
 */
export function pullLink(target, result) {
  const { demo, repo, number } = target
  if (
    demo !== false ||
    result?.status !== 'matched' ||
    result.number !== number ||
    !Number.isInteger(number) ||
    number < 1 ||
    number > 999999999 ||
    typeof repo !== 'string' ||
    !/^[a-z0-9][a-z0-9-]{0,38}\/(?!\.+$)[\w.-]{1,100}$/i.test(repo)
  )
    return
  return 'https://github.com/' + repo + '/pull/' + number
}
