# Claude Code conversations

Open a local checkout you trust, select Claude Code and review the folder and executable before confirming. Garden Office starts one unmodified Claude Code process per conversation. The native 2.x CLI must be on PATH and at least 2.1.346. The default model follows the CLI. A model choice applies to this session.

Have [authentication](https://code.claude.com/docs/en/authentication) configured first. Use your organization's approved provider or API credentials. Garden Office has no embedded account login and doesn't ask for keys, tokens or login codes. Follow [Anthropic's guidance](https://code.claude.com/docs/en/legal-and-compliance) for provisioning access.

## The same Claude Code as your terminal

A desk runs your installed Claude Code with your sign-in, settings, skills, plugins, hooks and connectors. The office adds no limits of its own to what an agent can read or use, and your permission rules still apply. It starts in Claude Code’s auto mode unless you [choose another](CONVERSATIONS.md#change-settings-and-read-replies). Until December 25, 2026 it passed a setting that hid some commands and agents. That setting now stays with quick lookups and the sealed text-only experiments.

Two things still need a terminal: commands that draw their own screens, and the one command that moves a [cloud session](GUIDE.md#work-in-the-cloud) to this computer. Chats on the claude.ai and ChatGPT websites are separate from Claude Code and Codex sessions.

## What reaches the desk

- **Send** submits text and selected files to Claude Code. Native tools, hooks, transcripts, provider traffic and charges can apply. Print mode skips the interactive workspace trust dialog, so check the project before opening it.
- **Review** shows requests the [host routes for a decision](https://code.claude.com/docs/en/agent-sdk/user-input). Existing policy can already allow or deny actions. Review the full tool input before allowing it once. Garden Office never saves a permission rule. It declines oversized prompts and unsupported requests. The adapter stops if the CLI reports bypass mode.
- **Answer** handles supported `AskUserQuestion` requests one question at a time. Declining any step declines the set. Available tools depend on the CLI and its configuration.
- **A connector’s question** names the connector at the top, because the answer goes there and not to Claude. Forms come one field at a time and each answer is checked before it is sent. Optional fields can be skipped. When a connector needs you on a web page, check the address, open it, then choose **Continue**. A question that can’t be shown in full is declined, and the conversation says so.
- **Interrupt** asks Claude Code to stop the current turn. Wait for the desk to be ready before sending another. Ending the conversation closes its process. Neither action undoes effects that have already happened.
- **A failed turn** says what to check: your sign-in, your plan and billing, the model, or Claude’s service. The office uses its own words. Claude Code’s message can contain account details and links, so run `claude` in a terminal to read it.
- **Resume** uses the optional local Recent entry for the same checkout and [Claude Code's own history](https://code.claude.com/docs/en/agent-sdk/sessions). Garden Office keeps the conversation view in memory and doesn't import old transcripts. Forgetting a shortcut leaves the CLI history intact.

Claude Code 2.1.346 rejects missing sessions before the first message. A successful handshake has no session ID. On resume, the office checks the first native session ID and directory after submission, before showing replies or requesting approval. It never retries a failed resume as a new conversation.

The [context reading](https://code.claude.com/docs/en/statusline#context-window-fields) uses the latest completed main request’s input tokens, including cache reads and writes, divided by the full context window reported for that model. Missing or ambiguous counts leave the reading blank. Claude Code may compact before the window fills.

The adapter uses [stream JSON](https://code.claude.com/docs/en/cli-reference) over pipes. Only final-facing assistant text and tool names enter the reply stream. Tool inputs shown for review can contain sensitive information. The [control messages](https://github.com/anthropics/claude-agent-sdk-python/blob/main/src/claude_agent_sdk/_internal/query.py) are version-sensitive. Unknown controls, deferred tool resumes and mismatched session identities cannot grant access.

## Check compatibility

Run `node --test test/conversation-claude.test.mjs` for a simulated subprocess, including questions and withdrawn approvals. Optionally run `node scripts/check-claude-session.mjs` with the native CLI installed. It uses a temporary workspace and blank profile, a dummy API key, `--bare`, and a loopback Messages fixture that never forwards requests. It checks a missing session, streaming, context counts, a denied edit, a one-time sample file read, interruption, a follow-up and native resume. The isolated CLI did not offer `AskUserQuestion` in bare mode. This check does not validate a paid provider, account login, managed settings or real project hooks.

**Connector questions, December 25, 2026.** `node scripts/check-connector.mjs` runs the installed Claude Code 2.1.346 with a made-up connector and a made-up model on the same computer. Someone answers in the browser and the check compares what the connector received. It has not been tried with a real service’s connector.

**Cloud sessions, December 25, 2026.** `node scripts/check-cloud.mjs --live` asks the installed Claude Code to message a made-up session, which it correctly can’t find. No message has reached a real cloud session. The same program also looked up a made-up session when `--teleport` was used the way a desk talks to it, but that isn’t documented, so the office shows the terminal command instead of running it.

**Desktop trial, December 25, 2026.** The real desktop app on Windows ran the real Claude Code 2.1.346 in a throwaway project with pinned hooks. A made-up model on the same computer supplied the replies. It covered the first visit, a declined edit, an allowed edit, a restart, native resume, background sessions, two helpers and a request left waiting for over five minutes. Separately, two messages went to the real service from an ordinary sign-in. Both were refused because the account’s plan was unavailable, so **no reply from a real Claude model has been checked in this trial**.
