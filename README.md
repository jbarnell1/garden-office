# Garden Office

A local, illustrated office for **Claude Code** and **OpenAI Codex**. See who’s working, follow a subagent back to its parent and find sessions that may need you. Keep prompts and permissions in the apps where you already work.

**Atelier 3D prototype** · This branch opens a real-time office with a garden studio and a planning loft. The [main branch](https://github.com/jbarnell1/garden-office) keeps the illustrated release.

![Maya and Theo reviewing a plan on a winter morning](docs/atelier-preview.png)

## Take a tour

Use Node.js 20 or newer. The browser edition has no runtime packages to install.

```sh
git clone --branch prototype/atelier-3d https://github.com/jbarnell1/garden-office.git
cd garden-office
node server.mjs
```

Open the private address printed in your terminal. The example opens **Canopy**, a fictional project with Maya, Theo, Iris and Ben. The studio needs WebGL 2. Use the **Classic office** link if your browser cannot render 3D. The example needs no credentials or model calls. Stop the viewer with Ctrl+C. Use `--port 0` to request a free port if 4173 is busy.

1. Choose **Peer review** and turn on **Follow the scene** using the focus icon next to the zoom controls. The camera moves closer as the pair meet, then pulls back. Click a name tag to stay with one person instead.
2. Drag to orbit, Shift-drag to pan, scroll or pinch to zoom, and press Escape to reset. With the canvas focused, use the arrow keys and + or −.
3. Play **Desk visit** or **Coffee break**. Pause, scrub the timeline, skip to the next part or compare motions at half speed.
4. Open **Layout** to resize the floor, shift Maya’s desk, or remove the central planter or glass study. Applying changes recalculates routes and restarts the scene. Each floor keeps its own settings.
5. Select the clock to change the light and the scenery outside. Auto follows the local calendar in the northern hemisphere. Try **Sunset** upstairs for the lake reflection. The distant mountain panorama uses layered terrain profiles, a seasonal tree line, moving water and a small sailboat. The motion menu controls weather particles, name tags, looping and camera easing.
6. Click the arrow beside **Garden studio** to visit Iris and Ben’s **Planning loft**. Try **Design huddle** at the pinboard and **Model review** at the table. Click the floor number for a directory.

![Spring sunset in the planning loft](docs/planning-loft.png)

## Classic office

Use the link at the top right for all six example characters, planning, multiple floors, standups and connection settings.

![Classic Canopy office at golden hour](docs/garden-office.png)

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

Open **Classic office** and choose **Connect sessions** to review the proposed background hooks. Follow [the connection guide](docs/CONNECT.md) to merge them with existing settings, verify support, or remove them. The viewer does not modify those files. Use one instance per project or the [optional Electron desktop shell](docs/DESKTOP.md) to switch folders. Each coworker runs an independent copy.

In **Local sessions**, the first two floors accommodate four observed sessions. Extra pairs get additional floors, alternating the garden and loft designs. Each floor has two desks. Use the floor directory to find people and waiting signals. Use desk selectors to reassign sessions. The four character designs repeat across floors. The viewer displays host activity and model names when available. **Illustrate parent link** appears only when the selected sessions have a reported parent–child relationship. It plays a staged visit. The viewer has no transcript or knowledge of the conversation. **Return to live view** restores current activity.

### How the studio uses local events

- An opt-in hook reads a host event locally. The observer checks the working directory against the selected project and saves a timestamp, activity category, host, hashed identifiers and any recognized model or seat. A child also carries a link to its parent.
- The 3D viewer polls the loopback server every 2.4 seconds while visible. Its roster includes one record per distinct session or subagent in the latest 600 events from the past 12 hours. Even idle and finished records can occupy desks. A floor you are viewing stays open when old records expire.
- Two floors are always available. Records five and seven open floors three and four. Floor dimensions, furnishings and walking paths adapt to the chosen settings within two authored room designs. The Git planner in the classic office is independent of this count.
- **Recent signals** shows up to 12 events for the two selected desks, newest first. Times are local. A host event for an edit appears as **Editing**. A generic shell call appears as **Working**. During an illustrated visit, the list shows the snapshot at the start of playback. Return to the feed to see newer events.
- A handoff is an illustration of a reported relationship. The viewer does not receive the conversation or infer what participants said. Read and answer requests in the original host.

The following features are in the classic office.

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
- 3D layout, light and playback preferences use browser local storage per project and origin. A new port or private desktop session starts with defaults.
- Event data and classic studio preferences live in `~/.garden-office` by default. Set `GARDEN_OFFICE_HOME` consistently in both the viewer and the host to change it. **Settings → Clear local activity** clears that project’s observer logs. Character choices remain in the studios directory.
- [Connection and removal instructions](docs/CONNECT.md) cover setup and limitations. [Design notes](PLAN.md) describe the boundaries and future work.

## Development

Run `node --test` with Node and Git available. Tests use disposable projects. See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md). For macOS materials and a native project picker, see [Desktop](docs/DESKTOP.md).

The studio renders locally using [Three.js](docs/THREE-LICENSE.txt). To reproduce the checked-in browser modules from the repository root, run the following optional build steps.

```sh
npm install --no-save --package-lock=false --ignore-scripts three@0.180.0 esbuild@0.25.10
node scripts/vendor-three.mjs
```

The floor plan and walking paths live in [blocking.js](public/blocking.js). [scene.js](public/scene.js) handles lighting, camera and playback. The room, furnishings, plants and articulated characters are built from geometry in the repository. The 3D tests cover all 20,384 layout and scene combinations for route clearance against static obstacles.

## License and art

[MIT](LICENSE). See [art credits](docs/ART.md) for bundled font and icon licenses and [production notes](docs/PROMPTS.md) for the generated illustration prompts. This is an independent project.
