# Where a review belongs

A developer asks Maya about a failing build. Maya can describe the check, show the local changes and point to the affected pull request. When the developer needs to comment on a particular line or approve the change, **Review files on GitHub** takes them straight to the review. Switching back brings them to the same conversation. The next check tells them what actually changed.

## What ships

In a local GitHub.com checkout, open **Changes → GitHub**, enter a PR number and choose **Check PR**. The existing status check uses local Git and the configured GitHub CLI. When the PR head matches the local commit, the desk offers **Review files on GitHub**.

- In the desktop app, confirm the repository and PR number. The operating system opens the HTTPS destination in its usual browser. **Copy PR link** is still available.
- In the local browser viewer, a direct link opens a new browsing context with no opener or referrer. This uses the browser displaying the office. It does not repeat the desktop checkout check at click time.
- Hosted examples stay fictional. Private GitHub Enterprise Server hosts and other tools are outside this first implementation.

The browser may already have the right account. It can also open another profile, require the company VPN or prompt for SSO. The OS chooses the browser and the browser chooses its window. A developer can paste the PR link into a work profile if needed. The CLI and browser can be signed in as different people. Verify the account and latest changes on GitHub before submitting a review. Opening a page records no decision in the office.

## Who gathers the evidence?

Proposed workflow for company integrations. Maya owns the conversation. A configured connector is a capability, so adding a platform does not create another resident agent.

- **One fact.** For “Who has the Jira ticket?” use a direct authorized read. Independent lookups can run together without creating more conversations.
- **One diagnosis.** For “Did this release cause the latency spike?” Maya can compare the deployment time with the dashboard and link both observations. If the investigation branches, a release specialist can examine rollout history while a reliability specialist checks the metric baseline and other possible causes.
- **Recurring work.** Keep a specialist around when repeated work benefits from its expertise and its prior findings have been useful. Combine related platforms around a job. A release specialist might use both GitHub and Argo CD. A small team with complex deployments can benefit as much as a large one.

An assignment should include the question, environment, time range, authorized scope and stopping condition. Return a short finding with source links, timestamps and uncertainty. Maya should preserve disagreements and identify inaccessible sources. Delegation never grants access, authorizes a production action or permits forwarding sensitive information between providers. Keep the specialist’s evidence available on demand.

## Choosing a surface

| Task | Keep at the desk | Open in the browser |
| --- | --- | --- |
| Local changes | Unpublished patch, file context, follow-up to the author | A remote review once the commit is published and matched |
| GitHub | Check summary and review state | [Files changed, comments and approval](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) |
| Jira, proposed | Issue key, title and why Maya brought it up | The issue, transitions, attachments and discussion |
| Argo CD, proposed | Application, environment and last verified health | The resource tree, logs, sync and rollback |
| Grafana, proposed | The observed change and exact time interval | Dashboard or panel with the relevant time range |

A single contextual action should sit beside the evidence. Keep the current conversation and draft in place. Refresh through an existing authorized read or an explicit user check when the person returns. Never treat a browser visit as approval, a completed deployment or resolution of an incident.

## Why the browser

[Electron sessions](https://www.electronjs.org/docs/latest/api/session) have their own cookie stores. Loading a site in the desktop window would introduce a separate login surface. [Opening a system handler](https://www.electronjs.org/docs/latest/api/shell#shellopenexternalurl-options) lets the browser use its own session without sharing its credentials with the app. This follows the [external user agent model](https://www.rfc-editor.org/rfc/rfc8252.html#section-4).

An iframe depends on the destination permitting framing and on its authentication working in that context. [Argo CD](https://argo-cd.readthedocs.io/en/latest/operator-manual/server-commands/argocd-server/) defaults to same-origin framing. [Grafana](https://grafana.com/docs/grafana/latest/setup-grafana/configure-grafana/#allow_embedding) normally denies embedding. Leave those protections intact. Consider an isolated read-only embed only if the provider and company explicitly support the use case and a developer needs a live comparison alongside the conversation. It should have no access to the office preload or project APIs.

## Boundary for future integrations

The current desktop renderer passes a short-lived opaque receipt to a single operation. [The resolver](../lib/pull-files.mjs) binds that receipt to a matched checkout, project server, repository and PR number. It rechecks local Git after confirmation and consumes a successful receipt once. The main process checks the active frame, focus and exact HTTPS path before opening it. The PR can advance between a check and the browser loading. The destination always shows GitHub's current revision.

Keep the same narrow model downstream. For each tool, configure an approved HTTPS origin and base path privately. Resolve a validated object identifier against that configuration. Use typed, bounded time parameters for dashboards. Test host confusion, redirects under company control, stale identities and cross-environment mistakes. Never pass an agent-supplied URL, arbitrary query, credentials or token to an external handler. [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security#15-do-not-use-shellopenexternal-with-untrusted-content) applies even to links that look familiar.

On a managed machine, test an authenticated work profile, a signed-out profile, cancellation, an expired match, a changed checkout and a PR updated while open. Verify return to the desk and confirm the next verified read reflects the remote change. This check needs the actual company configuration.
