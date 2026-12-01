const {app, BrowserWindow, dialog, ipcMain, Menu} = require('electron');
const {join} = require('node:path');

const {serverUrl} = require('./server-url.cjs');

app.setName('Aventics WorkTrack');
app.setAppUserModelId('aventics.worktrack');
{
  if (!app.requestSingleInstanceLock()) {
    app.quit();
  } else {
    let window;
    app.on('second-instance', () => {
      if (window) {
        if (window.isMinimized()) window.restore();
        window.focus();
      }
    });
    app.whenReady().then(async () => {
      const url = serverUrl(process.env.WORKTRACK_SERVER_URL);
      Menu.setApplicationMenu(null);
      window = new BrowserWindow({
        title: 'Aventics WorkTrack', width: 1440, height: 900,
        minWidth: 1024, minHeight: 768, backgroundColor: '#f5f6f6',
        autoHideMenuBar: true,
        titleBarStyle: 'hidden',
        titleBarOverlay: {color: '#ffffff', symbolColor: '#2e3033', height: 32},
        icon: join(__dirname, '../resources/icon.ico'),
        webPreferences: {
          preload: join(__dirname, 'preload.cjs'),
          nodeIntegration: false, contextIsolation: true, sandbox: true,
          webviewTag: false, webSecurity: true,
          partition: 'persist:worktrack'
        }
      });
      ipcMain.on('worktrack:window-command', (event, command) => {
        if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
            new URL(event.senderFrame.url).origin !== url.origin) return;
        const contents = window.webContents;
        switch (command) {
          case 'close': window.close(); break;
          case 'undo': contents.undo(); break;
          case 'redo': contents.redo(); break;
          case 'cut': contents.cut(); break;
          case 'copy': contents.copy(); break;
          case 'paste': contents.paste(); break;
          case 'selectAll': contents.selectAll(); break;
          case 'zoomIn': contents.setZoomFactor(Math.min(2, contents.getZoomFactor() + 0.1)); break;
          case 'zoomOut': contents.setZoomFactor(Math.max(0.75, contents.getZoomFactor() - 0.1)); break;
          case 'resetZoom': contents.setZoomFactor(1); break;
          case 'fullscreen': window.setFullScreen(!window.isFullScreen()); break;
          case 'about':
            dialog.showMessageBox(window, {
              type: 'info', title: 'About Aventics WorkTrack',
              message: 'Aventics WorkTrack',
              detail: `Version ${require('../apps/server/package.json').version}\nAventics Suite · Engineering work management\nDesktop client · API-managed storage`
            });
            break;
        }
      });
      window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
      const restrictNavigation = (event, destination) => {
        if (new URL(destination).origin !== url.origin) event.preventDefault();
      };
      window.webContents.on('will-navigate', restrictNavigation);
      window.webContents.on('will-redirect', restrictNavigation);
      window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      window.webContents.session.setPermissionCheckHandler(() => false);
      window.webContents.session.on('will-download', (event, item) => {
        if (new URL(item.getURL()).origin !== url.origin) event.preventDefault();
      });
      await window.loadURL(url.href);
    }).catch(error => {
      dialog.showErrorBox('WorkTrack could not start', error.message);
      app.quit();
    });
    app.on('window-all-closed', () => app.quit());
  }
}
