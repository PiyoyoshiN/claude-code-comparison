import test from 'node:test';
import assert from 'node:assert/strict';
import {canReplaceSignal} from '../ui/signal.mjs';

test('reunion remains visible through simultaneous survival and ally notices',()=>{
  for(const kind of ['', 'survive','crosscut','reclaim']){
    assert.equal(canReplaceSignal('reunion',1800,0,kind),false);
    assert.equal(canReplaceSignal('reunion',1800,1799,kind),false);
    assert.equal(canReplaceSignal('reunion',1800,1800,kind),true);
  }
  assert.equal(canReplaceSignal('combat',1800,0,'reunion'),true);
  assert.equal(canReplaceSignal('combat',1800,0,''),true);
});
