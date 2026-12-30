# 3D studio guide

[Back to Garden Office](../README.md) · [Interactive demo](https://jbarnell1.github.io/garden-office/)

[Try the courtyard wing](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.clear.920.84.58.2.7.irgspt) or use **Layout → Room templates → Atrium**. [See how the bridges, pavilion desks and HQ lift work](ARCHITECTURE-16.md). For a local introduction, follow the [six-desk working day](WORKDAY.md).

**First visit.** The desktop app opens on your own office. The first time, it asks where you’re working today. After that it returns to the office you last used. The example is a quiet link at the door and stays under **Office tools → Visit the example**. For a guided introduction, open **A first visit with Maya**. Choose **Bring in work I’ve started** to gather several folders and pick up existing conversations. The guide lists installed command-line tools. Each provider handles sign-in. Continue to Maya, choose **+** to start or resume, or try a fictional chat when practice is available. The introduction runs locally and sends nothing to a model. Skip it with **×** and reopen it under **Office tools → First visit**.

See [How Garden Office works](ARCHITECTURE.md) for the relationship between a character, a conversation, a provider turn and a resident assignment. It includes the recovery rules and offline evaluation commands.

## Bring in my work

Choose **Bring in my work** when you arrive or use the sprout in the desktop header. Maya groups people by their connected folders. Expand **See what I found** to check where each person came from. Recent links and ambiguous matches wait under the proposal. Use **Choose folders myself** for another folder, host or provider history. Unlinked terminals cannot be discovered just because their windows are open.

Choose a name to change a desk label, role or building, or keep a shortcut at HQ. A different building gets a shortcut back to the original office. **Let’s adjust** understands short requests such as “Move Iris to Concierge. Keep the reviewer at HQ.” Unrecognized requests stay for review. **Ask Maya to sort** optionally sends a reviewed set of aliases and hints through Claude Code. Use the local proposal to avoid using a provider turn.

Choose **Looks good**, then a person to visit. **Visit saved desks** reopens that directory. **Undo** reverses the last arrangement. **Arrival rules** lets you pause or forget preferences. A folder rule needs an existing activity grant. Matching arrivals can be suggested or displayed automatically. They never send messages, acquire a writer or grant more access. A missing office or changed session may need another check.

### Keep a terminal nearby

Use the **Terminal** icon or **Ctrl + backtick**. Choose **New terminal**, check the folder and confirm the shell. The shell runs under your own account, including startup files. Check any command before running it. Hiding the drawer keeps jobs running. Closing a pane or quitting can stop them. No commands are restored on restart.

![Practice terminal beside the studio](screenshots/office-terminal.jpg)

The menu offers splits, search, text size, screen reader mode and a different shortcut. Use **Ctrl + Shift + F** to find text and **Ctrl + Page Up / Down** to change panes. With supported hooks configured, choose **Seat** to visit a person in a pane. Open **? → Terminal at this desk** for the return trip. When there is no verified link, choose a starting folder for a new terminal.

Select output, choose **Ask about this**, remove anything private, confirm the recipient and prepare the draft. Review the quote and add your question before sending. In the [fictional walkthrough](https://jbarnell1.github.io/garden-office/#home), try `git status`, `npm test` or `claude`. Reload to start fresh.

## Bring your existing work into the studio

Most work is already under way when you open an office. Rest the pointer on an empty desk, tap it, or press **Tab** until you reach its **Free desk** tag. The desk offers a seat:

- **Bring a chat you’ve started** opens a short list of recent Claude Code chats from this office’s folders, with a search box when there are more. The list is read when you open it, never when you hover. Choose one and it belongs to that desk.
- **Start something new** begins a fresh conversation there.
- **Codex, Copilot or several at once…**, inside that list, opens the full view described below.

Someone you brought in keeps their desk while they’re away. Their chair wears a shawl and a quiet tag shows their name. Select them and choose **Welcome back** to review the folder and resume. **Someone else** gives the desk to another chat, and the first person’s link stays in **Recent**. Nobody is shown as working until their conversation is open. [How desks work](WORKSPACES.md#start-from-an-empty-desk)

To gather a lot at once, choose **Conversations → Bring in your work**. Add several folders at once, or use a VS Code workspace file. Tick where to look, then pick the conversations you still need. Each gets a name, a task label and a private link in **Recent**. Nothing opens or sends until you review that person’s folder and choose **Resume**. [Step by step](WORKSPACES.md#bring-in-work-youve-already-started)

The rest of this section starts or resumes one desk at a time.

In **Local sessions**, use **+** to choose a provider and folder. Pick **Start fresh** or choose an open desk or saved link under **Continue in this folder**. For an older conversation, choose **Browse** under the selected provider. Codex and Copilot ask you to verify the application and folder before listing recent titles. Expand **Model & settings** to name a new desk or change its permissions. Claude Code starts in **Auto** and asks about risky actions. Click the model below the worker’s name to change settings between turns. Type **/** for that agent’s commands. [Conversation guide](CONVERSATIONS.md)

On desktop, open the project name → **Workspace folders**. Link each repository you want included in local suggestions. A parent folder can hold the office without being a Git repository. [Workspace guide](WORKSPACES.md)

[Name the office](WORKSPACES.md#put-a-name-on-the-door) to find it on the front door tomorrow, with the same folders and people. **See your folders** lists who works in each one.

Choose **Talk to Maya** to continue an intake conversation or review a new connection. Describe what you need once. Open **Planning with Maya** to inspect or skip the planning instructions for the next message. A response with a proposed team offers a role count to review. **Suggest team** uses a local estimate if no proposal was recognized. Read who will do what and where. Choose **Adjust with Maya** to change the scope in conversation, then review the revised plan before choosing **Approve and start**. [Walk through a morning with Maya](MAYA-DAY.md). [Team guide](TEAMS.md)

### Glance at a desk

An occasional caption like **Editing…** appears under a name. Hover, focus the name with the keyboard or tap to read the activity. Captions use broad actions from the current session. The office keeps commands, paths and message text out of the captions. One appears at a time, for about five seconds. Quiet view hides them. The [public example](https://jbarnell1.github.io/garden-office/) uses fictional activities.

For history, desk assignments, Git status and host connections, expand **Office tools**.

## Take a tour

In the [interactive demo](https://jbarnell1.github.io/garden-office/), select **Canopy · Demo** or **Demos** beside the logo. Try [First visit](https://jbarnell1.github.io/garden-office/#firstday) for four hands-on steps. Use the amber cue to visit Finn. Open **Changes → GitHub → Try example** to compare a pull request and a pending approval. **Skip** leaves you at the current desk.

Choose **Explore freely** for the studio, **Morning return** for a pending approval, or **Guided handoff** for a seven-step review. Switching scenes starts a fresh story. These examples run entirely in your browser.

![Choose a fictional story or the project campus from the demo menu](screenshots/demos.webp)

### Run a private copy

Use Node.js 20 or newer. The browser edition has no runtime packages to install.

```sh
git clone https://github.com/jbarnell1/garden-office.git
cd garden-office
node server.mjs
```

Open the private address printed in your terminal. The example opens **Canopy**, a fictional project with eight people across two floors. The studio needs WebGL 2. The example needs no credentials or model calls. Stop the viewer with Ctrl+C. Use `--port 0` to request a free port if 4173 is busy.

Choose **Practice chat** in an empty office or in **Example**. Review a fictional edit, type **review**, then choose **Try every pair** to explore a second opinion. Practice uses scripted replies on your device. Returning from Example restores your open draft and staged files.

For a guided workflow across both hosts, run `npm run demo` and open the separate private link. **Simulation** walks through a review, a group of subagents, an upstairs handoff, an approval, a standup and a departure. Click the action in the lavender card to advance. The walkthrough uses fictional events, sample Git history and a fresh temporary folder. It needs no accounts or hooks. Replay clears the simulated signals and desk notes. Keep real notes out of the demo.

1. Choose **Peer review** and turn on **Follow the scene** using the focus icon next to the zoom controls. The camera moves closer as the pair meet, then pulls back. Click a name tag to stay with one person instead.
2. Drag to orbit, Shift-drag to pan, scroll or pinch to zoom, and press Escape to reset. With the canvas focused, use the arrow keys and + or −.
3. Play **Desk visit**, **Coffee break** or **Reading break**. Pause, scrub the timeline, skip to the next part or compare motions at half speed.
4. In **Layout**, choose a team size or use **Suggest team**. Assign each desk to reception, review, the studio, planning, GitHub or Teams. Resize the building, shift the front bay or change the planter and glass study. Applying a layout recalculates routes across the building. Open **Room templates** to preview Cove (2 desks per floor), Loft (4) or Atrium (6). **Copy code** shares just the floor shape and furnishings, including custom drafts. Use **Paste code** and **Preview** to try another room. Undo the preview or choose **Apply layout**. Your people, names, projects and scenery stay local.
5. Open the clock for **Light & landscape**. Choose **Cascadia**, **SoCal**, **New England**, **Kyoto**, **Venice** or **Cape Town**. Try **Partly cloudy** around noon and watch the light cross the desks. Tilt down by dragging downward to explore the shoreline, or up to look across the bay. On clear days in **Hillside**, look for three martins banking above the roof and returning lower over the water. They also fly past **All floors**. Switch **Hillside** to **Studio** for a cutaway with the view confined to the windows. To hide the flock, turn off **Seasonal particles and birds** in **Motion and display**.
6. Try **Take the lift**. Ada visits Aya upstairs and rides back to her own desk. While she walks to the glass lift, the viewer prepares the next floor. Both rooms slide past the same cab as the camera follows it. Use the floor directory to explore the planning loft or start **Standup** to visit each occupied desk.

7. Select **All floors** or zoom out again at 75%. The arrow beside **All floors** lists floors, headquarters and the project campus where available. Each window represents one desk. Select a window or use the floor directory to glide inside. Try Ivy upstairs, then follow the example handoff to Iris. With ambient motion disabled the jump is immediate.

### Try the furniture

Pause the pointer on a piece to discover what it does, or tap it directly. Dragging still moves the camera.

- Tap the [turntable](LISTEN.md) on the back cabinet or press **R**. Use its power button and choose a sleeve. You can browse the artwork in silence.
- Hover over a computer or the front of a desk to find its owner, even when they’re across the room. Click to visit. On a phone, tap once for a preview and again to visit. Someone typing may look up to greet you. A hand resting under the chin is a thinking pause. Look for the raised hand and amber light when the host needs you.
- A lit desk lamp means something new to read: a **New reply**, or **Turn ended** in a session you are only watching. The bud vase shows the last checks that desk reported. It flowers on a pass and droops on a failure. Visit the desk to reset both. The same words appear beside the name in the roster. To hide the lamp and vase signals, turn off **Illustrate local events and breaks**. To see them now, choose **Guided demo** and step through to the end.
- The framed landscape opens the weather and light controls. The glass lift waits beside a building with two or more floors, and its lamp shows the floor you are on. Point at it or tap it to choose another. From the keyboard, tab to the lamp, press Enter and use the arrow keys. An amber number means someone on another floor needs you, and a gold dot means something is new there. Each floor’s button says what it is. In a tall building the lift offers the floors that matter most and **All floors** lists the rest. In Local sessions, rest on an empty desk to [bring in a chat or start one](WORKSPACES.md#start-from-an-empty-desk). You can also [invite a Claude background worker](INVITE.md).
- Open the planning board on either floor or press **P**. It links to **Layout** and can show how many commits each tracked checkout is behind. Counts use the remote-tracking refs already on disk. The fetch age belongs to the checkout and may reflect a different branch. Garden Office does not contact the remote or show commit text.
- With invitations enabled, select an invited lead at the board and review the check-in before sending it. To answer a question addressed to the [owner’s seat](STATUS.md), visit the requesting desk during standup and reply in Desk notes. The reply stays on the local board.
- Select the round table to start a standup. In [Morning return](https://jbarnell1.github.io/garden-office/#morning), a blue envelope on the table invites you to catch up. It clears when the standup ends. A bubble over the table counts the updates waiting, and choosing it starts the standup too. With a mouse, the side panel’s floor arrows and **Standup** button fade while the lift and table are in view. Move to the panel to bring them back.
- In the animated example, the coffee counter plays a coffee break.

Choose **Follow the scene** and play **Desk visit** or **Peer review**. The camera moves in as the two workers meet. Watch the listener lean forward or both workers glance at their notes. These gestures illustrate the scene and carry no approval or completion status.

For a quieter moment, try **Reading break**. Ada lowers her book and gives Marmalade a slow blink. Watch the tabby turn an ear, lift her chin and blink back. The camera returns to your original angle as Ada leaves. Once the cat settles, tap her and watch her lean into your hand. Turn off ambient motion to let Marmalade sleep through the visit.

![Ada and Marmalade by the library window](screenshots/reading-break.webp)

Choose **Motion and display → Office cat** for Marmalade, Juniper, Poppy or Harbor. Their coats follow them to the portrait studio. Your companion stays the same when you switch regions.

Tap an empty sofa cushion or press **C** for a closer view of the bowls. Press **C** again or **Esc** to return to the room. With keyboard shortcuts and motion enabled, press **Enter** in this view to invite Marmalade for water.

[Follow Marmalade](https://jbarnell1.github.io/garden-office/#marmalade) for half a minute. In **Examples**, tap the teal water bowl or the terracotta food bowl to choose her stop. Tap the cat tree to watch her climb up for a nap. Drag the timeline to catch a particular jump. **Room** pulls the camera back and lets her carry on.

In a connected office she wanders on her own every few minutes. Tapping a bowl invites her over without moving your camera. She naps longer here, and her routine uses no session data. Turning off ambient motion keeps her on the sofa. You can still scrub the example.

<p align="center">
  <img src="screenshots/reading.webp" width="49%" alt="Ada reads by the window as Marmalade stirs">
  <a href="https://jbarnell1.github.io/garden-office/#marmalade"><img src="screenshots/marmalade.webp" width="49%" alt="Marmalade curled up on the cat tree overlooking Cascadia"></a>
</p>

![The Canopy building and desk directory at golden hour](screenshots/building.webp)

![An autumn design huddle in New England](screenshots/loft.webp)

## Visit the campus

Pull back with the wheel or pinch inward over a room. Pause at **All floors** and keep pulling back to reach campus in the demo or a connected desktop project. Zoom in over a building, then over the window of the floor you want. The camera aims toward your pointer or the midpoint of a pinch. Scrolling over open water stays on campus. For a direct visit, click the island or use the view picker. HQ has its own wide view and lift.

At **All floors**, look for the planning boards, books and framed prints behind the desks. The rug colours follow the work areas inside. Try switching regions in spring to see purple flower spikes in Cascadia, golden poppies in SoCal and blue blooms in New England. In winter the garden goes quiet and snow settles on the rails. Turn off ambient motion to still the grasses and the boat.

[![The SoCal building with a rounded terrace and occupied windows](screenshots/socal-windows.webp)](https://jbarnell1.github.io/garden-office/#campus)

Open the [project campus](https://jbarnell1.github.io/garden-office/#campus) or choose **Explore campus** from the project menu. Select a building or use the arrow keys between its name tags and press Enter. **Esc** returns to the room. The public map contains nine fictional offices in two harbors. Headquarters stands in both.

Six offices share a harbor. Choose the **sailboat** for the next six. The **lighthouse** checks who needs you across all of them and lights up while its answer is fresh. If the person waiting is in another harbor, the map sails there. Landscapes repeat, so go by the name on the tag.

The faint outline is **open ground**. Point at it to see the building fill like rising water, then choose it in the desktop app to pick a folder and start a project there.

[![Six regional offices and Headquarters connected by footbridges, with an outline on open ground, a sailboat and a lighthouse](screenshots/campus.webp)](https://jbarnell1.github.io/garden-office/#campus)

The [desktop app](DESKTOP.md) shows the folders you opened this run and every office you named. The map shares the office’s 3D renderer. For legibility its miniatures show at most three storeys, while the detail below gives the actual floor count. The map follows reduced motion.

### By the front steps

| Choose | To |
| --- | --- |
| The path, or the boat moored below it | Walk down to the campus |
| The letterbox | Go to whoever needs you while its flag is up. Otherwise, see recent activity |
| The board with the office’s name | Name this office, or see your other offices |
| The paper lantern, while you follow a pull request | Open that review |
| The kite, while you keep a cloud session | Open your cloud sessions |

The project menu, **Recent activity** and the arrow beside **All floors** still lead to the same places. The letterbox belongs to a local office, so it stays still in the example.

The lantern hangs beside the board only while you [follow a pull request](#check-a-pull-request). A tick means the checks passed, an exclamation mark means a check or the review needs attention, and dots mean checks are still running. A dash on unlit paper means there’s no clear result to show, such as when following is paused. Point at it for the details in words. It reports on the pull request and doesn’t say who wrote it.

With a mouse, the camera buttons in the corner fade to the zoom level. Move there or press **Tab** to bring them back.

### Match another office

Press **L** or choose the picture on the wall to open **Light & landscape**. **Match another office** shows a postcard of each one. Choosing it copies the landscape, light, room shape and furnishings at once. Your desks, people, roles, names and conversations stay as they were. Try several, then choose **Put it back** to return to how the office looked when you opened the panel. After you close the panel the new look is kept. The copy is made once, so later changes in either office stay there.

### Find a desk across projects

In the desktop app, choose **File → Find project office** or **Find another office** at Maya’s desk in a connected project. Search by project name or type at least two characters of a desk name or task. Results draw on running conversations and explicitly saved Recent links in visited offices. Open the office, then use **Conversations** to choose the exact thread. Within a project you can combine words in any order, such as **checkpoint Maya** or **Desk 3 Codex**. **Passed from Codex** finds a handover in that direction.

After urgent questions, a standup can bring you to a stopped desk with a checkpoint. **Visit desk** checks the current conversation before opening it. The room never reads the checkpoint or the interrupted request aloud. Visiting does not send anything.

## Keep the same person across providers

After a completed reply, choose **Pass the desk**. If the provider reports 15% or less of the conversation window remaining, the button adds **Context nearly full**. Weekly account usage is separate. Nothing switches automatically. Edit the proposed note. **Add a checkpoint** helps you include the goal, evidence, open questions and one next step. Back or closing before sending clears your trust choice and requests withdrawal of that preview. Your edits stay available while this reply stays open. During review, **Copy note** puts just the combined text on your clipboard, which may sync across devices. If the two-minute review expires, choose **Review again** and confirm trust again. If it expires during setup and the office confirms nothing was sent, your edits reopen for a fresh review. Check the new provider, checkout and application. **Pass and send** starts a fresh thread with the exact note. The original provider’s history, tokens and decisions stay behind. See [the handover guide](CONTINUITY.md) and [what each part of the office means](../PLAN.md#what-the-office-means).

**Recover checkpoint** appears on an open personal desk after a confirmed interruption or a supported provider limit when the office has a safe earlier exchange. Inspect the project for partial changes. The proposed text excludes the unfinished turn. Edit it, check the provider and confirm before sending. **Prefer** saves a provider choice for that character in this project. You can forget it at any time.

Try it in the [scripted conversation](https://jbarnell1.github.io/garden-office/#conversation). Respond to the fictional approval, choose **Pass the desk → Simulate a limit**, then **Recover checkpoint**. This uses no account.

If you close the sheet after **Pass and send**, the request continues. Open **Conversations** to find **Sending note from** or **Passed from** on the receiving thread. If the desk closed during submission, check the receiving provider’s history before doing anything else. The office never retries that handover.

If Iris has an undecided release with topic suggestions enabled, open **Add a checkpoint** with **Next step** empty. Under **Plan a test with Iris**, pick the release and choose **Fill next step**. The editable draft requests one planning reply. Add your own measured baseline under **Evidence**. Review the full text and the receiving provider’s permissions before sending.

With **Keep this desk after a restart** checked during handover, you can search for **Passed from Claude Code**, for example, after restarting. On the trust screen check the receiving provider and folder. Resuming opens that saved thread without sending the checkpoint again. Older shortcuts may have no origin label.

The same person can change providers more than once. If you save a different name, role or outfit on an intermediate desk, the next handover uses that look. Earlier conversations keep their own settings. Forgetting a Recent shortcut leaves the character settings in place.

If you have a [local handover trial result](CONTINUITY.md#read-one-trial-result-at-iriss-desk), choose **Resident desk · Iris → Handover rehearsal**. Open `outcome.json` for the overall result and any recorded reason the trial stopped. Open a `result-N.json` to step through individual cases. This works with the release watch off.

## Check a work setup

Open **+ → Check work tools**. Enter the executable names you use and choose **Check visibility**. The office only checks for files. See [work tools](WORK-TOOLS.md) for PATH differences, provider permissions and privacy.

## Catch up with Iris

[Visit Iris in the public demo](https://jbarnell1.github.io/garden-office/#iris) or choose **Demos → Catch up with Iris**. Open **Why this project?** to see the short case for testing a change. Try **How could we use it? → What if two people book at 10? → Preview a proposal**, then **Run sample → Review results → Replay story**. The first trial lets the next guest book a seat at the end of a reservation. After **Run sample**, you can also choose **Pass the desk**. Read Iris’s checkpoint and choose **Try handover**. Iris stays at the same desk as the example switches from Codex to Claude Code. The new thread inspects the saved calendar copies. **Review results** checks those copies independently. Replay includes the handover only if you chose it. Choose **Next finding** and try the second proposal. Watch for two offers going out for one cancellation. The examples run in memory. Canopy’s releases and recommendations are scripted. There is no subscription or account connection.

In a trusted local project, open **Motion and display → Resident desk · Iris**. Pick Claude Code, Codex or Copilot CLI, a schedule, a daily cap and how many releases to keep. **Start release watch** authorizes a recurring anonymous read of that tool’s [latest stable GitHub release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release). No model runs for a check. The first sighting is new. Iris can miss releases that appear between checks.

For a research watch, choose **Hugging Face Daily Papers** instead. [Familiar specialists and Iris’s research notebook](LIVING-COMPANY.md) covers the feed, matched experiment results, cross-project specialist cards and the evidence behind staffing advice.

- **Suggest topics and experiments for new findings** is optional. Iris can match keywords such as permissions or worktrees on this computer and suggest a question to check here. A match can be wrong. Verify it against the source. Turn the option off to remove saved topic hints and any associated research measurements.
- **Why this project?** appears for releases with topic hints. It compares the topics with the project’s connected worktrees and up to seven days of visible signals from the watched tool. Iris favors a local match, then topics that appear in more saved releases. When there’s no matching signal she says so. Expand the source section to check the selected tag and up to one related tag. **Draft a question** or **Draft a proposal** carries the suggested test, a reason to keep the current workflow and the source links. Check the wording before sending.
- From **Why this project?**, choose **Record a local decision**. **Defer** marks the item read and saves it for follow-up. **Keep current approach** marks it read and clears its follow-up. **Reopen** clears the decision alone. Changing the follow-up manually clears the decision, and dropping the release from history removes both.
- Choose **Plan an experiment** to edit a brief asking for a baseline, an isolated comparison, an independent check and a rollback plan. This opens the ordinary team planner. It does not create a checkout or authorize work. Review the budget and permissions there before starting any team. When you’re ready to try the change, [run a verified experiment](TEAMS.md#run-a-verified-experiment).
- Visit Iris and choose **What did I miss?** to page through unread findings, sightings since Monday, or the last seven calendar days. Filters use the first local sighting. Expand the source to see the publication date and exact release URL. Standup offers one unread tag at a time. **Mark read** removes that tag from future standups.
- Choose **Follow up** on a release to find it in **Follow-ups** after restarting. The usual history limit still applies. **Keep new findings at Iris’s desk** skips standup announcements without marking anything read.
- **Draft a question** includes the source. Review it and **Send to desk** for an active conversation. **Draft in new conversation** opens a composer after the folder and provider review. Keep the suggested task label and check **Keep this desk after a restart** if you want to return later. Once the thread is saved and closed, choose **Continue a recent conversation** from another finding. Confirm the folder, model and provider before resuming. Opening a new or saved desk leaves the draft unsent. The provider may need permission to read the URL.
- **Draft a proposal** opens the team planner with an editable goal, source and a suggested check. An existing team stays intact. Review the proposed roster, folders and limits separately before authorizing any work.
- **Iris’s desk → Schedule and checks** shows attempts and successes separately. **Revise schedule** preserves today’s usage. Changing the frequency starts a new interval at save time. Reducing history requires confirmation when it removes saved findings. To change sources, retire the watch and start again.
- **Pause** stops checks. Starting or resuming makes a check due, subject to the daily cap and quiet hours. **Run now** can skip quiet hours while active. Failed attempts count toward the cap. **Retire watch** removes settings and saved releases. The daily count carries over until local midnight.

For coverage on another machine, follow [the worker guide](IRIS-WORKER.md). Pair the signed file at an empty resident desk. A report is a snapshot. **Disconnect worker** removes the local copy. Stop the assignment separately on the worker machine.

Local checks run while the local project server is active and the computer is awake. Closing just a browser tab or viewing Example does not stop the server. Switching away in the desktop app suspends that project. After a missed interval Iris can catch up once. [See the data flow](DATA-FLOW.md#release-watch).

### Keep a conversation at Iris’s desk

1. Select Iris → **Conversation with Iris** in your local project. Choose a saved thread from **Recent**, check its provider and folder and select **Link to Iris**. If you need a new one, open **+ → Model & settings**, select **Keep this desk after a restart** and choose **Start fresh**. Send a first message, then return to Iris to link it.
2. Choose **Visit conversation** to go to an open desk. If the thread is closed, **Review and resume** shows the usual provider and folder confirmation. The provider keeps its history. The watch itself never receives the chat or permission to send messages.
3. For an optional catch-up, choose a period under **Bring a catch-up draft**. You’ll see only periods with saved findings. Iris includes the latest three matching sources at most and tells you how many matched. Review or edit the question in the composer. An occupied composer keeps its contents. Choose **No draft** to return to that work.
4. **Unlink conversation** clears the shortcut and keeps the thread in Recent. If you forget the saved thread or disconnect its folder, Iris can’t open it. A similar name or desk never takes its place.

## Pocket view

Keep an eye on your desks from your phone. Pocket shows four totals for **office conversations in this project**. The picture is an illustration. A waiting desk can mean either a question or a permission request. Return to the computer to see it and respond. The phone cannot send messages, issue commands or approve anything.

1. Use two devices you control on the same trusted network. In your local office, open **Motion and display → Pocket view → Make a pairing code**. The five-minute window starts now.
2. On the phone, open [Garden Office Pocket](https://jbarnell1.github.io/garden-office/pocket.html). Keep both pages open. Transfer the invite privately to the phone, paste it and tap **Create answer**.
3. Transfer the answer back to your computer. Choose **Compare phrases**. Check all three groups side by side. Only choose **Phrases match · Share counts** if they match exactly. Cancel if anything looks wrong.
4. Close the dialog to keep sharing. Use **Sharing counts → Stop sharing** or **Disconnect** on your phone to end it. Changing projects, opening Example, leaving the page or losing contact ends sharing. Pair again after an hour.

Keep pairing codes private. They may include local network addresses and temporary connection details. Device clipboards may sync. The browser needs a direct WebRTC connection. Guest Wi-Fi isolation, network restrictions and browser policies can prevent pairing. If the connection fails, keep the local office private. Do not expose its web server. Start over on a trusted network or use the desktop companion.

This is a preview. Two independent browser contexts on Windows completed the full exchange with simulated conversations. Separate devices and mobile operating systems still need verification. See [what crosses the connection](DATA-FLOW.md#pocket-view).

## Frame a picture

In a local office opened for a project, choose **Layout → Furnishings → Gallery → Frame a picture**. Choose a PNG or JPEG up to 8 MiB, 16 megapixels and 8,192 pixels per side. Choose **Use in layout**, then **Apply layout**. A tabletop frame replaces the gallery object on each floor for this visit.

Only the current window keeps the picture. Room codes and postcards use the underlying furniture. Reloading or opening Example clears the picture. To take it down yourself, choose **Remove** or another gallery item and apply the layout.

## Keyboard shortcuts

Press **?** to see available commands. Type a word like “weather” or “approval” and press **Enter** for the first available result. Use the arrow keys to choose another result. Escape clears the filter, then closes the guide. On a touch screen, use **Motion and display → Keyboard shortcuts**. Turn off **Single-key shortcuts** here if you use a screen reader or prefer pointer controls. Typing in a field never runs a single-key command.

| Key | Result |
| --- | --- |
| **Ctrl+Shift+P** or **⌘⇧P** | Find a project office on desktop. Enter opens a single match through the usual switch prompts. |
| **Ctrl+Shift+Space** or **⌘⇧Space** | From the conversation history, focus the current permission title or question field. Tab through the options. This never selects a decision. |
| **Ctrl+Shift+O** or **⌘⇧O** | Start another conversation in this folder on desktop. In a browser that reserves this shortcut, use **New conversation** or **+**. |
| **Ctrl+Shift+Y** or **⌘⇧Y** | Open Conversations in a local project. Filter by typing, move with ↑ and ↓ and press Enter to open a single match. With several matches, Enter focuses the first. Resuming a saved conversation still needs confirmation. |
| **N** | Visit the next waiting person, even upstairs. With no current requests the room stays still. |
| **J** and **K** | Visit the next or previous occupied desk in floor order. During a standup or replay, step one caption forward or back and pause. |
| **P** | Open the planning board. During a standup or replay, pause or resume automatic playback. Reduced motion keeps captions manual. |
| **W** | Check local Git status across connected worktrees. |
| **H** | Read activity history in Local sessions. |
| **G** | Start or resume a standup. |
| **Ctrl+K** or **⌘K** | Find someone by name, ticket or connected checkout. |
| **B** | Switch between your floor and the building. |
| **[** and **]** | Move to the previous or next floor. |
| **Z** | Toggle Quiet view. |
| **A** | Talk to Maya in a connected local office. |
| **L** | Choose the light, region and weather. |
| **C** | Visit the window seat or return to the room. |
| **V** | Visit the terrace or return to the room. |
| **S** | Look out from a free seat on the terrace. |
| **F** | Tend the fire, call the koi or touch the water in view. |
| **R** | Visit the turntable. Press Tab to reach the power button. |
| **D** | [Read the project’s pages](#read-a-page-or-note-from-the-project). |
| **I** | [Step inside](#step-inside) and walk around. |
| **M** | Mute music and landscape sounds. Another press leaves them muted. |
| **0** | Reset the camera. |
| **Esc** | Close the current view or return from a visit. |

## Step inside

Press **I**, or choose **Step inside** in the view menu, to walk around the office at standing height. Until your first visit, a small figure on the garden steps offers the same thing. You arrive beside the person you had selected, or at the lift. If the office is acting out an exchange, stepping in ends it. Press **Esc** to pause and **Esc** again to return to the view you left.

<p align="center">
  <img src="screenshots/step-inside.webp" width="24%" alt="A studio at standing height, with a label offering the coffee counter">
  <img src="screenshots/step-inside-ceiling.webp" width="24%" alt="Looking up at a batten ceiling in the Kyoto studio, with another floor above">
  <img src="screenshots/step-inside-lift.webp" width="24%" alt="The brass panel inside the lift, called from floor 1 to floor 3">
  <img src="screenshots/step-inside-hq.webp" width="24%" alt="Maya at her reception desk in Headquarters, seen on foot">
</p>

Walking up to someone never starts a conversation, sends a message or approves a request. Press **E** to open the usual conversation panel. Closing it puts you back on your feet.

| | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Walk | **W A S D**, with **Shift** to go faster | Tap a spot | Left stick |
| Look | Mouse, or **←** and **→** | Drag | Right stick |
| Use what you’re facing | **E** | Tap it or its label | **A** |
| Go to someone who needs you | **N** | Tap **needs you** | **Y** |
| Find a person or place | **G** | Pin button | **X** |
| Back to where you were | **B** | Arrow button | **LB** |
| Pause | **Esc** | Pause button | **B** |

To get around without walking, press **G** and type a name or place. **Tab** turns to the next thing you can use, and **Enter** goes there.

- **Help someone.** A person waiting shows an amber light, and an arrow at the edge points their way. **N** takes you to them, even on another floor or from Headquarters, and opens the request to read. A key you were already holding never answers it. Answer with the panel’s own buttons. A controller can take you there but can’t answer.
- **Pick up where you were.** After **N** or **G** has taken you somewhere, **B** puts you back on the same spot, facing the same way. Helping several people in a row still leads back to where you started. It shows only when there is somewhere to go back to, and lift rides you take yourself don’t count.
- **Take a break.** Make a coffee, pet the cat, sit down, flip a record or tend the fire. None of this changes what an agent is reported to be doing.
- **Ride the lift.** Walk in and look at the brass panel. Press **E** on **▲** or **▼** to go one floor, and press again right away to go further. The bottom button lists every floor. An amber lamp beside an arrow means someone that way needs you. **Tab** steps through the buttons, and on a phone you can tap them. While you ride, **E** skips ahead.
- **Go down to the garden.** From the ground floor, steps lead to the water.
- **Visit Headquarters.** Take the boat from the landing stage, or press **G** and type “headquarters”. Climb the front steps to meet Maya, then ride up to Planning, People and the Observatory. **G** also has **Your office** to bring you home.

On the pause card, **Comfort** has the field of view, **Hop between spots**, **Turn in steps**, **Press once to walk** and a thumbstick for touch. With reduced motion, hopping and stepped turns start on and lift rides become a short fade. You can also choose the skin tone of your hands. These choices are saved with your display settings. Where you walked is not.

If the browser won’t capture the mouse, drag to look. The desktop companion window is too small to walk in. With a screen reader, the people list in the normal view is the quicker route.

## Quiet view

Choose the leaf beside the zoom controls or press **Z**. The room fills the window. You can still drag, orbit, zoom and visit a character. Name tags, the roster and playback controls disappear. Any scene you chose keeps playing. Automatic visits and scheduled standups won’t start while this view is open.

Try the [morning demo](https://jbarnell1.github.io/garden-office/#morning). Press **Z**, then **Tab** and **Enter** to visit Finn upstairs. A single amber button shows the first fresh request and how many others are waiting. It takes you back to the regular office. If the local feed drops out, the button changes to **Feed unavailable** and loses the link to the desk. Approvals stay in their host.

To leave without visiting anyone, use the leaf, **Esc** or **Z**. Quiet view lasts only in this window. Your sound and motion preferences stay as you set them.

[![A winter afternoon in Quiet view with snow over the lighthouse and the office](screenshots/quiet.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.atlantic.Winter.snow.960.55.50.1.3.psgr)

## Make a portrait

<p align="center">
  <img src="screenshots/portrait-cascadia.png" width="31%" alt="Maya waving by a timber window in Cascadia">
  <img src="screenshots/portrait-atlantic.png" width="31%" alt="Theo holding a latte by a New England porthole">
  <img src="screenshots/portrait-socal.png" width="31%" alt="Iris beside a sleeping Marmalade in SoCal">
</p>

Open [Portrait studio](https://jbarnell1.github.io/garden-office/#portrait) or select the round picture on a worker’s profile. Choose a wave, coffee or Marmalade. The backdrop only changes the picture. Close the studio and choose **Wardrobe** in the example or **Edit character** in a connected office to try a different outfit.

**Save PNG** in the browser makes a 1,200 × 1,200 image. **Copy image** uses the clipboard when supported. Desktop downloads stay blocked, so use Copy there. Each picture is rendered separately with the current outfit. It contains no name tag, work history, desktop contents or project name. Copying or saving puts the picture outside the office.

Wardrobe choices persist for **Explore freely** in this browser. Trying a look from a postcard or a portrait link leaves your saved office alone.

## Share an office postcard

Open **Layout → Furnishings** to decorate your existing room. Choose a spot in the scene or on the panel. Try a terrarium on the gallery shelf, a row of birdhouses, a woven rug or an indigo throw by the window. Drag to orbit, pinch or scroll to zoom, then choose **Whole room**. The samples use daylight. Your room keeps its own region, light and weather.

**Use in layout** adds the choices to your draft. **Apply layout** saves them across all floors. Cancel or press **Esc** to leave a preview without changing the draft. A second **Esc** closes the layout without applying it. These pieces fit existing surfaces so each worker keeps a clear path.

[![A moss green sofa and Marmalade in the 3D furnishings editor](screenshots/furnishings.webp)](https://jbarnell1.github.io/garden-office/#postcard=2.cascadia.Spring.rain.535.64.52.2.3.ipsgrt.1323)

Open **Layout → Office postcards** to try a rainy spring garden in Cascadia, a sunny SoCal terrace or a winter afternoon in New England. The miniature, measurements and floor count update while you try designs. Close the editor to cancel. **Apply layout** adopts the draft and its scenery.

**Copy demo link** puts a link on the clipboard for you to share. It works with drafts, so you can share a layout without changing your own office. Open a link in a browser to explore with a fictional team. Visiting a link never overwrites your saved example. To bring the design into a local project, choose **Paste link → Preview** in the layout editor and review the desk count before applying.

A furnished postcard adds four digits for the gallery, planter, meeting rug and reading nook. Older postcards retain their original furnishings. The link has a short, readable code for floor width, depth, front bay position, glass, planter, ordered desk roles, region, season, weather and time. It uses two sample desks if none are reserved, and 2 PM when the clock follows local time. Automatic weather can vary by date. The sample uses one footprint on all floors. Pinned workers and room names stay on the receiving device. No project identifiers, locations on disk, custom names, local chat labels, messages or activity are embedded. A link is public to anyone you give it to.

## How the landscape works

[Take the six-terrace tour](TERRACES.md) with a fictional office.

Select the terrace left of the entry stairs or press **V**. Click the deck or press **Esc** to return. Press **S**, or click a seat from the garden view, to look out from a free place on the terrace. If someone needs that place, you move to the other one or back to the garden view. **F** acts on the place you’re looking at. With keyboard shortcuts off, click the object itself. These gestures affect the scene only.

- In [Cascadia at dusk](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.partly.966.64.52.2.7.ipsgrt), click the arched library hearth from the room. Visit the cedar lounge to tend the fire bowl separately. Rain puts the bowl out. Upstairs, the benches surround a tea table.
- In [Kyoto](https://jbarnell1.github.io/garden-office/#postcard=1.kyoto.Spring.clear.920.64.52.2.7.irgspt), tap open water. The koi gather near the bridge, then drift back over about 18 seconds. Follow the bamboo spout as it fills and tips.
- At the Venice landing and Cape Town lookout, touch the water to send ripples toward the gulls or penguins. Reduced motion keeps the scene still. Try [Cape Light](https://jbarnell1.github.io/garden-office/#listen=cape) on the record player.
- Take a closer look at SoCal’s citrus trees, tiled fountain and sunlit arch, or the open book, model sailboat and hydrangeas on New England’s porch.

Choose **All floors** to see how the terraces fit the building. Automatic seasons in Cape Town run six months apart from the northern studios. Explicit seasons take precedence.

[![Three koi beside the bonsai and bridge in the Kyoto garden](screenshots/koi-garden.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.kyoto.Spring.clear.920.64.52.2.7.irgspt)

Upstairs, click the terrace to visit Kyoto’s tea room, the Venice café or Cape Town’s shaded daybed. Colleagues can use these places for a moment. They do not add desks or workers.

Follow the curved walk from the garden to the café. One long step leads down from the desks. Two more lead into the sunken café lounge, where a curved bench follows the railing around the meeting table. In the animated example, play **Terrace break** to send one person outside, or **Terrace review** to watch two people look over a shared notebook. One explains a page, the other points something out, and they agree. Each region has its own version of both. Rain and snow hide the two clips. **Take the lift** ends with a review on the terrace upstairs in dry weather.

In a connected office, a review or a lasting exchange between two people can be drawn outside, at most once every ten minutes. Choose the exchange yourself to see it sooner. The picture ends if either person leaves, finishes or needs a decision, or if it starts to rain. Messages are delivered as usual and never wait for the characters.

In a connected office, someone who has been idle for at least 20 seconds may take a short break outside in dry weather. Breaks are occasional and only one person goes at a time. Select the person or their desk to open the same conversation, wherever they are. If a request needs you, their status changes immediately and the character heads back. Turn off ambient motion to keep everyone at their desks.

Try the same office in all six regions. Look along the side windows for cedar rain gardens in Cascadia, tiled fountains in SoCal and cushioned library bays in New England. The bays expand with the depth of the floor. At HQ, look for copper arches. On a clear terrace a martin occasionally lands on the rail. **Listen** adds birds, soft wood sounds and coffee drips.

A worker may pause for a sip, straighten papers or water a plant. A cat can stop by an occupied chair on a clear route to breakfast. These small scenes are illustrations. Your chat, activity labels and approval prompts carry the actual status. A test display means the office saw test activity. It says nothing about whether the tests passed.

Hillside uses one perspective camera for the office, garden, inlet, islands and foothills. Drag up to look across the room at eye level or down to see the coastline from above. The distant coast uses [locally bundled artwork](LANDSCAPES.md) that moves with the camera and appears in the water reflections. Studio shows the same coast through the windows.

**Auto** simulates regional weather from the local calendar, season and office clock. Cascadia favors mist and clouds, SoCal gets marine mornings, and New England can turn snowy. No location data or live forecasts are used. Choose a weather override to keep a particular sky. The local viewer saves your choices for this project on this device, even when the next launch uses a different port. Choose **Local time** or **Auto** to return to the clock, season or regional weather.

Choose **Listen** below Weather to hear the landscape. Switch from rain in Cascadia to clear skies in SoCal to hear the patter fade into surf. Snow softens the wind. The office synthesizes stereo sound locally, without streaming audio or using a microphone.

Choose **Layout → Meeting terrace** or preview **Cove** to push the café out into a deep, rounded bay. The railing, trim and stone foundation continue around it from the garden. Turn it off for a shallower front. Both keep the sunken lounge. Look for the café menu, tiny desk prints and table garden. Neither choice changes the desk count.

Click the turntable on the cabinet along the back wall or press **R** to [play a record](LISTEN.md). Press the power button and tap an illustrated sleeve. Tap the selected sleeve again to flip the record. Drag the dial for volume, or click it to mix the music and landscape. The music note in **Light & landscape** also takes you to the turntable. Choose **Back** to return to your previous view.

While sound is on, the clock shows a speaker. Open it to adjust the mix or choose **Mute**. Playback pauses when you hide the tab unless you choose **Keep playing in other tabs**. Every visit starts silent. Quiet hours apply to [session chimes](#set-a-quiet-routine), independently of this player.

For a winter sunset, choose **Cascadia → Partly cloudy → Sunset → Winter**. Look for red berries and straw-colored grasses along the steps. Choose **Snow** to cover the slopes and firs. In New England the snow stays on the ground under clear winter skies, while rain reveals a dormant garden. SoCal keeps its palms in the mild winter unless you choose snow.

![The Canopy studio above New England’s winter garden at sunset](screenshots/winter.webp)

The passing cloud, indoor shadows and window light share the same timing. Sunbeams follow the real window frames and furniture, and thicken in mist. Leaves glow when the sun is behind them, and the pond throws moving light onto its banks. The 8 AM to 5 PM clock reaches golden hour around 4:20 PM. Disable ambient motion to freeze the weather.

On a dry day in spring, petals drift onto the deck and float on the pond. In autumn they are leaves, except in SoCal and Cape Town. Climbing plants along the terrace edge change with the seasons. Reduced motion keeps only the petals that have already landed. If your computer falls behind, the office turns off its finishing light and color by itself to keep movement smooth.

## Talk to your agents

Open **Conversations → Waiting for you** to find questions and approvals. [Answer a question](CONVERSATIONS.md#answer-a-question) at the desk. For long responses, use **Expand conversation**. Press **A** in the room to talk to Maya. You can review suggested roles from her reply before anyone starts.

### Voice beta

Where dictation is supported, hold **Ctrl+Shift+M** or **⌘⇧M** with a desk open and release **M** to review your draft. An expanded conversation offers a voice picker when the device provides multiple local voices. A saved conversation keeps the choice across restarts. Hold the shortcut while a reply plays to interrupt and dictate. Voice input always lands in an editable draft. At reception or on morning rounds, **Read this update** speaks one summary. **Read the round** continues through the remaining available summaries. Escape stops playback. No visit or decision is triggered.

In a local conversation, hold the **microphone** with your pointer or focus it and hold **Space**. Allow microphone access when prompted. Wait for **Listening**, speak, then release. Edit the draft and send it yourself. **Escape** discards a recording. A new approval, typing, moving to another chat or leaving the window also cancels it. A recording stops after one minute. If the permission prompt interrupts your first attempt, hold again.

The microphone appears only with a supported local recognizer. Standalone browsers on localhost need an installed language pack and [on-device recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally). If your browser lacks the pack, install it through the browser or keep typing. The stock Electron packages keep capture disabled until a [private build supplies the adapter](ELECTRON-BUILD.md).

When a matching [local voice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) is available, use the **speaker** to hear the latest completed reply. Long replies stop at 1,800 characters. Code fences are skipped. Tap again or press Escape to stop. Office audio fades down and returns to your previous levels. The public practice chat has neither voice control.

### Review and reply

In a Git project, select the **branch icon** in a conversation to [review work at the desk](DELIVERY.md). Switch between staged and unstaged changes. Ask for a revision or a test, then inspect the result. Each commit, push or draft PR request needs a separate review.

[Try a scripted desk conversation](https://jbarnell1.github.io/garden-office/#conversation) with Ada. Decline or allow the proposed calendar fix, ask “show the diff” and try “start over”.

For your own work open a project, choose **+**, select Claude Code, Codex or the GitHub Copilot CLI preview and confirm the folder. The **+** beside a worker’s name opens the picker in that folder. Choose **Start fresh** for a separate conversation. You can switch agents without stopping the first turn. Open **Conversations** for a pending decision under **Waiting for you**, or search by person, task, folder or provider. The [conversation guide](CONVERSATIONS.md) covers attachments, permission requests, private links, interruption, forwarding and limits.

For a remembered personal chat, choose **Save draft… → Save here** to keep one unencrypted text copy. After a restart search **Conversations** for **Saved draft**, review the provider and folder, then restore it manually. [Draft limits and removal](CONVERSATIONS.md).

## Watch your own project

From the Garden Office checkout, specify a folder on your computer.

```sh
node server.mjs --project "/path/to/your/project"
```

Choose **Local sessions → Office tools → Connect a host** to review the proposed background hooks. Follow [the connection guide](CONNECT.md) to merge them with existing settings, verify support, or remove them. The viewer does not modify those files. Use one instance per project or the [optional Electron desktop shell](DESKTOP.md) to switch folders. Each coworker runs an independent copy.

Select an agent to see their host, available model information, recent activity, linked sessions and local desk notes. Amber windows mark sessions that may need you. The profile follows the session across desk changes and closes when that session leaves. Check the original host for current questions and approvals. You can [opt into terminal selection](RETURN.md) for a dedicated Windows Terminal window or tmux pane.

To take over work started elsewhere, select the worker and choose [**Continue here**](CONVERSATIONS.md#continue-here). A verified Claude background worker stays running. You can message them, check output, stop the session or disconnect. For a personal chat, open the review first, finish pending requests in the original app, then close that chat there before confirming **Resume**. The office checks the same provider and folder. Session discovery alone never sends a message.

In **Recent activity → Needs you**, choose **Visit** to see the desk. If a **Terminal** or **Pane** shortcut is available, the worker’s name opens the desk and the shortcut takes you back to the host. Helpers may share their lead’s terminal.

### See who's working together

Go to **Office tools → Connect a host → Worktrees & tickets** to bring selected [linked checkouts](CONNECT.md#one-office-for-linked-git-worktrees) into this building. Connect each host in its own checkout. Sessions remain independent. When two people share a checkout, their previews show the count. Their profiles link to other occupied desks. Seat numbers may repeat across worktrees. The current occupant keeps a contested desk across activity updates unless you pin another worker there. A physical desk can differ from the seat number on a local board. Character edits are saved separately for each linked checkout within this office, including when two workers both requested seat 2. Existing unscoped character settings stay with the checkout you opened. You may need to rename a previously customized linked worker once.

Hover a character or name, focus a worker with the keyboard or tap a name to preview. Expand **Recent actions** or select **View profile**. Escape closes a preview. Turn on ticket keys to include the current branch’s single matching key. [Claude Code usage](USAGE.md) can add fresh context and shared account readings. The optional [Codex Desktop reader](CODEX.md) adds a **Codex chats** directory, shared account limits and a shortcut to the original chat. Missing information stays hidden.

For Claude Code, review **PostModelSwitch** in the [hook preview](CONNECT.md) to refresh the badge after a supported model change. For Copilot CLI or a compatible desktop VS Code client, choose **Office tools → Connect a host → Copilot** and confirm a fresh signal in the selected checkout.

In **All floors**, hover a window, focus a directory entry or tap a name. The selected desk turns green and related windows light up. An amber request keeps its color. The preview links to up to two people, with lead and teammate links first. **Same worktree** means two sessions share a checkout. It does not establish that they exchanged messages.

![Ivy’s preview links to Finn upstairs without hiding his open request](screenshots/linked-desks.webp)

### See who has helpers

A subagent works for its lead, so it doesn't take a desk. The lead's name tag shows a count such as **+15** and the room stays as it was. Hover over the lead, or tap on a phone, to see what the helpers are doing: **15 helpers · 12 reading · 3 editing**.

When a helper needs approval or has a question, its lead turns amber and says **Helper needs approval**. Several requests turn the lead amber once. Answer in the lead's conversation. The lead goes back to its own work when the last request is answered. Claude Code can finish the lead’s turn while a helper is still waiting, and the lead stays amber until that helper is answered.

![Ivy's name tag shows four helpers and the bubble says what they are doing](screenshots/helpers.webp)

In the [guided demo](https://jbarnell1.github.io/garden-office/#tour), choose **Start a review** and hover over Ivy. Choose **Finish the review** and the count goes away. Open Ivy's profile and select **4 helpers finished** to read the signals they left. An end signal says a helper stopped. It does not establish that a task succeeded.

A lead keeps their desk while helpers are working, even through a long quiet spell. A Claude Code teammate is different. You can message a teammate directly, so they have their own desk once the host identifies them.

Only host signals with an explicit parent can make this connection. If your host reports separate conversations with no parent, use **All floors → Worktrees** to find people in the same checkout. Approvals and messages stay in the host.

### Find a desk

In **All floors**, switch **Floors** to **Worktrees** when you have linked checkouts. Select a worktree to light its windows across floors. Select it again to clear. The directory changes order while everyone keeps their desk. An amber request stays visible even outside the selected group.

Press **Ctrl+K** (**⌘K** on Mac) from a floor or profile to search the whole building. Even a small office can use the shortcut. The search box appears automatically with linked checkouts or more than six workers.

Try `garden-18` in the [morning demo](https://jbarnell1.github.io/garden-office/#morning). Press **↓** or **↑** to preview each match, then **Enter** to visit. A single match like `floor 2 codex` or `desk 2` lets you press **Enter** straight from the search box. **Escape** in the box clears your query. Press it again to go back.

Close the profile to return to the floor, angle and zoom you started with, even after visiting several people. Choosing another floor manually or changing the layout starts a new trip.

Filtering stays in this window. A [local Codex chat label](CODEX.md#save-a-local-chat-label) can find its seated worker. The office keeps the label off the windows and skips helpers for that lookup.

![Theo and Elias in the selected worktree, with Finn’s request visible upstairs](screenshots/worktrees.webp)

### Compare checkouts

Press **W** and expand a checkout. **Visit someone** shows who is working there by desk, provider and activity, even if two people have the same name. Shared occupancy alone does not mean files overlap. In larger offices, search by desk, provider or ticket. Refresh if someone moved while you were looking.

For the story behind this feature, [follow three desks](https://jbarnell1.github.io/garden-office/#inside). The reference links to the real Garden Office change. The speakers, actions and checkouts are fictional. Select **Try it yourself** to explore the example.

In an office with linked worktrees, open **Assign desks → Preferred desks** to give a checkout a familiar spot. New sessions try its preferred desk, then that floor. A worker already there, a pinned session or a seat supplied by the host takes priority. An unoccupied preferred desk is available to others. A preference follows the desk number when you resize the building. Only the location carries over between sessions.

Press **W** or choose [Worktrees](WORKTREES.md) in Local sessions. For one checkout, the button reads **Git status**. The overview includes connected rooms without a worker. Expand a row to visit a worker or open **Changes** for that checkout.

Select a worker in **Local sessions** and choose **Changes** beside their checkout. Garden Office asks [Git for status](https://git-scm.com/docs/git-status) on demand. The card counts staged, unstaged, untracked and unmerged paths across the whole checkout. A staged file with additional edits counts once. The timestamp tells you when the snapshot was taken. Use **Refresh** for a new reading.

If you connected another worktree, choose it from the list and select **Compare**. This reads both checkouts and counts matching tracked paths with local changes. Two workers can touch different parts of a shared file. Only Git’s unmerged state is labeled as such. The comparison cannot tell who made an edit or predict whether a merge will succeed.

Try the [morning demo](https://jbarnell1.github.io/garden-office/#morning). Select **Finn needs approval → Changes → Compare** to see two paths shared with Worktree 1. Choose Worktree 2 to try a clean comparison. All counts in the demo are fictional.

![A Git status summary with a comparison of two connected worktrees](screenshots/changes.webp)

### Open a link without losing the conversation

Select a web link in an agent reply to preview its destination. Check the actual host and address, even if the label looks familiar. Nothing loads from the site until you open it. Try [Practice chat](https://jbarnell1.github.io/garden-office/#conversation), choose **Allow once** in the fictional example, then **How reviews work**.

On desktop, choose **Open here**. Expand for a wide diff or use **Set aside** (the minimize icon on smaller screens) to continue chatting. Keep up to four pages open. The layers button beside the agent brings back the same page or shows the pages you’ve set aside. Close a page with **×** or **Escape** to free a place. [Try the fictional release](https://jbarnell1.github.io/garden-office/#release) or read the [workspace guide](CONNECTED-WORKSPACES.md). Save work on the site before switching projects or leaving the office.

**This visit** starts fresh. For GitHub.com, Jira Cloud, Claude, ChatGPT and other sites configured to remember sessions, choose **Work** or **Personal** to keep a separate sign-in across projects on this device. To clear one, close its open pages, preview a link for that site, select that profile and choose **Forget sign-in**. Check which account is active. Browser, CLI and office sessions are independent. If the page looks incomplete, the arrow opens the original link in your browser after confirmation. The browser viewer and web demo use a new tab for real sites. The demo’s release pages are local examples.

**Signing in through your company.** When GitHub or Jira sends you to a sign-in page such as Okta, the office asks **Continue to … to sign in?** and shows the exact address. Choose **Continue here** if you recognize it. Nothing is sent to that page before you answer. **Work** and **Personal** remember your answer, so you’re asked once for each address. Some companies use two or three. The top of the window always names the page you’re on, and a pop-up shows its address in the title bar.

If you chose **Cancel** by mistake, choose **Reload**. If your company only allows its managed browser, choose **Open in browser**. Your build may already list your company’s sign-in pages. In that case you won’t be asked, and other sign-in pages stay closed.

### Read a page or note from the project

When an agent mentions a file such as `docs/plan.md` or `report.html`, select its name to read it in the office. Markdown is laid out as a document with its tables, checklists, diagrams and pictures. HTML opens as a page. Links between files in the folder work, and the back arrow returns. **Set aside** keeps your place while you chat.

![A plan written in Markdown, open beside the conversation that made it](screenshots/read-a-plan.webp)

To see everything there is to read, choose the **bookcase** in the corner of the room, press **D**, or walk up to it. The book beside a conversation does the same for that desk’s folder. The list is newest first and leaves out hidden folders, `node_modules` and build output. When a reply contains a whole HTML page, SVG or Markdown file, **View as page** opens it without saving anything.

If a page has code in it, the office asks first. **Only show it** lays it out with nothing running. **Open and run** lets its buttons and charts work. Either way the page is sealed: it can’t see your office, use the internet or send a form. A page that loads its charts or fonts from the internet will look incomplete, and a note says so. Open that one in your browser.

The office reads files only in the folder the desk works in, or one you connected. It never changes them. Pages can be up to 4 MB and notes up to 512 KB.

**Shared Claude and ChatGPT pages.** A link to a published Claude artifact, a ChatGPT canvas or a shared chat opens like any other site. In the desktop app choose **Open here**. Public pages need no sign-in. For a private one, choose **Work** or **Personal** and sign in. If the sign-in goes through another company’s page, the office asks before going there. The browser viewer opens these in a new tab. These windows are for you to read. An agent at a desk uses its own access, which is the same as in your terminal.

### Work in the cloud

Claude Code can run a session on Anthropic’s computers and carry on while yours is off. Press **U**, or choose **Conversations → Bring in your work → Add a Claude cloud session**, and paste its link from claude.ai/code. A kite flies over the front garden while this office keeps one.

![A kite over the water beside the office](screenshots/cloud-kite.webp)

- **Open** shows the session’s page. In the desktop app choose **Open here** and sign in to Claude, or use your browser.
- **Send a message** passes it on through your installed Claude Code and uses your Claude plan. Replies appear on the session’s page, not in the office. If the office can’t confirm a message arrived, it says so. Look before sending again.
- **Continue here** gives you the command that copies the session to this computer. It needs a clean copy of the same repository and moves the folder to the session’s branch. Afterwards, bring the conversation to a desk like any other.

The kite says that a session is saved. It doesn’t know whether Claude is working or waiting. An office keeps up to 12, and **Remove** never touches the session itself.

### Check a pull request

From a worker’s profile, choose **Changes → GitHub**. Check the repository shown, enter the pull request number and select **Check PR**. The desk lamp reflects check results. The separate **Review** line shows the current review decision. Passing checks do not imply approval.

After a match, choose **Review files on GitHub**. On desktop, check the address, choose a session and select **Open here** within a minute. The office rechecks the checkout. If the match expired, check the PR again. Verify the latest revision and account on GitHub before commenting or approving. The local web viewer opens a separate tab. Back in the office, check again or follow the PR for updates.

Desktop users can also choose **Copy PR link** and paste it into their usual review channel. The app rechecks the local checkout and accepts matches under a minute old. It copies only the GitHub.com pull request URL. That URL includes the repository name. Choose the audience accordingly. This action makes no new GitHub request and sends no message.

If you follow a PR and return after at least five minutes away, a fresh check can add one short result to your next standup. Garden Office compares the last check before you left with the first verified one within two minutes of your return. A change in the review decision, a check that needs attention or a clean run can fill an empty slot. Host updates keep priority. **Review desk** takes you to the current watch while the same result is still available. No PR update is saved to your activity history.

To try it immediately in the [morning demo](https://jbarnell1.github.io/garden-office/#morning), visit Finn. Choose **Changes → GitHub → Try example → Follow example → Next example update**. Close Changes and Finn’s profile. The third stop in **Standup** is the fictional PR.

![The miniature review desk shows eight passing checks and a separate approval for Theo’s fictional pull request](screenshots/review-desk.webp)

In the [morning demo](https://jbarnell1.github.io/garden-office/#morning), use **Ctrl+K** or **⌘K** to visit Theo. Choose **Changes → GitHub → Try example**. Finn’s example has one pending check and June’s has a failure. Change any suggested number to see how the desk handles a different commit. These examples stay in the tab.

For a real project, use an explicit checkout with a commit, a direct GitHub.com `origin` (HTTPS or SSH) and [GitHub CLI](https://cli.github.com/manual/gh_pr_view) signed in. The first tab reads local Git status. Selecting GitHub reads the local origin and HEAD. Press **Check PR** or **Check again** to contact GitHub through `gh`. The CLI looks up the displayed repository and pull number. Your uncommitted edits stay local. The PR watcher does not retain check names, URLs, comments, logs or credentials. Remembered sessions have their own site storage.

Choose **Follow** after a match for a small indicator in the profile. Only one open PR can be followed per window. Garden Office checks about once a minute for up to 30 minutes. Switching away pauses the checks without extending the deadline. A temporary network failure can delay retries by two minutes, then four. Switching projects, losing the feed or leaving the page clears the watch. Select **Stop** to end it sooner. In the fictional example, use **Follow example → Next example update** to move time forward without contacting GitHub.

The PR head must match the checked-out commit. A different SHA, a checkout switch or an unverifiable response suppresses the results. Read the timestamp as a snapshot and check again after committing or pushing. A partial listing never earns a green lamp. The browser can open a verified PR in a separate tab. The desktop review stays inside the app.

### Return to the office

[Try a fictional morning](https://jbarnell1.github.io/garden-office/#morning). Finn is waiting upstairs. The small button beside his request opens the morning check. Choose **Standup** to hear from the team through short captions. The demo runs in your browser and has no access to local sessions.

- **Go straight to a decision.** Select the amber request to visit its worker. Approvals stay in the original host. They keep their desk and their amber light until something answers them or their session ends, however long that takes. The office only knows what the host reports. If you turned a request down with **Esc** or closed the terminal, the light can stay on. After five minutes the desk offers **Already handled**, which turns it off. That doesn’t answer the request or contact the provider. The next request from that session lights up as usual. While the connection is down, look under **Check in host**.
- **Check a reviewed reply.** If you asked for tests or a revision through [Review tracked changes](DELIVERY.md), reopen the review and expand **Reply to your request**. The latest reviewed reply is also reachable directly through **Review reply** in standup. Check whether Git still matches that request before relying on the response. **Copy exchange** includes your full request, any inserted patch, the reply and revision. Review it before sharing.
- **Read a reply.** In a regular standup, open **Read reply** to return to a desk’s latest completed response. The card keeps the conversation private. If another turn has started, use **Conversations** to check the latest. Interrupted turns and older provider history have no reply shortcut.
- **Follow a short story.** A return after at least five minutes away can offer one to three moments from voluntary notes and observed helper activity. Pause, replay, open the source, review one update or visit its desk. A new request remains reachable. After visiting, close the profile and choose **Resume standup**. With ambient motion off, the camera stays still and you advance each caption.
- **Check the morning.** After a known absence of at least twelve hours, the office flags partial history. Open the summary to see requests, reported reviews and blockers. **Copy as text** previews selected labels and ages. Ticket keys are optional. Note bodies stay out of the clipboard. Nothing posts to a team channel.
- **Go deeper.** Open **History** and search by worker, ticket, checkout label or activity. **Review shown** acknowledges the matching conversations and notes in that snapshot. **Stops & handoffs** includes stopped turns and reported ends, which cannot establish success. **Recent activity** takes you to the short briefing.

The viewer uses the most recent 12 hours with up to 600 signals and 120 notes. Busy offices may have less coverage, but a request nobody has answered is kept as long as its log is. In a browser, a departure time stays with the same site and port. In the [desktop app](DESKTOP.md#switch-project-offices), the 3D studio can recognize a return after you work in another project during this run. A cleared shortcut, changed selection of linked checkouts or a fresh launch can leave the absence unknown. The office never assumes an empty history means the work succeeded.

![A two-part morning standup with a live approval still available](screenshots/morning.webp)

### Set a quiet routine

Open **Motion and display** beside the floor name. The local viewer remembers these choices per project. If your system reduces motion, the office pauses ambient movement and camera easing while keeping your personal preference. You can still advance a standup or play an example manually.

- **Local session sounds** offers optional chimes for new requests and stopped turns. Chimes need browser audio access after a gesture and play only while the local office is visible. Quiet hours default to 6 PM through 8 AM. Choose **Clear hours** to remove that interval.
- **Daily standup** uses local time. The viewer checks for a visible, available room during the chosen minute. Set a time to reveal **Weekdays only** and **Wait up to 30 minutes for a quiet moment**. Waiting ends at local midnight. A desk visit, a paused project or a request in one of the office’s own conversations takes priority. A request in a session it only watches holds the standup for five minutes. The schedule runs while the office is open and never contacts a provider. The last scheduled standup date is saved locally to prevent a repeat on reopening. Select **×** beside the time to turn off the schedule.

![The motion controls, optional local sounds, quiet hours and daily standup time](screenshots/display.webp)

### Personalize a worker

In the [morning demo](https://jbarnell1.github.io/garden-office/#morning), visit Finn upstairs and choose **Edit character**. Try Rosehip or Bluebell under **Knitwear**. The preview shows the sweater’s collar and seams. Choose **Save look** to see the new color at the desk, in portraits and through the windows in **All floors**. Select **Original** to change just the sweater back. **Restore default** resets the whole character.

![Four new wardrobe options with a ribbon, curls, silver hair and a knit cap](screenshots/wardrobe-portraits.webp)

The public demo can save example outfits in your browser. Postcard visits keep outfit changes only for the visit. In the private viewer, the worker’s name, role, preferred appearance and sweater stay with this checkout. Automatic slots are reused by host and by parent or child role as sessions turn over. A stable numbered `GARDEN_SEAT` is best for recurring work. Choose from sixteen appearances and seven knitwear options. Local workers can wear the same look. In the example, selecting a face already on that floor swaps the two faces and preserves each person’s sweater. Conversations, notes and return targets stay separate from appearance.

### How floors grow

Select the floor number above the room name to see the building in miniature. The models use the same desk positions as the 3D rooms. An amber dot and a **Needs you** label identify a waiting worker. Choose any floor to go there.

![A miniature of each floor in the morning demo with Finn waiting in the review room](screenshots/floors.webp)

In **Layout**, use the arrows beside the miniature to preview each level while adjusting the building. Type a name below the floor number or leave the field blank for an automatic name. Choose **Apply layout** to save or close the window to discard the draft. Renaming alone keeps your desks in place. Names stay with each floor number, even when an upper floor closes and reopens.

**Layout → Ticket team preset** offers one lead, 1–48 workers and an independent reviewer. Preview the team, then apply it. In local mode, the review desk stays free between reviews. Use a numbered host seat or pin the reviewer in **Assign desks**. Uncheck **Keep the review desk free** to allow automatic arrivals there. The plan never starts sessions or sends role instructions.

In **Local sessions**, start with zero reserved desks to follow activity. **Layout → Suggest team** uses local Git history and recent activity labels on demand. Preview the suggested floors and choose **Use these dimensions** to try the footprint. **Fit roles to size** keeps your chosen headcount. Applying the plan reserves those desks, including vacant ones. The example and local project have separate plans.

- A project seed varies the dimensions and desk placements within two architectural styles. The planner keeps the café, reading nook, central aisle and review table clear and scores open bays by role and proximity to collaborators. The footprint holds two to six desks. By default, desk 5 starts floor 2 and desk 9 starts floor 3.
- A numbered host session claims its desk before automatic seating. A subagent never takes a desk. A teammate prefers a free spot on the lead's floor. Use **Assign desks** to pin a session manually. Pins take priority. Higher desk numbers reserve space up to that number, so a project can include empty floors.
- Existing desks keep their positions through arrivals and departures. A session in a terminal keeps its desk while it waits for you, and leaves when it ends. If it goes quiet without ending, its desk is released after twelve hours, or when you select it and choose **Send home**. One that Claude Code watch still reports as open stays. Only the 12 most recent quiet sessions stay seated, because some hosts never report an end. Anyone waiting for an answer keeps their desk. Conversations you open in the office [stay until you end them](CONVERSATIONS.md#why-someone-leaves-their-desk). Unneeded top floors close as seats clear. Deliberately applying a new layout can move desks.

### What happens when agents collaborate

Garden Office checks the local feed about every 2.4 seconds while visible. **History** opens the full project timeline. An edit appears as **Editing**. A generic shell call appears as **Working**. No terminal output or conversation text is reconstructed.

- Workers arrive, read, type, signal for help and leave as activity changes. A quick handoff can get a nod instead of a walk. Reduced motion keeps the states legible without staging the movement.
- **Name tags** keep each person’s name in view. A small **+4** counts the helpers working for that person. A lavender dot marks a brief second line with their teammate, lead or handoff partner. **F2** means the other person is on floor two. An amber request takes priority over a handoff. A reported teammate start waits 3.2 seconds before a possible briefing walk. A finish during that wait cancels the walk. Explicit reviews can bring two characters to the table. After a minute at rest a character may read or get coffee.
- **Follow** replays an exchange across floors when both people are still seated. The camera changes floors only when you choose to follow. All visits are illustrations. The host can finish while the characters are walking. The viewer combines repeated signals, limits the queue to three, drops old walks and interrupts scenes for a waiting signal. You can disable automatic illustrations under **Motion and display**.
- **Desk notes** is a voluntary project bulletin board. Post a short local request or reply in the viewer. Existing agents can explicitly publish checks, ready, rework and blocked reports alongside status, briefing, review and delivery notes and read their inbox with the [local CLI](STATUS.md). [Board seat numbers](STATUS.md#board-seats-and-physical-desks) stay with the checkout when workers move desks. Shared seat numbers can’t identify individual speakers. Avoid secrets. Nothing is automatically sent to a model or added to a prompt.
- **Standup** tours occupied desks using an observed activity or a recent voluntary update from a matching numbered seat. When a desk conversation needs a decision, a manual standup pauses there first. **Open desk** checks for the same request and takes you to the conversation. Read and respond at the desk. Standup leaves private prompts out of the tour. Times and sources are shown. The example uses fictional notes. Set a daily time under **Motion and display** for automatic playback while the office is visible. Clear the time to turn it off.

**Compatibility.** The hook adapters are experimental. The test suite invokes the generated commands with synthetic payloads. It does not sign in to your hosts. Client versions, trust settings and managed policies affect which events arrive. A waiting signal can be stale. Check the original app before acting. The local ID is a fingerprint, not a host resume command.

Observation is the default. [New conversation](CONVERSATIONS.md) lets you respond to provider requests inside the office. [Background invitations](INVITE.md) offer a separate Claude Code workflow. For background or externally started sessions, use the original host for approvals. GitHub and Teams rooms can reflect recognized tool categories. There is no shared coworker presence or remote access.

### Find a chat across linked folders

Choose **+** and a provider. Desks in the selected folder come first. Expand a folder underneath or search by name, folder or topic. Open a running desk to return to its current draft. **Continue here** on a saved link leads to the ordinary connection check. **In another office** means that office still holds the conversation. Use **Browse** to request history in this folder. Close the original chat before resuming an imported conversation. [Check provider differences](CONVERSATIONS.md#browse-codex-and-copilot).

Choose **Expand table** or **Expand diagram** under a reply to read it in the wider conversation view. Press **Esc** to return to the desk. The same transcript and draft stay open.

## Run an assignment

Use **Conversations → Team planner** or press **P** in a trusted local project. Describe the goal, review the suggested people and choose each one's provider and worktree. **Separate editing desks** uses available clean worktrees at the current commit. Override any choice before starting. One person opens an ordinary conversation with an unsent draft. For a team, **Advanced** adjusts automatic delegation. You can talk directly to open desks even after the automatic work ends. Automatic handoffs can share work between providers. After the lead replies, check how many specialists replied and when the review was requested. Visit the reviewer’s desk for the actual findings. After requesting a local commit, reopen **Review tracked changes** at the same desk to check the saved revision against the request. [Read the limits and controls](TEAMS.md).

To compare a change with what you have now, tick **Verified experiment → Agree what success means first** in the planner. The team works in a separate worktree. You measure both versions, and the office applies the rule you approved. [How a verified experiment works](TEAMS.md#run-a-verified-experiment).

## Headquarters

Choose **Headquarters** in **Explore the demos** or select its island on **Project campus**. From a room use **Q**, **Building → HQ** or **P → Headquarters · Maya**. Visit Reception, Planning, People and the Observatory with the lift or **Page Up** and **Page Down**. Select Maya once at reception or choose **Talk to Maya**. Close the side panel to return to the same camera view. The office shortcuts **[** and **]** also change floors in HQ. Upstairs, visit the drafting station, the reading circle or the [rooftop observatory](https://jbarnell1.github.io/garden-office/#observatory). Tap the telescope or choose **Stargaze** for a temporary evening preview. [Meet Maya](HEADQUARTERS.md) to discuss a task, review one decision or give feedback on a returned contribution. In an **HQ · Intake** conversation, choose **Plan** under a reply to review it as shared context. Your unsent chat stays at the desk. To go straight to staffing from Reception, choose **Bring Maya a task → Draft a team plan**. [Rehearse a fictional morning](https://jbarnell1.github.io/garden-office/#hq) without a provider account.

### Back at Reception

Choose **Morning rounds** for a guided look at visited offices on desktop. Select the visitor at Maya’s table to return to their desk. If the office closed during team work, open **Team planner** to check the [assignment summary](TEAMS.md). A new plan requires fresh approval.

**Project mail** brings approved work references into a goal. [Pair a source](PROJECT-MAIL.md), review each excerpt and combine up to four in one draft. The separate connector has simulated coverage. Check company policy before connecting real sources.

In **People**, private ratings on named specialists can suggest inviting someone again, clarifying the brief, keeping them on call or retiring the role. Each suggestion explains the counts. Only a choice you make changes future preferences. The person’s open conversations continue. **Restore** makes a retired profile available again. A new release from Iris can also appear at reception after pending decisions. **Keep new findings at Iris’s desk** suppresses that announcement.

## Who should take this?

Press **P → Who should take this?** to try a goal, compare three examples, or expand **Behind this office** for local evidence. [Try the examples online](https://jbarnell1.github.io/garden-office/#crew). A desk is available space. A suggested person starts no process.

**P → Project review · Rowan** is available in an opened local Git project. Pick documentation, tests or architecture and choose an interval. Look for one question on the board when you return. **Verify & draft review** checks the current revision and opens editable text. **Pause** suspends checks and **Stop** clears the finding. [How project review works](RESIDENTS.md).

## How the planner chooses a team

Use **Layout → Suggest team** in a local project to inspect up to 120 recent non-merge commits in that directory. The planner counts categories of changed paths and how often each changes independently. It suggests a lead, a reviewer when supported by the history, and specialists for recurring independent work. Auto falls back to a generalist for sparse data. Refresh by reopening the planner.

The studio highlights areas that change together and suggests how to coordinate them. **Remember daily trends** is optional. The viewer records daily activity categories and peak overlap for up to 14 local calendar days in the workflows folder. Overlap counts workers active within 90 seconds. A repeated peak can increase the suggestion. Turning trends off erases the aggregates. It stores no prompts, session IDs or exact event times in those aggregates.

These are estimates. Git history misses work outside version control and cannot establish that more workers will be faster. Nothing runs when you adjust the count. Saving a preview binds local character preferences to numbered seats. Role instructions are never sent automatically.

## Privacy and storage

- The viewer serves local assets on `127.0.0.1` under a random launch path. Keep the URL private. Do not publish the server through a tunnel.
- Hooks receive host event payloads locally. They retain only allowed activity fields. They do not save prompt text, terminal commands, transcript paths, tool inputs or results. The UI requests up to 600 recent events within a 12-hour window. Old files are pruned on subsequent reads or writes.
- The local project plan, seat preferences, scenery, motion, quiet hours and 3D standup schedule persist in the studios directory. Browser storage keeps the example layout per project and origin. A new port or private desktop session resets that example layout.
- Event data and studio preferences live in `~/.garden-office` by default. Set `GARDEN_OFFICE_HOME` consistently in both the viewer and the host to change it. **Motion and display → Clear local activity** clears that project’s observer logs, local updates, review markers and trend data. This also turns off trend collection. Up to 120 voluntary notes are retained for 12 hours and pruned on subsequent access. Character choices remain in the studios directory.
- [Connection and removal instructions](CONNECT.md) cover setup and limitations. The [product plan](../PLAN.md) distinguishes current behavior from the next milestones.

## Development

Run `node --test` with Node and Git available. Tests use disposable projects. See [Contributing](../CONTRIBUTING.md) and [Security](../SECURITY.md). For macOS materials and a native project picker, see [Desktop](DESKTOP.md).

The studio renders locally using [Three.js](THREE-LICENSE.txt). To reproduce the checked-in browser modules from the repository root, run the following optional build steps.

```sh
npm install --no-save --package-lock=false --ignore-scripts three@0.180.0 esbuild@0.25.10
node scripts/vendor-three.mjs
```

[work.js](../public/work.js) handles seating and events. [architect.js](../public/architect.js) generates bays and stages visits. [blocking.js](../public/blocking.js) computes walking paths and foot contacts. [scene.js](../public/scene.js) handles lighting, camera and playback. [hillside.js](../public/hillside.js) generates the sloping garden and a cutaway of the level below. [lens.js](../public/lens.js) fits the camera to each floor. [world.js](../public/world.js) and [landmarks.js](../public/landmarks.js) build the distant shore, sky and regional landmarks. [vista.js](../public/vista.js) draws the two window panels in Studio. The room, furnishings, plants and articulated characters are built from geometry in the repository. The 3D tests cover 20,384 two-person layout and scene combinations plus 2,940 generated routes and scenes with up to six desks.

## License and art

[MIT](../LICENSE). See [art credits](ART.md) for bundled font and icon licenses and [landscapes](LANDSCAPES.md) for the regional backgrounds. This is an independent project.
