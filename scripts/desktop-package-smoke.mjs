// Verifies a packaged desktop build end to end.
// - The portable .exe is checked through its bundled API, login and window title.
// - win-unpacked is additionally inspected through Electron's debugging port.
// Requires `npm run package:desktop` first.
// Run with: node scripts/desktop-package-smoke.mjs
// Override the executable with WORKTRACK_PACKAGE_EXE.
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright';

const exe = resolve(process.env.WORKTRACK_PACKAGE_EXE || 'build/desktop/win-unpacked/Aventics WorkTrack.exe');
if (!existsSync(exe)) throw new Error(`Packaged executable not found: ${exe}. Run npm run package:desktop first.`);
const portable = /-portable\.exe$/i.test(exe);

const freePort = () => new Promise((accept, reject) => {
  const server = createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const {port} = server.address();
    server.close(() => accept(port));
  });
});

const password = 'Package-Smoke-Only!234';
const dataRoot = mkdtempSync(join(tmpdir(), 'worktrack-package-smoke-'));
const port = await freePort();
const debugPort = await freePort();
const app = spawn(exe, [`--remote-debugging-port=${debugPort}`], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  env: {...process.env, DATA_ROOT: dataRoot, PORT: String(port), BOOTSTRAP_ADMIN_USERNAME: 'admin',
    BOOTSTRAP_ADMIN_PASSWORD: password, SESSION_SECURE: 'false', WORKTRACK_SERVER_URL: ''}
});
let logs = '';
app.stdout.on('data', chunk => {logs += chunk;});
app.stderr.on('data', chunk => {logs += chunk;});

/** Close the window before force-stopping so the portable launcher can remove its extraction directory. */
let closeWindow;
async function stop() {
  await closeWindow?.().catch(() => {});
  for (let attempt = 0; attempt < 50 && app.exitCode === null; attempt++) {
    await new Promise(resolveWait => setTimeout(resolveWait, 200));
  }
  if (app.exitCode !== null) return;
  const exited = new Promise(resolveStop => {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], {windowsHide: true}).once('exit', resolveStop);
    } else {
      app.once('exit', resolveStop);
      app.kill();
    }
  });
  await exited;
}

async function waitForApi() {
  // The portable launcher extracts ~150 MB on first run; antivirus scanning can push that past a minute.
  const deadline = Date.now() + (portable ? 180000 : 60000);
  while (true) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/api/health`, {signal: AbortSignal.timeout(1000)})).ok) return;
    } catch {}
    if (app.exitCode !== null || Date.now() > deadline) throw new Error(`Bundled API did not start.\n${logs}`);
    await new Promise(resolveWait => setTimeout(resolveWait, 300));
  }
}

function windowTitle() {
  const output = execFileSync('tasklist',
    ['/FI', 'IMAGENAME eq Aventics WorkTrack.exe', '/V', '/FO', 'CSV'], {encoding: 'latin1', windowsHide: true});
  const row = output.split(/\r?\n/).find(line => line.includes('"Aventics WorkTrack.exe"'));
  return row?.split('","').at(-1)?.replace(/"$/, '') || '';
}

let browser;
let page;
try {
  await waitForApi();
  const login = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-requested-with': 'aventics-worktrack'},
    body: JSON.stringify({username: 'admin', password})
  });
  assert.equal(login.status, 200, `Packaged login failed: ${await login.text()}`);
  assert.ok(existsSync(join(dataRoot, 'shared', 'catalog.sqlite')), 'The packaged app must use the configured DATA_ROOT');

  if (portable) {
    closeWindow = async () => {
      execFileSync('powershell', ['-NoProfile', '-Command',
        "Get-Process -Name 'Aventics WorkTrack' -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | ForEach-Object { $_.CloseMainWindow() | Out-Null }"],
        {windowsHide: true});
    };
    let title = '';
    for (let attempt = 0; attempt < 40 && !title; attempt++) {
      title = windowTitle();
      if (!title) await new Promise(resolveWait => setTimeout(resolveWait, 250));
    }
    assert.equal(title, 'Aventics WorkTrack');
    console.log(`Portable desktop smoke passed: ${exe} started its bundled API from DATA_ROOT, accepted a login and opened its window.`);
  } else {
    closeWindow = async () => {await page?.close();};
    const deadline = Date.now() + 60000;
    while (true) {
      try {
        if ((await fetch(`http://127.0.0.1:${debugPort}/json/version`, {signal: AbortSignal.timeout(1000)})).ok) break;
      } catch {}
      if (Date.now() > deadline) throw new Error(`The packaged window did not expose a debugging port.\n${logs}`);
      await new Promise(resolveWait => setTimeout(resolveWait, 300));
    }
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`);
    for (let attempt = 0; attempt < 60 && !page; attempt++) {
      page = browser.contexts()[0]?.pages()[0];
      if (!page) await new Promise(resolveWait => setTimeout(resolveWait, 500));
    }
    if (!page) throw new Error(`Packaged app exposed no window.\n${logs}`);
    await page.getByRole('heading', {name: 'Sign in', exact: true}).waitFor({timeout: 30000});
    assert.equal(await page.getByRole('menubar', {name: 'Application menu'}).count(), 1);
    assert.equal(await page.locator('.av-window-menu').evaluate(node => node.getBoundingClientRect().height), 32);
    assert.equal(await page.locator('.accent-strip').evaluate(node => node.getBoundingClientRect().top), 32);
    await page.getByLabel('Username', {exact: true}).fill('admin');
    await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Sign in', exact: true}).click();
    await page.getByRole('heading', {name: 'Overview', exact: true}).waitFor({timeout: 30000});
    console.log(`Packaged desktop smoke passed: ${exe} served its bundled API from DATA_ROOT, signed in with a 32 px menu.`);
  }
} finally {
  await browser?.close().catch(() => {});
  await stop();
  rmSync(dataRoot, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
