# Check the whole office

Linked checkout discovery requires **Git 2.36 or later**. [Git 2.36 added NUL-delimited worktree records](https://git-scm.com/docs/git-worktree/2.36.0), so paths with line breaks can be distinguished safely. On older versions you can still observe the current folder and revoke previous selections. Run `git --version` in the environment that launches Garden Office.

Two agents are working on the same feature. A third checkout has edits left from yesterday, with no one at a desk. **Local sessions → Worktrees** gives you a snapshot of all three. With just one checkout the button reads **Git status**.

Open a trusted Git project at its checkout root. [Connect any other worktrees](CONNECT.md#one-office-for-linked-git-worktrees) you want included. Each scan runs only when you open the sheet or choose **Refresh**. The time at the top shows when the check finished. Workers can keep editing during a scan.

## Read the rows

| Cue | What to do |
| --- | --- |
| **Unmerged** | Git reports unresolved entries. Check the checkout in your normal Git tools. |
| **Shared** | Two or more checkouts have changes at the same tracked relative path. Expand a row to see which pairs overlap. This alone cannot predict a merge conflict. |
| **Unavailable** | A checkout could have moved, disappeared or lost its connection. Open **Worktrees & tickets** to review the selected folders. A replacement needs explicit selection. |
| **Changed during scan** | The connected path or its HEAD timestamp changed during the read. Refresh once the checkout settles. |
| **Couldn’t check** | A scan failed, hit a limit or ran out of time. Open **Changes** for that checkout or try again later. |
| **Changed** or **No changes** | This is the local working state across all contributors. Commits, upstream divergence and PR checks are separate. |

Expand a row to see staged, unstaged, untracked and unmerged counts. A staged path with additional edits counts once in its own category. **Visit** takes you to a worker at a desk in this checkout. **Changes** opens [the full comparison](GUIDE.md#compare-checkouts) even for a checkout with no visible worker. With seven or more checkouts, filter by number, worker name, status or an enabled ticket hint.

### Read the planning board

The board checks local Git information for the same connected checkouts. **2 commits behind** means the [local remote-tracking branch](https://git-scm.com/docs/gitrevisions) contains two commits outside the checkout’s history. A checkout can also have its own commits. Zero means no missing commits in the local record. The remote may have changed since then.

**Fetch record 35m ago** uses the modification time of that checkout’s [`FETCH_HEAD`](https://git-scm.com/docs/git-fetch). A fetch can update other refs, omit this file or run in a different worktree. Treat the time as a hint. Missing or unreliable timestamps show **fetch time unknown**.

This check runs separately from Git status. It uses [`git rev-list --count`](https://git-scm.com/docs/git-rev-list) and never fetches or reads commit messages or the contents of `FETCH_HEAD`. The page receives checkout IDs, counts, status and available timestamps. Detached, shallow, missing, changing or untracked checkouts can have no reading. A missing reading never counts as zero. To update a tracking ref, use your normal Git tools and reopen the board.

### Try the fictional example

Open the [morning demo](https://jbarnell1.github.io/garden-office/#morning) and choose **Worktrees**. Expand **Current**. Seven paths changed, including two tracked paths that also changed in **Worktree 1**. Expand **Worktree 1** to see its three changed paths. The same pair appears from either direction. If three worktrees change one tracked path, each shows **1 shared**, with a match for each of the other two.

## Keep or park a worktree

In **Worktrees & tickets**, uncheck a linked folder and save. Review open conversations and local changes. **Keep connected** leaves the folder in this office. **Park and save** closes its office chats and disconnects it. Save drafts before parking. Files, branches, hooks and history stay in place. Select the folder again to reconnect.

For a clean, idle folder, **Review cleanup request** checks the branch and local merge ancestry, ignored files, locked or interrupted operations and known workers. If eligible, read the exact request. **Copy request** checks again and puts the request on your clipboard, including both absolute paths, branch and revisions. Park the folder, then paste the request into a conversation in the original project if you want to proceed. The request asks for another check and separate confirmation before removal. Provider permissions still apply. The office never sends the copied text or removes a folder itself.

The [team planner](TEAMS.md) makes a separate planning scan that includes eligible branch names and revisions. Automatic choices are suggestions to review. A worktree is not locked or reserved by a suggestion.

## Scope and limits

- The overview uses the same [local status check](CONNECT.md#on-demand-checkout-changes) as Changes. [Git status](https://git-scm.com/docs/git-status) excludes ignored files and submodule contents. Rename detection is off. Untracked files count individually but never contribute to shared counts.
- Only the current checkout and explicitly selected [linked worktrees](https://git-scm.com/docs/git-worktree) participate. Only successful rows contribute to comparisons. If fewer than all were checked, more paths may overlap elsewhere.
- Up to two status checks run concurrently. New checks stop starting after 20 seconds. An individual status command has a five-second timeout and a 4 MiB output limit. A scan retains at most 100,000 tracked path fingerprints in memory. Very large checkouts can exceed these limits.
- The local server compares path fingerprints during the request. The page receives opaque checkout IDs, counts, status and a timestamp. Worker names and optional ticket hints come from the existing office feed. Filenames, branch names, file contents and diffs stay out of the overview. Results are not written to the journal.
- Use trusted repositories and Git configuration. Git may run configured clean filters when checking files. The viewer requests no fetch, staging, commits, GitHub checks or worktree changes. It does not follow a moved checkout automatically.
