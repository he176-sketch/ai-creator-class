@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
set "NODEBIN="
where node.exe >nul 2>nul && set "NODEBIN=node.exe"
if not defined NODEBIN for %%F in ("%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node.exe" "%LOCALAPPDATA%\Programs\Codex\resources\node.exe" "%ProgramFiles%\nodejs\node.exe") do if exist "%%~F" set "NODEBIN=%%~F"
if not defined NODEBIN (
 echo Node.js not found. Ask Codex to follow README.md.
 popd
 pause
 exit /b 1
)
"%NODEBIN%" setup.cjs student
set "RC=%errorlevel%"
popd
pause
exit /b %RC%
