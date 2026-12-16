// The public demo always uses this checked-in story. Offline review builds
// replace this module only in their isolated output.
export const episode = {
  date: '2026-12-16',
  revision: '41da90c60f56a4cae2096d8f05890941ffdb3837',
  linkToPublicCommit: true,
  try: 'worktrees',
  question: 'Which checkouts have changes in the same files?',
  approach: 'Let’s compare all three worktrees and show the counts without sharing file names.',
  result: 'Current and Worktree 1 share two changed paths, and Git reports no conflicts.',
}
