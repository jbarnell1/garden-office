# Return to an agent in tmux

**Select tmux pane** switches to the window and pane where the agent is already running. Bring your terminal app to the front to continue there. Garden Office leaves typing, approvals, and permissions to Claude Code or Codex.

## Opt in for one launch

1. [Connect the local observer](CONNECT.md) for this project. Run Garden Office and your CLI as the same user on the same machine.
2. Use a fresh, dedicated pane in your default tmux server. Start in the project directory, using the pane's original Bash or Zsh shell. **The command replaces that shell. Quitting the CLI normally closes this pane.** Choose one command.

   ```sh
   exec env GARDEN_RETURN=tmux:$$ claude
   ```

   ```sh
   exec env GARDEN_RETURN=tmux:$$ codex
   ```

3. Leave the tmux session attached to one client. After the observer receives a parent session event, open the agent's details in Garden Office and choose **Select tmux pane**. The terminal can be showing a different window when you click.

The opt-in lasts for this launch only. Launch the CLI normally next time to omit the binding. No tmux configuration changes are needed.

## If the button is unavailable

Return manually in the original terminal or host app. For a subagent, use the parent conversation. Garden Office cannot reopen a closed conversation or bring an OS window to the foreground.

The integration targets recent tmux versions on macOS or Linux with the default socket under `/tmp`. Garden looks for the client in `/usr/bin`, `/opt/homebrew/bin` and `/usr/local/bin`. Native Windows, custom sockets, shared or detached sessions, windows linked across sessions, and launches that strip the opt-in environment are unsupported. After a pane closes, a new pane with the same display number won't match. If a check fails or the destination changes, use the original terminal.

## What Garden Office checks

The hook creates a fingerprint from the tmux server process number, pane identifier, and the original shell's process number. The shell expands `$$` before `exec` replaces it. This lets the app match the pane's first process without checking the command it runs. Only the fingerprint is added to the private project event log. It expires with that event or disappears when you clear local history.

When a binding exists, the viewer can ask the server which opaque project sessions are available. The local server queries numeric tmux metadata and repeats the check on click, including whether the tmux server existed at the time of the event. Selection uses the fresh numeric pane and window identifiers. The server never reads terminal text, forwards keystrokes, or starts a new tmux server. It accepts no link, socket, executable, or command from the browser. Selection changes the active view in tmux, so normal tmux focus hooks can run.

The [tmux manual](https://man.openbsd.org/tmux.1) describes pane identifiers, format fields, and the selection operations. The [tmux environment implementation](https://github.com/tmux/tmux/blob/master/environ.c) defines the server process field used for matching.
