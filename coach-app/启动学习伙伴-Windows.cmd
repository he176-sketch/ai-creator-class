@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
set "NODEBIN="
where node.exe >nul 2>nul && set "NODEBIN=node.exe"
if not defined NODEBIN for %%F in ("%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node.exe" "%LOCALAPPDATA%\Programs\Codex\resources\node.exe" "%LOCALAPPDATA%\Programs\ChatGPT\resources\node.exe" "%ProgramFiles%\nodejs\node.exe") do if exist "%%~F" set "NODEBIN=%%~F"
if not defined NODEBIN (
  echo 未找到 Node.js 运行环境。请把本目录交给 Codex 或参考 INSTALL.md 安装 Node.js。
  popd
  pause
  exit /b 1
)
echo 使用 Node: %NODEBIN%
"%NODEBIN%" core\server.cjs
set "RC=%errorlevel%"
popd
pause
exit /b %RC%
