import {regularIds} from '../company/gear.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS} from '../content/rooms.mjs';
import {gear as RELICS} from '../company/gear.mjs';
import {advanceRoom,bonusLoot,expedition,gearIds,lifeLevel,lifeStats,loot,inheritanceFor,
  readExpedition,retryPosition,restartOptions,chooseRestart,settleRoom,succeedLife} from '../company/campaign.mjs';
import {earnedTitles} from '../company/honours.mjs';

const reload=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
const fall=run=>assert.ok(settleRoom({run,phase:'fallen',stats:lifeStats(run)}));
const clear=run=>assert.ok(settleRoom({run,phase:'clear',player:{hp:run.hp}}));

test('a final defeat permits exactly the five entrances and persists the choice through inheritance',()=>{
  const starts=[0,5,11,17,23];
  for(const hard of [false,true])for(const start of starts){
    const mastery=hard?5:4;
    let run=expedition(7,'blade',mastery,29,hard);
    run.relics={heart:3,critR:1,edge:2};
    assert.deepEqual(restartOptions(run),[]);
    assert.equal(chooseRestart(run,start),false);
    fall(run);run=reload(run);
    assert.deepEqual(restartOptions(run),starts);
    assert.equal(retryPosition(run),23);
    assert.ok(chooseRestart(run,start));
    for(const bad of ['0',null,-1,4,10,16,22,27,29,30])assert.equal(chooseRestart(run,bad),false);
    const donor=structuredClone(run.company[0]);
    run=reload(run);
    assert.equal(run.position,29);assert.equal(retryPosition(run),start);
    assert.equal(inheritanceFor(run,'blade').cleared,29);
    assert.ok(succeedLife(run,'blade',['heart','critR','edge']));
    run=reload(run);
    assert.equal(run.position,start);assert.equal(run.floor,0);
    assert.equal(run.retryAt,undefined);assert.equal(run.reprise,hard);assert.equal(run.mastery,mastery);
    assert.deepEqual(run.company,[donor]);assert.deepEqual(run.relics,{heart:1,critR:1,edge:1});
    assert.ok(earnedTitles([],run).includes('heir'));
  }
});
test('an earlier retry uses its true start for the next generation, without changing other falls',()=>{
  const r=expedition(7,'blade',4,29);
  fall(r);
  assert.equal(retryPosition(reload({...r,retryAt:9})),23);
  assert.ok(chooseRestart(r,5));assert.ok(succeedLife(r,'ward'));
  for(let i=0;i<6;i++){
    clear(r);assert.ok(advanceRoom(r,loot(r)[0]??'rest'));
  }
  const run=reload(r);
  assert.equal(run.position,11);
  run.relics={heart:2,edge:2,critR:1};
  fall(run);
  const next=reload({...run,retryAt:0});
  assert.deepEqual(restartOptions(next),[11]);assert.equal(chooseRestart(next,0),false);
  assert.equal(retryPosition(next),11);
  const offer=inheritanceFor(next,'ward');
  assert.equal(offer.cleared,6);assert.equal(offer.limit,2);
  assert.ok(succeedLife(next,'ward',['edge','heart']));
  assert.equal(next.position,11);assert.equal(next.lifeStart,undefined);
  assert.equal(reload(next).company[1].lifeStart,5);
});

test('a new life restarts its own region and leaves the fallen build at the original room',()=>{
  const starts=[0,5,11,17,23];
  for(const room of ROOMS){
    const start=starts.findLast(index=>index<=room.index);
    const run=expedition(123,'blade',starts.indexOf(start),room.index);
    run.relics={edge:2,heart:1};run.cleanRooms=4;run.vigor=1;
    const expected=lifeStats(run);
    fall(run);
    const next=reload(run);
    assert.equal(next.position,room.index);
    assert.equal(retryPosition(next),start);
    assert.equal(succeedLife(next,'unavailable'),false);
    assert.equal(next.position,room.index);
    assert.ok(succeedLife(next,'ward'));
    assert.equal(next.position,start);assert.equal(next.floor,0);
    assert.equal(next.tower,room.tower);assert.equal(next.difficulty,starts.indexOf(start));
    assert.equal(next.mastery,run.mastery);
    assert.equal(next.phase,'battle');assert.equal(next.fallsHere,0);
    assert.equal(next.cleanRooms,0);assert.equal(next.vigor,0);
    assert.deepEqual(next.relics,{});assert.equal(next.hp,lifeStats(next).hp);
    assert.equal(succeedLife(next,'chime'),false);
    const resumed=reload(next),echo=resumed.company[0];
    assert.equal(resumed.position,start);assert.equal(echo.origin,room.index);
    assert.deepEqual(echo.stats,expected);assert.deepEqual(echo.relics,run.relics);
  }
});

test('six heart rooms rebuild a fresh life by 12 relic ranks and two vigor, with repeatable previews',()=>{
  let run=expedition(27182,'ward',4,29);
  const offers=new Set();
  for(let lap=0;lap<3;lap++){
    fall(run);
    assert.ok(succeedLife(run,'blade'));
    assert.equal(run.position,23);assert.equal(lifeLevel(run),1);
    for(let room=23;room<29;room++){
      clear(run);
      const options=loot(run),item=options[0],bundle=[item,...bonusLoot(run,item)];
      if(room===23)offers.add(bundle.join(','));
      assert.equal(new Set(bundle).size,2);
      assert.ok(options.every(id=>bonusLoot(run,id).length===1));
      const copy=reload(run);
      assert.deepEqual(loot(copy),options);
      assert.deepEqual(bonusLoot(copy,item),bundle.slice(1));
      const expected={...run.relics};
      for(const id of bundle)expected[id]=(expected[id]||0)+1;
      assert.equal(advanceRoom(copy,'rest'),false);
      assert.ok(advanceRoom(copy,item));assert.equal(advanceRoom(copy,item),false);
      assert.deepEqual(copy.relics,expected);
      assert.ok(gearIds.every(id=>(expected[id]||0)<=RELICS[id].max));
      assert.equal(copy.hp,lifeStats(copy).hp);
      run=copy;
    }
    assert.equal(run.position,29);assert.equal(run.vigor,2);
    assert.equal(lifeLevel(run)-1,14);
  }
  assert.ok(offers.size>1);
  assert.ok(run.company.slice(1).every(echo=>echo.origin===29&&lifeLevel(echo)===15));
});

test('late bonuses remain available after collecting all unique relics',()=>{
  for(const room of ROOMS.filter(r=>r.tower!=='heart'||r.guardian)){
    const run=expedition(1,'blade',4,room.index);
    clear(run);
    const item=loot(run)[0];
    assert.deepEqual(bonusLoot(run,item),[]);
    if(room.guardian&&room.tower==='heart')continue;
    assert.ok(advanceRoom(run,item));assert.deepEqual(run.relics,{[item]:1});
  }
  const run=expedition(77,'blade',4,23);
  run.relics=Object.fromEntries(regularIds.filter(id=>RELICS[id].tier!=='UR+')
    .map(id=>[id,RELICS[id].max===1?1:4]));
  run.hp=lifeStats(run).hp-2;
  clear(run);
  const options=loot(run);
  assert.equal(options.length,3);
  for(const item of options){
    const extra=bonusLoot(run,item);
    assert.equal(extra.length,1);
    assert.ok([item,...extra].every(id=>RELICS[id].max===Infinity));
  }
  assert.deepEqual(bonusLoot(run,'split'),[]);
  const picked=[options[0],...bonusLoot(run,options[0])];
  assert.ok(advanceRoom(run,options[0]));
  assert.ok(picked.every(id=>run.relics[id]===5));
  assert.deepEqual(reload(run).relics,run.relics);
});

test('inheritance counts rooms in the donor life and retains only one rank per selection',()=>{
  for(const [position,limit] of [[0,0],[1,1],[5,1],[6,2],[11,2],[12,3],[17,3],[18,4],[23,4],[24,5],[29,5]]){
    const run=expedition(453,'blade',4,position);
    run.relics={edge:2,heart:3,hasteR:2,normal:1,vessel:1,bank:1};run.vigor=3;run.skips=2;
    fall(run);
    const loaded=reload(run),offer=inheritanceFor(loaded,'blade');
    assert.equal(offer?.limit??0,limit);
    assert.equal(inheritanceFor(loaded,'ward'),null);
    const picks=['heart','vessel','edge','normal','bank'].slice(0,limit);
    const original=structuredClone(loaded.company);
    assert.ok(succeedLife(loaded,'blade',picks));
    assert.deepEqual(loaded.relics,Object.fromEntries(picks.map(id=>[id,1])));
    assert.equal(loaded.vigor,0);assert.equal(loaded.skips,0);assert.equal(loaded.hp,lifeStats(loaded).hp);
    assert.deepEqual(reload(loaded).company,original);
    assert.deepEqual(reload(loaded).relics,loaded.relics);
  }
});

test('an intervening class keeps the eligible same-role echo and cannot pool other lives',()=>{
  const run=expedition(123,'ward',4,28);
  run.relics={reach:1};fall(run);succeedLife(run,'blade');
  run.relics={vessel:1,bank:1,normal:1};run.position=25;fall(run);
  assert.equal(inheritanceFor(run,'blade').limit,1);
  assert.ok(succeedLife(run,'chime'));run.position=26;run.relics={glide:1};fall(run);
  const next=reload(run),before=structuredClone(next);
  for(const picks of [['bank','vessel'],['normal','normal'],['reach'],['glide'],['toString'],null]){
    assert.equal(succeedLife(next,'blade',picks),false);assert.deepEqual(next,before);
  }
  assert.equal(inheritanceFor(next,'blade').generation,2);
  assert.ok(succeedLife(next,'blade',['vessel']));
  assert.deepEqual(next.relics,{vessel:1});assert.equal(next.position,23);
  assert.equal(next.hp,29);
  assert.equal(succeedLife(next,'blade',['bank']),false);
});

test('08, 14 and 20 are normal battles. Resting heals after victory and never replays on reward reload',async()=>{
  const {CompanyBattle}=await import('../company/battle.mjs');
  assert.equal(ROOMS.length,30);
  assert.deepEqual(ROOMS.filter(r=>r.guardian).map(r=>r.index+1),[5,11,17,23,30]);
  assert.deepEqual(ROOMS.filter(r=>r.shelter).map(r=>r.index+1),[8,14,20]);
  for(const hard of [false,true])for(const pos of [7,13,19]){
    const run=expedition(275,'blade',5,pos,hard);
    run.hp=1;run.cleanRooms=2;
    const b=new CompanyBattle(run);
    assert.ok(b.plan.arena&&b.enemies.length>=5&&b.enemies.every(e=>!e.major));
    b.tick();assert.equal(b.phase,'active');assert.equal(b.player.hp,1);
    assert.equal(settleRoom(b),false);assert.equal(run.hp,1);
    assert.equal(advanceRoom(run,loot(run)[0]),false);
    const failed=reload(run);fall(failed);
    assert.equal(failed.phase,'inherit');
    assert.equal(retryPosition(failed),pos-2);
    for(const e of b.enemies){
      e.mode='recover';b.strike(e,e.hp,false,0);
    }
    b.tick();assert.equal(b.phase,'clear');assert.ok(settleRoom(b));
    assert.equal(run.phase,'reward');assert.equal(run.vigor,1);
    assert.equal(run.hp,lifeStats(run).hp);
    const reward=reload(run);
    assert.equal(reward.phase,'reward');assert.deepEqual(loot(reward),loot(run));
    assert.equal(loot(reward).length,3);
    assert.equal(settleRoom(b),false);
    assert.ok(advanceRoom(reward,loot(reward)[0]));
    assert.deepEqual([reward.position,reward.phase],[pos+1,'battle']);
    assert.equal(reward.hp,lifeStats(reward).hp);
    const old=reload({...run,phase:'reward',stars:false,bird:false,cleanRooms:2,vigor:0,bonus:false});
    assert.equal(old.phase,'reward');assert.equal(old.cleanRooms,2);
    assert.ok(advanceRoom(old,loot(old)[0]));assert.equal(old.position,pos+1);
  }
});
