<div align="center">

<img src="public/mark.svg" width="104" height="104" alt="Garden Office sprout">

# Garden Office

**Watch Claude Code and Codex work together in a little office on the coast.**

[![CI](https://github.com/jbarnell1/garden-office/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jbarnell1/garden-office/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/jbarnell1/garden-office)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/jbarnell1/garden-office)](https://github.com/jbarnell1/garden-office/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/jbarnell1/garden-office)](https://github.com/jbarnell1/garden-office/commits/main)

**[Explore the office](https://jbarnell1.github.io/garden-office/)** &nbsp; · &nbsp; **[Visit the campus](https://jbarnell1.github.io/garden-office/#campus)** &nbsp; · &nbsp; [Morning demo](https://jbarnell1.github.io/garden-office/#morning) &nbsp; · &nbsp; [Run it locally](#quick-start)

<a href="https://jbarnell1.github.io/garden-office/"><img src="docs/screenshots/hero.webp" alt="Four workers in the 3D garden studio overlooking Cascadia, with a desk visit in progress" width="960"></a>

<sub>The 3D preview runs in your browser. All screenshots and the live demo use the fictional Canopy team.</sub>

</div>

## What it is

You leave two terminal tabs working while you get coffee. When you come back, a reviewer has finished, a developer needs permission, and the lead is still working. Garden Office lets you see all three at a glance.

Run it locally alongside Claude Code, Codex or the Copilot preview. Optional hooks report activity such as reading, editing or waiting for input. You keep working in the original apps, with the permissions you already chose. The office makes no model calls.

## Inside the 3D office

- **Find the person who needs you.** Pick an amber window or press **N** to fly to the next waiting desk. Press **?** for more shortcuts. The profile shows the host, model when available and recent activity. Choose **Edit character** to personalize a worker’s name, role and knitwear.
- **[Take a portrait](https://jbarnell1.github.io/garden-office/#portrait).** Select a character’s picture to give them a coffee or a sleepy cat. The image leaves out names and project details.
- **Follow a handoff.** A second line under a name briefly shows who’s helping and on which floor. [Visit a helper](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/GUIDE.md) from the lead’s profile or read their short history after they leave.
- **Catch up across floors.** [Try a morning return](https://jbarnell1.github.io/garden-office/#morning). Visit the worker with an open approval or follow a short standup, one change at a time.
- **Find a desk.** Press **Ctrl+K** (**⌘K** on Mac) and search by worker, ticket or local chat label. Use the arrow keys to preview matches. Choose **Building → Worktrees** to light up everyone sharing a checkout across floors.
- **Compare local changes.** Open **Changes** on a profile to check Git status and see how many tracked paths overlap with another connected checkout. Filenames stay out of the viewer.
- **Check a pull request.** Choose **Changes → GitHub** at a desk to compare a PR with the checked-out commit. Read CI results and the review decision separately. Follow one verified PR for up to 30 minutes while the office is visible. Try Theo’s passing checks and Finn’s pending check in the [morning demo](https://jbarnell1.github.io/garden-office/#morning).
- **Watch Claude Code without hooks.** Select **Connect a host → Claude Code → Watch here** to see active sessions in the selected checkout. Add [optional hooks](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CONNECT.md) for tool activity and history.
- **Try Copilot.** The [local hook preview](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CONNECT.md) supports Copilot CLI and compatible versions of VS Code’s Copilot target. Verify delivery in your own checkout. Find June by searching for Copilot in the morning demo.
- **Return to Codex.** The optional [Codex Desktop reader](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CODEX.md) matches recent chats to desks. Search by worker, ticket or local label to reopen the original conversation. Tap a heart to label a chat locally. In the [desktop app](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/DESKTOP.md), choose **File → Codex reader** for one visit. **Connect a host** shows which hooks need review for each checkout.
- **Plan the team.** Choose 1–50 desks or get suggestions from local Git history and recent activity. Preview each floor in miniature, name the rooms and reserve a review desk.
- **Furnish a studio.** Open **Layout → Furnishings** to try a record player by the window or pick a new blanket for Marmalade. [Visit a furnished office](https://jbarnell1.github.io/garden-office/#postcard=2.cascadia.Spring.rain.535.64.52.2.3.ipsgrt.1323). **Office postcards** share the floor shape, reserved desk roles, furnishings and scenery.
- **Walk the [project campus](https://jbarnell1.github.io/garden-office/#campus).** Choose a cedar pavilion in Cascadia, a sunlit SoCal courtyard or a shingled New England boathouse. On desktop, each recently opened project gets its own island.
- **Change the view.** Select the framed landscape to watch a [winter sunset](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/GUIDE.md) over Cascadia’s blue firs, try a sunny afternoon in SoCal or bring snow to New England. Visit the [turntable](https://jbarnell1.github.io/garden-office/#listen) on the back cabinet. Press power and choose an illustrated sleeve to hear [each coast’s original score](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/LISTEN.md). The local viewer remembers each project’s scenery, motion, quiet hours and standup time.

<p align="center">
  <img src="docs/screenshots/worktrees.webp" width="49%" alt="The windows for Worktree 1 glow green while Finn’s request stays amber upstairs">
  <img src="docs/screenshots/approval.webp" width="49%" alt="The camera at Finn’s desk on floor two, with a simulated Codex approval request">
</p>

## Quick start

**[Try your first visit](https://jbarnell1.github.io/garden-office/#firstday)** with no installation or account. Follow the amber request upstairs and check a fictional pull request in four steps. Use the menu beside **Garden Office** to explore freely, try a morning return or follow a review in the [seven-step walkthrough](https://jbarnell1.github.io/garden-office/#tour). The [illustrated demo](https://jbarnell1.github.io/garden-office/classic.html) works without WebGL 2.

**[Go behind the build](https://jbarnell1.github.io/garden-office/#inside)** to follow a real change through three fictional desks. Choose **Try it yourself** to compare overlapping worktrees. Open the story menu to see [how portraits stay private](https://jbarnell1.github.io/garden-office/#inside=portrait). You can also [rehearse a reviewed change offline](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/REHEARSAL.md).

[Follow Marmalade](https://jbarnell1.github.io/garden-office/#marmalade) from the sofa to her water bowl and up to the window perch. Tap the terracotta bowl for a snack, or choose **Reading break** to see her with Maya. Tap the leaf beside the zoom controls or press **Z** to fill the window with the garden. An amber button still lets you know if someone needs you. Press **Esc** to bring the controls back.

| [Rain garden](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.rain.535.64.52.2.3.ipsgrt) | [Sun terrace](https://jbarnell1.github.io/garden-office/#postcard=1.socal.Summer.clear.805.73.57.3.2.isgpr) | [Snow day](https://jbarnell1.github.io/garden-office/#postcard=1.atlantic.Winter.snow.960.55.50.1.3.psgr) |
| --- | --- | --- |
| [![Cascadia timber offices with a rooftop garden](public/card-cascadia.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.cascadia.Spring.rain.535.64.52.2.3.ipsgrt) | [![Terracotta roofs and arched windows in SoCal](public/card-socal.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.socal.Summer.clear.805.73.57.3.2.isgpr) | [![A snow-covered New England gable by the lighthouse](public/card-atlantic.webp)](https://jbarnell1.github.io/garden-office/#postcard=1.atlantic.Winter.snow.960.55.50.1.3.psgr) |

### Run the 3D preview

Use Node.js 20 or newer and a browser with WebGL 2. The browser edition has no dependencies to install.

```sh
git clone --branch prototype/atelier-3d https://github.com/jbarnell1/garden-office.git
cd garden-office
node server.mjs
```

Open the private address printed in your terminal. To try the guided workflow locally, run `npm run demo` instead.

For a native window, use Node.js 22.12 or newer and run `npm run desktop -- --project "/path/to/your/project"`. The [desktop launcher](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/DESKTOP.md) installs Electron in its own folder on first use. Run `npm run desktop:check` to test it with two temporary projects.

Keep the garden beside your editor with **View → Companion view** (**⌘⇧M** on Mac or **Ctrl+Shift+M** on Windows). Use **Check other offices** (**⌘⇧L** or **Ctrl+Shift+L**) to find a waiting project. Press **Enter** to visit it. Pinning and native alerts are optional.

[Build the Mac app](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/MAC.md) or a [portable Windows copy](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/WINDOWS.md) locally. Try [Open Project from VS Code](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/VSCODE.md) with a packaged desktop app.

### Watch your own project

From the Garden Office checkout, point the viewer at a project on the same computer.

```sh
node server.mjs --project "/path/to/your/project"
```

In the 3D studio, choose **Local sessions → Connect a host**. Claude Code users can start with **Watch here**. In the classic office, choose **Connect sessions**. Follow the [connection guide](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CONNECT.md) to review the hooks and merge them into your project settings. Start a new session in your usual app to check delivery. Each coworker runs their own copy.

If a desk stays empty, [check local connections](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/DOCTOR.md). The optional command compares project settings with the expected hooks across linked checkouts and leaves your settings alone.

### Classic office

A default clone of this branch opens the illustrated office. It includes six example characters, a team planner, standups and local session monitoring. The [3D preview](https://github.com/jbarnell1/garden-office/tree/prototype/atelier-3d) also includes this view under **Classic office**.

<details>
<summary>See the illustrated office and run it locally</summary>

![Canopy’s illustrated garden studio at golden hour](docs/screenshots/classic.webp)

```sh
git clone https://github.com/jbarnell1/garden-office.git garden-office-classic
cd garden-office-classic
node server.mjs
```

</details>

## What stays on your computer

The public demo has no connection to your machine’s sessions. Its tour uses simulated events in the current tab.

The local viewer listens on `127.0.0.1` at a private address. It reads up to 600 signals from the last 12 hours. The observer keeps activity labels and opaque identifiers. It discards prompts, replies, commands, tool inputs, results and transcript paths. Only the original host can approve a request. Ticket keys, Claude usage readings and chimes are optional. Checking a PR contacts GitHub.com through your signed-in GitHub CLI. Choosing **Follow** also checks it about once a minute while the window is visible for up to 30 minutes. The Codex reader is off by default. Its optional shared limit check can contact OpenAI through Codex. The 3D planner can optionally remember daily activity categories and peak overlap for 14 days.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Classic guide](docs/GUIDE.md) | The illustrated office on this branch |
| [Office tour](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/GUIDE.md) | Controls, lighting, standups and team planning in the 3D preview |
| [Plan ahead](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/PLAN-AHEAD.md) | Working draft for return standups, character details and host integrations |
| [An office that maintains itself](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/SELF-REVIEW.md) | A proposed pilot for research, human review and a replay of the project’s own improvements |
| [Connecting a project](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CONNECT.md) | Hook setup, compatibility, retention and removal |
| [Worktrees](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/WORKTREES.md) | Check local edits across checkouts and find desks with shared work |
| [3D terminal shortcuts](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/RETURN.md) | Returning to a Windows Terminal window or tmux pane |
| [3D desk notes](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/STATUS.md) | Board seats, shared notes, reported checks and handoffs |
| [Codex Desktop](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/CODEX.md) | Recent chats, hook checks by worktree, shared usage and desktop shortcuts |
| [Claude Code usage](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/USAGE.md) | Optional context and shared five-hour limit readings |
| [Desktop app](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/DESKTOP.md) | Switch between projects and catch up on your return in the optional Electron shell |
| [Mac build](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/MAC.md) | Stage the app, check paths and build an unsigned local preview on Mac |
| [Windows build](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/WINDOWS.md) | Build and test a portable desktop folder on Windows |
| [Internal adoption](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/ADOPTION.md) | Import a reviewed snapshot and keep pull requests inside your organization |
| [Data flow](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/DATA-FLOW.md) | Review what is read, saved and sent for each connection |
| [VS Code](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/VSCODE.md) | Open a trusted local workspace folder in the desktop app |
| [Landscapes](https://github.com/jbarnell1/garden-office/blob/prototype/atelier-3d/docs/LANDSCAPES.md) | The coastal artwork, weather and lighting |

## Development

Run `node --test` with Node and Git available. The tests use temporary projects. The [Pages workflow](.github/workflows/pages.yml) builds the browser demo from the 3D preview branch. See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md).

## License

[MIT](LICENSE). See [art credits](docs/ART.md) for illustration, font and icon licenses. Garden Office is an independent project.
