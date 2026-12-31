import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expedition,readExpedition,recordLife,settleRoom,succeedLife,advanceRoom,loot} from '../company/campaign.mjs';
import {earnedTitles,titleList,titleName,titleNotice,titles} from '../company/honours.mjs';

const original=['echo','reply','tower','forge','sky','tide','heart','reprise'];
const reload=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));

test('every new title has a stable ID in the naming brief and can be equipped independently',()=>{
  const prompt=readFileSync(new URL('../docs/gemini-titles.txt',import.meta.url),'utf8');
  const proposed=Array.from(prompt.matchAll(/^([a-z]+) /gm),m=>m[1]);
  const ids=titles.map(t=>t.id);
  assert.equal(new Set(ids).size,45);
  assert.equal(new Set(titles.map(t=>t.name)).size,45);
  assert.deepEqual([...original,...proposed,'solo-tower','solo-forge','solo-sky','solo-tide','solo-heart'].sort(),[...ids].sort());
  assert.deepEqual(earnedTitles([...ids,'echo','<img>'],null),ids);
  assert.equal(titleName('<img>'),'');
  assert.match(titleNotice([ids.at(-1)],ids.length),/全称号達成/);
  assert.doesNotMatch(titleList(original,true),/全称号達成/);
  assert.doesNotMatch(titleList([],false),/残響消去|ハード|15秒/);
  assert.match(titleList(['reunion'],false,'reunion'),/15秒/);
});

test('old saves restore only provable conditions across generations without combining their gear',()=>{
  const run=expedition(52,'blade',2);
  run.company=['blade','blade','chime','weaver','ward'].map(role=>recordLife({...run,role}));
  run.company[0].relics={normal:1,haste:1,crit:1};
  run.company[1].relics={stride:1,spring:1,glide:1};
  run.company[2].training=7;
  const before=earnedTitles([],reload(run));
  assert.deepEqual(before,['echo','blades','gears','tower','forge']);
  run.company[2].training=8;
  run.company[3].relics={mirror:1};
  run.company[4].vigor=3;
  run.company.push(recordLife({...run,role:'smith'}));
  run.crosscuts=1;run.echoKills=2;
  const after=earnedTitles(before,reload(run));
  assert.deepEqual(after,['echo','reply','cross','trained','company','blades','gears','star','rare','tower','forge','vigor']);
  assert.deepEqual(earnedTitles(after,expedition(21)),after);
});

test('stat ranks stack but count just once toward sets and never turn old gear into new series',()=>{
  const run=expedition(32);
  run.relics={haste:1,hasteR:1,hasteSR:1};
  assert.deepEqual(earnedTitles([],reload(run)),['stack']);
  run.relics={haste:3,crit:1,normal:1,stride:1,glide:1,brake:1};
  assert.deepEqual(earnedTitles([],reload(run)),['blades','gears','both','stack']);
  delete run.gearVersion;
  assert.ok(!earnedTitles([],reload(run)).includes('stack'));
});

test('goldwing needs a cleared room and a real encounter, not just a bird spawn',()=>{
  const r=expedition(35,'blade',0,1);
  r.bird=true;
  assert.deepEqual(earnedTitles([],reload(r)),[]);
  r.phase='reward';assert.deepEqual(earnedTitles([],reload(r)),['bird']);
  r.position=0;assert.deepEqual(earnedTitles([],reload(r)),[]);
});

test('restore inheritance only before a new reward could account for the matching gear',()=>{
  const r=expedition(411,'blade',4,23);
  r.relics={bank:1,edge:3,hasteR:2};
  assert.ok(settleRoom({run:r,phase:'fallen'}));
  const recovered=run=>earnedTitles([],reload(run)).filter(id=>id==='carry'||id==='heir');
  assert.deepEqual(recovered(r),[]);
  for(const picks of [[],['edge'],['edge','bank'],['edge','bank','hasteR']]){
    const next=reload(r);
    assert.ok(succeedLife(next,'blade',picks));
    const expected=picks.length===3?['carry','heir']:picks.length?['carry']:[];
    assert.deepEqual(recovered(next),expected);
    assert.deepEqual(recovered({...next,phase:'reward'}),expected);
    assert.deepEqual(recovered({...next,role:'ward'}),[]);
    assert.deepEqual(recovered({...next,relics:{edge:2}}),[]);
    assert.deepEqual(recovered({...next,relics:{heart:1}}),[]);
    const saved=earnedTitles([],reload(next));
    next.phase='reward';
    assert.ok(advanceRoom(next,loot(next)[0]));
    assert.deepEqual(recovered({...next,relics:{edge:1}}),[]);
    for(const id of expected)assert.ok(earnedTitles(saved,reload(next)).includes(id));
  }
});
