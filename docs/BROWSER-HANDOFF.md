# Where a review belongs

A developer asks Maya about a failing build. Maya can describe the check, show the local changes and point to the affected pull request. When the developer needs to comment on a particular line or approve the change, **Review files on GitHub** takes them straight to the review. Switching back brings them to the same conversation. The next check tells them what actually changed.

## What ships

In a local GitHub.com checkout, open **Changes → GitHub**, enter a PR number and choose **Check PR**. The existing status check uses local Git and the configured GitHub CLI. When the PR head matches the local commit, the desk offers **Review files on GitHub**.

- On desktop, check the host and path. **Open here** expands the review inside the office. The checkout is checked again. **Copy PR link** remains available. Verify the account and latest revision on GitHub before submitting anything.
- Agent replies support Markdown and ordinary web addresses, including links in tables. The preview displays the destination before making a request. A chat link has no verified checkout. File paths, application handlers, credentials in URLs, code and raw markup stay inert.
- The local browser viewer opens a matched PR directly in a separate tab. Reply links in the browser and the hosted demo get the same preview with **Open in browser**. Public examples are fictional.

## Who gathers the evidence?

Proposed workflow for company integrations. Maya owns the conversation. A configured connector is a capability, so adding a platform does not create another resident agent.

- **One fact.** For “Who has the Jira ticket?” use a direct authorized read. Independent lookups can run together without creating more conversations.
- **One diagnosis.** For “Did this release cause the latency spike?” Maya can compare the deployment time with the dashboard and link both observations. If the investigation branches, a release specialist can examine rollout history while a reliability specialist checks the metric baseline and other possible causes.
- **Recurring work.** Keep a specialist around when repeated work benefits from its expertise and its prior findings have been useful. Combine related platforms around a job. A release specialist might use both GitHub and Argo CD. A small team with complex deployments can benefit as much as a large one.

An assignment should include the question, environment, time range, authorized scope and stopping condition. Return a short finding with source links, timestamps and uncertainty. Maya should preserve disagreements and identify inaccessible sources. Delegation never grants access, authorizes a production action or permits forwarding sensitive information between providers. Keep the specialist’s evidence available on demand.

## Choosing a surface

| Task | Keep at the desk | Use the site |
| --- | --- | --- |
| Local changes | Unpublished patch, file context, follow-up to the author | A remote review once the commit is published and matched |
| GitHub | Check summary and review state | [Files changed, comments and approval](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) |
| Jira | Issue key, title and why Maya brought it up | The issue, transitions, attachments and discussion |
| Argo CD | Application, environment and last verified health | The resource tree, logs, sync and rollback |
| Grafana | The observed change and exact time interval | Dashboard or panel with the relevant time range |

A single contextual action should sit beside the evidence. Keep the current conversation and draft in place. Refresh through an existing authorized read or an explicit user check when the person returns. Never treat a browser visit as approval, a completed deployment or resolution of an incident.

## Inside the office

A [WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view) runs the original site in its own sandbox, with the office controls around it. Garden Office does not restyle the page, collect its contents or send it to an agent. Use the small minimize control to return to chat without losing the page. Close the page when done. The [page stack](CONNECTED-WORKSPACES.md) keeps up to four pages alive. Only the selected page can appear over the office.

The default session lasts for this visit. GitHub.com, Jira Cloud, Claude, ChatGPT and approved sites in remember mode offer two separate remembered [sessions](https://www.electronjs.org/docs/latest/api/session) shared across local projects. **Forget sign-in** clears the selected local profile. Your CLI, usual browser and office may each have a different identity.

## When to use the browser

The office blocks downloads, permission requests, pages inside pages and ordinary links to a different site. A shared Claude page may show its content from Claude’s own `claudeusercontent.com`. A company sign-in may continue on another address once you [agree to it](GUIDE.md#open-a-link-without-losing-the-conversation), and may open a window of its own. A site relying on additional assets, a managed browser or a device certificate may need your browser. Use the arrow to open the original address after checking it. The browser can use its own work profile and authentication. The desktop app never imports its cookies. A company can require a managed browser even if password login works in the app.

## Boundary for future integrations

Jira, GitHub, Argo CD and Grafana have distinct link treatments. Recognizing a path is a display hint only. Private origin rules enable short references, environment labels and remembered sign-in. Status reads and actions still belong to authorized tools and the original site. Keep production separate from test. Preserve certificate checks and [Electron isolation](https://www.electronjs.org/docs/latest/tutorial/security). Neither a redirect nor a message can request an external application launch. See [managed Mac checks](ELECTRON-BUILD.md).
