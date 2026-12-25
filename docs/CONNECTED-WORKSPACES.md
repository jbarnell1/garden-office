# A release at your desk

[Open the fictional release](https://jbarnell1.github.io/garden-office/#release). The booking fix looks healthy on staging. Two conflicts reached production. Should the team release?

![A booking release with links to Jira, GitHub, Argo CD and Grafana beside the office](screenshots/connected-workspaces.png)

1. Open **Jira** to read the acceptance check. Expand **What to check next**, then choose **Set aside** (the minimize icon on small screens).
2. Open the **GitHub** diff. Compare the interval boundaries with the ticket. Set the page aside.
3. Check the **Argo CD** environment before comparing the revision with **Grafana**. The graph covers six hours of production traffic. It cannot establish that the patch on staging has failed.
4. Type a draft. Select the layers button beside the agent and return to Jira. The detail stays open. Escape returns to the draft.

The example uses four local documents and invented data. No account or connection is required after the demo loads. You can also ask for **release** after **Allow once** in [Practice chat](https://jbarnell1.github.io/garden-office/#conversation).

## In a real conversation

Try asking Maya, “Check the ticket, PR, deployment and error trend. Which environment is running the patch? Cite what you can verify and tell me what's missing.” Your provider must already have access to the sources. The office has no independent account for these tools.

Select a reply link to check the host and complete address. A recognizable path can suggest a platform even on an unfamiliar site. It cannot establish trust. Only reviewed site rules set environment badges or add sign-in options. A production badge identifies the configured site. Check the actual app, cluster, dashboard variables, time range and account before acting. One site can contain several environments.

| Evidence | Recognized reference | What to check |
| --- | --- | --- |
| Jira | `/browse/SEAT-42` or a configured project key | Issue identity and acceptance criteria |
| GitHub | `/canopy/bookings/pull/18/files` or a configured `canopy/bookings#18` | Latest head and account. Only **Check PR** verifies a checkout |
| Argo CD | `/applications/bookings` or `/applications/namespace/bookings` | Revision, health and destination |
| Grafana | `/d/uid/slug` or `/d-solo/uid/slug` | Dashboard variables and [time parameters](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/manage-dashboard-links/) stay in the original link |

Published Claude artifacts, ChatGPT canvases and shared chats are recognized by their exact address. [Notes and pages in the project folder](GUIDE.md#read-a-page-or-note-from-the-project) open in the same kind of window.

The desktop app keeps up to four pages per active office, including the one on screen. Set a page aside to mute it and keep it running. The layers button appears only when needed. Pages from the current conversation come first. Other pages identify their original desk. Select the same link at the same desk to resume it. Close a page with **×** or Escape to free a place. Save work on the site before closing, reloading the office or switching projects. Pages do not survive those transitions.

Real web links in the browser edition open in a separate tab. In the desktop app, use the arrow to open the original link in the default browser if authentication requires another origin, the site requires a pop-up or the page looks incomplete. The browser determines which profile opens.

## What Maya knows

For a user-submitted **Planning with Maya** message about a release or a supported service, Garden Office checks relevant command names on the local PATH without running them. For a supported Codex conversation it also requests a bounded list of advertised tools using [Codex app-server](https://developers.openai.com/codex/app-server/). Only matching CLI and platform names enter the planning hint. Missing metadata is inconclusive. Claude Code and Copilot retain their existing restrictions and receive only local command hints. Skip planning instructions to omit this step.

The provider must verify access and results itself. Opening a website gives no agent permission to read it. No site cookies, page text, approval, deployment or command output moves from a workspace into a conversation automatically.

See [private deployment and managed Mac tests](ELECTRON-BUILD.md) and the [technical boundary](ARCHITECTURE.md#verified-browser-destinations).
