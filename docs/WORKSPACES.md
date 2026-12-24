# One office, several folders

An office is one working context. It has a main folder, the related folders you add and the people you talk to about them. Projects that share a day can share an office. Give unrelated work its own.

## Start from an empty desk

An empty desk is the shortest way in. Hover, tap or tab to it and it asks who you would like there.

1. **Look.** Hovering uses only what the office already knows. Choosing **Bring a chat you’ve started** reads Claude Code’s local titles, dates and branches for this office’s folders. Titles stay in memory for the visit. You never see messages. Codex and Copilot start a program to list their chats, so they keep their own review in the full list.
2. **Choose.** The chat gets a name, a task label and that exact desk. This saves a private link in **Recent** and opens the usual folder review. Nothing is sent.
3. **If the chat is still open in Claude Code,** the desk is saved and waits. Close the original, then select the person.

People with a saved desk are shown as away: a shawl on the chair and a quiet name tag. New arrivals are seated around them while there is room. If somebody live is already at that desk, the live person is shown and the saved chat stays in **Recent**.

## Bring in work you’ve already started

You don’t need a new project. Open **Bring in your work** from Maya’s first visit or from **Conversations**.

1. **Gather your folders.** In the desktop app, choose **Add folders** and select several at once, or choose **Use a VS Code workspace** and pick a `.code-workspace` file. Check the list before confirming. Only its folder list is used. Remote entries, settings and tasks are ignored. Folders added here are remembered with the office.
2. **Look for conversations.** Tick the folders and apps to check. An unticked folder is never read. Claude Code’s list comes from its local files. Codex and Copilot list their own chats, so the office shows the program and every folder before you choose **Trust and list**.
3. **Pick the ones that matter.** You see titles, dates, folders and, for Claude Code, the last recorded branch. You never see messages. Each choice gets a name, a reserved desk number and a task label from its title. This saves a private link in **Recent**. Nothing opens and nothing is sent.
4. **Return to one.** Close the original chat, then select the person. Check the folder and application as usual before **Resume**. They take their desk once the conversation opens.

Chats already in Recent are left out. The office keeps up to 48 links and never removes one to make room for another. If a chat changes while you are choosing, look again. People you bring in are shown away at their desks until you open their conversation. Git review, worktree management and office monitoring still cover the main folder only.

## Add one folder for a conversation

Keep one office open while you talk to agents in separate repositories. For example, start a conversation in the web project, then open a second desk in the API project.

1. In the desktop app, open **Workspace folders** from the project menu, or choose **Add folder** while starting a personal conversation.
2. To save the folder for later, check **Remember the next folder**. Click **Choose folder** to select the other repository. Check the full path, especially if two repositories share a name.
3. In **+**, select the provider and folder. Choose **Start fresh** or pick a desk under **Continue in this folder**. Review the application and working folder before connecting. Opening a desk sends no message.

Each conversation has one working directory. Provider permissions still apply. Linking a folder does not pass extra directories to the provider or enable Git review tools, worktree management or office monitoring there. Use **Open project** to work with that repository as its own office.

For a [team assignment](TEAMS.md), expand a desk and choose its **Folder** manually. Check each path before approving. A linked folder never receives an automatic placement. The team uses fresh conversations. The shared brief, messages and results can travel between those conversations.

## Returning to the same desk

By default, the link lasts for the current visit. Keeping an office open in the background keeps that visit alive. To save a temporary link, check **Remember the next folder** and select the same folder again.

Saving a folder and keeping a conversation in **Recent** are separate choices. For a new conversation, expand **Model & settings** and check **Keep a local link in Recent** to save the thread after work starts. After a temporary folder link expires, select the same folder again to resume a saved conversation. If the folder or its Git checkout marker has been replaced, an old conversation cannot reconnect to the replacement.

To remove a link, end any open conversations using it and stop any team with a desk waiting to use it. Select the folder and confirm **Unlink**. This leaves files, provider history and Recent entries intact. A missing link can also be removed. Select the folder again to establish a new link.

## Planning across repositories

An office can live in a parent folder with no Git repository. Link each repository you want to include in suggestions. Garden Office never searches the parent for repositories. A linked subfolder without its own checkout can host a conversation, but it contributes no Git history.

The layout and planning board use up to 120 recent non-merge commits across the main project and linked repositories. Shared commits count once. Area counts come from changed filenames. The plan contains fixed categories and counts, with no Git paths, authors, messages or commit IDs. Missing or slow repositories may be skipped. Refresh the suggestion after updating the links.

## Local storage

Each office supports up to 32 linked folders. Saved links contain local paths, random link IDs and identity checks in `residents/<project>/workspace-folders.json` under the private Garden Office home. This file contains no messages or credentials. Temporary links stay in memory. The public demo and browser-only server have no folder picker or access to this list.
