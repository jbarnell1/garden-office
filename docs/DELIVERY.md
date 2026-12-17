# Review work from a desk

Open the [window-seat demo](https://jbarnell1.github.io/garden-office/#conversation), allow the sample edit and select the branch icon by the message box. Expand **Follow up with Maya**, choose **Ask for tests** and send. Only the fictional booking example runs on Pages.

## Start from a separate branch

To give a parallel writer a clean folder, open **Review tracked changes → Prepare a separate worktree**. Git 2.36 or newer and an eligible local branch are required. The picker reads up to 200 eligible local branch names and commit IDs. Choose a base and a short name, then check the branch, destination and exact request. A changed branch list requires a fresh preview.

The worker receives a request for one new checkout at that commit. Uncommitted changes stay behind. Your provider decides what it can do. Reopen or refresh the review table after the worker responds. **Verified** means Git shows one new linked worktree with the requested folder name and branch at the exact commit you approved. The office rechecks the source checkout, registry and links in both directions. It cannot tell who created the folder or certify its working files. If the check is inconclusive, inspect Git before repeating a request. A second registration or a moved branch can prevent confirmation.

Check the full path, then [connect that folder](CONNECT.md#one-office-for-linked-git-worktrees) and choose it when opening the next conversation. Existing workers stay in their original folders.

## Check a real change

1. Open an [office conversation](CONVERSATIONS.md) in a trusted local Git checkout. Select **Review tracked changes** beside the attachment button.
2. Check the folder, branch and full HEAD. Switch between **Staged** and **Unstaged**. The patch includes everyone's tracked changes to this checkout. Expand a file heading to inspect Git's header.
3. Expand **Follow up**. Describe a revision, ask for tests or request a delivery plan. Edit the text before sending. Only the visible message goes to this worker. **Insert patch text** is optional and can include private code. Files waiting in the regular composer stay there.
4. Read the response at the desk. Review again after edits. Ask for the failing check, the fix and the result of rerunning that check. Review the actual evidence before shipping.

![Fictional calendar change with staged and unstaged views, an optional follow-up and delivery choices](screenshots/review.png)

After committing, **Refresh** and choose **Follow up → Ask for tests** to check that exact commit. This option needs a valid HEAD with no reported tracked or untracked changes. Review the request before sending. It asks the worker to check the revision again and report the commands, results, failures and gaps. The response is the worker’s report. Garden Office does not run the checks itself.

Reopen review or choose **Refresh**, then expand **Reply to your request**. The most recent reviewed follow-up shows the worker’s reply and your original message together. A later ordinary chat won’t replace it. **Changed** means the reviewed snapshot no longer matches. For example, a test report about the last commit may now predate edits in the working folder. A match compares the same tracked information used to send the request. The office cannot establish what the worker actually ran or detect an edit that was later undone.

In a regular standup, **Review reply** opens that same exchange when it is still the latest completed turn. It checks the current turn again before opening. **Copy exchange** copies plain text including the full revision, comparison at the last refresh, original request and reply. If you inserted a patch, it will be included. Check private details before sharing. A blocked clipboard leaves selected text to copy manually. Nothing is sent automatically.

The exchange stays at that desk for the current visit. A new reviewed follow-up replaces it. A pending, interrupted or failed request has no completed reply to show. Once either message leaves the recent transcript, the review no longer displays the exchange.

The server rechecks the checkout, turn, revision and tracked patch before sending. If a check fails, refresh, inspect the latest change and confirm the draft again. This does not lock the files. An edit can race a send. If delivery is uncertain, check the conversation before trying again.

The local preview supports up to 100 tracked paths and 12,000 UTF-16 code units across both patches. It excludes untracked contents, submodule changes and pointers. A partial clone, a tracked filter, a conflict, an oversized or binary change, unsupported text or a missing commit can make a preview unavailable. A missing preview says nothing about whether work remains.

## Request one delivery step

**Check commit or publishing options** makes a fresh local read. Review the patch, destination and exact request each time. These buttons send a message to the current agent under its normal provider permissions. A configured provider can act immediately. A submission receipt confirms the request only. Check the result at the desk before taking another step.

- **Local commit** requires a named branch other than main or master and a fully staged change. Ask the worker to stage only the intended files first. The request includes the current HEAD and a SHA-256 fingerprint of the staged entries. Hooks can run. No push is requested.
- **Push one commit** needs a clean feature branch, one ordinary commit directly above the locally recorded origin default branch, and one unambiguous GitHub.com origin. The recorded feature branch must be absent or at that parent. Check the target and type the exact `owner/repository:branch`. A push can expose code and start workflows.
- **Draft pull request** is a separate decision once the local remote-tracking feature branch matches HEAD. Verify the destination and base again. Check for an existing PR first. No merge is requested.

### Verify a local commit

After the worker responds, reopen **Review tracked changes** at the same desk or choose **Refresh**. The office remembers the most recent reviewed local commit request during that visit, even across follow-up messages. It checks the same checkout and branch, exactly one parent equal to the previous HEAD, and file paths, modes and object IDs matching the reviewed index.

A match describes the commit at the displayed HEAD. Someone else could have made it. Check later edits separately. If HEAD is unchanged, read the worker’s response before deciding how to proceed. If the revision differs or verification is unavailable, inspect the branch and history. Refreshing never requests another commit.

### Publishing limits

The office reads local Git data without fetching. Publishing requests instruct the agent to verify the live destination and stop on a mismatch. The office cannot enforce provider behavior or guarantee a remote is unchanged. Protected branches, hooks, account permissions and organizational policies still apply. The guided flow excludes detached heads, ambiguous remotes, unsupported refs, submodules and multi-commit publication. An ordinary message has no delivery checks.

## Leave work intact

Choose **End** to see tracked and untracked counts and, when available, commits ahead of the local upstream ref. This comparison can be stale. Zero ahead is no guarantee of publication. Cancel and return to the office to keep working, or switch projects on desktop to keep a visit open in memory. Confirming End clears this conversation's draft and staged message attachments. The office leaves Git files, branches and commits in place. It does not delete a worktree.

To remove a connection, uncheck it in **Worktrees & tickets** and save. Review known open chats, edits and the local upstream comparison. Cancel to keep your selection or choose **Disconnect and save** to close the affected office conversations and remove their connection. Missing data means the state is unknown. Files and branches stay on disk.

## Live local delivery

On December 16, 2026, a Windows driver opened two real desks via the local conversation service. It used Claude Code 2.1.346 and Codex CLI 0.177.1 with existing sign-ins and separate disposable Git repositories. The driver provided the two folder registrations directly. Both repositories had no remotes. Browser interactions were tested separately with simulated agents.

1. Both workers added an intentionally flawed overlap rule with one-time approval. The driver checked the exact sample text before testing it, staged each addition and confirmed that the office counted one shared tracked path. Each copy failed 35 of 441 interval pairs.
2. Codex reviewed the comparison. The driver checked its finding and relayed the correction to Claude Code through a reviewed follow-up. The corrected version passed all 441 cases. The earlier request showed that the edits had changed.
3. Claude Code staged the correction. The driver submitted the reviewed commit request. It declined three tool requests outside the trial’s narrow approval list and approved the exact local commit. Review confirmed the requested content and parent. A separate retest question was linked to the new commit. Independent checks again passed all 441 cases. Closing the second desk kept its staged version intact.
4. In another disposable project, Claude Code recommended preserving the work. The driver interrupted Codex during a text-only departure assessment. No completed reply appeared. The staged version and an untracked scratch file both survived closing the desk.

No live checkout creation, removal, push or pull request was tested here. The two trials together used six Claude Code and four Codex submissions in addition to the earlier [team trials](TEAMS.md#live-trials).

## Reproduce the checks

The tests use simulated workers and temporary Git repositories. Browser checks require Playwright and Chromium. Use `--channel msedge` for Edge.

```sh
node --test test/change-review.test.mjs test/change-review-ui.test.mjs test/delivery-ui.test.mjs test/revision-workflow.test.mjs
node scripts/check-desk-review.mjs --delivery
node scripts/check-sample.mjs
```

A test reproduces an overlap, exercises a failing assertion before the revision and verifies the corrected change. The fixture creates one local commit. Browser tests use local tracking references to simulate a push and a draft PR. No external test repository or provider account is required.
