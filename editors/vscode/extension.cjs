const { homedir } = require('node:os')
const { basename } = require('node:path')
const { fromUri, root, installation, launch, macApp, windowsApp } = require('./local.cjs')

function folders({ workspace, env, UIKind }) {
  if (workspace.isTrusted !== true || env.remoteName !== undefined || env.uiKind !== UIKind.Desktop)
    throw new Error('Local workspace required')
  const file = workspace.workspaceFile
  if (file && file.scheme !== 'untitled') fromUri(file)
  if (!workspace.workspaceFolders?.length) throw new Error('Choose a project folder')
  return workspace.workspaceFolders.map((folder) => fromUri(folder.uri))
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

async function selectProject(ui, roots) {
  if (roots.length === 1) return roots[0]
  const options = roots.map(({ folder }) => ({ label: basename(folder) || folder, detail: folder }))
  const choice = await ui.showQuickPick(options, {
    title: 'Garden Office',
    placeHolder: 'Which project would you like to open?',
    matchOnDetail: true,
  })
  return roots[options.indexOf(choice)]
}

async function chooseApp(vscode, roots, platform) {
  const mac = platform === 'darwin'
  const chosen = await vscode.window.showOpenDialog({
    title: 'Choose your installed ' + (mac ? macApp : windowsApp),
    defaultUri: vscode.Uri.file(homedir()),
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: { 'Garden Office': [mac ? 'app' : 'exe'] },
    openLabel: 'Review Application',
  })
  if (!chosen?.length) return
  return installation(fromUri(chosen[0]), roots, platform)
}

function createProjectCommand(vscode, platform = process.platform, run) {
  const ui = vscode.window
  let remembered,
    busy = false
  return async (...args) => {
    // Extensions and command URIs can also invoke a registered command.
    // Accept no input and require an explicit confirmation on every launch.
    if (args.length || busy) return
    busy = true
    let reason = 'Open a trusted local workspace in desktop VS Code first.'
    try {
      const paths = folders(vscode)
      if (platform !== 'darwin' && platform !== 'win32')
        return ui.showInformationMessage('This launcher requires the Garden Office app for macOS or Windows.')
      const roots = await Promise.all(paths.map(root))
      const project = await selectProject(ui, roots)
      if (!project || !same(paths, folders(vscode))) return
      const cancel = { title: 'Cancel', isCloseAffordance: true }
      const open = { title: 'Open Project' }
      const choose = { title: 'Choose Another App' }
      reason = 'Choose a packaged Garden Office app installed outside your workspace.'
      // An app can move or be replaced between launches. Discard a stale
      // choice and ask again. A fresh selection still needs the full review.
      if (remembered) {
        const current = await installation(remembered.path, roots, platform).catch(() => undefined)
        if (!same(current, remembered)) remembered = undefined
      }
      let app = remembered
      for (;;) {
        app ??= await chooseApp(vscode, roots, platform)
        if (!app || !same(paths, folders(vscode))) return
        const answer = await ui.showWarningMessage(
          'Open this project in Garden Office?',
          {
            modal: true,
            detail: [
              'Project folder',
              project.folder,
              '',
              'Application',
              app.binary,
              '',
              'Only open an application you trust. This launcher cannot verify its publisher.',
              'No hooks will be installed.',
            ].join('\n'),
          },
          cancel,
          open,
          choose,
        )
        if (answer === open) break
        if (answer !== choose || !same(paths, folders(vscode))) return
        app = undefined
      }
      reason = 'The workspace or app changed. Review your selection again.'
      const current = await Promise.all(folders(vscode).map(root))
      if (
        !same(current, roots) ||
        !same(await installation(app.path, current, platform), app) ||
        !same(paths, folders(vscode))
      )
        throw new Error('Selection changed')
      reason = 'Could not start Garden Office. Check your desktop installation and permissions.'
      await launch(app.binary, project.folder, roots, run)
      remembered = app
    } catch {
      remembered = undefined
      await ui.showErrorMessage(reason)
    } finally {
      busy = false
    }
  }
}

function activate(context) {
  const vscode = require('vscode')
  context.subscriptions.push(
    vscode.commands.registerCommand('gardenOffice.openProject', createProjectCommand(vscode)),
  )
}

module.exports = { activate, createProjectCommand }
