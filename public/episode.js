// Each fictional scene points to a change a visitor can test themselves.
// An offline review build replaces this whole module with a single story.
export const episode = {
  title: 'Overlapping worktrees',
  date: '2026-12-16',
  revision: '41da90c60f56a4cae2096d8f05890941ffdb3837',
  linkToPublicCommit: true,
  try: 'worktrees',
  question: 'Which checkouts have changes in the same files?',
  approach: 'Let’s compare all three worktrees and show the counts without sharing file names.',
  result: 'Current and Worktree 1 share two changed paths, and Git reports no conflicts.',
  more: [
    {
      title: 'A portrait for each desk',
      date: '2026-12-16',
      revision: 'a8259f0c4d9cbb582ce0dd0b1de81c1d13f761f7',
      linkToPublicCommit: true,
      try: 'portrait',
      question: 'Can I take my character home without taking a picture of the project?',
      approach: 'Give the character a window seat and a separate camera, away from the live desks.',
      result: 'Only the illustration goes in the PNG. Try a coffee or invite Marmalade.',
    },
    {
      title: 'A keyboard tour',
      date: '2026-12-16',
      revision: '3bb6f412f6f2473b5df516f740a26147bf4325f5',
      linkToPublicCommit: true,
      try: 'shortcuts',
      question: 'How do I visit the next desk without reaching for the mouse?',
      approach: 'Put desk navigation in a searchable shortcut guide so the room stays quiet.',
      result: 'Search for desk, then try J or K after closing the guide.',
    },
    {
      title: 'Three coastlines',
      date: '2026-12-16',
      revision: 'e5d1af855b5481e25612f9b7dd94444aeb4d406e',
      linkToPublicCommit: true,
      try: 'landscape',
      question: 'Could the office feel local even if you covered up the view?',
      approach: 'Keep the desks in place and change the materials and lighting around them.',
      result: 'Look for cedar in Cascadia, tiles in SoCal and brass in New England.',
    },
  ],
}
