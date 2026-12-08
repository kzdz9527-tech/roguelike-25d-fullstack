@echo off
setlocal EnableExtensions
chcp 65001 >nul
title 大肥鱼·方块深渊 - 一键启动
cd /d "%~dp0"

set "PORT=3001"
set "URL=http://localhost:%PORT%"
set "HEALTH_URL=%URL%/api/health"

echo ==================================================
echo   大肥鱼·方块深渊 (2.5D Roguelike 前后端分离版)
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js v18 或更高版本后再运行。
  echo 下载地址: https://nodejs.org/
  echo.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)

if not exist "backend\node_modules" (
  echo [1/3] 首次启动，正在安装后端依赖...
  call npm --prefix backend install
  if errorlevel 1 (
    echo [错误] 后端依赖安装失败，请检查网络或 npm 配置。
    pause
    exit /b 1
  )
  echo.
)

node -e "fetch(process.env.HEALTH_URL,{signal:AbortSignal.timeout(1200)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >nul 2>&1
if not errorlevel 1 (
  echo [提示] 后端服务已在 %URL% 运行中，正在直接打开游戏页面...
  if not "%NO_OPEN%"=="1" start "" "%URL%"
  echo.
  if not "%NO_PAUSE%"=="1" pause
  exit /b 0
)

echo [2/3] 正在启动后端服务 (%URL%)...
echo [3/3] 服务就绪后将自动打开浏览器。按 Ctrl+C 或关闭本窗口可停止服务。
echo.

if not "%NO_OPEN%"=="1" (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 30;$i++){try{$r=Invoke-WebRequest -Uri '%HEALTH_URL%' -UseBasicParsing -TimeoutSec 1;if($r.StatusCode -eq 200){Start-Process '%URL%';break}}catch{};Start-Sleep -Milliseconds 500}"
)

node backend\src\index.js
if errorlevel 1 (
  echo.
  echo [错误] 后端服务异常退出，请检查端口 %PORT% 是否被其他程序占用。
  if not "%NO_PAUSE%"=="1" pause
  exit /b 1
)
