# A team at the planning board

**Experimental.** Try this in a private, trusted project. A team uses your existing Codex and Claude Code installations. The integration checks use simulated agents. Live team behavior, cost and the quality of the work will vary.

## Give the team one goal

Open **Conversations → Team planner**, or press **P** and select **Team planner** from the planning board. For a first task try “Find why two adjacent bookings conflict. Reproduce the bug, suggest a fix and have another person review the boundary cases.”

1. Write the shared goal and optional constraints. Choose **Recommend a size** or choose 1–12 people, **including** the lead and independent reviewer. The suggestion uses a local history summary and keywords in your goal. Editing a plan uses no model turns.
2. Expand each desk to check its name, role, provider and folder. The first worker leads. For teams of at least two the last worker reviews. Give parallel writers separate connected worktrees. Everyone in the same folder sees the same files.
3. Set total turns and wall time. Allow time for the lead to collect replies and request revisions. Review every folder and application before trusting them. **Start lead** authorizes the displayed assignment, including automatic handoffs between the listed providers.
4. Select a worker in the team view to see the conversation. **Team** returns to the plan. A direct user message to a team member uses a turn. Answer provider questions and permission requests at their desk. A person can refuse an action, ask for a change or interrupt the current turn.

**Check worktrees** appears when you have linked folders and a writing role. It reads Git status and open workers on request. Select a suggested desk and folder to separate parallel edits. Suggestions expire after a minute and respect your manual choices. Check the branch and starting revision before approving. A clean folder can still be on the wrong branch. A suggestion cannot reserve a checkout. Shared folders are listed on the approval screen. Use the [desk review](DELIVERY.md) for revisions and delivery.

## What gets shared

The office sends the goal, optional context, roster, role and incoming task to each participating worker. A lead can ask one or more people to work in parallel. Helpers can ask peers. A reviewer gets requests only from the lead. The office collects the replies and returns them to the sender for another turn. A direct message from you can affect what that worker tells the team later. Keep sensitive information out of shared projects and conversations.

The provider still owns its tools and permissions. A small message protocol connects separate processes and different providers. Only an assigned worker’s current automated turn can request delivery to a listed recipient. The server checks a single-use turn identifier and each address before accepting a batch. Routing never grants tool access. A malformed request pauses dispatch. Models can miss the protocol, misunderstand instructions or report incomplete results. Check the actual replies and the files before relying on a summary.

## Keep a limit

The approved roster caps office launches and concurrent workers. A turn is a message submitted for work, including the initial brief, a helper assignment, a return to the lead or a direct follow-up. The clock starts on approval. Reservations happen before work begins. An attempted launch or message can consume capacity even when delivery fails.

These limits apply to actions dispatched by the office. **They do not enforce a spending ceiling.** Provider-internal calls, tool activity, native helpers and charges are governed by each provider. Use provider policies for any required restrictions. A team can finish early or fail to finish within its limits.

- **Pause** stops new dispatches. Current turns may finish and the clock continues. Switching to another project in the desktop app pauses new team sends. Return and resume explicitly.
- **Stop team** closes its conversations and discards drafts. Expiration also asks the processes to stop. Files already changed and outside effects may remain. The panel reports unconfirmed stops. Inspect the work before starting another assignment.
- **Dismiss team** clears the assignment after closure is confirmed. There is one assignment per project server. Changing the approved scope or budget requires a new plan.

The plan, messages and activity shown here stay in memory in the local office. The provider can retain its own history. Refresh the team view after a connection loss. A status check never repeats a launch or sends a message. See [data flow](DATA-FLOW.md) and [individual conversations](CONVERSATIONS.md).

## Offline verification

```sh
node --test test/team-budget.test.mjs test/team-messages.test.mjs test/team-integration.test.mjs test/team-planner.test.mjs
node scripts/check-teams.mjs
```

The optional browser check uses Playwright. The six-person server test exercises a lead, four contributors and a reviewer with a seeded defect. The scripted agents verify routing, accounting and refusals. A live team evaluation remains separate.
