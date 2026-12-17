# What crosses the office door

Garden Office runs on one person's machine. By default it shows signals from existing coding tools. In a trusted local project you can also open [conversations](CONVERSATIONS.md) and respond to provider requests at a desk. Separate [background invitations](INVITE.md) can start and manage Claude Code background workers. The provider enforces its policies in each case. A desk animation illustrates a signal and cannot confirm completion.

For a first evaluation, use the [local fictional walkthrough](ADOPTION.md#4-run-a-local-pilot). It runs in a temporary private state directory. No assistant account, hook installation, external API or real project is required.

## Base viewer

```text
Selected local folder             Private per-user Garden state
       │                                       │
       └───────────────► Node viewer ◄──────────┘
                            │   ▲
                 private HTTP on 127.0.0.1
                            ▼   │
                  Browser or desktop window
```

- **Process permissions.** Run under a regular user account with approved local folders and trusted executables. The selected path scopes normal behavior. File access still depends on the OS user, Git configuration, environment and optional child programs. Avoid untrusted repositories, shared state directories and network mounts.
- **Project selection.** `--project` resolves a local path. The page gets a project label and opaque identifier. A browser launch without a path uses the current directory. A packaged desktop welcome window uses a private example directory. Selecting a previously connected project can show existing history and linked worktrees immediately.
- **Loopback boundary.** [The server](../server.mjs) listens on `127.0.0.1` and gives each launch a random 24-byte path token. It checks the Host header and any Origin header. Explicit mutations require the same origin, POST and an action-specific `X-Garden` header. API responses use `no-store`. Images and fonts can be cached privately for an hour.
- **Local access.** Treat the launch address like a secret. It is printed in the terminal and may appear in browser history. A local process or extension that learns the address may access the viewer. Do not expose the server through a tunnel, remote port forwarding, reverse proxy or shared browser session.
- **Presentation.** Fonts, images and scene assets are bundled. Weather and daylight use simulated settings and local time. The [desktop window](../desktop/main.mjs) uses an isolated session, restricts renderer requests to its private viewer and allows controlled clipboard writes. Browser extensions, screen recording, clipboard history, notification logs and OS backup policies remain separate.

## Choose data sources individually

These features have different trust requirements. Only use approved integrations. Local actions can invoke other programs under the current user's identity. Those programs retain their own credentials, logs, settings and network behavior.

| Feature | Input and visible result | Review before enabling |
| --- | --- | --- |
| [Host hooks](CONNECT.md) | The host starts the local Node observer with event JSON on stdin. The signal becomes an activity category, host, time and opaque identity. A recognized model, seat, helper relationship, question, permission or task signal can accompany it. | Raw stdin can contain sensitive fields. Capture discards prompts, commands, inputs, results, responses and transcript paths. It does not open transcripts or make network calls. Hooks keep running while the viewer is closed. |
| [Optional Claude interruptions](CONNECT.md#optional-claude-interruptions) | Marked parent hooks hash the prompt UUID with the checkout-scoped session key. A matching cancellation can dismiss the waiting cue. | Only the fingerprint enters the rotating local log. The viewer receives an interruption flag. No prompt UUID, content or interruption reason is retained. |
| [Claude invitations](INVITE.md) | A confirmed local POST passes a message in the CLI argument list. The office checks ownership with Claude’s session listing. A requested log tail can include tool output. | Off by default per server. Captions and pending messages live only in memory. The OS may expose command arguments. Host history, provider traffic and billing follow Claude Code settings. |
| [Continue here](CONVERSATIONS.md#continue-here) | The selected desk supplies an opaque session key. Background control checks Claude’s listing. Personal resume checks the provider’s folder-scoped history or listing on confirmation. | The server matches the thread locally. Provider listings may include titles and previews. Only the resumed desk can display its returned history. No automatic message, approval transfer or new Recent link. |
| [Claude Code watch](CONNECT.md#watch-claude-code-without-hooks) | `claude agents --json --cwd` returns a live listing. Garden limits the result to the selected checkout and displays coarse state and session kind. | One checkout at a time. Refreshes about every 20 seconds, including while hidden on desktop. Desktop can remember a verified watch. Optional names appear on tags. Names, process IDs and paths can reach the local parser. No listing is written to the activity log. |
| [Codex reader](CODEX.md) | A user-selected Codex executable runs a short-lived app server over standard I/O. `thread/list` and `hooks/list` return recent chat metadata and hook registrations for selected paths. | The response may include text previews, titles and unrelated hook details. The parser discards these fields. Directory data stays in memory. Optional shared account limits can contact OpenAI. A requested return link contains a raw thread ID and can pass to the registered OS handler. |
| [Claude usage](USAGE.md) | A copy of status-line JSON can supply context remaining, five-hour usage and a reset time. | Enable separately in your renderer. Full input reaches a local helper. Keep it off the command line and out of logs. |
| [Planning](../lib/staffing.mjs) | Local Git reads changed paths from up to 120 recent non-merge commits and computes area counts and recurring pairs. | Only summaries reach the planner. Optional daily trends use observed activity from the opened folder. |
| [Linked worktrees](CONNECT.md#one-office-for-linked-git-worktrees) | Git's local registry supplies candidate checkout paths. The picker can show folder names. Automatic desk placement reads eligible branch names and HEADs into the local planner. Disconnect review checks open conversations, local status and commits ahead of the local upstream. A separate desk option reads local branch names and tips and sends the chosen base, commit and new branch and folder names to a provider on confirmation. Selected checkouts contribute retained activity and notes. Optional ticket hints derive from branches. | Review each selection and its saved history. Removing a selection leaves the other checkout's data intact. Optional cleanup review exposes both paths and revisions. Copying puts them on the system clipboard. |
| [Changes](../lib/changes.mjs) | On request, local Git status reads tracked and untracked paths. The server returns counts and can compare tracked path overlap. | The [Git reader](../lib/git.mjs) disables optional locks, network protocols and lazy fetches. Git can still inspect files and use local Git configuration. The viewer does not stage or commit changes. |
| [Desk review](DELIVERY.md) | Opening review reads a bounded tracked patch, paths in the patch, branch and HEAD into the private viewer. Delivery can additionally inspect the index, origin URLs and local tracking refs. End checks remaining changes and the local upstream. | A follow-up sends only the reviewed message. Adding patch text is optional. Separate delivery requests include branch, revision and verification details. A publishing request shares the GitHub destination with the provider. The agent can change files or publish using its permissions. Provider history can retain messages. |
| [GitHub PR checks](../lib/github.mjs) | A local preview reads `origin` and HEAD. An explicit check runs `gh pr view` with a verified `github.com` repository and PR number. Results include state, review and aggregate check counts when the head matches. | This contacts GitHub with the CLI's credentials. Following a PR allows a read about once a minute while active, for up to 30 minutes. Stop the watch to end refreshes. Skip this integration for offline use, unapproved repositories and other GitHub hosts. |
| [Local desk notes](STATUS.md) | A person or existing session explicitly writes a short question, reply or meeting signal. Anyone with board access can read it or use any seat number. | Notes are plaintext. Shell arguments and histories can retain them. If an agent reads a note, that text enters the host's context and may reach its provider. Never put secrets or customer data in notes. |
| [Return shortcuts](RETURN.md) | An opt-in fingerprint links a host event to a dedicated Windows Terminal window or tmux pane. A click can request focus or select a pane. | The server checks process or pane metadata. It reads no terminal content and sends no keystrokes. Ordinary focus hooks can still run. |
| [Desktop and campus](DESKTOP.md) | The desktop app holds recent project paths in memory. A manual campus check reads retained hook activity from visited offices and their previously opened, still-selected worktrees. Optional notifications show a generic attention request. | Campus counts may be stale. The check does not start readers or run Git in other projects. Review desktop visibility, notifications and any login setting separately. |
| [VS Code launcher](VSCODE.md) | After review, the extension passes a canonical local workspace path to a separately selected desktop application. | The path can appear in process arguments. No editor text, terminal capture or automatic hook changes. Use a trusted local workspace and an approved app installation. |

### Workspace links and session discovery

In the desktop app a workspace link grants one personal chat a choice of working folder. Planning reads bounded Git change lists from explicitly linked repositories. Saved links retain local folder paths and physical identifiers. Temporary links live in memory. Unlinking leaves files and saved conversations intact. [Folder controls](WORKSPACES.md)

Choosing **Resume a conversation** for Claude Code checks the selected local project directory under the Claude configuration home and calls the provider's local session listing. It considers at most 96 recent candidate logs and reads up to 64 KiB at each end of each. The list returns custom titles, timestamps, availability and opaque selections. Message bodies and native thread IDs stay out of the picker. A saved link retains the native ID, folder identity and desk metadata locally. Imported links are checked again on resume.

### Conversations you open in the office

**New conversation** checks for native executables. The review screen receives the resolved project folder and application path. Trusting them starts a CLI with your account environment. Codex desktop sign-in opens a verified provider login URL in your browser. Credentials remain managed by Codex. Provider hooks, configured tools and model requests may transmit data, change files or incur usage.

The private viewer sends your text and files to the local server. Selected files are staged in memory until sent, discarded or the session ends. Text attachments become named message data. Images travel as image inputs. Only sending submits them to the provider. The server holds recent conversation content and pending decisions in memory for each open desk. Reloading a browser loses unsaved text but can reconnect to running sessions. In a remembered personal thread, **Save draft…** writes one unencrypted text copy up to 4,096 serialized bytes. Attachments and provider decisions are excluded. Use **Delete copy** or **Forget**. An accepted send of the matching text attempts to clear the copy. Closing a browser tab leaves the server running. Forwarding sends the reviewed text to another provider session. Provider history and external effects can survive closing the office.

### Project mail

**First visit.** The optional guide summarizes the current office catalog, linked folder availability and installed tools. Only the existing folder picker can add a workspace. Skipping the guide saves a preference. Cat choice and terrace geometry are visual preferences. A room code can include the terrace, never a folder or session. The public practice chat is fictional. Microphone recording is outside this release.

**Reception.** Selecting **Talk to Maya** checks the current office’s conversation catalog. The planning disclosure shows the one-message instructions sent with an intake request. You can skip them. They stay out of the displayed human goal but may be retained in provider history. Reviewing a suggestion reads the reply and checks proposed desks locally. Approval shares the goal, roles and selected context with fresh provider sessions. Check linked project boundaries before approving.

**Activity captions.** Only a coarse activity category reaches a name tag. Exact recognized tool labels can produce a specific activity. Unknown tools give a generic indication. The artwork never requests an extra provider turn.

[Project mail](PROJECT-MAIL.md) stores selected external excerpts, optional receipt destinations and status outside the checkout. The connector reads credentials from its operator environment. Credentials and raw responses stay outside the renderer. Selecting **Use as reference** copies source text to an editable intake draft. A receipt requires explicit approval and a separate operator run. Only the reference ID, source and a fixed human-selected status go to the reviewed relay. Claimed deliveries are never replayed.

### Approved team assignments

A personal gallery picture stays in the current local window. The browser decodes selected PNG or JPEG pixels and scales them to at most 768 pixels on the longest edge. Garden Office does not send the file to the project server, providers or shared layouts. A screenshot or screen recording can still show it.

The review table links the last reviewed follow-up to the messages already in the active desk’s transcript. Opening or refreshing the review can return that local question and answer to the same desk. It uses a fingerprint to compare revisions. It retains no extra copy of the messages on disk and removes the exchange from view when either message expires. Standup gets a reply indicator and whether it is a reviewed reply, alongside the existing desk and turn identifiers. **Copy exchange** puts the displayed exchange and revision on the system clipboard on request. That clipboard can be shared by your operating system.

After a reviewed worktree request, the desk keeps a local fingerprint of the source and registered paths, the requested branch and the approved base in memory. Refreshing review compares the Git registry and checks bounded Git metadata for the matching new checkout (`.git`, `gitdir`, `commondir` and `HEAD`). This check never runs a command in the new checkout, reads its working files or connects it. The result shows a status, branch and matching revision when available.

The quick review sends proposed members, limits and a SHA-256 digest of the pending request to the local server for verification. The request and supporting reply stay in the page until approval. The server validates the exact text against the digest before dispatch. Editing the plan can open the full planner, which submits an explicit preview to the local server.

A [team plan](TEAMS.md) authorizes automatic launches and messages within the reviewed roster, folders and limits. Shared goals, context, roles, tasks and returned results can cross providers. The planner uses the provider default model. Copilot runs through its native CLI over standard I/O, without a separate listener. The server keeps the active plan and recent message events in memory until dismissal or shutdown. Files and provider history follow their own retention rules. The office can cap its own launches and turns. Provider-internal work and charges remain outside those counters.

### Where information can leave the machine

The base viewer requires no external service. Independent tools such as npm, Electron installers, GitHub CLI, coding assistants and the browser can have network access. Use managed network controls to enforce restrictions across child processes. The in-app controls describe user choices and do not implement organization-wide policy.

The public demo is a separate static [Pages build](../scripts/pages.mjs) with a fictional feed. Opening it, following external links or loading remote README badges generates ordinary web requests. A [postcard](../public/postcards.js) copies a public demo link with scene choices, room dimensions, features and a sequence of desk roles. It omits names, project IDs, tickets and notes. Review even the role mix before sharing. Clipboard sync, copied hook previews, recaps, screenshots and exported artifacts need the same handling as other project material.

## What remains on disk

Use a private local directory with appropriate OS access controls. The default is `~/.garden-office`. To change it, set `GARDEN_OFFICE_HOME` to the same absolute path in the viewer, hooks and helpers. Data is local **plaintext**. Stable fingerprints can link events over time. Treat them as sensitive metadata.

| Directory | Stored information | Retention |
| --- | --- | --- |
| `residents/<project>/team-summary.json` | Last assignment time, desk numbers, standard roles, providers and reply and review states | Replaced at the next start. Dismiss or forget to clear. No message or goal text. |
| `residents/<project>/inbox.json` | Local pairing IDs, excerpts, relay destinations, receipt status and duplicate fingerprints | Up to 12 references across the project and 512 fingerprints per source. Disconnect each source to clear it. |
| `conversations/` | Optional saved draft text and local resume links with provider thread IDs, model preference, name, task label, desk, timestamp and opaque checkout identity | Up to 48 per project. Use **Forget** on a closed link or remove the directory after shutdown. Provider history is separate. |
| `events/` | Activity signals and any optional return-target fingerprints | The viewer reads up to 600 events from 12 hours. Storage rotates in hourly segments, up to 14 completed segments plus the active segment. |
| `updates/` | Explicit local note text, seat and timing | Up to 120 shown from 12 hours. |
| `usage/` | Validated numeric Claude readings and opaque keys | Latest sample per session, up to 50 sessions per project. Expires after five minutes. |
| `reviews/` | Last review time and up to 720 opaque reviewed IDs | Updated on review or removed by project clear. |
| `workflows/` | Optional daily peak counts and category flags | Up to 14 local calendar days. Disabling trends clears the saved summary. |
| `studios/` | Layout, display choices, custom character names, roles and optional chat labels | Saved independently of activity history. Clear labels in the chat directory or retire the state separately. |
| `worktrees/` | Selected checkout fingerprints and the ticket preference | Persists until changed or retired. Actual ticket hints are derived on read. |

**A visibility window is not a deletion deadline.** Expired activity, updates, usage and trends are pruned during later access. There is no always-running cleanup job. The local walkthrough can leave a temporary folder with fictional state.

Outside the Garden state folder, the browser can keep display preferences, example settings and absence timestamps in local storage. Desktop window positions live in `garden-windows.json` under Electron's user data directory. Host hook configuration, native app data, project files, OS logs, backups, browser storage and shell history follow their own retention policies.

## Disconnect and retire

1. Stop active watches and close the viewer. In each checkout, remove only the Garden Office entries you added to `.claude/settings.local.json`, `.codex/hooks.json` or `.github/hooks/garden-office.json`. Remove the optional status-line helper. Restart affected host sessions as needed. Remove terminal bindings and disable any separately enabled login item.
2. If retention policy permits deletion, run the following **once per affected checkout**, using the same user, storage location and project path while the folder still exists.

   ```sh
   node observer/setup.mjs --project "/approved/local/sample-project" --clear
   ```

   This removes local activity for all hosts in that checkout, usage samples, updates, review markers and daily trends. It leaves host conversations, host configuration, linked checkout histories, preferences, chat labels and worktree selections alone.
3. Apply your organization's retention procedure to remaining preferences, any dedicated private state folder, browser and application data, configuration backups and build artifacts. Uninstall the optional extension and desktop application through the approved channel. Keep unrelated host data intact.

## Provider handover

[Pass the desk](CONTINUITY.md) previews a user-editable note locally. The optional checkpoint fields become plain text within that same note. The open desk keeps edits in browser memory for one eligible reply, without saving consent. Sending clears that draft. A confirmed startup failure can restore the fields in the open sheet. Uncertain deliveries cannot. At most 16 recent launch previews are held in memory, with two minutes of validity. Back or closing before send requests removal of the individual handover preview. This local request includes only the action, office visit, completed turn and preview IDs. If it fails, the normal expiry still applies. Once submitted, the action cannot be withdrawn this way. The receiving native provider gets the exact reviewed note after explicit trust. Its normal project access, settings and retention apply. The office does not send old provider IDs, tokens, tool outputs, permission responses or attachments automatically. Check the note for quoted private data. An explicitly saved Recent entry for a handover can hold a fallback opaque appearance key and the previous provider’s name. This adds no earlier provider thread ID, note, transcript, delivery receipt or trust decision. Older cards without a provider label remain valid. The original thread and shortcuts are unchanged.

Conversations can show the origin provider on a live desk and mark a pending submission. For up to eight handovers closed during submission, the running project service keeps only the local office visit ID, two provider labels, seat and time. The list is available in local conversation status and catalog responses until the service stops. Dismissal is local to the open page. The notices contain no provider session key or message and cannot reopen a desk.

**Fill next step** checks the saved release watch through its local status endpoint. The topic can reflect local project signals. The inserted plan uses built-in questions, tests, stop conditions and dated public release links. No raw activity records or release prose are inserted. Further edits are ordinary text and the plan grants no permissions.

The separate developer trial writes a public test brief, claims, sanitized event sequences and measured outcomes to a new user-selected directory. It sends the fixed public task and recent measured examples to Claude Code. Local state is retained until you remove it. See [trial limits and stop instructions](CONTINUITY.md#a-bounded-unattended-trial).

The **Handover rehearsal** view accepts one explicitly selected local result file of up to 16 KiB. A round contains up to eight cases of four to ten known steps, numeric observations and a pass flag per case. A final outcome contains a timestamp, state, attempt count, passed count and optionally a fixed reason code. The trial never copies an exception message or raw provider reply into the outcome. Only built-in labels and validated values are displayed. There is no upload, execution, persistent file handle or saved report in the office. Clearing or closing the view leaves the original file untouched.

## Work tool visibility

The optional [work tool check](WORK-TOOLS.md) sends up to eight command names to the local office. The response reports visibility using filesystem metadata. It does not start a shell or tool, return paths, inspect accounts, save names or attach anything to a conversation.

## Release watch

Each explicit project starts with the watch off. After **Start release watch**, the local server sends a GET to the [latest release API](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) on `api.github.com` for exactly one of `anthropics/claude-code`, `openai/codex` or `github/copilot-cli`. GitHub can see your network address, request time, selected repository and the Garden Office user agent. The [reader](../lib/release-reader.mjs) supplies no project data, cookies or account token, rejects redirects and caps responses at 512 KiB and ten seconds. By default it keeps the tag and publication date. Opting into topic hints lets a [local keyword matcher](../public/contracts-finding.js) inspect the first 64,000 characters of the release body and retain up to three known subject IDs per finding. This uses the same response. It never stores or forwards the release body. The release URL is built from a fixed repository and validated tag.

**Why this project?** compares retained topic IDs with existing worktree availability and up to seven days of the watched tool’s visible activity categories. It runs on request in the browser. No additional project files, messages or provider histories are read. It does not save the comparison or make a new external request. Proposed drafts can reflect the topic selected, but omit the local observation, activity counts, names, paths and session IDs. The user can edit the draft before sending it.

The [scheduler](../lib/resident.mjs) keeps a project-specific `residents/<key>/watch.json` under the Garden state directory. This contains the schedule, source, local check times, daily counter and up to ten tag records with first sighting times, read flags, optional follow-up flags, local defer or keep decisions and any approved topic IDs. A follow-up flag does not extend retention. Disabling hints removes topic IDs. A replaced project folder does not inherit the watch. Pausing, stopping the server or suspending a project can cancel a pending read. A request already sent can still reach GitHub. A crashed check reserves its attempt for five minutes before being shown as failed.

A [paired worker](IRIS-WORKER.md) makes these anonymous requests on its own host. The office has no local schedule for that watch. Only the signed status file travels through a transfer mechanism you choose. It includes the verification key, sequence, assignment settings, health, timestamps, budget usage, public tags and optional topic IDs. Signing authenticates the file. Anyone with the file can read it. Keep the private key and worker state out of the transfer. Check the fingerprint through a separate trusted channel.

The local server verifies each selected file and stores the fingerprint, sequence and last accepted snapshot. **Follow a synced file** reads the selected file once a minute while this office is open in a supported browser. File access ends on stop or reload. After five minutes without a fresh report, status becomes stale. Assignment authority expires within seven days. Read flags, decisions, follow-ups and discussion links stay local. Disconnecting removes the local record. Stop the remote worker separately. Copies in the transfer service follow its retention policy.

Use **Retire watch** to erase this record’s findings and schedule. The project key, budget day and counter remain. Clearing office activity is separate. Copying a URL uses the system clipboard. Drafts use fixed office questions, the tag, date and source. A question sent to another desk or an approved team brief follows normal conversation rules, including provider history and permissions. Continuing a conversation uses its separately saved Recent link. When you select **Link to Iris**, the watch stores an opaque reference to the chosen Recent entry. It holds no provider thread ID, transcript or draft. The reference is available to the private watch controls and omitted from ordinary activity. Unlink or retire the watch to remove it. Forgetting the Recent entry makes the reference unusable. Restoring that exact provider thread in the original folder can make it usable again. Catch-up drafts are built in this window and include at most three public source links. Retiring a watch cannot remove earlier messages or drafts.

## Pocket view

Pocket is an optional read-only link for one phone. The [phone page](https://jbarnell1.github.io/garden-office/pocket.html) loads static assets from GitHub Pages. Opening the page makes ordinary web requests to that host. The phone page has no office API. Garden Office never puts pairing material in the page URL. You transfer the two short-lived codes yourself. They can include local addresses and session details. Use a private channel you trust.

The browsers establish a [WebRTC data channel](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels) with [no configured STUN or TURN servers](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/RTCPeerConnection). The pairing codes keep local UDP host candidates only. Each browser displays a short comparison derived from both certificate fingerprints. Compare the displays before approving. This does not establish a person’s identity or protect an untrusted endpoint.

After approval the office sends only working, waiting, idle and error counts for its conversation desks. No names, prompts, project labels, session keys, message text, photos or actions are included. The browser receives network traffic directly from its peer. The office rejects incoming application messages. The phone holds its latest totals in the page, clears on disconnect and does not save the session. Timers expire after five minutes for pairing, one hour for viewing and one minute without fresh updates. A suspended tab can delay timer callbacks. The local HTTP server stays bound to loopback.

To repeat the local browser test with Playwright and Edge, run `node scripts/check-pocket.mjs --channel msedge`. It serves the phone assets from memory in an isolated browser context, uses simulated agents and exercises real WebRTC on the same computer. It does not write pairing codes to your clipboard.
