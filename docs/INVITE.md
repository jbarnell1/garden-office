# Invite a Claude background worker

For a streaming chat with in-office decisions, open a [new conversation](CONVERSATIONS.md). This page covers the separate background session controls.

Use the 3D studio with a trusted local project and a native Claude Code installation. **Invitations start off.** Watching sessions, installing hooks and inviting someone are independent choices. The public demo, standalone story sites and fictional walkthroughs have no live controls.

## Start

1. Open the project in the desktop app or run `node server.mjs --project "/path/to/project"`. Select **Local sessions**.
2. Click an empty desk or choose **+** in the office. Select **Claude Code → Claude in background**. Enable invitations for this project. You can also do this in **Connect a host → Claude Code**.
3. Choose the current folder or a connected checkout. In a Git project you can ask Claude to create a worktree. Pick an optional session name, write one short line and choose whether to include the visible role sentence. Read the exact arguments in the preview before confirming. A displayed argument array is for inspection, not for pasting into a shell.
4. Keep Claude Code available. This can start paid work, use tools and make changes under your existing host policy. Background mode can isolate changes in its own worktree. Check the actual branch in Claude before reviewing or publishing.

The local viewer requires a supported native Claude Code 2.1.346+ executable on PATH with [background session support](https://code.claude.com/docs/en/agent-view). Commands are passed as individual arguments, including `--` before a prompt. Garden Office never supplies a permission override. Check which CLI is displayed. Use a project you trust and a private account.

## Continue

Select an invited character or choose **Continue here** on an existing background worker. Enter up to 2,000 characters in **Say something**. Review the message, then choose **Send message**. To send subsequent lines with one Enter or click, select the option on the preview for this visit. It applies to the same executable, session and argument pattern. Closing the profile or losing the project connection resets it. Closing a caption only hides that caption. If the server disconnects, unsent drafts and open reviews are discarded. Check the host for anything already submitted. A slash command, shell shorthand or control character is refused. Leave host commands and approvals in the host.

- If the agent is working, a confirmed request can wait up to two minutes for idle. Keep the request open. Closing it cancels a pending wait. It cannot undo an already dispatched command. If the status is uncertain, check Claude before trying again. The office does not retry a turn.
- **Latest output** is an explicit read of recent terminal lines from `claude logs`. It may contain tool output or sensitive text. A caption shows the end of the output as plain text. **Open in terminal** reveals the `claude attach` command for the full session. A waiting permission or question requires Claude Code.
- The planning board can request a short progress report from an invited lead. The command preview shows the fixed question. A walk to the board illustrates a request, not completion.
- **Send home** previews a stop request. Confirm to stop that session in Claude Code. Stopping does not delete worktrees or roll back edits.
- **Connect a host → Claude Code → Turn off** cancels pending submissions and forgets control of all sessions for this project. Closing the local server also forgets ownership. Agents can keep running in Claude Code. Stop them individually first if you want them to finish.

**Continue here** can connect a worker started elsewhere after Claude verifies a unique background identity in this checkout. Invitations can stay off. **Disconnect** drops the connection and queued messages while leaving Claude running. **Stop session** requests a stop after review. To move an interactive chat, follow [the resume steps](CONVERSATIONS.md#continue-here). The Codex directory is read-only. The [Codex app-server protocol](https://developers.openai.com/codex/app-server/) includes turn submission and requests that the client handle approvals. The current reader does not take ownership of an interactive client’s approvals.

## What stays private

The viewer uses a private loopback address. Keep it private even on a shared screen. Only explicitly opened projects can enable this control. The server verifies a new background identity against the checkout and a fresh session listing. It rejects unverified changes, conflicting identities and copied sessions. Ownership belongs to that server lifetime. A separate checkout or a future launch does not inherit control.

Garden Office keeps drafts, confirmations, pending text and output in memory. Message text and output do not go into desk notes, hook records, preferences, postcards or replay builds. The CLI receives command arguments visible to the OS. Claude Code can retain prompts, answers, tool activity and history, and can contact its provider. A separate voluntary **Desk note** is stored locally in plaintext. See [data flow](DATA-FLOW.md).

## Verify without an account

Run `node --test test/drive.test.mjs test/drive-client.test.mjs` for the owner, queue and roster checks. With Playwright and Chromium installed, run `node scripts/check-invitations.mjs`. It intercepts the control route and supplies a simulated host to the actual controller. No real Claude turn is needed. The browser check covers a dropped connection on a phone and laptop. Treat live operation as experimental until validated with your installed version and organization’s policies.

## First live check

Use an approved, disposable folder with no sensitive data. A real turn may incur usage charges. Start with one invitation and a short request such as “Reply with the word fern. Do not use tools or edit files.”

1. In Claude Code, verify the folder and background session. In the office, choose **Latest output** after it finishes. Compare the caption with the host’s output.
2. Send one follow-up asking for the same word in uppercase. Verify that Claude continued the same session exactly once. If Claude reports a copy, a missing session or an unexpected approval, pause and check the host before submitting anything else.
3. Confirm that any session started separately in a terminal has no office message or stop control. **Send home** the invited worker, verify the result in Claude Code and turn off invitations.

For a compatibility report, record the OS, CLI version, step and observed status. Leave out command previews, folder names, session identifiers and terminal text.
