@echo off
chcp 65001 >nul
rem Permite que os celulares da mesma rede Wi-Fi acessem o bingo. Precisa rodar uma vez so.
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="Bingo de Natal" >nul 2>&1
netsh advfirewall firewall add rule name="Bingo de Natal" dir=in action=allow protocol=TCP localport=3000,3001,8080 remoteip=localsubnet profile=any
echo.
echo Pronto! Os celulares ja podem acessar.
echo Se o Windows ja tinha bloqueado o Node.js antes, abra "Permitir um aplicativo pelo firewall" e marque Node.js.
pause
