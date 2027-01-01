@echo off
cd /d "%~dp0"
start "" http://localhost:5273
node serve.mjs
pause
