# Familiar specialists and Iris’s research notebook

[Office guide](GUIDE.md) · [Data flow](DATA-FLOW.md#release-watch) · [Product plan](../PLAN.md)

## Bring someone back

Imagine Cleo reviews a change and catches a regression. In **Headquarters → People & practice → Returned work**, choose Cleo, mark the contribution **Useful** and optionally choose **Defect caught**. Save the name if you want Cleo to be available for future suggestions. You can also record accepted findings, clear or unclear handoffs, repeated work and coordination overhead. Skip a contribution if the outcome is unknown.

Open **Specialists → Cleo → Review evidence** to see your dated assessments. One actual return can receive one assessment. The original work stays with the provider. Repeated reasons can explain a recommendation. A return can be useful even when the team needed an extra round of discussion. These are your judgments, without inferred productivity scores.

- **On call** keeps the responsibility available without assigning work. **Retired** removes the person from future suggestions. Both can be reversed. Neither closes a current conversation.
- **Preferred** makes a matching name, role and installed provider eligible for a future proposal. A preference cannot add a desk, grant a permission or launch a model. Review the proposed team as usual.
- Advice starts at three rated returns. Three quarters useful can suggest another invitation. Half needing revision can suggest a clearer brief. Two thirds repeated can suggest on-call status. A retirement suggestion needs on-call status and at least five repeated returns making up at least four fifths of the total. A weekly tally and a comparison of similarly briefed solo and team efforts remain separate from these decisions.

To bring Cleo to another project, open **Take a card to another project → Copy card**. Switch projects, choose **People & practice → Specialists → Bring a specialist from another project**, paste, verify and choose **Keep on call**. The card contains a name, a role family, a provider and three local counts. It uses the system clipboard. Check it before sharing. The receiving office keeps those editable counts separate from its own ratings. A duplicate cannot replace an existing profile. Cards confer no session, model access or provider identity. Clearing practice history removes this office’s cards and feedback. Other projects keep their own records.

## Check a boundary before adding another person

The planning board considers changes from the project and explicitly linked folders. Identical commits count once across the most recent 120 unique commits. A same-commit pairing and repeated changes on the same UTC day in different folders have different explanations. For the latter the same pair of folders and areas must recur on at least two different days. A mirrored commit contributes no overlap evidence. Coincidence is possible. Use the hint to ask whether the two areas share a contract. This hint alone cannot grow the team.

## Ask Iris to watch research

1. In a trusted local project, open **Resident desk · Iris**, select **Hugging Face Daily Papers** and review the schedule, quiet hours and retention. Choose **Suggest topics and experiments for new findings** if you want local comparison. Choose **Start research watch** to authorize recurring checks. Each project has one watch. Retiring a previous watch removes its findings.
2. A check samples up to 20 [Daily Papers](https://huggingface.co/api/daily_papers) entries. Iris keeps the newest matching agent paper, if any. The match is a keyword filter. It can miss a paper or select an irrelevant one. Only a paper identifier, publication time, optional known topics and local bookkeeping survive. The source link is rebuilt from the arXiv identifier. Iris never follows a link from the feed.
3. At reception, standup or Iris’s desk, open the finding. **Why this project?** compares enabled topics with available worktrees and recent activity categories. Review the original paper, especially its baseline and limitations. A keyword match alone cannot establish a result.
4. Choose **Draft a question** for an investigation or **Draft a proposal** for a plan. **Plan an experiment** asks for a reversible baseline comparison, pass criteria, tool-call counts, an independent check and a reason to stop. Review before sending. Provider permissions apply. The watch itself runs no model or experiment.
5. After separately running an approved check, return to **Why this project? → Record an experiment you ran**. Enter matched case count, passes and tool calls for each approach. Check the saved comparison before deciding whether to defer or keep the current approach. Fewer passes warn against proceeding. Unchanged passes and equal or higher tool usage show no measured gain. The display is descriptive. It cannot verify a result or change the project.

For example, two passes out of three with twelve calls versus three out of three with ten calls warrants a closer look. The sample is too small to prove a general improvement. Review the underlying cases and permission behavior. These figures stay local to the finding. They expire with it and can be cleared separately.

## Verification

[Practice tests](../test/practice.test.mjs) cover separate stores, restart, invalid feedback, duplicate cards and imported counts. [History tests](../test/workflow-history.test.mjs) use temporary Git repositories and controlled changes. [Research tests](../test/research.test.mjs) simulate feed responses, verify that source text stays out of storage and drafts, reject stale decisions and restore trial measurements after restart. The [team walkthrough](../scripts/check-teams.mjs) and [Iris walkthrough](../scripts/check-resident.mjs) use a local server, browser and simulated adapters. These checks use no live model turns or remote experiment runner.
