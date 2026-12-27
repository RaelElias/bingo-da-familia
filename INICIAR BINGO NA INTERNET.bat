@echo off
chcp 65001 >nul
title Bingo (internet) - deixe esta janela aberta
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado neste computador. Instale em https://nodejs.org
  pause
  exit /b 1
)
if not exist cloudflared.exe (
  echo Primeira vez: baixando o programa do link publico, da Cloudflare...
  curl.exe -L --fail -o cloudflared.tmp https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
  if errorlevel 1 (
    echo Nao consegui baixar. Confira a internet e abra este arquivo de novo.
    pause
    exit /b 1
  )
  ren cloudflared.tmp cloudflared.exe
)
node src/server.js --abrir --internet
echo.
echo O jogo foi encerrado. Para voltar, abra este arquivo de novo: a partida fica salva.
pause
