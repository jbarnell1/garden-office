# A day in Garden Office

[Product plan](../PLAN.md#8-the-everyday-workspace) · [Desktop setup](DESKTOP.md) · [Try a fictional handoff](https://jbarnell1.github.io/garden-office/#conversation)

## A two-project walkthrough

1. **Start in the first project.** Give the conversation a distinctive task label. Enable a Recent link if you want to resume it tomorrow. When a question arrives, leave it pending and type a draft. Keep the project open when you switch.
2. **Visit a second office.** Use **W** to inspect a checkout. Two people in one folder may work on different files. Review the overlap information before splitting a change. Use **Visit someone** to reach the intended desk.
3. **Find the first project again.** Press **Ctrl/⌘+Shift+P** on desktop. Type at least two characters of the person's name or task. A saved nickname follows the person after a handover. The original conversation name also works. The native process returns the matching offices and the type of match. The search field never receives another office’s message text, answers or resume credentials. Select the office and press **Ctrl/⌘+Shift+Y** for its conversations.
4. **Resolve the request.** From conversation history, press **Ctrl/⌘+Shift+Space** to focus the request. Check details before deciding. Your existing draft should still be there. Watch the [campus](DESKTOP.md) for other offices with waiting desks. Desktop alerts are optional.
5. **Check a stopped task.** In [Practice chat](https://jbarnell1.github.io/garden-office/#conversation), allow the fictional edit. Choose **Pass the desk → Simulate a limit → Recover checkpoint → Try handover**. Look for the independent check of 441 booking pairs. In a real project, verify any partial work before approving a handoff. [What carries over](CONTINUITY.md).
6. **Come back tomorrow.** Hold a standup. Questions come first. A checkpoint card offers a visit without exposing the earlier messages. After a service restart, find the exact saved link in Recent and check the application and folder. Unsaved text and in-memory checkpoints end with the session. For a remembered personal thread, choose **Save draft…** before closing and explicitly restore it after reconnecting. Check the last assignment’s returns in the planner.

## Verification log

[Using the planner on this repository](RESIDENTS.md#using-garden-office-on-itself) exposed overstaffing and a missed request for review. Live Claude Code and Codex sessions reviewed the staffing logic through the office. The test driver still needed developer tools to prepare an isolated repository, run checks and publish the result. The new solo path and campus priority are covered with simulated providers.

December 17, 2026 · Windows desktop and Edge with synthetic providers. The project switch, retained approval, draft and staged file passed in a hidden Electron window. The conversation walkthrough exercised a limit, an earlier checkpoint, provider choice, an expired preview, a new approval, an uncertain delivery and a saved arrival after restart. The public example is scripted.

| Question that came up | Resolution |
| --- | --- |
| Can I find an office when I remember only the task? | The desktop picker matches live and explicitly saved labels. Opening the specific conversation is still a separate step. |
| Can I accidentally approve while navigating? | The shortcut focuses a heading or answer field. A decision takes a separate action. |
| Can I distinguish two handovers in opposite directions? | The search treats the origin label as one phrase. A regression test covers this. |
| Can I finish a full day without another app? | Still open. Developer tools were used to build and test these changes. No all-day operator trial has been recorded. |

For the first real workday, keep a private log of each time you need another app. Record the intended task, where the office stopped helping, what you opened and the smallest missing action. Leave out customer names, project paths, credentials and transcripts. A repeatable blocker should become a test.

## Pixel Agents checklist

Reviewed December 17, 2026 against the [Pixel Agents feature list](https://github.com/pixel-agents-hq/pixel-agents#features) and [v1.7 release notes](https://github.com/pixel-agents-hq/pixel-agents/releases/tag/v1.7.0). Checked rows have an in-office route. Unchecked rows describe remaining work. This comparison covers documented behavior.

- [x] [Start and resume conversations](CONVERSATIONS.md), choose a model, attach files and answer requests with native permissions.
- [x] [Find a project and waiting desk](DESKTOP.md), switch between active offices and keep an explicitly saved return link.
- [x] [Assign a team](TEAMS.md), approve its scope and budget and review replies.
- [x] [Compare checkouts](WORKTREES.md), inspect occupants and [review delivery](DELIVERY.md).
- [x] [Explore a guided office](GUIDE.md), change the room, personalize a character, interact with furniture and [play records](LISTEN.md).
- [ ] Expand native [usage visibility](USAGE.md) to every supported account window with measured provider evidence. A context percentage alone cannot establish an account limit.
- [ ] Cover independently created worktrees and changes of checkout during a native session. Revalidate checkout identity before allowing work to follow.
- [ ] Add an optional in-office shell and reviewed file-path actions for tasks that need them. The primary workflow stays conversational.
- [ ] Extend [private mobile access](GUIDE.md#pocket-view) toward full conversation and file handling while preserving revocation and project scope.
- [ ] Complete layout interchange, multi-object editing and validated external asset import.
- [ ] Check communication and layout tools against native provider capabilities before adding any office-specific tool surface. Keep read, edit and launch permissions separate.
- [ ] Verify interruption recovery with real provider failures. Keep ambiguous sends blocked until their history can be checked.
