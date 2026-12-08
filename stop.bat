@echo off
setlocal EnableExtensions
chcp 65001 >nul
title 大肥鱼·方块深渊 - 停止服务

set "PORT=3001"
echo 正在检查端口 %PORT% 上的后端服务...

powershell -NoProfile -Command "$conns = Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue; if (-not $conns) { Write-Host '[提示] 当前没有运行在端口 %PORT% 上的服务。'; exit 0 }; $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($pidItem in $pids) { $p = Get-Process -Id $pidItem -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -eq 'node') { Stop-Process -Id $pidItem -Force; Write-Host ('[成功] 已停止后端 Node 服务 (PID: ' + $pidItem + ')') } else { Write-Host ('[跳过] 端口 %PORT% 被非 Node 进程占用 (PID: ' + $pidItem + ', 名称: ' + ($p.ProcessName) + ')') } }"

echo.
if not "%NO_PAUSE%"=="1" pause
