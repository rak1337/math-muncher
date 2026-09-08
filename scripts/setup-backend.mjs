import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const [command,args] of [['python3',['-m','venv','backend/.venv']],['backend/.venv/bin/python',['-m','pip','install','-r','backend/requirements.txt']]]){const result=spawnSync(command,args,{cwd:root,stdio:'inherit'});if(result.status!==0){process.exit(result.status||1);}}
