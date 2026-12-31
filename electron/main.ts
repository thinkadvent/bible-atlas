import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'

const title = '圣经历史地图集'
app.setName(title)
if (process.platform === 'win32') app.setAppUserModelId('org.bibleatlas.history')

async function openAtlas() {
  const window = new BrowserWindow({
    title,
    width: 1440,
    height: 940,
    minWidth: 840,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#faf6ed',
    icon: join(__dirname, '../assets/desktop/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  // The offline atlas has no reason to open remote pages or child windows.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.once('ready-to-show', () => window.show())

  try {
    await window.loadFile(join(__dirname, '../dist/index.html'))
  } catch (error) {
    if (window.isDestroyed()) return
    dialog.showErrorBox(`${title}加载失败`, `请重新安装或构建应用。\n${String(error)}`)
    app.quit()
  }
}

app.whenReady().then(() => {
  void openAtlas()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void openAtlas()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
