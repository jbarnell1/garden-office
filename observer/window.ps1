# Run once in a dedicated foreground terminal before launching Claude Code or Codex.
# The viewer invokes only List or Select. No window titles or terminal data are read.
param(
  [ValidateSet('Bind','List','Select')][string]$Mode = 'Bind',
  [ValidatePattern('^[1-9][0-9]{0,9}:[1-9][0-9]{0,18}:[1-9][0-9]{0,15}$')][string]$Target
)
$ErrorActionPreference = 'Stop'
if ($Mode -eq 'Bind') { $env:GARDEN_RETURN = $null }
if ($Mode -ne 'List' -and -not ('GardenTerminal' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class GardenTerminal {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int mode);
}
'@
}
$session = [System.Diagnostics.Process]::GetCurrentProcess().SessionId
$terminals = Get-Process -Name WindowsTerminal,WindowsTerminalPreview,conhost,OpenConsole -ErrorAction SilentlyContinue
foreach ($terminal in $terminals) {
  try {
    $handle = $terminal.MainWindowHandle
    if ($terminal.SessionId -ne $session -or $handle.ToInt64() -le 0) { continue }
    $key = '{0}:{1}:{2}' -f $terminal.Id, $terminal.StartTime.ToUniversalTime().Ticks, $handle.ToInt64()
    if ($Mode -eq 'List') {
      Write-Output $key
    } elseif ($Mode -eq 'Bind' -and [GardenTerminal]::GetForegroundWindow() -eq $handle) {
      $env:GARDEN_RETURN = "window:$key"
      Write-Output 'This shell is linked. Keep one agent session in this window.'
      return
    } elseif ($Mode -eq 'Select' -and $Target -ceq $key) {
      if ([GardenTerminal]::IsIconic($handle)) {
        [void][GardenTerminal]::ShowWindowAsync($handle, 9)
      }
      [void][GardenTerminal]::SetForegroundWindow($handle)
      Start-Sleep -Milliseconds 100
      if ([GardenTerminal]::GetForegroundWindow() -eq $handle) { Write-Output 'selected' }
      return
    }
  } catch { continue }
}
if ($Mode -eq 'Bind') { throw 'No supported foreground terminal found. Use a dedicated Windows Terminal window.' }
