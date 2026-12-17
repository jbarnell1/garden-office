# A small office that grows with the work

[Try three examples](https://jbarnell1.github.io/garden-office/#crew) · [Visit campus](https://jbarnell1.github.io/garden-office/#campus) · [Run the office locally](../README.md#quick-start)

## A project has responsibilities, even when the desks are empty

Intake means someone owns the request. The same person can consider the architecture, make a change, test it and write the docs. A second set of eyes is a separate job. A spare desk costs no provider usage.

Press **P → Who should take this?** Try a goal or a sample. Expand **Behind this office** for the project signals. **Layout → Suggest team** estimates physical capacity from local history and optional activity counts. It can reserve room for frequently independent work. It never starts a conversation.

| Goal | Who works | How to begin |
| --- | --- | --- |
| Correct the button label and test it | One owner | Open the ordinary conversation with the draft, edit and send |
| Change the API and request independent review | Owner and reviewer | Review the proposed team and approve |
| In parallel, audit keyboard navigation, investigate the API and check the docs | Working lead, two specialists and a reviewer | Confirm scopes and folders, then check the combined evidence |

The [local suggestion](../public/work-shape.js) uses conservative English cues. It looks for two or three separate actions and an explicit parallel request. Steps that depend on earlier results stay together. It can misunderstand negation, unnamed scopes or other languages. Use the size selector to override it. The planner uses recurring specialties to fill extra roles when available. Exact sizes range from one to twelve including the lead. A team requires separate consent. A direct chat message never dispatches another agent.

## One question on the planning board

In an opened Git project, choose **P → Project review · Rowan**. Rowan is a local Git check. Choose one duty per project and an interval of one, four or 24 hours. The first baseline is the current commit. You can use **Check now** after making a commit.

- **Documentation** asks about code changes when no documentation path changed.
- **Tests** asks about code changes when no test path changed.
- **Architecture** asks about boundaries when at least two production code paths changed.

The check compares added and modified paths between commits. It ignores uncommitted edits, deletions and file contents. Path categories can miss files or count unrelated changes. A question about tests says nothing about whether a test passed. The desk shows the two revisions and counts so you can investigate.

Open the board to see if Rowan has a question. **Verify & draft review** rechecks the folder, branch, revision and finding version. Edit the resulting goal and revision range. The default brief asks for findings only and an independent reviewer. Review the plan and native permissions separately. Once copied, the draft is independent. Stopping the duty does not cancel an assignment you separately started.

**Dismiss** advances the baseline. With a finding open, subsequent checks compare against the original baseline. A clean check advances it automatically. **Pause** prevents checks and drafting. **Stop** clears the schedule and finding. Up to eight comparisons run per 24-hour window, including manual checks. Stopping and restarting keeps the count. Activity polling in this office drives the schedule. Closing the app or switching away in desktop suspends it. A late visit can perform one due check.

The record stays under `residents/<project digest>/project-duty.json` in your Garden Office data directory. It includes opaque identity and version markers, revisions, settings, counts and timestamps. The check sends no project data to a provider. It skips partial clones and refuses changed checkout identities or diverged branches. Return to the original checkout or stop and set a new baseline.

## Shared intake without a shared conversation

On desktop, **Ctrl/⌘+Shift+L** checks the other offices you visited. The map gives priority to a pending permission, then a question, then an observed wait. You choose when to visit. The [campus](DESKTOP.md#project-campus) receives aggregate counts. Only the relevant office can show the request or accept an answer.

## Why this design

[Anthropic’s scaling experiments](https://www.anthropic.com/institute/scaling-agents) distinguish getting there faster from getting a better answer. [Google Research’s comparison](https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/) found coordination more useful on decomposable tasks and costly on sequential ones. These are hypotheses to test against a project’s actual work. The examples above describe product behavior, not measured productivity gains.

[Leroy and Glomb](https://pubsonline.informs.org/doi/10.1287/orsc.2017.1184) found that briefly planning a return to interrupted work helped reduce attention residue. Keeping an editable draft and the next action at the same desk is our application of that idea. A [systematic review of flow research](https://www.sciencedirect.com/science/article/pii/S0010945222001836) found inconsistent patterns of brain activity. We make no claim about inducing a particular brain state. Test whether someone can leave, find one important decision and resume their thought.

## Using Garden Office on itself

On December 17, 2026, the Windows office analyzed this repository on laptop and phone-size Edge with simulated provider availability. A typo went from three suggested workers to one. A README-only request went from five to one. A three-part parallel audit went from six to four. These are proposed headcounts. No usage savings were measured.

For a separate live test, a disposable Git repository held only the new staffing code. A manual Rowan check found one code path and no test paths. Through the local office API, Claude Code led and Codex reviewed an excerpt of the code. They identified a missed request for independent review phrased as a double negative. We added regression cases, repeated the review and verified a direct follow-up at the reviewer’s desk after automatic handoffs were exhausted. The providers did no editing. The test driver handled setup, approval and teardown.

The scheduled path is covered by [an isolated server test](../test/project-duty-server.test.mjs) using real Git commits, a controlled due time and simulated providers. Browser checks covered stale evidence, pause, dismissal and retirement. This is a focused development trial. The [full-day test](EVERYDAY.md) remains open.
