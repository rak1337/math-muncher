import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readContourHistory,validateContourRecord,exportContourRecord,importContourRecord} from './contour-record';
const record={title:'Pole inside',expression:'1/z',parameters:{a:2},path:{re:0,im:0,radius:1,direction:1},samples:256};
test('contour records preserve configuration without trusting cached results',()=>{
 assert.deepEqual(readContourHistory(JSON.stringify([record])),[record]);
 assert.deepEqual(validateContourRecord({...record,result:{re:0,im:999}}),record);
 const copy=validateContourRecord(record);copy.path.radius=2;assert.equal(record.path.radius,1);
});
test('contour record boundaries reject malformed histories and worker budgets',()=>{
 for(const patch of [{samples:4096},{expression:''},{parameters:{a:6}},{parameters:{x:1}},{path:{...record.path,radius:0}},{path:{...record.path,re:null}},{title:'a'.repeat(121)}])assert.throws(()=>validateContourRecord({...record,...patch}));
 assert.throws(()=>readContourHistory(JSON.stringify(Array(21).fill(record))));assert.throws(()=>readContourHistory('{}'));
});

test('contour file envelope is versioned and never imports a cached estimate',()=>{
 const row=validateContourRecord(record);assert.deepEqual(importContourRecord(exportContourRecord(row)),row);
 assert.throws(()=>importContourRecord(JSON.stringify(record)));
 assert.throws(()=>importContourRecord(JSON.stringify({format:'axioryn-animation-v1',settings:record})));
 assert.throws(()=>importContourRecord(' '.repeat(8193)));
 assert.deepEqual(importContourRecord(JSON.stringify({format:'axioryn-contour-v1',settings:{...record,result:123}})),record);
});
