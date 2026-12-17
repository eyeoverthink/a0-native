# install-autostart.ps1 -- the person runs this, once, knowingly.
#
# what it does, exactly:
#   registers a Windows scheduled task named "a0-native-daemon" that fires
#   the launcher (start-daemon.cmd, beside this script) at every logon.
#   the daemon then outlives any terminal, any restart of the shell,
#   any crash of the console -- the factory is an institution, not a process.
#
# what it never does:
#   - no registry surgery outside the standard Task Scheduler machinery
#   - no service installation, no account privileges, no password storage
#   - no hiding: the task is visible in Task Scheduler like everything else
#
# undo is uninstall-autostart.ps1 beside this file -- symmetric, complete.
#
# usage:  powershell -ExecutionPolicy Bypass -File install-autostart.ps1
#         add -WhatIf to see exactly what would happen without doing it

param(
    [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
$TaskName   = 'a0-native-daemon'
$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$Launcher   = Join-Path $ScriptDir 'start-daemon.cmd'
$DaemonRoot = Split-Path -Parent $ScriptDir   # packages/daemon
$RepoProbe  = Join-Path $DaemonRoot 'src\server.ts'

Write-Host "the autostart installer -- inspectable, reversible, person-run" -ForegroundColor Cyan
Write-Host ""

# -- preflight: everything the task will need must exist BEFORE it is registered --
$problems = @()
if (-not (Test-Path $Launcher))  { $problems += "launcher missing: $Launcher" }
if (-not (Test-Path $RepoProbe)) { $problems += "daemon entry missing: $RepoProbe -- is this the real a0-native tree?" }
if (-not (Test-Path 'C:\Program Files\nodejs\node.exe')) {
    $nodeOnPath = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeOnPath) { $problems += "node.exe not found in the standard location or on PATH" }
    else { Write-Host "  note: node not in standard location; the launcher will fall back to PATH ($($nodeOnPath.Source))" }
}
if ($problems.Count) {
    Write-Host "refusing to install -- preflight failures:" -ForegroundColor Red
    $problems | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    Write-Host ""
    Write-Host "a boot task that cannot boot is worse than none: it fails silently every logon."
    exit 1
}

# -- honesty about what exists --
$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "the task already exists -- replacing it honestly (same name, same shape)" -ForegroundColor Yellow
    if (-not $WhatIf) { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false }
}

$action  = New-ScheduledTaskAction -Execute $Launcher -WorkingDirectory $DaemonRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -RandomDelay (New-TimeSpan -Seconds 30)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Hours 0)   # 0 = never kill it for running long -- a daemon's length is its life
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Write-Host ""
Write-Host "the exact shape being registered:"
Write-Host "  name:     $TaskName"
Write-Host "  action:   $Launcher"
Write-Host "  workdir:  $DaemonRoot"
Write-Host "  trigger:  at logon (+30s jitter -- the machine settles first)"
Write-Host "  restart:  up to 3 attempts, 1 minute apart -- honest crash recovery"
Write-Host "  user:     $env:USERNAME (interactive, limited -- no elevation, ever)"
Write-Host ""

if ($WhatIf) {
    Write-Host "-WhatIf -- nothing was registered. run without it to commit." -ForegroundColor Yellow
    exit 0
}

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
    -Description "the a0-native factory daemon -- loopback-only agent service. inspect: V:\a0-native. remove: uninstall-autostart.ps1" | Out-Null

Write-Host "registered. the factory now survives reboot." -ForegroundColor Green
Write-Host ""
Write-Host "verify:   Get-ScheduledTask -TaskName $TaskName"
Write-Host "fire now: Start-ScheduledTask -TaskName $TaskName   (then curl http://127.0.0.1:7777/factory/self)"
Write-Host "undo:     uninstall-autostart.ps1 beside this script"
