# Garden Office · downstream Electron build

**Contract revision 9** · macOS · upstream voice controls ready · approved capture adapter and signed distribution pending

Garden Office is a local desktop workspace for conversations with installed coding assistants. The 3D office shows people, projects and requests for attention. Provider tools keep their credentials, permissions and execution. Each person runs an independent app.

## Revision 9 · Terminal and intake acceptance

Use `npm run desktop:setup` in a clean checkout before verifying a finished bundle. Keep the pinned desktop lockfile. The unpacked runtime now includes selected xterm assets, licenses and the matching node-pty prebuild under `desktop/vendor`. Build and verify on a matching architecture. Verify the unsigned payload before signing. Confirm the Darwin `pty.node` and executable `spawn-helper` are present and signed with the correct nested code identity. Check signatures and launch after packaging and notarization. Do not disable library validation, add broad entitlements, enable accessibility capture or grant Full Disk Access for this feature. Report any required change for review.

Run `node scripts/check-terminal.mjs` and `node scripts/check-desktop.mjs --terminal` in a disposable workspace. On each supported managed Mac, test a clean install and rollback, Finder launch, shell profile and PATH, Unicode folders, Ctrl + backtick and alternative bindings, splits, interrupt, search, multiline paste review, close, quit and reopen. Check harmless approved CLI commands and a hook-enabled sample session returning to the right pane. Verify no input replay, no automatic message, no shell from a hosted page and no terminal output in diagnostics. Test missing helpers and a provider update. Keep actual paths, company configuration, code signing details and logs private. Report pass or failure by architecture and the imported commit.

## How the private repository follows this file

1. On each approved upstream import, compare `docs/ELECTRON-BUILD.md` with the last acknowledged copy. For a mirror, include this exact path in the internal CI change filter. For a snapshot, compare the file even when commit history is missing. Treat a missing file or an unknown revision as a review item. Keep this copy unchanged.
2. The private maintainer owns the workflow, signing configuration and release record. On a change, open a private review against the imported source. An import alone must never run a signing job. Recheck packaging and permission changes on Electron upgrades even when this brief is unchanged.
3. Record the outcome below in a **separate private file**. Relay only the generic result or proposed amendment upstream. Upstream updates this document and increments the revision for changed requirements. A written request records intent. Only a receipt records implementation.

## First delivery · signed Mac beta

- Use a reviewed checkout and a trusted macOS runner. Pin the [runtime](../desktop/package.json) and [packaging dependencies](../desktop/packaging/package-lock.json) from that checkout. Keep certificates, keychain setup, runner names, team identifiers, release locations and organization-specific configuration private. Give signing credentials only to the protected release job.
- Set a stable private bundle ID before packaging. The public default is `com.github.jbarnell1.garden-office`. Patch the single source `desktopId` in [desktop-payload.mjs](../scripts/desktop-payload.mjs) in the private build so [Packager](../scripts/desktop-build.mjs) and [verification](../scripts/mac-check.mjs) agree. Verify helper identifiers too. Keep the JavaScript payload unpacked for the external Node observer. Preserve Electron renderer sandboxing, context isolation and provider trust checks.
- Follow [Mac builds](MAC.md) with native Node 22.12+ per target architecture. Run `npm run mac:check`, `npm run mac:build` and the unsigned app checks before signing. Keep the original digest for that step. Test a fresh install and an upgrade separately, including stored project choices, CLI discovery from Finder, hooks at the final install path and a fictional conversation.
- For direct DMG distribution, confirm access to a **Developer ID Application** identity and Apple notarization for the chosen team. Check any profile requirements against actual restricted capabilities. Sign nested components and the app with an Electron-aware signing tool, hardened runtime and secure timestamps. Inspect final entitlements individually. Use only the runtime exceptions needed by the pinned Electron build. Package and sign the DMG, submit for notarization, review the result and staple the ticket. See [Electron signing](https://www.electronjs.org/docs/latest/tutorial/code-signing) and [Apple notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution).
- Verify the installed app with `codesign --verify --deep --strict --verbose=2` and `spctl --assess --type execute --verbose=4` followed by the app path. Run `xcrun stapler validate` on the DMG. Test a downloaded copy on a clean managed Mac. Record the final DMG SHA-256 separately from the unsigned checks. Retain the previous approved DMG for rollback.

## Revision 8 · signing in through your company

Connected workspaces can now follow a sign-in to another address, such as Okta, and open the window it needs. No Apple entitlement is added. This replaces the revision 5 advice to keep a site on **browser** only because it uses single sign-on. The approval to embed a site is still yours.

- **It works with no configuration.** When a site hands over to an unfamiliar sign-in page, a native question names the exact address. Nothing is sent there until the person chooses **Continue here**. Work and Personal remember that address in `garden-sign-in.json`, which holds addresses only. **Forget sign-in** clears it.
- **You can decide instead.** Add `signIn` to a site rule in [desktop/sites.mjs](../desktop/sites.mjs) with exact HTTPS origins. People are then never asked, and every other sign-in page is refused, including one agreed to earlier. List each step, such as a separate MFA host. An empty list allows only the site itself, plus Atlassian’s account pages on Jira Cloud. **browser** still sends the whole site to the default browser.

```js
{ origin: 'https://github.com', service: 'github', mode: 'remember',
  signIn: ['https://login.example.invalid', 'https://factor.example.invalid'] }
```

- **Jira Cloud is built in.** Any `https://<name>.atlassian.net` address offers remembered sign-in and may load from `atl-paas.net`, `atlassian.com` and `ss-inf.net`, following [Atlassian’s published domains](https://support.atlassian.com/organization-administration/docs/ip-addresses-and-domains-for-atlassian-cloud-products/). A rule for your address still sets the mode, project keys and environment. If your policy doesn’t allow it, give the origin a rule with mode `browser`.
- **What a sign-in page may do.** While an agreed page is on screen it can load its own HTTPS scripts and frames, but not from numeric or local addresses. It may also ask a verifier on this computer, on the [six ports Okta documents](https://support.okta.com/help/s/article/okta-verify-loopback-ports-for-probing). Electron calls that permission `loopback-network`. Confirm the name on an Electron upgrade. Camera, microphone, downloads and opening other applications stay refused.
- **Pop-ups** are sandboxed windows in the same session with the real host in the title bar. Each page can have three. They close with it.

Run `node scripts/check-desktop.mjs --sign-in`. It needs OpenSSL for a throwaway certificate and uses made-up companies on the same computer. With approved test accounts, check your real provider: first sign-in, MFA, Okta Verify, a passkey, an expired session, **Cancel** and **Forget sign-in**. Rules that require a managed browser or a device certificate can still refuse the office window. Use **browser** for those sites.

## Revision 7 · reading pages from the project

No Apple entitlement or browser permission is added. Two request rules change.

- **Frames in the office window.** The office window used to refuse every frame. It now allows a frame, picture, style or script from the local server when [one rule](../desktop/policy.mjs) confirms the server is holding that exact page open. The page is sandboxed by response headers with no network access, and its scripts run only after a person chooses to. Keep the rule when patching session handlers. If your policy forbids running project HTML, return false from `officeRequest` for frames. Notes still open.
- **Two public services.** `claude.ai` and `chatgpt.com` join GitHub.com as built-in connected sites with optional remembered sign-in. A `claude.ai` page may load Anthropic’s asset hosts and a frame from `claudeusercontent.com`. If your organization doesn’t allow these services, give each origin a reviewed rule with service `claude` or `chatgpt` and mode `browser`. Links then open only in the browser.

Run `node scripts/check-desktop.mjs --documents` on the Mac runner beside the existing desktop checks. It opens a made-up note and a page that tries to leave.

## Revision 6 · looking round the office on foot

One browser permission is added, and no Apple entitlement. **Step inside** captures the mouse so moving it turns the view. The [session handlers](../desktop/main.mjs) allow Electron's `pointerLock` through [one rule](../desktop/policy.mjs): the page must be the main frame of the active window, on the trusted local launch address, showing an office at full size. The project picker, companion view, resting projects, connected workspaces and every other permission stay refused. Esc always gives the mouse back, and dragging looks around wherever capture is refused.

On an Electron upgrade, confirm that the permission is still named `pointerLock` and still reaches the request handler. On a managed Mac, check that Esc, Cmd+Tab and a notification each return the pointer, and that a refusal leaves dragging in place.

## Revision 5 · connected workspaces on a managed Mac

This extends revision 4. Keep its GitHub checks and add this matrix. No new Apple entitlement is requested. The public build has no company configuration. **Do not copy the private configuration or test receipts upstream.**

### Private build input

In the reviewed private import, replace the empty array in [desktop/sites.mjs](../desktop/sites.mjs) before staging and signing. The array below illustrates the shape with reserved, fictional origins. Keep the list in the private build process. Do not load it from a project, chat, page or runtime download. Anyone with the installed package can read these settings. Include no credentials.

```js
export const sites = siteRules([
  { origin: 'https://issues.example.invalid', service: 'jira', projects: ['SEAT'], mode: 'browser' },
  { origin: 'https://code.example.invalid', service: 'github', repositories: ['canopy/bookings'], mode: 'remember' },
  { origin: 'https://stage.example.invalid', service: 'argo', environment: 'staging', mode: 'temporary' },
  { origin: 'https://metrics.example.invalid', service: 'grafana', environment: 'production',
    mode: 'remember', assets: ['https://static.example.invalid'] }
])
```

- Start with **browser** (the default for a configured site) until embedding is approved. This requests the operating system’s default browser after confirmation. Check that it opens an approved work profile. **temporary** permits an isolated visit. **remember** also offers Work and Personal profiles partitioned by origin. GitHub.com retains its original default. Unlisted sites still have temporary visits. This configuration is **not** a global network allowlist. Enforce wider restrictions through the private main-process policy and managed network.
- Use unique canonical HTTPS origins, including nonstandard ports where needed. No paths, wildcards or trailing slash. Up to 32 sites and 32 entries per list. Use environment only for a dedicated origin, one of `production`, `staging`, `development`, `test`. Omit it on shared hosts. Use project keys and repository slugs only for sites with root-level standard routes. Duplicate mappings leave short references unresolved. Use full links for other deployments. GitHub Enterprise reference routing does not change the GitHub.com CLI status resolver.
- Each extra asset origin allows subresource requests, including scripts and APIs, within that site's session. Review it as trusted code. It cannot grant top-level navigation. Do not list identity providers as assets. Use `signIn` from revision 8. Keep **browser** where your provider requires a managed browser or the site needs frames from elsewhere. Never collect browser cookies or disable certificate, sandbox or host checks.
- Confirm that [the staged payload](../scripts/desktop-payload.mjs) includes the site policy, workspace modules and intake tool helper. Run `node --test test/connected-sites.test.mjs desktop/workspace.test.mjs test/conversation-codex.test.mjs`, `node scripts/check-desktop.mjs --workspace`, `npm run check:quality` and the Mac packaging checks above. The smoke test replaces the rules in its disposable process. Invalid private configuration should fail the private build. Import `desktop/sites.mjs` in private CI before packaging and assert the expected policy without printing its contents.

### Finder test matrix

Use the signed app, approved accounts and disposable work items. Repeat on a clean install and an upgrade. Compare the [fictional walkthrough](CONNECTED-WORKSPACES.md) with private results. Do not submit a review, transition an issue, sync a deployment or edit a dashboard during these checks.

| Test | Required result |
| --- | --- |
| Jira | A mapped issue opens the expected host and ticket. An unknown or ambiguous key stays text. Check SSO, cancel and browser fallback. |
| GitHub | Confirm enterprise short references independently of the GitHub.com checkout match. Verify the PR files and revision. |
| Argo CD | Test a staging app and a production link side by side. A query or link label cannot override the origin badge. Verify namespace and cluster on the site. |
| Grafana | Check dashboard UID, variables, panel, relative and absolute times. Ensure the intended data and styles load. Use the browser if required. |
| Continuity | Park four pages, check the fifth cannot replace one, move between desks and return to a scrolled page. Verify drafts, pointer and keyboard controls, reduced motion, display scaling and VoiceOver. Switch projects and confirm all views close. |
| Session separation | Test two sites and two profiles, restart, clear one with all its pages closed, verify unaffected profiles separately. Check VPN loss, SSO expiry, TLS failure and host lookalikes. |
| Maya | Use a planning request and an ordinary chat. Check CLI hints against Finder PATH. Verify Codex metadata with a supported provider and with MCP unavailable. No secrets, automatic actions or permissions inferred. Validate any approved private CLI or MCP adapters within their provider. |

Report pass, blocked or deferred per row in the private receipt. For a blocked site, fall back to browser mode, rebuild, retest and report only the generic capability gap. Roll back to the previous approved package if isolation or signed launch fails.

## Revision 4 · GitHub and links on a managed Mac

The [workspace window](BROWSER-HANDOFF.md) introduces a separate sandboxed web session inside the desktop window. No additional Apple capability is requested. Review network policy and site storage separately from signing and voice. Never import browser cookies, CLI tokens or provider credentials.

1. Run `node scripts/check-desktop.mjs --workspace` with desktop dependencies installed. This uses a disposable profile and simulated GitHub. Verify the packaged app includes both desktop workspace modules, the public link modules and styles. Repeat the interactive checks from Finder after a clean install and an upgrade.
2. Use an approved test repo. Choose **Changes → GitHub → Check PR → Review files on GitHub**. Verify the host, exact repository, number and account. Cancel once. Try again after a minute, after switching checkout and after a fresh check. A stale match must require another check. No review submission is required.
3. Preview a reply link with an unsent draft. Expand, resize, move between Retina and external displays, set aside, resume and close with Escape. Verify focus, draft, reduced motion and VoiceOver. Test project switch, companion mode, reload and quit. No page should cover another office or receive office commands.
4. Check **This visit** first. With approved test identities verify **Work** and **Personal** remain separate after restart. Check **Forget sign-in** for one, restart and confirm the other still works. Check cancellation, VPN offline, TLS failure, blocked pop-ups, Entra MFA and managed browser fallback. Verify camera, microphone, downloads and unapproved destinations stay blocked. Keep private URLs, screenshots, credentials and page contents out of upstream receipts.
5. Revision 5 extends persistent profiles to approved origins. The matched PR resolver covers GitHub.com only. Test private web links as temporary sessions only where permitted. If external sites are prohibited, disable them in the private build at the main-process boundary. For enterprise review, privately maintain exact approved HTTPS origins, separate partitions per origin and identity, the corresponding Git/CLI resolver and any narrowly reviewed sign-in redirects. Keep the displayed origin accurate throughout. Test redirects back, cancellation and cross-environment isolation. Never relax certificate checks, enable Node or grant provider access. Use the managed browser when sign-in policy requires it.

## Next delivery · push-to-talk dictation

**Private integration required.** Upstream ships the hold gesture, cancellation and editable draft in the [composer](../public/voice-controls.js). The public demo never mounts these controls. The packaged app requires an explicit native adapter for microphone input. It never selects the standalone browser recognizer. Downstream owns the feature switch, approved on-device transcriber, consent, native lifecycle, signing and managed Mac tests.

Expose an optional, frozen `window.gardenDesktop.dictation` via the trusted preload. Omit it when disabled. The [caller](../public/local-speech.js) expects `local: true` and three methods.

| Method | Native responsibility |
| --- | --- |
| `start(token) → Promise<boolean>` | Bind one random UUID to the current trusted sender and window. Ask for consent on this action only. Return true once listening locally. Reject simultaneous owners, missing local models and revoked permission. |
| `finish(token) → Promise<string>` | Stop capture immediately. Resolve once with final plain text, then discard the audio. The UI discards results after eight seconds. |
| `cancel(token) → void or Promise<void>` | Idempotently stop, discard pending results and invalidate even a start still awaiting consent. A late permission grant cannot restart a cancelled request. |

Validate the sender, main frame and ownership again on every call. A token alone grants no access. End capture on blur, navigation, suspension, close, renderer loss or a 60-second native timeout even if the renderer is unresponsive. Do not expose general IPC or any method that sends a message. Prefer native input so Electron media can stay denied. Run `node scripts/check-voice.mjs` with Playwright for the simulated composer, then repeat on the managed device with the production adapter.

| When enabled | Downstream requirement |
| --- | --- |
| Microphone capture | Enable [Audio Input](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.device.audio-input) in the hardened runtime (`com.apple.security.device.audio-input` set to true). Include `NSMicrophoneUsageDescription` in the app plist. Suggested copy is “Record your voice while you hold the microphone button to draft a message.” Request [microphone access](https://www.electronjs.org/docs/latest/api/system-preferences#systempreferencesaskformediaaccessmediatype-macos) on user action. |
| Apple `SFSpeechRecognizer` only | Add `NSSpeechRecognitionUsageDescription` and [request speech authorization](https://developer.apple.com/documentation/speech/asking-permission-to-use-speech-recognition). Check capability and profile requirements for the selected API and team. For local-only recognition require on-device support and stop if unavailable. |
| Local transcription without Apple Speech | Omit the Apple Speech request. Review the model source, licensing and packaging. Keep audio in memory and discard it after recognition or cancellation. |

The [private Electron session](../desktop/main.mjs) currently denies media. Signing alone cannot enable recording. If capture uses browser media, scope both permission handlers to microphone only, the active trusted local main frame and an explicit recording action. Deny camera, screen capture, unrelated frames and other offices. No capture from the public demo or during startup. Never silently fall back to sending audio off device.

Test allow, deny, revoke, unavailable hardware, interrupted recording, closing a chat, switching projects and quitting. End capture promptly. A late result must never enter another conversation. Show the editable transcript in the original composer. Require an explicit send. Keep audio and transcripts out of logs, crash reports, fixtures and shared artifacts. Verify keyboard chat still works when voice is unavailable.

## Private receipt template

```text
Contract revision and imported upstream commit
Private build reference and architecture (keep internal)
Signed DMG / notarization / clean install / upgrade / rollback
Connected workspaces by service / environment accuracy / four-page return / Maya evidence
Workspace isolation / PR checks / sign-in and forget / browser fallback / display and keyboard
Voice disabled or enabled, transcription path, permission and cancellation tests
Passed / blocked / deferred for each requirement, with evidence held privately
Generic deviation, proposed upstream change and expected compatibility
```

For a public handoff, share only the revision, public commit, pass or blocked summary and a sanitized change request. Never copy private build records into a public issue or log.
