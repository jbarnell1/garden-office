# Garden Office · Local edition

**Implementation notes for v0.1**

See [Plan ahead](PLAN-AHEAD.md) for proposed changes to the 3D office, return standups and host integrations.

The office renders work that people already run in Claude Code and Codex. Each collaborator clones the same application and keeps an independent office. The first release has no workplace accounts, network discovery, shared relay or remote control.

## Boundaries

1. The host controls prompts, models, credentials, memory, instructions, permissions, execution and approvals. Background hook commands return no text, decisions or prompt context. A lost viewer cannot adjudicate an action.
2. An observer reduces events to a local allowlist before any storage. The window receives a category, time, opaque session and agent references, an optional model and an optional seat number. No terminal or raw host history is required.
3. Observed sessions, fictional activity and proposed seats have separate states in the UI. A proposed role has an empty workstation. Applying a plan saves only local character assignments.
4. Each workspace has an independent identity and preferences. A numbered seat can keep its look, display name and home room across sessions. The role planner offers one optional sentence to copy. It has no path to send it to a model.
5. The local HTTP viewer binds to the loopback address with a fresh launch path. The optional Electron process provides a native folder picker and Mac materials. Project data stays off the public repository.

## Layers

| Layer | Responsibility |
| --- | --- |
| Observation | Read opt-in background events. Degrade to a quiet room when no feed is available. |
| Interpretation | Keep latest state, freshness, subagent links, local standup and an activity history. Distinguish observed signals from inferred results. |
| Planning | Count categories of changed paths in local Git history. Estimate distinct work streams and explain roles for Auto or an exact size. |
| Identity | Preserve appearance per session or named terminal seat. Randomize on request. Keep labels, voice and agent instructions separate. |
| Presentation | Compose authored room plates, empty or occupied stations, character pose sheets, labels, seasonal effects and daylight. |

## Quality gates

- Run the Node test suite. Cover real subprocesses with synthetic events, narrow data storage, simultaneous writers, expired logs, local endpoint checks and floor capacity.
- Exercise the complete browser story on desktop and narrow screens. Check a permission signal, dismissal through the original host, profile persistence, focus and return, early and late lighting, two floors, clear and reconnect.
- Before claiming compatibility for a specific host build, compare a disposable project with and without the hooks. Check an existing hook, a normal turn, a rejected request, an interruption, a child starting and stopping, and removal. Record any missing signals. See [the connection guide](docs/CONNECT.md).
- Test the optional native shell on macOS, including Reduce Transparency, clipboard, project switching and a light and dark wallpaper.

## Future work

A shared view of another person's building would be a separate opt-in feature. Keep the renderer independent of event transport. A future shared feed should contain explicitly chosen high-level presence only. It should never carry raw host events, terminal access, local paths, approval controls or private history.

Other candidates include verified routes back to existing host tabs, more authored walk cycles, richer per-floor architecture, and a free-form room editor. All need the same tests for continuity of the host's work.

## Design references

[Anthropic's study](https://www.anthropic.com/institute/scaling-agents) inspired a practical question about which parts of a job can run independently. Garden Office makes no speedup promises. [Agents Office](https://github.com/ajsahni/agents-office) and [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) inspired the spatial view and activity cues. The implementation and art in this repository were created separately.
