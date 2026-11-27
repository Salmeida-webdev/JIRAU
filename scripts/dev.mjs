import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const valueAfter = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const viteHost = valueAfter('--host', '127.0.0.1');
const vitePort = valueAfter('--port', '5173');
const strictPort = args.includes('--strictPort');
const shimPath = join(root, 'network-interfaces-shim.mjs');
const childEnv = { ...process.env };

// The managed preview container cannot enumerate host interfaces; this shim
// only affects that container and leaves normal local development untouched.
if (childEnv.SITES_MANAGED_LINUX_CONTAINER === '1') {
  childEnv.NODE_OPTIONS = `${childEnv.NODE_OPTIONS || ''} --import=${shimPath}`.trim();
}

const worker = spawn(process.execPath, [join(root, '../node_modules/wrangler/bin/wrangler.js'), 'dev', '--local', '--port', '8787'], { cwd: join(root, '..'), env: childEnv, stdio: 'inherit' });
const viteArgs = [join(root, '../node_modules/vite/bin/vite.js'), '--host', viteHost, '--port', vitePort];
if (strictPort) viteArgs.push('--strictPort');
const vite = spawn(process.execPath, viteArgs, { cwd: join(root, '..'), env: childEnv, stdio: 'inherit' });

let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  worker.kill('SIGTERM');
  vite.kill('SIGTERM');
  process.exitCode = code;
};

worker.on('error', error => { console.error('Falha ao iniciar o Worker local:', error.message); stop(1); });
vite.on('error', error => { console.error('Falha ao iniciar a interface local:', error.message); stop(1); });
worker.on('exit', code => { if (!stopping) stop(code ?? 1); });
vite.on('exit', code => { if (!stopping) stop(code ?? 1); });
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
