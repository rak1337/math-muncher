import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const python=fileURLToPath(new URL('../backend/.venv/bin/python',import.meta.url));
if(!existsSync(python)){console.error('Run npm run setup:backend once to install the local mathematics service.');process.exit(1);}
const backend=spawn(python,['backend/server.py'],{cwd:root,stdio:'inherit'});
const vite=spawn(process.execPath,['node_modules/vite/bin/vite.js',...process.argv.slice(2)],{cwd:root,stdio:'inherit'});
let closing=false;
function close(code=0){if(closing)return;closing=true;process.exitCode=code;backend.kill('SIGTERM');vite.kill('SIGTERM');setTimeout(()=>process.exit(code),150).unref();}
backend.on('error',e=>{console.error(e.message);close(1);});vite.on('error',e=>{console.error(e.message);close(1);});
backend.on('exit',code=>close(code||0));vite.on('exit',code=>close(code||0));process.on('SIGINT',()=>close());process.on('SIGTERM',()=>close());
