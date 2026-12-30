# Milestone 30 · Bring your work home

**Desktop preview.** The [product plan](../PLAN.md#30-bring-your-work-home) sets the scope. This is the implementation brief. The [workspace](WORKSPACES.md), [conversation](CONVERSATIONS.md) and [return](RETURN.md) guides describe what works today.

## Preview status

| Area | Available now | Remaining checks and limits |
| --- | --- | --- |
| 30.1 | Launch and in-office review, evidence from connected offices, roles, name changes, HQ shortcuts, per-row revalidation and undo | Existing provider-specific import screens handle extra history and new links. The directory stores references and leaves the original writer in place. Optional model help is limited to one reviewed Claude Code turn. |
| 30.2 | Local terminal drawer with native confirmation, tabs, split panes, search, keyboard controls, resize and bounded reconnect | Windows shell and Electron smoke tested. Mac shell, accessibility, keyboard layouts and heavier workloads need acceptance. |
| 30.3 | A hook can link an agent to a live Garden Office pane. Selected lines become a reviewed unsent draft. Existing external return and resume paths remain separate. | Tested with fixture events and the scripted demo. A live provider handoff remains to be exercised. |
| 30.4 | Per-person and scoped folder choices, a quiet arrival indicator, pause, forget and undo | Matching is limited to existing activity grants. Verify long-running arrival patterns with real projects. |

Run `node --test test/home.test.mjs` for local hook, directory, retry, approval and pane checks. After desktop setup run `node scripts/check-terminal.mjs` and `node scripts/check-desktop.mjs --terminal`. With Playwright installed, run `node scripts/check-home.mjs` or add `--channel msedge`. The [public rehearsal](https://jbarnell1.github.io/garden-office/#home) uses invented names and scripted output. The full acceptance brief follows.

## A morning worth building

You open Garden Office with six conversations already underway. **Bring in my work** sits next to the recent offices. Skip it and the office opens exactly as before. Choose it and Maya offers a short account of what she can see.

> I found six conversations. I’d put the three builders, Orca Cleaning and your reviewer in Concierge. The design conversation looks like Garden Office. Two other windows have no project I can verify.

**Looks good** · **Let’s adjust** · **See what I found**

> Keep the reviewer handy at HQ. Worker Three handles deployments. Leave my other terminals alone.

Maya updates the same proposal. The reviewer gets a shortcut at HQ. Their thread, worktree and permissions stay in Concierge. A deployment label gives Worker Three no new access. Approve, and the existing people settle into place. A brief receipt offers **Undo**. No provider receives a task.

Later you select Worker Two, open a shell in the frontend checkout and run a familiar CLI. Highlight three lines, choose **Ask Worker Two**, trim the draft and send it. Hide the drawer. You're back in the room with the same person and the command still running. A new session in a known folder appears quietly at Reception.

## 30.1 · Let Maya organize existing work

### First implementation slice

Start with a fictional front door, two named offices and a pure grouping function. Deliver the complete preview, correction, confirmation and undo loop against an in-memory store. Include a duplicate, an unknown window and a folder that changes during review. Prove that skipping the offer, previewing or dismissing it starts no provider, scans no new folder and changes no desk. Next wire the same review to existing local evidence, then approved provider listings, durable changes and optional model help. Finish this path before introducing shell access.

### One entrance, several ways back

- Extend [Bring in your work](WORKSPACES.md#bring-in-work-youve-already-started). On launch use **Bring in my work**. Inside, use the same action at Maya's desk, in Conversations and through command search. Retain **Choose folders myself** for manual import and partial results. No compulsory onboarding.
- The first look uses evidence the app already has permission to read on this device. Surface supported open terminals, agents the office observes, and its own live desks first. Keep **Recent** separate and collapsed. Show the last check and coverage, including skipped sources. An empty result offers **Connect a host**, **Add folders** and **Use a VS Code workspace**.
- For additional checks, show the folders and program involved. Preserve existing **Trust and list** where a provider must run. Ask independently before enabling a new source. Give each check a deadline and cancellation. Return partial results without making a slow or unavailable host block launch. Refresh when requested. Never mistake a failed list for a closed agent.
- Show one proposed building per group, with the person, provider, folder or worktree and current action available on expansion. Use a plain reason such as “Same checkout as your saved desk”. Show uncertain work last. Ask one useful question at a time. Support keyboard review, direct reassignment, exclude, rename, combine or split a proposed group and ordinary language corrections. Leave unresolved entries out of **Looks good**.
- Animate only confirmed changes. Preserve occupied seats and use the existing layout and floor generator for new ones. Never move the camera away from an open conversation to welcome someone. Reduced motion places people directly. Announce the result once for screen readers.

### What can be found

| Evidence | What Maya may offer | What the app must verify |
| --- | --- | --- |
| Active Garden Office desk | Reuse or visit | Current project, checkout, provider and native conversation |
| Connected Claude Code watch or provider hook | Show the person, current status and host route if known | Fresh session identity, parent relationship and original folder |
| Claude Code local history | Save a verified link or propose resume when released | Exact checkout and matching top-level session |
| Codex or Copilot provider list | Link, or resume if supported and released | Trusted program, correct account context, native thread and physical checkout. Surface partial listings |
| Linked Windows Terminal window or tmux pane | Focus through the existing return adapter | Same launch and still-valid target. A window link cannot identify individual tabs |
| Other external shells, including Mac terminal apps | Offer only the capabilities of an enabled adapter, or manual linking | Explicitly available metadata and fresh identity. An ambiguous window gets no focus or write route |
| Integrated pane | Return to the same pane, optionally associate a verified agent | Owning desktop window, office, pane generation and a fresh provider signal |
| Helper or ordinary shell | Show a helper under its lead or a terminal under its folder | No separate worker from a subprocess, title or shell alone |

Build a small capability inventory per host and platform. Distinguish **seen now**, **recent**, **unverified** and **unavailable**. A user can have many agents in one terminal window or one agent observed by several sources. Count confirmed conversations separately from shell windows. Never claim every terminal was found. Don't enumerate unrelated process arguments, scrape windows or scrollback, read shell history or request broad OS accessibility access. When there is no supported route, explain how to link the folder, use the original host or start in an integrated pane next time.

### Group by evidence, then ask

Use one local rule engine for launch, refresh and future arrivals. Give each result a reason and allowed actions. Strongest evidence first.

1. Reconcile duplicates by verified provider identity, account scope where available, thread and physical checkout. Reuse the active writer or saved desk. Resolve parent and child signals before counting. Conflicting identities require review.
2. Apply a prior explicit correction for that exact conversation. Respect exclusions. Keep a current desk in place if a remembered preference conflicts with it.
3. Match an unambiguous approved checkout or worktree to a named office. Use linked folders and explicitly imported workspace membership. A shared folder or multiple valid offices requires a choice.
4. Suggest a possible group using approved Git relationships, user-provided roles or alias hints. Related worktrees can share a building while retaining different desks and working directories. A common parent, similar name, remote or branch alone cannot decide placement. Don't inspect sibling repositories by default.
5. Offer a new office, an existing office or **Leave out**. A repo can be useful context without needing a permanent worker. Never manufacture people to fill roles.

**Maya is the host.** Most placements cost no model turn. Offer **Ask Maya to sort these** when useful. Show the selected Claude Code, Codex or Copilot provider and what would be shared before a turn. Use an isolated intake request with tools disabled, no repository reads and no unrelated conversation history. If that cannot be guaranteed, stay local and offer manual adjustments. The result must work offline without an AI account.

Send short aliases and relationships by default. Never send private office names, absolute paths, raw IDs or terminal contents. Let the user review optional titles, roles or a deliberately selected excerpt and the exact destination. Treat these as data. A model may only propose assignments among supplied opaque candidates and destinations, suggest a label or ask a question. Reject unknown IDs, contradictory placements and executable instructions. Recheck locally. Model failure leaves the original proposal usable.

### The six-person fixture

Use invented repositories and sample identities in tests and public demos. Role hints in this example come from the person doing the review.

| Conversation | Verified working folder | Suggested home |
| --- | --- | --- |
| workerOne | backend worktree A | Concierge · builder |
| workerTwo | frontend | Concierge · builder |
| workerThree | deployment configuration | Concierge · builder |
| Orca Cleaning | backend worktree B | Concierge · coordinator |
| PR reviewer | backend main checkout | Concierge · reviewer, reachable from HQ on request |
| Side project | garden-office | Garden Office · collaborator |

Include a connected monitoring folder with no active worker. Simulate a hook and a provider listing for workerOne, a helper under Orca and two unrelated shell windows. The preview still shows six people. A second review creates nothing twice. Closing the source of one active link during review changes only that row to **Check again**.

### Apply a reviewed arrangement

Keep an expiring snapshot in the desktop service. The view receives opaque candidate and destination IDs, display labels, reasons and available actions. On confirmation send a revision, request ID and reviewed placements. Revalidate actual identities, access, user edits, current ownership, capacity and provider state. Never trust a path supplied by a renderer or a model.

- Confirm the arrangement once. Reuse existing limits for named offices, folders and Recent links. Show any overflow before applying. A new folder link, Git access, activity observation, provider launch and native resume each retain their own existing permission checks. Declining one leaves the other approved rows intact.
- Commit through the current office, workspace and Recent stores. Serialize conflicting edits. Keep a minimal local operation record with before/after references, deduplicate retries, and return per-row outcomes. After interruption reconcile what was saved and offer to finish only unresolved changes. Never evict another desk to make space.
- **Undo** reverts this review's still-unchanged placements, labels, shortcuts and remembered preferences. Preserve later edits, new work, original conversations and files. Explain conflicts. Undo never starts, interrupts or closes a provider. A link, a visible visitor and an active conversation are different things.
- External active sessions remain observed or linked. Offer **Continue here** only through a verified provider transfer or the existing close-elsewhere and resume flow. Check again and acquire the existing writer lease before enabling input. If ownership is uncertain, return to the original host. Never infer release from silence.

## 30.2 · A terminal within reach

### The drawer

Offer one quiet terminal glyph in the desktop frame, a command search entry and a remappable shortcut. Try Control + backtick on Windows and Linux. Test Command + backtick against macOS window switching and use Control + backtick if it conflicts. Always display the actual binding. Support non-US keyboards. The shortcut shows or hides the drawer. It never creates a process or submits input.

- Make the same drawer available from the studio, a chat, a walk, building, campus and HQ. Keep a visible way back from document and connected windows using **Set aside**. Never overlay an approval, permission prompt, sign-in page or another app's window. Suspend movement and release pointer capture while typing. Restore the prior focus, camera, draft and scroll position when hidden.
- Slide up from the bottom to about a third of the window. Use the region's color, a lightly translucent surround and a high-contrast reading surface. Support drag and keyboard resize, expand, restore, reduced motion, larger text, screen readers and an opaque option. Reduce background rendering while expanded. At narrow widths use one pane at a time.
- Show tab names, office and starting folder, plus **New terminal** and a small menu for split, search, rename and close. Provide horizontal and vertical splits, keyboard pane switching, find, copy, paste, selection, Unicode, resizing, scrollback and alternate-screen programs. Use the shell's own history and completion. No second command log.
- Route input only to the focused pane. Preserve shell interrupts, Escape, Tab, control sequences and interactive prompts. Keep office shortcuts, chat submission, walking controls and dictation out of the terminal. Respect platform copy conventions. Preview multiline or control-bearing paste and never append an extra Return.
- For a new pane, suggest the selected desk's verified checkout, then the current project's main folder. Offer another reviewed folder. In HQ or campus without a clear project, ask which office. Show the path before starting. A new shell does not inherit a teammate's identity, provider credentials or permissions. Selecting another desk never changes directory in an existing shell.
- Keep tabs scoped to the office, with explicit switching to another office's panes. Never silently bind a terminal to a different desk. A title or working directory announced by a shell is display information only. Preserve the original verified launch folder separately.

### Process and privacy contract

Use [xterm.js](https://xtermjs.org/docs/guides/security/) for terminal display and evaluate [node-pty](https://github.com/microsoft/node-pty) behind a desktop-only adapter. Prove packaging on the pinned Electron build before committing to the native dependency. Follow [Electron's native module guidance](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules). If unavailable, leave conversations working and offer **Show original terminal** where verified.

**Starting a shell is a new capability.** A shell has the local user's normal authority and can leave its starting folder. It is not confined by agent permissions. Explain this on first use. Launch only after an explicit new terminal or split action. Use a reviewed local shell profile, normal developer PATH and a filtered environment. Exclude internal office secrets, debugging flags and provider adapter pipes. Check PATH behavior when installed from Finder or the Start menu. Never pass model text or a renderer-supplied command into startup.

| Event | Required outcome |
| --- | --- |
| Show or hide drawer | Restore current panes or an empty state. Keep jobs running while hidden |
| Create or split | Main process validates the requesting app surface, profile, checkout and user action. Allocate one independent PTY and a fresh generation |
| Switch view or office | Leave work running in its original context. Hide other offices' output. Require explicit navigation to return |
| Renderer refresh | Reattach only the verified owning window to a still-live pane. Show an output gap if needed. Never replay keystrokes |
| Process exits or crashes | Show exit status and retain the visible buffer until closed. Offer a new shell, never rerun the command |
| Close tab or quit | Distinguish hide from end. Warn once if a live job or uncertain state may be lost. Allow cancel. Shut down owned processes gracefully and leave external hosts alone |
| Full restart | Restore only opted-in layout and verified folder references. Show ended panes as closed. No automatic shell start, command replay or claim that an old job survived |

Keep PTYs in a desktop-owned broker, separate from model adapters and HTTP routes. Use an isolated terminal surface and narrow typed IPC for create, attach, input, resize, output, acknowledgment, exit and close. Verify sender, top-level frame, owner, office, pane and generation on every request. Revoke access on navigation or closure. Never grant this bridge to generated HTML, remote content, the public site or ordinary chat code.

Bound pane counts, byte queues, scrollback and resize rates in one tested contract. Batch output with flow control so a build log cannot freeze a conversation. Keep buffers in memory only and discard them on closure. Treat escape sequences, links and titles as untrusted. Disable automatic clipboard, file and link actions. No automated command injection, background agent typing, arbitrary shell RPC, broadcast input or capture of terminal streams for telemetry.

## 30.3 · Move between a person and their terminal

| From | Interaction | Result |
| --- | --- | --- |
| Integrated shell | Start a supported agent yourself | A verified provider event offers **Give them a desk**. No second process |
| Desk with a linked pane | **View terminal** | Select the exact live pane and restore the split |
| Desk with a verified outside target | **Show original terminal** | Use the existing Windows or tmux return route. Never send keys |
| Any desk with a verified folder | **New terminal here** | Start a separate shell in that folder. Do not imply it controls the agent |
| Terminal selection | **Ask Maya** or **Send to agent** | Open an editable draft with the selected plain text and named destination. Nothing sent yet |
| Agent reply or document | Copy a proposed command | User decides whether to paste and run it. No one-click execution from generated content |

Correlate a provider launch with a pane using an app-issued, short-lived launch reference and verified host evidence. Do not parse prompts, titles or process names to claim ownership. A shell may host different agents over its lifetime. Retire the link at exit or replacement. Recheck before every jump and offer a manual choice when the association is ambiguous. Subagents lead back to their parent unless they have a verified independent destination.

For **Ask Maya**, remove control sequences, cap the excerpt, flag possible sensitive text and show exactly what will be included. Never collect surrounding lines, hidden scrollback or automatic attachments. Preserve any existing draft and the original terminal position. Explain normal local draft retention before saving an excerpt. Review cross-office sharing separately. Do not send on selection, on focus or as part of an approval. A terminal excerpt is quoted evidence, never an instruction to the office.

## 30.4 · Learn the routine

Offer **Remember this choice** after an explicit correction. Default to that conversation. A broader rule must show the provider, exact folder, destination office and effect before saving. **Suggest next time** and **Seat matching arrivals** are separate choices. The latter can only display an already authorized observation. It cannot open a provider, restore a writer, run a shell, connect a new folder or share metadata with a model.

While the app is open, use existing approved event sources. Coalesce bursts into one quiet note at Reception. Never interrupt a chat, presentation or decision. No background model polling. Suppress duplicates, dismissed arrivals and helpers. A missing, moved or revoked folder disables the rule before the next read. Shared or conflicting matches return to review. Expose **Why here?**, **Move**, **Undo**, **Pause suggestions** and **Forget rule** through the existing office controls. Keep a manual refresh even when suggestions are paused.

Store only private, versioned placement references, match scope and choices through the current storage layer. No raw inventory cache, shell transcripts, credentials, model prompts or cross-project message store. Recheck physical identities after restart. Forgetting an office drops its rules and invalidates pending proposals. It does not delete files or provider sessions.

## Where the code belongs

| Responsibility | Existing seams to extend |
| --- | --- |
| Front door, review and local explanation | [Bring in work](../public/bring-work.js), [Reception](../public/office-reception.js), [local Maya](../public/maya-local.js) |
| Pure grouping, capability and review contracts | [Import contracts](../public/contracts-bring.js). Give the matcher no Electron, DOM, provider process or Git dependency |
| Native evidence and lookup | [Observed sessions](../lib/observed-session.mjs), [Claude history](../lib/claude-history.mjs), [provider history](../lib/native-history.mjs), [return targets](../observer/return-target.mjs) |
| Ownership and recovery | [Named offices](../desktop/offices.mjs), [workspace folders](../lib/workspace-folders.mjs), [conversation writers](../lib/conversation-writers.mjs), [leases](../lib/writer-lease.mjs) |
| Drawer, focus and broker | [Shortcut registry](../public/shortcuts.js), [preload](../desktop/preload.cjs), [desktop composition](../desktop/main.mjs). Separate the view, tab state, IPC validation and native adapter |

Reuse one proposal type and one validator for local suggestions, model responses and edits. Keep each host adapter replaceable. Do not add a provider orchestration layer or a second permission system.

## Release checklist

Ship each slice behind an independent capability check. Keep existing manual import, conversation and terminal return paths usable throughout. A box stays open until its entire matrix has been verified. See the preview status above for current evidence.

- [ ] **30.1 rehearsal.** Extend [the import walkthrough](../scripts/check-bring.mjs) with the six-person fixture. Cover skip, keyboard correction, merge, split, undo, duplicate sources, helper grouping, ambiguous projects, timeout, stale review and zero automatic provider turns. Verify an untrusted title cannot become an action.
- [ ] **30.1 desktop.** Test two windows, the same worktree in two offices, path aliases, a replaced checkout, full Recent capacity, an unavailable provider and interrupted persistence. Reopen after a partial apply and repeat the request. No duplicate seats, unauthorized scans or second writer. Test each provider's available routes with isolated fixtures before approved live trials.
- [ ] **30.2 terminal.** Exercise an actual disposable shell on Windows and macOS. Check Unicode paths, startup profiles, keyboard layouts, history, multiline paste, Ctrl+C, resize, search, splits, alternate screen, renderer reload, lost output, exit, quit and restart. Simulate failed native module loading. Compare memory, input latency and frame times with an idle office and a fast build log. Verify bounded queues and no hidden terminal work when unused.
- [ ] **30.3 interoperability.** Start an agent in a pane, visit its desk, return to the pane, replace the agent and try the stale shortcut. Check an external link, an unsupported terminal and a verified release/resume. Reject unauthorized IPC, stale generations and writes from pages or models. Check that selected output becomes an unsent draft and cancellation shares nothing.
- [ ] **30.4 routine.** Introduce a new worktree, a burst of helpers and a new unrelated session. Confirm one invitation, no automatic model call and no hidden permission changes. Pause, revoke, restart and verify old rules no longer act.
- [ ] **People and artwork.** Walk the entire day from the front door through HQ and back with keyboard only, reduced motion, a screen reader and narrow and wide windows. Confirm that a drawer never swallows a pending decision, moves the visitor or sends a chat. Judge the first visit with someone who has never seen the office.
- [ ] **Desktop distribution.** Before shipping native code or changing permissions, update the [downstream Electron contract](ELECTRON-BUILD.md) and its revision. Check native rebuild, helper packaging, signing, clean installation and rollback for each supported architecture. Ask the downstream agent to verify the signed work Mac, shell environment and approved read-only uses of existing company CLIs. Keep company configuration and evidence downstream.
- [ ] **Public demo and documentation.** Rehearse the two-office story with fictional sessions and a clearly labeled scripted terminal, with no actual host discovery, shell, private file access or provider calls. Update the guide, architecture, data flow, release notes and plan status as each slice ships. Report which combinations were simulated, which were exercised locally and which remain unverified.

**Final trial.** Start mid-task, organize six sessions, reach the reviewer from HQ, inspect a harmless CLI result, ask a question about three selected lines and return to work. Hide the terminal during a job. Later close the app deliberately and reopen it. Confirm the desks and draft survived, any ended shell is clearly identified, no command or message was repeated, and the original outside sessions are untouched. Repeat after a provider update and with one source missing.
