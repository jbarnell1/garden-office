# Garden Office · Plan ahead

**Working draft for the 3D studio.** [Current implementation](PLAN.md) · [Character details](#character-details-without-a-dashboard) · [MCP decision](#who-owns-the-conversation) · [Add a proposal](#add-a-proposal)

When I return to the office, I want to know **who needs me**, **what changed**, and **where to pick up**. I should be able to answer the first question without opening anything.

| When | What to build | How to tell it helped |
| --- | --- | --- |
| Next | A return standup and a much smaller written catch-up | One glance finds the open decision. A short visit explains the rest. |
| Then | Character details and reliable jumps back to work | A person can inspect a worker and reach the correct host without hunting through tabs. |
| Later | Project buildings, worktree wings and confirmed handoffs | A person can follow work across projects without mixing identities or permissions. |
| Hold | A messaging server, embedded terminal and full editor | Revisit only when a concrete task fails in the simpler design. |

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

## First build · turn the journal into a short story

Build a small function that selects moments from existing events and voluntary notes. The same inputs should produce the same story, with zero new model calls, prompts or permissions.

<details>
<summary>Implementation checklist and test cases</summary>


- [ ] Derive a small return summary from [journal groups](public/journal.js), [sanitized hook events](observer/events.mjs), notes and [reviewed IDs](lib/checkin.mjs). Group children under their parent. Keep session identity independent of current desk occupants. Attribute seat-only notes to the desk unless the author is known.
- [ ] Separate live attention from historical changes. Reconcile old requests against current state. A stop means a turn stopped. Only say a test passed, a file changed or a review finished when a source confirms it. On disconnect, label the last observation and suppress live urgency.
- [ ] Collapse repeats. Prefer an explicit outcome or handoff over intermediate activity. Rank by consequence, then recency. Keep cause before effect within each story. Each caption retains the evidence IDs and time. A worker who left can be represented by a desk note without assigning their work to a replacement.
- [ ] Feed a frozen selection into [the studio tour](public/studio.js) alongside the existing [current-roster recap](public/work.js). Keep polling while it plays. A new request immediately gets a quiet cue and a direct route. Preserve the remaining story if the user leaves to answer it.
- [ ] Track seen, reviewed and resolved separately. Opening a standup or skipping it must never mark the entire journal read. Acknowledge only the items actually reviewed. A new event arriving mid-tour remains available. Only host evidence clears a live request.
- [ ] Keep the full journal behind **History**. Rename ambiguous completion labels so a stopped turn cannot masquerade as a successful task. Use the same selection rules in the fictional Pages walkthrough and the local office.

**Gate before adding more.** Test zero changes, a burst of fifty edits, a resolved approval, a delayed duplicate, a new request mid-tour, a reused desk, a disconnected host and a return after history expired. With two floors and reduced motion, verify the user can find the one waiting worker without playing anything. Compare a screenshot of the idle room before and after. It should be equally quiet.

</details>

## Character details without a dashboard

Hover briefly, focus a worker from the keyboard or tap their name. Open a small anchored card that stays reachable while moving the pointer into it. Keep the current camera position until an explicit selection. Escape or a tap outside dismisses it. A second action opens the existing [profile](public/profile.js).

> **Iris** · Claude Code · model when known<br>
> Reviewing · last signal 18s ago<br>
> Context left 42% · Shared 5h limit 61% used<br>
> **Recent actions** · **Open session**

The figures are sample data. The first version can ship with host, model, current activity, age and up to three recent actions. Expand a parent to see known helpers and their states. Add optional metrics only after validating the source.

| Fact | Candidate source and display rule |
| --- | --- |
| Context left | Per thread. [Claude Code status line](https://code.claude.com/docs/en/statusline) can expose `context_window.remaining_percentage`. [Codex App Server](https://learn.chatgpt.com/docs/app-server) reports active thread token usage. Validate its window and compaction semantics before showing a percentage. Never subtract lifetime tokens from a context window. |
| Subscription usage | Account-wide. Claude's status line can expose eligible `rate_limits` windows. Codex App Server documents `account/rateLimits/read` and updates. Include the window and reset time when available. Never charge the same shared quota to each agent. |
| Changes and checks | Show a file count, diff summary, PR state or test result only with an explicit source. A command invocation alone does not establish an outcome. |

These are capability leads. The current hook feed does not supply those percentages. Prove an opt-in, read-only path for an **already running** session that preserves existing status lines and host settings. Hide unavailable details. Show the last update time for stale values and avoid estimates. If access would require owning the session, leave the metric out. Never scan transcripts or store credentials to fill a card.

**Gate.** Try a known value, unknown model, missing quota, stale account, compaction and two sessions sharing one account. Confirm the card works on a small screen, never covers the selected face, and adds no permanent badges. Optional chimes for input or a finished turn come later, off by default with deduplication and quiet hours.

## Who owns the conversation?

**Leave delegation, permission decisions, sending instructions and reading results with the host.** Garden Office can show relationships, offer a short history and take the user to the right session.

| Need | Existing path | Office responsibility |
| --- | --- | --- |
| Delegate, follow up and collect results in Codex | [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) | Show a confirmed parent and helper relationship. Route back to the owning thread. |
| Return findings or coordinate in Claude Code | [Subagents](https://code.claude.com/docs/en/sub-agents), [cross-session messages](https://code.claude.com/docs/en/cross-session-messaging) for eligible sessions, [agent teams](https://code.claude.com/docs/en/agent-teams) when enabled experimentally | Animate only observed exchanges. Never turn on experimental features for the user. |
| Share a decision between independent hosts | Try a user-selected PR or artifact link and the existing [local desk notes](docs/STATUS.md) | Show a voluntary handoff. A desk label is not proof of identity. Delivery, reading and acceptance are distinct. |

**MCP decision · defer.** MCP could expose a small tool to both hosts. It would still need an agreement about which project, sender, recipient and content can cross the boundary. It does not make another agent's private results available by itself.

Test one real case first. Claude produces a review and a person wants Codex to act on one finding. Share a short, redacted reference in the same project. The recipient chooses to read it and replies through its normal workflow. Record what failed or required repeated manual copying. If this works, stop there.

Reconsider a narrowly scoped adapter only after repeated failures with supported host features and the notes path. Require explicit project opt-in, revocation, bounded retention and a clear sender preview. Start with reading selected references. Exclude automatic prompt injection, full result forwarding, terminal typing, approvals, session launching and a second task scheduler. Retire the adapter if native support covers the need.

## Later experiments

These are candidates inspired in part by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents#features). Each should earn its place in a real workflow.

| Order | Try | Continue only if |
| --- | --- | --- |
| 1 · Continuity | Recent conversations by approved project, stable characters, worktree labels and supported host resume links. Extend [terminal shortcuts](docs/RETURN.md) where reliable. | A stale link never opens a different session. Explicitly connected projects remain the discovery boundary. |
| 2 · Work signals | Let the GitHub area reflect opted-in PR review or CI status. Signal possible file overlap with evidence. Use Teams for confirmed handoffs. | A person can trace each cue to its source. No guessed conflicts or implied outbound messages. |
| 3 · Campus | Zoom out to one building per local project. Warm windows mean activity, amber plus a symbol means attention. Select a window to visit. Try worktree wings before separate buildings. | A user can follow an actual handoff across projects with no accidental sharing. Coworker buildings remain outside v1. |
| 4 · Personal touches | Persistent wardrobe, a few editable furniture placements, saved layouts and portable asset packs. Try a quiet radio, ambient audio or a pet individually. | Desks stay anchored, paths and sightlines stay clear, and idle motion can be turned off. Keep a full design editor optional. |
| 5 · Other surfaces | Evaluate a small VS Code jump target, then a read-only mobile glance if demand exists. | Each solves a demonstrated access problem while host permissions and local privacy stay intact. Defer remote control and embedded shells. |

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

- Should a return invitation live exclusively on the standup button, or also appear at the planning table when that area is in view?
- Which two facts would make a peek useful enough to save a trip to the host?
- Is there a real cross-host exchange that a project artifact and an explicit desk note cannot handle?
