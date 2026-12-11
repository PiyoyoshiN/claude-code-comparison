import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS} from '../content/rooms.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {ROLES} from '../company/roles.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {createRun,initialSettings,prepareBattle} from '../company/debug.mjs';

test('debug entry reuses each real room, all classes and the normal second-phase transition',()=>{
  const roles=Object.keys(ROLES);
  let transitions=0;
  for(const room of ROOMS){
    const role=roles[room.index%roles.length];
    const settings={...initialSettings,position:room.index,role,allies:[role,'chime'].filter((r,i,a)=>a.indexOf(r)===i),secondHalf:true};
    const run=createRun(settings),b=new CompanyBattle(run);
    assert.equal(b.room.id,room.id);
    assert.equal(b.player.role,role);assert.deepEqual(b.echoes.map(g=>g.actor.role),settings.allies);
    const fresh=new CompanyBattle(createRun(settings));
    assert.deepEqual(b.plan.spawns,fresh.plan.spawns);
    prepareBattle(b,settings);
    const chief=b.enemies.find(e=>e.major);
    if(room.guardian){
      assert.equal(chief.hp,Math.floor(chief.maxHp/2));
      b.tick();assert.ok(chief.enraged);
      assert.equal(b.events.filter(e=>e.type==='enrage').length,1);
      transitions++;
    }else assert.ok(b.enemies.every(e=>e.hp===e.maxHp));
    assert.ok(fresh.enemies.every(e=>e.hp===e.maxHp));
    for(const [x,y] of floorOutline(b.plan.arena,PLAYER_RADIUS)){
      const actor={x,y};fresh.move(actor,0,0,PLAYER_RADIUS);
      assert.ok(Math.hypot(actor.x-x,actor.y-y)<.001,room.id+' displayed boundary');
    }
  }
  assert.equal(transitions,5);
});
