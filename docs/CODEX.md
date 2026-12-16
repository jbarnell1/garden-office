# Return to Codex Desktop

[Garden Office](../README.md) · [Connect the observer](CONNECT.md) · [Terminal shortcuts](RETURN.md)

To start or continue an office-owned conversation, use [New conversation](CONVERSATIONS.md) or [Conversations](CODEX-SESSION.md). The optional reader described here only discovers existing chats.

Use **Local sessions → Codex chats** in the 3D browser viewer or [desktop shell](DESKTOP.md#return-to-codex) to find recent chats in the current project and selected worktrees. Try **Codex chats** in the [fictional morning demo](https://jbarnell1.github.io/garden-office/#morning) to see how the desk directory works. The public demo can visit a character. Only the local viewer can open the app.

![The fictional Morning review label points to Finn’s chat above Theo’s desk and a recent conversation](screenshots/codex.webp)

## Start the optional reader

In the [desktop shell](DESKTOP.md#return-to-codex), open a project and choose **File → Codex reader…**. The reader disconnects when you switch projects.

For the local browser, use a trusted native Codex executable with the same profile you use for work. From the Garden Office 3D checkout, specify the project you want to watch. Verify the executable path first.

**PowerShell**

```powershell
$codex = (Get-Command codex.exe).Source
$codex
node server.mjs --project "C:\Work\garden" --codex $codex
```

**macOS or Linux**

```sh
command -v codex
node server.mjs --project "/path/to/garden" --codex "$(command -v codex)"
```

Add `--codex-limits` if you want a reading from the signed-in Codex account. This can contact OpenAI through Codex. The office labels the shared window and reset time when available. A weekly window can appear instead of a five-hour window. The percentage describes the reader's account, so skip this option if you use several profiles. The reader cannot establish the remaining context of a conversation running in another client.

1. Open the private link printed by the server. Select **Codex chats**. Recent chats appear with a model when known, their checkout and an age. A numbered chat is a position in this list. It may change when new work arrives.
2. To see a worker at a desk, [connect the project hooks](CONNECT.md#preview-the-hooks) and review them in **Codex Settings → Hooks**. Select the hook count in the directory to check [registration and delivery](#check-a-connection). A new turn in your normal app can confirm delivery. A saved chat alone never creates a live worker.
3. **Visit** goes to a seated worker. **Return** checks that the same chat is still listed. In the browser, select **Open chat in Codex** within 30 seconds and allow the browser to open Codex if prompted. In the desktop shell, choose **Open in Codex** in the native confirmation. The desktop app must handle [local chat links](https://developers.openai.com/codex/app/commands/#deep-links). A helper links to its parent chat. If the chat has moved, disappeared or become ambiguous, open the original app manually.

## Find a chat

In **Codex chats**, type a worker’s name, your local label, a model or a ticket key. Combine words to narrow the list. For example, try `Finn GARDEN-12` in the [morning demo](https://jbarnell1.github.io/garden-office/#morning). Search includes folded rows. Use **↓** and **↑** to move between results, **Tab** to reach individual actions and **Escape** to clear the search. Selecting a result is a separate action.

The filter uses the text shown in this directory. It stays in the open dialog and never searches Codex messages or chat titles. Worktree, task and ticket details appear when available. This list is a snapshot. Use **Refresh chats** for the latest signals. **Visit** checks that the current worker still matches that chat and checkout before moving the camera.

From the office, use **Ctrl+K** (**⌘K** on Mac) to find a [seated worker](GUIDE.md#find-a-desk) by their local label. Use **Codex chats** for conversations without a desk.

![In the morning demo, a search for GARDEN-18 previews Theo’s Codex session and the other worker sharing that checkout](screenshots/desk-search.webp)

## Save a local chat label

Select the **heart** beside a chat or on a portrait. Give it a short label you’ll recognize, such as **Morning review**. The label moves that conversation above **At a desk** and **Recent chats** while the reader can still find it. Expand a group to see older entries. A numbered chat can move when the list changes. Your label stays with the original conversation, even if someone else takes the desk.

- Pick the heart again to edit or remove one label. **Clear all local labels** also forgets labels for chats outside the current list.
- The private viewer stores the last 48 labels you save per project alongside opaque conversation keys in your local preferences. Each label can use up to 32 characters. Keep sensitive details out of labels. The reader never sends them to Codex. Clearing activity history leaves these preferences in place.
- The [morning demo](https://jbarnell1.github.io/garden-office/#morning) keeps fictional labels in memory. Reload the page to start over.

## Check a connection

Open **Connect a host**. With the optional reader enabled, the guide starts on **Codex**. Select a linked checkout if needed. The count compares the expected Garden Office commands with the entries Codex reported for that folder.

- **Registration by event** shows the expected hooks for this checkout. **Found** means Codex listed the matching command, timeout and background setting. **No match** can mean a different configuration. Compare existing entries before adding one. **Multiple** means more than one entry matches the same event.
- **Awaiting review** means Codex reported an untrusted hook. Inspect the command in **Codex Settings → Hooks**. Review disabled or repeated entries there too. Leave organization policies in place.
- **Compare configuration** shows the proposed entries if some are missing. Compare before adding anything. If Codex reports every expected hook, skip installation. Open **Review configuration** to inspect the commands at any time.
- **Check again** requests a new reading. The reader can reuse a result for ten seconds. A missing count means Garden Office could not verify this checkout.

![Registration by event for a fictional project, including a disabled entry, a missing match and a repeated event](screenshots/hooks.webp)

Keep the guide open and start a turn in the same checkout. **Signal received** means a new activity event arrived for this host and checkout while the guide was open. The hook count alone cannot establish delivery.

## Scope and privacy

The reader starts a short-lived [Codex app server](https://developers.openai.com/codex/app-server/) over standard I/O. This integration was checked on Windows with Codex CLI 0.177.1. Other versions, profiles, app installations and organization policies may differ. The desktop shell enables the reader only for a project you select at launch or confirm in the native menu.

- The reader requests up to 24 recent unarchived chats with `thread/list`, filtering by exact project paths and `useStateDbOnly`. It checks paths again and keeps at most seven days of local CLI and desktop metadata. It does not read session files or databases directly, request turns, resume chats, send prompts, grant trust or approve actions.
- Codex may include text previews, titles, paths and other metadata in its response. The reader discards these details during parsing. The office uses opaque project-scoped session keys. The browser receives a raw thread ID only in a verified link you request. The desktop shell keeps that link out of the page and asks the operating system to open it after confirmation. Garden Office saves only labels you choose and their opaque keys. It keeps the chat directory in memory.
- `hooks/list` checks the generated commands for the project and selected checkouts. The guide receives counts, expected event names and their registration states for each checkout. It ignores unrelated hooks. With the reader enabled, it requests the full local configuration preview only when you expand it. The optional `account/rateLimits/read` request uses only the Codex bucket's first valid window. Stale readings disappear within five minutes. Promotion to a live approval requires an observer event.
- The reader refreshes on activity requests about every four minutes. **Refresh chats** can request an earlier check after ten seconds. If the reader is unavailable, the regular activity hooks keep working independently.

To disconnect, choose **File → Codex reader… → Disconnect** in the shell. For the browser, stop the server and omit both flags on the next launch. Clearing Garden Office history leaves Codex chats intact. Remove the [local hooks separately](CONNECT.md#disconnect-and-clear) to stop activity collection.
