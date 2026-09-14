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
