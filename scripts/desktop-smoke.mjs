import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {_electron} from 'playwright';
import {spawn} from 'node:child_process';

const profile = await mkdtemp(resolve(tmpdir(), 'worktrack-desktop-smoke-'));
const server = createServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
await new Promise(resolve => server.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const api = spawn(process.execPath, ['apps/server/dist/index.js'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: {...process.env, DATA_ROOT: resolve(profile, 'data'), PORT: String(port),
    HOST: '127.0.0.1', BOOTSTRAP_ADMIN_USERNAME: 'admin',
    BOOTSTRAP_ADMIN_PASSWORD: 'Desktop-Smoke-Only!234', SESSION_SECURE: 'false'}
});
let logs = '';
api.stdout.on('data', chunk => {logs += chunk;});
api.stderr.on('data', chunk => {logs += chunk;});
let desktop;
try {
  const deadline = Date.now() + 30000;
  while (true) {
    try {
      if ((await fetch(`${origin}/api/health`, {signal: AbortSignal.timeout(1000)})).ok) break;
    } catch {}
    if (api.exitCode !== null || Date.now() > deadline) throw new Error(`Test API unavailable: ${logs}`);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  desktop = await _electron.launch({
    args: [resolve('desktop/main.cjs'), `--user-data-dir=${profile}`],
    env: {...process.env, WORKTRACK_SERVER_URL: origin}
  });
  const page = await desktop.firstWindow();
  await page.getByRole('heading', {name: 'Sign in', exact: true}).waitFor();
  assert.equal(await page.getByRole('menubar', {name:'Application menu'}).count(), 1);
  assert.equal(await page.locator('.av-window-menu').evaluate(node=>node.getBoundingClientRect().height), 32);
  assert.equal(await page.locator('.accent-strip').evaluate(node=>node.getBoundingClientRect().top), 32);
  await page.getByLabel('Username', {exact:true}).fill('temporary');
  await page.getByRole('menuitem', {name:'Edit',exact:true}).focus();
  await page.keyboard.press('ArrowDown');
  await page.getByRole('menuitem', {name:'Select all',exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{
    const input=document.querySelector('input[autocomplete="username"]');
    return document.activeElement===input&&input.selectionStart===0&&input.selectionEnd===input.value.length;
  });
  await page.getByLabel('Username', {exact: true}).fill('admin');
  await page.getByLabel('Password', {exact: true}).fill('Desktop-Smoke-Only!234');
  await page.getByRole('button', {name: 'Sign in', exact: true}).click();
  await page.getByRole('heading', {name: 'Overview', exact: true}).waitFor();
  await page.getByRole('menuitem', {name:'View',exact:true}).click();
  await page.getByRole('menuitemradio', {name:'Timesheet',exact:true}).click();
  await page.getByRole('heading', {name:'Timesheet',exact:true}).waitFor();
  await page.getByRole('button', {name:'Back',exact:true}).click();
  await page.getByRole('heading', {name:'Overview',exact:true}).waitFor();
  await page.getByRole('button', {name:'Forward',exact:true}).click();
  await page.getByRole('heading', {name:'Timesheet',exact:true}).waitFor();
  await page.getByRole('menuitem', {name:'Help',exact:true}).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('menu', {name:'Help',exact:true}).count(),0);
  await page.getByRole('button', {name:'Back',exact:true}).click();
  if(process.env.WORKTRACK_SCREENSHOT_DIR) {
    for(const width of [1240,1440]) {
      await desktop.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setSize(width,900),width);
      await page.screenshot({path:resolve(process.env.WORKTRACK_SCREENSHOT_DIR,`worktrack-desktop-${width}.png`)});
    }
  }
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  const preferences = await desktop.evaluate(({BrowserWindow}) =>
    BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
  assert.equal(preferences.nodeIntegration, false);
  assert.equal(preferences.contextIsolation, true);
  assert.equal(preferences.sandbox, true);
  await page.evaluate(() => window.open('https://example.com'));
  assert.equal(desktop.windows().length, 1);
  // A renderer without the Electron preload follows the unchanged browser shell.
  const browserWindow = desktop.waitForEvent('window');
  await desktop.evaluate(async ({BrowserWindow},origin)=>{
    const browser = new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    await browser.loadURL(origin);
  },origin);
  const browserPage = await browserWindow;
  await browserPage.getByRole('heading', {name:'Sign in',exact:true}).waitFor();
  assert.equal(await browserPage.getByRole('menubar', {name:'Application menu'}).count(),0);
  assert.equal(await browserPage.locator('.accent-strip').evaluate(node=>node.getBoundingClientRect().top),0);
  console.log('Electron smoke passed: login, 32px title menu, supergraphic, page history, Escape dismissal, renderer isolation and popup blocking.');
} finally {
  await desktop?.close();
  if (api.exitCode === null) {
    const exited = new Promise(resolve => api.once('exit', resolve));
    api.kill();
    await exited;
  }
  await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
