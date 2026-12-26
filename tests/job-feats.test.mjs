import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,recordLife} from '../company/campaign.mjs';
import {castSkill} from '../company/skills.mjs';
import {FRAME} from '../content/math.mjs';

function room(role,allies=[]){
  const run=expedition(412,role,5,4);
  run.company=allies.map(id=>recordLife({...run,role:id}));
  const b=new CompanyBattle(run);
  assert.equal(b.jobFeat,false);
  b.plan.props=[];
  for(const actor of b.party())Object.assign(actor,{x:160,y:139,angle:0,inv:0});
  for(const e of b.enemies)Object.assign(e,{mode:'portal',x:182,y:139,hp:100,maxHp:100});
  return b;
}
function cast(b,actor=b.player){
  actor.skillCd=0;
  assert.ok(b.useSkill(actor,actor.base,actor!==b.player));
}
function fly(b){
  for(let i=0;i<60&&b.waves.length;i++)b.projectiles();
  assert.equal(b.waves.length,0);
}

for(const role of ['blade','smith'])test(role+' counts two targets in the same player cast',()=>{
  const b=room(role,[role]);
  b.enemies[0].mode='recover';
  cast(b);cast(b);assert.equal(b.jobFeat,false);
  b.enemies[1].mode='recover';
  cast(b,b.echoes[0].actor);assert.equal(b.jobFeat,false);
  castSkill(b,b.player,b.stats,false,{...b.player});assert.equal(b.jobFeat,false);
  cast(b);assert.equal(b.jobFeat,true);
  b.enemies=[];cast(b);assert.equal(b.jobFeat,true);
});

test('ward only counts a real block inside the player’s own formation',()=>{
  for(const bolt of [false,true]){
    const b=room('ward',['ward']),ally=b.echoes[0].actor;
    const hit=()=>bolt?b.boltContact({x:ally.x,y:ally.y,size:2}):b.damageActor(ally,1,{});
    cast(b,ally);hit();assert.equal(b.jobFeat,false);
    cast(b);
    assert.ok(b.protectedAt(ally));assert.equal(b.jobFeat,false);
    ally.x+=60;hit();assert.equal(b.jobFeat,false);
    ally.x=b.player.x;ally.ward=0;hit();assert.equal(b.jobFeat,true);
  }
});

test('chime requires a direct heal on a wounded echo',()=>{
  const b=room('chime',['chime','blade']),[healer,ally]=b.echoes.map(g=>g.actor);
  assert.equal(b.useSkill(b.player,b.stats,false),false);
  b.player.hp--;cast(b);assert.equal(b.jobFeat,false);
  ally.hp--;cast(b,healer);assert.equal(b.jobFeat,false);
  ally.hp--;cast(b);assert.equal(ally.hp,ally.maxHp);assert.equal(b.jobFeat,true);
});

test('weaver must stop a guardian, regular enemies alone do not count',()=>{
  const b=room('weaver',['weaver']),[boss,foe]=b.enemies;
  foe.mode='recover';cast(b);assert.ok(foe.stunned);assert.equal(b.jobFeat,false);
  boss.mode='recover';cast(b,b.echoes[0].actor);assert.equal(b.jobFeat,false);
  boss.stunned=0;cast(b);assert.equal(boss.stunned,25);assert.equal(b.jobFeat,true);
});

test('archer requires a damaging guardian hit from a manually fired volley',()=>{
  const b=room('archer',['archer','conductor']),[boss,foe]=b.enemies;
  foe.mode='recover';cast(b);fly(b);assert.ok(foe.hp<100);assert.equal(b.jobFeat,false);
  boss.mode='recover';
  b.player.flags=FRAME.swing;b.act(b.player,false);fly(b);
  for(const g of b.echoes){cast(b,g.actor);fly(b);}
  castSkill(b,b.player,b.stats,false,{...b.player});fly(b);
  assert.ok(boss.hp<100);assert.equal(b.jobFeat,false);
  b.guarded=()=>true;cast(b);fly(b);assert.equal(b.jobFeat,false);
  delete b.guarded;
  cast(b);assert.equal(b.jobFeat,false);
  fly(b);assert.equal(b.jobFeat,true);
});

test('tide must clear a live projectile in front of the player',()=>{
  const b=room('tide',['tide']);
  b.bolts=[{x:180,y:139,size:2},{x:140,y:139,size:2}];
  cast(b,b.echoes[0].actor);
  cast(b);assert.equal(b.jobFeat,false);
  b.bolts[1].x=180;cast(b);
  assert.ok(b.bolts[1].dead);assert.equal(b.jobFeat,true);
});

test('conductor counts participating echoes only',()=>{
  const b=room('conductor',['conductor','archer','blade']),[other,,last]=b.echoes;
  cast(b,other.actor);assert.equal(b.jobFeat,false);
  last.pose=null;cast(b);assert.equal(b.jobFeat,false);
  last.pose=last.actor;cast(b);assert.equal(b.jobFeat,true);
});
