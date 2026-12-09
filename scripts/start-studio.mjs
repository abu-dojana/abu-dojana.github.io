import { spawn } from 'node:child_process';
import http from 'node:http';
import process from 'node:process';

const PORT = Number(process.env.STUDIO_PORT || 4321);
const STUDIO_URL = `http://127.0.0.1:${PORT}/studio/`;

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

function waitForServer(url, retries = 60) {
  return new Promise(resolve => {
    const attempt = remaining => {
      const req = http.get(url, res => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => {
        if (remaining <= 0) resolve(false);
        else setTimeout(() => attempt(remaining - 1), 350);
      });
      req.setTimeout(1500, () => {
        req.destroy();
        if (remaining <= 0) resolve(false);
        else setTimeout(() => attempt(remaining - 1), 350);
      });
    };
    attempt(retries);
  });
}

console.log(`Starting Portfolio Studio at ${STUDIO_URL} ...`);

const isWin = process.platform === 'win32';
const child = spawn(
  isWin ? 'npx.cmd' : 'npx',
  ['astro', 'dev', '--host', '127.0.0.1', '--port', String(PORT)],
  { stdio: 'inherit', shell: isWin },
);

waitForServer(`http://127.0.0.1:${PORT}/__studio/api/status`).then(ready => {
  if (ready) {
    console.log(`\nPortfolio Studio is ready -> ${STUDIO_URL}`);
    openBrowser(STUDIO_URL);
  }
});

const shutdown = () => {
  child.kill('SIGINT');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
child.on('exit', code => process.exit(code ?? 0));
