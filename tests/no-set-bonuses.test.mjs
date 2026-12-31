import test from 'node:test';
import assert from 'node:assert/strict';
import {statsFor} from '../content/relics.mjs';
import {expedition,lifeStats,recordLife,readExpedition} from '../company/campaign.mjs';

test('collecting families no longer adds stats in either catalogue',()=>{
  const relics={edge:1,tempo:1,reach:1};
  assert.equal(statsFor({relics,marks:{}}).power,4);
  const run=expedition(4,'blade',5);
  run.relics={edge:1,reach:1,split:1};
  assert.equal(lifeStats(run).power,5);
  assert.equal(lifeStats({...run,gearVersion:1,relics}).power,5);
});

test('old companion snapshots lose only the retired bonus, once',()=>{
  const run=expedition(7,'blade',5);
  const member=recordLife({...run,relics:{edge:1,reach:1,split:1}});
  delete member.setRules;
  member.stats.power+=1;
  member.stats.speed+=2; // Preserve unrelated historical stats.
  run.company=[member];
  const reload=r=>readExpedition(JSON.parse(JSON.stringify({version:1,run:r})));
  const once=reload(run),twice=reload(once);
  assert.equal(once.company[0].stats.power,member.stats.power-1);
  assert.equal(once.company[0].stats.speed,member.stats.speed);
  assert.deepEqual(twice.company[0].stats,once.company[0].stats);
});
