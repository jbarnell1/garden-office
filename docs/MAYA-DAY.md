# A morning with Maya

Start in **Local sessions**. Press **Q** and visit Maya at headquarters. A worker who needs a decision can join her at reception. Select the worker to read the request at their desk. If that request has already changed, return to Maya for a fresh update. **Morning rounds** shows other updates one at a time when available.

## Bring a ticket to reception

Suppose API-42 is about duplicate retries. A nightly run failed, the platform team announced new trace requirements and a colleague spotted a second retry. These are fictional examples. For actual work, use sources and providers your organization permits.

1. Choose **Project mail** or **Review project mail**. [Pair the approved sources](PROJECT-MAIL.md) and have the connector pull the specific items. Open the Jira ticket, then choose **Add another reference** for the failed run, Teams announcement and Slack message. You can combine up to four excerpts. Only open the items you need.
2. Choose **Use 4 references**. The office rechecks all four against the same mailbox version. Inspect the source, reference ID, local receipt time and text in **Shared context**. Most connector IDs are opaque fingerprints. The title may also contain the original issue key or message identifier. Receipt time tells you when the office received the item. Check the original for publication time, authorship and later edits.
3. Remove private details or misleading instructions. Shorten long excerpts yourself. The office flags oversized drafts instead of cutting off evidence. If you have no connector, choose **Draft a team plan → Add a reference** and paste a permitted excerpt with its source and date. The office cannot verify a pasted reference.
4. Write the goal separately. For instance, “What explains the duplicate retry in API-42? Compare the failed check with the logging announcement and the colleague’s observation. Cite the evidence and tell me what we still need to establish.”
5. Choose **Discuss with Maya** and check the provider and folder. Inspect the unsent message and **Planning with Maya** instructions before sending. The planning instruction asks the provider to propose work and cite evidence. The provider still controls its own tools and permission policy.

## Revise before starting

On a recognized proposal, **Adjust with Maya** puts your original goal and a new change in the composer. Finish the sentence, for example “keep one owner and reproduce the failure before changing code.” Edit or remove earlier instructions as needed. You can repeat this in the same chat. The command leaves an existing draft alone and does not automatically copy the source excerpts into the next turn.

Choose **Review 1 role** or the proposed role count when ready. Inspect the goal, proposed jobs, provider, folders and context. Maya's reply can itself quote evidence. Check the actual assignment before sharing it with other providers. **Back to conversation** closes the review without starting any team work. **Approve and start** starts the reviewed assignment. Previous messages sent to Maya remain in that provider's conversation. Choosing **Review a team plan** directly at reception also includes your shared context in the proposed assignment.

## Return to the work

After an absence of at least five minutes, recent moments can appear in **Standup**. Requests needing an answer take priority. Use **Show source** to inspect a voluntary desk report. Choose **Mark this update reviewed** for each update you want to acknowledge. Local review markers survive a restart within the history window. Watching a scene never answers an approval.

- Two matching [desk notes](STATUS.md), a review and the reciprocal reply or handoff, can bring both workers to the review table. They keep their seats while the speaker changes. The office must be able to identify both participants on the same board and floor. Ambiguous ownership, conflicting tickets and cross-floor conversations stay at desks.
- A reported successful check or delivery can bring the reporting worker to the planning table with a notebook. The scene illustrates a report. It does not independently verify the result or imply a merge.
- Reduced motion keeps the camera still and lets you step through each caption. Leaving a tour restores your previous view.

## Rehearse locally

With Node 22, Playwright and Edge installed, these isolated checks exercise the real office UI using synthetic inputs.

```sh
node scripts/check-inbox.mjs --channel msedge
node scripts/check-reception.mjs --channel msedge
node scripts/check-return-table.mjs --channel msedge --motion
node scripts/check-return-table.mjs --channel msedge
```

The first simulates four source adapters. The second uses an in-memory provider to decline a proposal, revise it and approve one owner. The last two place synthetic reports on the local board and verify review markers after restarting the server. These checks use no company account, live ticket, provider account or external message delivery.
