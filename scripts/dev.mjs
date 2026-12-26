// npm start: keeps public/assets/i18n in sync with i18n/** and runs the Angular dev server.
import { spawn } from 'node:child_process';
const opts = { stdio: 'inherit', shell: true };
const watcher = spawn('node scripts/build-i18n.mjs --watch', opts);
const serve = spawn('npx ng serve --open', opts);
const stop = () => { watcher.kill(); serve.kill(); process.exit(); };
serve.on('exit', stop);
process.on('SIGINT', stop);
