# Return to a running agent

Follow the amber request cue, choose a worker in **History** or select a character to open a profile. When a linked destination is available you can select it from either place. A subagent leads back to its parent.

Each button belongs to the terminal and launch observed when it appeared. If a terminal changes hands or a session finishes, the old button stops working. Use the original app when the office cannot confirm the destination.

## Windows Terminal

1. Open a dedicated Windows Terminal window running PowerShell. In the Garden Office checkout, review and run `.\observer\window.ps1` with that window in front.
2. In that shell, change to the [connected project](CONNECT.md) and launch Claude Code or Codex as usual. Keep one session in that window. The link is inherited by processes started from the shell until you close it or run `Remove-Item Env:GARDEN_RETURN`.
3. After a signal arrives, choose **Show terminal window** on the profile. Windows may decline the focus request. Switch to your terminal manually if so.

This optional shortcut requires a supported main terminal window and local PowerShell script execution. It selects the whole window and cannot distinguish tabs or panes inside it. Use one window per session. Garden stores an opaque fingerprint of the process number, start time and window handle. While a link exists, the viewer checks numeric metadata of local terminal processes and rechecks the window before requesting focus. It reads no terminal text and sends no keys. A still-open window can outlive the agent, so check the conversation before typing.

The shortcut needs a parent hook signal from the last five minutes. An older launch is fine while it continues reporting activity. After a quiet spell, switch manually until a fresh parent signal arrives. A helper event, model change or background listing cannot extend the shortcut.

## macOS and Linux with tmux

**Select tmux pane** switches to the window and pane where the agent is already running. Bring your terminal app to the front to continue there. Garden Office leaves typing, approvals, and permissions to Claude Code or Codex.

### Opt in for one launch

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

### Request a numbered desk at launch

If a ticket tool opens a dedicated tmux pane in the connected worktree, run this in the pane’s original Bash or Zsh shell. It requests [seat 3](CONNECT.md#optional-numbered-seats) and enables the return shortcut together. As above, this replaces the shell.

```sh
exec env GARDEN_SEAT=3 GARDEN_RETURN=tmux:$$ codex
```

Replace `codex` with `claude` for Claude Code. Choose a different free number from 1 through 50 for each simultaneous session. Manual pins take priority and a busy desk can cause reassignment. The seat number alone cannot identify a terminal. Verify the shortcut from each worker’s profile.

## If the button is unavailable

Return manually in the original terminal or host app. For a subagent, use the parent conversation. The tmux shortcut cannot reopen a closed conversation or bring an OS window to the foreground.

The integration targets recent tmux versions on macOS or Linux with the default socket under `/tmp`. Garden looks for the client in `/usr/bin`, `/opt/homebrew/bin` and `/usr/local/bin`. For tmux, native Windows, custom sockets, shared or detached sessions, windows linked across sessions, and launches that strip the opt-in environment are unsupported. After a pane closes, a new pane with the same display number won't match. If a check fails or the destination changes, use the original terminal.

## What Garden Office checks

The hook creates a fingerprint from the tmux server process number, pane identifier, and the original shell's process number. The shell expands `$$` before `exec` replaces it. This lets the app match the pane's first process without checking the command it runs. Only the fingerprint is added to the private project event log. It expires with that event or disappears when you clear local history.

The local server issues an opaque code for each available shortcut. It checks the code, the destination and the latest parent activity again on click. Codes stay in memory and expire when the viewer server exits. A new launch, different terminal or moved pane needs a new button.

- If multiple active sessions claim the same destination, the shortcut is unavailable. A later parent event without a binding revokes the shortcut. After an observed session end, a fresh `SessionStart` is required before that conversation can claim a terminal again.
- When tracking linked worktrees, a branch switch requires a fresh signal for the affected checkout. If a selected checkout goes missing, resolve it or disconnect it before using terminal shortcuts. The office needs to check for conflicting claims across every selected checkout.
- For tmux, the server checks whether the tmux server existed at the time of the event. Selection uses the freshly verified numeric session, window and pane identifiers. Garden Office never reads terminal text, forwards keystrokes or starts a new tmux server. It accepts no link, socket, executable or command from the browser. Selection changes the active view in tmux, so normal tmux focus hooks can run.

The [tmux manual](https://man.openbsd.org/tmux.1) describes pane identifiers, format fields, and the selection operations. The [tmux environment implementation](https://github.com/tmux/tmux/blob/master/environ.c) defines the server process field used for matching.
