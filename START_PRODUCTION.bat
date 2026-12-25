@echo off
setlocal
title SKCET Alumni Meet - Production
cd /d "%~dp0" || goto folder
if not exist "package.json" goto folder
if not exist "launch-alumni.cjs" goto folder
node.exe --version || goto nodeMissing
call npm.cmd --version || goto npmMissing
echo Checking installed packages...
call npm.cmd ls --depth=0 --omit=dev --silent >nul 2>&1
if errorlevel 1 goto packages
if not exist "node_modules\.bin\next.cmd" goto packages
node.exe launch-alumni.cjs start
if errorlevel 1 goto failure
echo Server stopped.
pause
exit /b 0

:folder
echo ERROR: Keep both launchers and launch-alumni.cjs in the project folder with package.json.
goto failure
:nodeMissing
echo ERROR: Node.js is missing or cannot run. Install Node.js 24 LTS with npm and reopen this file.
goto failure
:npmMissing
echo ERROR: npm is missing or cannot run. Repair your Node.js installation with npm enabled.
goto failure
:packages
echo ERROR: Project dependencies are missing or invalid. In this folder run npm.cmd ci and retry.
:failure
echo Startup did not complete. Review the messages above.
pause
exit /b 1
