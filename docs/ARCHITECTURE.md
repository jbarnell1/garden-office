# How Garden Office works

[Desktop build requirements](ELECTRON-BUILD.md) are versioned separately from private deployment automation.

The office, building and campus share a WebGL canvas. [Gesture handling](../public/zoom-navigation.js) normalizes wheel units and pinch distances, then gates transitions by direction and target. Camera navigation uses the existing visit and folder verification paths. Only a presentation hint crosses the desktop bridge for a zoom arrival. A campus check still requires its own action. The hosted demo uses predefined fictional routes.

A room’s `floor` selects its furniture arrangement. The new `storey` records its physical level. A planner at street level still has the koi pond, and an intake desk upstairs still has a tea room. The [terrace plan](../public/veranda-plan.js) derives the shared threshold, local scale, drop and outer bounds for the scene, building, hill and tree fade. The room cache keys on both values. Old plans without a storey fall back to the layout number.

[Terrace gestures](../public/terrace-visit.js) have a local animation clock and no provider dependency. Picking tests a cached world bound, then resolves the visible surface. A submerged fish or the bed below the clear water can receive a ripple. The bridge and boat occlude the water. [Regional checks](TERRACES.md) cover actual scene visits and mesh budgets.

One outline describes the building. The frontage plan sets the last row of desks, the garden court, the entrance and the café. [The footprint](../public/footprint.js) turns those into a closed line that runs from the café wall, around the bay, past the stair and around the garden. The floorboards, handrail, trim, foundation, terrain, trees, camera and layout thumbnails all read that line, so they cannot disagree. [Groundworks](../public/groundworks.js) gives any part of it boards, a mitred moulding or a slab.

The floor has [four levels](../public/levels.js), each one 15 cm step apart: the studio, the garden gallery, a wide tread and the café lounge. `groundHeight` is the only answer to how high the floor is. The first step falls behind the last desk’s rug, so a desk, its rug and its chair always share a level. A walking person’s hips follow a stride-long average of the ground, while each shoe meets the step it is on. Headquarters has no frontage plan and stays level.

[Placement](../public/placement.js) chooses where the tree or drafting table stands. A spot has to leave a passage on every side, including behind a chair that is rolled back. Among those, it prefers one that keeps the board and library in view from the entrance, the garden in view from the desks, and each face in view from the usual camera. The same room always gets the same answer. This is a small search over fixed candidates. A general solver would be harder to predict and to test.

The [garden walk](../public/promenade.js) builds from the same outline in the room and on each storey of the facade. The facade draws one level, because its numbered windows are placed on it. [Terrace places](../public/terrace-sites.js) name the seats, surfaces and obstacles for a region. [Terrace routes](../public/terrace-walk.js) join them to the indoor aisles and sample the deck height under each step. A layout without a clear route returns nothing, and the visit falls back to coffee indoors.

[Break scheduling](../public/terrace-breaks.js) reads worker state and chooses an illustration. It cannot start, delay or claim work. Only one person is outside at a time, and nobody leaves while someone is waiting for an answer. A change in work state or weather shortens the visit from wherever the person is. The status label and conversation never wait for the character.

[Terrace exchanges](../public/terrace-talks.js) count distinct receipts between two people, in memory only. An uninvited outing needs an observed review, or at least four receipts in both directions within ten minutes. Everything else stays indoors. A visitor from another floor starts at the lift, uses the same reserved places and rides home. The [seat view](../public/terrace-seat.js) moves only the viewer’s camera. It reads the positions already in the frame and gives its place up as a person reaches it.

A [working session](../public/working-session.js) is a pure function of two poses and a clock. It aims the reviewer’s arm at the notebook’s actual position, so new terrace places need no authored gestures. It receives no message, file or outcome. [The memory check](../scripts/check-memory.mjs) counts graphics objects where they enter WebGL, independently of the renderer’s own totals. A cache may fill, but a new record on every lap fails the check.

The front court adds to the depth a person chose. `plan.interior` keeps that choice for the editor, room codes and postcards. `plan.depth` is the total, and `plan.frontage.court` is the difference, from 0.75 to 1.75 metres depending on width. The facade stands behind the court, while the steps and terraces keep to the outer edge.

The [terrace outline](../public/veranda-plan.js) drives both the studio and facade. The room code reserves bit 4 for the terrace. Old codes retain their rectangular floors. Seasonal planting updates the existing vertex colors. [Window actors](../public/window-actors.js) reuse desk activity rules and the main studio reports provider state independently of animation.

[Room circulation](ARCHITECTURE-16.md) shares one structural plan between pathfinding, terrain, the facade and the lift. [Reception](MAYA-DAY.md) and [specialist memory](LIVING-COMPANY.md) use attributed, reviewable evidence. Scene placement grants no authority.

[Bringing in existing work](../public/bring-work.js) composes the same per-folder requests rather than adding a wider one. The page sends opaque folder and chat IDs. Each provider and folder pair keeps its own review, so a confirmation cannot cover another folder. A reviewed list stays usable for 15 minutes because it can only save a link. Resuming always repeats the checks. [Desk and label rules](../public/contracts-bring.js) are pure. The desktop owns [folder gathering](../desktop/gather.mjs). The page asks for a kind of picker and never supplies a path. A VS Code workspace file is untrusted input. Only its local folder entries are read, and a native dialog shows every path before linking.

[An empty desk’s invitation](../public/desk-invitation.js) reuses those requests for one seat. Hovering makes no request. Opening its list reads only the provider whose history is a local file, because listing the others starts a program. Titles stay in page memory and are dropped on a visit to the example. An away person is a saved link drawn at a desk. They are never added to the office’s people, so they cannot hold a request, receive a message or count as working. The layout seats new arrivals around them, and an observed or connected person always takes precedence. The tradeoff is that a full office can show somebody live where a saved person last sat. Their link remains in Recent.

[Named offices](../desktop/offices.mjs) belong to the desktop app, because only it may hold a folder path between launches. The [shelf](../desktop/projects.mjs) gives each one a random key for the run and the page never sees the path. Opening a name checks the folder’s physical identity again, so a replacement at the same address is refused. The added folders and saved people stay in the project’s own private store. The name is a pointer to them, not a second copy that could drift. The tradeoff is two writes when an office is named. The page says if the second one fails.

[The folder round](../lib/folder-round.mjs) and activity watching read added folders through a wrapper made for one purpose. The base connection list, which manages worktrees, commits and terminal returns, never includes them. A grant is looked up on every read and again before the answer leaves, so taking it back during a slow Git command still removes the folder. [Grouping people](../public/folder-round.js) is pure and uses only the current feed and saved links.

[Native history](../lib/native-history.mjs) separates a reviewed metadata lookup from a reviewed resume. Both reuse the ordinary adapters. The picker never supplies a thread identifier. A [writer lease](../lib/writer-lease.mjs) protects a provider thread across services sharing one local data directory. It is acquired before native resume and released after confirmed shutdown. An outside client does not participate. The user must still release it. The [working-day evidence](WORKDAY.md) distinguishes isolated tests from live runs.

Garden Office is one local application. Its browser and desktop editions share a renderer and a Node server. The desktop shell selects projects, manages visits and handles native dialogs. Providers execute work. The office coordinates conversations and renders evidence from those providers. [What crosses the office door](DATA-FLOW.md) describes the privacy boundary.

```mermaid
flowchart TD
  Screen["Office, conversations and review"] -->|private loopback API| Server["Project server"]
  Shell["Desktop shell"] -->|open or suspend a visit| Server
  Server --> Conversations["Conversation lifecycle"]
  Server --> Teams["Team assignments and budgets"]
  Teams --> Conversations
  Conversations --> Review["Revision and delivery checks"]
  Conversations --> CLI["Claude Code, Codex or Copilot adapter"]
  Server --> Watch["Resident scheduler"]
  Watch --> Store["Checked local record"]
  Watch --> Reader["Approved release source"]
  Server --> Signals["Observed signals and worktrees"]
  Demo["Static Pages demo"] -->|fictional responses only| Sample["Shared browser presentation"]
```

## Trace a request

1. **Open a conversation.** [Desk choice](../public/desk-choice.js) previews a specific provider and folder. The [local server](../server.mjs) checks the private route, method and origin. [Conversations](../lib/conversations.mjs) checks the physical folder and executable again after trust confirmation. The [Claude Code](../lib/conversation-claude.mjs), [Codex](../lib/conversation-codex.mjs) and [Copilot](../lib/conversation-copilot.mjs) adapters own their separate wire protocols. [Native executable checks](../lib/native-cli.mjs) serve both browser and desktop entry points.
   - **Continue here.** [Drive](../lib/drive.mjs) binds a Claude background session to one checkout, executable, UUID and start time. Invitation permission stays separate. Disconnect invalidates command previews and cancels queued work. A personal resume requires a one-use trust and release confirmation. [Claude history](../lib/claude-resume.mjs) or [provider listing resolution](../lib/observed-session.mjs) checks the opaque observed identity against the current checkout. Codex keeps the observed session key separate from its exact thread target. Adapters must load the verified thread or fail. No cross-client lock is assumed.
2. **Receive work.** The [state reducer](../lib/conversation-state.mjs) maintains bounded history and translates provider requests into office decisions. The approval key is specific to the live request. A public marker can help locate it in standup. That marker cannot approve anything. A suspended visit invalidates earlier controls. Only current server state can authorize a response.
3. **Delegate.** [Team plan](../lib/team.mjs) verifies the roster and limits. [Assignment](../lib/team-run.mjs) reserves capacity with [the budget](../lib/team-budget.mjs) before dispatch and validates [routing instructions](../lib/team-messages.mjs) against the approved recipients. A reply can contain a request for another worker. It cannot grant a tool permission. Only automatic dispatch uses the turn allowance. Direct desk messages already have a verified single-use conversation turn. They share the worker’s in-flight lock, pause, cancellation and deadline, and their replies cannot route work. Provider-internal calls and charges are separate. [Team details](TEAMS.md)
4. **Review.** [Review verification](../lib/conversation-review.mjs) binds an inspection to the live handle, project, checkout, host, session and turn, snapshots the reviewed request and rechecks the binding around asynchronous reads. [Delivery](../lib/delivery.mjs) checks the actual revision. The conversation manager owns submission. A text claim about a commit is insufficient evidence of what changed.
5. **Watch.** [Release watch](../lib/release-watch.mjs) checks project identity and visit state. [Resident scheduling](../lib/resident.mjs) debits an attempt in a [storage transaction](../lib/resident-store.mjs) before calling the [bounded reader](../lib/release-reader.mjs). The pending token identifies one run. A failed read and an unchanged release are different outcomes. Sending a finding to a provider requires a separate user action.
6. **Present.** [Studio](../public/studio.js) composes the [camera](../public/camera-controller.js), [landscape](../public/landscape-controller.js) and [standup](../public/standup-controller.js) controllers. The scene can animate a handoff after the work has finished. Camera motion and timers cannot authorize a message, consume a turn or complete work.

## Identity and events

| Question | Key and lifetime |
| --- | --- |
| Whose appearance? | A saved character key scoped to provider thread and physical folder, or a resident persona. A name, outfit or assigned bay is presentation. A reviewed pass carries one appearance key. If the user saved a new look, a boolean in the preview selects the current thread's key. Otherwise the previous fallback survives. The server derives both choices. Routing always uses the new thread's own verified identity. |
| Who is visible? | A [presence](../public/contracts-presence.js) distinguishes observed activity, a live conversation visit and a resident assignment. A resident can use a chair without joining a Git checkout or triggering a turn-complete chime. |
| Which conversation? | The office visit ID addresses an open desk. The opaque session ID joins provider signals. A provider thread can resume through a new visit. |
| Which work? | A reviewed assignment scopes its workers and limits. A run or dispatch has a distinct reservation. A turn and pending decision can rotate without changing the character. |
| Which result? | A reply refers to its exact turn. An edit or delivery also depends on its checkout, revision and reviewed content. |

Keep one-way projections small. The desk signal contains activity kind, timing, provider and applicable checkout, model or request category. It omits raw messages, credentials and native approvals. The [turn contract](../public/contracts-turn.js) rejects stale standup links. [Conversation](../public/contracts-conversation.js) and [team](../public/contracts-team.js) rules are shared. Server checks still apply to direct requests.

## Workspace and resume boundaries

[Workspace links](../lib/workspace-folders.mjs) use an OS-selected directory, a project-specific key and physical checkout identity. A connected folder supplies a personal working directory and advisory [history](../lib/workflow-history.mjs). Git delivery and automatic team placement still require their original checkout grants. A [Claude candidate](../lib/claude-history.mjs) stays private to the server. [Resume checks](../lib/claude-resume.mjs) bind a selection to its folder, provider thread and current file version, and hold a process-wide writer claim until closure. A process outside the office can race the status check. Explicit user confirmation remains necessary.

Changing personal chat options reconnects the same thread between turns. A generation marker discards late events from the previous handle. The provider must acknowledge a requested restriction. [Rich replies](../public/reply-markup.js) use a locally bundled Marked lexer and an allowlist of text and formatting elements. A bounded diagram parser draws supported relationships locally. Source text remains available.

### Ownership across open projects

[Writer claims](../lib/conversation-writers.mjs) use provider and native thread ID in the local service process. A known ID is claimed before opening. A fresh thread claims its ID on the provider’s ready event. Only the owning conversation can release the claim after confirmed shutdown. A failed close keeps the claim. Provider discovery and physical folder validation still run independently. This map cannot lock another application or a separate service process.

Question groups remain provider-owned. The adapter keeps the native group and emits one question at a time. The server bounds choice and progress metadata. The composer keeps a tentative selection and editable text. Submission follows the existing pending-request key and turn checks. The adapter releases the full result after the last question. An approval always follows the separate permission path.

## Session intake and terminal ownership

[Inventory](../desktop/intake-inventory.mjs) joins a verified checkout, host and opaque session across the project shelf, connected sources, hook events, active desks and Recent. The [directory](../desktop/intake.mjs) checks a five-minute snapshot again when a proposal returns. A single private atomic replacement includes a retry receipt and the previous placements for undo. A second building points back to the original conversation. This deliberately leaves writer leases and folder grants with their existing owners. The local [proposal contract](../public/contracts-home.js) is shared by the office and the rehearsal.

The desktop [broker](../desktop/terminals.mjs) owns PTYs by window. The preload binds requests to the current studio generation. Each pane has a separate random marker whose digest may be carried by host hooks. Returning to a pane requires a unique, current, matching session. Raw terminal text never supplies identity. The renderer loads xterm, fit and search on demand. The broker bounds its pending output and tail, including during reload. Loss produces an explicit marker. Input is never retried. A missing native module leaves conversations usable.

## Provider changes

[Pass the desk](CONTINUITY.md) shares the normal executable preview, physical folder checks, native adapters and send path. [The transfer](../lib/conversation-pass.mjs) binds the note to a completed turn and a two-minute, single-use grant. The new host initializes offstage. A failed handshake leaves the old conversation available. Concurrent proposals cannot replace an in-progress pass. Project changes, suspension and cancellation invalidate pending transfers. Once the new host confirms its identity, the visible desk changes and the original grant is consumed. Delivery can still be uncertain. Never fall back to another send on timeout.

The optional developer trial uses the same transfer with a synthetic source and a tightly restricted Claude turn. [The evaluator](../scripts/quality/pass-scenarios.mjs) computes expected effects from fixed events and separately inspects actual calls against the conversation service. Only event traces and measurements can inform another round. A claim is recorded before each attempt. A crash requires inspection. Monitoring account quota and extracting provider histories are outside the trial.

The [trial reader](../public/relay-story.js) accepts only the finite result schema in a local file picker. It shares the [event vocabulary and expected counts](../public/contracts-relay.js) with the evaluator. The evaluator exercises each prefix against an isolated conversation service. The reader compares final totals and flags any reported failure. Files have no trusted provenance. The reader has no API for rerunning or resuming them.

### New versions and models

[The refresher](../lib/provider-refresh.mjs) compares the executable’s stamp about once a minute and requires the same new stamp twice, so a half-written installation is skipped. It asks the adapter whether ending the process would end anything else. Claude reports background tasks and scheduled work, and Codex lists background terminals. An unknown answer counts as busy. The swap closes the old process before the new one opens, keeps the turn key and the visible state, and makes any other operation wait. A version that fails holds everyone else back until a turn completes on it.

[Model identifiers](../public/contracts-models.js) are compared by family and version, never by marketing text. Claude resolves names such as `opus` inside each version, so the service pins the exact identifier when a new version would resolve it differently. The [private list](../lib/provider-models.mjs) is news only when a later version of a known family appears. The browser offers the change, and it uses the same reviewed reconnection as the model menu.

### Commands

[The command contract](../public/contracts-commands.js) merges what each provider reports with the few commands the office owns. Names and descriptions are untrusted text. The browser only suggests; the service matches the submitted text again against that agent’s own list. Ordinary Claude messages carry `client_composed`, which tells Claude Code to read them and run nothing. Only a recognized command from the message box goes without it. Handovers, team assignments and review requests never run as commands. Claude’s own `/clear` would move the process to another thread behind the office’s back, so the office opens a new thread instead.

## From a finding to a draft

An opt-in [research watch](LIVING-COMPANY.md#ask-iris-to-watch-research) shares the scheduler and storage with tool releases. Only the local watch accepts the fixed paper feed. The signed worker contract still requires a known release repository. The reader filters for agent keywords, discards free text and distinguishes a successful empty sample from a failed read. Research citations use a validated numeric arXiv identifier. A [matched comparison](../public/contracts-trial.js) belongs to a single finding and revision. The user supplies the numbers after a separate experiment. Draft construction omits them. Capturing measurements never changes an assignment or approval.

The watch owns a bounded history of sightings. The [topic matcher](../public/contracts-finding.js) runs only by request. It reduces public notes to known subjects, each with a question written for the office. This is a heuristic. Verification belongs in a separately approved conversation or assignment.

[Local project review](../lib/project-duty.mjs) uses the same transaction boundary as the release watch, with a separate validated record. Activity polling triggers at most one scheduled attempt per minute per server. The duty reserves a check before reading Git and commits only against the same version and active visit. [The reader](../lib/project-duty-git.mjs) compares committed paths locally, keeping just counts and revisions. [The planning board](../public/planning-board.js) requests status on demand. Neither a timer nor a finding has a provider handle. [Details and limitations](RESIDENTS.md).

[Release office](../public/release-office.js) checks that the same finding is still visible after requesting current status. [Draft construction](../public/release-draft.js) matches the watch, version, source, tag and publication time. It builds the source URL from the trusted repository map. The team planner can prefill its existing form without acquiring a budget or starting work. Continuing a saved chat goes through the usual physical folder check, provider preview and confirmation. The watch has no access to message contents, provider-native thread IDs or tools.

[Project relevance](../public/release-fit.js) reduces the current office view to a set of topic matches when the user asks. A direct match ranks above recurrence across retained tags. Matcher order resolves ties. Evidence of a category cannot establish what a release changed, so [the panel](../public/finding-panel.js) separates the observation, proposed comparison and source records. Before a handoff, the office verifies the watch version and recalculates the comparison. If the selection has changed, it presents the new suggestion for review. Only the authored question, experiment, stop condition and public citations enter the draft.

[Resident discussion](../public/resident-discussion.js) resolves the explicit local reference against Recent on each visit. The catalog verifies the physical checkout. A live visit also matches its confirmed conversation identity. Recheck the target before navigating. The [draft store](../public/conversation-drafts.js) rejects an optional catch-up if a draft, attachment, action or prompt already occupies the composer. A closed conversation returns to the ordinary resume preview. Unlinking does not end the session.

The [Canopy rehearsal](../public/canopy-experiment.js) uses isolated in-memory cases. Its reviewer checks outcomes against separate expectations. Only the example can run those cases. A real finding can carry a local decision or supply a planning brief. A decision changes the retained release flags under a version check. A brief enters the ordinary editable planner with no additional authority.

## Worker and tool boundaries

The [release worker](../lib/iris-worker.mjs) reuses the local scheduler and publishes an expiring [signed report](../lib/bulletin.mjs). A one-way file keeps credentials and project access off the worker and requires no incoming port. The cost is delayed status and a separate stop on the worker. The [importer](../lib/resident-remote.mjs) checks scope, sequence and pinned identity under the project lock. A mirror has no local due time. A heartbeat advances the signed sequence without invalidating an otherwise unchanged draft. Local decisions belong to the same tag and publication date only.

The provider still owns tool execution. [Executable visibility](../lib/tool-visibility.mjs) is a separate bounded metadata query. The office does not need individual adapters or credentials for the commands a provider may invoke. This check cannot tell whether a provider sandbox or service will permit a command.

## Recovery choices

- Provider history stays with the provider. Optional [Recent links](../lib/conversation-history.mjs) contain identifiers and labels for deliberate reopening. Staged attachments and active team execution are memory-only. [A conversation’s place](../lib/conversation-place.mjs) keeps the open desk, unsent text and replies cut short for saved threads. The page posts text after each pause in typing with the current turn key, so a late post can't bring back a message that was sent. Saving as you go was chosen over collecting it on close, because it also covers a crash and closing never has to wait for a page. A damaged place file is treated as empty. The server alone decides [what closing would lose](../desktop/policy.mjs).
- A desk outlives its connection. When a settled conversation loses its provider process it becomes `lost`, keeps its seat, writer claim and transcript, and is reopened with growing pauses. The office ends it only when a person does, when a team or handover owns it, or when its folder can no longer be verified. Reloading a browser can reconnect to a live server. A server restart cannot silently renew grants or rerun a team.
- A link also records whether its conversation was open. The first live page asks the server once to bring those people back. The server picks them itself, repeats the folder, application and writer checks and opens one thread at a time. For Claude Code it first asks whether the thread is open elsewhere, since nobody is there to confirm it. No message, approval or draft is replayed. The trade-off is that reopening a trusted project can start its provider programs without another trust screen.
- A provider process that exits is reopened once in place. A completed reply earns another attempt, which prevents a loop. The turn key changes and pending decisions are dropped, so nothing from the old process can be answered.
- Claude Code’s first status frame must name the reviewed folder. Later frames follow the agent’s shell, which moves with `cd`, and its permission mode, which it changes itself when it plans. Bypass still closes the desk, and a desk set to **Plan first** is still held to planning.
- Keep existing project-specific files for now. A release watch has one small bounded record and one atomic transition per write. A queue serializes same-process transactions. A checked preimage and private directory lock guard replacement across processes. A malformed record, stale checkout or contended lock must fail without starting new work. A crash after reservation consumes the attempt. No automatic replay of a possibly completed operation.
- SQLite becomes attractive for transactions spanning several records, indexed searches across large histories or sustained concurrent writes. Those needs do not justify shipping a database and migrating existing state for a single bounded watch. Revisit before durable distributed execution. Keep schema validation, versioning, migration tests and retention at the store boundary.

## Quality gates

Run from the repository root with Node 22 for parity with CI. Runtime and ordinary tests still require no additional installation. Only the architecture checks install the pinned development compiler.

```sh
node --test
npm ci --prefix scripts/quality --ignore-scripts
npm run check:quality
npm run check:providers
npm run eval:team
```

| Check | What failure means |
| --- | --- |
| Strict checked JavaScript | New shared contracts must type-check without DOM or Node ambient types. This is incremental coverage. UI and provider modules still rely on runtime tests. |
| [Import graph](../scripts/quality/boundaries.mjs) | The compiler parses runtime imports, re-exports, literal dynamic imports and CommonJS calls. Reject cycles, computed paths, missing modules, browser imports of native code and service imports of the desktop shell or UI panels. The existing pure shared files are listed explicitly. Bundled Three.js is a leaf. |
| [CPU budgets](../scripts/quality/performance.mjs) | Median of 30 warmed samples must stay under 100 ms for a 3,000-signal office rebuild with 50 people, 16 ms to search 50 desks and 50 ms for 2,000 transcript entries. These are regression ceilings. Use [the native frame test](../scripts/check-frames.mjs) for rendering. |
| Provider compatibility | The three scripted adapter suites exercise provider-specific wire behavior without credentials. Recheck real releases separately with approved accounts and limits. |
| [Outcome evaluation](../scripts/quality/outcome.mjs) | The real coordinator routes scripted replies in isolated folders. A test-owned rule selector is checked across 441 booking pairs. Accept the correct run. Detect a false success claim, missing review, duplicate task or change in the wrong folder. Diagnostics include turn counts. Never execute provider-written code to score a claim. |

The evaluation validates the grader and the office workflow. It does not measure live model quality, real token cost or superiority over a solo agent. Compare identical tasks and independent outcomes before drawing that conclusion. See [live team trials](TEAMS.md#live-trials), [delivery evidence](DELIVERY.md#live-local-delivery) and the [product plan](../PLAN.md).

For releases, run the affected browser walkthroughs with synthetic fixtures, check the packaged desktop application and compare the published demo to the tested build. Keep device, account and duration limitations explicit.


## Headquarters and feedback

[Staffing advice](../public/staffing-advice.js) uses local profile totals and can explain a pattern of repeated reasons. Three explicit ratings are needed before advice appears. Predominantly duplicated work can suggest moving to on call. Retirement requires an on-call profile with at least five duplicate ratings accounting for at least four out of five ratings. Rework suggests clarifying the brief. Preferences remain explicit, reversible and subject to the existing revision check. The planner uses approved preferences. An unread finding and a staffing review come after live requests in the reception queue. Neither opens a provider session.

An explicit [specialist card](../public/contracts-specialist.js) carries a responsibility across projects without granting either project read access to the other. Each destination scopes the profile to its own physical folder and starts it on call. Prior counts are user-provided context. Only local verified returns can add ratings, and exporting again includes only that office’s counts. Linked checkout history uses separate commit and day-level comparisons. A shared day can justify asking about an interface, but cannot establish a dependency or increase the proposed team size.

[Headquarters](HEADQUARTERS.md) shares the studio renderer and keeps the current project mounted. The fictional and local intake controllers use separate data paths. Local intake prioritizes current evidence and hands editable text to the ordinary conversation chooser. The conversation desk verifies identity and turn again before placing a draft.

[Reception](../public/office-reception.js) routes both local entry points through the existing conversation controller. The controller checks live identifiers before visiting and uses the normal trust preview for saved links and new connections. A visible, skippable [planning instruction](../public/contracts-intake.js) applies to a single personal intake send. The server checks the request and size again. The human’s message remains the source of the goal.

[Proposal recognition](../public/intake-prompt.js) accepts a final Markdown list with one lead, optional helpers and a final reviewer for a multi-person assignment. It supplies plain role descriptions to the [planner](../public/team-planner.js). The planner selects providers and seats locally, verifies folders, and requires explicit approval. The reply remains reviewable context. A missing goal requires manual input. A missing or malformed list falls back to the office estimate. No role label, chat text or visual identity can start a team.

[Activity captions](../public/ambient-action.js) use limited categories from observed signals or the [current provider action](../lib/conversation-activity.mjs). The scheduler rechecks the desk and suppresses stale activity, handoff conflicts and interruptions. It has no model, storage or network dependency.

[Routing](../lib/team-run.mjs) exposes pending dependencies independently of the provider state. A private set of completed member indices supplies [practice](../lib/practice.mjs) with eligibility. The service accepts a single explicit rating per assignment and index after checking current project, record version and return identity. Fixed roles, opaque identifiers, optional names and bounded aggregates stay in a separate project-local record. The planner can consult named preferences only when filling an existing role. A preference cannot increase headcount, recover credentials, resume a thread or launch a process. Outcomes and costs still require human review.

## Verified experiments

[Experiment terms](../public/contracts-experiment.js) are a pure contract shared by the planner and server. The rule is fixed at approval and belongs to one assignment. [Checkout reads](../lib/experiment-checkout.mjs) use the same fixed Git commands as change review. They run before approval, again before dispatch, when the lead requests a review, when a person checks the result and once more when figures arrive. [The experiment](../lib/team-experiment.mjs) accepts figures only for the revision it just checked, and only when that is the commit the lead submitted for review.

Reading the commit at the review request matters. The lead’s turn has ended, so a later commit by either agent cannot pass as reviewed work. The cost is strictness. A reviewer who commits a small fix has to be reviewed as well.

A person runs the test. Running a trial’s code from the server would execute agent-written code outside the provider’s sandbox. That would be a new permission, so the office applies the rule and leaves the measurement to the person. The team journal keeps one of three outcomes and none of the terms, branch names or figures.

## Continuity across visits

The [Recent store](../lib/conversation-history.mjs) binds a draft copy to a verified personal thread and a changing copy key. A stale window cannot replace a newer draft. The [team journal](../lib/team-recovery.mjs) records uncertain status before dispatch and queues observations in order. A saved summary cannot grant authority to send or resume. A damaged journal blocks team startup for that folder.

[Maya’s morning round](../public/morning-rounds.js) orders local decisions alongside the same short-lived counts as campus. It rechecks remote destinations at selection. [Reception visitors](../public/reception-guest.js) borrow a look from the current desk and follow the same decision, reply or checkpoint verification path as standup.

The [inbox](../lib/project-inbox.mjs) separates the private server’s consent and review operations from an [operator process](../scripts/office-connector.mjs) with provider access. A physical folder stamp, source pairing and versioned local record govern changes. The connector consumes an approval before sending the minimal receipt and records acceptance if confirmed. Check [setup and limitations](PROJECT-MAIL.md).

## Local voice

Only the real desk controller enables voice. `voice-controls.js` owns input gestures, focus, interruption and disposal for the mounted composer. `local-speech.js` owns capability checks, one abortable operation and the original draft comparison. Starting, listening and finishing have separate lifetimes. A change of desk, session, turn, provider, prompt or editable text invalidates the operation. The adapter has no submit callback. The normal composer owns any resulting draft. Voice events contain only a desk ID and state for animation and volume ducking. See the [native contract](ELECTRON-BUILD.md) for the separate desktop trust boundary.

## Regional architecture

The [region registry](../public/climate.js) controls accepted identifiers, season offset and shared window shapes. Each region has a local horizon, finish palette, roof, travel prints and a record. [Corner gardens](../public/courtyard.js) attach outside the walkable floor. Their extents depend on the room dimensions and level. This preserves route and seat identity when changing scenery. The building uses the same model with a still pose. The room samples animal motion from its existing clock and returns to a deterministic pose under reduced motion.

Each sleeve has two arrangements. The deck keeps three physical jackets and swaps their artwork as a set. Hit targets come from the visible meshes, so the volume dial and power button retain their position. Changing a record while stopped does not request audio playback.

### Growth, joinery and light

Each of these has one module and no knowledge of the others. The room is drawn once, then finished.

| Module | What it does |
| --- | --- |
| [`space-colony.js`](../public/space-colony.js) | Grows stems toward scattered points of light on a flat strip. It returns numbers only. |
| [`shape-grammar.js`](../public/shape-grammar.js) | Splits a rail bay into named pieces with each region's rules. A longer rail gets more bays. |
| [`climbing-vine.js`](../public/climbing-vine.js) | Wraps both results around the building's outline and gives them regional leaves, flowers and joinery. |
| [`drifting-petals.js`](../public/drifting-petals.js) | Works out one petal's fall from its number and the clock, ending on a floor or open water that is really there. One instanced draw. |
| [`soft-shadow.js`](../public/soft-shadow.js) | Replaces one branch of Three's shadow filter, so a shadow is crisp at the foot of a chair and soft far from a window frame. |
| [`room-light.js`](../public/room-light.js) | Adds passing cloud, light through thin leaves and light thrown up from the pond to the room's materials. |
| [`picture-finish.js`](../public/picture-finish.js) | Reads the finished picture and its depth, then adds contact shade, sunbeams, lamp glow and color. |

Choices and their costs:

- **Vines join the room's own batches.** Longer growth never adds a draw. Thin leaves need a two-sided material, so a room now has seven surfaces instead of six.
- **The finish reads the canvas after the normal frame.** Every existing pass, including the hillside, the lift ride and picking, stays as it was. Shade and beams run at half size and are joined back along real edges.
- **Sunbeams march through the sun's own shadow map.** Anything that casts a shadow also cuts the beam. This replaced 14 transparent layers with their own copy of each region's window shapes.
- **The finish steps aside.** It stays off if the browser cannot copy the canvas depth. It also turns off for the rest of the visit after a sustained run of late frames, judged against the rate the office asked for. A quiet or background office draws less often and does not count as slow. The room is complete without it.
- **The campus has its own renderer** and does not use the finish.

[Rendering comparisons](TERRACES.md#rendering-comparisons) records what each technique changes and what was dropped.

## Character motion

`desk-rhythm.js` samples the room clock, skipping occupied hands, departures and decisions. `ambient-action.js` filters observed signals once through the same allowlist used for captions. Only activity categories reach the prop animation. A monitor can illustrate running tests without representing a result. `desk-objects.js` and the character rig share mug coordinates. The motion budget allows one incidental gesture per interval. `cat-trip.js` checks shared floor obstacles and chair footprints before adding a reversible detour. `garden-bays.js` emits details outside the walkable shell for both static room batches and instanced exterior geometry.

The choreography samples both participants on one timeline. `shared-glance.js` uses their stage positions, body turns and seated heights to aim the eyes and head. A live receipt can borrow the same calculation for an identified partner on the same floor. A pose never creates a session event. The reader and cat share a timed cue, and the cat’s own outing or a direct pet takes priority. Reduced motion suppresses the new facial and posture beats.

## Verified browser destinations

The [workspace](../public/workspace.js) owns a local preview, motion, focus and a [stack of up to four live pages](../public/workspace-shelf.js). Agent Markdown becomes text and preview buttons. Both processes validate [web addresses](../public/web-address.js). An address in a message has no authority over Git or a provider. Matched reviews still consume a short-lived, single-use [receipt](../lib/pull-files.mjs) after a focused window rechecks the repository and exact files URL.

[Electron](../desktop/workspace.mjs) places a sandboxed WebContentsView over the settled page area. The remote page has no preload or access to the office session. The trusted frame stays visible. [Policy](../desktop/workspace-policy.mjs) limits navigation to the original origin and allows selected GitHub and Jira Cloud asset hosts for subresources. Other sites may render incompletely. The fallback opens only the original HTTP(S) address after native confirmation. No redirect can trigger it. [Reviewed build rules](../desktop/sites.mjs) select browser, temporary or remembered mode per exact origin. The trusted frame sees the validated configuration. The main process checks it independently for each launch and profile change. An environment describes an entire origin. Query parameters and agent prose cannot choose one. Remembered profiles are opt-in partitions per origin and account slot across projects. Temporary visits use fresh in-memory partitions. Hiding keeps a muted page alive. Closing, reloading or leaving the office disposes of the view. There is no page scraping, credential exchange or inferred approval. See [boundaries and deployment](BROWSER-HANDOFF.md).

A company sign-in is the one way off that origin. The policy recognizes a step in signing in from a server redirect, a posted form or the SAML, OpenID Connect and WS-Federation fields in the address. The controller then holds that request and asks in a native dialog. The same request continues after a yes, so a signed form is neither lost nor sent twice. [Agreed addresses](../desktop/sign-in.mjs) are exact origins kept per remembered profile, without cookies or paths. A reviewed `signIn` list in a private build replaces the question. An agreed page may load its own parts only while it is on screen, and it can reach only a local verifier’s documented ports. We chose to ask over a built-in list of providers because companies use their own domains. We didn’t send sign-in to the default browser because its session can’t return without copying cookies.

The native controller bounds its own map to four pages and rejects a parked page’s position updates. Each renderer entry belongs to the initiating conversation for ordering and same-link reuse. Only an explicit action resumes it. This trades bounded additional renderer memory for continuity. Closing an office destroys all its pages. The [fictional documents](../public/workspace-example.js) use a separate practice path with reserved URLs and no remote requests.

The [intake helper](../lib/intake-tools.mjs) checks a fixed set of relevant command names and optionally asks the active Codex thread for advertised MCP tools. A local deadline limits waiting on that metadata request. Only known names cross into the provider prompt. The original goal stays in the office history. Availability, sign-in and authorization remain distinct. No agent sees the workspace contents.

## Questions from connectors

An MCP server can ask the person something in the middle of a turn. Both providers forward it, and one [translator](../lib/connector-questions.mjs) turns either into the desk's ordinary steps. A small [answer contract](../public/contracts-answers.js) says what each field accepts. The page uses it to explain a mistake while someone types. The server uses it before the answer leaves, because a rejected reply would otherwise end the session.

Labels are shown and the connector's own values go back. A question that can't be shown whole is declined and the conversation says so. Codex uses the same message to ask about running a connector's tool, so that one keeps the wording and rules of a permission, including in read-only mode.

## Sessions in the cloud

A cloud session has no process here, no folder and no events, so it isn't a person at a desk. The office keeps a link and draws a [kite](../public/cloud-kite.js), which only says that links are saved. [The sender](../lib/cloud-sessions.mjs) passes a message to Claude Code and accepts one answer as proof: its own `ok`. A reply that is cut short is reported as unconfirmed, because the message may have arrived.

Moving a session to this computer switches a branch. Claude Code documents that as a terminal command, so the office shows it and picks the conversation up afterwards from the normal local history.

## Pages from a project

An HTML file an agent wrote is untrusted code. The office shows it without giving it anything.

- **Which folder.** The page sends an open desk or a connected folder, never a path to a root. The [server](../lib/documents.mjs) looks the folder up itself. The [reader](../lib/document-files.mjs) resolves the file, refuses links that lead out, checks that it opened the same file it checked and stops at a [shared size limit](../public/contracts-documents.js). Listing reads names and dates only.
- **A separate address.** Each open page gets a random address outside the office’s private one, so the page never learns where the office is. At most eight are held, and closing a page or resting the project ends its address.
- **Sealed.** Response headers, not markup in the page, apply a sandbox with an opaque origin. They refuse network requests, frames, workers and forms. Scripts are allowed only after someone chooses to run that page. Pictures and styles beside the file load from inside the folder.
- **Markdown never becomes HTML.** The [renderer](../public/document-paper.js) builds elements from tokens. HTML inside a document is parsed without running and gives up only its words, pictures and links.

The [window](../public/document-window.js) joins the same shelf as web pages. In the desktop app, [one rule](../desktop/policy.mjs) lets a frame load only an address the server is holding. The hosted demo has no reader: it shows [three fictional files](../public/document-example.js) with nothing running.

Shared Claude and ChatGPT pages are ordinary connected sites, recognized by exact address in the [site contract](../public/contracts-sites.js). Claude draws interactive pages in a frame on `claudeusercontent.com`, so that domain alone may sit inside a `claude.ai` page. Every other site still has no frames. A site’s address list is the cost of this: if Claude moves its files, pages look incomplete until the list is updated, and the browser fallback remains.

## From hillside to campus

All six regions now use two [batched landmarks](../public/landmarks.js) with separate dusk lamps and a shared reflection pass. The [new shores](../public/shorelines.js) use the same construction kit. [Regional joinery](../public/regional-joinery.js) and gallery reliefs are baked into existing surfaces. [Wildlife paths](../public/shore-travel.js) define foot placement separately from pelvis movement and use the existing pose clock. See the [six-room comparison](STUDIOS-17.md).

The garden walk and terrain share a curve and landing height. Seasonal foliage joins the hillside mesh with a per-vertex sway weight. A single clock drives the breeze, and reduced motion holds it still. The building derives window dressing from the same work areas and rug palette as the room. The cache key includes the work areas so a role change can refresh the windows while the picking coordinates remain stable.

The distant panorama never writes depth. [Exterior depth](../public/exterior-depth.js) keeps the hillside, stairs and supports in the same depth buffer as the room, so a near railing hides what is behind it and the slope hides a distant pier. The windowed Studio view still clears depth after the landscape because its glass masks an independent scene. Picking tests the same terrain in indexed batches, so a click cannot pass through the hill.

A trunk that would stand under the terrace moves to its nearest open side. The [canopy pass](../public/canopy-view.js) projects each camera-facing slab edge to the depth of each near tree. It uses measured crown height, radius and the floor rise to fade the entire tree before the cutaway can clip it. One extra draw handles the grove. A normalized byte attribute changes only for affected trees. The [sightline tests](../test/canopy-view.test.mjs) exercise terraces, secondary wings, camera travel and floor changes. Distant islands keep less expensive foliage.

The courtyard shares its footprint across room and building views. The ground floor combines a baked shore with a transparent water surface. A single scene clock moves the fish, wakes, birds and gondola. Reduced motion and building previews use the initial pose. The bonsai borrows the centerpiece’s folded leaf geometry at a lower subdivision count. Its whole crown draws once. Individual sprays on nearby trees give way to simpler silhouettes on distant islands. The [garden tests](../test/courtyard.test.mjs) check finite coordinates, reproducible poses, upper floors and a limit of seven draws and fewer than 35,000 triangles per garden.

The koi integrate twelve spine segments and move their fins on the same clock as the water. Shore birds use a skinned body with a breast, two wing roots and two independently weighted feet. The head has a blink morph. A pose is a function of scene time so returning to zero also restores the feet, eyes and wings. The [motion study](screenshots/shore-study.webp) samples both species at 0, 4, 8 and 13 seconds.

Wardrobe identity is separate from seat capacity. The room still prepares six desk rigs initially. Additional faces and outfit previews are prepared on demand. Browser example preferences now store separate face and knitwear fields. The decoder reads older six-face packed numbers before applying the expanded palette. Local desk preferences already use separate fields. [Wardrobe tests](../test/wardrobe.test.mjs) cover full and miniature actors.

The flock belongs to the exterior pass. One mesh follows the same terrain offset as the shore during a lift ride. Studio mode clips it to the panorama. Hillside and building views use exterior depth and the subsequent interior render to occlude it. Keeping it outside the room also avoids duplicate birds when both floors are captured.

The coast and campus share a hull and sail model. Campus batches the boat separately so it can rock at anchor. The water shader reads that position for the wake. Resize chooses open water outside the islands and bridges, hiding the boat when space runs out.

[Harbors](../public/campus.js) divide the full project list into pages of six. The desktop app still sends the whole list once, so a check covers every harbor and its counts travel with the map. The boat, the [harbor light](../public/harbor-light.js) and [open ground](../public/open-ground.js) are drawn in the water, and ordinary buttons sit beside them. On a small screen the buttons move into the dock. Open ground has no project key. It never joins a check and no bridge reaches it.

## Looks and places

An office’s [look](../public/look.js) is its landscape, light, room shape and furnishings. The module has no field for a path, person, desk or role, so copying a look between offices cannot carry one. The desktop app builds looks from the saved settings of offices it already knows, when the panel is opened. The same module picks the least-used region for a new office. The desktop app writes that region only when no settings file exists.

The [review lantern](../public/review-lantern.js) draws a followed pull request beside the office sign, which belongs to everyone, so the room doesn't credit a person at a desk. The [pull request watch](../public/pull-watch.js) decides what may be shown and the lantern only draws it. A result that is hidden or stopped puts the light out. During the routine check each minute it keeps the last light and says **Checking…**, which lasts 20 seconds at most. The lantern makes no requests.

[Garden places](../public/garden-places.js) are tested only after the room finds nothing under the pointer. A place behind the hill or the building does not answer. Each one calls an existing command, so it adds a route and no new authority. Every place keeps an equivalent button or key, because a canvas object is not reachable by a screen reader.

The [lift panel](../public/lift-panel.js) and [table note](../public/table-note.js) are ordinary buttons placed over their objects each frame. The engine reports where the objects are and the studio decides whether the room is calm enough to show them. A choice runs the existing floor and standup commands. The parked lift does not widen the camera’s view. Only a trip does.

[Springs](../public/spring.js) drive every small reaction, so one can turn around part way without a jump. [Nudges](../public/nudge.js) record where an object stands before moving it and restore exactly that. Without motion a spring goes straight to its goal. [Open ground](../public/open-ground.js) keeps one building and moves a water line through its materials in the shader, instead of fading between two models.

[Crews](../public/crew.js) fold subagents into the session that started them, using only the host's explicit parent. The rules run after every other source has named and marked people, so desk assignment, the scene and the building never see a subagent. The lead shows the most urgent state in its group and keeps its own last signal beside it. Desk marks and requests read that own signal, so a helper's answer never looks like the lead finishing. The host log is bounded, so a running helper also vouches for a lead whose signals have scrolled out. A finished helper doesn't. The full list stays in the activity log as evidence.

[Desk marks](../public/desk-marks.js) decide what is new at a desk and know nothing about the scene. They compare verified state between two reads: a conversation’s latest completed turn, an observed session’s signal and the ID of an explicit check report. The status board resolves which person a report belongs to. A dropped connection keeps the last known turn, so an old reply is not announced again. [Desk signals](../public/desk-signals.js) draw the marks and know nothing about their source. The marks hold a kind and a result, never message text. The lift and the list of floors summarize the same marks, and the lift chooses which floors to offer without reading the scene.

Observed signals land in small journal segments, written by many hooks at once. A hook that finds its segment already taken moves to the next instead of giving up, so none are lost. The reader goes back at least ten minutes, whatever the traffic, and [the budget](../observer/budget.mjs) then trims busy people first. A crowd can't push out somebody's fresh request.

A request stands until that session says something else or ends, because silence after a question isn't an answer. [Open requests](../observer/open-requests.mjs) finds the last word from each worker in the segments behind the recent ones and brings back any request nobody followed up. It remembers what each older segment says until the file changes. A helper's old request goes once its lead has finished a turn, since stopping a lead sends nothing for its helpers. Claude Code runs helpers in the background, though, so a lead can finish several turns while one of them waits. A few seconds after a request it also sends a reminder for the session, without saying who asked. [Reminders](../observer/reminders.mjs) folds that into the request it repeats, so one question counts once, and marks the request as confirmed. A confirmed request outlasts its lead's later turns. A reminder with nothing to repeat stands as the lead's own request. The log holds twelve hours or fourteen segments, whichever is less, so a very busy office can forget a request sooner. **Already handled** is a person's word that a watched request is settled. [Settling](../lib/settle.mjs) checks that the request is still the last word from that worker, then adds one line naming it to the log it came from. Every office that reads that log agrees, and clearing the log clears the mark. The line has its own type, so it can never pass for an answer, a finished turn or a sign of work. Returning to a window ignores all of this and uses recent signals only. Scenes, breaks and the scheduled standup wait five minutes for a request the office only watches, then carry on around it. For its own conversations it knows when the answer comes, and waits for that.

## People

[Characters](../public/characters.js) decides who somebody is and how they move. Four modules make what you see:

- [Tailor](../public/tailor.js) lofts panels, cords and rounds into one mesh for each moving part, and records which way every panel was knitted, cut or combed.
- [Limb rig](../public/limb-rig.js) hangs each sleeve and trouser leg from the chest or pelvis, a socket, a hinge and a wrist or ankle. Joints share their weight with the neighbouring cloth, so nothing pulls apart in a chair.
- [Cast hand](../public/cast-hand.js) bends the visitor's own [hand](../public/hand-form.js) into the five shapes an office needs. A hand stays one still mesh that blends between them, shared by everyone with that skin tone.
- [Fabric](../public/fabric.js) draws stitches, twill, strands and skin in the shader. It costs no extra draw and no image files.

People in windows are the same people with simpler hands and no cloth pattern. They must stay under 7,500 points each. Tests hold hands to the keys, mouse, mug, paper and chin within a few millimetres, so a new shape has to be seated again before it ships.

### Plants and cats

[Greenery](../public/greenery.js) holds the small plants: a clump of leaves, a hedge, settled snow. Each is one unit across, takes its colour from whoever plants it and carries its own shade, so the same clump works on a balcony, a campus lawn or a model garden. Single large leaves come from the [leaf brush](../public/leaf-shape.js), which shades each half smoothly and folds it once. The [near firs](../public/fir-tree.js) are drawn bough by bough. Distant ones stay simple. A room may hold 78,000 triangles, so a richer plant has to be paid for by something plainer. Green regions grow round, leafy bushes. Spears belong to the dry coasts and to winter.

The cats wear the same [fabric](../public/fabric.js) as people, with a brushed coat. [Cat fur](../public/cat-fur.js) says which way it lies, for the sleeping cat and the walking one alike.

### Timber and cloth

[Grain](../public/grain.js) draws one ash tile and one plaster tile when the office opens. Floors, decks, ceilings and furniture all read those two at true size, so a plank and a desk leg have the same rings. They are kept for the life of the page: a view that closes must not dispose of them. Chairs, books and bags wear the sofa’s [weave](../public/weave.js).

Outdoors the grain is worked out in the shader. [Sawn](../public/sawn.js) measures which way each rail, post and board was cut, so its lines follow the piece. The hillside and the [courtyards](../public/terrace-material.js) both use it. Anything not marked that way is judged by its colour, and brown means bark. Mark new joinery on the hillside, or it will look like a tree. Cut stone, footings and boulders have a mark of their own. Kyoto’s courtyard also takes snow in winter, on everything that faces the sky except the deck and the water. The Atlantic hydrangeas dry on their stems from autumn. A court that sits below the gallery has sides, so nobody can see out underneath it.

### Joints

A jumper is one mesh on the chest, and [the person](../public/characters.js) bends it after the bones are set: ribs round between waist and shoulders, the top of the neck goes with the skull, and cloth over a shoulder rises with its collarbone. Shoulders themselves never move with the back, so hands, cups and books need no correction.

### Hands and faces

[Everyone’s hands](../public/cast-hand.js) come from one skeleton bent into six shapes. A hand that no gesture has claimed hangs with its fingers together. A name’s first look comes from the [wardrobe](../public/wardrobe.js), which deals every face before repeating one. It is only a default. It never identifies anyone, and a saved outfit always wins.

## Walking inside

Stepping inside gives the existing scene a second camera. There is no second world to keep in step. The engine accepts an `eye` for a frame, draws the same room and reports what is in front of it. [The visit](../public/walk.js) reads people, floors and requests through ports the studio supplies and calls the commands the overhead view already uses. It has no way of its own to message, approve or launch.

| Module | Reason to change |
| --- | --- |
| [Rules](../public/walk-rules.js), [ground](../public/walk-ground.js) | How far a step goes, what stops it and which floor is under it. No drawing. |
| [Lift buttons](../public/walk-lift.js), [ride](../public/walk-ride.js), [panel](../public/lift-controls.js) | Where the buttons are and how presses become a floor, the timing of a trip, and how the panel is drawn |
| [Session](../public/walk-session.js) | Whether you are walking, talking, riding, paused or leaving, and so who owns the camera and keys |
| [Input](../public/walk-input.js), [thumbstick](../public/walk-thumb.js), [controller](../public/walk-pad.js) | Turning each device into the same few intentions |
| [Focus](../public/walk-focus.js), [display](../public/walk-hud.js), [list](../public/walk-list.js) | What is within reach and how it is offered |
| [Shell](../public/walk-shell.js), [hands](../public/walk-hands.js), [storeys](../public/tower-storeys.js) | Parts the overhead camera never needed: a roof, front doors, hands and the building around an upper floor |
| [Ceiling](../public/walk-ceiling.js), [ground detail](../public/ground-detail.js), [weave](../public/weave.js), [lift lining](../public/lift-lining.js) | What surfaces look like from a metre away |
| [Trail](../public/walk-trail.js) | Which spot the way back leads to |
| [Comfort choices](../public/contracts-walk.js) | Validating what is saved. A position is never one of them. |

Ground is surveyed from what is drawn, on a 5 cm grid, so furniture and walls can’t disagree with the picture. Each cell also knows how far it is from the nearest edge. A body that touches something is eased out along that slope and slides past, where whole blocked cells used to catch it on their corners. A frame’s travel is split into short steps, so a stall cannot carry anyone through a wall. Only ground connected to the lift counts, which is what keeps people out of sealed corners.

Close-up detail is worked out in the shaders the surfaces already have, from where a point sits on its piece. It fades before a thread or a blade of grass is finer than a pixel, so it adds no texture to download, no extra pass and nothing to the usual view from above. Needles and bark follow the slope of each facet and are told apart by colour, so plants store nothing extra. Fabric is marked per vertex, which keeps a room within its limit of seven draws. The ceiling is the one new object. It adds one or two draws, casts no shadow and exists only while somebody is inside with a floor above them.

An approval needs a fresh press on its own button. Opening a request puts focus on its text and ignores keys until they are released. The person is found by their verified ID each time, so someone who leaves is reported as gone and nobody is put in their place.

Headquarters on foot uses the same visit with [other rooms behind the ports](../public/hq-walk.js). People at the office are marked as away, and going to one brings you home first. It borrows the room the way the overhead visit does, hands it back when you leave and steps aside while the project’s layout is rebuilt.

Everything here has to happen without the picture stopping. [Same ground](../public/same-ground.js) keeps the last three surveys and compares the triangles that were drawn, so somebody else sitting down never costs a new one. Things nobody can stand on, such as painted shadows, petals and glass, are marked `unfelt` and left out. When the building itself grows, `engine.prepare` builds the new room and hillside a few milliseconds at a time and the office moves in when both are ready. [Kept programs](../public/kept-programs.js) holds on to compiled shaders between Headquarters and home. Only Three's built-in kinds are kept, because it numbers a hand-written shader afresh each time and a kept copy would never be found.

The first picture needs about sixty small shader programs, and drawing waits for each one in turn. On a new computer that froze the page for up to eight seconds. [Ready programs](../public/ready-programs.js) goes through one picture without drawing it, asks for every program together and shows the room once they are built. The panel beside it works meanwhile, and after twelve seconds the room is drawn regardless.

Balconies at Headquarters look down on storeys that are drawn like any others. [The balustrade](../public/hq-balustrade.js) follows the open edges of each floor plan, so a new bridge gets one without being told.

The trade-off is that each floor is surveyed when you reach it, and only one floor is held in memory. Neighbouring storeys are shells with lit windows, not live rooms.

Desktop mouse capture is the one new permission. [One rule](../desktop/policy.mjs) allows it for the main office window and nothing else.

## Visiting Headquarters

HQ borrows the studio renderer, camera and character rigs for a four-floor visit. A room snapshot restores the project camera, actor selection, cast and choreography on departure. A layout change during polling briefly returns the renderer to the project before reattaching the same visit. The briefing form stays mounted so an unsent message survives the update. Each lift transition uses a temporary capture of the outgoing WebGL frame, then releases it after the incoming room paints. Reduced motion skips the capture.

The project renderer retains its active room and lift landing. During a visit the four fixed department plans can share the same renderer and character pool. An idle callback advances one geometry batch at a time. A click completes the same pending build. Leaving HQ cancels preparation and releases the department rooms. The camera fits the unobscured part of the scene while projecting the world behind the desk panel. Labels and pointer picking use that projection too.

The shared elevation function controls terrain, windows, the shoreline and precipitation. HQ shows all three lower storeys from the terrace. The project cutaway draws up to five lower storeys to keep the coast in camera range. This visual cap has no effect on floor allocation.

The campus adds HQ as a separate destination after the project list. It has no project key, survey result or provider authority. The hosts and their costumes are authored scenery. Every action still resolves through the active project's existing planning, staffing, conversation or release-watch controller. The static demo uses fictional choices.
