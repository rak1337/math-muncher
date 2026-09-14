import {test} from 'node:test';
import assert from 'node:assert/strict';
import {updateHistory} from './history-state';
test('a delayed import preserves notes edited while decryption is pending',async()=>{
 const state={current:[{id:'old',notes:'original'}]};
 let finish!:()=>void;const pending=new Promise<void>(resolve=>{finish=resolve;});
 const imported=(async()=>{await pending;return updateHistory(state,latest=>[{id:'import',notes:''},...latest]);})();
 updateHistory(state,latest=>latest.map(r=>({...r,notes:'edited during import'})));
 finish();assert.equal((await imported)[1].notes,'edited during import');
});
test('overlapping completions retain both records and respect history capacity',()=>{
 const state={current:Array.from({length:20},(_,id)=>id)};
 updateHistory(state,latest=>[100,...latest]);updateHistory(state,latest=>[101,...latest]);
 assert.deepEqual(state.current.slice(0,3),[101,100,0]);assert.equal(state.current.length,20);
});
