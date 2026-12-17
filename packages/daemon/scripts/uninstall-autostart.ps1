# uninstall-autostart.ps1 -- the symmetric undo. complete, inspectable, immediate.
#
# removes the a0-native-daemon scheduled task. does NOT kill a running daemon --
# stopping the boot binding and stopping the current process are different
# decisions, and conflating them is how operators get surprised. if you want
# the running daemon stopped too, say so separately (a hint prints at the end).
#
# usage:  powershell -ExecutionPolicy Bypass -File uninstall-autostart.ps1

$ErrorActionPreference = 'Stop'
$TaskName = 'a0-native-daemon'

$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if (-not $existing) {
    Write-Host "no task named $TaskName -- either never installed or already removed. nothing to undo." -ForegroundColor Yellow
    exit 0
}

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
Write-Host "removed: $TaskName -- the factory no longer starts at logon." -ForegroundColor Green
Write-Host ""
Write-Host "the running daemon (if any) is untouched. to stop it too:"
Write-Host "  Get-NetTCPConnection -LocalPort 7777 -State Listen | ForEach-Object { Stop-Process -Id `$_.OwningProcess -Force }"
