import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appendStoredSnapshot} from './snapshot-storage';
test('sequential saves from stale tabs retain previously completed saves',()=>{
 let data='[]';const storage={getItem:()=>data,setItem:(_key:string,value:string)=>{data=value;}};
 const parse=(source:string)=>JSON.parse(source) as string[];
 appendStoredSnapshot(storage,'history','tab A',parse);
 assert.deepEqual(appendStoredSnapshot(storage,'history','tab B',parse),['tab B','tab A']);
});
test('malformed storage or quota failure is not replaced with a partial history',()=>{
 let writes=0;const broken={getItem:()=>'{',setItem:()=>{writes++;}};
 assert.throws(()=>appendStoredSnapshot(broken,'history','new',JSON.parse));assert.equal(writes,0);
 const full={getItem:()=>JSON.stringify(Array.from({length:20},(_,i)=>i)),setItem:()=>{throw Error('quota');}};
 assert.throws(()=>appendStoredSnapshot(full,'history',99,JSON.parse),/quota/);
});

test('simultaneous snapshot saves request one exclusive lock and retain both records',async()=>{
 const {saveSnapshot}=await import('./snapshot-storage');
 let data='[]',tail=Promise.resolve();const names:string[]=[];
 const locks={request(name:string,options:{mode:string},callback:()=>unknown){
  names.push(name);assert.equal(options.mode,'exclusive');
  const next=tail.then(callback);tail=next.then(()=>{},()=>{});return next;
 }} as unknown as Pick<LockManager,'request'>;
 const storage={getItem:()=>data,setItem:(_key:string,value:string)=>{data=value;}};
 await Promise.all([saveSnapshot(storage,'same','A',JSON.parse,locks),saveSnapshot(storage,'same','B',JSON.parse,locks)]);
 assert.deepEqual(JSON.parse(data),['B','A']);assert.deepEqual(names,['axioryn:snapshot:same','axioryn:snapshot:same']);
});
test('unsupported lock service fails without touching storage',async()=>{
 const {saveSnapshot}=await import('./snapshot-storage');let touched=false;
 await assert.rejects(saveSnapshot({getItem:()=>{touched=true;return '[]';},setItem:()=>{touched=true;}},'x',1,JSON.parse,null),/Web Locks/);
 assert.equal(touched,false);
});
