# Optional Claude Code usage details

The 3D office can show how much context a Claude Code conversation has left and how much of the account’s shared five-hour limit has been used. Each figure appears only when Claude Code supplies it. The shared percentage can appear on multiple workers. Never add those percentages together.

This feature is off by default. It works with an existing [Claude Code status line](https://code.claude.com/docs/en/statusline) and [local activity hooks](CONNECT.md). It makes no model or network requests. Garden Office leaves the status line, permissions and host settings under your control.

## Use the JSON your renderer already reads

In your own status-line script, pass a **copy** of the input to `observer/usage.mjs` before rendering as usual. Keep the renderer’s existing output. The helper is silent, so using it as the sole status-line command would leave your line blank.

For example, if your Bash renderer already has `input=$(cat)`, add the following immediately after that line. Replace both absolute paths. Use the same project root as your local observer.

```sh
printf '%s' "$input" | node "/Users/me/garden-office/observer/usage.mjs" --enable --project "/Users/me/work/garden" || :
```

If your PowerShell renderer already reads the JSON into a string called `$statusJson`, the equivalent call is

```powershell
$statusJson | node "C:\Tools\garden-office\observer\usage.mjs" --enable --project "C:\Work\garden"
```

Read stdin only once. Keep the full JSON out of logs, shell tracing and command-line arguments. The script passes it through stdin. If you use a different renderer or have no status line, you can skip this step and keep using the rest of Garden Office.

- Run the script as the same local user as the office, with the same private `GARDEN_OFFICE_HOME` if set.
- Use a separate explicit project root for each approved worktree. The helper checks the reported `cwd` against that root after resolving symlinks. Subdirectories count.
- After Claude reports fresh activity and usage, inspect the worker in **Local sessions**. The office matches the project, Claude Code host and parent session. A seat, name or subagent alone cannot receive a reading.
- A missing figure can be normal. [Claude Code’s status-line data](https://code.claude.com/docs/en/statusline) can have a null context percentage early in a session. Rate limits depend on the account and which windows the host reports. For the independent Codex account window, see [Codex Desktop](CODEX.md).

## What is kept

The helper reads at most 128 KiB of UTF-8 JSON per invocation. It accepts `context_window.remaining_percentage` and `rate_limits.five_hour.used_percentage` between 0 and 100. A valid upcoming `resets_at` from that five-hour window is converted from Unix seconds to milliseconds. The renderer sees an account reset time only while it is still in the future.

The cache under `~/.garden-office/usage/` stores a timestamp and opaque project and session fingerprints in its directory and file names, plus the validated numbers. It keeps the latest sample per session for up to 50 sessions per project. The raw status payload, prompt, credentials, transcript path, email, actual directory and raw session ID are never saved. Usage stays separate from the activity log and the journal.

Samples expire after five minutes and are pruned on subsequent reads or writes. A closed viewer runs no cleanup service. Ending a session hides its figures. A fresh sample with no eligible fields removes the prior reading.

## Disconnect

Remove the added invocation from your renderer. To remove just the stored readings immediately, run this from the Garden Office directory for each affected checkout.

```sh
node observer/usage.mjs --clear --project "/Users/me/work/garden"
```

The [full project clear](CONNECT.md#disconnect-and-clear) also removes these readings. Neither operation changes the host’s status line.
