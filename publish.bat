@echo off
setlocal
cd /d "%~dp0"

echo.
echo  ========================================
echo   workbench-embeds  一键发布 + 同步下游
echo  ========================================
echo   按需执行（有则做、无则跳过）：
echo     - embeds 有改动/未推送 → commit + push
echo     - 始终 → npm run sync:consumers
echo     - 下游 lock 有变更 → 仅提交 lock 并 push
echo  ----------------------------------------
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\publish-and-sync.ps1" %*
set ERR=%ERRORLEVEL%

if not "%ERR%"=="0" (
  echo.
  echo [失败] 退出码 %ERR%。请向上滚动查看报错。
  pause
  exit /b %ERR%
)

exit /b 0
