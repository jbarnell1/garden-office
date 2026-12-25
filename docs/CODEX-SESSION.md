# Codex conversations

Open a trusted local project, choose Codex in the conversation launcher and review the project folder, model and executable before continuing. Each desk starts a separate [Codex app-server](https://developers.openai.com/codex/app-server/) over private pipes. A turn can use your plan, send content to your configured provider, run tools, edit files and trigger your existing hooks.

## Connect an account

Already use Codex on this computer? Start with that setup. Garden Office leaves [Codex authentication](https://developers.openai.com/codex/auth/), provider, model defaults, sandbox and approval rules in place. An explicit model choice applies to the conversation.

To sign in from the [desktop app](DESKTOP.md), close any open office conversations, then choose **File → Sign in to Codex…**. Press **Alt** on Windows if the menu bar is hidden. Confirm the trusted program and finish in your browser. This can change the account used by other Codex clients. Follow your organization's sign-in requirements.

Codex handles the browser callback, stores the account and refreshes credentials. Garden Office checks the HTTPS authorization destination and local callback, then waits for Codex to confirm the same login attempt. The renderer receives only a success flag. No API keys, codes, tokens or passwords belong in the conversation panel. To stop waiting, use **File → Cancel Codex sign-in**. Switching projects, reloading, quitting or a five-minute timeout also cancels a pending attempt. This does not undo an already completed sign-in.

Use a trusted native CLI named `codex.exe` on Windows or `codex` on macOS and Linux. Discovery checks the CLI selected for the optional reader, or looks for a native install on PATH, the standard Mac app location and supported npm platform binaries. It skips shell wrappers, relative locations and programs in the active project or its connected checkouts. File identity checks cannot verify a publisher. A changed installation needs a fresh confirmation.

## Work at the desk

- **Send** submits the message and the attachments you selected. Text files travel in the message and images as data URLs. Codex can keep its own thread history. Assistant text and short tool labels appear at the desk. The context estimate uses the latest reported token count and context window, when available.
- **Review** shows requests Codex sends for a decision. Existing [Codex policies](https://developers.openai.com/codex/permissions/) can already allow, deny or review actions. Read the command, destination or file diff before deciding. One network approval may cover queued connections to the same destination. Explicit permission grants last for the current turn. Garden Office never chooses a session grant or adds a rule.
- **Answer** presents supported questions in sequence. Decline any step to skip the set. The host controls availability. Secret questions, incomplete or oversized approvals, broader file grants and unsupported tool prompts are declined.
- **Interrupt** asks Codex to stop this turn. Wait for the next ready state before sending another. Closing the conversation ends its local connection. Neither action reverses completed work.
- **Connector tools and questions.** Codex asks before some connector tools run. The desk shows the connector, the tool and its inputs, and offers one use at a time. It never accepts Codex’s offer to remember the choice. A connector’s own form or web page is answered the same way as in [Claude Code](CLAUDE-SESSION.md#what-reaches-the-desk). Until December 25, 2026 the office declined all of these without asking. This follows Codex’s published protocol and is tested with simulated messages only.
- **Resume** uses the saved native thread ID and checks the checkout again. Keep the thread idle in other clients. Another process may be working on it even if this connection reports it as inactive. On supported hosts, Garden Office shows short excerpts from up to three recent completed turns. It skips tool output, reasoning, images and the attached-file appendix. Forgetting a shortcut leaves Codex's own history intact.

The [metadata reader](CODEX.md) is optional. Observing or returning to a conversation started elsewhere does not grant permission to send a message.

## Check compatibility

Run `node --test test/conversation-codex.test.mjs test/desktop-codex-login.test.mjs` for isolated protocol and browser-handoff tests. These simulate the provider, browser and native prompts.

For an optional check against a trusted installed Codex, run `node scripts/check-codex-session.mjs "/absolute/path/to/codex"`. It creates a temporary workspace, blank profile and loopback [model provider](https://developers.openai.com/codex/config-advanced/). The sample provider never forwards requests. The fixture sets a stricter prompt rule for a literal `echo GARDEN_CODEX_SAMPLE`, denies it once and approves it once after matching the folder, command and non-login shell. It also exercises a sample image, streaming, interruption, follow-up and native resume.

The Windows check passed against Codex 0.177.1. That version reported context usage and recent messages and declined the sample interactive question in Default mode. Grouped questions and sign-in use simulated tests. No paid turn or live account sign-in is part of the check.
