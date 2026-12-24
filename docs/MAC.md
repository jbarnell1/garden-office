# Garden Office for Mac

<img alt="Garden Office sprout in morning light" src="../desktop/assets/AppIcon.png" width="128" align="right">

Build the desktop app from an approved checkout of the 3D studio. The build uses the Mac's current Node architecture, creates a local `.app` and ZIP, and checks the finished application files. It does not request a certificate, sign, notarize, install, publish or launch the app.

Use **Node.js 22.12 or newer**, npm and a Mac with WebGL 2 support. On Apple silicon, check that `node -p process.arch` returns `arm64`. Use `x64` on an Intel Mac.

For a managed Mac beta, follow the [versioned Electron build brief](ELECTRON-BUILD.md). It separates public packaging from the private signing, notarization, DMG and native voice adapter work.

## Build

Use `main` or its approved internal copy. Run `npm run` in the repository root and look for `mac:build`. If it’s missing, check the branch before installing anything.

From that same directory, run

```sh
npm run mac:check
npm run mac:build
```

The first command runs on any supported development platform. It stages the runtime files under a temporary path with spaces, loads the local viewer and verifies a synthetic hook from a separate Node process. It leaves your projects and host settings alone.

The second command runs only on Mac. It installs [Electron Packager](https://electron.github.io/packager/main/) from the [separate build lockfile](../desktop/packaging/package-lock.json) with npm dependency scripts disabled. The first build needs access to the npm registry and an Electron runtime download. The app uses the same [pinned Electron version](../desktop/package.json) as the source launch. Built-in macOS tools convert the artwork to a Dock icon, check bundle metadata and CPU architecture, and create an archive. Leave temporary disk space for another copy of the ZIP and app.

Each build checks the ZIP entries against the app, extracts a temporary copy and compares both trees. Keep the **ZIP SHA-256** and **Application SHA-256** from the trusted build log alongside the revision and architecture in your internal review record. The two output paths are in a fresh folder under `desktop/dist/`. **Managed Macs may block an unsigned build.** Follow your organization's software approval process. For distribution, review [signing and notarization](https://www.electronjs.org/docs/latest/tutorial/code-signing).

Packager may warn that an optional `.icon` file is missing. [Packager checks that format separately from the regular Dock icon](https://github.com/electron/packager/blob/v20.3.1/src/mac.ts#L480-L519). Look for **Verified Garden Office Dock artwork (.icns)** in a successful build. It means the icon named in the app’s plist matches the generated artwork byte for byte.

To compare a built app with the same checkout, pass its full path.

```sh
npm run mac:check -- "/path/to/Garden Office.app"
```

## Optional offline launch check

Use this on the approved **unsigned development build** from the same checkout and Node architecture, before signing. It needs a graphical desktop and a trusted native `node`. No separate Electron installation is required. If your review starts with the ZIP, compare `shasum -a 256 "/path/to/archive.zip"` with the trusted ZIP digest before extracting it through your approved process.

Use the **Application SHA-256** from the trusted build log as the second argument. The command accepts an app directory only.

```sh
node scripts/check-package.mjs "/path/to/Garden Office.app" "<Application SHA-256>"
```

1. **Check the application.** The script compares the entire tree with the approved digest and verifies a private copy. A digest mismatch can mean changed files, broken framework links or different executable permissions. Stop and check the original build. A checksum alone cannot authenticate a publisher.
2. **Check the checkout.** The private copy must match the source, plist, executable architecture and icon. A synthetic hook runs in a disposable profile. Use the exact source revision and line endings used by the build.
3. **Exercise the app.** The copied executable runs the original desktop entry through a temporary test bootstrap. It opens the welcome view, checks the Mac title bar and opaque edges, selects Node for a preview and visits a waiting desk. Folder and file selections are simulated. Login settings, the tray and real notifications stay out of the test.
4. **Confirm shutdown.** The check switches projects, reloads the studio, verifies that the old request was cleared and removes its private copy. If step 3 stops, check application approval and WebGL 2 support before trying again.

The script uses temporary app storage, loopback traffic and fictional projects. It never installs a hook, starts a host or edits the supplied app. The operating system may still record a process launch or update caches. Use a disposable test account or VM if your policy requires full isolation. For review without launching Electron, use `mac:check` above.

### What goes into the app

The [staging script](../scripts/desktop-payload.mjs) copies the desktop runtime, local server, observer, browser views, artwork, fonts and license notices. It excludes the repository history, package tooling, dependency directories, private settings and local demo recordings. Review changes to the runtime source and artwork directories before building, particularly in a customized checkout. Only distribute an approved revision.

The JavaScript files live under `Contents/Resources/app`. This lets a host launch the observer with ordinary Node. A hook command must never point to the Garden Office executable. Move the app to its final approved location **before** generating a hook preview. Regenerate the preview if you later move the app or replace Node.

## Open a project

1. Open **Garden Office** in Finder. The first window is an empty office that asks where you’re working today. It uses a private empty folder under Electron's app data directory. It never infers a project from Finder's working directory.
2. Use **⌘O** and choose one local project. Follow the [connection guide](CONNECT.md) for Claude Code, Codex or Copilot CLI. The Codex reader has a separate native picker under **File → Codex reader…**.
3. Use **⌘⇧M** to keep a [small companion](DESKTOP.md#keep-a-companion-beside-your-editor) beside your editor. Choose **Keep companion on top** from the sprout menu if you like. Press **⌘⇧J** in Garden Office to visit the first waiting desk. Approvals remain in the original app.

A normal launch returns to this folder. Clear **File → Reopen last project on launch** to forget it. [Resume for this project](DESKTOP.md#keep-watching-a-project) separately restores Claude’s read-only watch. To choose a specific local project from Terminal, run the following command with your installed paths.

```sh
"/Applications/Garden Office.app/Contents/MacOS/Garden Office" --project "$HOME/Work/Garden Studio"
```

**File → Open at login** is optional in the packaged app. Choosing it requests the change from macOS. Check **System Settings → General → Login Items** if macOS requires approval. When [macOS reports an automatic login launch](https://www.electronjs.org/docs/latest/api/app#appgetloginitemsettingsoptions-macos-windows), the welcome view opens without a project or reader. Login items can require a signed, notarized app.

### When a tool works only in Terminal

Finder launches do not normally read a shell profile. The packaged app looks in the usual system directories, `/opt/homebrew/bin`, `/usr/local/bin`, `/opt/local/bin` and `~/.local/bin`. It reads no shell initialization files. An existing hook continues to work regardless of whether a fresh hook preview is available.

If Node lives elsewhere, run `node -p process.execPath` in your usual trusted terminal. In **File → Node for hooks…**, press **⌘⇧G**, paste the absolute path, check the file and confirm. Then reopen **Connect a host**. This changes previews for the current run. The picker checks the program's name, native format and file identity. It cannot verify the publisher or Node version. No hook is installed by selecting it.

## Mac acceptance checks

| Try | Look for |
| --- | --- |
| Optionally run `npm run desktop:check` from source | This may download the development Electron runtime. It checks two temporary projects, a synthetic approval, companion mode, reload isolation and a clean exit. |
| Launch the built app from Finder | The sprout appears in the Dock and menu bar. On a fresh install, the welcome studio opens with no reader connected. |
| Resize the studio and drag the header | Traffic lights stay clear of controls. Clicking a project or link still works. |
| Toggle Reduce Transparency and Reduce Motion | The edges become opaque and the garden respects system motion preferences. |
| Pin, resize and unpin the companion | The full window returns to its own position. Move the companion to another display, disconnect it, then relaunch and check both windows are reachable. |
| Switch from one approved folder to another | A previous request cannot visit a desk in the new project. Notification consent starts off. |
| On an approved signed build, enable notifications outside quiet hours | A new background request shows a generic message. A stale click cannot open a replacement conversation. [Electron requires signing for Mac notifications](https://www.electronjs.org/docs/latest/api/notification). |

## Optional manual CI

The [macOS preview workflow](../.github/workflows/macOS.yml) runs only when requested. Choose a trusted 3D branch, tag or commit and either Apple silicon or Intel. The workflow uses read-only repository access and retains the unsigned ZIP as a GitHub Actions artifact for seven days. It publishes no release and uses no Apple credentials. GitHub [requires the workflow on the default branch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch) for manual dispatch. Use local builds when company policy disallows hosted artifacts.
