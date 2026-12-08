@echo off
cd /d "%~dp0"
echo Starting the Akshaya Education DEMO (sample data, no backend needed)...
echo Website : http://localhost:5180/
echo Portal  : http://localhost:5180/portal/login
call npm --prefix portal run demo
