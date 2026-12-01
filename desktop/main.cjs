const {app, BrowserWindow, dialog, ipcMain, Menu} = require('electron');
const {spawn} = require('node:child_process');
const {existsSync} = require('node:fs');
const {join} = require('node:path');

const {serverUrl} = require('./server-url.cjs');
const {loadEnvFile} = require('./env-file.cjs');

app.setName('Aventics WorkTrack');
app.setAppUserModelId('aventics.worktrack');

/** Configuration supplied by a packaged install: worktrack.env next to the executable, then per-user. */
function desktopEnv() {
  if (!app.isPackaged && !process.env.WORKTRACK_ENV_FILE) return {};
  const candidates = [
    process.env.WORKTRACK_ENV_FILE,
    process.env.PORTABLE_EXECUTABLE_DIR && join(process.env.PORTABLE_EXECUTABLE_DIR, 'worktrack.env'),
    join(app.getPath('userData'), 'worktrack.env')
  ].filter(Boolean);
  const file = candidates.find(candidate => existsSync(candidate));
  return file ? {file, values: loadEnvFile(file)} : {};
}

async function healthy(url) {
  try {
    const response = await fetch(new URL('/api/health', url), {signal: AbortSignal.timeout(1500)});
    const data = await response.json();
    return response.ok && data.app === 'aventics-worktrack' && data.status === 'ok';
  } catch {
    return false;
  }
}

function startBundledApi(url, config) {
  const runtime = join(process.resourcesPath, 'runtime');
  const executable = join(runtime, 'node.exe');
  const entry = join(runtime, 'apps', 'server', 'dist', 'index.js');
  if (!existsSync(executable) || !existsSync(entry)) {
    throw new Error('The bundled WorkTrack server runtime is missing. Reinstall the application.');
  }
  const env = {
    ...config,
    ...process.env,
    HOST: '127.0.0.1',
    PORT: url.port || '4177',
    DATA_ROOT: process.env.DATA_ROOT || config.DATA_ROOT || join(app.getPath('userData'), 'data')
  };
  const child = spawn(executable, [entry], {cwd: runtime, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env});
  child.output = '';
  const capture = chunk => {
    child.output = (child.output + chunk).slice(-4000);
    if (process.env.WORKTRACK_DESKTOP_LOG) process.stderr.write(chunk);
  };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  return child;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let window;
  let api;
  let quitting = false;
  let serving = false;

  const stopApi = () => {
    quitting = true;
    if (api && api.exitCode === null) api.kill();
    api = null;
  };
  app.on('will-quit', stopApi);

  app.on('second-instance', () => {
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });

  app.whenReady().then(async () => {
    const config = desktopEnv();
    const configured = process.env.WORKTRACK_SERVER_URL || config.values?.WORKTRACK_SERVER_URL;
    const localUrl = serverUrl(`http://127.0.0.1:${process.env.PORT || config.values?.PORT || 4177}`);
    const url = configured ? serverUrl(configured) : localUrl;

    if (!configured && app.isPackaged) {
      const child = startBundledApi(url, config.values || {});
      api = child;
      let running = true;
      child.once('exit', (code, signal) => {
        running = false;
        if (quitting) return;
        api = null;
        if (!serving) return; // The startup loop reports this failure with the same log.
        dialog.showErrorBox('WorkTrack server stopped',
          `The local server exited (${signal || code}). Close and reopen WorkTrack, then review the configuration.\n\n${child.output || 'No server output.'}`);
        app.quit();
      });
      const deadline = Date.now() + 45000;
      while (!await healthy(url)) {
        if (!running) throw new Error(`The WorkTrack server stopped during startup.\n\n${child.output || 'No server output.'}`);
        if (Date.now() > deadline) throw new Error(`The WorkTrack server did not start in time.\n\n${child.output || 'No server output.'}`);
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      serving = true;
    }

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
