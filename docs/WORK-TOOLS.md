# Check work tools

Open a local project and choose **New conversation** or resume a saved conversation from **Recent**. Expand **Check work tools** below the connection form. Edit the examples, then choose **Check visibility**. Pressing Enter in this field runs only this check. You can connect without checking.

Enter up to eight distinct command names separated by spaces or commas, for example `gh argo argocd kubectl`. Use up to 40 characters per name. Start with an ASCII letter or digit. Hyphens and underscores are also allowed after the first character. Omit extensions, paths, arguments, account details and secrets.

- **Visible** means Garden Office found a matching executable file on the local search path it inherited at launch. The check never runs the file. It cannot establish which account is signed in, which configuration is active, whether a service is reachable, or what a provider may do.
- **Not found** means the check found no eligible file. The command might be a shell alias, a function, an inaccessible file or outside the locations checked. A desktop app opened from Finder may inherit a different search path from your terminal. After changing your setup, restart the office and check again.

The provider may have its own search path and sandbox. Its existing permissions and approval prompts still apply. Checking a name never changes them or adds instructions to a conversation.

## Scope and privacy

Only an explicit local project accepts this check. The browser sends the names to the private office process. The response contains a status and a list of booleans in input order. Garden Office keeps the results in the current dialog. It does not save the list, return paths or environment values, query accounts, contact services or read executable contents.

The check inspects up to 64 distinct absolute PATH entries. It skips empty entries, relative paths, parent traversal and explicit network paths. It never loads a shell profile.

- On macOS and Linux, a matching regular file must pass an execute-access check. The checker follows up to 12 local symbolic links for layouts such as Homebrew's. It skips common network and mounted-volume roots including `/Network`, `/Volumes`, `/net` and `/mnt`.
- On Windows, the checker only searches the system drive. It skips UNC paths, other drives, junctions and symbolic links. It looks for regular files with standard command extensions permitted by PATHEXT, limited to `.exe`, `.com`, `.cmd` and `.bat`.

The operating system can map a remote filesystem onto an ordinary local directory. A path check cannot distinguish every such mount. If your organization uses custom remote mounts, leave this optional check closed or give the office a local-only PATH.

## Offline verification

Run `node --test test/tool-visibility.test.mjs test/desk-choice.test.mjs`. The tests use simulated filesystem metadata and an isolated temporary directory containing an inert file. They cover invalid names, local links, excluded network paths, private route checks, stale results and separation from the conversation preview. No work tool, account or model is needed.
