import { toolVisibility } from './tool-visibility.mjs'

// Only reviewed names may cross the provider boundary. Never forward server
// descriptions, executable paths, URLs, auth status, or tool arguments.
const sources = [
  { name: 'GitHub', cli: ['gh'], pattern: /\b(?:github|pull request|PRs?|gh)\b/i, server: /\bgithub\b/i },
  {
    name: 'Jira',
    cli: ['jira', 'acli'],
    pattern: /\bjira\b|\b[a-z][a-z0-9]{1,15}-\d+\b/i,
    server: /\b(?:jira|atlassian)\b/i,
  },
  {
    name: 'Argo CD',
    cli: ['argocd'],
    pattern: /\b(?:argo(?:\s*cd)?|rollout|deploy(?:ment)?)\b/i,
    server: /\bargo(?:\s*cd)?\b/i,
  },
  {
    name: 'Grafana',
    cli: ['grafana'],
    pattern: /\b(?:grafana|dashboard|metrics)\b/i,
    server: /\bgrafana\b/i,
  },
]

export function reportedServices(result) {
  if (!Array.isArray(result?.data)) return []
  return sources
    .filter((source) =>
      result.data
        .slice(0, 64)
        .some(
          (row) =>
            typeof row?.name === 'string' &&
            row.name.length <= 100 &&
            source.server.test(row.name.replaceAll('_', ' ')) &&
            row.tools &&
            typeof row.tools === 'object' &&
            !Array.isArray(row.tools) &&
            Object.keys(row.tools).length > 0,
        ),
    )
    .map((s) => s.name)
}

export async function intakeTools(text, handle, signal, inspect = toolVisibility) {
  const goal = text.split('\n\nReference material for intake only\n')[0]
  const all = /\b(?:release|integrations|work tools)\b/i.test(goal)
  const relevant = sources.filter((s) => all || s.pattern.test(goal))
  if (!relevant.length) return ''
  const names = relevant.flatMap((s) => s.cli)
  const [visible, reported] = await Promise.all([
    inspect(names, signal).catch(() => []),
    handle.reportServices?.().catch(() => []) ?? [],
  ])
  const commands = names.filter((_, i) => visible[i] === true)
  const providers = relevant.filter((s) => reported.includes(s.name)).map((s) => s.name)
  return (
    'Local CLI hints: ' +
    (commands.join(', ') || 'none confirmed') +
    '. Session MCP hints: ' +
    (providers.join(', ') || 'none confirmed') +
    '. Verify actual access before relying on a source. Include direct web links, environment and time range when available. Never include secrets or signed URLs.\n\n'
  )
}
