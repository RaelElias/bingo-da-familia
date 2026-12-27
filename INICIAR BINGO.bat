@echo off
chcp 65001 >nul
title Bingo - deixe esta janela aberta
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado neste computador. Instale em https://nodejs.org
  pause
  exit /b 1
)
node src/server.js --abrir
echo.
echo O jogo foi encerrado. Para voltar, abra este arquivo de novo: a partida fica salva.
pause
