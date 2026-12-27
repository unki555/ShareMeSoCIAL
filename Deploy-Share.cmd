@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || goto missing
where npx >nul 2>nul || goto missing
node scripts/deploy.mjs
pause
exit /b
:missing
echo Установите Node.js 22 или 24 вместе с npm с сайта https://nodejs.org/
pause
exit /b 1
