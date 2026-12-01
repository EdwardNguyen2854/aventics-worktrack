import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import dotenv from 'dotenv';
import electron from 'electron';
import {createRequire} from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
dotenv.config({path: resolve(root, '.env')});
const {serverUrl} = createRequire(import.meta.url)('../desktop/server-url.cjs');
let server;
let desktop;
let stopping = false;
function cleanup() {
  if (stopping) return;
  stopping = true;
  desktop?.kill();
  server?.kill(); // Only the API process started by this launcher.
}
process.on('SIGINT', () => {cleanup(); process.exit(130);});
process.on('SIGTERM', () => {cleanup(); process.exit(143);});
process.on('exit', cleanup);

async function health(url) {
  try {
    const response = await fetch(new URL('/api/health', url), {signal: AbortSignal.timeout(1500)});
    const data = await response.json();
    return response.ok && data.app === 'aventics-worktrack' && data.status === 'ok';
  } catch {return false;}
}

try {
  const remote = !!process.env.WORKTRACK_SERVER_URL;
  const url = serverUrl(process.env.WORKTRACK_SERVER_URL || `http://127.0.0.1:${process.env.PORT || 4177}`);
  if (!await health(url)) {
    if (remote) throw new Error(`WorkTrack API unavailable at ${url.origin}. Check your server URL and network.`);
    if (!existsSync(resolve(root, '.env')) && !process.env.DATA_ROOT) {
      throw new Error('Create .env from .env.example and configure DATA_ROOT and a secure bootstrap password first.');
    }
    if (!existsSync(resolve(root, 'apps/web/dist/index.html')) ||
        !existsSync(resolve(root, 'apps/server/dist/index.js'))) {
      throw new Error('Build the application first: npm run build');
    }
    server = spawn(process.execPath, ['apps/server/dist/index.js'], {
      cwd: root, stdio: 'inherit', env: {...process.env, HOST: '127.0.0.1'}
    });
    let startupError;
    server.once('error', error => {startupError = error;});
    server.once('exit', (code, signal) => {
      if (stopping) return;
      console.error(`WorkTrack API stopped (${signal || code}). Closing desktop; review the server output before restarting.`);
      process.exitCode = 1;
      cleanup();
    });
    const deadline = Date.now() + 40000;
    while (!await health(url)) {
      if (startupError) throw startupError;
      if (server.exitCode !== null) throw new Error(`API exited with code ${server.exitCode}. Review its output above.`);
      if (Date.now() > deadline) throw new Error('API startup timed out. Review its output above.');
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  }
  desktop = spawn(electron, [resolve(root, 'desktop/main.cjs')], {
    cwd: root, stdio: 'inherit', env: {...process.env, WORKTRACK_SERVER_URL: url.origin}
  });
  desktop.once('error', error => {
    console.error(error.message);
    process.exitCode = 1;
    cleanup();
  });
  desktop.once('exit', code => {
    process.exitCode ||= code ?? 1;
    cleanup();
  });
} catch (error) {
  console.error(`WorkTrack: ${error.message}`);
  process.exitCode = 1;
  cleanup();
}
