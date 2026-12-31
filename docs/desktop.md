# 圣经历史地图集 · 桌面版

桌面版把地图页面和 Electron 运行时放进同一个应用。使用者只需安装对应系统的 `.exe` 或 `.dmg`，无需安装 Node.js，也不用启动本地服务器。

## 双击打包

1. 在目标系统上安装 [Node.js 24.x](https://nodejs.org/zh-cn/download)（包含 npm）。如果用终端检查，`node -v` 应显示 `v24.` 开头的版本号。macOS 建议先装好 Xcode 命令行工具（`xcode-select --install`）。
2. 完整解压或克隆项目到可写目录，保留 `package-lock.json` 和 `scripts` 的相对位置。先关闭正在运行的开发服务器和桌面版。脚本会用 `npm ci` 重建 `node_modules`，不要在同一份源码上同时运行多个构建。
3. 按下表双击脚本。保持联网以下载依赖、对应架构的 Electron 和打包工具。成功后会自动打开项目的 `release` 目录。脚本只生成本地文件，不会发布或上传安装包。

| 构建环境 | 双击脚本 | `release/` 下的安装包（以 1.1.0 为例） |
| --- | --- | --- |
| Windows x64 | `scripts/package-windows.cmd` | `圣经历史地图集-1.1.0-Windows-x64.exe` |
| macOS | `scripts/package-macos.command` | `圣经历史地图集-1.1.0-macOS-arm64.dmg` 和 `圣经历史地图集-1.1.0-macOS-x64.dmg` |

如果收到的是 Windows 安装程序的 `.7z.001`、`.7z.002` 等分卷，请将所有分卷放在同一目录，保留原始文件名，使用 7-Zip 打开 `.001` 解压出一个 `.exe` 即可。免安装版则只需解压一个 ZIP，双击 `index.html`。普通构建的 `dist/index.html` 用于桌面程序或 Web 服务，不能代替专门的免安装版。

Windows 运行 NSIS 安装程序，按提示选择目录和快捷方式。Mac 在「关于本机」中查看芯片：Apple 芯片选 `arm64`，Intel 选 `x64`。打开对应的 DMG，把应用拖到「应用程序」，弹出磁盘映像后再启动。只需分发安装包，无需附带 `release` 里的解包目录和构建日志。

## 开发与验收

在项目根目录执行：

```sh
npm ci --include=dev
npm run desktop
```

`npm run desktop` 先构建，再从 `desktop/main.cjs` 加载本地 `dist/index.html`。修改代码后退出并重新运行。手动打包则在 Windows 执行 `npm run dist:win`，在 Mac 执行 `npm run dist:mac`。版本号取自 `package.json`，架构、图标和文件名在 `electron-builder.yml` 中配置。

安装后可断开网络，检查地图与中文字体是否正常显示、地图能否缩放、切换内容后能否重新打开窗口。Mac 合上最后一个窗口后可点击程序坞图标重新打开，按 `⌘Q` 完全退出。

## 常见问题

- **Mac 脚本不能双击**：部分压缩工具会丢失可执行权限。在项目根目录运行 `chmod +x scripts/package-macos.command`，再双击。若终端中使用了版本管理器而访达找不到 Node.js，可在已激活 Node.js 24 的终端执行 `bash scripts/package-macos.command`。
- **依赖或工具下载失败**：检查 npm 和 Electron 下载源的网络连接。Windows 上遇到文件占用时，先退出应用和其他构建进程。出现创建符号链接权限错误时，请在允许创建符号链接的开发环境中重新打包。
- **系统提示未知发布者**：项目未附带 Windows 代码签名证书；Mac 默认使用本地临时签名（`identity: "-"`），不等同于 Developer ID 签名或 Apple 公证。仅运行来源可信的构建。面向公众分发前，应配置 Windows 代码签名，并将 Mac 临时签名替换为 Developer ID 签名、完成公证后重新验证安装包。
