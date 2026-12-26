import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS} from '../content/rooms.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {ROLES} from '../company/roles.mjs';
import {gear,series,stack} from '../company/gear.mjs';
import {lifeLevel,lifeStats} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {createRun,initialSettings,prepareBattle,settingsFor} from '../company/debug.mjs';

test('finale shortcuts start the chosen form, and allow half health within either form',()=>{
  assert.deepEqual(settingsFor('?debug=1&lord=3'),initialSettings);
  for(const form of [1,2]){
    const settings=settingsFor('?debug=1&lord='+form);
    assert.equal(settings.position,29);assert.equal(settings.role,'blade');
    assert.equal(settings.power,75);
    assert.deepEqual(settings.allies,['blade','ward','chime','weaver','smith','archer','tide']);
    for(const secondHalf of [false,true]){
      const preset=settingsFor('?debug=1&lord='+form+(secondHalf?'&half=1':''));
      assert.equal(preset.secondHalf,secondHalf);
      const b=new CompanyBattle(createRun(preset));
      prepareBattle(b,preset);
      assert.equal(b.echoes.length,7);
      const chief=b.enemies.find(e=>e.kind==='lord');
      assert.equal(chief.form,form);
      assert.equal(chief.hp,secondHalf?Math.floor(chief.maxHp/2):chief.maxHp);
      b.tick();
      assert.equal(!!chief.enraged,secondHalf);
    }
  }
  const other={...settingsFor('?debug=1&lord=2'),position:4};
  const b=new CompanyBattle(createRun(other));
  assert.deepEqual(b.run.relics,{});
  assert.ok(b.run.company.every(g=>lifeLevel(g)===1));
  prepareBattle(b,other);
  assert.equal(b.enemies.find(e=>e.major).kind,'boss');
});

test('the finale debug party shares the chosen percentage of the original 208 upgrades',()=>{
  const settings=settingsFor('?debug=1&lord=1');
  assert.equal(initialSettings.power,0);
  for(const power of [0,50,75,100]){
    const run=createRun({...settings,power});
    const members=[run,...run.company],points=members.map(g=>lifeLevel(g)-1);
    assert.equal(points.reduce((a,b)=>a+b,0),208*power/100);
    assert.equal(run.hp,lifeStats(run).hp);
    for(const echo of run.company)assert.deepEqual(echo.stats,lifeStats(echo));
    if(power===75){
      assert.deepEqual(points,[20,19,20,19,20,19,20,19]);
      assert.deepEqual(members.map(g=>g.vigor),[3,2,3,2,3,2,3,2]);
    }
    if(power===100){
      const full=run.relics;
      for(const [id,n] of Object.entries(full))assert.ok(n<=gear[id].max);
      for(const [key,s] of Object.entries(series))assert.ok(stack(full,key).count<=s.max);
      for(const member of members){
        assert.equal(member.vigor,3);
        assert.deepEqual(member.relics,full);
      }
    }
  }
});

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
