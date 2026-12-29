@echo off
chcp 65001 >nul
setlocal EnableExtensions

title Discord Voice Farm v2.1 - Windows Launcher

cd /d "%~dp0.."
if errorlevel 1 (
    echo [LOI] Khong the chuyen ve thu muc goc cua du an.
    pause
    exit /b 1
)

echo ==================================================
echo   Discord Voice Farm v2.1 - Khoi dong tren Windows
echo ==================================================
echo.

call :find_node
if defined NODE_CMD goto :check_node_version

echo [INFO] Chua tim thay Node.js tren may.
where winget >nul 2>nul
if errorlevel 1 goto :manual_node_install

echo [INFO] Tim thay winget. Ban co muon tu dong cai Node.js LTS (khuyen dung)?
choice /C YN /M "Cai dat Node.js LTS qua winget"
if errorlevel 2 goto :manual_node_install

echo [INFO] Dang cai dat OpenJS.NodeJS.LTS...
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 (
    echo [CANH BAO] Cai dat qua winget khong thanh cong.
    goto :manual_node_install
)

set "PATH=%ProgramFiles%\nodejs;%LocalAppData%\Programs\nodejs;%PATH%"
call :find_node
if not defined NODE_CMD (
    echo [INFO] Da cai Node.js nhung cua so nay chua nhan PATH moi.
    echo        Hay dong cua so va mo lai start-windows.bat.
    pause
    exit /b 0
)

:check_node_version
for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR goto :manual_node_install
if %NODE_MAJOR% LSS 18 (
    echo [CANH BAO] Node.js hien tai la ban %NODE_MAJOR%.x, can ^>= 18.0.0.
    where winget >nul 2>nul
    if errorlevel 1 goto :manual_node_install
    choice /C YN /M "Cap nhat Node.js LTS qua winget"
    if errorlevel 2 goto :manual_node_install
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    set "PATH=%ProgramFiles%\nodejs;%LocalAppData%\Programs\nodejs;%PATH%"
    call :find_node
    for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do set "NODE_MAJOR=%%v"
    if not defined NODE_MAJOR goto :manual_node_install
    if %NODE_MAJOR% LSS 18 goto :manual_node_install
)

for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
echo [OK] Node.js %NODE_VER%

if not exist "node_modules\ws" (
    echo [INFO] Chua co thu vien ws. Dang chay npm install --no-audit --no-fund...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [LOI] npm install that bai. Kiem tra ket noi mang va thu lai.
        pause
        exit /b 1
    )
)

echo [INFO] Dang khoi dong Discord Voice Farm...
echo.
node "platforms\windows.js" %*
set "APP_EXIT=%ERRORLEVEL%"
if not "%APP_EXIT%"=="0" (
    echo.
    echo [LOI] Chuong trinh da dung voi ma loi %APP_EXIT%.
    pause
)
exit /b %APP_EXIT%

:find_node
set "NODE_CMD="
where node >nul 2>nul
if not errorlevel 1 (
    set "NODE_CMD=node"
    exit /b 0
)
if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE_CMD=%ProgramFiles%\nodejs\node.exe"
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    exit /b 0
)
if exist "%LocalAppData%\Programs\nodejs\node.exe" (
    set "NODE_CMD=%LocalAppData%\Programs\nodejs\node.exe"
    set "PATH=%LocalAppData%\Programs\nodejs;%PATH%"
    exit /b 0
)
exit /b 1

:manual_node_install
echo.
echo [HUONG DAN] Hay cai Node.js LTS (>= 18) thu cong tai:
echo   https://nodejs.org/en/download
echo Sau khi cai xong, chay lai file platforms\start-windows.bat.
echo.
pause
exit /b 1
