import test from 'node:test';
import assert from 'node:assert/strict';
import {newRun,choicesFor,Tape} from '../engine.mjs';
import {ROOMS,roomsFor,capFor} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {RELICS,LEGACY,setsFor} from '../content/relics.mjs';
import {battleFor,freshMeta,createExpedition,measure,reward,visit,readSave,exportMetrics} from '../ui/progress.mjs';
import {solveRoom} from './campaign-inputs.mjs';
import {setPreview} from '../ui/relics.mjs';

test('reward preview counts distinct equipped relics and matches the set threshold',()=>{
  const relics={edge:2,tempo:1,reach:0,heart:1};
  assert.match(setPreview(relics,'edge'),/2 \/ 3種/);
  assert.match(setPreview(relics,'reach'),/刃が3種揃う　攻撃の威力＋1/);
  assert.equal(setsFor(relics).blade,false);
  relics.reach=1;
  assert.equal(setsFor(relics).blade,true);
  assert.equal(setPreview(relics,'arc'),'刃の揃い発動中');
});

test('thirty rooms, all three forms and the ending through recorded player inputs',async t=>{
  const meta=freshMeta();
  for(const tower of TOWERS){
    const run=createExpedition(meta,tower.id,0,1473);
    for(let floor=0;floor<roomsFor(run).length;floor++){
      run.floor=floor;run.step=0;run.roomRewinds=0;run.roomTicks=0;visit(meta,run);
      const ending=ROOMS.at(-1).id===roomsFor(run)[floor].id;
      for(let form=0;form<(ending?3:1);form++){
        run.form=form;const b=battleFor(run);
        await t.test(b.room.name+(ending?' '+(form+1):''),()=>{
          solveRoom(b);assert.equal(b.phase,'clear');
          if(floor===0 && tower.id==='tower')assert.equal(b.tapes.length,0);
          if(ending&&form===2){assert.ok(b.lockRewind&&b.final.voices===5&&b.echoes.every(g=>g.ready));assert.ok(b.age>=3000);}
        });
        if(b.phase!=='clear')throw Error('Route interrupted in '+b.room.name+' '+form);
        if(ending&&form<2)continue;
        measure(meta,b,true);reward(meta,b);
        if(!b.room.guardian){
          const choices=choicesFor(run),pick=['edge','tempo','reach','spine','heart','split','grace','glide'].find(x=>choices.includes(x))||choices[0];
          run.relics[pick]=(run.relics[pick]||0)+1;
        }
      }
    }
    const seconds=Math.round((run.ticks+run.rewinds*58)/50);
    t.diagnostic(tower.name+' '+seconds+' simulation seconds');
    if(tower.act===2)assert.ok(seconds>=300&&seconds<=480,'Reference route to the guardian should last five to eight minutes');
    // Buy available permanent upgrades with currency actually earned in these rooms.
    for(const id of ['edge','heart','grace','tone','echo','step','voices']){
      const level=meta.marks[id]||0,cost=LEGACY[id].costs[level];
      if(cost<=meta.bank){meta.bank-=cost;meta.marks[id]=level+1;}
    }
  }
  assert.equal(Object.keys(meta.ranks).length,30);assert.equal(meta.ending,true);
  assert.equal(exportMetrics(meta).rooms.filter(r=>r.wins).length,30);
});

test('old saves migrate, equipment families and assist records respect their limits',()=>{
  const old={version:1,meta:{wins:1,bank:9,marks:{edge:1}},slot:{run:{...newRun(55),floor:2,phase:'choice'},tapes:[]}};
  const {meta,slots}=readSave(old);assert.equal(slots.tower.run.floor,2);assert.deepEqual(meta.clears,['tower']);assert.equal(meta.bank,9);
  assert.equal(Object.keys(RELICS).length,32);assert.equal(Object.keys(LEGACY).length,10);
  for(const f of ['blade','gear','echo','bell'])assert.equal(Object.values(RELICS).filter(r=>r.family===f).length,8);
  assert.ok(setsFor({edge:1,tempo:1,split:1}).blade);assert.equal(setsFor({edge:3}).blade,false);
  meta.assist=true;meta.marks.voices=2;const r=createExpedition(meta,'forge',0,55);
  assert.equal(capFor(r),5);r.inverse=true;assert.equal(capFor(r),3);r.floor=2;
  const b=battleFor(r);solveRoom(b);measure(meta,b,true);assert.equal(meta.ranks[b.room.id],undefined);
  assert.equal(meta.metrics[b.room.id].assisted,1);assert.equal(Tape.decode(b.tape.encode()).length,b.tape.length);
});

test('retired side-story saves are preserved without loading their obsolete rooms',()=>{
  const scoreSlot={run:{seed:314,route:'score',floor:1,phase:'interlude'},tapes:['old-recording']};
  const saved=readSave({version:2,meta:{bank:7,scoreWins:2},
    slot:{run:{seed:8744,floor:2,phase:'choice'},tapes:[]},scoreSlot});
  assert.equal(saved.slots.tower.run.seed,8744);
  assert.equal(saved.meta.bank,7);
  assert.equal(saved.meta.scoreWins,2);
  assert.deepEqual(saved.slots.score,scoreSlot);
});
