# A working day across two offices

[Product plan](../PLAN.md#14-the-uninterrupted-working-day) · [Before this release](MILESTONE-AUDIT.md) · [Conversation controls](CONVERSATIONS.md)

## Try it in your own office

1. Open the primary checkout. Link the service folder in the desktop workspace. Under **Local sessions**, use **+** and pick the provider and original folder for each existing chat. Ask for history only when you want it. Read the path and application, save a link, close the other client and review the connection. If the same conversation is already open here, visit that desk.
2. Keep the coordinator, three builders and reviewer in the project. Use a second project for the unrelated conversation. This is an example, not a staffing requirement. Naming a chat or keeping a specialist on call costs no provider turns.
3. [Ask Maya about a ticket](MAYA-DAY.md). If the plan misses a dependency, use **Adjust with Maya** and explain it in the chat. Review the folder and permissions for each proposed worker before approving. Decline if the change is better handled by one person.
4. When someone needs a decision, return to that desk. Review the current question and any options. A request at reception and a meeting at the table are ways back to the work. Neither can submit your answer. **Save draft** preserves a small text draft on a remembered desk. Attachments, live tools and pending decisions do not survive a service shutdown.
5. Expand a long reply to read its plan, patches and diagrams. Preview a staged file before sending. An active assistant reply can be read aloud once complete. On supported devices hold **Ctrl/⌘+Shift+M** while the desk is open to interrupt playback and dictate a draft. Returning to the same saved thread restores the local voice choice if available.
6. Record an outcome for a real return in [People](LIVING-COMPANY.md). Take a reviewed specialist card to another project if the same responsibility is needed there. Visit the [courtyard or skywalk](ARCHITECTURE-16.md) to follow a worker in a larger office.

## Evidence on December 18, 2026

### Installed provider clients on Windows

Each trial began outside the conversation service, using the native transport in an empty disposable project. A short random word tested continuity. The original client was closed before import. The trial exercised history selection, a private pointer, service restart, review, a new interrupted turn, a second restart and recall of the original word without supplying it again. No customer repository, file edit, remote publication or provider permission change was part of the exercise.

| Provider | Observed result |
| --- | --- |
| Claude Code | Found the session, restored its identity and earlier text twice, interrupted a new turn, and recovered the original word on the next turn. The first trial showed no earlier text. The verified excerpt fixed that gap. |
| Codex | Found the thread and returned prior messages. The first immediate stop arrived before the native task was active. Waiting for matching lifecycle evidence fixed it. The repeat run received an interrupted completion and recovered the original word on the next turn. |
| Copilot | The client launched and the list call completed, but the account policy blocked the sample response. There was no eligible completed chat to restore. Import and resume remain fixture-tested for this provider. |

The trial uses a released session. There is no general takeover of another app’s running process. Garden Office guards local writers sharing the same data home. It cannot prevent an unrelated client or a second computer from reopening a thread. Verify the original is closed.

### Repeatable checks with fictional data

| Area | What to exercise |
| --- | --- |
| 14.1 | [Six desks](../test/workspace-conversations.test.mjs) in two projects with a linked folder, a question, denied approval, interruption, saved voice and draft, stale replies and restart. [Import checks](../test/native-history.test.mjs) cover changed executables, ambiguous IDs, checkout changes and a second OS process. [Picker](../scripts/check-resume.mjs) and [conversation](../scripts/check-conversations.mjs) walkthroughs cover phone and desktop navigation, provider changes, handoffs and recovery. |
| 14.2 | [Reader](../scripts/check-replies.mjs) exercises a sixty-section plan, exact code text, patch additions and removals, tables, diagram previews and inert markup. The supported diagram subset stays offline. Unsupported syntax remains readable source. Checkout review is separate from assistant-supplied patches. |
| 14.3 | [Maya](MAYA-DAY.md) combines a ticket, test result, announcement and colleague message from simulated sources. Changing the plan keeps private source excerpts out of the new prompt. Declining either review starts no assignment. |
| 14.4 | [Return scenes](../scripts/check-return-table.mjs) check matching review evidence, a completed report, reduced motion and acknowledgments after restart. The [conversation walkthrough](../scripts/check-conversations.mjs) also exercises a withdrawn request at HQ. |
| 14.5 | [Voice](../scripts/check-voice.mjs) uses simulated local devices to exercise dictation outside the text field, interruption, switching desks, ignoring late results and reading several updates without visiting or approving anything. No microphone was accessed. |
| 15 | [Living company](LIVING-COMPANY.md) covers assessed returns, reviewed cards, history in real temporary Git repositories, an opt-in research feed with simulated results and manually entered matched measurements. Iris cannot run an experiment on her own. |
| 16 | [Room verification](ARCHITECTURE-16.md) covers a two-seat cottage, occupied gallery, both courtyard approaches, working lift, HQ visitor and cutaway windows. The same numbered seat can move within the floor as the workspace changes. |

### Field acceptance still needed

The automated rehearsal compresses the working day. Run the [two-project workflow](EVERYDAY.md) during an actual shift, using the organization's permitted sources, Copilot policy and [signed Mac voice adapter](ELECTRON-BUILD.md). Record missed or duplicated actions, lost drafts, desk identity changes and times another app was required. Keep private transcripts, access tokens, project names and employee information out of the public log. This release has no full-shift or managed-device sign-off.
