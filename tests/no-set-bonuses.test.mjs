import test from 'node:test';
import assert from 'node:assert/strict';
import {statsFor} from '../content/relics.mjs';
import {expedition,lifeStats,recordLife,readExpedition,sharedCompanyFor} from '../company/campaign.mjs';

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
  delete member.setRules;delete member.statsVersion;
  member.stats.power+=1;
  member.stats.speed+=2; // Preserve unrelated historical stats.
  run.company=[member];
  const reload=r=>readExpedition(JSON.parse(JSON.stringify({version:1,run:r})));
  const once=reload(run),twice=reload(once);
  assert.equal(once.company[0].stats.power,member.stats.power-1);
  assert.equal(once.company[0].stats.speed,member.stats.speed);
  assert.deepEqual(twice.company[0].stats,once.company[0].stats);
});

test('both legacy and partially migrated rosters recover the exact power and dodge delay',()=>{
  const fixtures=[
    {gearVersion:1,relics:{regicide:1,ribbon:1,breach:1},key:'power',original:5,partial:5,expected:4},
    {gearVersion:1,relics:{counter:1,engine:1,bank:1},skips:2,key:'dashCd',original:37,partial:37,expected:44},
    {gearVersion:2,relics:{freeze:1,engine:1,glide:1},key:'dashCd',original:42,partial:49,expected:50}
  ];
  for(const {gearVersion,relics,skips=0,key,original,partial,expected} of fixtures){
    const run={...expedition(31,'blade',5,12),gearVersion,relics,skips};
    for(const resaved of [false,true]){
      const member=recordLife(run);
      delete member.statsVersion;
      if(!resaved)delete member.setRules;
      member.stats[key]=resaved?partial:original;
      member.stats.speed+=2;
      run.company=[member];
      const copy=readExpedition({version:1,run}).company[0];
      assert.equal(copy.stats[key],expected);
      assert.equal(copy.stats.speed,member.stats.speed);
      for(const source of ['roster','normalCompany']){
        const [shared]=sharedCompanyFor({version:1,[source]:[member]});
        assert.deepEqual(shared.stats,copy.stats);
      }
      // New snapshots must keep even a later balance change on that same stat.
      copy.stats[key]+=3;
      assert.equal(sharedCompanyFor({version:1,roster:[copy]})[0].stats[key],expected+3);
    }
  }
});
