@echo off
title OratorLab - Thesis Speech Studio
echo Dang khoi dong may chu OratorLab...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8787 -OpenBrowser
pause
