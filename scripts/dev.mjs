import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
const login = 'http://127.0.0.1:5173/login';

async function running() {
  try {
    const response = await fetch(login, {redirect:'error', signal:AbortSignal.timeout(1500)});
    const html = await response.text();
    return response.ok && html.includes('<title>SmartEV</title>') &&
      html.includes('/@vite/client') && html.includes('/src/main.jsx');
  } catch {
    return false;
  }
}

if (!args.length && await running()) {
  console.log('Smart EV is already running. Open ' + login);
} else {
  const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  const child = spawn(process.execPath, [vite, ...args], {stdio:'inherit'});
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1);
  });
}
