# Keep Iris checking releases while the office is closed

Iris can check the latest stable GitHub release for one tool on an approved, awake machine. Your office reads a signed file from that machine. It can show a finding, keep your read state and prepare a question for review. It cannot tell the worker to run a command, open a project or send a message.

The worker needs Node.js 20 or newer, the Garden Office source and outbound HTTPS to `api.github.com`. It opens no listener and uses no account token. Keep your project checkout, provider credentials and company tokens off the worker. The worker script uses Node's built-in modules and the application source. It needs no package installation.

## Create one assignment

Use an account with private local storage and an accurate clock. Run the commands from the Garden Office directory. These examples use a Unix shell. For Windows, substitute absolute local paths and restrict the private directory to the worker account.

Choose two separate locations. The worker creates the private directory itself. The handoff directory must already exist. Use physical paths without symlinks, and keep the private directory outside any synced tree.

```sh
mkdir -m 700 "$HOME/iris-handoff"
node scripts/iris-worker.mjs init --state "$HOME/iris-private" --out "$HOME/iris-handoff/status.json" --source codex --interval 6 --budget 4 --quiet true --keep 5 --topics false --hours 72
```

This creates a fresh Ed25519 key and publishes the first signed status without contacting GitHub. **Record the 24-character fingerprint from the trusted worker console.** Keep the private directory, including `worker.json`, on that machine. Anyone with the private key could sign a report as this worker.

| Option | Accepted values and effect |
| --- | --- |
| `--source` | `claude` for Claude Code, `codex` for Codex or `copilot` for Copilot CLI |
| `--interval` | 1, 6, 12 or 24 hours between attempts |
| `--budget` | 1 through 12 attempts per day, including failed reads |
| `--quiet` | `true` suspends automatic checks from 10 p.m. to 8 a.m. Use `false` for overnight coverage |
| `--keep` | Retain the latest 1, 5 or 10 distinct findings |
| `--topics` | `true` matches a small set of subjects locally. Only topic identifiers are retained. `false` keeps release metadata alone |
| `--hours` | 1 through 168 hours from initialization. The assignment cannot renew itself |

The daily cap resets at midnight in the worker's time zone. Quiet hours use the same clock. A check makes one anonymous request. Releases published between checks can be missed. A missed interval leads to one check on wake.

## Run and restart

For continuous coverage, run the following command in the foreground or under your approved process supervisor.

```sh
node scripts/iris-worker.mjs run --state "$HOME/iris-private"
```

The worker checks whether a read is due and publishes a heartbeat about once a minute. Restart the same command with the same state after a reboot. To perform one scheduling pass and exit, use the following command instead.

```sh
node scripts/iris-worker.mjs start --state "$HOME/iris-private"
```

Both forms honor the same schedule and daily cap. Use one runner. Restarting preserves the last attempt, budget, findings and report sequence. An interrupted request keeps its debit. A file update can skip a sequence number if publication failed.

## Pair and refresh

1. Transfer **only `status.json`** through an approved channel. Garden Office supplies no file transfer service. The signature covers the contents, which remain readable by anyone with the file.
2. In a trusted local project, open **Motion and display → Resident desk · Iris → Connect a release worker**. Each project has one assignment. Retiring an existing local watch removes its saved findings.
3. Select the status file, review its source and limits, and type the fingerprint from the trusted console. Select **Verify and connect**. The server verifies the file before accepting the link. The office leaves scheduling to the worker.
4. Use **Refresh from worker → Verify and refresh** with a newer file. Where offered, **Follow a synced file** checks the selected local file once a minute while the office is open. Your approved transfer mechanism must keep that file current.

A snapshot describes the worker at its signed reporting time. After five minutes without a fresh report the office marks it stale. Check the worker, its clock and the file transfer separately. A recent heartbeat can still report a failed GitHub check. The office rejects altered data, another signing key and older reports. Refreshing preserves local read and follow-up flags for retained releases. Conversations remain on the office machine.

## Stop or replace the worker

Run this command on the worker while the assignment is still valid.

```sh
node scripts/iris-worker.mjs stop --state "$HOME/iris-private"
```

The worker publishes a signed stopped report and drops its stored signing key. Refresh the office with that file to see the stopped status. After automatic expiry, the office uses the signed deadline to show expiry even if the worker is offline. The worker drops its stored key when it next observes expiry.

**Disconnect worker** removes the local link and saved findings. Stop the worker separately. If you lose control of the worker or its key, disconnect it from the office and revoke its machine access through your administrator.

To change scope or renew coverage, stop the old assignment and initialize a new one with a fresh state directory and unused output filename. Pair its new fingerprint. If the output file is damaged, move it aside after checking its identity and rerun the same command. A stopped worker can republish its final report without a key. Never restore old state to reset a sequence or budget.

## Offline checks

```sh
node --test test/bulletin.test.mjs test/iris-worker.test.mjs test/resident-api.test.mjs
```

These tests use temporary local state, generated keys, a simulated GitHub feed and a separate office. They exercise delayed and failed reads, restart, concurrent stop, tampering, expiry, replay and recovery. They do not provision a VM or test your file transfer service.
