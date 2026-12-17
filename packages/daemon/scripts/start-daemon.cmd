@echo off
rem the daemon launcher -- absolute everything. the cwd disease killed enough
rem restarts in the campaign: a daemon that depends on where it was launched
rem from is a process, not an institution. everything here is explicit:
rem the node binary, the entry point, the home, the working directory, the log.
rem inspect me before you trust me -- that is what I am for.

setlocal

rem resolve node: prefer the standard install, fall back to PATH
set "NODE=C:\Program Files\nodejs\node.exe"
if not exist "%NODE%" (
  for /f "delims=" %%i in ('where node 2^>nul') do (
    set "NODE=%%i"
    goto :gotnode
  )
)
:gotnode
if not exist "%NODE%" (
  echo %date% %time% FATAL: node.exe not found >> "%USERPROFILE%\.agent\daemon.log"
  exit /b 1
)

rem the agent home: explicit beats derived -- but the default IS the operator's
rem home, so only override if the environment says otherwise
if not defined A0_AGENT_HOME set "A0_AGENT_HOME=%USERPROFILE%\.agent"
if not exist "%A0_AGENT_HOME%" mkdir "%A0_AGENT_HOME%"

rem the working directory is the daemon package -- mission folders anchor here
cd /d "V:\a0-native\packages\daemon" || (
  echo %date% %time% FATAL: cannot enter V:\a0-native\packages\daemon >> "%A0_AGENT_HOME%\daemon.log"
  exit /b 1
)

echo %date% %time% daemon starting -- node at %NODE% >> "%A0_AGENT_HOME%\daemon.log"
"%NODE%" src\server.ts >> "%A0_AGENT_HOME%\daemon.log" 2>&1
echo %date% %time% daemon exited with code %errorlevel% -- this line should never appear in a running factory >> "%A0_AGENT_HOME%\daemon.log"
