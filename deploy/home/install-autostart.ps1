# Автозапуск бэкенда при входе в Windows: задача «Zlatopryady backend» в
# Планировщике заданий. Запускает run.ps1 скрыто, от вашего пользователя
# (не SYSTEM), без прав администратора. Через минуту после входа (сеть и
# Tailscale успевают подняться); если задача не стартовала, Планировщик
# пробует ещё 3 раза раз в минуту. Повторный запуск скрипта обновляет
# существующую задачу, а не создаёт вторую.
#   powershell -ExecutionPolicy Bypass -File deploy\home\install-autostart.ps1

. "$PSScriptRoot\_common.ps1"

$taskName = 'Zlatopryady backend'
$runScript = Join-Path $PSScriptRoot 'run.ps1'
$user = "$env:USERDOMAIN\$env:USERNAME"

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$runScript`"" `
    -WorkingDirectory $RepoRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$trigger.Delay = 'PT1M'
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
# Без ограничения времени работы и без остановки на батарее; run.ps1 сам
# перезапускает упавший бэкенд.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing) {
    # Обновляем на месте: работающий бэкенд не останавливается, история задачи сохраняется.
    Set-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null
    Write-Host "Задача «$taskName» обновлена: старт через 1 минуту после входа, до 3 повторов раз в минуту."
} else {
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
        -Description 'Бэкенд «Златопрядов» (deploy\home\run.ps1)' | Out-Null
    Write-Host "Задача «$taskName» создана: бэкенд стартует через 1 минуту после входа в Windows."
}
Write-Host "Запустить сейчас, не перезаходя: Start-ScheduledTask -TaskName '$taskName'"
Write-Host 'Убрать: deploy\home\uninstall-autostart.ps1'
