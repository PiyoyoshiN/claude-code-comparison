import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expedition,readExpedition,recordLife,settleRoom,succeedLife,advanceRoom,loot} from '../company/campaign.mjs';
import {previousTitles,earnedTitles,titleList,titleName,titleNotice,titles} from '../company/honours.mjs';

const reload=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));

test('each active title has its own save key, name, task and place in the book',()=>{
  const ids=titles.map(t=>t.id);
  assert.equal(ids.length,33);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(new Set(titles.map(t=>t.name)).size,ids.length);
  assert.deepEqual(earnedTitles([...ids,'echo','<img>'],null),ids);
  assert.equal(titleName('<img>'),'');
  assert.match(titleNotice([ids.at(-1)],ids.length),/全称号達成/);
  const book=titleList([],false);
  assert.equal((book.match(/<ul /g)||[]).length,1);
  assert.equal((book.match(/<li /g)||[]).length,ids.length);
  assert.doesNotMatch(book,/data-chapter|<ul [^>]*hidden|第一・第二形態/);
  assert.doesNotMatch(book,/残響消去|ハード|UR＋|ノーマル|15秒/);
  assert.match(titleList([],true),/ハードで残響を一度も連れずに/);
  assert.match(titleList(['bounty'],false,'bounty'),/満ちる月/);
  const guide=readFileSync(new URL('../docs/honours.md',import.meta.url),'utf8');
  for(const t of titles)assert.ok(guide.includes('| '+t.name+' | '+t.task+' |'),t.id);
});

test('inactive receipts are retained without rewarding unrelated conditions or re-equipping old names',()=>{
  const data={titles:['blade','vigor','reply','five','together','echo','tide','invalid'],retiredTitles:['carry','blade']};
  assert.deepEqual(previousTitles(data),['carry','blade','vigor','reply','five','together']);
  assert.deepEqual(earnedTitles(data.titles,null),['echo','tide']);
  assert.equal(titleName('blade'),'');
  assert.deepEqual(previousTitles({titles:null}),[]);
});

test('old saves restore only provable conditions across generations without combining their gear',()=>{
  const run=expedition(52,'blade',2);
  run.company=['blade','blade','chime','weaver','ward'].map(role=>recordLife({...run,role}));
  run.company[0].relics={normal:1,haste:1,crit:1};
  run.company[1].relics={stride:1,spring:1,glide:1};
  run.company[2].training=7;
  const before=earnedTitles([],reload(run));
  assert.deepEqual(before,['echo','tower','forge']);
  run.company[2].training=8;
  run.company[3].relics={mirror:1};
  run.company[4].vigor=3;
  run.company.push(recordLife({...run,role:'smith'}));
  run.crosscuts=1;run.echoKills=2;
  const after=earnedTitles(before,reload(run));
  assert.deepEqual(after,['echo','cross','company','star','rare','tower','forge']);
  assert.deepEqual(earnedTitles(after,expedition(21)),after);
});

test('UR and each hard-exclusive UR+ have independent receipts, without stack or set titles',()=>{
  const run=expedition(32,'blade',5,0,true);
  const gear=()=>earnedTitles([],reload(run)).filter(id=>!['tower','forge','sky','tide','heart'].includes(id));
  run.relics={haste:3,crit:1,normal:1,stride:1,glide:1,brake:1};
  assert.deepEqual(gear(),[]);
  for(const id of ['ruthless','bounty']){
    run.relics={[id]:1};
    assert.deepEqual(gear(),[id]);
  }
  run.relics={vessel:1,bounty:1,ruthless:1};
  assert.deepEqual(gear(),['rare','ruthless','bounty']);
});

test('finishing twice requires a new clear. Reloading the first ending never counts again',()=>{
  const finish=run=>{
    assert.ok(settleRoom({run,phase:'clear',player:{hp:run.hp}}));
    assert.equal(run.phase,'won');
    return reload(run);
  };
  const first=finish(expedition(77,'blade',4,29));
  const ids=earnedTitles([],first);
  assert.ok(ids.includes('alone')&&!ids.includes('twice'));
  assert.deepEqual(earnedTitles(ids,reload(first)),ids);
  for(const hard of [false,true]){
    const second=finish(expedition(78,'blade',first.mastery,29,hard));
    const wins=earnedTitles([],second);
    assert.equal(wins.includes('alone'),!hard);
    assert.equal(wins.includes('alone-hard'),hard);
    assert.ok(wins.includes('twice'));
    second.company=[recordLife(second)];
    assert.ok(!earnedTitles([],reload(second)).some(id=>id.startsWith('alone')));
  }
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
    const expected=picks.length===3?['heir']:[];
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
