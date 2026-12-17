# Conversations in another folder

Keep one office open while you talk to agents in separate repositories. For example, start a conversation in the web project, then open a second desk in the API project.

1. In the desktop app, open **Workspace folders** from the project menu, or choose **Add folder** while starting a personal conversation.
2. To save the folder for later, check **Remember the next folder**. Click **Choose folder** to select the other repository. Check the full path, especially if two repositories share a name.
3. Review the provider and working folder before opening the conversation. Opening a desk sends no message.

Each conversation has one working directory. Provider permissions still apply. Linking a folder does not pass extra directories to the provider or add the folder to team assignments, Git review tools, worktree management or office monitoring. Use **Open project** to work with that repository as its own office.

## Returning to the same desk

By default, the link lasts for the current visit. Keeping an office open in the background keeps that visit alive. To save a temporary link, check **Remember the next folder** and select the same folder again.

Saving a folder and keeping a conversation in **Recent** are separate choices. After a temporary link expires, select the same folder again to resume a saved conversation. If the folder or its Git checkout marker has been replaced, an old conversation cannot reconnect to the replacement.

To remove a link, end any open conversations using it, select the folder and confirm **Unlink**. This leaves files, provider history and Recent entries intact. A missing link can also be removed. Select the folder again to establish a new link.

## Planning across repositories

An office can live in a parent folder with no Git repository. Link each repository you want to include in suggestions. Garden Office never searches the parent for repositories. A linked subfolder without its own checkout can host a conversation, but it contributes no Git history.

The layout and planning board use up to 120 recent non-merge commits across the main project and linked repositories. Shared commits count once. Area counts come from changed filenames. The plan contains fixed categories and counts, with no Git paths, authors, messages or commit IDs. Missing or slow repositories may be skipped. Refresh the suggestion after updating the links.

## Local storage

Each office supports up to 32 linked folders. Saved links contain local paths, random link IDs and identity checks in `residents/<project>/workspace-folders.json` under the private Garden Office home. This file contains no messages or credentials. Temporary links stay in memory. The public demo and browser-only server have no folder picker or access to this list.
