import {test} from 'node:test';import assert from 'node:assert/strict';
import {fraction,fractionOperation} from './fractions';
test('fraction normalization handles signs and zero',()=>{assert.deepEqual(fraction(2,-4),{n:-1,d:2});assert.deepEqual(fraction(0,7),{n:0,d:1});assert.throws(()=>fraction(1,0));assert.throws(()=>fraction(1.5,2));});
test('fraction operations preserve exact rational values',()=>{assert.deepEqual(fractionOperation(fraction(1,3),fraction(1,6),'add'),{n:1,d:2});assert.deepEqual(fractionOperation(fraction(-2,3),fraction(3,4),'multiply'),{n:-1,d:2});});
