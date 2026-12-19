// Start the built application; no test-only routes or code enter the application.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:net';

export async function assertPortAvailable(port) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', error => reject(new Error(`Acceptance port ${port} is unavailable: ${error.code}`)));
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}


export async function startAcceptanceServer() {
  await assertPortAvailable(3179);
  const root = process.cwd();
  if (!existsSync('.next/BUILD_ID')) throw new Error('Build the production application before acceptance tests');
  const standalone = path.join(root, '.next/standalone');
  await mkdir(path.join(standalone, '.next'), { recursive: true });
  await cp('.next/static', path.join(standalone, '.next/static'), { recursive: true });
  if (existsSync('public')) await cp('public', path.join(standalone, 'public'), { recursive: true });
  const server = spawn(process.execPath, [path.join(standalone, 'server.js')], { cwd: standalone, env: { ...process.env, NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: '3179' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; server.stdout.on('data', chunk => { log = (log + chunk).slice(-8000); }); server.stderr.on('data', chunk => { log = (log + chunk).slice(-8000); });
  const stop = async () => { if (server.exitCode !== null) return; server.kill('SIGTERM'); await new Promise(resolve => { const timer = setTimeout(() => { server.kill('SIGKILL'); resolve(); }, 5000); server.once('exit', () => { clearTimeout(timer); resolve(); }); }); };
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error(`Acceptance server exited: ${log}`);
      try { const response = await fetch('http://127.0.0.1:3179/', { signal: AbortSignal.timeout(1000) }); if (response.ok) return { baseURL: 'http://127.0.0.1:3179', stop }; } catch {}
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error(`Acceptance server did not become ready: ${log}`);
  } catch (error) { await stop(); throw error; }
}
