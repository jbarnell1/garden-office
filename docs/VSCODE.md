# Open a project from VS Code

The optional [Garden Office extension](../editors/vscode) adds one command to desktop VS Code. Use it to move from a trusted workspace to the same project in the [desktop app](DESKTOP.md). You can keep coding in your usual editor and handle approvals in the original host.

## Build a local VSIX

Use a reviewed checkout of `prototype/atelier-3d` or its approved internal copy and Node.js 22 or newer. From the repository root, run the following commands. The second command uses Microsoft’s [VS Code extension packager](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) and may download the tool and its build dependencies from your configured npm registry.

```sh
cd editors/vscode
npm exec --yes --ignore-scripts --package=@vscode/vsce@4.1.1 -- vsce package --no-dependencies
```

The resulting `garden-office-0.2.0.vsix` contains the launcher, its manifest, README and MIT license. It has no runtime dependencies. This command creates a local unsigned package. It does not publish it or install it into VS Code.

Use VS Code 1.90 or newer. If your organization permits a local extension, choose [Extensions: Install from VSIX](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_install-from-a-vsix) and review the package. Keep publisher and workspace trust protections in place. If sideloading is restricted, use your approved distribution channel or open the desktop app directly.

## Visit the office

1. Open a trusted local folder. From the Command Palette, choose **Garden Office: Open Project**. A multi-root workspace asks you to choose a single folder by path.
2. Choose your installed **Garden Office.app** on macOS or **Garden Office.exe** on Windows. Keep the complete unpacked desktop distribution outside every folder in the workspace. A source checkout, script or generic Electron runtime will not work.
3. Review the resolved folder and application paths. Choose **Open Project**. To change your selection, choose **Choose Another App**. The launcher remembers the application in memory until this extension host reloads. Each launch still requires review.
4. Inside the office press **⌘K** or **Ctrl+K** to [find a worker, ticket or worktree](GUIDE.md#find-a-desk). If this is your first visit, open **Connect a host** to review the [optional integrations](CONNECT.md).

Each launch starts a separate viewer. To keep several projects on [one campus](DESKTOP.md#project-campus), open the first from VS Code, then use **⌘O** or **Ctrl+O** inside that viewer to open the others.

To assign your own shortcut, search for `gardenOffice.openProject` in Keyboard Shortcuts. The extension registers no default keybinding. The command accepts no arguments.

## Optional Copilot activity

Opening a folder and observing a session are separate choices. For an approved local Copilot session, review the [version-dependent hook preview](CONNECT.md#copilot-in-desktop-vs-code). The editor and CLI can share one checkout's existing configuration. Verify delivery one client at a time. The launcher itself never reads chat activity.

## Boundaries

- The command runs in the [local UI extension host](https://code.visualstudio.com/api/advanced-topics/extension-host). [Restricted Mode](https://code.visualstudio.com/api/extension-guides/workspace-trust), remote windows, virtual workspaces and network file URIs are unsupported. If a workspace mixes local and remote roots, the whole command stays unavailable.
- Garden Office receives only `--project` and the selected folder’s canonical path as separate launch arguments. The launcher never searches the workspace for an executable, runs a shell, reads editor or terminal content, installs hooks, changes settings or contacts a service. The desktop app can still show activity from checkouts already linked in that project.
- The launcher checks the expected application layout and checks the chosen paths again before opening. These checks cannot authenticate a software publisher. Select only an installation you trust. Re-select the application after replacing or moving it.

## Verification

From the repository root, run `node --test test/vscode.test.mjs test/vscode-package.test.mjs`. Tests use disposable folders, simulated native applications and a fake VS Code interface. They check command registration without opening an editor.

After building the VSIX, run `node scripts/check-vsix.mjs` on Mac or Windows. The built-in ZIP reader checks the archive entries and compares the manifest, launcher files, README and license with the checkout. The script prints the SHA-256 digest. This step requires no VS Code installation.

### Optional installation check

On a computer approved for local VSIX installation, supply the full path to the trusted [VS Code CLI](https://code.visualstudio.com/docs/configure/command-line). For a standard Mac installation, run

```sh
node scripts/check-vsix.mjs --cli "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
```

For a standard machine-wide Windows installation, run

```powershell
node scripts/check-vsix.mjs --cli "C:\Program Files\Microsoft VS Code\bin\code.cmd"
```

The check verifies temporary user data and an empty extension directory, installs the local VSIX there, compares the installed version, manifest and executable files, then removes the temporary profile. It opens no workspace and never invokes **Open Project**. [Portable mode](https://code.visualstudio.com/docs/setup/portable) can override isolation flags, so the script refuses it. If policy or CLI behavior prevents verification, use the static check.

The disposable profile turns off telemetry and automatic updates. VS Code can use [other online services](https://code.visualstudio.com/docs/configure/telemetry#_managing-online-services). Use an approved offline environment for strict network isolation.

For a manual check in an approved development profile, try two local roots with identical names. Cancel the first review. Choose the second folder and verify the correct project opens. Check that an untrusted or remote workspace cannot launch it.
