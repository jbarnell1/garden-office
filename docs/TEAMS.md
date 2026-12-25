# A team at the planning board

**Experimental.** Try this in a private, trusted project. A team uses your existing Codex, Claude Code or [GitHub Copilot CLI](CONVERSATIONS.md#github-copilot-cli-preview) installations. The automated suite uses simulated agents. [Live trials](#live-trials) covered Claude Code and Codex on Windows. Copilot team routing has simulated coverage. Behavior, cost and quality vary.

## Give the team one goal

Open **Conversations → Team planner**, or press **P** and select **Team planner** from the planning board. For a first task try “Find why two adjacent bookings conflict. Reproduce the bug, suggest a fix and request an independent review of the boundary cases.”

Choose **Talk to Maya** and describe the work. A reply with a recognized list offers **Review** with the number of roles. The proposal can include one owner or a lead, optional helpers and a reviewer, up to six people. Otherwise **Suggest team** estimates a size from your request. For a local suggestion without a provider turn choose **Draft a team plan → Review a team plan** at Reception. Open **Shared context** to check the text. Attachments stay in the original chat. If the request is unavailable or the reply is too long, select a shorter excerpt and supply the goal. No one starts until **Approve and start**. A quick approval starts a bounded assignment even for one owner. Use **Edit plan** for staff, limits and folder changes.

The planning board can use [Git activity across workspace folders](WORKSPACES.md) to identify areas of work. A new repo alone never adds a worker. Maya can offer a matching available conversation by desk name, label or linked folder when you discuss a task. A new team starts fresh provider conversations. Saved personal chats stay separate.

For a custom plan in **Team planner** follow these steps.

1. Write the shared goal and optional constraints. Choose **Recommend a size** or choose 1–12 people. One person opens a regular conversation with an unsent draft and no office timer. Use **Back to draft** to change the goal. Ask for independent review to add a second person. For parallel work, name distinct actions, for example “In parallel, audit keyboard navigation, inspect the API and review onboarding docs.” [How the suggestion works](RESIDENTS.md).
2. Expand each desk to check its name, role, provider and folder. The first worker leads. For teams of at least two the last worker reviews. Give parallel writers separate connected worktrees. Everyone in the same folder sees the same files.
3. For a team, adjust **Advanced · Automatic delegation** if needed. Allow time for the lead to collect replies and request revisions. Review every folder and application before trusting them. **Start lead** authorizes the displayed assignment, including automatic handoffs between the listed providers.
4. Select a worker in the team view to see the conversation. **Team** returns to the plan. Your own messages never consume the automatic allowance. Open **Delegation details** for the remaining time and automatic turns. Answer provider questions and permission requests at their desk. A person can refuse an action, ask for a change or interrupt the current turn.

**Across repositories** you can give a desk its own working folder. On desktop, link a repository in **Workspace folders**. In **Edit plan**, expand the desk, choose **Folder** and review the exact path. Only choose projects whose work can be shared. The brief and results travel between providers. The office tells workers which desks share a folder using group numbers. It omits local paths from these instructions. Workers can still mention paths in their replies. Provider permissions and project hooks apply in each folder.

Linked repositories require manual placement. The office verifies folder identity at approval and again when a desk starts. Replacing a folder or its Git marker invalidates the earlier choice. An approved team reserves each link even while a worker waits for a task. Stop the team before removing a reserved link.

**Separate editing desks** starts on when the plan has a recognized writing role and connected Git worktrees. The planner checks local Git status, branch, revision and known workers. It chooses a distinct, clean linked worktree at the current commit for each eligible writer while those folders last. Main, master, detached checkouts and folders with an uncertain status stay out of automatic placement. Local edits in the original folder stay there.

Open a desk to override its folder. Turn off automatic placement to choose every folder yourself. Manual choices survive **Recheck**. If a folder becomes unavailable, dirty or occupied before approval or launch, the office blocks the automatic choice. A running application outside the office may still change the folder. Check the branch and shared-folder warnings before approval. The office never merges the workers’ results. Use [desk review](DELIVERY.md) to inspect each change and [Worktrees](WORKTREES.md) to compare edits.

## What gets shared

The office sends the goal, optional context, roster, role and incoming task to each participating worker. A lead can ask one or more people to work in parallel. Helpers can ask peers. A reviewer gets requests only from the lead. The office collects the replies and returns them to the sender for another turn. A direct message from you can affect what that worker tells the team later. Keep sensitive information out of shared projects and conversations.

The provider still owns its tools and permissions. A small message protocol connects separate processes and different providers. Only an assigned worker’s current automated turn can request delivery to a listed recipient. The server checks a single-use turn identifier and each address before accepting a batch. Routing never grants tool access. A malformed request pauses dispatch. Models can miss the protocol, misunderstand instructions or report incomplete results. Check the actual replies and the files before relying on a summary.

## Read a team result

**Lead replied** means the lead returned an answer. The planner counts distinct specialists who sent results, including replies to peers. It reports whether a reviewer replied and flags reviews requested alongside other work or followed by new assignments. Read the review itself before accepting a change. A reply can still describe a failure. The office does not grade the answer or know which files the reviewer read.

Progress stays visible at the desk. When the provider distinguishes a final answer from progress, only that answer can trigger a handoff. If a handoff fails, inspect team activity and the affected desk. Resume continues queued work without repeating the failed step. During a connection problem the panel labels its last known status. Check for confirmation after asking the team to stop.

## Run a verified experiment

Use this when a change should earn its place. You agree what success means before anyone starts, and the office applies that rule afterwards.

1. Connect a linked worktree on its own branch in [Worktrees](WORKTREES.md). Both it and the current folder need to be clean at the same commit.
2. In **Team planner**, open **Verified experiment** and tick **Agree what success means first**. You need at least two people, so someone else reviews the work.
3. Choose the trial folder, one measure, the smallest improvement worth keeping, the number of matched cases and when to stop early. A brief that starts with “Planning only.” has to be edited first.
4. Check the agreement and approve the plan. Everyone works in the trial folder. The office checks both folders again before the lead starts.
5. When the lead has replied, choose **Stop team**, then **Check both versions**. The office reads local Git to confirm that the baseline has not moved and the trial still holds the commit the reviewer was asked to check.
6. Run the same cases on both versions yourself and enter what you saw. **Apply the agreed rule** gives one of two verified results: worth adopting, or keep the current design.

**Replay the experiment** retells the agreement, the change, your figures and the result. It sends nothing and starts nothing.

The result stays **unverified** when the work or review did not finish, someone committed after asking for the review, a folder has local edits, the branch changed or the baseline moved. If a folder changes while you measure, the office discards the check. Agent replies never count as figures.

The office does not run your test, judge whether your figures are right or read the review for you. It never merges, publishes or removes the trial. The terms and figures stay in memory until you dismiss the team or close the office. After a restart, only the outcome remains. An unfinished experiment comes back as unverified.

## Keep a limit

The approved roster caps office launches and concurrent workers. Automatic turns count the initial brief, helper assignments, reviews and returns. You can still talk to running desks when those turns run out. A direct reply cannot dispatch work. Pausing or ending the team still blocks new messages. All provider usage can incur charges. The clock starts on approval. Reservations happen before work begins. An attempted launch or message can consume capacity even when delivery fails.

These limits apply to actions dispatched by the office. **They do not enforce a spending ceiling.** Provider-internal calls, tool activity, native helpers and charges are governed by each provider. Use provider policies for any required restrictions. A team can finish early or fail to finish within its limits.

- **Pause** stops new dispatches. Current turns may finish and the clock continues. Switching to another project in the desktop app pauses new team sends. Return and resume explicitly.
- **Stop team** closes its conversations and discards drafts. Expiration also asks the processes to stop. Files already changed and outside effects may remain. The panel reports unconfirmed stops. Inspect the work before starting another assignment.
- **Dismiss team** clears the assignment after closure is confirmed. There is one assignment per project server. Changing the approved scope or budget requires a new plan.

## After a restart

Open **Team planner** to check the last saved assignment for this project. The office verifies the project folder before showing the saved time, numbered desks, standard roles, providers and recorded replies. A missing reply leaves the outcome uncertain. A recorded reply confirms delivery only. Inspect the project and provider history before repeating work. Reopening the office never reconnects workers, resumes a queue or sends a message.

**Draft a fresh plan** opens a blank brief. Choose the goal and review the current desks, providers and folders again. Starting another assignment replaces the local summary. **Dismiss team** or **Remove this summary → Forget summary** clears it. Goals, custom labels, worker names, messages, credentials and provider session IDs stay out of the summary. Providers can retain their own history. See [data flow](DATA-FLOW.md) and [individual conversations](CONVERSATIONS.md).

## Offline verification

```sh
node --test test/team-budget.test.mjs test/team-messages.test.mjs test/team-integration.test.mjs test/team-planner.test.mjs test/team-recovery.test.mjs test/team-experiment.test.mjs
node scripts/check-teams.mjs
node scripts/check-experiment.mjs
```

The optional browser check uses Playwright. The six-person server test exercises a lead, four contributors and a reviewer with a seeded defect. The scripted agents verify routing, accounting and refusals. The experiment checks use disposable Git worktrees. Verified experiments have not been tried with a live provider. These tests do not need a signed-in account.

## Live trials

On December 16, 2026, we used Edge on Windows with Claude Code 2.1.346 and Codex CLI 0.177.1. Each run started in a new disposable Git repository with no remotes. A local test driver reviewed the plan and exercised the office through its interface and local API. The brief specified the desired handoffs. These trials test whether the providers could follow them.

| Lead | Desks | Observed result |
| --- | ---: | --- |
| Codex | 6 | Four contributors returned results. Two exchanged a question and reply. A separate Claude reviewer identified the incorrect comparison. |
| Claude Code | 6 | The same exchange worked with a Codex reviewer. A follow-up at the lead’s desk wrote the correction. The driver staged it and verified one local commit. |
| Codex | 6 | A delegated Claude worker wrote the correction during the assignment. The driver staged it. After an initial request left it staged, a narrower follow-up produced one verified local commit. |
| Codex | 3 | A Claude worker wrote the file and a Codex reviewer found the defect. The worker staged the file on request and committed after a narrower follow-up. Reopening the review at zero remaining turns confirmed the exact local commit without sending another message. |

The sample checked whether two meetings overlap when touching endpoints are allowed. The driver independently checked both versions against 441 ordered pairs. The original failed 35 and the correction passed all 441. The driver allowed only narrowly matched permission requests in the fixture. No test pushed sample work or opened a pull request. The four runs used 20 Codex and 22 Claude Code submissions, including direct follow-ups.
