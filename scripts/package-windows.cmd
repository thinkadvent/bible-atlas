@echo off
setlocal
chcp 65001 >nul
title 圣经历史地图集 - Windows x64 打包
pushd "%~dp0.." || goto :badpath

node -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)" 2>nul
if errorlevel 1 goto :neednode
call npm --version >nul 2>&1
if errorlevel 1 goto :neednode

echo [1/2] 正在安装锁定版本的依赖，请保持网络连接。
call npm ci --include=dev --no-audit --no-fund
if errorlevel 1 goto :failed
echo [2/2] 正在构建 Windows x64 安装程序。
call npm run dist:win
if errorlevel 1 goto :failed

echo 安装程序已生成，目录："%CD%\release"
start "" "%CD%\release"
popd
pause
exit /b 0

:neednode
echo 请安装 Node.js 24 和随附的 npm，重新打开终端后再运行本脚本。
goto :failed

:badpath
echo 无法进入项目目录，请先完整解压项目。
pause
exit /b 1

:failed
echo 打包失败，请查看上面的错误信息和 docs\desktop.md。
popd
pause
exit /b 1
