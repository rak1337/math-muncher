import { test } from "node:test";
import assert from "node:assert/strict";
import { rotatePlane, coordinateFunction } from "./dimensions";
test("higher dimensional rotation preserves norm, is reversible, and exposes hidden coordinates", () => {
  const p = [1,2,3,4,5,6,7,8];
  const q = rotatePlane(p,0,7,Math.PI/3);
  assert.ok(Math.abs(p.reduce((s,x)=>s+x*x,0)-q.reduce((s,x)=>s+x*x,0)) < 1e-10);
  rotatePlane(q,0,7,-Math.PI/3).forEach((x,i)=>assert.ok(Math.abs(x-p[i])<1e-10));
  assert.ok(Math.abs(rotatePlane([0,0,0,1],0,3,Math.PI/2)[0]+1)<1e-12);
  assert.throws(()=>rotatePlane(p,0,0,1));
});
test("coordinate formulas preserve domains and reject undeclared parameters and assignments", () => {
  assert.ok(Number.isNaN(coordinateFunction("sqrt(t)")(-1)));
  assert.ok(Math.abs(coordinateFunction("cos(2t)")(Math.PI)-1)<1e-12);
  assert.throws(()=>coordinateFunction("a sin(t)"));
  assert.throws(()=>coordinateFunction("t=3"));
});
