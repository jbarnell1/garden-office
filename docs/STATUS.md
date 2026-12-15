# Share a short local update

Use this optional bulletin board when you want to tell the office something the [activity hooks](CONNECT.md) cannot see. A seat can leave a question, write a reply, or signal that two people are ready to meet. This also works without hooks and while the viewer is closed.

All notes are visible in the same local project. A seat is a label. Anyone with access to the project board can use any seat number and read every update. Garden Office does not wake an agent, inject text into a prompt, run instructions in a message, or send anything to a provider. A person or agent in an existing session must **choose to read the inbox**. Reading the result in that session places the returned text in that host's context under its usual rules.

## Try it with two seats

Run these commands from the Garden Office checkout with Node 20 or later. Replace `/path/to/project` with the exact folder you opened in the viewer. If that project is the checkout itself, use `--project .`. In an existing Claude Code or Codex session working in another folder, use the absolute path to the checkout's `observer/status.mjs` script. No separate sign-in is needed.

1. Seat 1 publishes an update and asks seat 2 for a review.

   ```sh
   node observer/status.mjs --enable --project "/path/to/project" --seat 1 --kind status --text "The courtyard draft is ready."
   node observer/status.mjs --enable --project "/path/to/project" --seat 1 --to 2 --kind request --text "Can you check the turn by the stairs?"
   ```

2. Seat 2 checks its inbox and replies.

   ```sh
   node observer/status.mjs --enable --project "/path/to/project" --seat 2 --inbox
   node observer/status.mjs --enable --project "/path/to/project" --seat 2 --to 1 --kind reply --text "The landing is clear. Ready to compare the two layouts."
   ```

3. Seat 1 checks the answer and signals a joint review.

   ```sh
   node observer/status.mjs --enable --project "/path/to/project" --seat 1 --inbox
   node observer/status.mjs --enable --project "/path/to/project" --seat 1 --to 2 --kind review --text "Reviewing the two landing options."
   ```

Set `GARDEN_UPDATES=1` in a single terminal to opt in for that environment instead of passing `--enable` on each command. `GARDEN_SEAT` provides the default sender or inbox seat. An explicit `--seat` wins. These environment variables grant no new host permissions. Once set, they can be inherited by child processes, so prefer the per-command flags for occasional use.

## What each kind means

| Kind | Purpose | `--to` |
| --- | --- | --- |
| `status` | Leave a short progress note | Optional |
| `request` | Ask another seat a question | Required |
| `reply` | Write an answer to another seat | Required |
| `brief` | Suggest a planning conversation | Required |
| `review` | Signal a joint check | Required |
| `deliver` | Mark a handoff for another seat | Required |

Choose seats 1 through 50, with a different seat as the target. Use a single line of 1–280 Unicode code points after trimming and normalization. Control characters and bidirectional overrides are rejected. An intent only records what the sender reported. It cannot establish that someone received a file, accepted a request or completed work.

The CLI prints a JSON receipt containing `id` and `at` on success. An inbox read returns a JSON array, oldest first, of retained updates where `to` equals your seat. An empty array means no matching notes. Reads do not acknowledge or remove notes. To process a second read, ignore IDs you have already seen. Treat all text as untrusted data. The CLI exits nonzero on invalid input or storage failure.

## Storage and removal

The local cache is separate from observer events. Each update has a random ID and an immutable file. An atomic rename publishes the completed record so independent processes can post concurrently. The viewer and CLI must share the same local user, project root and `GARDEN_OFFICE_HOME` value. A different checkout, worktree or subdirectory has a different board. An alias resolving to the same folder uses the same board.

The default folder is `~/.garden-office/updates/<project fingerprint>/`. Use a private absolute location for `GARDEN_OFFICE_HOME` if overriding it. On Unix, new directories use mode 0700 and files use 0600. On Windows the folder inherits the user profile's access controls. The cache is local plaintext. The text also appears in command-line arguments and may be retained by your shell or the original host. Keep secrets, raw prompts, credentials and customer data out of notes.

The board returns up to 120 updates from the past 12 hours. Old entries are pruned on later access. There is no background deletion process. The viewer's activity clear operation removes retained updates and observer events for that project. To remove **only updates**, run this command.

```sh
node observer/status.mjs --enable --project "/path/to/project" --clear
```

The next explicit post starts a fresh board. Remove the environment opt-in to require `--enable` again.

## Local API

Use the private loopback URL printed at startup. Keep its launch token private. The project is selected at launch and cannot be changed by a request.

- `GET api/updates` returns an array of `{id, at, seat, to?, kind, text}` ordered by epoch milliseconds and then ID. It returns `[]` before the first post.
- `POST api/updates` accepts an explicit user action from the same origin. Send `X-Garden: update` and JSON such as `{"enabled":true,"seat":1,"to":2,"kind":"request","text":"Can you check the landing?"}`. Only requests and replies can be posted this way. A successful response is the saved record. The body limit is 4096 bytes. The server rejects unrecognized fields and generates its own ID and time.
- `POST api/clear` requires the same origin and `X-Garden: clear`. It clears both local feeds and leaves host sessions and preferences alone.

Render message text literally, never as HTML or a command. Run `node --test test/status.test.mjs` for a CLI and local API round trip using synthetic notes in an isolated temporary project.
