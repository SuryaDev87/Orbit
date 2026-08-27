@echo off
title Orbit - Personal AI Assistant
echo.
echo ========================================
echo        ORBIT - Personal AI Assistant
echo ========================================
echo.
echo Starting Orbit...
echo.

cd /d "%~dp0"

if not exist "node_modules" (
    echo First time setup - installing dependencies...
    echo This only happens once.
    echo.
    call npm install
    echo.
    echo Setup complete!
    echo.
)

node dist/cli/orbit-cli.js %*
