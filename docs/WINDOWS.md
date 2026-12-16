# Garden Office for Windows

<img alt="Garden Office sprout in morning light" src="../desktop/assets/AppIcon.png" width="128" align="right">

Keep an office beside your editor without keeping a terminal open. Garden Office runs from a portable folder. It creates no installer, Start menu shortcut, login item or updater. You can also [launch the desktop viewer from source](DESKTOP.md#launch).

## Build a local copy

Start with the `prototype/atelier-3d` branch or its approved internal copy. Run `npm run` in the repository root and check for `windows:build` before installing anything.

Build on Windows with **Node.js 22.12 or newer**, npm, the Windows `tar.exe` utility and WebGL 2 support. The package uses the current Node architecture, either x64 or arm64. Run these in PowerShell from the repository root.

```powershell
npm run windows:check
npm run windows:build
```

The first command works across platforms. It stages the viewer in a temporary folder and checks that a separate Node process can deliver a synthetic event. No real hosts or settings are needed.

The second command builds on Windows. It installs [Electron Packager](https://electron.github.io/packager/main/) from the [isolated lockfile](../desktop/packaging/package-lock.json) with dependency scripts disabled. The first build needs access to npm and Electron downloads. It verifies the application files, local server, hook delivery and the [VS Code launcher](../editors/vscode/README.md) with a simulated editor. It never starts the desktop viewer, installs an extension or publishes a package.

Each build prints the paths to **Garden Office.exe** and a **ZIP** inside a fresh folder under `desktop/dist/`. It checks the ZIP entries against the original folder, extracts a temporary copy and compares both trees. Leave space for another copy of the application and ZIP. Save the **ZIP SHA-256** and **Application SHA-256** from the trusted build log. The app is unsigned. Use your organization's approval process if Windows blocks it or you want to distribute it.

To verify the packaged application resources against the same checkout, supply the full path to the executable.

```powershell
npm run windows:check -- "C:\Apps\Garden Office-win32-x64\Garden Office.exe"
```

This compares the unpacked application resources with the current source and checks the launcher handoff. Only run software from a source you trust. The check cannot authenticate a publisher or certify the executable.

## Optional offline launch check

Use the same checkout and a trusted native Node installation on an approved graphical desktop. For a transferred ZIP, verify `Get-FileHash -Algorithm SHA256 "C:\path\archive.zip"` against the trusted ZIP digest before extracting it. Pass the **folder containing the executable** and the **Application SHA-256** from the trusted build log.

```powershell
node scripts/check-package.mjs "C:\Apps\Garden Office-win32-x64" "<Application SHA-256>"
```

This checks the complete application tree, tests the VS Code handoff without an editor and opens a hidden copy of the unsigned development build with a temporary test bootstrap. It exercises the welcome view, Node picker, hook preview, waiting desk, companion, project switching and shutdown. A changed file or mismatched checkout stops the check. Use the original revision and line endings.

The diagnostic uses temporary profiles, simulated prompts and fictional projects. It leaves the original package untouched and installs no hooks or extensions. Windows may record application launches or update caches. Use a disposable test account or VM for stricter isolation.

## Open a project

1. Extract the ZIP or move the **entire application folder** to an approved location. For the VS Code extension, keep this folder outside all workspaces.
2. Open **Garden Office.exe**. The first launch opens a welcome view. Press **Ctrl+O** to choose your project, or pass the folder at launch.

   ```powershell
   & "C:\Apps\Garden Office-win32-x64\Garden Office.exe" --project "C:\Work\Garden Studio"
   ```

3. In the 3D studio, press **Ctrl+Shift+M** for a compact companion. Press **Alt** to reveal the menu and choose **View → Keep companion on top**. The sprout in the system tray shows when a request needs attention. **Ctrl+Shift+J** visits a waiting desk.

The app remembers window sizes and positions in Electron's user data folder. The [desktop guide](DESKTOP.md) explains the project shelf, notification privacy and OS requirements. The portable build does not register a Start menu shortcut, so system notifications may be unavailable. You can still use the sprout and in-app cues.

## Connect a host

The viewer includes its own runtime. A [host hook](CONNECT.md) needs a separate Node installation. Leave the app in its final location before copying any preview. The preview should point to a trusted `node.exe` and to `resources\app\observer\capture.mjs` in this package.

Garden Office checks standard local Node installation folders under Program Files and your local programs folder. It resolves version-manager links to the current binary. For other installations, press **Alt** and choose **File → Node for hooks…**. Choose a trusted native `node.exe`, review its resolved path, confirm and reopen **Connect a host**. The choice applies to new previews for this run only. Nothing is installed or launched by the picker.

If you replace or move the application folder or remove that Node version, regenerate the hook configuration and review it in the original host. Before removing the package, remove only Garden Office's hook entries from the hosts where you installed them.
