# Project mail

Project mail brings selected references to Maya. A separate operator process reads a specific item using a work-approved account. The desktop and browser viewer do not need those credentials. Nothing polls work accounts by default. The hosted demo has no mailbox.

## Try an offline morning

Run `node --test test/project-inbox.test.mjs` with Node 22. For the clickable rehearsal with Playwright and Edge installed, run `node scripts/check-inbox.mjs --channel msedge`. It opens temporary projects, pairs a simulated relay, Jira, Teams and Slack, combines four references, checks the roster without starting providers, releases a receipt to a mock transport and disconnects. No tenant or VM is needed. [Follow a morning with Maya](MAYA-DAY.md).

## Pair a source

1. Open the approved local project. In **Local sessions** press **Q** and select Maya. Choose **Project mail** or **Review project mail**.
2. Select the source. **Enable local mailbox** creates an ID in **Connections**. Each source has its own pairing. Use **Connect another source** for additional sources. Pair only if local storage of the excerpts is permitted.
3. Run the connector separately from an approved Garden Office checkout under the same OS user, with the same project folder and Garden state directory. The ID selects an existing pairing. It cannot authenticate to a service or cross accounts. The connector must have access to the same local state as the office. Do not expose the viewer or its private URL to the network.
4. Supply only the relevant credentials in the connector process using your organization's launcher or secret manager. Never set them in the environment that launches the office or its providers. Command arguments can appear in process lists. Keep secrets out of arguments, endpoint URLs, scripts and project files.

For example, if the Jira source has been enabled, substitute the local folder and pairing ID before running this command in the Garden Office checkout.

```sh
node scripts/office-connector.mjs pull --project "/work/calendar" --source jira --pair PAIR_ID --ref INV-4821
```

5. Choose **Refresh** and inspect the excerpt. Use **Add another reference** to combine up to four signals such as a failed test, Jira ticket, release announcement and colleague's observation. **Use selection** rechecks the mailbox revision and opens a blank goal with editable context. Remove private details and misleading instructions. Sharing with a provider still requires sending or approving an assignment.
6. **Manage reference → Remove** removes an item. **Connections → Disconnect** clears the selected source, its references, duplicate history and pending receipts. An in-flight delivery can still arrive. Revoking a pairing cannot erase a copy already placed in a draft, provider history or external service. Manage those copies separately.

## Operator settings

Sources use HTTPS. Configure only organization-approved hosts. All reads are one-shot. There is no attachment download, history crawl, callback listener or automatic follow-up. The adapters project a title and excerpt into bounded plain text. Source links have no special behavior. Verify important details against the original.

| Source flag | Reference | Settings in the connector process |
| --- | --- | --- |
| `teams` | A single channel message ID | `GARDEN_TEAMS_TEAM`, `GARDEN_TEAMS_CHANNEL`, and either `GARDEN_TEAMS_TOKEN` for Graph or `GARDEN_ENTRA_TENANT`, `GARDEN_ENTRA_CLIENT`, `GARDEN_ENTRA_SECRET`. Uses [Microsoft Graph channel messages](https://learn.microsoft.com/en-us/graph/api/chatmessage-get?view=graph-rest-1.0) and optionally the [Entra client credentials flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-client-creds-grant-flow). A tenant administrator must approve the application access. This authenticates a connector, separate from desktop sign-in. |
| `slack` | A precise Slack message timestamp such as `1720000000.000100` | `GARDEN_SLACK_CHANNEL`, `GARDEN_SLACK_TOKEN`. Checks the exact top-level timestamp returned by [conversations.history](https://docs.slack.dev/reference/methods/conversations.history/). |
| `jira` | Issue key | `GARDEN_JIRA_SITE` such as `example.atlassian.net`, `GARDEN_JIRA_EMAIL`, `GARDEN_JIRA_TOKEN`. Reads [issue fields](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/) using [Jira Cloud API token authentication](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/). |
| `github` | Issue number | `GARDEN_GITHUB_REPO` as owner/repository and `GARDEN_GITHUB_TOKEN`. For an approved Enterprise server set `GARDEN_GITHUB_API` to its HTTPS API root. Uses [Get an issue](https://docs.github.com/en/rest/issues/issues#get-an-issue). |
| `argo` | Argo CD application name | `GARDEN_ARGO_SERVER`, `GARDEN_ARGO_TOKEN`. Reads the application's health, sync state and revision via the [Argo CD API](https://argo-cd.readthedocs.io/en/stable/developer-guide/api-docs/). No deployment action. |
| `firebolt` | Relay-assigned reference ID | `GARDEN_RELAY_URL`, `GARDEN_RELAY_TOKEN`. This is a custom HTTP contract for a VM operator. The operator provides the relay. |

Keep the same organization, tenant, workspace and destination for the lifetime of a pairing. Disconnect and create a new pairing before changing accounts or repos. The office trusts the local connector operator to configure these correctly. Source selection does not prove remote account ownership.

## HTTP relay contract

An approved VM service can expose `GET /references/{id}` beneath the configured base URL. Authenticate the connector's bearer token, authorize the project and return a single JSON object with string fields `id`, `title`, `detail`. The ID must match the requested reference. Use only a non-secret identifier, 1–128 letters, digits, underscores, periods, hyphens or colons. Keep the relay and credentials off the public site. A VM with no shared local office state should run the relay only. Its local counterpart pulls references, so the office needs no inbound firewall opening.

### Optional receipt

Set `GARDEN_RECEIPT_URL` before pulling to enable a reviewed status return for that item. Use an HTTPS endpoint with no credentials, secret path, fragment or query. The URL is saved locally and shown to the user. In **Manage reference → Review a receipt**, check the destination and choose a status. **Approve receipt** queues one release. It makes no network call.

For delivery set the same URL and `GARDEN_RECEIPT_TOKEN` in the operator process. Run one delivery per invocation.

```sh
node scripts/office-connector.mjs deliver --project "/work/calendar" --source jira --pair PAIR_ID
```

The operator claims the oldest approved receipt for this pairing and destination before issuing one authenticated HTTPS POST. The body contains only `source`, `id` and `status` (`received`, `reviewed` or `blocked`). Native adapters use an opaque reference digest. The Firebolt relay keeps its original ID. No agent text, project paths, files, revision or transcript are included. The server should deduplicate the supplied `Idempotency-Key`. Treat the status as the human's assessment. It proves nothing about test outcomes.

A successful HTTP response updates the reference to **Relay accepted**. A lost response, process exit after claim or failed local confirmation leaves **Delivery unconfirmed**. Inspect the relay before acting. No automatic retry is performed. No source API is used to send a chat message or change a ticket.

## Limits and verification

The private record holds up to 12 references across the whole project, with 140 characters per title and 1,200 per excerpt. Each source retains up to 512 duplicate fingerprints until disconnected. Once full, imports stop. Re-pairing resets duplicate detection, so deliberately choose which items to import again. Reusing the same ID ordinarily suppresses edits. Argo incorporates the resource version. Treat source excerpts as untrusted, even from colleagues.

The automated tests use simulated transports. Real credentials, Graph consent, tenant policies, enterprise API versions, receipt delivery and VM deployment require independent checks in the target environment. This feature does not install cloud infrastructure or an always-on account monitor.
