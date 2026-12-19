import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS} from '../content/rooms.mjs';
import {gear as RELICS} from '../company/gear.mjs';
import {advanceRoom,bonusLoot,expedition,gearIds,lifeLevel,lifeStats,loot,maxUpgrades,
  readExpedition,retryPosition,settleRoom,succeedLife} from '../company/campaign.mjs';

const reload=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
const fall=run=>assert.ok(settleRoom({run,phase:'fallen',stats:lifeStats(run)}));
const clear=run=>assert.ok(settleRoom({run,phase:'clear',player:{hp:run.hp}}));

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

test('six heart rooms rebuild a fresh life by 18 relic ranks and two vigor, with repeatable previews',()=>{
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
      assert.equal(new Set(bundle).size,3);
      assert.ok(options.every(id=>bonusLoot(run,id).length===2));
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
    assert.equal(lifeLevel(run)-1,20);assert.equal(maxUpgrades,29+12+3);
  }
  assert.ok(offers.size>1);
  assert.ok(run.company.slice(1).every(echo=>echo.origin===29&&lifeLevel(echo)===21));
});

test('bonus relics only appear before the final guardian and respect remaining rank limits',()=>{
  for(const room of ROOMS.filter(r=>r.tower!=='heart'||r.guardian)){
    const run=expedition(1,'blade',4,room.index);
    clear(run);
    const item=loot(run)[0];
    assert.deepEqual(bonusLoot(run,item),[]);
    if(room.guardian&&room.tower==='heart')continue;
    assert.ok(advanceRoom(run,item));assert.deepEqual(run.relics,{[item]:1});
  }
  const full=Object.fromEntries(gearIds.map(id=>[id,RELICS[id].max]));
  const run=expedition(77,'blade',4,23);
  run.relics={...full,heart:2,edge:2};run.hp=lifeStats(run).hp-2;
  clear(run);
  assert.deepEqual(bonusLoot(run,'edge'),['heart']);
  assert.deepEqual(bonusLoot(run,'split'),[]);
  assert.ok(advanceRoom(run,'edge'));assert.deepEqual(run.relics,full);
  assert.equal(run.hp,lifeStats(run).hp-1+.45);
  clear(run);assert.deepEqual(loot(run),[]);assert.deepEqual(bonusLoot(run,'rest'),[]);
  assert.ok(advanceRoom(run,'rest'));assert.deepEqual(run.relics,full);
});
