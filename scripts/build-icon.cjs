// Run with: npx electron scripts/build-icon.cjs
const {app, BrowserWindow} = require('electron');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

app.whenReady().then(async () => {
  const svg = readFileSync(resolve(__dirname, '../resources/icon.svg'), 'utf8');
  const window = new BrowserWindow({show: false, webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false}});
  await window.loadURL('data:text/html,<html><body></body></html>');
  const sizes = [16, 24, 32, 48, 64, 256];
  const images = await window.webContents.executeJavaScript(`(async () => {
    const image = new Image();
    image.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(svg).toString('base64'))};
    await image.decode();
    return ${JSON.stringify(sizes)}.map(size => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(image, 0, 0, size, size);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  })()`);
  const pngs = images.map(data => Buffer.from(data, 'base64'));
  writeFileSync(resolve(__dirname, '../resources/icon.png'), pngs.at(-1));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(pngs[index].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += pngs[index].length;
  });
  writeFileSync(resolve(__dirname, '../resources/icon.ico'), Buffer.concat([header, ...pngs]));
  console.log('Generated WorkTrack PNG and multi-resolution ICO (16–256 px).');
  window.destroy();
  app.quit();
}).catch(error => {console.error(error); app.exit(1);});
