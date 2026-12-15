# Garden Office

A local, illustrated office for **Claude Code** and **OpenAI Codex**. See who’s working, follow a subagent back to its parent and find sessions that may need you. Keep prompts and permissions in the apps where you already work.

![Screenshot of the Canopy example at golden hour](docs/garden-office.png)

## Take a tour

Use Node.js 20 or newer. The browser edition has no runtime packages to install.

```sh
git clone https://github.com/jbarnell1/garden-office.git
cd garden-office
node server.mjs
```

Open the private address printed in your terminal. A new checkout opens **Canopy**, a fictional project with six characters. The example needs no credentials or model calls. Stop the viewer with Ctrl+C. Use `--port 0` to request a free port if 4173 is busy.

1. Select **Elias** under **Needs you**. Try one of the example answers. The camera follows the selected worker. Press Escape to return.
2. Select **Theo** to see his handoff with Maya. Pan by dragging the floor and zoom with the wheel or the controls.
3. Open **Team planner**, change the number of seats to 10 and choose **Preview floors**. Use the floor switcher to visit the library loft. Proposed desks are empty until you inspect a seat.
4. Choose **Office**, then **Standup** for a guided text recap. You can schedule a reminder or automatic playback while the viewer is open.
5. Select the clock to try golden hour at 4:20 pm or blue hour at 5. Set a season, freeze the light or follow the local clock.

## Watch your own project

From the Garden Office checkout, specify a folder on your computer.

```sh
node server.mjs --project "/path/to/your/project"
```

Choose **Connect sessions** to review the proposed background hooks. Follow [the connection guide](docs/CONNECT.md) to merge them with existing settings, verify support, or remove them. The viewer does not modify those files. Use one instance per project or the [optional Electron desktop shell](docs/DESKTOP.md) to switch folders. Each coworker runs an independent copy.

| Feature | What to expect |
| --- | --- |
| Local viewer | Host, model when reported, session and child activity, possible requests, recent signals and character preferences. |
| Planning | Local Git analysis on demand. Auto or 1–50 proposed seats with reasons, custom names, rooms and optional copy-only voice suggestions. |
| Numbered seats | Set `GARDEN_SEAT` in a terminal before opening the host to keep a familiar face across sessions. No prompt injection. |
| Standups | A camera tour of the most recent observed states. The example includes fictional updates. No agents are called. |
| Art | Original illustrated 2.5D environments, two alternating floor designs, six desk positions per floor, pose changes, seasons and a coffee walk in the example. |

**Compatibility.** The hook adapters are experimental. The test suite invokes the generated commands with synthetic payloads. It does not sign in to your hosts. Client versions, trust settings and managed policies affect which events arrive. A waiting signal can be stale. Check the original app before acting. The local ID is a fingerprint, not a host resume command.

Garden Office never sends messages, accepts approvals, starts agents or takes control of a terminal. Return to the original tab to respond. GitHub and Teams rooms can reflect recognized tool categories. This release includes no independent service login, coworker presence or remote access.

## How the planner chooses a team

Open **Team planner** in a local project to inspect up to 120 recent non-merge commits in that directory. The planner counts categories of changed paths and how often each changes independently. It suggests a lead, a reviewer when supported by the history, and specialists for recurring independent work. Auto falls back to a generalist for sparse data. Refresh by reopening the planner.

These are estimates. Git history misses work outside version control and cannot establish that more workers will be faster. Nothing runs when you adjust the count. Saving a preview binds local character preferences to numbered seats. Role instructions are never sent automatically.

## Privacy and storage

- The viewer serves local assets on `127.0.0.1` under a random launch path. Keep the URL private. Do not publish the server through a tunnel.
- Hooks receive host event payloads locally. They retain only allowed activity fields. They do not save prompt text, terminal commands, transcript paths, tool inputs or results. The UI requests up to 600 recent events within a 12-hour window. Old files are pruned on subsequent reads or writes.
- Event data and studio preferences live in `~/.garden-office` by default. Set `GARDEN_OFFICE_HOME` consistently in both the viewer and the host to change it. **Settings → Clear local activity** clears that project’s observer logs. Character choices remain in the studios directory.
- [Connection and removal instructions](docs/CONNECT.md) cover setup and limitations. [Design notes](PLAN.md) describe the boundaries and future work.

## Development

Run `node --test` with Node and Git available. Tests use disposable projects. See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md). For macOS materials and a native project picker, see [Desktop](docs/DESKTOP.md).

## License and art

[MIT](LICENSE). See [art credits](docs/ART.md) for bundled font and icon licenses and [production notes](docs/PROMPTS.md) for the generated illustration prompts. This is an independent project.
