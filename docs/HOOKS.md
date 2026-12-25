# Install and remove optional hooks

Use this if you want desk activity while working in your existing host. [Claude watch](CONNECT.md#watch-claude-code-without-hooks) works without installing hooks. The [manual JSON previews](CONNECT.md#preview-the-hooks) remain available for all three hosts, including Copilot.

Use Node 20+ in a trusted Garden Office checkout. Choose **one scope per host and project** to avoid duplicate events. Check local policy first. This tool cannot grant host permissions, trust a project or override managed settings.

## One project

```sh
node observer/setup.mjs --project "/work/fern" --host claude --install --pin
```

1. Read the private preview. Check the target, capture path and each Garden Office entry marked `+` or `-`. Keep local paths out of Git and shared messages.
2. To proceed, repeat that exact command with `--apply` and the 64-character review token printed at the end. A changed file or different proposal requires a new review. A preview alone writes nothing.
3. Review the entries in the host and start a fresh session. Verify delivery in **Local sessions → Connect a host**.

Replace `claude` with `codex` for Codex. The target is the project's `.claude/settings.local.json` or `.codex/hooks.json`. Exclude a new machine-specific file from commits before creating it. Prefer the user install when the project shares a tracked settings file. For Claude Code 2.1.335+, add [`--interrupt`](CONNECT.md#optional-claude-interruptions) only if you want the synchronous cancellation signal. Repeat that option on updates to retain it.

**What gets pinned?** `--pin` copies the [capture script](../observer/capture.mjs) and its small runtime into `~/.garden-office/hooks/<sha256>/` or the chosen absolute `GARDEN_OFFICE_HOME`. The copy writes activity under that same Garden Office home even if the host starts with a different environment. Updating or moving the checkout leaves it unchanged. The Node executable stays external. For Homebrew, setup prefers a stable `opt` or `bin` link only when it resolves to the running Node. Otherwise it uses the current absolute executable.

Omit `--pin` to run directly from the checkout. In this mode future checkout edits change the code that runs on host events. Set the same `GARDEN_OFFICE_HOME` in your host and viewer if you use a custom location.

## Selected projects for one user

```sh
node observer/setup.mjs --host codex --user --install --allow "/work/fern" --allow "/work/fern-review"
```

Review and apply the diff as above. A user install always pins the capture code. Pass **the complete list** of 1–64 distinct absolute project folders each time. An update replaces the list for this host. Include each worktree root separately. Moving a project changes its key.

| Host | User file |
| --- | --- |
| [Claude Code](https://code.claude.com/docs/en/hooks#configuration) | `~/.claude/settings.json` or `CLAUDE_CONFIG_DIR/settings.json` |
| [Codex](https://developers.openai.com/codex/hooks/) | `~/.codex/hooks.json` or `CODEX_HOME/hooks.json` |

A user hook **can be invoked in every project**, including unlisted folders. The host sends a payload to a local Node process. Its capture code resolves the reported working directory and checks opaque folder keys before storing a signal. The nearest listed folder wins. Lookup stops at a nested Git checkout or worktree boundary. Outside the list it writes nothing. These keys cannot authenticate a sender. Use a project install if receiving payloads outside one checkout is unacceptable.

## When hooks take effect

**Start a new session after installing, updating or removing hooks.** Garden Office does not restart hosts or replay earlier activity. Close old sessions before relying on a narrower allowlist or uninstall.

- [Claude Code](https://code.claude.com/docs/en/hooks#configchange) can reload settings during a session. A reload may be blocked. Check `/hooks` and confirm the new commands.
- [Codex](https://developers.openai.com/codex/hooks/) can skip new or changed hooks pending review. Check `/hooks` or desktop Settings → Hooks. Treat open sessions as still using the previous setup.
- For [Copilot's manual preview](CONNECT.md#copilot-cli-preview), restart the CLI or reload your editor before testing.

## Verify and update

```sh
node observer/doctor.mjs --project "/work/fern" --host claude --check-files
node observer/doctor.mjs --project "/work/fern" --host codex --check-files --user
```

The [doctor](DOCTOR.md) checks the selected scope only. It reports missing Node executables and compares recognized pinned files to the local capture code. For a new release, review the code change and repeat the original install with all options. An older pinned copy keeps working, but it can count a helper’s request twice. A fresh snapshot has a new hash. A changed copy at the expected hash may indicate damage or an unexpected edit. Stop relying on it, review it privately and move it aside before reinstalling. Setup never patches an existing snapshot in place. The Codex registration check recognizes verified current snapshots. A stale snapshot can still deliver events while appearing unmatched.

## Remove hooks

```sh
node observer/setup.mjs --host claude --project "/work/fern" --uninstall
node observer/setup.mjs --host codex --user --uninstall
```

Review the removal and repeat with the printed `--apply` token. The user command removes the entire Garden Office registration for that host. To drop just one folder, reinstall with the remaining list. Uninstall leaves activity and pinned copies in place. Older sessions and other hosts may still use them. Only remove a snapshot after checking every reference and closing previous sessions. [Clear saved activity](CONNECT.md#disconnect-and-clear) separately.

### Merge safeguards

The installer edits recognized Garden Office handlers in the selected file only. It preserves unrelated settings and commands, formats JSON with two spaces and leaves an empty object if the last setting is removed. Close other settings editors before applying. It rechecks the file before replacement and refuses ambiguous edits, including duplicate entries, modified matchers, foreign checkout keys, linked files, malformed JSON and files over 256 KiB. Use [manual review](CONNECT.md#connect) if a custom layout cannot be merged safely.
