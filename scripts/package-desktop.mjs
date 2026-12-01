// Build a self-contained Windows portable .exe.
// Stages the API, web UI and a Node runtime beside the Electron shell, verifies the
// staged server with that exact runtime, then packages it with electron-builder.
import {execSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const stage = join(root, 'build', 'desktop-runtime');
const output = join(root, 'build', 'desktop');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(origin, child) {
  const deadline = Date.now() + 40000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Staged API exited with code ${child.exitCode}`);
    try {
      const response = await fetch(`${origin}/api/health`, {signal: AbortSignal.timeout(1000)});
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Staged API did not become healthy');
}

console.log('WorkTrack packaging: building web and API');
execSync('npm run build', {cwd: root, stdio: 'inherit'});

console.log('WorkTrack packaging: staging runtime');
rmSync(stage, {recursive: true, force: true});
mkdirSync(join(stage, 'apps', 'server'), {recursive: true});
mkdirSync(join(stage, 'apps', 'web'), {recursive: true});
cpSync(join(root, 'apps', 'server', 'dist'), join(stage, 'apps', 'server', 'dist'), {recursive: true});
cpSync(join(root, 'apps', 'web', 'dist'), join(stage, 'apps', 'web', 'dist'), {recursive: true});
copyFileSync(join(root, 'apps', 'server', 'package.json'), join(stage, 'apps', 'server', 'package.json'));

// A clean production dependency tree, installed for the same Node ABI as the bundled runtime.
// electron-builder skips a root-level node_modules in extraResources, but copies a nested one.
writeFileSync(join(stage, 'package.json'), JSON.stringify({
  name: 'aventics-worktrack-runtime', version: pkg.version, private: true,
  description: 'Aventics WorkTrack desktop runtime'
}, null, 2));
execSync('npm install --omit=dev --no-package-lock --no-audit --no-fund', {cwd: join(stage, 'apps', 'server'), stdio: 'inherit'});

const nodeExecutable = process.execPath;
copyFileSync(nodeExecutable, join(stage, 'node.exe'));
const licenseCandidates = [
  join(dirname(nodeExecutable), 'LICENSE'),
  join(dirname(nodeExecutable), 'LICENSE.txt'),
  join(dirname(nodeExecutable), '..', 'LICENSE')
];
const license = licenseCandidates.find(candidate => existsSync(candidate));
if (license) copyFileSync(license, join(stage, 'NODE-LICENSE.txt'));
else writeFileSync(join(stage, 'NODE-LICENSE.txt'),
  `This package bundles the Node.js ${process.version} runtime.\nNode.js is licensed under the MIT license; see https://nodejs.org/en/about/previous-releases for the license text of this release.\n`);

console.log('WorkTrack packaging: verifying the staged server with the bundled Node runtime');
const port = await freePort();
const dataRoot = mkdtempSync(join(tmpdir(), 'worktrack-package-check-'));
const api = spawn(join(stage, 'node.exe'), ['apps/server/dist/index.js'], {
  cwd: stage, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  env: {...process.env, DATA_ROOT: dataRoot, PORT: String(port), HOST: '127.0.0.1',
    BOOTSTRAP_ADMIN_USERNAME: 'admin', BOOTSTRAP_ADMIN_PASSWORD: 'Packaging-Check!2026', SESSION_SECURE: 'false'}
});
let logs = '';
api.stdout.on('data', chunk => {logs += chunk;});
api.stderr.on('data', chunk => {logs += chunk;});
try {
  await waitForHealth(`http://127.0.0.1:${port}`, api);
  const login = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-requested-with': 'aventics-worktrack'},
    body: JSON.stringify({username: 'admin', password: 'Packaging-Check!2026'})
  });
  if (!login.ok) throw new Error(`Staged login failed (${login.status}): ${await login.text()}`);
  console.log('WorkTrack packaging: staged API and SQLite verified');
} catch (error) {
  throw new Error(`${error.message}\n${logs.slice(-2000)}`);
} finally {
  if (api.exitCode === null) {
    const exited = new Promise(resolveExit => api.once('exit', resolveExit));
    api.kill();
    await exited;
  }
  rmSync(dataRoot, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}

console.log('WorkTrack packaging: building the portable executable');
execSync('npx --no-install electron-builder --win portable --x64 --config electron-builder.yml', {
  cwd: root, stdio: 'inherit', env: {...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false'}
});

const artifact = join(output, `Aventics-WorkTrack-${pkg.version}-portable.exe`);
if (!existsSync(artifact)) throw new Error(`Expected artifact was not produced: ${artifact}`);
const hash = createHash('sha256').update(readFileSync(artifact)).digest('hex');
writeFileSync(`${artifact}.sha256`, `${hash}  ${basename(artifact)}\n`);
writeFileSync(join(output, 'build-manifest.json'), JSON.stringify({
  product: 'Aventics WorkTrack', version: pkg.version,
  artifact: basename(artifact), sha256: hash,
  bundledNode: process.version, builtAt: new Date().toISOString()
}, null, 2) + '\n');
console.log(`WorkTrack packaging: ${artifact}\nsha256 ${hash}`);
