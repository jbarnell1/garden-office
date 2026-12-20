# Garden Office · downstream Electron build

**Contract revision 4** · macOS · upstream voice controls ready · approved capture adapter and signed distribution pending

Garden Office is a local desktop workspace for conversations with installed coding assistants. The 3D office shows people, projects and requests for attention. Provider tools keep their credentials, permissions and execution. Each person runs an independent app.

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

## Revision 4 · GitHub and links on a managed Mac

The [workspace window](BROWSER-HANDOFF.md) introduces a separate sandboxed web session inside the desktop window. No additional Apple capability is requested. Review network policy and site storage separately from signing and voice. Never import browser cookies, CLI tokens or provider credentials.

1. Run `node scripts/check-desktop.mjs --workspace` with desktop dependencies installed. This uses a disposable profile and simulated GitHub. Verify the packaged app includes both desktop workspace modules, the public link modules and styles. Repeat the interactive checks from Finder after a clean install and an upgrade.
2. Use an approved test repo. Choose **Changes → GitHub → Check PR → Review files on GitHub**. Verify the host, exact repository, number and account. Cancel once. Try again after a minute, after switching checkout and after a fresh check. A stale match must require another check. No review submission is required.
3. Preview a reply link with an unsent draft. Expand, resize, move between Retina and external displays, set aside, resume and close with Escape. Verify focus, draft, reduced motion and VoiceOver. Test project switch, companion mode, reload and quit. No page should cover another office or receive office commands.
4. Check **This visit** first. With approved test identities verify **Work** and **Personal** remain separate after restart. Check **Forget sign-in** for one, restart and confirm the other still works. Check cancellation, VPN offline, TLS failure, blocked pop-ups, Entra MFA and managed browser fallback. Verify camera, microphone, downloads and unapproved destinations stay blocked. Keep private URLs, screenshots, credentials and page contents out of upstream receipts.
5. The upstream persistent profiles and matched PR resolver cover GitHub.com only. Test private web links as temporary sessions only where permitted. If external sites are prohibited, disable them in the private build at the main-process boundary. For enterprise review, privately maintain exact approved HTTPS origins, separate partitions per origin and identity, the corresponding Git/CLI resolver and any narrowly reviewed sign-in redirects. Keep the displayed origin accurate throughout. Test redirects back, cancellation and cross-environment isolation. Never relax certificate checks, enable Node or grant provider access. Use the managed browser when sign-in policy requires it.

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
Workspace isolation / PR checks / sign-in and forget / browser fallback / display and keyboard
Voice disabled or enabled, transcription path, permission and cancellation tests
Passed / blocked / deferred for each requirement, with evidence held privately
Generic deviation, proposed upstream change and expected compatibility
```

For a public handoff, share only the revision, public commit, pass or blocked summary and a sanitized change request. Never copy private build records into a public issue or log.
