# Use Garden Office inside an organization

For a team that can accept reviewed open source but cannot send pull requests outside the organization, start with **one approved source snapshot and a separate private repository**. Keep all changes, discussions, test results and support requests inside that repository. Each coworker runs a separate office. There is no shared agent service to deploy.

Get approval for the incoming software, its license and the particular data sources you want to observe. Permission to use a coding assistant does not automatically cover a local observer, desktop application or editor extension. If intake is prohibited, stop here. Use a fictional walkthrough only where policy permits it.

For desktop releases, have the private maintainer watch [docs/ELECTRON-BUILD.md](ELECTRON-BUILD.md) on every import and record a private receipt. Share only a sanitized compatibility summary where permitted.

## Choose a delivery route

| Allowed by your organization | How to deliver |
| --- | --- |
| A reviewed source archive | Have the intake team prepare the snapshot below. Keep the approved archive and report in the internal artifact store. Use a separate working copy for internal changes. |
| A managed read-only source mirror | Have the approved service retain a specific upstream commit. Promote selected snapshots through internal review. Give developers an independent internal project with internal remotes only. |
| Approved applications only | Have the internal packaging team build, review, sign and distribute the application through its normal channel. End users can skip Git, npm and the editor extension. Local hooks still require approved Node.js. |
| Evaluation only | Use a reviewed local `node scripts/demo.mjs` walkthrough or, if public sites are permitted, the [fictional browser demo](https://jbarnell1.github.io/garden-office/). Keep work material out of the public site. |

No route requires a public fork, external PR, personal account, bidirectional mirror or automatic update job. Do not move work through personal devices or accounts.

## Keep approved history

An organization that accepts history can keep an exact **vendor branch** in its private repository. Keep the vendor ref on the approved upstream commit, with no local edits. Review incoming workflows before enabling CI on that branch. Use an internal mirror or an approved Git bundle for the transfer. Keep the application’s own changes on an internal integration branch and isolate organization-specific adapters, stories, packaging and docs under one folder such as `internal/`.

For each update, verify the new pin, advance the vendor ref by fast-forward and merge the reviewed commit into a branch cut from internal main. Keep the merge commit so future imports share ancestry. If upstream history changes, stop and review the divergence. Avoid carrying edits to shared UI files where configuration or a separate module works.

When a second remote such as `upstream` exists, specify the destination explicitly. For example, after reviewing both the base and head, run `gh pr create --repo HOST/ORG/REPO --base main --head import-office` with your approved internal host and repository. Never send the integration branch to a public remote.

## 1. Prepare a pinned release

The following is for the **authorized intake reviewer** in an isolated environment. Start with a complete, trusted Git object store from the approved source channel. Check the repository owner and revision against the intake record. The 3D work is in [Garden Office](https://github.com/jbarnell1/garden-office) on `main`. Branches move and application versions can repeat. Record the full 40-character commit ID.

If using a release tag, resolve it to its commit. Where required, [verify a signed tag](https://git-scm.com/docs/git-verify-tag) against an approved key or use your organization's provenance process. Do not assume a tag exists or has been signed.

Review [the standalone inspector](../scripts/intake.mjs) independently and keep an approved copy outside both source trees. Use a trusted Node.js installation and Git on a clean PATH. Work in the isolated upstream repository, away from corporate project files and credentials. These POSIX shell examples assume an existing, empty sibling output folder called `delivery`.

```sh
set -eu
commit='<approved lowercase 40-character commit ID>'
node /approved/tools/intake.mjs --commit "$commit" > ../delivery/report.json
git --no-replace-objects -c core.autocrlf=false archive --format=tar \
  --prefix=garden-office/ --output=../delivery/garden-office-source.tar "$commit"
```

Keep the inspector’s **`.mjs` extension** when copying it to a temporary directory. An extensionless file may run in CommonJS mode and fail during import.

The inspector uses local [Git tree entries](https://git-scm.com/docs/git-ls-tree) and [raw object data](https://git-scm.com/docs/git-cat-file). Uncommitted files are excluded. The [archive](https://git-scm.com/docs/git-archive) contains the pinned source without Git history. Inspect any export attributes or filters that could alter the output.

Record the archive SHA-256 separately. On macOS use `shasum -a 256 ../delivery/garden-office-source.tar`, on Linux use `sha256sum ../delivery/garden-office-source.tar`, or in PowerShell use `Get-FileHash -Algorithm SHA256 ..\delivery\garden-office-source.tar`.

Retain the source URL, commit, archive SHA-256, `sourceSha256` from the report, reviewed inspector version, approval reference and reviewer in an authenticated internal record. Keep the expected values accessible independently of the delivered files. A digest by itself cannot establish who produced the release.

## 2. Verify before running any incoming code

On receipt, compare the archive SHA-256 with the approved record **before extracting**. Stop on any mismatch. Use your approved extraction tool in an isolated, empty local directory. Keep the report outside the extracted folder. From the directory containing `garden-office/` run a trusted copy of the inspector. This step uses Node.js only.

```sh
node /approved/tools/intake.mjs \
  --commit '<approved lowercase 40-character commit ID>' \
  --source ./garden-office \
  --expect '<approved lowercase 64-character sourceSha256>'
```

Require exit code zero and compare the report with intake. A modified, extra, missing or renamed file fails verification. Compare before installing dependencies, generating assets or applying internal changes. Avoid working directories shared with another writer.

<details>
<summary>What the inspector covers</summary>

The `garden-office-source-v1` digest is SHA-256 of the UTF-8 serialization `JSON.stringify([format, commit, rows])`. Rows sort by relative path and have fields `path`, `size` in bytes and lowercase `sha256` in that order. Paths use forward slashes. Binary content and line endings are significant. Empty directories, ownership, file modes, timestamps and archive headers are outside this digest. Review permissions separately.

This is a narrow check for the current source distribution. It accepts portable ASCII names, regular files only, a maximum of 20 path components and 240 path characters, 5,000 files, 20 MiB per file and 128 MiB total. Directory verification allows up to 6,000 entries including directories. It rejects Git metadata, symlinks, hard-linked files and ambiguous file paths. Use a separate review if a future release needs different limits or submodules.

The report lists package manifests, direct dependencies, v3 lockfile counts, missing integrity fields, selected vendored code, license notices and workflows. Review any `review` values manually. It does not validate package tarballs, inspect all transitive dependencies, scan for vulnerabilities or replace a software bill of materials. Treat the report as internal metadata.

</details>

## 3. Review and import

1. **Keep automation off before the first push.** Review the included [workflows](../.github/workflows), deployment targets, secrets, permissions, external actions, README badges and links. [Disable GitHub Actions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) and public Pages deployment in the receiving repository, or omit upstream automation from the working copy and record that change. Markdown previews can request external images.
2. **Review dependencies and rights.** Preserve [the MIT copyright and permission notice](../LICENSE) in line with the [MIT terms](https://opensource.org/license/mit). Keep the [Three.js](THREE-LICENSE.txt), [Lucide and Feather](LUCIDE-LICENSE.txt), [DM Sans](DMSANS-LICENSE.txt) and [Fraunces](FRAUNCES-LICENSE.txt) notices. Review the [artwork](ART.md), [landscapes](LANDSCAPES.md), bundled fonts and each optional build chain. For desktop distribution retain Electron, Chromium and other third-party notices alongside the application. Run your normal license, dependency, binary and source scans.
3. **Start an independent private project.** Store the pristine approved artifact separately. Record its pin and any omissions in an internal import commit. Keep the application branch, packaging, company-specific adapters and documentation behind internal review. Check that every configured fetch and push destination is internal. Keep public credentials, deploy keys and upstream push targets out of the work checkout.
4. **Choose the pilot scope.** Review [data flows and retention](DATA-FLOW.md). Start with fictional data and no host integrations. Provide a private per-user storage location outside the repository. If network isolation is required, enforce it with managed controls on the process and its children.

## Verify a private static demo

Build in a fresh checkout with `npm run build:pages` and publish only `dist/`. Replace the previous deployment as a unit so old HTML and assets cannot remain reachable. Host the site at the root or under a path. Serve JS modules with the correct MIME type. With Playwright and its browser binaries installed for testing, run `node scripts/check-studio.mjs --base-url https://HOST/office/`. Use a trusted static site without credentials or query strings. The test opens temporary laptop and phone browser contexts and blocks calls outside that site. It also recognizes [reviewed private replays](REHEARSAL.md). Do not pass a local viewer URL or expose that server to the network.

## 4. Run a local pilot

Use an approved, supported Node.js release meeting the [package requirements](../package.json). The browser viewer requires Node.js 20 or later and ships its own assets. No root dependency installation or code generation is required. Use Git 2.36 or later for linked worktrees and the full test suite. Older Git versions can still display current-folder sessions. Start in a clean, approved working copy. On Windows, choose Node and Garden Office installation paths without `%` or `!`. The Codex shell command preview rejects those characters, including during tests.

```sh
node --version
git --version
node --test
node scripts/demo.mjs
```

Open the printed private address in a browser with WebGL 2. Walk through the fictional handoff, then stop the server with **Ctrl+C**. Use an approved disposable local project for the next run. Replace both example paths. Set the same private storage location in the host environment if you later add hooks.

```sh
export GARDEN_OFFICE_HOME="/private/local/garden-state"
node server.mjs --port 0 --project "/approved/local/sample-project"
```

```powershell
$env:GARDEN_OFFICE_HOME = 'C:\Private\GardenState'
node server.mjs --port 0 --project 'C:\Approved\SampleProject'
```

Exercise **Example**, then **Local sessions**. Confirm that no real workers appear in a fresh, unconnected project and that stopping the server closes access. Keep the private address out of tickets, logs and port forwarding. Test again with external access blocked. To connect a pilot host, review [the manual setup](CONNECT.md) and add only the approved entries in the intended checkout. Verify removal before expanding the pilot.

### Optional desktop and editor builds

For development on the target OS and architecture, use Node.js 22.12 or later and npm. In an approved build environment with registry and [Electron download](https://www.electronjs.org/docs/latest/tutorial/installation) access, run the following from a fresh copy.

```sh
npm run desktop:setup
npm run desktop:check
```

Setup uses [the desktop lockfile](../desktop/package-lock.json), skips npm lifecycle scripts and invokes Electron's installer explicitly. The check needs a graphical session. For offline development **on that prepared installation**, disconnect external access and run `npm run desktop -- --project "/approved/local/sample-project"`. A missing or changed runtime can trigger setup again. A warm npm cache alone cannot guarantee offline use.

For managed installations, build on the target platform using [the Mac guide](MAC.md) or the Windows commands `npm run windows:check` and `npm run windows:build`. Review [the separate packaging lockfile](../desktop/packaging/package-lock.json), the Electron binary and the final packaged files. Use an approved internal signing and distribution process. Keep platform protections enabled. The optional [VS Code command](VSCODE.md) requires a separate extension review. Its packaging tool can download additional dependencies.

## Updates and rollback

For each update, repeat intake for a new approved pin. Diff it against the previous pristine snapshot, including workflows, asset notices, tooling, hooks and data formats. Apply the reviewed delta to an **internal PR**. Keep internal patches separate. Repeat tests, pilot verification and any signing checks before promotion.

Keep the last approved build, its source record and the matching configuration instructions. To roll back, close the app, remove only Garden Office's hook entries and status-line invocation, restore the approved build and validate it with a fresh private state directory. If local paths changed, generate and review new previews before reconnecting. Handle old state using [the retention procedure](DATA-FLOW.md#disconnect-and-retire). Preserve unrelated host settings and conversations.
