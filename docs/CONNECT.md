# Watch a local project

Garden Office is an optional viewer. Continue using Claude Code, Codex or Copilot where you already work. Each person sets up their own copy. You can also [invite a Claude Code session](INVITE.md) from a desk. The original host always handles approvals.

For a missing desk, [check local connections](DOCTOR.md) across selected projects. The command can compare project hook files to the expected configuration without running any hooks.

For Codex Desktop, the [optional chat directory](CODEX.md) can match local conversations to workers and [check hook registration and delivery](CODEX.md#check-a-connection) separately for each selected checkout. The steps below work independently.

## Watch Claude Code without hooks

Open a trusted project with the desktop app or `node server.mjs --project "/path/to/project"`. In **Local sessions → Office tools → Connect a host → Claude Code**, choose **Watch here**. With connected worktrees, first select the checkout to watch. **Switch here** replaces the previous selection.

![Claude Code reports one fictional session without installing a hook](screenshots/claude-watch.webp)

- Requires a native `claude` executable on your PATH with [agent view JSON support](https://code.claude.com/docs/en/agent-view#read-session-state-from-a-script). The local server runs `claude agents --json --cwd <checkout>` on request and roughly every 20 seconds. Browser tabs pause when hidden. An active desktop watch also checks for blocked sessions while hidden. It does not launch an agent, submit a prompt or change the host’s permissions.
- Up to 50 active interactive or background sessions with a valid session UUID can appear. An active session can be idle. A blocked worker may need a decision, a sign-in or a first prompt. Only an explicit permission prompt is labeled as an approval. Handle it in Claude Code.
- The CLI can return names, paths, process IDs and sessions in nested projects. The server checks exact working directories and returns a project-scoped opaque identity, session kind and coarse status. **Use session names on tags** can also display titles, which may contain private information. No listing is written to the activity log. Two conflicting reports of the same identity are omitted. Sessions without a listing disappear on refresh unless the hooks also have activity for them.
- Hooks remain useful for recent actions, helper relationships, history and [terminal shortcuts](RETURN.md). Matching signals share one desk. During a visit, active workers keep their look when a list changes order. Repeated checks of an idle session let its automatic desk go after two minutes. **Check hook delivery** tests the separate hook stream.
- Select **Watching Claude → Disconnect** to end the check. In a browser, leaving Local sessions or reloading stops the subscription. In the desktop app, **Resume for this project** restores a saved watch after verifying the folder. Use [Claude across folders](DESKTOP.md#watch-claude-across-folders) for an on-demand campus of exact working directories. Non-Git folders can be watched, with a simpler plan when no Git history is available. The public demo never runs a host command.

## Preview the hooks

For a reviewed merge or one install across selected projects, see [Install and remove optional hooks](HOOKS.md). Claude Code and Codex support a pinned capture copy that stays unchanged when you update this checkout. You can still use the manual previews below.

Use a trusted checkout and Node 20 or later. From the Garden Office directory, replace the example path with the project you want to watch. Run the command for each host you want to observe.

```sh
node observer/setup.mjs --project "/path/to/my-project" --host claude
node observer/setup.mjs --project "/path/to/my-project" --host codex
node observer/setup.mjs --project "/path/to/my-project" --host copilot
```

Each command prints JSON on standard output and instructions on standard error. It changes no files. Read the proposal and [capture script](../observer/capture.mjs) before installing. The commands refer to the **current local checkout** and Node executable. Review changes to that checkout before using updated hooks. Regenerate the proposal if you move the checkout, change Node installations or move the watched project.

Start a **fresh host session** after changing hooks. Open sessions can retain old commands. Garden Office cannot replay events or reload a host. Check [how each host picks up edits](HOOKS.md#when-hooks-take-effect), especially before removing old capture files.

## Optional Claude interruptions

Still seeing a waiting desk after Esc? Claude Code 2.1.335+ can report [Interrupt](https://code.claude.com/docs/en/hooks#interrupt). This hook ignores `async` and has a one-second timeout in the optional preview. Review the full replacement preview for each checkout.

```sh
node observer/setup.mjs --project "/path/to/my-project" --host claude --interrupt
node observer/doctor.mjs --project "/path/to/my-project" --host claude --check-files
```

Between those commands, replace only the Garden Office entries in `.claude/settings.local.json`. Avoid duplicates. The [doctor](DOCTOR.md) checks the file. Review registration separately in Claude Code. To opt out, remove the Garden Office Interrupt entry and restore the ordinary preview.

Only marked parent hooks keep a private fingerprint of the [prompt ID](https://code.claude.com/docs/en/hooks#common-input-fields) for the normal log lifetime. A matching interrupt clears that turn’s waiting cue and shows **Turn interrupted**. Missing or mismatched IDs leave the cue alone. This records no decision or successful outcome. Exiting Claude or sending queued messages with Ctrl+Enter can skip the interrupt hook.

## Claude model changes

Claude Code can report the session model at startup and on [PostModelSwitch](https://code.claude.com/docs/en/hooks#postmodelswitch). On a compatible version, merge just the missing `PostModelSwitch` entry from the preview to follow changes such as `/model`. Garden Office returns no text to Claude. The badge reflects the session model, so a temporary fallback for one turn may differ.

Only recognized Claude model IDs from `to_model` appear on switches. An unfamiliar replacement clears the badge. The observer discards requested aliases, prices and token counts. Changes use the same rotating local files as other hooks. A switch alone cannot start a worker, update their last activity or dismiss a request. The watcher without hooks does not supply model changes.

## Claude teammates

Claude Code v2.1.290 and later can supply a stable `agent_id` on [task hooks](https://code.claude.com/docs/en/hooks#taskcompleted-input) and [TeammateIdle](https://code.claude.com/docs/en/hooks#teammateidle-input). Preview the configuration in each participating checkout. Merge only missing entries for `TaskCreated`, `TaskCompleted` and `TeammateIdle`. Leave your Claude team and permission settings as they are.

- A named teammate with a verified ID appears under **Teammate**. The name in the office comes from your local cast. Open their profile to visit the lead, or expand the lead’s teammate list to find a waiting teammate first. Until the host identifies a teammate, the office counts it with the lead’s subagents.
- **Creating a task** and **Closing a task** show attempts. A task hook cannot resolve an approval, end the worker’s session or prove a task succeeded. An idle teammate can return. Only an observed teammate start or stop can illustrate a host handoff. Subagents appear as a count on their lead.
- If Claude provides only a name, the task or idle signal is skipped. Separate terminals may report separate sessions. The viewer never infers a relationship from similar names or a shared checkout.

## Copilot CLI preview

In the 3D viewer, choose **Office tools → Connect a host → Copilot**. Review the generated command entries and the [event adapter](../observer/copilot.mjs). This is an optional local setup. Do not commit these entries, install them globally or use them in a cloud job. For a Git repository, add `/.github/hooks/garden-office.json` to your local Git exclude file before saving. Check `git check-ignore .github/hooks/garden-office.json`. If your organization manages hooks, follow its instructions.

The preview reports session start and end, tool completion or failure, end of turn, and explicit permission or input notifications. It skips permission decisions, pre-tool hooks and prompt submission. The capture command emits no output. Some Copilot hooks wait for command completion and may add latency. The hook receives the host payload locally and discards prompts, results and message text. A missing model stays unknown. A supported tool or notification with an explicit child ID can reveal a helper. A [subagentStop](https://docs.github.com/en/copilot/reference/hooks-reference#subagentstop--subagentstop) event can also show a short visit in History, even if the helper finished between polls. The viewer skips name-only starts and nested relationships that it cannot verify. Copilot’s built-in general-purpose agent can omit lifecycle events.

A synthetic delivery test runs every generated command. Actual delivery depends on the installed client and policy. After a normal session begins, confirm a fresh signal in **Check delivery**. A configuration preview alone does not confirm installation. Keep approvals, replies and all permission settings in Copilot.

### Copilot in desktop VS Code

[VS Code's Copilot session target](https://code.visualstudio.com/docs/agent-customization/hooks#choose-the-hook-implementation-for-your-session) shares its hook format with Copilot CLI. The office uses the same **Copilot** badge for both. The hook does not establish which client sent a signal.

1. Use a trusted local checkout where your organization permits repository hooks. Select **Copilot** in the session target picker. Claude, Codex and the older Local target have different hook behavior. Skip remote, container and cloud sessions.
2. Open **Agent Customizations → Hooks**. Look for existing entries first. If you already use the CLI preview in that checkout, review that same file. Install each entry only once. The [optional desktop launcher](VSCODE.md) is independent.
3. Check support for direct `exec` and `args`. [VS Code documents this form](https://code.visualstudio.com/docs/agent-customization/hooks), while [GitHub's command-hook table](https://docs.github.com/en/copilot/reference/hooks-reference#command-hooks) labels it CLI-only. Treat editor support as version-dependent. Leave the event names in camelCase to keep the expected payload shape.
4. Open **Check delivery** and try one client at a time with other Copilot sessions in this checkout quiet. A fresh event verifies delivery for the host and checkout. If your client rejects the format, skip this integration. Keep trust, sandbox and organizational controls in place.

### When Claude and Copilot share a checkout

Copilot can [read several hook sources](https://docs.github.com/en/copilot/reference/hooks-reference), including repository `.claude/settings.local.json`. Check for duplicate commands. A discovered Claude entry does not establish that your Copilot version can run it.

The Claude capture command drops a mismatched [Claude session marker](https://code.claude.com/docs/en/env-vars) and ignores Copilot's camelCase `sessionId`. Without a marker it skips the [ISO-timestamped PascalCase payload](https://docs.github.com/en/copilot/reference/hooks-reference#hook-event-input-payloads) used by Copilot. Older [Claude inputs](https://code.claude.com/docs/en/hooks#common-input-fields) can still work without that marker. These checks reduce accidental double counting. They cannot authenticate a hook sender. If delivery is inconsistent, check the selected harness and installed entries or use [Claude watch](#watch-claude-code-without-hooks).

## Connect

1. Choose the **watched project's** settings file below. Keep any existing configuration. If creating an empty file, paste the entire JSON object. If the file already has a `hooks` object, append the proposed entries to each event's array. Never create a second `hooks` key. Install each entry once.
2. Keep these machine-specific paths out of commits. Follow the host's ordinary trust and hook review procedure. If your organization disallows custom hooks, stay in the example view.
3. Open the same project folder in the viewer. Start a new session in your normal host and ask a routine question about the project. Look for the session to appear, then become idle when the turn ends. Check questions and approval requests in the host itself.

| Host | Local project file | Support to check |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/hooks) | `.claude/settings.local.json` | Requires background command hooks and exec-form `args`. Keep the executable and arguments together. Check installed hooks in `/hooks`. |
| [Copilot](https://docs.github.com/en/copilot/reference/hooks-reference) · Preview | `.github/hooks/garden-office.json` | Local CLI or [compatible VS Code versions](#copilot-in-desktop-vs-code). Requires version 1 configuration and direct `exec` with `args`. Exclude this machine-specific file from Git before creating it. |
| [Codex](https://developers.openai.com/codex/hooks/) | `.codex/hooks.json` | Requires local, trusted project hooks and `async` support. Review in `/hooks` or desktop Settings → Hooks. The proposed shell command targets a POSIX shell or Windows cmd. Check compatibility if your client uses a different shell. |

The viewer only needs Node to capture events. If the desktop preview cannot locate Node through npm, use the commands above. Leave the host's permissions and sandbox unchanged. The default preview skips Claude’s [optional Interrupt hook](#optional-claude-interruptions) and Codex’s synchronous session-end event. Claude’s optional background SessionEnd can be cancelled during teardown. The viewer also releases inactive desks.

## One office for linked Git worktrees

The 3D studio starts with the folder you opened. To see workers from other checkouts of the same repository together, use a recent Git installation and open the root of a working tree. A project opened at a subdirectory stays scoped to that subdirectory.

1. Choose **Local sessions → Office tools → Connect a host → Worktrees & tickets**. The picker asks local Git for linked worktrees and shows the folder names. Select the checkouts you want to include, up to 49 in addition to the current one. Save the connections.
2. For a [user install](HOOKS.md#selected-projects-for-one-user), include each worktree root in the allowlist. For project hooks, select the checkout and host in **Connect a host**. Follow the [connection steps](#connect) for each checkout that still needs hooks. An existing standalone connection works here too. Install each entry once.
3. Run your workers normally. Each session gets a character. Several workers may share a worktree. Use a different [seat number](#optional-numbered-seats) for each simultaneous session if you want predictable placement. [Terminal selection](RETURN.md) follows the session's own launch binding.

**Ticket keys** are optional and off by default. Enable **Show ticket keys** to look for a single uppercase key in each selected branch, including the current checkout. For example, a branch called `fix/GARDEN-12-path` contributes only `GARDEN-12`. The match requires 1–12 uppercase letters, a hyphen and 1–9 digits bounded by non-alphanumeric characters or the ends of the branch name. Detached HEAD, multiple distinct keys or an unavailable source yield no ticket. After a branch switch, wait for fresh activity. Items older than the modification time of Git's HEAD file stay in history without inheriting the new key. This is a local hint about the checkout, never a tracker lookup or proof of assignment.

**Visibility and removal.** Selecting a checkout includes its retained activity and [voluntary desk notes](STATUS.md) in this office. Notes still belong to separate boards. Post and clear operations apply to the current folder only. To clear a linked folder, open it directly or run the [clear command](#disconnect-and-clear) for that path. The studio keeps a combined view of up to 600 events and 120 notes from the last 12 hours. Team suggestions and optional trend collection remain local to the opened folder.

The picker saves opaque checkout identifiers and the ticket preference under `~/.garden-office/worktrees/` or the configured Garden Office home. Branch names, worktree paths and ticket keys stay out of the saved selection and observer log. The activity view uses numbered labels for linked worktrees. Uncheck and save to review the chats and work that would be left behind. Choose **Disconnect and save** to close the affected office conversations, even if a checkout has moved or vanished. Its own hooks and local history remain in place. Remove the original hooks to stop collection there.

### On-demand checkout changes

The [Changes card](GUIDE.md#compare-checkouts) requires an explicit project at a trusted Git checkout root. The viewer runs local [Git status](https://git-scm.com/docs/git-status) only on request, with optional index writes and filesystem monitoring disabled for the command. Use trusted repositories and Git configurations, since Git can run configured clean filters when checking files. The Changes card does not request a diff, stage files or fetch missing objects. [Desk review](DELIVERY.md) can separately display a tracked patch on request.

- A snapshot covers the entire checkout. Untracked files count individually. Ignored files and submodule contents are excluded. Rename detection is off, so a move can contribute an old and a new path.
- **Compare** reads the two selected checkouts. It counts exact relative path matches among changed tracked files, including staged additions, deletions and unmerged entries. Untracked files stay out of the comparison. Committed differences between branches are outside this view.
- Git returns pathnames to the local server. The server discards them after computing counts. Only numbers and a timestamp reach the browser. No result is stored in the journal, preferences or activity feed.
- A failed, oversized or timed-out scan reports an unavailable snapshot. A comparison is a pair of observations. Changes during the scan can affect the result. Refresh after large edits complete.

## What you can see

- Events can start partway through an existing conversation. A child gets a separate identity when the host includes its agent ID. Some clients omit child IDs or model names. An unknown model remains undisclosed.
- A user prompt or model request can indicate work in progress. Named tools can indicate reading, editing, planning or an integration. Generic shell tools stay generic. A tool call alone never proves success.
- Claude Code and Codex can report permission requests. Copilot CLI can report permission prompts through notifications. Claude can also report notifications, including questions from integrations. Treat these as cues to **check the host**. Notifications can be late. Requests can already have been resolved by another hook. No decision is returned. A stop ends a turn, which may leave the session open.
- Host versions, managed policies and client surfaces differ. Events can be missing, reordered or delayed. Background processes may be cancelled when a session exits. The viewer cannot reconstruct missed events.

For a direct route back to a conversation, see [optional Windows Terminal or tmux selection](RETURN.md). With this launch option the observer adds a private window or pane fingerprint to parent events only. It stays out of the browser's event feed. Otherwise, return to the session in your original terminal or app.

For context remaining and the shared five-hour usage window in Claude Code, see [optional status-line readings](USAGE.md). This requires a separate opt-in. The activity hooks do not capture usage data.

## What stays local

The host sends a JSON payload to a background Node process. It can contain sensitive data. The process retains only a timestamp, opaque event and session IDs, optional opaque child relationship, host, an optional seat number, a recognized model slug and an activity category. A waiting event can include a permission or question label. Claude activity can include a teammate flag and an action label for a task. Names, task IDs and task descriptions stay out of the log. It ignores command text, tool inputs, results, permission settings, prompts, responses and transcript paths. It never opens transcript files. Each invocation has a bounded lifetime and skips malformed input, payloads over 1 MiB and working directories outside the selected project. Ordinary subdirectories count toward the selected project. A nested Git checkout, submodule or linked worktree has its own boundary at `.git`. Use its own preview to connect it.

The observer makes no network requests and produces no model context. Local activity continues to accumulate while the viewer is closed if the hooks remain installed. The viewer reads up to 600 recent events from a 12-hour window. Files live under `~/.garden-office/events/<project fingerprint>/` with at most 14 completed segments plus an active segment. Old hourly segments are pruned on later access to that project. If you stop using a project, clear its history explicitly. If set, `GARDEN_OFFICE_HOME` must refer to the same private absolute folder in the host and viewer environments.

## Disconnect and clear

For a reviewed Claude Code or Codex removal, [preview an uninstall](HOOKS.md#remove-hooks). Removing hooks and clearing saved activity are separate choices.

Remove only your Garden Office hook entries containing `observer/capture.mjs` or its Windows path equivalent from each host file you changed. Leave the other settings alone, reload the host, and verify the entries are gone before moving or deleting the checkout.

```sh
node observer/setup.mjs --project "/path/to/my-project" --clear
```

This clears the selected project's local observer logs for all hosts, [voluntary local updates](STATUS.md) and [usage samples](USAGE.md). It also removes saved review markers and erases and disables optional daily trends. It leaves host conversations and configuration alone. If hooks remain installed, new activity will be captured again.

## Verify in isolation

Run `node --test test/observer.test.mjs` for synthetic hook invocations, project scoping, private field filtering and cache checks. Run `node --test test/host-continuity.test.mjs` to exercise three hosts sharing one session ID across isolated checkouts, including a waiting teammate and a completed Copilot helper. These tests involve no live agent, authentication or approval.

To check an installed native CLI, run the corresponding command from the Garden Office checkout. These optional checks launch the executable on your PATH with a temporary project, separate settings directories and no inherited API tokens. The checks request no model turn, change no trust decisions and remove their temporary files afterward. Machine-wide host policies can still apply.

```sh
node observer/check-host.mjs claude
node observer/check-host.mjs codex
```

- Claude Code uses [`--init-only`](https://code.claude.com/docs/en/cli-reference) to deliver a real `SessionStart` event. Version 2.1.346 delivered seat 7 in this check and omitted the model name.
- Codex uses the [app server](https://developers.openai.com/codex/app-server/) to inspect `hooks/list` in a temporary `CODEX_HOME`. Version 0.177.1 found all ten background hooks pending review. This checks registration only. Codex skips untrusted project settings and requires [review of each new or changed hook](https://developers.openai.com/codex/hooks/) before execution.

For a new client version, verify a routine read, a benign permission prompt under your normal settings when applicable, a cancelled request, an ordinary stop and removal in a disposable project. If behavior changes, disconnect the observer and report the host version and event type without posting actual payloads.

## Optional numbered seats

In **Team planner** you can preview a team and save the assignments. To reuse a character across sessions, set an integer from 1 through 50 in the appropriate terminal before launching the host. Use a different number for each tab. If the host passes that environment variable to its background hooks, a number appears beside the local session. Pick the character to change their display name, role, preferred room and appearance. Those choices follow the seat. A session without a number has its own character. Simultaneous sessions with the same number are still separate sessions and can have the same name.

On macOS or Linux, run either command in a separate terminal.

```sh
GARDEN_SEAT=1 claude
GARDEN_SEAT=2 codex
```

In PowerShell, set the variable in the current tab, then start the host as usual.

```powershell
$env:GARDEN_SEAT = "1"
claude
```

To stop assigning that number, close the tab or run `Remove-Item Env:GARDEN_SEAT` in PowerShell. The number is visible to child processes, so never put sensitive data there. The observer accepts only numbers 1 through 50. The role and appearance stay local. The host receives no extra prompt, permissions, instructions or voice from Garden Office. Subagents get their own identities.
