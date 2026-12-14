@echo off
title NSTWAR Launcher Preview
set "UI_PATH=file:///C:/NSTWAR/ui/index.html"
where msedge >nul 2>&1
if %errorlevel%==0 (
  start "" msedge --app="%UI_PATH%" --start-maximized
) else (
  start "" "%UI_PATH%"
)
