import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,readExpedition,recordLife,settleRoom,succeedLife} from '../company/campaign.mjs';
import {LORD_HP,SHATTER} from '../company/lord.mjs';
import {titles,earnedTitles,titleNotice,titleList} from '../company/honours.mjs';
import {hardUnlock} from '../company/unlocks.mjs';
import {HZ} from '../content/math.mjs';
import {TYPES} from '../content/enemies.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {rehearseCompany} from './company-inputs.mjs';

const reload=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
const start=(position=0,reprise=true)=>expedition(226,'blade',5,position,reprise);

test('legacy clears unlock the ending and recover titles only once, with the final title hidden',()=>{
  const r=start(29,false);
  delete r.reprise;delete r.mastery;delete r.newJob;r.phase='won';
  const first=reload(r);
  assert.equal(first.mastery,5);
  assert.equal(first.reprise,false);
  assert.deepEqual(earnedTitles(['nonsense'],first),['tower','forge','sky','tide','heart','alone']);
  first.company.push(recordLife(first));first.echoKills=1;
  const ids=earnedTitles(null,first);
  assert.deepEqual(ids,['echo','tower','forge','sky','tide','heart']);
  assert.deepEqual(earnedTitles([...ids,'tower','<b>'],start()),ids);
  assert.doesNotMatch(titleList([],false),/ハード/);
  assert.match(titleList(ids,true),/ハードで全30室を踏破する/);
  assert.doesNotMatch(titleList(ids,true),/逆さに響く鐘/);
  assert.equal(titleNotice([],ids.length),'');
  const second=start(29);second.phase='won';
  assert.deepEqual(earnedTitles(ids,second),[...ids,'alone-hard','twice','reprise']);
  assert.match(titleNotice(['reprise'],titles.length),/全称号達成/);
});
test('hard unlock appears only on the first normal victory and animates only after the ending',()=>{
  const first=expedition(42,'blade',4,29);
  const earlier=expedition(43,'blade',0,4);
  for(const run of [earlier,first,start(29,false),start(29,true)]){
    const battle=new CompanyBattle(run);
    assert.equal(hardUnlock(run,true),'');
    battle.phase='clear';
    assert.ok(settleRoom(battle));
    if(run!==first){
      assert.equal(hardUnlock(run,true),'');
      continue;
    }
    const before=structuredClone(run);
    assert.match(hardUnlock(run,true),/reprise-unlocked opening/);
    assert.match(hardUnlock(run,false),/ハード 解放/);
    assert.doesNotMatch(hardUnlock(run,false),/opening/);
    assert.deepEqual(run,before);
  }
});

test('reprise is off by default, gated on a clear and retained across a fall',()=>{
  assert.equal(expedition(1,'blade',5).reprise,false);
  assert.equal(reload({...expedition(1),reprise:true}).reprise,false);
  assert.equal(reload({...start(),reprise:'false'}).reprise,false);
  const run=start();
  const b=new CompanyBattle(run);b.phase='fallen';
  assert.ok(settleRoom(b));
  const next=reload(run);
  assert.ok(succeedLife(next,'conductor'));assert.equal(reload(next).reprise,true);
});
test('reprise boosts enemies while preserving spawns and saved companion stats across all 30 rooms',()=>{
  const seen=new Set();
  for(const room of ROOMS){
    const plain=new CompanyBattle(start(room.index,false)),hard=new CompanyBattle(reload(start(room.index)));
    assert.deepEqual(plain.stats,hard.stats);
    assert.equal(hard.enemies.length,plain.enemies.length);
    plain.enemies.forEach((e,i)=>{
      const h=hard.enemies[i];
      assert.deepEqual([h.kind,h.x,h.y],[e.kind,e.x,e.y]);
      assert.equal(h.hp,e.kind==='priestess'?24000:10*e.hp);
      assert.equal(h.maxHp,h.hp);
      seen.add(h.kind);
      for(const [battle,foe] of [[plain,e],[hard,h]]){
        const p=battle.player;
        p.inv=0;p.hp=p.maxHp=100;
        battle.fire(foe,0,80);
        const bolt=battle.bolts.pop();
        bolt.x=p.x;bolt.y=p.y;
        assert.ok(battle.boltContact(bolt));
      }
      assert.equal(100-hard.player.hp,3*(100-plain.player.hp),h.kind);
    });
  }
  assert.deepEqual(seen,new Set(Object.keys(TYPES)));
});
test('only enemy damage is tripled, before shields and oath sharing and never on friendly fire',()=>{
  const r=start();r.relics={oath:1};
  r.company=[recordLife({...r,role:'ward',relics:{}})];
  const b=new CompanyBattle(r),p=b.player,ally=b.echoes[0].actor;
  p.inv=0;p.shield=1;
  b.damageActor(p,1,b.enemies[0]);
  assert.equal(p.shield,0);
  assert.equal(p.hp,p.maxHp-1.5);
  assert.equal(ally.hp,ally.maxHp-.5);
  ally.inv=0;b.damageActor(ally,1,{kind:'ruthless'});
  assert.equal(ally.hp,ally.maxHp-1.5);
});
test('direct hits repeat once after 0.2 seconds for a hero or an echo, including crits but excluding procs',()=>{
  for(const which of ['player','echo']){
    const r=start();r.relics={opener:1};
    r.company=[recordLife({...r,role:'archer'})];
    const b=new CompanyBattle(r),e=b.enemies[0],p=which==='player'?b.player:b.echoes[0].actor;
    Object.assign(e,{mode:'recover',hp:500,maxHp:500});
    b.strike(e,10,p!==b.player,0,false,p.role,{actor:p,kind:'normal'});
    assert.equal(e.hp,480);
    for(let t=1;t<.2*HZ;t++)b.perks.step();
    assert.equal(e.hp,480);
    b.perks.step();assert.equal(e.hp,460);
    b.perks.extra(e,p,5,p);
    for(let t=0;t<HZ;t++)b.perks.step();
    assert.equal(e.hp,455);assert.equal(b.perks.pending.length,0);
  }
});
test('reprise cannot carry hits past either scripted phase gate',()=>{
  const b=new CompanyBattle(start(29)),e=b.lord;
  e.mode='recover';b.strike(e,5,false,0);
  assert.equal(b.perks.pending.length,1);
  b.strike(e,e.maxHp,false,0);assert.equal(e.mode,'shatter');
  assert.equal(b.perks.pending.length,0);
  for(let t=0;t<SHATTER;t++)b.tick({});
  assert.equal(e.form,2);assert.equal(e.maxHp,10*LORD_HP[1]);
  b.strike(e,e.hp*.3,false,0);
  for(let t=0;t<.2*HZ;t++)b.perks.step();
  assert.equal(e.mode,'erase');assert.equal(e.hp,e.maxHp/2);assert.equal(b.perks.pending.length,0);
});
test('a full hard mode run is winnable and preserves the original eight honours',()=>{
  const {run,wins}=rehearseCompany({reprise:true});
  assert.equal(wins,30);assert.equal(run.reprise,true);
  const ids=earnedTitles([],run);
  for(const id of ['echo','tower','forge','sky','tide','heart','reprise'])assert.ok(ids.includes(id));
});
