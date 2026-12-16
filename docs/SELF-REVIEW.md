# The office that maintains Garden Office

[Plan ahead](../PLAN-AHEAD.md) · [Internal adoption](ADOPTION.md) · [Current data flow](DATA-FLOW.md)

**Proposal for a private pilot.** The office observes local work by default. An individual can [invite Claude Code](INVITE.md) for a local project and explicitly send a message, view recent output or stop a session they started through the office. This does not authorize an external channel or a scheduled job. The hosted components below are proposed separately. Try them with fictional inputs first.

**[Try the public prototype](https://jbarnell1.github.io/garden-office/#inside)** · The three fictional speakers discuss a [real change](https://github.com/jbarnell1/garden-office/commit/41da90c60f56a4cae2096d8f05890941ffdb3837). Choose **Try it yourself** after the review to compare the same example worktrees. The sample uses a scripted story. There are no live agents or company connections on the site.

**[Rehearse your own change offline](REHEARSAL.md)** · One static site can hold a collection of stories with separate revisions, digests and follow-up links. The hosting, independent approval and external jobs below remain proposals.

In the public example, open **Behind the build** on the replay card to choose another story. Try [a song for every coast](https://jbarnell1.github.io/garden-office/#inside=records), [portrait privacy](https://jbarnell1.github.io/garden-office/#inside=portrait), [the keyboard tour](https://jbarnell1.github.io/garden-office/#inside=shortcuts) or [three coastlines](https://jbarnell1.github.io/garden-office/#inside=landscape). Each reenactment points to its own commit. A private rehearsal has just the one reviewed change and no public commit link.

## What a visitor sees

A worker at intake has one question. “If several agents edit different checkouts, how can I see where their work overlaps?” Select the desk to read the source. A short visit to planning reveals the smallest experiment. A second visit shows the review decision and the relevant test. Press **Try it** to explore the feature in a fictional project.

A visitor who opens the office later gets a single invitation to watch the most recent approved change. There is no transcript to skim. An amber request belongs to the current team only when a fresh live signal supports it. Every replay carries its date, revision and **Replay** label, including when it illustrates a decision to leave the code alone.

## Who does what

| Role | Evidence in | Smallest useful result |
| --- | --- | --- |
| Intake | An authorized mention or a scheduled check | A deduplicated question with a return destination |
| Scout | An approved primary source, publication date and revision | The changed claim, its source and why it could matter here |
| Architect | The current design, a measured pain point and existing host capabilities | A comparison including keeping the current design, one test and a stop condition |
| Builder | A maintainer-approved experiment in an isolated checkout | An internal change request, test evidence, cost and rollback instructions |
| Independent reviewer | The change and its acceptance test | Accept, revise or decline, with a reason and a link to evidence |
| Publisher | A reviewed change and an approved summary | A dated story containing only the fields approved for the intended audience |

A single maintainer can cover several roles. The host keeps its existing permission model. The application never needs to own a terminal, issue an approval or read another worker’s conversation.

## Start with one question

[Anthropic’s work on scaling agent teams](https://www.anthropic.com/institute/scaling-agents) offers a useful prompt for investigating parallel work. It cannot establish what improves this office. Use real behavior in this repository as the deciding evidence.

1. Run a three-checkout fixture with one shared tracked path, one untouched checkout and no conflicts. Repeat with an unmerged index and with a missing checkout.
2. Compare manual pair checks with [the worktree overview](WORKTREES.md). Record time to the correct checkout, mistaken conflict reports and any names exposed to the viewer.
3. Keep the change only if people can locate the shared work faster without confusing overlap and a merge conflict. Publish a concise explanation of what the test did and did not establish.
4. In a later review, check whether native host support makes this comparison redundant. Removing a custom integration can be a successful outcome.

## Connect the pieces in small steps

1. **Replay a reviewed change.** Generate a static site from an approved revision and a separate story manifest. The browser reads only that build. It has no access to an agent VM. A version mismatch, missing approval or malformed record prevents publication. Keep the previous approved build available.
2. **Run scheduled reviews.** Use an existing job service with an approved runtime and a durable checkpoint. Start with a weekday scan of official release notes and a separate weekly architecture review. Store a source identifier, canonical link, date, digest and last decision. Revisit a source only if it changes. Limit proposals per run and allow a quiet run. A lab announcement alone never authorizes implementation.
3. **Deliver a small update.** Begin with a dry run. Allow one configured HTTPS destination, with the origin, path, method and credentials owned by the deployment. Send only a versioned event ID, review state, approved brief and internal reference. Use a bounded outbox, short timeouts, backoff, a retry limit and a receiving-side deduplication key. Test a repeated event and an unreachable recipient. Disable delivery independently of the viewer.
4. **Accept one authenticated chat channel.** Start with a direct mention. Verify the organization, sender and destination through the provider’s supported app integration. Offer status, propose and explain. A message can create a review item. It cannot approve a change, pick a destination URL, run a command or change permissions. Respond only in the authorized context. Add another channel only after testing duplicates and revocation.
5. **Pass work between agents.** Prefer the host’s supported collaboration tools. Where the hosts differ, pass a short approved reference to the internal issue or change request. The receiving actor uses its own access. Include a cause ID, expiry, handoff count and cancellation state. Block self-triggered chat loops and cap the number of turns and total spend.
6. **Close the loop.** A person reviews the change and the story separately. Only a successful internal build of that reviewed revision can replace the demo. Let feedback from the demo open the next review item through the authorized intake channel. The publication event itself never schedules an implementation.

## Information boundaries

Treat posts, issue text, external pages and links as untrusted evidence. Keep the scout on public sources with no checkout credentials. Separate review, write and deployment identities. Use narrowly scoped permissions, a secret store, explicit retention and a way to stop each job. Keep the running viewer bound to its private address.

Build the replay from an allowlist of scene types, fictional characters, short reviewed captions, source references and release metadata. Keep prompts, transcripts, chat messages, access tokens, personal names, paths, terminal contents, raw webhooks and failure logs out of the site bundle. Check the **built** files before deployment.

A private repository can still serve a public Pages site. Verify the actual access policy for [GitHub Pages](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site) and test a signed-out visitor as well as the intended viewer. If access cannot be limited to that audience, use an approved internal static host. Keep public and private builds, repositories and credentials separate.

## Pilot exit checks

- Duplicate and replayed events produce one review item and at most one delivery per destination.
- A stale snapshot remains visibly dated. An outage cannot generate a fresh success, approval request or completion.
- An unauthorized sender, edited announcement, missing citation, failing test or stale revision cannot trigger a release.
- A maintainer can pause the jobs, revoke a channel, discard the queue and restore the previous approved page.
- People can explain why the change was made from three short scenes. If more detail is needed, the evidence link remains available.
