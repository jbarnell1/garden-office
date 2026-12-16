# Garden Office · Design notebook

**[The product plan](PLAN.md) governs new work.** This notebook preserves early experiments and the assumptions behind the observer release. The earlier decisions about returning to another app, deferring messaging and limiting the office to observation have been superseded.

[Current user guide](docs/GUIDE.md) · [Overnight returns](#coming-back-the-next-morning) · [Ticket workflow](#ticket-driven-teams) · [MCP decision](#who-owns-the-conversation) · [Add a proposal](#add-a-proposal)

When I return to the office, I want to know **who needs me**, **what changed**, and **where to pick up**. I should be able to answer the first question without opening anything.

| When | What to build | How to tell it helped |
| --- | --- | --- |
| Available | A return standup for short breaks and a compact morning view when history is incomplete | One glance finds the open decision. Missing time is clear. |
| Available | Character details, optional ticket keys and reported review stages, reliable jumps back to work | A person can identify the change and reach the right host without hunting through tabs. |
| Available | [Project switching](docs/DESKTOP.md#switch-project-offices) in the desktop shell | Switching stops the previous reader. Returning to the same set of checkouts can offer a short standup for activity while away. |
| Next to test | Confirmed handoffs across projects | A person can follow work across projects without mixing identities or permissions. |
| Revised | In-office conversations and delegated teams | See the [build sequence](PLAN.md#build-order) for delivery and acceptance tests. |

## Try the current build

[Open the morning demo](https://jbarnell1.github.io/garden-office/#morning) or [connect a local checkout](docs/CONNECT.md#one-office-for-linked-git-worktrees). Each session gets a character. Multiple agents can share one worktree and see the same ticket key. Their previews show the count. This keeps the floor plan intact even when work switches branches.

The scenarios below describe design intent. In this build, **History** holds the full timeline. **Recent activity** shows the compact summary. **Check in host** keeps uncertain requests separate from fresh ones. [Reported stages](docs/STATUS.md) come from voluntary desk notes. [Claude Code](docs/USAGE.md) can show context and shared usage. The optional [Codex chat directory](docs/CODEX.md) connects desks to recent conversations, keeps [local labels](docs/CODEX.md#save-a-local-chat-label) tied to a specific chat and can show an account limit. [Registration by event](docs/CODEX.md#check-a-connection) separates the expected hooks in each checkout from evidence of a new signal. Per-chat Codex context, tracker access, remote control and MCP remain outside this release.

### Recent additions

- [Keyboard navigation](docs/GUIDE.md#keyboard-shortcuts) covers waiting desks, floors, history, light, and the return standup. During a replay, **J** and **K** move one caption at a time and **P** pauses. **M** silences landscape sounds and music.
- [Quiet view](docs/GUIDE.md#quiet-view) lets the office fill a spare screen. One amber request can lead to another floor. Closing a profile returns to your original camera and floor.
- [Watch active Claude Code sessions](docs/CONNECT.md#watch-claude-code-without-hooks) for a single checkout or try [Copilot CLI activity hooks](docs/CONNECT.md#copilot-cli-preview). The next field test is a real interrupted session in each host. Confirm stale and missing signals never become approval prompts.
- [Office postcards](docs/GUIDE.md#share-an-office-postcard) let people compare room designs in the public demo. A coworker sees the design with fictional occupants. Their own project and sessions stay separate.

## Coming back after lunch

Imagine two floors, eight workers and forty events since lunch. One approval is still waiting. The rest include repeated edits, a handoff and a review.

1. **At the door.** Your view stays where you left it. A warm light marks the upstairs window. The existing control reads **Finn needs approval**. You can go straight to Finn or choose **Standup · 2 updates**. No modal, sound or camera movement on return.
2. **At Finn’s desk.** One line says **Codex requested permission · 3 min ago**. The primary action takes you back to the linked host. The decision stays there. If the link is unavailable, show the host, project and last observed time.
3. **At the standup.** If you start the standup, the camera visits Maya. **Maya asked Theo to review the stairs.** A short glance across the room follows the handoff. Theo answers in a second caption, **The landing is clear.** These are illustrative desk notes. Without the notes, only report what the hooks establish. A fast exchange can play back as a memory while live work continues.
4. **Back to work.** Restore the previous view unless you chose a desk. Leave **History** available for a closer look. No ceremony when nothing material changed.

An unresolved request always has a direct path, even during playback. With several, show the highest priority and **+2 more**, with a compact list of just those requests one action away. With only routine reads and edits, leave the room alone.

### What earns space

| Surface | Include | Leave for later |
| --- | --- | --- |
| Room at rest | Existing poses, names and a single attention cue with an accessible label | Usage bars, counters on every desk, auto-opening panels |
| Written catch-up | Current approvals, direct questions and confirmed blockers requiring the user | Resolved requests, routine completions, uncertain failures |
| Return standup | One to three meaningful changes, one speaker and one short caption at a time | Repeated tool events, a roll call of unchanged desks |
| Character peek | What this worker is doing, when, and one or two useful facts | The whole event stream |
| Profile and history | Sources, timestamps, expandable recent actions, optional search and filters | Raw prompts, terminal capture and hidden model reasoning |

Keep the existing manual and scheduled standups. Offer the return edition via the same control after a genuine absence and fresh meaningful activity. Start with five minutes hidden as a tunable prototype assumption. A quick tab switch should be silent. On reopening a project use its last review and retained history. Avoid claiming full coverage after a gap. Coalesce daily and return invitations.

**Pacing experiment.** Aim for 10–20 seconds total. Use a glance or a typing cue for a brief exchange, a walk or lift for a sustained one. Never delay a live status to finish the animation. Give the person pause, next, skip, replay and a direct route to the source. Reduced motion keeps the camera fixed and lets the reader advance each caption. Support keyboard, touch and screen readers from the first pass.

## Coming back the next morning

You leave at 6 PM and return at 8 AM. Finn asked for permission at 7:58 AM. Another worker asked at 2 AM and has been silent since. **Only Finn gets a live attention cue.** The earlier question stays available as **Last seen at 2 AM · Check in host**. Silence cannot tell us whether anyone answered.

The ticket team proposed opening a written briefing automatically after a long absence. Try their grouping **on demand** instead. Keep the camera where it was. If a decision is waiting, the existing control goes straight to it. Beside it, offer **Morning check · Partial history**. Opening it reveals up to three collapsed groups, with the most urgent item first.

| Group | Example | Source |
| --- | --- | --- |
| Needs you | Finn needs approval · GARDEN-12 | Fresh host request |
| Ready for review | Desk 3 reported ready · 2h ago | Voluntary stage note |
| Blocked | Desk 5 reported a blocker · 45m ago | Voluntary stage note |

Hide empty groups. Keep older uncertain requests under **Check in host** within the detail view, outside the live count. Show a short explanation such as **Earlier activity may be missing · Oldest saved signal 2:00 AM**. If nothing survived, say **No recent history available**. Never infer that everything finished. Offer a short standup for the retained moments if useful. Skip the invitation when all it could do is repeat the list.

**Copy as text** previews selected rows with their source, age and coverage warning. Exclude private note bodies, paths and identifiers by default. Copy only on request. The person chooses whether and where to share.

<details>
<summary>Why the morning view needs a separate test</summary>

The [event feed](observer/index.mjs) returns up to 600 signals and the [desk board](observer/status.mjs) up to 120 notes, each within 12 hours. Both can lose older context sooner. The [review marker](lib/checkin.mjs) also expires after 12 hours. A missing marker alone cannot distinguish a first visit from an overnight return. The [session view](public/core.js) marks waiting signals stale after five minutes.

Test a fourteen-hour absence, a busy hour exceeding either cap, and a first visit with no marker. Use known absence or truncation evidence to explain gaps. The oldest surviving event only tells us what we saved. If unsure, offer **Recent activity** without claiming a complete interval or a known absence. Keep retention unchanged for the trial. If important decisions usually disappear overnight, resolve that issue before expanding the briefing.

</details>

## First build · turn the journal into a short story

The [story selector](public/return-story.js) picks up to three moments from existing events and voluntary notes. With the same inputs and time, it produces the same story. See the [selection tests](test/return-story.test.mjs) and [studio workflow tests](test/studio-workflow.test.mjs). No model calls, prompts or additional host permissions are needed.

<details>
<summary>Implementation checklist and test cases</summary>


- [x] Derive a small return summary from [journal groups](public/journal.js), [sanitized hook events](observer/events.mjs), notes and [reviewed IDs](lib/checkin.mjs). Group children under their parent. Keep session identity independent of current desk occupants. Attribute seat-only notes to the desk unless the author is known.
- [x] Use the same evidence for the standup and morning view. Keep the first pass useful with only host requests and existing notes. Add structured review groups once [stage reports](#ticket-driven-teams) exist. Never classify free text as a verified outcome.
- [x] Separate live attention from historical changes. Reconcile old requests against current state. A stop means a turn stopped. Only say a test passed, a file changed or a review finished when a source confirms it. On disconnect, label the last observation and suppress live urgency.
- [x] Collapse repeats. Prefer an explicit outcome or handoff over intermediate activity. Rank by consequence, then recency. Keep cause before effect within each story. Each caption retains the evidence IDs and time. A worker who left can be represented by a desk note without assigning their work to a replacement.
- [x] Feed a frozen selection into [the studio tour](public/standup.js) alongside the existing [current-roster recap](public/work.js). Keep polling while it plays. A new request immediately gets a quiet cue and a direct route. Preserve the remaining story if the user leaves to answer it.
- [x] Track seen, reviewed and resolved separately. Opening a standup or skipping it must never mark the entire journal read. Acknowledge only the items actually reviewed. A new event arriving mid-tour remains available. Only host evidence clears a live request.
- [x] Keep the full journal behind **History**. Rename ambiguous completion labels so a stopped turn cannot masquerade as a successful task. Use the same selection rules in the fictional Pages walkthrough and the local office.

**Regression checks for the next change.** Test zero changes, a burst of fifty edits, a resolved approval, a delayed duplicate, a new request mid-tour, a reused desk, a disconnected host and a return after history expired. With two floors and reduced motion, verify the user can find the one waiting worker without playing anything. Compare a screenshot of the idle room before and after. It should be equally quiet.

</details>

## Character details without a dashboard

Hover briefly, focus a worker from the keyboard or tap their name. Open a small anchored card that stays reachable while moving the pointer into it. Keep the current camera position until an explicit selection. Escape or a tap outside dismisses it. A second action opens the existing [profile](public/profile.js).

> **Iris** · Claude Code · model when known<br>
> Reviewing · last signal 18s ago<br>
> Context left 42% · Shared 5h limit 61% used<br>
> **Recent actions** · **Open session**

The figures are sample data. The first version can ship with host, model, current activity, age and up to three recent actions. Expand a parent to see known helpers and their states. Add optional metrics only after validating the source.

For a ticket team, prioritize **GARDEN-12 · Reported ready for review · 2h ago**. These two facts answer which change this is and whether it needs a person. Move usage details one action deeper when space is tight. Keep live approvals above any stage report.

| Fact | Candidate source and display rule |
| --- | --- |
| Context left | Per thread. [Claude Code status line](https://code.claude.com/docs/en/statusline) can expose `context_window.remaining_percentage`. [Codex App Server](https://learn.chatgpt.com/docs/app-server) reports active thread token usage. Validate its window and compaction semantics before showing a percentage. Never subtract lifetime tokens from a context window. |
| Subscription usage | Account-wide. Claude's status line can expose eligible `rate_limits` windows. Codex App Server documents `account/rateLimits/read` and updates. Include the window and reset time when available. Never charge the same shared quota to each agent. |
| Changes and checks | Show a file count, diff summary, PR state or test result only with an explicit source. A command invocation alone does not establish an outcome. |

The regular activity hooks do not supply those percentages. An optional Claude Code helper now reads a copy of the existing status line input. It discards raw input, limits readings to five minutes and leaves the original renderer in place. Require an equivalent read-only path for an **already running** session before adding another provider. Hide unavailable details. Show the last update time for stale values and avoid estimates. If access would require owning the session, leave the metric out. Never scan transcripts or store credentials to fill a card.

**Gate.** Try a known value, unknown model, missing quota, stale account, compaction and two sessions sharing one account. Confirm the card works on a small screen, never covers the selected face, and adds no permanent badges. Optional chimes for input or a stopped turn are off by default and respect quiet hours.

## Ticket-driven teams

These five proposals came from a ticket-driven team. Their team works on one branch, worktree and pull request per ticket. A lead delegates to workers, a fresh reviewer reads the PR independently, and a person approves every merge. The following experiments preserve that separation.

**First check the project boundary.** The [observer](docs/CONNECT.md) filters by connected directory. A sibling worktree outside it needs its own connection, and [desk boards](docs/STATUS.md) belong to individual project roots. The combined local view now supports explicitly selected siblings, each with its own hook configuration. Keep the boards separate and label each source. Never discover additional checkouts silently.

| Proposal | Smallest experiment | Keep it if |
| --- | --- | --- |
| 1 · Ticket key | Opt in per project. Match a key such as `GARDEN-12` against the current Git branch in the session’s worktree. Allow only the key into [observer events](observer/events.mjs). Show it on the peek and waiting cue. | The right worker is easier to identify. Revalidate on later signals and clear ambiguous, detached, changed or stale matches. Never keep the branch, path or title. |
| 2 · Review stages | Try four explicit [note kinds](docs/STATUS.md) named `checks`, `ready`, `rework` and `blocked`. Show one dated, reported stage. | People can distinguish a review request from a stopped turn without mistaking a report for verified CI or merge status. |
| 3 · Overnight review | Try the [morning check](#coming-back-the-next-morning) with grouped decisions, reviews and blockers, plus optional copying. | People find the first action quickly and can tell which hours may be missing. |
| 4 · Team preset | Compare **Assign desks** with an optional lead at the planning table, a configurable worker count and one review seat. | The team still prefers the preset after a week. Test a full floor. The [allocator](public/architect.js) fills free seats, so a reviewer label alone cannot guarantee a vacancy. |
| 5 · Known desk on launch | Combine [numbered seats](docs/CONNECT.md#optional-numbered-seats) and [terminal return](docs/RETURN.md) in one documented launch. | Two sessions land at their intended desks and both return to the correct host. Test a duplicate seat and a manual pin before promising placement. |

**How a report ages.** A check report needs an explicit pass or fail. It cannot make a PR ready by itself. A newer rework or blocker report supersedes ready for the same change. A branch switch, reused desk, conflicting identity or expired report removes the old stage from the peek. Preserve the historical note within normal retention. With only a seat number, report **Desk 3** and avoid attributing it to a particular worker or ticket. Notes never clear host requests.

**What stays with the team.** People move tickets and approve merges. A tracker tool already reconciles ticket and PR status. Keep tracker credentials, status reconciliation and ticket writes out of Garden Office. A fresh reviewer should receive the PR alone, without the author’s desk notes or an injected briefing.

## Who owns the conversation?

**Observer release behavior.** The host owns the conversation and every permission decision. An opt-in [Claude invitation](docs/INVITE.md) can start a local background session. The person at the desk can submit a message, read recent terminal output or stop that session. Garden Office can show relationships, offer a short history and take the user to the right session.

| Need | Existing path | Office responsibility |
| --- | --- | --- |
| Delegate, follow up and collect results in Codex | [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) | Show a confirmed parent and helper relationship. Route back to the owning thread. |
| Return findings or coordinate in Claude Code | [Subagents](https://code.claude.com/docs/en/sub-agents), [cross-session messages](https://code.claude.com/docs/en/cross-session-messaging) for eligible sessions, [agent teams](https://code.claude.com/docs/en/agent-teams) when enabled experimentally | Animate only observed exchanges. Never turn on experimental features for the user. |
| Share a decision between independent hosts | Try a user-selected PR or artifact link and the existing [local desk notes](docs/STATUS.md) | Show a voluntary handoff. A desk label is not proof of identity. Delivery, reading and acceptance are distinct. |

**Earlier MCP decision, superseded by [team delegation](PLAN.md#3-let-a-lead-run-a-team).** MCP could expose a small tool to both hosts. It would still need an agreement about which project, sender, recipient and content can cross the boundary. It does not make another agent's private results available by itself.

The ticket team found no missing exchange. The PR already carries the work across hosts, and preserving an independent review is intentional. If another workflow requires a handoff, try a short, redacted artifact reference in the same project. The recipient chooses to read it and replies through its normal workflow. Record what failed or required repeated manual copying. If this works, stop there.

Reconsider a narrowly scoped adapter only after repeated failures with supported host features and the notes path. Require explicit project opt-in, revocation, bounded retention and a clear sender preview. Start with reading selected references. Exclude automatic prompt injection, full result forwarding, terminal typing, approvals, session launching and a second task scheduler. Retire the adapter if native support covers the need.

## An office that maintains itself

The [always-on agent milestone](PLAN.md#6-always-on-agents) defines the in-office experience for a continuing assignment. The private pilot below is one deployment option.

**Proposed internal pilot.** [The maintenance loop](docs/SELF-REVIEW.md) starts with a real change to this project. A scout brings a primary source, a reviewer checks whether the idea fits the code, and a maintainer decides whether to try it. One approved experiment runs in its own checkout. An independent reviewer can decline it. A successful change can become a short, replayable story on an access-controlled site.

The first test should answer a practical question from [Anthropic’s report on scaling agents](https://www.anthropic.com/institute/scaling-agents). When more work happens in parallel, can the office show which checkouts overlap without making someone read every message? Show the source, the experiment and the decision at the relevant desks. An unchanged architecture is a valid outcome.

Keep scheduled reviews, approved HTTP destinations and authenticated chat intake in the hosting environment. The local viewer needs no company credentials. Begin with a static replay and a single team, then test outbound delivery, a single chat entry point and bounded handoffs in that order. Keep the public demo fictional and all company work in the private environment.

## Later experiments

These are candidates inspired in part by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents#features). Each should earn its place in a real workflow.

| Order | Try | Continue only if |
| --- | --- | --- |
| 1 · Continuity | Recent conversations by approved project, stable characters, worktree labels and supported host resume links. Extend [terminal shortcuts](docs/RETURN.md) where reliable. | A stale link never opens a different session. Explicitly connected projects remain the discovery boundary. |
| 2 · Work signals | [On-demand Git counts](docs/GUIDE.md#compare-checkouts) now show tracked paths in common between two connected checkouts. The [review desk](docs/GUIDE.md#check-a-pull-request) checks the PR head against the checkout before showing GitHub checks and review decisions. A fresh change to a followed PR can appear in a return standup. Compare it with the source after an interruption. Reserve Teams for confirmed handoffs. | A person can trace each cue to its source. No guessed conflicts or implied outbound messages. |
| 3 · Campus | Try [Campus](docs/GUIDE.md#visit-the-campus) with two projects and a shared checkout. Check whether people distinguish the last visit from a fresh reading. The [worktree directory](docs/GUIDE.md#find-a-desk) lights related windows across floors. The [desktop project menu](docs/DESKTOP.md#switch-project-offices) offers six session-only shortcuts. Keep checks on demand while testing cross-project visits. | A user can follow an actual handoff across projects with no accidental sharing. Coworker buildings remain outside v1. |
| 4 · Personal touches | [Knitwear and character preferences](docs/GUIDE.md#personalize-a-worker) are available. [Office postcards](docs/GUIDE.md#share-an-office-postcard) share a floor plan and scenery with a fictional crew. Try the furnishings, Marmalade’s reading break and [three instrumental scores](docs/LISTEN.md) with the weather turned down. Check whether the office stays comfortable after an hour. | Desks stay anchored, paths and sightlines stay clear, and idle motion can be turned off. Keep a full design editor optional. |
| 5 · Other surfaces | Test the [VS Code launcher](docs/VSCODE.md) in a trusted local workspace and [desktop companion](docs/DESKTOP.md) beside an editor. Consider a read-only mobile glance if demand exists. | Each solves a demonstrated access problem while host permissions and local privacy stay intact. Defer remote control and embedded shells. |

Keep the landscape part of the room. Snow should reach from the nearest trees to the distant sky, remain behind the office and respect the motion controls. Check steep, low and building views whenever changing the camera or weather.

## Add a proposal

Append a short entry here before expanding the roadmap. Link the relevant host documentation, code or user example. Mark a disagreement explicitly so the trade-off survives the next edit.

- **Proposed change and author**
- **User moment** — What happened, and what did the person need?
- **Existing path** — What does the host or Garden Office already do?
- **Smallest experiment** — What changes on screen, and what stays hidden?
- **Evidence and permissions** — Which signal makes it true? What stays private?
- **Pass or stop** — What observation would justify keeping or dropping it?

Open questions for the next review

- Do people notice the blue envelope on the round table in [Morning return](https://jbarnell1.github.io/garden-office/#morning)? Can they tell the difference between a standup invitation and an amber request for attention?
- Can someone identify the right change from a ticket key and a reported stage without mistaking an old note for a current request?
- In a real overnight run, how many decisions remain visible after the age and count limits apply?
- After a week of use, does the reserved review chair still earn its space?
