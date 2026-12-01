$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
if (-not $desktop) { throw 'Windows Desktop folder was not found.' }
$path = Join-Path $desktop 'Aventics WorkTrack.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($path)
if ((Test-Path $path) -and $shortcut.WorkingDirectory -ne $root) {
    throw 'A WorkTrack shortcut from another location exists. Rename it before creating this shortcut.'
}
$shortcut.TargetPath = $env:ComSpec
$shortcut.Arguments = '/c ""' + (Join-Path $root 'run-desktop.bat') + '""'
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = (Join-Path $root 'resources\icon.ico') + ',0'
$shortcut.Description = 'Aventics WorkTrack - engineering tasks and effort tracking'
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Host "Created desktop shortcut: $path"
