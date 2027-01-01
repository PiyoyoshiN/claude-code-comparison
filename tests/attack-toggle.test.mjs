import test from 'node:test';
import assert from 'node:assert/strict';
import {attackToggle} from '../company/attack-toggle.mjs';
import {HZ} from '../content/math.mjs';

test('only a continuous hold toggles once. Partial presses, repeat and different touch IDs cannot combine',()=>{
  const changes=[];
  const a=attackToggle({setAttribute(key,value){
    assert.equal(key,'aria-pressed');changes.push(value);
  }});
  const run=n=>Array.from({length:n},()=>a.tick());
  const hold=.6*HZ;
  for(const id of [7,8,'KeyJ']){
    a.press(id);assert.ok(run(hold-1).every(Boolean));a.release(id);
    assert.equal(a.tick(),false);
  }
  a.press(9);run(hold-1);a.release(8);assert.deepEqual(changes,['false']);
  assert.equal(a.tick(),true);assert.deepEqual(changes,['false','true']);
  a.press(9);run(hold*3);a.release(9);assert.ok(run(hold).every(Boolean));
  a.press('KeyJ');run(hold-1);assert.equal(a.tick(),false);
  assert.ok(run(hold).every(x=>!x));a.release('KeyJ');assert.equal(a.tick(),false);
  assert.deepEqual(changes,['false','true','false']);
  a.press(4);run(hold);a.reset();assert.equal(a.tick(),false);
});
