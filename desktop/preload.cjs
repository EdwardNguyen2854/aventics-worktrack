const {contextBridge, ipcRenderer} = require('electron');
const commands = new Set(['close', 'undo', 'redo', 'cut', 'copy', 'paste', 'selectAll', 'zoomIn', 'zoomOut', 'resetZoom', 'fullscreen', 'about']);
contextBridge.exposeInMainWorld('worktrackDesktop', {
  isDesktop: true,
  command: command => {
    if (commands.has(command)) ipcRenderer.send('worktrack:window-command', command);
  }
});
