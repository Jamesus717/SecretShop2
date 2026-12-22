@echo off
rem The night run then the post step, for Task Scheduler (see night-task.xml). Writes a log to <data folder>\night\last-run.log.
rem Usage: night.bat ["D:\Videos\SecretShop"] [extra night.mjs flags, e.g. --delete-vods]
setlocal
if not "%~1"=="" set HC_DATA=%~1
if "%HC_DATA%"=="" set HC_DATA=D:\Videos\SecretShop
if not exist "%HC_DATA%\night" mkdir "%HC_DATA%\night"
shift
node "%~dp0night.mjs" %1 %2 %3 %4 >> "%HC_DATA%\night\last-run.log" 2>&1
set NIGHT_EXIT=%errorlevel%
rem Then send what is ready to Buffer: drafts, unless .env says HC_POST=live (or off). Runs even if the
rem night failed, so Shorts held back by a full queue still go out. No BUFFER_API_KEY = nothing sent.
node "%~dp0post.mjs" >> "%HC_DATA%\night\last-run.log" 2>&1
if %NIGHT_EXIT% neq 0 exit /b %NIGHT_EXIT%
exit /b %errorlevel%
