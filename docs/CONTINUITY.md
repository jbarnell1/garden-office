# Same person, new provider

Iris has spent the morning checking a change to your booking rules. You want a second provider to pick up that investigation. Iris can keep her desk, her name and the question she's working on while you decide exactly what goes into the new conversation.

## Try it

In the [fictional conversation](https://jbarnell1.github.io/garden-office/#conversation), answer the sample request and choose **Pass the desk → Try handover**. Watch the provider badge change. The checkpoint and the test result are scripted. This demo cannot contact a provider.

For a second example, [visit Iris](https://jbarnell1.github.io/garden-office/#iris) and choose **How could we use it? → Preview a proposal → Run sample**. Choose **Pass the desk** to see what Iris would carry from Codex into Claude Code if a limit interrupted the day. **Back** leaves both calendar copies in place. **Try handover** shows how the next thread could inspect the copies. **Review results** checks the measurements independently. Both providers and the limit are fictional. No calendar actions run again during handover or replay.

In an approved local project, start a [conversation](CONVERSATIONS.md) with a supported provider.

1. Wait for a finished reply. Send or clear any draft and resolve staged attachments. A team member stays with the provider and budget you approved for the assignment.
2. Choose **Pass the desk** under the reply. Select a different installed provider. Edit the note. Open **Add a checkpoint** for optional prompts about the goal, evidence, open questions and next step. Include the revision and test result you actually checked. The office does not inspect your files or verify these claims. Review the combined note for confidential information, including anything the previous agent quoted. The 8,000-character limit includes headings.
3. Choose **Review handover**. Check the exact note, physical directory and native executable. The new provider starts a fresh session with its own defaults and permissions. Its project instructions, hooks and tools may run. Choose **Keep this desk after a restart** if you want a shortcut to the new thread.
4. Confirm trust and choose **Pass and send**. You'll see the provider change at the same desk. Verify the first response before authorizing any additional action.

**Back** lets you revise individual fields. Back and closing before sending clear the trust choice and ask the local service to discard this preview, even if it arrives late. Other previews remain separate. If the service cannot be reached, the preview still expires after two minutes. Reopen the sheet at the same completed reply to recover your edits. Select the provider and review again. Leaving the desk, starting a message or reloading clears the temporary edits. If the new provider fails to start while the sheet stays open and the original reply is still current, you can review again. If delivery is uncertain, check provider history before taking any further action.

### Prefer a provider for this person

Choose **Next provider** and select **Prefer** under the list to save that choice immediately in this project's local settings. Closing the sheet keeps the preference. **Forget preference** removes it. Selecting another provider for one handover leaves the saved choice alone unless you choose **Prefer** again.

The office preselects the preferred provider only when it is installed and different from the current one. Otherwise, choose another provider yourself. Each handover still requires its own review and trust confirmation. If preferences are unavailable, you can continue manually.

The preference follows the character’s inherited look across reviewed passes. Saving a distinct look on a later conversation gives it a separate preference. The project keeps up to 48 choices as opaque character references and provider names. No notes, account details or permissions are stored with them.

### Recover from a stopped turn

A live personal conversation keeps one bounded checkpoint from its last completed exchange in the local service. When the next turn stops after an acknowledged interruption or an explicit provider limit, **Recover checkpoint** lets you review the earlier exchange. You can also keep using the original desk. Inspect any partial work before choosing. The failed turn earns no completion credit and its text stays out of the suggested note.

A new completed exchange replaces the checkpoint. A file attachment, an oversized reply or the first reply to an incoming handover can leave no safe suggestion. Closing the session or restarting the service clears this memory. A saved Recent link reopens a native thread and retains its origin label. It does not store these messages. Use **Copy note** before closing if you need a separate copy.

The office recognizes supported structured failures from [Codex](https://github.com/openai/codex/blob/main/codex-rs/app-server-protocol/schema/typescript/v2/CodexErrorInfo.ts) and [Claude Code](https://code.claude.com/docs/en/agent-sdk/typescript#sdkratelimitevent). A reset time appears only when supplied and valid. Copilot can receive a reviewed handoff. Generic errors, message text, context readings and Copilot stop reasons do not establish quota exhaustion.

### Keep a note for later

Choose **Copy note** while reviewing if you want to keep a checkpoint before a provider limit or a reload. Only the text in **Handover note** is copied. Remove private details first, since your system clipboard may sync across devices. If copying is blocked, the office selects the text so you can copy manually. You can close the sheet without sending anything.

The copy carries no permission or verification. Before continuing later, check the project, revision and last result. If a send might have reached a provider, check its history before deciding what to do next.

### Take more time to review

A preview lasts up to two minutes. If it expires, the reviewed note stays visible and the trust checkbox clears. **Review again** checks the provider application and folder again without sending anything. Read the new preview and confirm trust before sending. **Back** lets you change the original fields.

If the review expires while the office is checking or opening the new application, look for **No note was sent**. The office can restore the individual fields when it can verify that the original reply is current and the note never left the desk. Check the fields and start a fresh review. If you see **Check Conversations** instead, verify provider history before taking any further action.

### Find a handover after a disconnect

Once you choose **Pass and send**, closing the sheet does not cancel the request. If the office loses the response, use **Check Conversations** or open **Conversations** yourself. Look for **Sending note from** while submission is pending and **Passed from** on the new thread. You can search for either phrase. Check that thread for the actual response. A successful submission alone does not mean the provider finished the work.

If the receiving desk closes during submission, **Handover unconfirmed** shows the time, seat and both providers. Check the destination provider’s history before continuing. Another worker at the same seat cannot tell you whether the note arrived. **Dismiss** hides the notice in this page only. The running service keeps at most eight notices in memory. Reloading can show them again. Restarting the service clears them.

### Recognize a saved handover

Choose **Keep this desk after a restart** when passing the desk. After restarting, open **Conversations** and search for **Passed from**. If Iris went from Codex to Claude Code to Copilot, the Copilot shortcut says **Passed from Claude Code**. The label describes the most recent transfer. It cannot confirm delivery. Check the saved task, time, working folder and destination provider on the trust screen. Resuming reopens the receiving provider’s original thread without resending the note.

The office keeps no list of earlier providers on that card. Older shortcuts without an origin still work. Forgetting an earlier shortcut leaves the later card’s label intact. Forget the receiving shortcut to remove that record.

### Include an experiment from Iris

When topic suggestions are enabled, **Add a checkpoint** offers **Plan a test with Iris** if you have an undecided finding and an empty next step. Select a release and choose **Fill next step**. The office checks the saved finding again and inserts a dated public citation and the same experiment brief you can open from Iris’s desk. Clear the next step to pick another release. The draft stays editable. If it would exceed the combined limit, your edits stay intact.

Record the revision, baseline and observed result in **Evidence**. Use **Open questions** for anything you haven’t measured. The suggested request asks for one planning reply, an isolated comparison, an independent check and a stopping rule. These instructions do not enforce a tool or spending limit. The receiving provider’s settings still apply. Starting a team or creating an isolated checkout requires separate approval. Iris’s linked discussion stays with the original native thread.

### Later passes

On a second or later pass, the desk keeps the latest saved name, role and outfit. For example, edit Iris's sweater while using Claude Code and she will wear it when continuing with Codex. Her original conversation keeps its own look. A new thread can inherit a look even if you later forget the earlier Recent shortcut. The look cannot reopen the forgotten thread.

A good handover might read like this.

> Keep the window seat available at the exact end of a booking. The current branch has the proposed change. The adjacent booking test passed. The repeated cancellation case is unverified. Compare the two cases and report which still fails. Leave the files alone.

The suggested note uses at most the last request and reply. A turn with an attachment or an oversized exchange can leave it blank. There is no automatic transcript upload. The original thread remains subject to its provider's retention policy. Existing Recent links still refer to their original threads. An Iris release watch linked to one of them keeps that exact link until you deliberately change it.

## What can go wrong

The preview lasts two minutes. A changed turn, checkout, application or project invalidates it. A failed startup leaves the original desk available when its provider is still connected. A lost acknowledgement after sending can mean work already started. Check the new provider before considering another request. The office does not resend it.

**Context nearly full** appears on an eligible desk when a completed turn's context reading leaves 15% or less of the conversation window available. You can continue with this provider. On your next send, the previous reading clears. An interrupted or failed turn leaves no reminder. A provider context window, a weekly account allowance and a network disconnect are different things. Garden Office cannot infer a weekly reset from context usage. The live desk needs a completed reply and explicit approval. Make a handoff before exhausting a provider. An external desktop app's private context, unfinished actions, authorizations and unsent drafts cannot be transferred.

## Read one trial result at Iris’s desk

In a local project, open **Motion and display → Resident desk · Iris → Handover rehearsal**. Choose **Open result file** and select either `outcome.json` for the whole trial or one `result-N.json` for a single round. You can do this with the release watch off.

The outcome shows how many calls the runner attempted and how many cases it reports as passed, including the local baseline. An incomplete trial may indicate a stop request, clock change, deadline, timeout, preparation failure, missing reply, invalid format, failed evaluation or recording problem. Older reports may have no explanation. These labels cannot establish whether the provider received or billed a request, or whether you exhausted a plan. Review the last saved result before deciding what to do.

Iris starts with the first case that needs review. **Inspect steps and totals** shows the simulated actions, startup attempts, sends and confirmations. For instance, adding a file after reviewing the note should prevent delivery. A missing acknowledgement can leave one send and zero confirmations. Never repeat a real send on the strength of that count.

An **Unverified report** is a local observation. The browser checks the reported counts against the handover rules. It cannot authenticate the file or establish that a procedure ran. **Clear**, collapse the rehearsal or close the desk to discard the view. No model or release check is needed.

## A bounded unattended trial

The developer trial tests one concrete assignment. A prepared Codex checkpoint asks Claude Code to propose event sequences that might break a desk transfer. The original side is a fixture. The receiving side uses the local Claude Code installation in an empty temporary directory. Each completed set becomes evidence for the next round. The runner exercises the actual conversation dispatcher with simulated providers, compares opens, deliveries and confirmations to independent expectations, and saves the sanitized traces. It never executes model output as code.

This is an optional local experiment. It consumes provider usage. There is no need to enable it for ordinary handovers. Use an approved account and check the resolved native executable and your organization's policies first. From a reviewed checkout with Node.js 22, the following example runs up to two rounds one hour apart. Use a **new** private directory and an explicit UTC deadline within eight hours.

```sh
node scripts/iris-relay.mjs --out "/private/new-iris-trial" --claude "/absolute/path/to/claude" --turns 2 --until "YYYY-MM-DDTHH:MM:SSZ"
```

- The runner stays in the foreground and requires an awake computer. Stop it with Ctrl+C or create an empty file named `STOP` in the assignment directory. An already submitted request may still use capacity. There is no automatic installation or restart.
- Each of at most eight rounds reserves a `claim-N.json` before sending. It has a two-minute limit and one text-only inference turn. The pinned native binary is rechecked each round. The runner uses safe and restricted modes, disables tools, MCP and session persistence and accepts only recognized event sequences. Managed policies and hooks can still apply. Provider-side retries are outside the office's control.
- Check `baseline.json`, `result-N.json` and `outcome.json`. A claim without a result is unconfirmed. Never replay it blindly. An interrupted trial saves a short reason code when possible. If recording the outcome itself fails, inspect the files already present. The directory is single-use. No provider settings, project code or desktop history are included in the checkpoint.
- Local tests run with `node --test test/iris-relay.test.mjs test/pass-scenarios.test.mjs test/claude-continuation.test.mjs`. They make no live provider calls.

The runner has no permission to edit an application, approve its own changes, create a pull request or publish. A maintainer can review useful cases and add them to the regression suite separately.
