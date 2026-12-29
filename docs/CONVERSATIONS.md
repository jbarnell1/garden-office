# Conversations at a desk

[Try the fictional conversation](https://jbarnell1.github.io/garden-office/#conversation) · [Studio guide](GUIDE.md) · [Product plan](../PLAN.md)

Maya is fixing a double booking at Marmalade’s window seat. Try declining the edit, ask “show the diff”, then type “start over” to try a different decision. The Pages example is scripted and keeps typed messages in the page only.

## Start a real conversation

**Experimental.** Use a private copy, a folder you trust and an approved provider account. An ordinary folder works without Git. Start the [desktop app](DESKTOP.md) with that project or launch the browser viewer from the Garden Office checkout.

```sh
node server.mjs --project "/path/to/your/project"
```

1. In **Local sessions**, rest on an [empty desk](WORKSPACES.md#start-from-an-empty-desk) and choose **Start something new**, or select **+**. No observer hooks are required.
2. Choose [Claude Code](CLAUDE-SESSION.md), [Codex](CODEX-SESSION.md) or [GitHub Copilot CLI](#github-copilot-cli-preview) and a folder. **Continue in this folder** shows open desks and saved links for that combination. Choose a desk to visit it or review a saved connection.
3. For a new conversation, you can keep the suggested name and provider defaults. Expand **Model & settings** to change the name, task label, model or permissions. **Other model** accepts a model ID your provider supports. **Keep this desk after a restart** is on by default. It saves a private link once work starts, so the person is back at their desk next time. Leave sensitive details out of names and labels.
4. Choose **Start fresh**. Check the absolute path and native program before trusting them. **Back** lets you edit the settings. The CLI runs as you. Project configuration and hooks may run. Your account, tool policies and provider history apply. A request may incur usage and change files.
5. Send a message. Use **Shift+Enter** for a new line. Expand tool activity for details, select the worker’s name for their profile or use the back arrow to leave them working. **Escape** backs out of a confirmation or conversation.

The [Codex desktop sign-in flow](CODEX-SESSION.md#connect-an-account) opens the provider’s browser login. Configure Claude Code separately with an approved account. Keep secrets out of the conversation and model fields.

## Bring in several at once

Start with [Bring in your work](WORKSPACES.md#bring-in-work-youve-already-started) to check several folders and apps together and keep the conversations you still need. The steps below cover one folder and one chat at a time.

## Bring in Claude Code sessions

Choose **+ → Claude Code**, select the original working folder and choose **Browse Claude Code history**. This asks the office to check local session metadata for that folder. Switching folders or providers clears those results. The desktop app can [link folders from other repositories](WORKSPACES.md). Browse up to 32 recent verified top-level sessions. Sessions without a custom title show a date. Longer lists have a search field. A short desk name and a task label, such as “API review”, make a worker easier to find later.

- **Save to Recent** keeps a private link. This works even if the original conversation is still active. It never sends a message.
- **Save and review connection** prepares a resume. Close the original session in Claude Code first. If the office cannot confirm its status, keep the link, then try again from **Recent**.
- Check the exact folder and application. Confirm that you closed the chat elsewhere, then select **Resume**. The provider restores its own context. The resumed desk can display up to 12 recent text messages from the verified local log. If the excerpt is missing, the desk shows new messages as they arrive.

The list is a bounded local view of sessions eligible for the provider’s [resume command](https://code.claude.com/docs/en/how-claude-code-works). It can omit older sessions, unsupported log formats, subagents and sessions from a different physical folder. The picker also groups known desks and Recent links from other available worktrees and linked folders. Search includes the folder label. Opening a saved link rechecks the original destination. External history requires a separate request in the chosen folder.

## Browse Codex and Copilot

Choose **+**, select the provider and original folder, then **Browse**. Review the executable and folder before choosing **Trust and list**. This launches the installed provider to ask for recent titles. Its normal startup settings and hooks can run. Browsing never opens a conversation or submits a prompt.

- **Codex** checks recent non-archived CLI and editor threads for this exact checkout. Active entries are link-only. The app checks the selected thread again before resuming.
- **Copilot** needs a CLI that advertises listing and loading via ACP and an account allowed to use it. A successful listing does not prove that a model turn is available. Some versions return only a first page.
- The picker shows at most 100 results from the provider’s recent list. An untitled entry uses its date if available. Ineligible, ambiguous or older records can be missing. Verify the folder before continuing.

**Save to Recent** stores a private pointer. Close other clients first and confirm that you released the conversation. The office checks the folder and provider again when you connect. Two Garden Office services sharing the same local data directory cannot hold the same native writer. An unrelated app cannot see this lock. Never continue typing there after transferring the chat.

### Read and review

Expand the conversation to inspect a table or diagram. Finished code fences have light syntax cues for common languages and unified patches show added and removed lines inside declared hunks. The copy action preserves the original text. A patch in a reply is a suggestion. Use the checkout’s change review to inspect real edits. Beside a staged attachment, choose **Preview** to inspect the local image or text before sending. The preview shows at most the first 24,000 bytes of text.

## Change settings and read replies

The startup menu offers the models each provider last reported on this computer, or a few suggestions before the first connection. In a personal chat, select the model beneath the worker's name for the choices reported by the provider when available. After a reply or a verified resume, finish the turn and clear staged files. **Apply and reconnect** closes the current connection, verifies the folder and reopens the same provider thread. No message is replayed. If the connection fails, check provider history before continuing.

Claude Code starts in **Auto**, the same mode as its terminal app. It checks routine actions itself and asks about risky ones. If your organization, plan or model doesn’t allow auto, Claude asks first and the conversation says so. **Ask first** asks before every edit or command, **Plan first** starts with a plan, and **Claude Code settings** follows the mode in your own settings file. Saved conversations with no choice of their own also use Auto when they reopen. To change an open one, select the model beneath the worker’s name.

### Use slash commands

Type **/** in the message box to see the commands of the agent at that desk. Keep typing to narrow the list, use the arrow keys to move and press **Tab** to take the highlighted one. **Enter** completes a partly typed name, and sends a finished one. **Esc** closes the list. A command the agent knows is marked in the message box. If it isn’t, the line below says so and the text goes as an ordinary message.

| Agent | Where the list comes from |
| --- | --- |
| Claude Code | The commands, skills and plugin commands Claude Code reports for this conversation, such as **/compact**, **/context** and **/usage** |
| Codex | **/compact**, **/review** and **/rename**. Codex runs these as separate requests, so other commands from its terminal app aren’t available here. |
| Copilot | The commands Copilot CLI offers for this conversation |

Three work the same way for everyone, because they change the desk itself:

- **/clear**, also **/new** and **/reset**, starts an empty conversation at the same desk. A conversation you kept stays in Recent. Add a name to label the new one.
- **/model** opens **Model and permissions**. **/model sonnet** switches at once, if the agent lists that model.
- **/rename Checkout tests** changes the task label here and in Recent. Claude Code and Codex use the same name in their own lists.

Commands follow the permissions of the conversation. They can’t take attached files when the office carries them out.

### When a provider updates

Update Claude Code, Codex or Copilot as you usually do. The office looks for a new version about once a minute. People who are resting move to it one at a time, at their desks, with their history and unsent text. A message you send meanwhile waits a moment and goes once. The office first closes the old connection, then reopens the same thread. It never sends or repeats anything.

- **Someone who is working** or waiting for you moves after that, once they have rested for a minute.
- **Something still runs in the background**, such as a test server Claude started. They stay on the earlier version until it ends.
- **The office can’t tell.** Copilot doesn’t report background work, and older Codex versions may not. They change version when their connection next opens.
- **The new version doesn’t start.** One person tries it and keeps their desk. The others stay where they are.

**The model stays the same.** Names such as Opus point to a newer model after some updates. The office keeps each conversation on the exact model it was using, also when you open it again tomorrow. When a newer version of someone’s model is here, a note beside the room offers to move them, and a small dot appears beside their model. **Not now** puts the note away. You can still move someone with **/model** or from the model menu. If the earlier model is no longer offered, the conversation says which one it is on now. New conversations use the current one.

Codex offers a **Read-only sandbox** alongside the provider default. The office requires confirmation from the adapter for **Plan first** and the read-only sandbox. Copilot keeps its configured permissions. Claude Code teammates in a team use Auto too, within the scope you approved. This menu never enables permission bypass.

Agent replies support Markdown headings, lists, tables, inline code, fenced code and a limited set of Mermaid flowcharts, class and sequence diagrams and PlantUML class and sequence diagrams. Use **Expand table** or **Expand diagram** to widen the conversation and focus the selected content. Press **Esc** to return. Use **View source** or copy the code. Unsupported syntax stays as text. HTML, images and links in replies cannot run scripts or load external content.

## GitHub Copilot CLI preview

Use an approved, signed-in [GitHub Copilot CLI with ACP support](https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server). Restart the local viewer after installation. **Copilot** appears when the office finds a native executable on PATH or inside a supported npm installation. Check the actual program shown before you connect. Detection cannot tell you whether your account is signed in or permitted by your organization.

Each desk starts one local `copilot --acp --stdio` process. The CLI handles models, credentials, tools and policies. The office offers one-time decisions only when the CLI provides a displayable request and a one-time option. Incomplete actions cannot be approved. There is no additional client terminal or filesystem service. A model or attachment your version cannot handle may be rejected. Leave the model blank for the provider default.

Use **Recent** to request the same saved session when your version offers history replay. A saved [handover](CONTINUITY.md#recognize-a-saved-handover) can show **Passed from** and the previous provider. Check the receiving provider and folder before resuming. A failed load never creates a substitute conversation. For a chat discovered through [hooks](CONNECT.md), use **Continue here** if your installed Copilot CLI supports both session listing and loading.

The installed Windows CLI responded to an isolated ACP handshake and advertised session loading and image input. Scripted subprocess tests cover message streaming, declining and allowing once, interruption, resume, images and incomplete responses. A separate live trial opened a desk, but GitHub policy blocked the model response. The CLI can present this denial as a normal reply. Garden Office recognizes that message and pauses automatic handoffs so the denial cannot count as a completed review. Check [Copilot CLI access with your administrator](https://docs.github.com/en/copilot/how-tos/copilot-cli/administer-copilot-cli-for-your-enterprise) before retrying. Live replies, approvals, resume and team handoffs still need verification for Copilot.

## Start another agent in this folder

Use **+** beside the person’s name, then **Start fresh** for a separate thread. The picker starts in the same checkout. You can pick another provider or connected worktree before connecting. The desktop shortcut is **Ctrl+Shift+O** or **⌘⇧O**. Some browsers reserve this shortcut.

The first person keeps working. The office assigns an open desk and adds a floor when needed. Switch between people with **Switch agent**, **Conversations** or their characters. Drafts stay with the conversation during the visit. An office can have up to 24 open conversation processes, subject to available desks and machine resources.

**Waiting for you** brings up a pending permission or question at the top of Conversations. The picker checks the desk again before jumping to it. A withdrawn request disappears. Opening a desk never answers a question or accepts a tool call.

**Shared files matter.** A new worker receives no earlier messages from Garden Office. Both workers can still see changes in the same folder, project instructions and anything their provider makes available. Prefer separate connected worktrees for parallel edits. To share a specific answer, use **Forward**, pick a ready worker, review or edit the text and choose **Send to desk**. This sends one message to that worker’s provider. Attachments and earlier turns stay behind. A local desk note is separate.

## Check their work

In a local Git project use the branch icon beside the message box to [review changes, request a correction or ask for one delivery step](DELIVERY.md). The ordinary composer keeps its draft and unsent files separate. You can try a fictional review in the public example after allowing the sample edit.

## Answer a question

When Claude Code asks a structured question or Codex requests user input, open the waiting desk. Select a suggestion, edit the reply or write your own. Claude questions that allow several answers have individual toggles. The field shows the exact text you will submit. Select the same choice again to remove it. For grouped questions, the counter shows which answer comes next. The provider receives the complete group after the last answer.

Selecting a choice alone never sends it. Permission requests have their own approval controls. An ordinary question in a chat reply stays ordinary text, including in the Copilot CLI preview. Garden Office does not infer a permission or an interactive form from Markdown.

Use **Expand conversation** to read a long reply or inspect a table. Press **Esc** to leave the expanded view. A pending confirmation or active voice session takes priority.

## Keep control

- **Attach** up to four files per message. Drop or paste an image, or use **+** beside the message. PNG, JPEG, GIF and WebP have a 3 MiB limit each. UTF-8 text and source files have a 128 KiB limit each. Text files are included as named JSON data. Send a message of up to 16,000 characters with them. Provider limits may be lower.
- **Answer a question** in the request area. Review the proposed action and target before allowing a permission request. The available scope comes from the provider. Existing provider rules can allow or block work without a prompt. A line of ordinary chat cannot grant permission.
- **Interrupt** asks the provider to stop this turn. Already completed actions remain. Check the result before sending again. The office never automatically retries a send or approval after an uncertain connection.
- **End** closes the session and clears this visit’s conversation, pending files and unsaved edits. Closing a browser tab leaves its local server and active workers running. Text you typed but haven’t sent is [kept as you go](#close-the-office), so a reload brings it back. A deliberately saved local copy stays with its link in Recent. Use **Discard unsent files** if files from a previous tab are still staged at that desk. This clears unsent files for that session in all tabs.
- When switching projects on desktop, you can leave up to two other projects running in memory. Their windows and local APIs pause while active turns continue. Return to the original project for fresh permission requests. Your message draft and staged files survive. Partially entered answers to provider questions are cleared when the decision controls refresh. Ending a visit closes its conversations. Closing the app closes them all, and saved ones [come back](#close-the-office). External effects can outlive the window.

## Why someone leaves their desk

Each open conversation is one local copy of the provider’s command-line program, much like a terminal window. In a test on Windows, a resting Claude Code used about 180 MB of memory and almost no processor time. It sends nothing to the provider until you write. The office has no time limit, so a conversation stays open until you choose **End**.

- **The program stops by itself**, for example after a crash. The office reopens the same thread at the same desk and says so. Nothing is sent again. If it was in the middle of a reply, check what was done before asking again. If that fails, the person keeps their desk, the conversation stays readable and the office tries again after 5 seconds, a minute and 5 minutes. After that it waits for you. Sending a message reconnects first and is delivered once, only if the thread is back.
- **A message, answer or interruption can’t be confirmed.** The person stays. The office says what is uncertain, reopens the thread and never sends anything twice.
- **The office misses a check**, for example while Git is busy or the computer wakes up. Nothing changes on screen. After three misses in a row it says **Feed unavailable** or **Offline** until it can read the project again.
- **You close the app.** Everyone who was open and has **Keep this desk after a restart** returns when you open that project again. The office checks the folder, the application and that Claude Code doesn’t report the chat open elsewhere. No message is sent. A desk you ended stays empty.
- **Their folder is gone**, disconnected or replaced. This is the one case where the office closes a conversation by itself, because it won’t run an agent in a folder it can’t verify. They stay away, and you can select their desk and choose **Welcome back**.

Up to 24 conversations can be open in one project.

A session that runs in your own terminal is only watched. It keeps its desk for up to twelve hours without a sign of life, or for as long as Claude Code watch still reports it open. To free the desk sooner, select the person and choose **Send home**. The session itself isn’t touched, and it returns here when it does something new.

### Close the office

Close the window whenever you like. Next time you open the project, everyone with **Keep this desk after a restart** is back, the desk you had open is open again, and text you hadn’t sent is still in the message box. Nothing is sent for you.

The app asks only when closing would lose something:

- **A reply is still being written.** Choose **Finish, then close** to minimize the window and close it when the work is done. If someone needs an answer first, the window comes back. Opening the window yourself also calls it off. **Close now** stops the reply where it is, and that desk says so next time.
- **Someone is waiting for your answer.** Their request ends with the connection.
- **Something can’t be saved**: an attached file you haven’t sent, a team assignment, text in a conversation that has no first message yet, or a conversation you chose not to keep.

The office keeps the open desk, unsent text, which replies were cut short and the exact model of each conversation in one small **unencrypted** file on this computer, for saved conversations only. It never holds sent messages or replies. Sending the text, choosing **End** or **Forget** removes it. Don’t leave a password in a message box.

## Come back

A conversation can have one writer in a running Garden Office service, even across its different projects. If a conversation is marked **In another office**, return to that project. Close it there and wait for the provider to stop before resuming elsewhere. A separate app or server can still hold the thread. If the external host is busy, close it there first, then choose **Check again after closing** when offered.

For a familiar face, select the person’s name, open **Edit character** and save a look. Your name, role and outfit stay with that conversation even after someone else takes its desk. This saves a separate local appearance preference. Use **Restore default** to remove it. Their link in Recent brings them back after a restart.

Choose **Conversations**, then search by person, task label, provider or folder. Active entries return to an open worker. A saved link reopens a particular provider thread after another folder and program check. Close that thread in other clients first. Two copies of the app cannot establish exclusive ownership across processes. A missing folder or failed resume needs attention. Start a fresh conversation explicitly if you want a clean slate.

The local server retains a bounded view of each open conversation in memory, up to 180 entries and about 256,000 characters. Codex may supply a few recent messages when resuming. Claude Code restores its own context, and the desk shows recent text from its local history when that can be read. Context remaining appears only when the provider supplies usable metrics. **Forget** removes a closed conversation’s local shortcut. It leaves the provider’s own history and files untouched. See [data flow and retention](DATA-FLOW.md).

### Continue here

In **Local sessions**, select a worker discovered through [host hooks](CONNECT.md), Claude Code watch or [Codex discovery](CODEX.md). Choose **Continue here** on their profile. A helper belongs to its parent conversation. Start with the parent desk.

- **Claude background worker** · Connect in place without enabling new [invitations](INVITE.md). Review a message, read the latest output or choose **Disconnect** to leave the session running. **Stop session** has its own confirmation. A blocked worker needs a reply in Claude Code.
- **Interactive chat** · Leave the review open while you finish the current turn and any approvals in the original app. Close that chat everywhere else, check the folder and application, then confirm **Resume**. Garden Office opens the same thread under the provider’s settings. It sends no opening prompt. After your next message the person keeps this desk after a restart, like anyone else. You can send your next message and handle new provider requests at the desk.

The office checks recent Claude Code history and live status, inactive Codex threads, or the current Copilot [session list](https://agentclientprotocol.com/protocol/session-list) when supported. Older threads, ambiguous matches and unsupported clients may be unavailable. A status check cannot lock another app. Keep the original client closed while using the desk. If the provider can’t identify the chat, reopen it there. The office won’t start a replacement.

[Background invitations](INVITE.md), [Codex discovery](CODEX.md) and [host hooks](CONNECT.md) have separate controls. For an approved, budgeted assignment, open the [team planner](TEAMS.md).

### Save a draft for tomorrow

The office already [keeps what you were typing](#close-the-office). Use this to set aside a separate copy while you write something else. After a personal conversation has a link in Recent, type a message and choose **Save draft… → Save here**. This keeps one **unencrypted** text copy on this computer in the project’s local Recent file. Keep secrets out of it. The limit is 4,096 bytes including JSON escaping. Files, answers to provider questions and subsequent edits stay out of the copy. Choose **Replace copy** to update it.

After a restart, search **Conversations** for “Saved draft”. Select the matching card and review the provider, application and folder before trusting them. **Back** opens the setup options. After the same provider thread reconnects, choose **Saved draft → Restore text** in an empty composer. Reattach any files yourself. Review the text and the provider’s history before sending, especially after an interrupted connection. Opening, saving and restoring never send a message.

**Delete copy** removes the stored text and keeps the link and anything in your editor. Sending the exact saved text clears its copy when the provider accepts the send. A different message leaves it alone. **Forget** on a closed link removes both the link and the copy, even if the folder is unavailable. A copy also leaves Recent when its link falls outside the 48 most recent saved threads. Team desks, watched sessions and the scripted Pages demo do not offer saved copies.

## Verify the workflow

Run the offline tests from the checkout. The browser check needs Playwright and Chromium, or add `--channel msedge`. It uses the real local server with simulated providers and temporary folders.

```sh
node --test test/conversations.test.mjs test/conversation-panel.test.mjs test/conversation-claude.test.mjs test/conversation-codex.test.mjs test/conversation-copilot.test.mjs
node scripts/check-conversations.mjs
```

The optional [Claude Code](CLAUDE-SESSION.md) and [Codex](CODEX-SESSION.md) compatibility checks run installed binaries with isolated profiles and local model fixtures. They exercise the native protocols separately from account access.

For an authorized live trial, use an empty disposable project and an account allowed to run these checks. Attach a small sample, ask a follow-up and verify the same worker saw it once. Decline a proposed change, check the file stayed untouched, then allow a separate harmless action and verify the result. Interrupt another turn. Temporarily disconnect the page, reconnect, and check for duplicates. Record only version, platform and pass or failure per step. An account whose policy suppresses a request cannot verify that decision. Leave the check outstanding.
