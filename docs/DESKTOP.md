# Garden Office on desktop

The optional desktop shell presents the same local viewer in a native window. Use the browser version if you prefer to skip Electron.

On a Mac, [build the local app](MAC.md) to launch from Finder, use the integrated title bar, and optionally open Garden Office at login. The source launch below works without packaging.

On Windows, [build a portable app and ZIP](WINDOWS.md) to open from Explorer or the optional VS Code launcher.

## Launch

Use Node.js 22.12 or newer and npm for the first desktop launch. From the repository root, run the following command with a local project folder. Omit `--project` and its value to open the default view.

```sh
npm run desktop -- --project "/path/to/your/project"
```

The first launch installs the [pinned Electron runtime](../desktop/package.json) in `desktop/node_modules`. npm uses the desktop lockfile and skips dependency scripts. Electron’s own installer then downloads the binary. This leaves the browser viewer and the tools in the repository root alone. To prepare for offline use, run `npm run desktop:setup` ahead of time. Subsequent launches reuse that version unless it changes or the installation is missing.

If the setup fails, check your Node version with `node --version`, check access to npm and [Electron downloads](https://www.electronjs.org/docs/latest/tutorial/installation), then repeat `npm run desktop:setup`. You can also run `npm start` for the browser viewer on Node 20 or newer.

![An empty winter studio with Talk to Maya, Conversations, Practice chat and Office tools](screenshots/desktop-welcome.webp)

Use [the connection guide](CONNECT.md) to enable activity from a host. If a desktop launch lacks npm's Node executable path, generate the observer preview from the Node command line. The observer requires Node, so a hook must never launch the desktop executable.

## Keep a companion beside your editor

In the 3D studio, choose **Motion and display → Open companion** or **View → Companion view**. Press **⌘⇧M** on Mac or **Ctrl+Shift+M** on Windows and Linux. Press **Alt** on Windows to reveal the menu if needed. Leave full screen and finish any open dialog first.

![Ivy needs approval in a compact Cascadia office](screenshots/companion.webp)

This shrinks the same window, preserving the camera, scene and local feed. Choose **View → Keep companion on top** if you want it to stay above other apps. Move or resize it to fit. The office and companion remember separate positions. If a display disappears, Garden Office fits the saved rectangle onto an available display. The next launch starts in the regular office with pinning off.

Press the same shortcut to return to your prior view, including [Quiet view](GUIDE.md#quiet-view). **Back to office**, **Esc**, **Z** or a desk visit brings back the full controls. **Z** on its own in a regular office keeps the current window size.

Camera moves and illustrated trips can draw up to 60 frames per second. A settled live office targets 30, a compact or unfocused one 20, and a desktop on battery or under a CPU limit 15. Hidden, minimized and off-screen scenes pause drawing. A still view repaints when something changes. Activity checks run independently, so a waiting desk can still reach the sprout.

## See a request from another app

Open **Local sessions** in a project you selected. The sprout in the Mac menu bar or system tray follows that project's active requests. The Mac menu bar shows a count. Windows shows an amber dot and a count on hover. Click the sprout on Windows to show Garden Office, or right-click for the menu. Tray availability on Linux varies by desktop.

When you [listen to the landscape or music](LISTEN.md), the sprout adds **Mute player**. Use it from your editor to silence the mix. The office stays in the background. This leaves your separate notification settings intact.

Select **Visit waiting desk** in the sprout menu or **View**, or use **⌘⇧J** on Mac or **Ctrl+Shift+J** on Windows and Linux in Garden Office. The app checks the request again before visiting that worker. A missing or replaced request cannot open another person's desk. If you have a dialog open, finish it first. Use the original host for decisions.

### Optional notifications

**View → Notify for this project** starts off. Enable it while connected to get a silent desktop alert for a new request when the window is in the background. The message says “Someone needs your attention.” Project names, agent names, host details and prompt text stay out of the notification. Clicking the alert visits the desk and never approves the request.

The first poll, reconnects, repeated signals for a person who is already waiting and [quiet hours](GUIDE.md#set-a-quiet-routine) stay silent. The tray still shows pending requests during quiet hours. Notifications are limited to one every 15 seconds. The active route expires after 90 seconds without a valid feed update. A project switch, reload or quit clears notification consent.

System notification settings also apply. [Electron requires code signing for notifications on Mac](https://www.electronjs.org/docs/latest/api/notification), and [Windows normally needs a registered Start menu shortcut](https://www.electronjs.org/docs/latest/tutorial/notifications#windows). An unsigned local build may have only the sprout and in-app request cue.

## Switch project offices

Open the folder menu beside **Garden Office** and select **Choose a folder**. You can also use **File → Open project**, **⌘O** on Mac or **Ctrl+O** on Windows and Linux. Choose a directory in the native dialog. Independently started agents continue in their original hosts.

If everyone is resting, their conversations stay open behind the next project without a question. If someone is working or needs you, choose **Keep open and switch** to leave it running. **Stay here** cancels the switch. **Close and switch** ends this office’s connections. Up to two inactive offices can stay open. At the limit, return to one of them or close a conversation before keeping another office. Changing the reader or opening through Claude across folders requires a fresh visit.

- **While away**, submitted work can continue and use your account. Ordinary message drafts and staged files stay in memory. Drawing, sound, notifications and activity checks pause in the inactive office. Permission requests wait for you.
- **On return**, the app verifies the folder and connected checkouts, then refreshes the conversation and any pending decisions. A partially typed answer to a provider question is cleared so it cannot carry over to a different request. A Codex reader already enabled for this visit can resume after revalidation.
- **On close or quit**, saved conversations come back to their desks with their unsent text, so there is usually nothing to ask. If a reply is still being written, someone needs an answer or something can’t be saved, one question covers every open office. **Finish, then close** minimizes the window and closes it when the work is done. See [closing the office](CONVERSATIONS.md#close-the-office).

![Three example project shortcuts in the desktop viewer](screenshots/projects.webp)

The menu keeps up to six project shortcuts during this run, including every office kept open. Select a shortcut to return, or use **×** to forget it. For an inactive office, **End and forget** also closes its connections. The project and its preferences stay intact. If two folders have the same name, a native confirmation shows the location before opening. If a folder was moved or replaced, end the old visit before choosing the new folder. Quitting clears the shortcuts.

The app returns to the office you last opened. To do this it keeps one folder path on this device. Clear **File → Reopen last project on launch** to forget the path and open at the door each time. A supplied `--project` takes priority, and a login launch never opens a project. If the saved folder is missing or its identity has changed, the app opens at the door and asks where you’re working today. A new launch does not reconnect the Codex reader or grant permission to send messages.

A plain local folder works too. Choose it as usual to watch Claude or use the planner. Without Git history, the planner starts with one generalist unless you have enabled workflow memory and it finds repeated overlap. You can always choose your own team size.

### Find an office by person or task

Choose **File → Find project office** or press **⌘⇧P** on Mac or **Ctrl+Shift+P** on Windows and Linux. Type a project name or at least two characters from a desk name or task label. Try `Juniper calendar` to find an office with the matching task. Terms can occur in any order and accents are optional.

Press **Enter** to visit the only matching office. With multiple matches, Enter focuses the first available destination. Use **↑** and **↓** to navigate and **Esc** to clear the filter. The ordinary folder and switch confirmations still apply. Open **Conversations** in the destination to select the live desk or review a link in Recent.

Search covers this run’s project shortcuts, including desks in offices kept open and links you chose to save in Recent. Each match reports the project and whether it came from a live desk or saved link. A saved link may point to a disconnected checkout. The office rechecks it before resume. Queries stay local and clear on close. Search skips chat text, prompts, attachments, host discovery and model catalogs.

### Watch Claude across folders

1. Open the project menu and select **Claude across folders…**. Review the native prompt and choose **Show campus**. This runs [`claude agents --json`](https://code.claude.com/docs/en/agent-view#list-sessions-as-json) once. It needs a compatible Claude Code CLI on the desktop app’s search path.
2. The map groups active sessions by their exact working folder. Parent folders and nested projects get separate buildings. Waiting folders come first. Use **Next folders** for groups beyond the first six. The snapshot clears after one minute or when you leave.
3. Choose a building and review the full path in the native prompt. **Open and watch** rechecks for a matching session in that folder before opening it. A new watch lasts for this visit unless you explicitly save it. Approvals stay in Claude Code.

The map reads the session list without scanning the listed folders. It shows folder names and counts, never session titles. Rows need an unambiguous session UUID and a supported interactive or background state. The list supplies no documented parent–helper link. Use [hooks](CONNECT.md) to see those relationships.

### Keep watching a project

Choose **Local sessions → Office tools → Connect a host → Claude Code → Watch here**. The desktop app checks the selected folder about every 20 seconds, including when minimized. Waiting sessions reach the sprout and any [notifications you enabled](#optional-notifications). The office pauses drawing while hidden.

- **Resume for this project** remembers one selected folder or connected worktree. Returning to Local sessions, reloading or reopening that project restores the watch after checking the folder identity. **Switch here** changes the saved target. A missing or disconnected worktree cannot silently transfer the watch to another folder.
- **Use session names on tags** replaces the floating cast labels for matching workers. A title can include details from a prompt. This setting starts off. If you save the watch, the choice is saved with it. Titles stay in memory and never become cast names or activity records.
- **Disconnect** stops the current watch and clears its saved choice. To keep watching just for this visit, clear **Resume for this project**. Leaving Local sessions pauses the watch. The public demo never checks Claude.

### Project campus

Open the project menu and choose **Explore campus**. Named offices and the folders you opened this run appear as islands, with their last region and floor count. Six share a harbor, and the sailboat goes to the next six. Choose **Open ground** to pick a folder for a new project. Its office starts in the landscape shown in the outline. A folder that already has saved settings keeps them, and canceling the picker leaves everything as it was. Click a building to open that project. A shortcut for an identically named folder still asks you to confirm its location.

With two or more projects open in this session, use **View → Check other offices…** or the sprout menu. **⌘⇧L** on Mac or **Ctrl+Shift+L** on Windows and Linux does the same from the 3D studio, including companion view. Finish an open dialog first.

The map highlights one other office and explains why. A pending permission request at a retained desk takes priority, followed by a question and then a wait seen in local activity. [Try a check in the fictional campus](https://jbarnell1.github.io/garden-office/#campus). Repeat the shortcut to step through the waiting offices in that snapshot. Use the arrow keys for any island, **Enter** to visit the focused project or **Esc** to return. Opening the map keeps your current project connected. Visiting a project you kept open restores that office.

The current office shows its active requests. Counts for other offices expire after one minute or when you leave the map. Use **Who needs me?** beside the lighthouse to refresh. It combines counts from retained conversations with local hook logs for visited folders and connected worktrees that loaded in **Local sessions** during this run. It rechecks your saved selection and checkout identities each time. The check starts no Git command, host reader, notification or background watch.

A matching hook and retained conversation count once in the conversation’s home office. Prompt text and decisions stay in that office. Shared hook checkouts count once. The current office takes priority, then each project’s own root, then the most recently visited office that connected the checkout. Two workers using the same seat in different checkouts still count separately. **Check incomplete** means some counts could not be confirmed. Reopen the project to pick up changed connections. **No recent activity** can also mean there are no hooks.

![The harbor light finds a waiting desk at Quay, in the second harbor, beside open ground for a new project](screenshots/project-campus.webp)

### Pick up where you left off

Leave **Local sessions** in the 3D studio to work in another project. If you return after five minutes, a new desk note or a completed helper can light up **Standup**. Choose it to see the changes one at a time. After twelve hours away, **Morning check** flags missing history. The return standup waits for you to start it.

![A fictional project return with one caption and a partial history reminder](screenshots/return.webp)

The app keeps a departure time and a fingerprint of the selected worktrees in memory with each shortcut. It checks retained activity only when you reopen that project. A quick switch stays quiet. Leaving from **Example** skips this marker. Changing which checkouts are connected invalidates it. Forgetting a shortcut or quitting clears it, unless [the office has a name](WORKSPACES.md#put-a-name-on-the-door). A named office remembers when you left it, so the morning return also works after a restart. Live requests and your separate review history still apply.

## Talk to Codex

Use the [Codex conversation guide](CODEX-SESSION.md) to start a native Codex thread, send messages and review decisions. The optional reader below is separate.

To sign in without a terminal, open a local project and choose **File → Sign in to Codex…**. Close any open office conversations first. Check the program in the native prompt, then use **Continue in browser** to let Codex handle sign-in. This can change the account other Codex clients use. Choose **File → Cancel Codex sign-in** to stop waiting.

## Return to Codex

The optional [Codex reader](CODEX.md) can connect to the project you have open. You can switch projects and reconnect without restarting Garden Office from a terminal.

1. Open a project folder. Choose **File → Codex reader…** or press **Ctrl+Shift+K** (**⌘⇧K** on Mac). Press **Alt** if the menu bar is hidden on Windows.
2. Choose the native command-line program named `codex.exe` on Windows or `codex` on macOS and Linux. Use a copy you trust. Skip scripts, launchers and the desktop app itself. The picker checks the file name and format. It cannot verify the publisher.
3. Check both paths in the confirmation. The reader runs the selected program to check recent chats and hook registrations for this project and connected worktrees. **Include shared limits** is off by default. Enabling it can contact OpenAI via Codex.
4. Choose **Connect** to reopen the studio. Save any unfinished edits first. Under **Local sessions**, open **Codex chats**. Use the same keyboard shortcut and choose **Disconnect** to reopen without the reader.

The native menu remembers the last confirmed program during this run. **Choose another** changes the selection. If the CLI is updated while connected, disconnect and choose it again. A new visit requires fresh consent, even when the program is remembered.

### Connect at launch

You can also opt in with command-line flags. In PowerShell, verify the path printed on the second line before launching.

```powershell
$codex = (Get-Command codex.exe).Source
$codex
npm run desktop -- --project "C:\Work\garden" --codex $codex
```

On macOS or Linux, use the same flags with the full path to the executable you verified. Add `--codex-limits` only if you want the optional shared account reading. Codex may contact OpenAI for that reading.

Select **Codex chats → Return** or use a linked worker’s shortcut. The native confirmation defaults to **Cancel**. If you choose **Open in Codex**, the shell checks the original conversation is still available in this project and requests the system’s Codex link handler. Approvals, replies and session settings stay in Codex.

**File → Open project** disconnects the reader. Use **File → Codex reader…** to reconnect for the new project. The new folder’s ordinary observer hooks work independently.

## Materials

On macOS, drag an open part of the header to move the window. In Companion or Quiet view, drag the top edge of the scene beside the window buttons. Drag farther down to orbit the room.

Choose **Motion and display → Translucent edges** or **View → Translucent edges**. The office remembers this setting for the current project. System **Reduce Transparency** keeps the window opaque until you turn it off. The window uses an opaque background on other platforms. See Electron’s [window material options](https://www.electronjs.org/docs/latest/api/base-window#winsetvibrancytype-macos) and [native theme preferences](https://www.electronjs.org/docs/latest/api/native-theme).

## Local boundaries

Each project opens in an isolated in-memory browser partition with cache disabled. Browser storage does not carry over when switching projects. The local server saves the project’s layout, characters, scenery, motion choices, quiet hours and standup settings separately on disk. The shell limits page requests to the local launch URL and its resources, blocks downloads and child windows, and permits clipboard writes for copying text from the viewer. It also lets the main office window capture the mouse while you [step inside](GUIDE.md#step-inside). Esc returns it. The companion view and other windows can't capture it.

The native process holds project paths in memory. `garden-sign-in.json` lists the sign-in pages you agreed to for remembered Work and Personal sessions. It holds web addresses only, and **Forget sign-in** clears them. The optional `garden-startup.json` in Electron’s user data directory stores opaque identities for remembered watches, the session-name preference and, unless you turn reopening off, the last project path. On opening the project menu, the page receives folder names, random shortcut keys and display information. A page cannot supply a filesystem path to open. A Codex return follows the same pattern. The renderer passes a project-scoped session key. Only the main process resolves and [opens the verified destination](https://www.electronjs.org/docs/latest/tutorial/security#15-do-not-use-shellopenexternal-with-untrusted-content). The page cannot supply a URL to open.

The main entry is an ES module. The [sandboxed preload](https://www.electronjs.org/docs/latest/tutorial/esm#sandboxed-preload-scripts-cant-use-esm-imports) is deliberately a plain script. It exposes the platform, project shortcuts, local view registration, verified chat return, native Codex sign-in prompt, companion and material controls through `window.gardenDesktop`. The sprout receives opaque request and person identifiers, a quiet-hours flag and a separate flag for whether sound is on. These stay in memory. The host shell writes the two window rectangles to `garden-windows.json` in Electron's user data directory.

## Verify

Run `npm run desktop:check` on a computer with a graphical desktop and WebGL 2. The check opens two hidden windows using temporary projects, verifies the sandbox and hook preview, visits a simulated request from companion mode, restores window bounds, cancels a folder selection, changes offices and checks reload isolation and shutdown. It runs without an account, real projects, installed hooks, OS notifications or a visible tray icon.

After `npm run desktop:setup`, run `node scripts/check-frames.mjs` for an optional offscreen Electron benchmark with 52 synthetic desks across 13 floors. It counts drawn frames, animation callbacks, JavaScript time and activity polls while exercising focus, compact sizing, simulated power changes, reduced motion and WebGL recovery where supported. The measurements cover this renderer on your machine. They cannot predict battery life.

Run `node --test desktop/policy.test.mjs desktop/attention.test.mjs desktop/companion.test.mjs test/companion.test.mjs test/codex.test.mjs test/projects.test.mjs test/reader-menu.test.mjs` to check launch paths, origin restrictions, notification routes, stale clicks, native confirmation, chat selection and window preferences without a GUI.

Before distributing a native build, try switching between two projects and canceling the picker. Verify that the original host remains usable after closing the viewer. On Mac, compare dark and bright desktops, then toggle **Reduce Transparency** while the app is open and confirm that the window becomes opaque.
