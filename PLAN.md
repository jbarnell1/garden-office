# Garden Office · Product plan

**Garden Office is the place you talk to your coding agents.** Click a person to continue a conversation. Give a lead a goal and a budget to work with a team. Come back to the same people, the decisions that need you and the work they produced.

This is the source of truth for product direction and build order. The [user guide](docs/GUIDE.md) describes shipping behavior. The [design notebook](PLAN-AHEAD.md) preserves earlier ideas. When priorities conflict, follow this plan.

**Build sequence** [Conversation](#1-talk-to-one-agent) → [Continuity](#2-keep-your-people-and-conversations) → [Delegation](#3-let-a-lead-run-a-team) → [Delivery](#4-finish-work-inside-the-conversation) → [Office](#5-complete-the-office-experience) → [Engineering foundation](#55-engineering-foundation) → [Always-on agents](#6-always-on-agents) → [Experiments](#7-the-office-that-maintains-itself) → [Desk handoff](#71-keep-a-person-at-their-desk-across-providers) → [Continuity](#72-seamless-continuity) → [Everyday workspace](#8-the-everyday-workspace) → [Residents](#9-a-living-organization) → [Connections](#10-the-connected-office) → [Interactive office](#11-the-office-as-an-interface) → [Conversational office](#12-the-conversational-office) → [First visit](#13-a-first-visit-that-feels-like-arriving) → [Working day](#14-the-uninterrupted-working-day) → [Living company](#15-a-living-company) → [Architecture](#16-architectural-expansion) → [World gardens](#17-gardens-around-the-world) → [Workspace windows](#18-workspace-windows) → [Connected workspaces](#19-connected-workspaces) → [Architecture and life](#20-architecture-atmosphere-and-life) → [Life on the terraces](#21-life-on-the-terraces)

**Continue with** [Existing work](#22-bring-your-working-day-with-you) → [Step inside](#23-step-inside) → [Documents](#24-read-what-they-made) → [Provider reach](#25-the-same-reach-as-a-terminal) → [Persistent desks](#26-people-stay-at-their-desks) → [Company sign-in](#27-sign-in-the-way-your-company-does) → [Recovery](#28-right-where-you-were) → [Provider updates](#29-fresh-tools-same-desks) → [Bring your work home](#30-bring-your-work-home)

## The experience

You open a project and find Maya at her desk. You ask her to fix a bug and attach a screenshot. The camera settles beside her. Her conversation opens at the edge of the room, with the provider, model and project in view. You can keep talking, interrupt her, inspect a change or respond to a permission request here. You can also stay in the conversation without moving the camera.

Now you ask Maya to lead a larger change. She recommends splitting it across implementation, tests and independent review. You adjust the team and approve the assignment once. Maya can recruit within those limits, ask teammates questions and collect results. You can speak directly to any teammate. You can see what Maya asked them to do and what they actually returned.

When you come back, one amber desk needs a decision. Select it to see the question in context. A short standup takes you through the rest at your pace. Maya brings back the proposed change, the checks that ran, the reviewer's findings and anything unresolved. You can ask for another pass from the same conversation.

**The acceptance test** is a complete day of agent work without opening a separate terminal, editor, Claude Desktop or Codex Desktop. A provider may require a browser for sign-in. Routine work happens inside Garden Office.

## What the office means

A person is who you come back to. A conversation is one stretch of work with that person. The provider badge tells you which native application and model are doing the current work. Ask for the same task to continue and the person should stay. Ask for a second opinion and a second person should appear.

| In the office | In the project |
| --- | --- |
| Building | One project and its connected checkouts. A second project gets a separate building. |
| Floor | A navigable group of people and rooms. Add space as the team grows. Floors have no bearing on access or Git branches. |
| Character | A recognizable collaborator with a role and a current responsibility. A resident such as Iris can have a standing duty between conversations. An observed session can have a temporary character. |
| Desk | A stable place to find the active conversation. Its folder is explicit. Several desks can use the same folder. A vacant desk can start a fresh conversation. |
| Notebook | The task, constraints, evidence, unresolved decisions and next step that you choose to share. Each provider retains its own native thread. |
| Planning board | The proposed agreement on outcome, owners, budget, isolation and acceptance checks. A draft becomes an assignment only after approval. |
| Planning table, review room, GitHub and Teams areas | Where a person goes to show what they are doing. Entering a room never initiates a tool call or changes permissions. |
| Lift and visits | A short account of collaboration. The message can arrive before the walk ends. |
| Standup | One meaningful change or pending decision at a time, with a way back to its source. |
| Break room, windows, radio and Marmalade | Ambient life and controls. A coffee break makes no claim about provider availability or a completed task. |

These are design rules. Today, an ordinary native thread has its own character by default. A reviewed pass explicitly carries the person's look and task across threads. Matching names alone never merge people. Resident watches still have a separate, explicit link to a Recent conversation.

## What is true today

**[Milestone 30](#30-bring-your-work-home) · Desktop preview.** Try [Maya’s six-person rehearsal](https://jbarnell1.github.io/garden-office/#home). The desktop app can organize connected sessions and open a terminal beside the office. Live provider certification and signed Mac checks remain open.

The [3D studio](docs/GUIDE.md) now supports [conversations at a desk](docs/CONVERSATIONS.md), alongside [project watches](docs/DESKTOP.md), [Codex chat discovery](docs/CODEX.md), [Claude background invitations](docs/INVITE.md), helper signals, local notes, Git and PR checks, standups and [reviewed replays](docs/REHEARSAL.md). The [public conversation](https://jbarnell1.github.io/garden-office/#conversation) is scripted.

**Milestone 1 passed on Windows on December 16, 2026.** The desktop sign-in flow has simulated coverage. Both live trials used existing sign-ins and the local office in Edge. Provider versions, accounts and policies can affect available requests. Treat support as experimental.

| Provider | Live evidence in disposable folders |
| --- | --- |
| [Claude Code 2.1.346](docs/CLAUDE-SESSION.md) | Verified a unique text attachment, reloaded the page, found one answer, recalled the value on a follow-up, declined a write and confirmed the file stayed absent, allowed a separate write and verified the contents, interrupted a turn and ended the session. |
| [Codex 0.177.1](docs/CODEX-SESSION.md) | Verified the same attachment, reload, follow-up, declined write, absent file, interruption and close. The first approval check declined an unexpected path format. An additional authorized trial matched the JSON-quoted absolute path, approved the single-file addition and verified its contents. |

Both first attempts checked the screen before the new reply had arrived. The corrected checks waited for the submitted message. Five Claude submissions and six Codex submissions were made in total. Native loopback checks cover image input for Codex, streaming and resume. Automated browser tests cover a dropped connection, decisions, draft isolation, task search, an extra floor and reviewed forwarding. Grouped question routing uses protocol fixtures. No live question, new account login or Mac run is claimed.

**Milestone 2 passed in isolated tests.** Multiple conversations can run in the same folder. Desktop can retain up to two other open projects. The Electron check used simulated providers and verified draft and attachment recovery, a refreshed permission, blocked access to a hidden office and confirmation before quitting. Restart tests distinguish same-name workers in different folders. Saved character preferences use the thread and physical checkout identity. Missing or replaced folders fail closed. Local desks now offer **Continue here** for externally started sessions. Simulations cover Claude background control and native Claude, Codex and Copilot resume. Live compatibility depends on the installed provider. Reviewed forwarding sends one message. A team assignment uses a separate approval.

**Milestone 3 passed in live Windows trials and isolated failure tests on December 16, 2026.** Both Codex and Claude Code led six-person [team assignments](docs/TEAMS.md#live-trials) with four contributors, a peer exchange and a separate reviewer. The reviewer identified a seeded boundary bug. The planner shows who actually replied and flags reviews requested in parallel or followed by more work. Offline tests cover duplicate requests, disconnection, interrupted turns, expiry and exhausted budgets. The limits govern office dispatches. Provider charges and internal activity remain outside those limits.

**Milestone 4 passed for local delivery on Windows.** In a [live two-desk trial](docs/DELIVERY.md#live-local-delivery), Claude Code and Codex each created the same flawed file in separate disposable repositories. The driver staged the initial files. The office found one overlap. Codex requested a correction, Claude Code fixed and staged it, then committed under one-time approval. Independent checks went from 35 failures to zero across 441 interval pairs and stayed green after commit. Reopening the review linked the retest response to that exact revision. A separate interruption during a departure review preserved both staged and untracked work. Actual worktree removal and remote publication were outside these trials.

**Delivery coverage.** The [review table](docs/DELIVERY.md) compares staged and unstaged work and supports guarded follow-ups and separate provider requests for a local commit, single-commit push and draft PR. The planner assigns eligible editing desks to clean connected worktrees at the current revision by default. A two-folder test reproduced an overlap, caught a failing boundary case, verified the corrected tests, committed locally in the fixture and preserved the other folder’s dirty files after interruption. Desktop and touch browser checks used simulated providers and local tracking refs. In a live assignment, a Claude Code worker wrote a corrected file at a Codex lead’s request. The local test harness checked 441 interval pairs, staged the file and verified the resulting local commit after an explicit delivery request and follow-up. A separate three-desk trial verified that the worker could also stage the correction on request. The review window confirmed the resulting commit with zero turns remaining. It checks the branch, parent and committed contents against the last local commit request at that desk. On a clean checkout, **Ask for tests** now names the exact commit. Offline tests cover a branch change at the same commit, new files, tracked edits and a newer commit. Reopening review pairs the latest reviewed request with its completed reply. A changed snapshot is flagged. Results remain the worker’s report until independently checked. No live push or pull request was attempted in the trials. A desk can request a separate worktree from a chosen local base. The review table checks for a single new linked checkout with the requested folder name, branch and approved base commit. Simulated registrations covered missing worktrees, changed branches and invalid links. The picker reviews remaining edits and open conversations before disconnecting. Automatic picks are editable and rechecked before launch. A dirty folder, branch switch or occupied desk can block a delayed handoff. Parking preserves files and commits. Eligible users can copy a separately reviewed cleanup request into their preferred desk. The office never deletes a checkout. Live provider creation and removal still need verification. The public demo now teaches review with a fictional change.

**Copilot preview.** The installed GitHub Copilot CLI completed an isolated ACP handshake on Windows. Subprocess simulations cover messages, approval decisions, cancellation, images and resume. Team tests exercise Copilot as lead and reviewer. A live Windows trial opened the desk, but GitHub policy blocked the model request. The office recognizes this response even when the CLI reports normal completion. Simulated handoffs confirmed the team pauses with an incomplete review. A successful live Copilot conversation remains unverified.

**Milestone 5 is in progress.** Try a fictional conversation in the empty office or Example. Layout offers three room templates and a private picture frame for a local visit. Keyboard navigation supports starting a conversation and opening the searchable list. **Review reply** goes from standup to the exact reviewed exchange. A deliberate copy includes the revision and comparison, with no automatic forwarding. Standup offers **Read reply** for the latest completed response and rechecks the turn before opening it. The conversation list and manual standup now highlight a waiting decision and check its identity before opening the desk. A withdrawn request cannot redirect a visitor to its replacement. In the public demo, type **review** after the example decision to try a scripted Copilot review. The existing daily standup now has opt-in weekday scheduling and a 30-minute window to avoid interrupting a busy desk. The original exact-minute behavior remains the default. No provider runs are scheduled. A simulated test ran 315 turns across three desks with 56 project switches. It checked that transcript limits and desk identities held. A separate test delayed an interruption across a switch so a partial reply could never be offered in standup. [Pocket view](docs/GUIDE.md#pocket-view) now pairs one phone explicitly and shares only activity counts. Two isolated Edge contexts established a real direct connection, verified consent, followed simulated desk transitions and disconnected on stop and Example. Physical phone testing and a full-day live stability run remain open.

**Milestone 5.5 passed the engineering checks.** The clean Windows run passed 781 tests with two platform skips. GitHub CI, simulated conversation and team flows and the deployed laptop and phone-size walkthroughs passed. [Architecture and quality checks](docs/ARCHITECTURE.md) map the foundation to its tests. The server and renderer share checked contracts. Presence, turn matching, native discovery, review verification, resident storage, camera, landscape and standup responsibilities have dedicated modules. The five scripted outcome trials use the real coordinator and simulated providers. One passes the grader and four identify distinct planted failures. Live account evidence and real device coverage remain separate.

**Milestone 6 passed the controlled release-watch checks.** [Iris](docs/GUIDE.md#catch-up-with-iris) monitors one tool’s latest stable GitHub release within a schedule, daily budget and history limit. Optional topic hints, desk-only updates and follow-up flags are local. Anonymous reads verified all three feeds. The [fictional demo](https://jbarnell1.github.io/garden-office/#iris) includes two follow-up exchanges and a proposal preview.

The controlled walkthrough covers duplicate and new releases, missed or failed reads in scheduler tests, a daily limit, standup, bookmarks, a planner draft, a reviewed question, explicitly linking and resuming the same simulated conversation across three restarts, a sourced catch-up, preservation of an existing draft, unlinking, pause, revision and retirement. Run `node scripts/check-resident.mjs --channel msedge` with Playwright and Edge installed. No live model was used for this check. On request, the local matcher compares a release with retained topics and project activity, then suggests a test and a reason to keep the current workflow. The [simulated workday](test/resident-day.test.mjs) exercised concurrent polling, sleep, a failed read, restarts, quiet hours and budget rollover. It used a controlled clock. A provider conversation is separate and requires user approval. The desk now supports a dedicated, user-selected provider thread. The [signed release worker](docs/IRIS-WORKER.md) also completed a live anonymous Codex release check, a separate local import, a budget check and a signed stop. The worker is optional. Its file transfer and hosting are up to your organization. General research synthesis, deployment on a second machine and a real elapsed workday remain unverified.

**Provider continuity is in trial.** Repeated passes inherit the latest saved look across supported providers, including after resuming a saved desk. [Pass the desk](docs/CONTINUITY.md) transfers a reviewed note at a completed turn. Optional checkpoint fields preserve the author’s evidence and next step. An undecided Iris finding can supply a one-reply experiment plan with a dated public reference. Simulated providers exercised this flow after reconnecting. Edits can survive a closed sheet, confirmed startup failure or expiry during setup before dispatch within the same visit. Back and close release unused handover previews, including late responses. A timed-out review keeps the note available for a fresh check and clears consent. The author can explicitly copy just the reviewed text before sending or after timeout. After a completed reply with 15% or less context remaining, the desk can invite a voluntary handoff without estimating weekly usage. Two isolated Claude Code rounds continued a prepared Codex checkpoint. The first twelve proposed traces passed independent offline checks against the dispatcher with simulated desk providers. The fictional Canopy demo lets Iris pass her measured results to a fresh simulated provider at the same desk before independent review. Iris can show one local trial report case by case, with any inconsistencies first. She can also explain a final outcome, including incomplete trials. Conversations identifies a pending receiving desk and warns when it closes during submission. Explicitly saved arrivals keep the previous provider label through restart and verified resume. A subsequent live round ended unconfirmed without a recorded cause. New trials save a bounded reason when interrupted. The standalone trial is bounded and has no project write authority. Live account exhaustion and automatic migration of arbitrary conversations remain unverified.

**Milestone 7 is in progress.** The [playable rehearsal](https://jbarnell1.github.io/garden-office/#iris) runs two Canopy experiments and independently checks their results. One passes and the other exposes a duplicate booking offer. Local projects support reversible decisions and a planning brief. Publishing remains separate. [Verified experiments](docs/TEAMS.md#run-a-verified-experiment) let a person approve a success rule with the plan, then apply it to a reviewed commit in a separate worktree. They have simulated coverage only. A live provider trial remains.

**Milestone 7.2 is in trial.** An open personal desk keeps one eligible exchange in memory. A confirmed interruption or explicit provider limit can offer recovery of that earlier exchange. Partial text stays out. A per-character provider preference can preselect an installed option. The fictional [conversation demo](https://jbarnell1.github.io/garden-office/#conversation) lets you simulate the limit. The isolated booking experiment checks 441 pairs and a lost receipt with simulated providers. Live quota exhaustion and automatic recovery of external desktop sessions remain unverified.

**Milestone 8 is in trial.** Desktop project search uses task and person labels from running and saved conversations. A standup can return to an interrupted desk, and the conversation search can find recovery and provider limits. Keyboard focus leaves the decision to the person. Worktrees distinguish occupants by assigned desk. See the [daily walkthrough and coverage checklist](docs/EVERYDAY.md). A full human workday and the Mac build remain open.

**Milestone 9 has a working first duty.** [Rowan](docs/RESIDENTS.md) checks committed changes in one active local project. The [planning board](https://jbarnell1.github.io/garden-office/#crew) separates available desks from active work. Desktop campus prioritizes one pending decision across offices on request. A scheduled check led to an approved assignment and independent review with simulated providers. A separate manual check led to a live Claude Code and Codex review of Garden Office’s own planner in a disposable repository. A full workday and corporate connectors remain unverified.

**Milestones 9.1–9.4 have a first working path.** [Headquarters](docs/HEADQUARTERS.md) shows confirmed dependencies, one project update, intake drafts, explicit feedback and reversible preferences. The four-floor interior is open from the demo gallery, campus, building overview and Q. Its hosts guide you to project actions without creating sessions. The loft, library and rooftop have separate layouts, with an interactive telescope and a temporary night preview. Repeated comparable ratings can support a limited retrospective. The [fictional morning](https://jbarnell1.github.io/garden-office/#hq) rehearses the connected day. Enterprise authentication, background collection, automatic controlled experiments and autonomous cross-project staffing remain open.

**Reception to delegation.** The desktop project finder is accessible at Reception. A local intake reply can become editable reference material in one action. A user-written goal that warrants a team goes straight to roster review beside Maya. The same panel shows the confirmed assignment and its returns. Project access, folder review and provider authorization stay local.

**One request, one review.** A planning action can carry the user's own goal and the matching reply into a verified proposal. Keep the reply as supporting material, disclose who receives it, show the actual folders, providers, costs and limits, and wait for a deliberate start. Offer roster edits as an option. Count recent work across explicitly linked repositories for local recommendations, without expanding team launch authority.

**One office, several folders.** A person can keep a named conversation in one verified folder. The desktop picker can link additional folders for personal chats. Each connection stays scoped to its chosen folder. No new team, Git, observation or provider grants follow from a link. Offer Claude Code history on demand, keep only explicitly selected links and require a fresh check and confirmation before resuming. Honor provider defaults unless the user selects an available model or permission mode for that chat. Render agent replies locally as untrusted data.

**Session continuity.** Offer control at a connected desk regardless of which app launched the session. Connect a verified Claude background worker in place without enabling new invitations. For personal chats, require the user to release the original client and confirm a provider-native resume in the same checkout. Check reported activity and identity, refuse ambiguous matches and never substitute a new chat. Keep approvals with their originating client. Test restarts, simultaneous use, stale identities and revoked project access. For watch-only helper seating, require a provider-reported parent relationship or a hook. A shared directory alone cannot establish delegation.

## Five priorities for the working day

**First integrated release** · Explicit draft copies, [morning rounds and a seated visitor](docs/HEADQUARTERS.md), an assignment recovery summary and [project mail](docs/PROJECT-MAIL.md) have guided flows. The separate connector can combine two reviewed references from independently paired sources. Isolated tests cover simulated services, lost delivery responses, interrupted assignments and draft recovery. Live tenant checks, production relay hosting, external writer transfer, unattended continuation and a full real workday remain open.

1. Keep an explicitly saved personal draft with the verified conversation and folder. Let the author recover or erase it after closing the office. Require confirmation before sending.
2. Give Maya a morning round across visited projects on request. Rank actual decisions, explain incomplete coverage and confirm a current destination before moving. Keep each project's intake in that project.
3. Keep a small assignment record through a restart. Distinguish a contribution from a verified outcome and a crash from a clean stop. Require fresh review to continue work.
4. Receive selected work references through a separately configured connector. Enable each source independently per project and combine reviewed references only on request. Bind updates to local consent, deduplicate, support revocation and keep credentials outside the renderer. A reference is untrusted context. Only an explicitly released receipt may leave by the configured relay.
5. Make a real desk visit visible at Reception, with a direct route back to the worker and a fictional equivalent in the demo. Keep the worker’s home desk.

## What belongs where

| Surface | Everyday action | Details on demand |
| --- | --- | --- |
| Campus | Choose a project and return to its people. | Recent conversations, working folders, account connection and worktrees. |
| Desk | Start or resume a conversation with Claude Code, Codex or the Copilot CLI preview. | Files, model, recent tools, context, usage, permissions, changes and history. |
| Planning board | Give one agent a goal or approve a team plan. | Roles, allowed projects, budget, dependencies and worktree choices. |
| Team | Ask the lead or a particular teammate a question. | Who delegated what, message recipients, replies and evidence of delivery. |
| Review table | Inspect a result, request revisions or accept the work. | Diffs, tests, review findings, branch state and pull request. |
| Standup | Catch up one decision or change at a time. | Full timeline, earlier attempts, blockers and gaps in the record. |
| Resident agent’s desk | Talk to someone with an ongoing assignment. | What they monitor, recent findings, last successful check, next run, budget and pause controls. |

The office stays calm. Use the character, a small cue and a focused side window before adding a permanent control. Keep every action available by keyboard and touch. Respect reduced motion. Show the provider’s actual acknowledgement immediately. Walking, lift trips and typing bubbles illustrate events and never delay them. Idle behavior never fabricates progress.

## Build order

The current milestone is **6**. Continue Milestone 5’s physical phone and full-day checks alongside resident work. Keep testing delivery against real provider versions as they change. Keep each milestone playable in the office. A screenshot alone cannot pass a workflow test.

### 1. Talk to one agent

- Open a trusted folder, including a non-Git one. Detect a configured provider and explain missing setup in the app. Support sign-in from the app wherever the provider permits it.
- Click an empty desk, choose Claude Code, Codex or a supported Copilot CLI and use the configured model or another supported model. Show the actual folder, provider and account implications before launch.
- Start a **New conversation** from the current folder or any open conversation. Open a separate desk in the same checkout by default. The first agent keeps working, its draft stays intact and the new agent receives no prior messages unless explicitly shared. Offer another floor automatically when the current one fills.
- Stream the conversation. Support multiline input, files and images, code blocks, tool progress, follow-ups, questions, interruption, retry by choice and ending a session. Keep the character in view. A desk can show a short excerpt while the full conversation stays available.
- Present the exact action, target and available decisions for a provider request. Route the person's answer only to that pending request. Never auto-approve. Reconnect safely after a network interruption.

**Pass when** each provider independently completes a real, authorized, disposable-project trial. Send an attachment, ask a follow-up, decline one action, approve another, interrupt a turn, disconnect and reconnect. Verify the intended session received each message once, no rejected action ran and no other app was needed for the work. Mark each provider separately until both pass.

### 2. Keep your people and conversations

- Resume the exact thread from the project or character, preserving the worker's identity across restarts. Search recent conversations by project, person and task. Show what history is available. Offer clear controls to forget a link or clear local data.
- Run multiple conversations at once. Switching desks, floors or projects keeps work visible and preserves unsent drafts for the visit. Explain what closing the app will do to active work before it happens.
- Safely connect existing sessions when a provider supports it. Show unsupported sessions as observed only. Never silently start a copy or claim an active session owned by another client.

**Pass when** two people with the same name in different checkouts survive a restart, each opens the right history, and a missing or ambiguous session cannot receive a message.

### 3. Let a lead run a team

- Offer Auto or an exact team size, using project history and the stated goal. Treat [parallel exploration](https://www.anthropic.com/institute/scaling-agents) as an option to evaluate. Explain which work can run in parallel, which work depends on another result and when one person is enough. A proposed desk costs nothing. Keep personality separate from task instructions.
- Show the goal, team, roles, context to share, providers, project scope, worktrees, time and budget in one editable plan. Show the total including the lead and reviewer before anyone is launched. Start work only after the person accepts that plan.
- Within the approved limits, the lead may start helpers, delegate tasks, send messages, ask follow-ups and gather results without another click per handoff. A person can join any conversation, redirect, pause or stop the team. Provider permissions remain in force.
- Prefer native delegation when it covers the job. Add a narrow office messaging or MCP adapter for gaps such as cross-provider delivery. Identify sender and recipient, share only the selected task context and distinguish queued, delivered, answered and failed. Give the reviewer the assignment and evidence needed to form an independent judgment.

**Budget rule.** Enforce limits the app can control, including simultaneous workers, launches, turns and elapsed time. Reserve capacity before starting work. Pause new work at the limit and surface remaining activity. Interrupt running work where supported and report any unconfirmed stops. Distinguish provider-reported usage from estimates. Never promise a hard spending ceiling without enforceable provider support. Expanding scope or budget needs a new decision.

**Pass when** one approved assignment runs four workers and an independent reviewer under a lead. A teammate can ask another a question and receive a reply. The reviewer catches a seeded defect. A duplicate request, lost connection or exhausted budget cannot create extra work. The lead reports incomplete tasks honestly.

### 4. Finish work inside the conversation

- Default to an isolated Git worktree for each parallel writer when available. Let people choose the base branch, reuse a checkout, share intentionally or work without Git. Surface overlaps and other occupants quietly.
- Let people inspect a diff, attach a file, ask for changes, run or request checks, read failures and review the exact revision. Support deliberate commit, push and pull-request actions with explicit destination and change review.
- At departure show what remains. Protect uncommitted changes and unpublished commits. Offer keep, park and reviewed cleanup. Preserve work after crashes and provider failures.

**Pass when** two agents make overlapping changes, the reviewer asks for a correction, tests fail then pass, and the person can verify and deliver the corrected revision without switching apps. A dirty worktree survives an interrupted cleanup.

### 5. Complete the office experience

- Bring urgent decisions forward first, then offer a short standup with links back to the exact messages, changes and tests. Automate standups on a user schedule. Keep long summaries optional.
- Expand the room editor, reusable layouts, named areas, furniture, user assets, character wardrobe, pets, regional architecture, weather and shareable music. Preserve a sensible automatic layout for every team size.
- Make onboarding a guided, interactive office visit. Offer a fictional trial before a real agent incurs usage. Support desktop distribution, a local browser and an explicitly paired private phone experience.

**Pass when** a new person can learn the office with no credentials, start a real project deliberately, work through a full day, and return the next morning to the right people and decisions. Verify desktop, narrow screen, keyboard, reduced motion and long-running stability.

### 5.5. Engineering foundation

Keep the office playable through each change. Retain one local application with a static, fictional demo. Providers own execution, permission checks and native history.

| Priority | Deliverable | Acceptance evidence |
| --- | --- | --- |
| P0 | Document the architecture and ownership of decisions. | Trace a conversation, a team, a resident and recovery through the actual modules. |
| P0 | Share contracts and limits across clients and server. | The same valid and invalid fixtures exercise both sides. The server still checks untrusted requests independently. |
| P0 | Separate identity, conversation, run and visible presence. | Changing a name, desk or floor cannot reroute a message. A resident occupies space without claiming a checkout, budget or permission. |
| P0 | Extract focused controllers from the studio. | Office presentation follows events without blocking real work. Test stale updates, reduced motion and navigation. |
| P0 | Separate conversation lifecycle from review and delivery. | Recheck project, turn and revision before dispatch. Test stale patches and interrupted operations. |
| P1 | Define typed event contracts and enforce module boundaries. | Check selected modules statically and reject forbidden dependency directions in CI. |
| P1 | Isolate persistence and test recovery. | Restart, corrupted state, concurrent writers and changed folders cannot restore invalid authority or repeat work. Evaluate SQLite against the current local files. |
| P1 | Set provider compatibility and performance budgets. | Replay provider fixtures, exercise limits and measure representative workloads. Keep live evidence distinct. |
| P1 | Build repeatable agent evaluations. | Score outcomes against independent evidence, including failure, incomplete review, duplicate work and resource use. |

**Pass when** each row has reproducible evidence, provider and desktop workflows still work with isolated fixtures, and the built demo passes keyboard, phone and reduced-motion walkthroughs. Record remaining real-world verification separately.

### 6. Always-on agents

**Target experience.** Give an agent a continuing assignment and a familiar desk that survives individual sessions, scheduled runs and restarts. You can start a conversation with that person between runs or while they are working. No standing assignment is created by adding a character.

For example, Iris watches Anthropic's research and release announcements. Click her desk and ask, “What did I miss since Monday?” She leads with the most relevant change, explains why it matters to this project and links to the original source. Ask “Would that simplify our team handoffs?” to explore the finding. You can send the idea to the planning board for review. Monitoring alone gives Iris no authority to change code.

- **Give a brief.** Choose sources or events, schedule, project scope, budget per period, quiet hours and what deserves an interruption. Decide what findings may be retained and for how long. Allow pause, run now, revise and retire from the desk.
- **Show the real state.** Distinguish checking, waiting for the next run, paused, blocked, offline and overdue. Show the last successful check separately from the most recent attempt. “Nothing changed” and “I could not check” must look different.
- **Keep a short activity record.** Store approved findings with dates, sources, coverage and follow-ups. Collapse duplicate announcements. Use a small desk cue for a meaningful change and offer one item at a time in standup. Open the full record on request. Keep source material separate from instructions.
- **Separate identity from execution.** Design the earlier milestones so one person can have many conversations and runs. A local worker depends on its machine being awake. For coverage while the laptop is closed, support an explicitly connected, trusted remote worker with a health signal. Prevent duplicate runs after reconnect. A conversation can never silently expand the standing assignment.

**Local implementation order.** Keep existing watches on tag and date only. Offer an explicit choice to match a few known subjects in public release notes locally. Retain only bounded topic identifiers, never the note text. Use those signals to suggest a check for the selected project. Label suggestions clearly and keep the source visible. Let the user select a live, remembered or new provider conversation for a reviewed question, or move the finding into an editable team proposal. Opening either draft grants no authority to send, delegate or change a file. Let the user keep findings at the desk instead of raising them in standup, and explicitly flag a finding for follow-up within the same retention limit. A connected remote worker requires its own trust, revocation and recovery design before deployment.

**A conversation at Iris’s desk.** Allow the user to explicitly link a single saved conversation in the same project to this watch. Keep only the opaque Recent reference on the watch. Confirm the saved thread, provider and physical folder before navigating. Return to a live desk or review a resume through the normal trust flow. A different thread with the same label can never stand in for it. Removing the link leaves provider history alone. Optionally prepare an unsent catch-up for unread findings, follow-ups or a recent period. Show the coverage and cite up to three sources. Never overwrite work already in the composer. No automatic messages, extra model calls or changes to the schedule. Keep the public demonstration fully scripted.

**Project relevance.** On request, compare opted-in topic hints across retained releases with the current project’s visible activity categories and connected worktrees. Show one concrete comparison, a stop condition and the cited release records. Distinguish observations, hypotheses and verified changes. No new reads of project files or provider histories. Keep local activity evidence out of the watch and outgoing drafts. Only the proposed test and public references go to the ordinary review flow. Exercise scheduling over a simulated workday and keep real elapsed time evidence separate.

**Trusted coverage.** Keep project data on the office machine. Offer a separate, expiring release-only worker that runs on an approved awake machine without a project checkout, provider account, organizational credentials or inbound network listener. Explicitly pair its public verification key and source. Import signed status and bounded findings, check health and sequence, deduplicate after reconnect and support local disconnect plus worker-side stop. Never run two schedulers for a connected assignment. The office must distinguish a last known status from a live connection.

**Work computer readiness.** Before starting a conversation, let a user check whether named command line executables are visible on the office process's PATH. Never run these tools, query accounts, expose environment values, or infer permission from presence.

**Pass when** Iris checks a controlled set of announcements twice, reports one new item once, answers a follow-up with a source and remembers the finding after restart. Simulate a missed run, a failed source and a budget limit. The desk shows each accurately, pause stops future checks, and no code change or external post occurs without separate authority.

### 7. The office that maintains itself

**Target experience.** Follow a single idea from Iris’s desk through a small experiment, independent review and a short playable story. This builds on the [private pilot proposal](docs/SELF-REVIEW.md). Milestone 6 still owns trusted worker connections, health, revocation and recovery. Start with the two fictional experiments and independent outcome checks. The exercise has no authority to dispatch a provider, write to a real project or publish results.

- A scout connects a dated source to one observed project need. The user can decline, defer or request a plan.
- A planner compares the current approach with a small reversible experiment. Agree on a baseline, budget, test and stop condition before dispatch.
- A builder works in an isolated checkout. An independent reviewer checks the actual change and measurements. Keeping the current design is a valid result.
- Replay the result in the office with a short story and a chance to try it. Publishing any change or story is a separate reviewed action. Keep private projects and their content out of the public example.

**Local planning.** Let the user defer a release idea, keep the current approach or reopen a decision. Store only a small decision flag with the same release expiry. Provide an editable experiment brief with a baseline, a stop condition, isolation requirements and independent review. Planning never approves a team, creates a checkout or grants execution rights.

**Acceptance test.** Rehearse two fictional findings. Accept one experiment after independent verification. Decline the other on evidence. Confirm that neither path can grant access, publish or start a second assignment on its own.

**Verified experiments.** Implemented with simulated providers. Someone can add terms to an ordinary team plan before approving it: a linked trial checkout, a number of matched cases, one measure, the smallest worthwhile improvement and a stop condition. The office checks that both checkouts are clean at the same commit. Everyone works in the trial checkout, and the last person reviews it. Afterwards the office reads both revisions with Git. A person runs the agreed cases on both versions and enters the figures. The office applies the rule that was approved. Agent replies never count as evidence. A verified result, including a decision to keep the current design, offers a private replay. A changed revision, missing figures, an incomplete review, a crash or a restart leaves it unverified.

The office does not run the test itself. Running a trial’s code outside its provider’s sandbox would be a new permission and needs its own decision. Nothing here creates a checkout, merges, publishes or starts a second assignment.

### 7.1 Keep a person at their desk across providers

Offer a reviewed provider change at a completed turn. Keep the person, seat, task label and physical checkout. Give the incoming provider a fresh native session and only the edited checkpoint. A provider change never grants the prior thread’s permissions. Fail closed on a changed turn, folder, executable, pending approval or uncertain send.

**A copy for later.** Offer an explicit way to copy the exact reviewed note before sending, even if the review times out. Warn about clipboard sync. Keep application details and approval data out of the copy. Never read the clipboard, save an extra draft or dispatch work from this control.

**Slow reviews.** If the unsent preview times out, keep its text visible, clear trust and let the user request a fresh review. Recheck the original reply, folder and provider. If a claimed review expires during lookup or startup, restore the individual fields only when the service confirms no dispatch and the same reply is still current. A missing or reused key cannot prove this. Do not renew automatically, resend or turn an interrupted conversation into a completed one.

**Leaving a preview.** Back or closing before send withdraws that sheet’s unused handover preview, even if the preview arrives late. Discard local consent immediately. If the service cannot be reached, the preview still expires after two minutes. Withdrawal cannot cancel a submitted pass or affect a different review.

**When a receipt goes missing.** The Conversations list identifies a handover’s receiving thread and shows whether submission is pending. If the receiving desk closes during submission, keep a short warning in this project’s running service. Let the user check provider history without retrying or guessing a replacement from a seat or name. Closing the sheet after approval does not cancel the send.

On an explicitly saved handover, let Recent identify the immediately preceding provider after a restart. Preserve just its provider label alongside the existing appearance reference. Recheck the saved card and original checkout before resuming. Neither the label nor the appearance can select a provider thread or attest to delivery.

After several passes, keep the most recently saved look. A change made on a new thread belongs to that thread. The next pass may inherit it without changing earlier threads. Keep just one local appearance reference. Forgetting a shortcut never transfers authority to a similar-looking desk.

Let the author add a short goal, evidence, open questions and a next step to the handover. Show the exact combined note before consent. Keep edits only in the current desk view for this completed reply. A confirmed failure before dispatch may return to editing. Never restore consent or retry an uncertain send.

**Continue an experiment.** In the optional checkpoint, offer to fill an empty next step from a current Iris finding. Recheck the watch, decision and public source before inserting. Reuse the planning brief, ask for one planning reply and leave actual testing to a separately approved isolated experiment. This is editable text. No watch activity, team credentials or execution authority transfer.

When a provider reports 15% or less of a conversation window remaining, give a quiet reminder at the existing handover control after a completed personal turn. Distinguish this reading from account usage. An unknown, interrupted or stale sample cannot prompt a provider switch. No new permission or background call follows from the reminder.

For a bounded unattended rehearsal, let an explicitly selected second provider continue a prepared public assignment from a durable checkpoint even if the first host cannot run again. Limit time, inputs, allowed outputs and turns before starting. Separate provider suggestions from executable code. Verify progress with local deterministic checks. Stop on uncertainty and preserve the last good result. An external desktop chat can supply a checkpoint but cannot hand over its hidden state or live tools.

**Public rehearsal.** Let the visitor pass Iris’s desk after the two Canopy copies have been measured. Preview only a short checkpoint, keep the same person in view and let the next simulated provider inspect the saved copies before independent review. Switching findings drops the rehearsal. Replay must use the original evidence and never start a real session.

**Reading a rehearsal.** Let the user bring one local trial result to Iris’s desk without starting a watch. Show a single case at a time, explain the outcome and flag measurements that disagree with the handover rules. Also accept a final trial summary. Describe where progress stopped with fixed reason codes and aggregate counts, without leaking raw errors, inferring quota loss or offering a replay. Treat imported reports as unverified. No file paths, activity feeds, saved imports, real provider commands or runnable controls belong in this view. The public example uses only fictional material.

**Pass when** the office changes providers once at a verified boundary, rejects stale and duplicate requests, and a real second provider continues an isolated sample using a measured baseline. A stopped or expired relay cannot dispatch another turn.

### 7.2 Seamless continuity

Keep Iris at her desk when the provider changes. Maintain a bounded local checkpoint from the last completed exchange. Show what is known, what remains unverified and the next step. Let the author inspect and edit the exact outgoing text. Preserve prior history with its original provider and distinguish previous conversations from the current one. Keep unsaved text in memory by default. Require explicit consent for persistent content.

- Prefer a fallback provider per character when available. A preference never authorizes a send. Recheck folder, installed provider, original reply and permissions at each change.
- Show an account or rate limit only on an explicit provider signal. Keep context pressure, billing, authentication and generic failures distinct. Surface reset times only when known.
- Let the person recover the last safe checkpoint after interruption. A stopped, failed or uncertain turn never counts as a completed reply. Show uncertainty about partial changes, require inspection and avoid automatic replays.
- Prove the workflow on a bounded engineering assignment with simulated provider loss, an independently measured result and a negative control for duplicate delivery. Keep the public story fictional. Record actual provider evidence separately.

**Pass when** a person can recover verified progress, deliberately switch to an available provider with fresh consent, keep their desk and identify what changed after a restart. Uncertain delivery never leads to an automatic retry.

### 8. The everyday workspace

- Switch between projects without losing running work. Find a person or conversation across projects by project, person or task. Show where history lives and respect opt-in storage.
- Navigate starting, switching, reviewing and answering from the keyboard. Keep destructive actions and approvals deliberate. Support narrow screens, reduced motion and visible focus.
- Inspect who occupies each checkout, available models, context and provider limits on demand. Show one actionable update at a time in the morning standup. Make waiting work discoverable from another project with optional notifications.
- Maintain a dated Pixel Agents checklist with evidence and outstanding gaps. Use Garden Office to develop Garden Office and record every forced exit, the task and the missing operation.

**Pass when** a two-project day can be completed from the office, including finding a saved thread, resolving an approval, handling a worktree overlap and returning after restart. Separate simulated checks from an actual day of use.

### 9. A living organization

Give residents durable, optional duties such as research, dependency maintenance, build triage, review and coordination. Each duty has an owner, schedule, scope, budget, stop control and evidence. Use native delegation where available. Ask a resident what changed and inspect the source before acting.

**The base office.** Offer intake, architecture, implementation, documentation and independent review as responsibilities. One person can cover several. Keep them available without running a model. Show how the project’s own change history and optional activity trends shaped the suggestion. Reserve space for recurring work. Size each assignment separately, starting with one owner. Add a specialist only for work that can proceed independently and explain who integrates it. A deliberate size override stays available.

**Conversation first.** Solo plans open an ordinary provider conversation with an unsent draft. No office timer or turn allowance applies to ordinary conversations. Keep automatic delegation limits in an optional advanced section and disclose them at approval. Pause and stop remain visible. Direct follow-ups at a running team desk never consume automatic handoffs or trigger more delegation. They still respect the approved assignment lifetime and provider permissions.

**HQ is a shared view.** On request, surface the most important outstanding decision across visited offices using local metadata. Prefer a real permission request over an observed wait. Deduplicate signals, keep project details in their own building and verify the destination before navigating. Do not create a global model session, auto-answer or move focus while someone is typing.

**First local duty.** Let a project opt into a resident checking recent committed changes for missing documentation, missing tests or a possible architecture review. Each check compares a verified local Git revision against a stored baseline. Run only in the selected office on a bounded schedule. Keep one short finding with its revisions and aggregate evidence, no source text. Offer a deliberate handoff to an editable team plan. Never run an agent, change files, contact a service or send a brief merely because a check became due. Stopping or replacing a duty invalidates old actions.

**Pass when** a scheduled finding leads to one scoped, approved assignment and independent review. Revocation stops future work.

### 9.1. The living office

Represent a confirmed dependency separately from provider activity, a question for the user and simple availability. Use real routing state with clear start and end. Avoid invented typing and decorative model calls. Preserve motion preferences and show the same meaning without animation.

### 9.2. Chief of staff

Let Maya surface one decision at a time, explain its source and offer a draft in the current project. Use the same office identity across visits while keeping each conversation scoped to its folder and provider. Rehearse a fictional ticket, a nightly regression, an announcement and a teammate’s lead before connecting any work accounts. Keep the decision to share with the user.

### 9.3. People and practice

Record useful contributions, rework and duplication only with attributable evidence or explicit user feedback. Let users prefer a specialist, keep them on call, retire them from suggestions and bring them back. Never infer quality from volume, inactivity or a reply alone. Keep history private and recommendations reversible.

### 9.4. Organizational learning

Compare staffing choices on equivalent tasks against a single-owner baseline. Surface one finding at a time and make uncertainty explicit. Never silently rerun production tasks or grant a specialist additional permissions.

### 10. The connected office

The first operator adapters cover Entra client credentials for Teams, Slack, Jira Cloud, GitHub, Argo CD and a custom relay contract. Validate tenant access and the VM deployment before treating those connections as live. Plan other internal CLI integrations around provider-native tools. Keep sign-in and execution permissions with approved services. Share an opt-in, redacted view of project progress. Validate corporate policy and connectivity in the target environment before enabling any connector.

**Pass when** a verified message reaches the intended project once, the authorized worker returns evidence and revocation blocks further access.

### 10.1. The working day

Connect approved Jira work to announcements, test results and project decisions. Offer a dependency-aware plan, confirm boundaries between offices and reuse completed investigations. Leave unapproved projects out.

### 11. The office as an interface

**Shipped** · A four-floor conservatory, a campus miniature with the same architectural details, and a lift that prepares room geometry between visits. Select a host once to work beside them. The [interaction review](docs/INTERACTION-REVIEW.md) records the tested paths and remaining interruptions.

**Visitor policy** · Reception now presents one current desk update at the meeting table. Additional departments and overflow remain planned. Keep one host per department. Model a visit only for a verified collaboration or an explicit invitation. Retain the guest’s home assignment and conversation identity. Seat a visitor at a free meeting chair. If the table is full, show the remote handoff at the host’s desk. Keep short exchanges remote. For sustained groups, use the project’s existing seat allocator and generated floors. Consider an additional meeting room only after repeated capacity pressure. Never start a provider, duplicate a worker or assign persistent staff simply to fill a room.

**Next** · Extend the existing draft return path to longer, interrupted planning sessions. Use the planning board for assignments, desk notebooks for continuity, shelves for project knowledge, mail for requests and meeting rooms for collaboration. Provide keyboard alternatives and quiet, expressive motion. Protect the radio, cat and ambient life from becoming compulsory controls.

**Pass when** these objects open the same verified workflows as their accessible alternatives without increasing the always-visible interface.

### 12. The conversational office

**Implemented with simulated providers.** Local sessions and HQ share one reception route. The public demo shows activity captions with fictional examples. Provider-specific wording and proposal reliability still need live evaluation.

**Goal.** Ask once, stay in the room and review the decisions that matter. A desk opens its conversation. The front desk takes a request, with a direct way back to a known intake conversation. Keep new and returning conversations together. Put technical utilities within reach without presenting an administrative checklist at every visit.

Maya can propose who should do the work in her response. Use only a bounded, explicitly reviewed proposal, never commands hidden in prose. The office checks seats, providers, limits and exact destinations before launch. A chosen linked folder can host a reviewed team assignment. Automatic Git worktree placement stays separate. Direct messages to existing personal desks remain personal. No change to provider permissions or automatic use of personal session history.

Allow a brief, occasional activity caption for meaningful observable work. Use known activity, with an accessible way to read more. No private reasoning, raw commands, invented status or calls to a model to animate the room.

**Pass when** a request can go from reception to conversation and a verified proposal without retyping or requiring roster setup. Confirm that editing, declining or simply leaving a proposal never starts work. Test desktop and narrow layouts with simulated providers, active and saved conversations, invalid proposals, replaced folders and reduced motion.

### 13. A first visit that feels like arriving

**First release.** Maya’s optional local introduction helps people choose a project, link related repositories deliberately, check installed provider tools and find a conversation. Practice, skip or return through Office tools. The guide starts no model turns and never scans sibling folders. Test the path with an empty office, an unavailable folder, no provider and a returning visitor.

### 13.1. From the desk to the coast

**Implemented.** Each coast has its own architecture, café, prints, music and planting. Use a projecting meeting terrace without changing desk identities or capacity. Keep the building alive from a distance and preserve reduced motion. Zoom back from a room through the building to campus, then approach the island and floor under the pointer. Keep buttons and keys. Crossing a view boundary cannot start work, survey projects or bypass a folder check.

**Evidence.** The offline walkthroughs in [check-reception](scripts/check-reception.mjs), [check-terrace](scripts/check-terrace.mjs) and [check-zoom](scripts/check-zoom.mjs) cover the local introduction, all three coasts and a trip across campus into a second building. These use fictional data and test both desktop and phone layouts. Native Mac signing and permission testing remain downstream.

**Garden walk implemented.** The hillside path follows the terrain through regional flowers and winter grasses. Window furnishings reflect the work area, and a shared sailboat appears off the coast and on campus. [Garden tests](test/garden-walk.test.mjs) cover the landing, seasonal planting, mooring and wake. [Label tests](test/nametags.test.mjs) cover workers who line up on narrow screens. The zoom and terrace walkthroughs above exercise the route.

**Character and wildlife pass implemented.** Coworkers meet each other’s gaze, pause at the keyboard and share a glance at their notes. The reader and cat exchange a slow blink. The flock crosses the open hillside and whole building view, staying inside the window openings in Studio. [Motion tests](test/shared-glance.test.mjs) check the actual head rigs, quiet mode, scrubbing, the keyboard pause and the flock’s elevation during a lift ride.

**Living office implemented.** Gestures, desk objects, wildlife, soft room sounds and moving landscape shade share the existing scene clocks. Observed activity and requests take priority. See the [living office checks](test/living-office.test.mjs). The 90-second local film *Quiet Company* follows the fictional morning at HQ.

### 13.2. Voice beta and private Mac delivery

**Upstream beta implemented.** Local browser support depends on on-device recognition and installed voices. Desktop recording still needs downstream integration and managed-device validation. [Simulated speech checks](test/local-speech.test.mjs) and the [browser exercise](scripts/check-voice.mjs) cover the interaction without using a microphone.

Hold to dictate an editable message. Release to review, cancel to discard and explicitly send from the original chat. Require microphone consent and an approved transcription path. Keep the public demo silent by default and free of recording. Follow the [Electron build brief](docs/ELECTRON-BUILD.md) for the private signing, distribution, permission tests and downstream receipt.

Voice playback must be opt-in and local. Stop on interruption, restore music volume and never read a tool result, approval or another conversation automatically. Keep dictation disabled without an explicitly enabled, local transcription adapter and microphone consent.

### 13.3. Regional buildings

**Implemented.** The [window gardens](public/garden-bays.js) use floor depth, floor index and region for timber rain gardens, tiled fountains, reading bays and copper conservatory arches. They preserve the existing desk layout, navigation and HQ lift. The extensions sit outside the walking routes.

### 14. The uninterrupted working day

**Goal.** Continue an existing conversation from the right folder without competing with a second writer. Offer a direct return to an owned desk and a clear transfer path for an external one. Keep provider prompts, multiple choices, free text, approvals and interruptions at the desk. Offer a spacious reading view and per-person local speech preferences. Let people reach Maya and return to decisions without starting another workflow. A new team still requires review.

**Evidence.** Exercise two projects with questions, recovery, a worktree conflict, handoffs and a restart. Record simulated and live coverage separately. A real full workday and private device validation require the corresponding environment.

**Upstream implementation delivered December 18. Field validation remains open.** [Working-day evidence](docs/WORKDAY.md) updates the [original audit](docs/MILESTONE-AUDIT.md).

- **14.1** A reviewed folder picker covers all three provider clients. Local services guard against competing writers. Claude Code and Codex passed live interruption and restart trials. Copilot policy prevented a successful live turn. A six-desk, two-project rehearsal uses simulated providers.
- **14.2** Long replies, bounded syntax cues, exact copy, unified patch review, file previews and offline diagrams share the desk reader. Unsupported diagrams retain source.
- **14.3** [Maya](docs/MAYA-DAY.md) can combine four reviewed references and revise the plan conversationally before launch. Real workplace sources still need authorized field validation.
- **14.4** A guest at reception, a paired review and a result at the planning table reflect current requests and attributed reports. Acknowledgments survive restart.
- **14.5** A visible desk accepts hold-to-dictate from the room. Saved threads retain local voice choices. Morning rounds support continuous optional playback. The managed Mac microphone and a real full shift remain unverified.

### 15. A living company

**Goal.** Keep familiar specialists available when they have no active model. Use reviewed past contributions to advise staffing and retirement. Surface the reason and a route back to evidence. Avoid daily rankings and unnecessary turns. Bring one useful resident finding to reception for review, with a path back to its source.

**Evidence.** A useful contribution, a repeated correction and an unknown outcome should lead to different advice. No automatic reassignment, model launch, deletion or source access follows a suggestion.

**Implemented.** [Specialist memory and Iris](docs/LIVING-COMPANY.md) cover portable on-call profiles, project-local evidence for accepted findings, defects, handoffs and overhead, cross-repository change patterns and opt-in research. A person reviews any proposal and records matched trial results. The signed remote worker still monitors releases only.

### 16. Architectural expansion

**Goal.** Give generated rooms a stronger silhouette, height and connection to the garden. Extend regional features into larger structures, with consistent room and whole-building views. Keep seat identities, passages, camera navigation, seasonal light and reduced motion intact.

**Implemented.** [Room circulation](docs/ARCHITECTURE-16.md) puts working desks in a second pavilion across two step-free bridges. The plan drives the cottage, linked-folder allocation, courtyard, facade, cameras and navigation. HQ guests cross a suspended span from the lift. The numbered seats and original capacity thresholds remain stable.

### 17. Gardens around the world

**Goal.** Add Kyoto, Venice and Cape Town. Each needs a distinct horizon, material palette, architectural details, wildlife, climate and original soundtrack. Preserve old postcards and projects. Use the existing region selector and in-world music controls. Inspect each region from the desk and from outside.

**Implemented.** Three new campus islands, postcard links, painted horizons, 3D roofs, planted terraces, garden wildlife and six original pieces on the in-room turntable. See [the landscape notes](docs/LANDSCAPES.md) and [listening guide](docs/LISTEN.md). The [garden walkthrough](scripts/check-gardens.mjs) checks each new room, garden camera and building, and checks all seven campus destinations at two screen sizes.

**Garden refinement.** Kyoto now has a branch-trained bonsai with individual leaves and swimming koi. Venice has a rocking gondola and Cape Town has a tidal pool. The Cape Town record is **Cape Light**. All three gardens use the existing motion controls and camera.

### 17.1. People and places up close

**Implemented.** Four additional looks join the original six across desks, portraits and windows. Kyoto, Venice and Cape Town each have their own café equipment, planning table miniature and upper terrace. Shore birds can shift their weight, preen, blink and stretch. Koi bend along a segmented spine. See the [motion and wardrobe notes](docs/ARCHITECTURE.md#from-hillside-to-campus) and [comparative review](docs/MILESTONE-AUDIT.md). Independent walking and habitat selection remain open. No change to provider authority.

### 17.2. Regional character and motion

**Goal.** Give the three newer studios a distinctive rhythm inside the work floor. Fit wildlife movement to the actual habitat, keeping feet planted through a waddle and a gull landing and making the koi respond to the bank. Expand faces and body types while preserving saved clothes, seated reach and movement. Check all six rooms, the gallery, still mode and phone layouts.

**Implemented.** [Compare all six studios](docs/STUDIOS-17.md). Three pairs of 3D landmarks, regional joinery, gallery reliefs, shore travel and four more appearances use the existing room, clock and wardrobe. Wildlife paths remain scripted.

**Related design study.** The [browser handoff](docs/BROWSER-HANDOFF.md) keeps conversation and unpublished local changes at the desk. Milestone 18 adds the desktop workspace for a matched GitHub.com review. Additional company destinations remain proposals. Never import browser credentials or accept arbitrary agent links as launch requests.

### 17.3. Clear sightlines and natural detail

**Implemented.** Nearby crowns and trunks fade together as the camera crosses a floor or terrace. Foliage now has folded leaves, branching sprays, flower petals and divided fronds. The birds use shaped profiles, wing feathers or flippers and a new bill and foot treatment on the original movement rigs. Compare the [low views and close-ups](docs/STUDIOS-17.md#down-at-the-railing). The proposed [division of work between Maya and specialists](docs/BROWSER-HANDOFF.md#who-gathers-the-evidence) changes no provider permissions.

### 18. Workspace windows

**Implemented upstream.** The [desktop workspace](docs/GUIDE.md#open-a-link-without-losing-the-conversation) opens a real site, lets you set it aside and returns to the same draft. Milestone 19 extends this to four pages. GitHub.com supports two opt-in remembered sessions. Other web links open in temporary sessions. The [fictional walkthrough](https://jbarnell1.github.io/garden-office/#conversation) demonstrates the preview and browser route. Managed Mac and private sign-in validation remain with the downstream maintainer.

**Goal.** Open a matched GitHub review and links from an agent’s reply inside a familiar, softly animated frame. Keep the real site, its identity and the conversation distinct. Support a wider review, a quick return to the draft, keyboard navigation and reduced motion. Keep the browser available when a site needs it.

**Authority.** No request until a person chooses a link. Recheck matched reviews. Keep GitHub sign-in in its own sandboxed desktop session, with a way to forget it. Give other web origins temporary sessions. Preserve untrusted source as text where launching would invoke code, local files or another application. Never give a website office IPC, CLI access or a way to approve an agent turn. Keep public examples fictional.

**Acceptance.** Exercise links in prose and tables, misleading destinations, interrupted loads, close, return, checkout changes, native isolation and the public demo. Verify company sign-in and policy separately on a managed Mac using the [downstream contract](docs/ELECTRON-BUILD.md).

### 19. Connected workspaces

**Implemented upstream.** [Follow the fictional release](https://jbarnell1.github.io/garden-office/#release) or read the [walkthrough](docs/CONNECTED-WORKSPACES.md). Desktop supports four live pages, per-origin policy, environment labels and intake hints from PATH and a supported Codex session. Tested with simulated provider and site data. Private host configuration, SSO and managed Mac acceptance remain downstream under contract revision 5.

**Goal.** Let a conversation carry the evidence for a release. Keep the original tools, provider permissions and the office’s visual language.

1. **19.1 · Platform intelligence.** Recognize Jira issues, GitHub reviews, Argo CD applications and Grafana dashboard links. Resolve short references only when unambiguous. Show the real destination before visiting it.
2. **19.2 · Continuity.** Keep several related pages at a desk. Preserve the live page, draft and keyboard focus. Never silently discard a page or share it with another project.
3. **19.3 · Enterprise configuration.** Accept reviewed, exact origins, account policies and environment mappings from a private desktop build. Keep login data separate. Support managed-browser-only sites.
4. **19.4 · Agent awareness.** Give Maya a small, current account of available provider tools. Separate installation, authorized access and observed evidence. No implicit tool calls or new permissions.
5. **19.5 · Environments.** Keep production visible when following operational evidence. Avoid guessing from an agent’s wording. Make the intended destination and risk clear.
6. **19.6 · Downstream validation.** Exercise a fictional release across all four surfaces, isolation, navigation, failures, keyboard and reduced motion. Supply private setup and managed Mac acceptance checks in the [build contract](docs/ELECTRON-BUILD.md).

### 20. Architecture, atmosphere and life

**Implemented.** [Tour all six terraces and review the measurements](docs/TERRACES.md). Cascadia and Kyoto set the direction for SoCal, New England, Venice and Cape Town. Each visit uses the existing office camera and preserves the working floor plan. The outdoor seats are scenic. New agents and assignments still go through the existing desk and planning controls.

1. **20.1 · Floor plans.** Give regional spaces their own footprints, landings, transitions, structural supports and clear circulation. Keep generated rooms, user layouts, stairs, upper floors and picking in agreement. **Revised.** One outline now carries the recessed garden court, a wraparound walk, the entrance and a rounded café bay with a sunken lounge. See [how it is built](docs/ARCHITECTURE.md) and [the footprint tests](test/footprint.test.mjs).
2. **20.2 · Cascadia.** Rebuild the indoor hearth and sheltered cedar lounge. Shape the stonework, upholstery, logs and changing firelight. Let a person tend the fire.
3. **20.3 · Kyoto.** Make the pond part of a garden with a timber veranda, a crossing that leads somewhere, layered banks, water and living koi.
4. **20.4 · Regional architecture.** Distinguish a sun terrace, coastal reading room, Venetian loggia and granite cove. Carry materials into the rooms and outer views.
5. **20.5 · Materials and light.** Share edge treatments, grain, soft textiles, contact shading and weather-aware lighting within measured render budgets. **Extended.** Climbing plants are grown, regional railings come from joinery rules, and the picture gains distance-softened shadows, contact shade, real sunbeams, backlit leaves, pond light, petals and a color finish. See [how they work](docs/ARCHITECTURE.md#growth-joinery-and-light) and [what each one changes](docs/TERRACES.md#rendering-comparisons). Still open: a slower graphics card and a physical phone.
6. **20.6 · Interaction.** Make places useful through direct gestures, including a seat, an empty desk, the planning board, fire and water. Preserve keyboard access and provider authority. A visit never creates work or slows a reply.
7. **20.7 · People and wildlife.** Refine weight, contact, seated and idle motion, clothing, appearance variety and animal behavior. Fit movement to the surroundings.
8. **20.8 · Acceptance.** Compare normal, close, low and whole-building views, daylight and dusk, seasons, narrow and populated plans, navigation, reduced motion and performance. Publish the demo, evidence, limitations and guide.

### 21. Life on the terraces

**In progress.** Fix the view from below first. Then let people use the [six terraces](docs/TERRACES.md) for breaks, conversations and focused work. Keep the quiet pace of a real office. Someone can always reach an agent immediately, wherever the character happens to be.

**What works now.** Near terrain, supports and rooms share one depth buffer. The courtyard is recessed, and a curved walk goes around it and joins the café on every storey. In the animated example, choose **Terrace break** or **Terrace review** in dry weather. In a connected office, a worker who has been idle for 20 seconds may step out alone, and a new request calls them back at once. An observed review, or a lasting exchange between two people, can move outside in dry weather. In a review, the author explains a page of a shared notebook, the reviewer points at it and both agree. Following a colleague to another floor ends on that floor’s terrace. Press **S** to look out from a free seat. The [rendering comparisons](docs/TERRACES.md#rendering-comparisons) record what was adopted and what was dropped. See [what was checked](docs/TERRACES.md#milestone-21-checks).

**Still open.** Live breaks, exchanges and lift visits have been tested only with simulated sessions, including a full lift visit in a connected office. Try them with a real provider and on a physical phone. [Memory](docs/TERRACES.md#memory-over-a-long-day) settles close to Milestone 20.

**First scene to prove.** In Cascadia, Iris takes a break, leaves her desk with a mug, steps down and settles by the fire. A review request arrives. Her status changes immediately. Select her or her assigned desk to open the same conversation while she puts down the mug. Later, two colleagues look over a shared change at the upstairs tea table. A quick reply can arrive before either person stands up.

#### 21.1 · Fix depth and ground contact

- Save repeatable camera sweeps from desk height down to the lowest pitch and back, orbiting past both front corners. Capture the entrance railing, a foreground tree, the Kyoto pond piers and the hill behind them in floor and building views. Include a lift ride and a building with unequal floor widths.
- [Room](public/scene.js) and [building](public/building.js) rendering both clear depth after drawing the exterior. Test this suspected cause with depth visualizations. Compare shared depth for opaque near geometry with an exterior depth pass. Keep the distant panorama separate. Check transparent foliage, glass, water, lift compositing and picking against the same visible surfaces.
- Independently compare the hill’s maximum building footprint with the active floor’s actual threshold, braces and pier positions. Anchor supports to the slope. Fade an obstructing foreground crown smoothly as a whole. Preserve the full camera range.
- **Pass when** near rails remain in front, distant supports disappear behind terrain, visible piers meet the ground, and trees never shear at a floor edge. Verify continuous motion and reverse travel across all six regions before adding effects.

#### 21.2 · Make places walkable

Generate a recessed courtyard and a continuous, curved walk that wraps the building from the garden to the café. Let the available frontage, furnishings and circulation determine where the floor changes level. Carry trim, railings, foundations and planting through the threshold. Check the result from overhead and eye level across team sizes, upper floors and custom layouts.

Extend the [terrace plan](public/veranda-plan.js) with entrances, walkable surfaces, seat heights, facing directions, prop locations, obstacles and capacity. Use the physical storey and actual deck scale. Join the existing [indoor routes](public/blocking.js) at a clear threshold. Sample the cedar step and Kyoto’s curved bridge for foot placement, body height and contact shadows. Keep labels, camera targets and picking attached to the moving person.

Reserve seats and narrow crossings briefly. Stagger arrivals, let someone yield and release reservations on departure, interruption, layout changes or disconnect. If the route or destination is unavailable, stay indoors. A terrace seat never changes desk ownership or creates another worker.

#### 21.3 · Give visits a purpose

1. **Breaks.** Start with one occasional, interruptible visit by a genuinely idle worker. Let them glance toward the destination, rise, walk, settle and return. Vary dwell time and respect weather. Someone waiting for permission or a teammate stays visibly available.
2. **Conversations.** Use observed exchanges for live scenes. A fast handoff gets a glance or a short message cue. A sustained exchange can bring two people together. For different floors, use the lift only when the visit still makes sense. Never delay delivery or invent dialogue.
3. **Working sessions.** For an existing joint review, reserve compatible places around a shared surface. Stage a notebook, a pointing gesture and a listening turn. Keep the actual work in the original conversation. End the illustration when the work changes. No additional model calls, prompts or transcript copies.
4. **Interaction.** Keep **V** for visiting and **F** for the fire or water. Offer a contextual invitation on suitable seating and a keyboard equivalent. Preserve manual camera control, quiet view, reduced motion and immediate access to pending decisions. Script examples only in the fictional demo.

#### 21.4 · Give each region a rhythm

| Place | First visit to animate |
| --- | --- |
| Cascadia | A mug by the fire, then a two-person review over tea upstairs |
| Kyoto | A single-file crossing, a pause to watch koi and a quiet tea-room conversation |
| SoCal | A stretch by the fountain and a standing conversation in the shade |
| New England | Reading in the Adirondack chair and sharing notes at the porch table |
| Venice | A canal-side check-in followed by a café working session |
| Cape Town | A lookout break beside the penguins and focused work upstairs |

#### 21.5 · Compare rendering improvements

Keep matched before-and-after views. Adopt each technique only where the improvement is visible at normal scale and preserves readability and frame pacing.

| Technique | First experiment |
| --- | --- |
| Shape grammar and space colonization | Extend regional building rules with circulation constraints. Test seeded branch growth on one Kyoto maple, keeping windows and paths clear. |
| Instancing, PBR textures and translucency | Reuse existing batches and instancing. Compare subtle wood grain, stone roughness, fabric weave and backlit leaves under changing light. |
| Soft shadows and ambient occlusion | Retain filtered shadows. Test local contact shading beneath feet, furniture and piers before considering a full-screen pass. |
| Refractive water and caustics | Build on the existing ripples and caustic pattern. Test shallow refraction over stones and koi, keeping the bridge and shore stable. |
| Volumetric light, petals and cinematic color | Extend existing window shafts, cloud shade, floating petals and ACES tone mapping. Compare mist, sparse drifting blossoms and restrained dusk warmth. Keep text, skin tones and alert colors legible. |

#### 21.6 · Release checks

Exercise narrow, crowded and edited layouts, blocked paths, simultaneous arrivals, urgent interruptions, region changes and reduced motion. Check that an agent appears only once and both character and desk open the correct session. Compare desktop and phone captures, draw calls, frame times and memory against Milestone 20. Publish the fictional visits, measurements and guide together. Report simulated and verified live behavior separately.

### 22. Bring your working day with you

**In progress.** Most people arrive with work already under way: several repositories, half-finished branches and weeks of conversations in Claude Code, Codex or Copilot. The office has to meet them there. An **office** is one working context, like a workspace in an editor. It has a main folder, the related folders you add and the people you talk to about them. Projects that share a day share an office. Unrelated work gets its own.

**What works now.** 22.1 to 22.7 are implemented and tested with simulated providers. [Bring in your work](docs/WORKSPACES.md#bring-in-work-youve-already-started) opens from the first visit and from Conversations. The [browser walkthrough](scripts/check-bring.mjs) covers a workspace file, four folders, two providers, a failed listing, a chat that changes, a restart of the page and a moved folder, on desktop and phone sizes. The [desk walkthrough](scripts/check-desk-invitations.mjs) covers an empty desk’s offer, expanding and searching its list, a chat still open elsewhere, away people after a reload and returning to one. The [office walkthrough](scripts/check-offices.mjs) names an office with three folders, allows Git in one, walks the folder round and the standup, then restarts and finds the same people and folders. The [front door check](scripts/check-front-door.mjs) opens the real desktop app on Windows for a first launch, a return, a launch with reopening turned off, an office reopened by name and a named folder that was replaced. The [campus walkthrough](scripts/check-campus.mjs) sails between two harbors, follows a request to the second, chooses open ground, copies another office’s look and puts it back, then uses the letterbox, the sign and the path. The [scene controls walkthrough](scripts/check-scene-controls.mjs) rides the lift by pointer, touch and keyboard, finds a request and news in a tall building, starts a standup from the table and measures open ground filling and draining, with and without motion. The [desk marks walkthrough](scripts/check-desk-marks.mjs) follows stopped turns, reported checks and one completed reply from the desk to the visit that clears them. All of them use simulated providers and pickers. Real provider histories, the native dialogs, the packaged app and a managed Mac are not yet tested.

**What was in the way.** Every safeguard existed, but arriving took one trip per folder, per provider and per conversation. A linked folder lasted for one visit unless a separate box was checked. A chat without a custom title showed only a date. Nothing showed what someone already had.

1. **22.1 · Gather the folders.** Choose several folders at once, or pick a VS Code `.code-workspace` file and confirm the exact list it names. Folders added this way are remembered with the office. Never scan a parent, follow a remote entry or add a folder the person has not seen.
2. **22.2 · See what you already have.** One request looks across the chosen folders and providers. Show titles, dates, branches and folders. Never show prompts or replies. Claude Code’s list is read locally. Codex and Copilot still need a review of the exact program and folders, because listing starts them.
3. **22.3 · Give several people a desk.** Tick the conversations that matter today. Each gets a name, a desk and a task label from its title. Saving a link opens nothing and sends nothing. Each chat still needs its original client closed and its own folder review before it resumes.
4. **22.4 · Walk in to your team.** Show the people you brought in at their desks before they are connected, clearly marked as away. Group people by folder. Selecting someone starts the same reviewed resume.
   - **The desk is the way in.** Rest the pointer on an empty desk, tap it or reach it with the keyboard and it offers a seat: a chat you already started in one of this office’s folders, or someone new. The choice belongs to that desk, so there is no separate menu to learn. A new control in the panel is a last resort.
   - **Hovering only shows what the office already knows.** Expanding the list is the request that reads Claude Code’s local titles, for the folders this office holds. Codex and Copilot keep their own review. Nothing starts, sends or saves until a chat is chosen, and that chat still gets its folder review.
   - **Away is visible without looking busy.** Someone saved to a desk leaves a shawl on the chair and a quiet name tag. They are never counted as seated, spoken for in a standup or drawn as a character. A desk that fills up belongs to whoever is there.
   - **Work opens first.** The desktop app returns to the last office. With none to return to, it opens an empty office that asks where you work. The example is a place to visit, not the front door. A login launch still opens no project.
5. **22.5 · Carry it through the day.** Give an office a name and reopen it whole, including after a restart. Let the morning return and the standup cover every folder. Offer Git review and activity watching in an added folder as a separate, explicit choice, because that widens what the office may read.
   - **Naming is what saves it.** There is no separate save command or office file to manage. A name on the door keeps the main folder, the added folders and the people at their desks. Clearing the name stops keeping it. Forgetting an office leaves every file and conversation alone.
   - **The day starts with the office, not a folder.** The front door lists named offices first. Opening one after a night away brings the same morning return a retained office gets.
   - **One round covers every folder.** Recent activity lists people under the folder they work in, with a branch and a count of changed files where Git is allowed. The standup finishes one folder before starting the next, after anything urgent. It says which folders nobody is in from, and never speaks for someone who is away.
   - **Reading is asked for one folder and one purpose at a time.** Checking Git and showing agent activity are separate boxes. The desktop app confirms each one against the full path. Taking one back applies to the next read. Neither grants commits, branches, worktrees or a team assignment.
6. **22.6 · The place is the menu.** Prefer something in the scene to another button. Each object has one meaning, says what it does when you point at it and always has a keyboard or menu route as well.
   - **Every office has a building.** Six share a harbor, with open ground and Headquarters. A boat sails to the next six. Up to 24 named offices are kept.
   - **Open ground starts a project.** A faint outline stands where the next office would go and fills in as you consider it. Choosing it opens the folder picker. It is drawn in the landscape the new office will start in, one the campus uses least. An office that already has settings keeps them.
   - **Offices can match.** Light & landscape shows a postcard of each other office. Choosing one copies its landscape, light, room shape and furnishings. Desks, people, roles, names and conversations stay. **Put it back** undoes the whole visit, however many were tried.
   - **The front steps answer.** The path and the moored boat lead to campus. The letterbox raises its flag when someone needs you and leads to them, and otherwise opens recent activity. The board carries the office’s name and is where you give it one.
   - **Tools wait in the corner.** With a mouse, the camera’s buttons fade until the pointer or keyboard reaches them. Touch screens keep them.
   - **The lift is the floor control.** It waits beside any building with two or more floors and shows which one you are on. Pointing at it, tapping it or tabbing to it offers the nearest floors by name and marks one where somebody needs you.
   - **The table calls the standup.** A bubble over it counts the updates waiting. With none, there is no bubble.
   - **Things answer.** Open ground fills like rising water and drains when you leave. Open water ripples behind the pointer. The table, turntable, coffee counter, lift, letterbox flag and boat give a little when pointed at. Nothing is chosen by it, and reduced motion keeps it all still.
   - **Copies rest.** With a mouse, the side panel’s floor arrows and **Standup** button fade while the room shows its own. They return when the pointer or keyboard reaches the panel. Touch screens keep them.
   - **Next candidates.** Compare the clock on the wall with the time control. Watch whether people find the lift and the table before removing the buttons they stand in for.
7. **22.7 · The room answers real work.** A desk shows what is new there since you last visited. Each object has one meaning.
   - **The lamp means there is something to read.** It warms when a reply completes or an observed turn ends while you are elsewhere. It goes out when you visit or when work resumes. An error, an interrupted turn or a helper does not light it.
   - **The vase shows the last reported checks.** The bud opens with a few petals after a reported pass and droops after a reported failure. A visit resets it. Only an explicit result counts. A host does not say whether a test run passed, so running tests never opens a flower.
   - **Words say the same.** The roster and the name in the room carry **New reply**, **Turn ended** or the reported result, so nothing depends on color or motion.
   - **Opening the office is not news.** The first reading is the starting point. Marks live in the window and are not saved.
   - **The lift tells you where to look.** A gold dot on its lamp means something is new on another floor, and an amber number means someone there needs you. Each floor’s button says what it is, and so does the full list of floors. When they don’t all fit, whoever is waiting comes first, then the floors next door, then anything new.
   - **Subagents share their lead’s desk.** They have no desk, name or face. The lead’s name tag carries a count and a bubble says what they are doing. A request from a helper turns the lead amber once. Fifteen helpers leave the floors, desks and names as they were. A teammate you can message keeps a desk.
   - **A lantern reports the pull request.** While you follow one, a paper lantern hangs beside the office’s sign with a tick, an exclamation mark, dots or a dash. It belongs to the office, so it credits nobody at a desk. Choosing it opens the review. With nothing followed, there is no lantern.

**Pass when** someone with three repositories and a dozen old chats can reach the right conversation in the right folder within a few minutes, without copying history, exposing a transcript or starting an agent by accident. Test cancelled pickers, missing folders, a folder that moved, a chat still open elsewhere, a full Recent list, no provider and a narrow screen. Record simulated and live provider results separately.

### 23. Step inside

**Built and checked with simulated providers.** A live provider, a real phone, a real controller, a Mac, a laptop with integrated graphics and mouse capture in the desktop window are still to be tried. Press **I** and the camera comes down to standing height in the office you already have. The [approved plan](docs/STEP-INSIDE-PLAN.md) has every rule and edge case. The view from above stays the default, and nothing is only available inside. Walking up to someone never starts a conversation, sends anything or approves anything.

1. **23.1 · Walk one floor.** Go in and out, walk the ground floor and terrace, stop at what is drawn, and see a roof, glazing and sky in every direction.
2. **23.2 · Talk and help.** Open a conversation by facing someone, see who needs you, go straight to them and read the request. A held key never answers it.
3. **23.3 · Live in it.** Coffee, the cat, a seat, records, the fire, the bowls, the boards and an empty desk. None of it changes what an agent is reported to be doing.
4. **23.4 · Every floor and the garden.** Walk into the lift and press its own up and down buttons, walk the upper terraces and take the path to the water. A ten-floor ride is checked while people come and go.
5. **23.5 · Everyone and everywhere.** Phone, controller, comfort settings, screen reader and mouse capture in the desktop app. The visit to someone waiting is checked by touch, by keyboard alone, with reduced motion and with a controller.
6. **23.6 · Headquarters.** Cross by boat, climb to reception, meet the four hosts and come home, by hand or because someone at the office asks.

**Close up.** Most surfaces were made to be seen from above, so they are being finished for someone standing beside them. A floor with another floor over it now has a real ceiling in each landscape's own style, and only the top floor looks up at the sky. Garden steps, meadow, sand, snow, trees, shrubs, rugs, cushions and the roof timber gain detail that fades with distance. The lift has a parquet floor and a lit, slatted ceiling. **B** takes you back to where you stood before **N** or **G** took you away. Headquarters' storeys are drawn from its balconies and bridges, with a real balustrade at each open edge.

**A simulated workday.** `scripts/check-workday.mjs` plays a fictional day of eight hours, about 42,000 signals and 37 people, to the real server and hook journal. One visitor runs errands on foot and compares the office with the day's own record every seven minutes. It found lost signals, freezes of up to two seconds and a sofa that stood people up. All three are fixed. It also showed that about half the requests outlasted the five minutes a quiet desk was kept, so somebody waiting now keeps their desk and marker until they are answered or leave. **Already handled** turns off the light for a request that was settled where the office couldn't see it. Nothing here ran a real provider.

**The real Claude Code program.** On December 25, 2026, the desktop app ran the installed Claude Code 2.1.346 against a made-up model on the same computer. Real hooks behaved differently from the simulated ones: helpers run in the background, their lead finishes its turn while they wait, and one request is reported twice. A waiting helper could lose its light and one request could count as two. Both are fixed. The trial also found two people with one name, a failed turn that didn’t say why, and saved conversations and history that went missing when a Windows folder setting used forward slashes. A real account is still to be tried. The one available was refused over its plan. A session that is killed sends no word, so its request stays until **Already handled**.

**Bodies.** People hold up at arm's length. Shoulders and hips have joints of their own, so a raised arm lifts the shoulder and a bent knee stays one piece of cloth. Everybody has the same jointed fingers as the visitor, in their own skin tone, with nails and paler palms. Hair grows from a crown to a real nape. Wool shows its stitches, trousers their twill and hair its strands, and all of it fades with distance. The cats have fur to match.

**Planting.** Firs have drooping boughs, shrubs have many soft leaves and planters hold clumps instead of blobs. Snow settles on top and leaves some green showing. Roof trees, the campus, window plants and every orange tree have the same leaves. Kyoto’s pond garden has a winter.

**Timber, hands and faces.** One ash grain runs through floors, ceilings and furniture, and chairs are woven like the sofa. Outdoor rails, signs and benches show the grain of the wood they were cut from. Hands hang relaxed until they have something to do. Backs round over a keyboard, necks bend and shoulders lift with an arm. New names are dealt across all sixteen faces, so people who arrive together no longer look alike.

### 24. Read what they made

**24.1 to 24.3 are built and checked with made-up projects.** A real provider’s own reports, a Mac and a signed-in Claude or ChatGPT page are still to be tried. Agents leave plans, notes and small pages behind. Those should open where the conversation is, the way tickets and pull requests already do.

1. **24.1 · Open a page from the project.** A file name in a reply opens Markdown, HTML or a picture beside the chat, set aside and picked up like any other page. The office reads only the folder that desk works in, or one you connected yourself.
2. **24.2 · The bookcase holds them.** Choose the bookcase from above, walk up to it or press **D** to see what the folder has to read, newest first.
3. **24.3 · Pages people share.** A shared Claude page or ChatGPT canvas opens in the desktop app’s window by its exact address. Anything that needs another site still goes to the browser.

**Pass when** a page written by an agent can be read and used without leaving the office, and a hostile one can’t reach the office, the network or anything outside its folder. Record made-up and live results separately.

### 25. The same reach as a terminal

**25.1 and 25.2 are built.** An agent at a desk should be able to do what it can do in a terminal.

1. **25.1 · Connectors can ask.** Forms, confirmations and web pages from a connector appear at the desk, and so does Codex’s permission to use a connector’s tool. Checked with the real Claude Code, a made-up connector and a made-up model. Codex is checked with simulated messages only.
2. **25.2 · Work in the cloud.** Keep a Claude cloud session’s link, open it and send it a message. A kite marks that one is saved. The real Claude Code correctly refused a made-up session. No real one has been used.
3. **25.3 · Continue a cloud session at a desk.** Today this takes one command in a terminal. Try it with a real session before the office runs it.

**Pass when** one real connector and one real cloud session have each been used for a piece of work without opening a terminal.

### 26. People stay at their desks

**Built.** A desk should be as dependable as a terminal window. Checked with the real Claude Code 2.1.346 and a made-up model on the same computer. No real model reply has been checked.

1. **26.1 · Auto by default.** Claude Code conversations start in its auto mode, in and out of teams. The provider still decides what needs a person. Bypass stays unavailable. When auto isn’t allowed, Claude asks first and the desk says so.
2. **26.2 · Nobody is sent home by mistake.** An agent can change folder or plan without ending its conversation. A program that stops is reopened once in place, and a slow folder check no longer closes anyone.
3. **26.3 · Back after a restart.** Whoever was open returns to the same desk when the project opens. This is a deliberate change in authority: a folder and application you already trusted can start again without another trust screen. Ending a conversation is what sends someone home.
4. **26.4 · Quiet terminals stay seated.** A watched session keeps its desk between messages and leaves when it ends. [Milestone 28](#28-right-where-you-were) replaced the four-hour limit.

**Pass when** a full day of ordinary work ends with everyone still at the desk where they started.

### 27. Sign in the way your company does

**Built.** GitHub and Jira should open in the office for people whose company uses Okta or another sign-in page. Reported from a company build, where every redirect and pop-up was refused.

1. **27.1 · Follow the sign-in.** The office asks before going to an unfamiliar sign-in page, names the exact address and remembers the answer for Work or Personal. Pop-ups open as sealed windows. This is a deliberate change in authority: a person can now let a page leave its own site, only to sign in.
2. **27.2 · Jira Cloud.** Any Jira Cloud address loads fully and signs in through Atlassian without setup.
3. **27.3 · Company builds decide.** A reviewed list can name the only sign-in pages allowed, and then nobody is asked.

Checked with made-up companies over real HTTPS on one computer. The public GitHub and Atlassian sign-in pages and a public Jira Cloud issue were opened without an account. No real company sign-in, MFA, Okta Verify or passkey has been tried.

**Pass when** someone signs in to GitHub and Jira through their company in the office, and is still signed in the next day.

### 28. Right where you were

**Built.** Agents still dropped out of their seats, or everyone turned “Offline” at once, and closing the app always warned that conversations would end. A desk now belongs to its person until somebody ends the conversation.

1. **28.1 · A drop never empties a desk.** The person stays, the conversation stays readable, and the office reconnects by itself a few times. After that, writing to them reconnects. Unconfirmed messages, answers and interruptions are reported and never repeated. A folder that is gone still closes its conversations.
2. **28.2 · One missed check isn’t news.** The page waits for three misses in a row before it calls anything offline.
3. **28.3 · Send home.** Watched terminal sessions keep their desk for the twelve hours the activity log covers. A person can free one sooner.
4. **28.4 · Close without a warning.** The open desk and unsent text are kept as you go, so they also survive a reload or a crash. This is a deliberate change in what is stored: unsent text in saved conversations now reaches a private local file without being asked. The app asks only when something would really be lost, and can finish running replies first.

Checked with made-up agents: the desktop app closed during a reply, finished it, and opened again at the same desk with the same unsent text. No real provider has been closed and reopened this way yet.

**Pass when** a week of closing the app at the end of the day never costs a desk, a sentence or a second look at a warning.

### 29. Fresh tools, same desks

**Built.** Providers update often. A conversation should move to the new version without anybody noticing, use a new model only when its person says so, and accept the same slash commands as the terminal.

1. **29.1 · Update in place.** The office notices a new version and moves one resting person at a time, keeping the desk, history and unsent text. Nobody is moved while working, waiting or running something in the background.
2. **29.2 · Current model lists.** New conversations offer the models each provider last reported here.
3. **29.3 · Models change by choice.** An update never changes the model of an open or saved conversation while the earlier model is still offered. A quiet note says when a newer version of someone’s model is here, and offers to move them.
4. **29.4 · Commands of their own.** Type **/** for the commands of the agent at that desk. **Tab** completes, and a finished command is marked. The office carries out **/clear** and **/model**, and gives Codex the requests behind **/compact**, **/review** and **/rename**.

Checked with the real Claude Code 2.1.346 and a made-up model on this computer: compact, rename, context, clear, model and a simulated version change. No message reached a real model. Codex and Copilot were checked only with made-up providers that follow their published protocols.

**Pass when** a provider update and a new model both arrive during a working week, and nobody has to restart the office or explain their task again.

### 30. Bring your work home

**30.1–30.4 · Implemented for desktop preview, acceptance in progress.** [Implementation brief, examples and release checks](docs/BRING-YOUR-WORK-HOME.md). Open Garden Office midway through a working day. Maya helps you put existing sessions in the right buildings. Keep the terminal within reach from any office view and come back to the same conversation when you hide it.

1. **30.1 · Let Maya organize existing work.** Extend **Bring in your work** to the front door, Reception and an open office. Discover supported live sessions separately from recent history, match verified checkouts to offices locally and show what could not be checked. Let Maya use the chosen provider for ambiguous cases with permission. Adjust the proposal in conversation and approve the arrangement once. Keep the original host in charge until a separate, verified transfer.
2. **30.2 · A terminal within reach.** A quiet desktop drawer follows the selected desk for new shells. Support tabs, splits, search, clipboard, shell history, expansion and keyboard access. Hiding the drawer keeps processes running. Opening a view never launches a shell by itself.
3. **30.3 · Move between a person and their terminal.** Offer a desk for a verified agent started in a shell. Return to the exact pane when available, open a new shell in the desk folder or focus a verified external host. Hand a selected excerpt to Maya or a teammate as an editable draft. Keep one writer per thread.
4. **30.4 · Learn the routine.** Remember reviewed corrections locally. Offer new arrivals quietly. Allow automatic display of verified matches only within an explicitly approved rule. Make it easy to undo, pause or forget.

**Change in authority.** Discovery across approved offices, optional sharing of selected metadata with Maya's provider, local shell execution and ongoing observation are separate decisions. Organizing desks grants none of the others. The terminal runs as the desktop user and is never an agent tool. Keep real discovery and process access out of the web viewer, shared pages and public demo.

**Pass when** someone brings six existing conversations into two offices, corrects one placement, finds the right person from HQ, uses a CLI beside the conversation, shares one reviewed excerpt, then returns after a restart without duplicate agents, lost drafts or replayed input. Verify a new arrival and a revoked rule. Report simulated, packaged and live results separately. See the [release checklist](docs/BRING-YOUR-WORK-HOME.md#release-checklist).

## Pixel Agents coverage

Use the [dated capability checklist](docs/EVERYDAY.md#pixel-agents-checklist) to track open work. Track the [documented features](https://github.com/pixel-agents-hq/pixel-agents#features) and [v1.7 workflows](https://github.com/pixel-agents-hq/pixel-agents/releases/tag/v1.7.0) as a functional target. Recheck the reference at each release. Record remaining gaps explicitly.

| Capability | Target milestone |
| --- | --- |
| Launch, model choice, attachments, questions, permissions, context and usage | 1 |
| Directory defaults, all-session discovery, familiar characters, recent conversations and resume | 2, 22, 30.1 |
| Helpers, teammate communication, cross-project launches and scoped office tools | 3 |
| Worktree lifecycle, file handling, command output and optional in-office shell access | 4, 30.2–30.3 |
| Layout export and import, custom assets, interactive furniture, character tools, radio, tutorial and private mobile use | 5 |

Include opt-in, revocable office tools for inspecting the team, arranging a room, requesting a visit and launching authorized helpers. Allow people to choose read and write access by capability. Undo layout changes independently of agent work.

An embedded shell can serve an advanced task. It must never be required to talk to an agent. A full code editor and an editor extension are secondary to completing work through conversation. Keep the existing VS Code launcher optional. The goal is equivalent capability with the Garden Office interaction model and original artwork.

## Engineering and release rules

1. **One interface, provider-owned execution.** Keep Claude Code and Codex behind separate adapters. Target [Claude interaction controls](https://platform.claude.com/docs/en/agent-sdk/user-input) and [Codex app-server requests](https://developers.openai.com/codex/app-server/). Keep provider credentials, model execution, tool rules and permission enforcement with the provider. Surface any limitations before a person starts work.
2. **Identity before action.** Bind project, checkout, provider, native thread, turn and pending request. Character names and desk positions are display choices. Treat provider text and tool output as untrusted data. Never execute a pasted command or grant a permission because an agent requested it in a message.
3. **Private by default.** The observer stores categories only. Keep conversation content, drafts and attachments out of telemetry, postcards and public demos. Prefer provider history and explicit local resume links. Explain retention before saving more. Each coworker has an independent office. Shared buildings, company identity, Teams, Slack, webhooks and hosted workers belong to a separate [private deployment track](docs/SELF-REVIEW.md).
4. **Show evidence.** Test provider adapters with disposable fixtures and exercise the real UI. Record live provider results separately. Verify cancellations, denial, budget races, reload, stale identities and bad connections. Run CI, check the packaged app and verify the hosted demo against the published revision. Keep the demo isolated from live work.
5. **Keep this document current.** At each milestone update the baseline, next milestone, evidence and outstanding gaps. Put detailed experiments in the notebook. Changes to product scope or authority belong here before implementation.
