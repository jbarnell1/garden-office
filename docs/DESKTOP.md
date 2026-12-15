# Garden Office on desktop

The optional desktop shell presents the same local viewer in a native window. Use the browser version if you prefer to skip Electron.

## Launch

Use Node 22.12 or newer for the optional Electron install. The browser edition needs Node 20 or newer.

From the repository root, run the following command with a local project folder. Omit `--project` and its value to open the default view.

```sh
npx electron@45.7.0 desktop/main.mjs --project "/path/to/your/project"
```

The first run can ask to download Electron through npm. To keep the binary installed in this checkout, use `npm install --no-save electron@45.7.0` and then `npm run desktop`. See [Electron installation](https://www.electronjs.org/docs/latest/tutorial/installation) for platform and download options. Subsequent launches with a locally installed Electron binary can run offline.

Use [the connection guide](CONNECT.md) to enable activity from a host. If a desktop launch lacks npm's Node executable path, generate the observer preview from the Node command line. The observer requires Node, so a hook must never launch the desktop executable.

Choose **File → Open project** or press **⌘O** on Mac and **Ctrl+O** on Windows or Linux. Pick a directory using the system dialog. Garden Office loads the new view before closing the old one. Closing the window stops its local viewer. Your agent sessions remain in their original hosts.

## Materials

On macOS, use **View → Translucent edges** to change the window material for this run. System **Reduce Transparency** takes priority, even if the menu item is checked. The window uses an opaque background on other platforms. See Electron’s [window material options](https://www.electronjs.org/docs/latest/api/base-window#winsetvibrancytype-macos) and [native theme preferences](https://www.electronjs.org/docs/latest/api/native-theme).

## Local boundaries

Each project opens in an isolated in-memory browser partition with cache disabled. Browser storage does not carry over when switching projects. The local server saves your studio preferences separately on disk. The shell limits page requests to the local launch URL and its resources, blocks downloads and child windows, and permits clipboard writes for copying text from the viewer. It does not expose the filesystem or agent controls to the page. The native project picker returns a selection to the desktop process. The page receives only the outcome.

The main entry is an ES module. The [sandboxed preload](https://www.electronjs.org/docs/latest/tutorial/esm#sandboxed-preload-scripts-cant-use-esm-imports) is deliberately a plain script. It exposes the platform, native folder picker and material toggle through `window.gardenDesktop`.

## Verify

Run `node --test desktop/policy.test.mjs` to check launch paths, origin restrictions and transparency preferences without a GUI.

Before distributing a native build, try switching between two projects and canceling the picker. Verify that the original host remains usable after closing the viewer. On Mac, compare dark and bright desktops, then toggle **Reduce Transparency** while the app is open and confirm that the window becomes opaque.
