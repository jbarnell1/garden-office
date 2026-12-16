# Garden Office

Open the workspace you’re using in the Garden Office desktop app. This optional launcher supports local folders on macOS and Windows.

1. Open the Command Palette and choose **Garden Office: Open Project**.
2. If the workspace includes several folders, choose one. Select a trusted packaged **Garden Office.app** or **Garden Office.exe** outside the workspace.
3. Review both paths and choose **Open Project**. The editor remembers your app choice for this window until the extension host reloads.

In the office, use **⌘K** or **Ctrl+K** to find a worker, ticket or worktree. The desktop app and host connections are separate installations.

This command requires a trusted workspace in desktop VS Code. Remote, virtual and restricted workspaces are unavailable. The launcher never reads editor buffers or terminals, installs hooks, changes settings or opens a network connection. It cannot verify the software publisher. Use a trusted build approved for your computer.

[Build and usage guide](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/VSCODE.md) · [Source](https://github.com/jbarnell1/garden-office)
