# Check local connections

Run this from the Garden Office installation that generated your hook previews. Use Node.js 20 or newer and the same private `GARDEN_OFFICE_HOME` as the viewer if you set one.

```sh
node observer/doctor.mjs --project "/path/to/my-project" --linked --check-files
```

The command checks retained hook signals for Claude Code, Codex and Copilot in the current project. The two flags above opt into additional local reads.

| Option | Effect |
| --- | --- |
| `--linked` | Include the worktrees already selected in this office. Labels follow the saved order. Omit to check just the given folder. |
| `--check-files` | Open the documented project hook files and compare their Garden Office entries to previews generated with this installation and Node executable. Omit for a signals-only check. |
| `--user` | Requires `--check-files` and one of `--host claude` or `--host codex`. Compare that host’s [user-level hooks](HOOKS.md#selected-projects-for-one-user) instead of project files. Check whether the selected project key appears in the allowlist. |
| `--host claude`, `--host codex` or `--host copilot` | Limit the report and file comparison to one host. |
| `--json` | Print a versioned report with generic checkout labels, host names, status codes and optional comparison results. |

### Reading a result

An example for `--host claude --linked --check-files` might look like this.

```text
Current
  Claude Code · 16/16 preview matches · signal within 5 min
Worktree 1
  Claude Code · 15/16 preview matches · older signal
    missing · PostModelSwitch
```

The second checkout delivered earlier activity. Its hook file lacks one optional entry for model changes. If you want that detail, use **Local sessions → Connect a host**, select **Worktree 1** and **Claude Code**, and compare **View JSON** with that checkout's local settings. Review just the missing entry. Keep other hooks, permissions and organizational controls intact.

When the file contains part of the [optional Claude interruption preview](CONNECT.md#optional-claude-interruptions), the doctor compares the full variant. An incomplete set can leave an interrupted worker marked as waiting. Check for missing, changed or duplicate entries. The optional `file.interrupt` JSON field is `match` or `partial`.

| Finding | Next step |
| --- | --- |
| **Preview matches** with no recent signal | During ordinary work, use **Check delivery** in the same checkout. A matching file alone cannot establish host registration, policy approval or delivery. Codex users can optionally [check registration](CODEX.md#check-a-connection) separately. |
| **Missing** | Review the event names. An intentionally smaller set of hooks can be fine. Different host versions support different events. |
| **Different checkout key** | At least one entry matches the preview except for its checkout key (`file.otherCheckout: true`). This can happen after copying hooks or moving a folder. In **Connect a host**, select the affected checkout and host, then compare **View JSON**. Keep unrelated entries. |
| **Changed** or **duplicates** | Check for a moved Node executable, customized matcher or repeated entries. Review the [current preview](CONNECT.md#preview-the-hooks) before changing anything. |
| **Node executable missing** | The stored Node path is absent or cannot be executed. Regenerate the preview using your current Node installation. |
| **Pinned capture** | `current` matches the local capture code. For `drift`, `missing`, `unsafe` or `mixed`, [review the installed copy](HOOKS.md#verify-and-update). |
| **Missing from some or all allowlists** | Review the entire folder list in your user install. A worktree needs its own entry. |
| **No local file** with a signal | The host may use another source, or the file may have changed after delivery. Check existing registrations before adding hooks. |
| **Only before the checkout changed** | Open the current branch in the host and check for a new signal. This comparison uses the office's linked-worktree HEAD timestamp when available. |
| **Unavailable** | Confirm that the selected worktree still exists and the local user can read the private Garden Office state folder. A stale selection can be disconnected in the viewer. |
| **File skipped** or **check JSON** | Review the file locally. The comparison requires a regular, unlinked UTF-8 JSON file of at most 256 KiB. It skips redirected settings folders. Keep current access controls in place. |

### Scope and privacy

The base check reads up to 600 recent activity signals per checkout over the observer's 12-hour window. The command does not prune expired segments. A recent signal arrived within five minutes. An empty or quiet feed may simply mean the host is idle. Activity from the optional Claude watcher and Codex chat directory is separate.

With `--linked`, Garden Office reads its saved selection and can run local read-only Git queries to verify worktrees. It uses the same checks as the viewer. The command never adds a checkout. If an expected checkout is missing from the list, confirm you selected the same project root and state folder as the viewer.

With `--check-files` and no `--user`, only these project files are candidates for settings comparison. They may contain sensitive unrelated settings. Run this option only in trusted local checkouts where policy permits it.

- Claude Code uses `.claude/settings.local.json`.
- Codex uses `.codex/hooks.json`.
- Copilot uses `.github/hooks/garden-office.json`. Keep this machine-specific file out of Git. The CLI and compatible desktop VS Code versions can share it.

The command compares parsed entries for known preview events. It checks access to recognizable local Node executable paths and compares recognized pinned files under Garden Office home with this installation. It never evaluates a command. Different wrappers, group filters or installation paths can produce differences. It does not validate a host's complete configuration or search other files for duplicates. It does not start an agent, run hook commands, open transcripts, install anything, change settings or contact a service.

For [user installs](HOOKS.md), add `--user --host claude` or `--user --host codex` to the example. The optional JSON fields `file.allowed`, `file.executable` (if missing) and `file.pinned` report the findings above. The user report sets `user: true` at the top level.

Both output formats omit local paths, command text, account details, session identifiers, tickets, branch names, message content and raw errors. A report still reveals which hosts and worktrees have recent activity. Follow your organization's sharing policy.

The JSON report uses `version: 1` and a `checkouts` array. Each available checkout has `hosts` rows with `host`, `delivery` and optionally `file`. Delivery values are `recent`, `quiet`, `empty`, `previous` and `offline`. File states are `match`, `partial`, `review`, `absent`, `invalid`, `version`, `skipped`, `unreadable` and `preview`. Exit code 0 means the report ran, including any findings. Code 1 means the project could not be checked. Code 2 means the arguments were invalid.
