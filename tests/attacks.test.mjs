import test from 'node:test';
import assert from 'node:assert/strict';
import {FRAME} from '../content/math.mjs';
import {ROLES,expedition,recordLife,readExpedition} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {ATTACKS} from '../company/attacks.mjs';
import {CompanyAudio} from '../company/sound.mjs';

function room(role,allies=[]){
  const run=expedition(412,role,5);
  run.company=allies.map(id=>recordLife({...run,role:id}));
  const b=new CompanyBattle(run);
  b.plan.props=[];b.enemies=[];
  for(const p of b.party())Object.assign(p,{x:160,y:139,angle:0,flags:FRAME.swing});
  return b;
}
function target(b,x,y=0,r=5){
  const e={id:b.enemies.length,kind:'mite',x:160+x,y:139+y,r,alive:true,hp:100,mode:'recover',hit:0};
  b.enemies.push(e);
  return e;
}
function finish(b){
  for(let i=0;i<70&&b.waves.length;i++)b.projectiles();
  assert.equal(b.waves.length,0);
}

test('every job keeps its identity through launch, flight, sound and damage',()=>{
  assert.deepEqual(Object.keys(ATTACKS).sort(),Object.keys(ROLES).sort());
  for(const role of Object.keys(ROLES)){
    const b=room(role),close=role==='ward'||role==='smith',e=target(b,close?20:46);
    b.act(b.player,false);
    assert.equal(b.effects.find(f=>f.type==='attack').role,role);
    assert.equal(b.effects.some(f=>f.type==='slash'),false);
    assert.equal(b.events[0].role,role);
    assert.equal(b.waves[0].role,role);
    assert.equal(b.waves[0].range,b.stats.reach);
    assert.equal(e.hp,close?100-b.stats.power:100);
    finish(b);
    assert.equal(e.hp,100-b.stats.power,role);
    assert.equal(b.effects.find(f=>f.type==='hit').role,role);
  }
});

test('shield and hammer stop at the actual contact edge, including for saved companions',()=>{
  for(const [role,reach,old] of [['ward',21,79],['smith',32,59]]){
    const b=room(role,[role]);
    assert.equal(b.stats.reach,reach);
    const edge=target(b,reach+5),outside=target(b,reach+5.1);
    b.act(b.player,false);finish(b);
    assert.ok(edge.hp<100);assert.equal(outside.hp,100);
    const past=b.run.company[0];
    past.stats.reach=old;past.stats.power=10;
    const saved=readExpedition({version:1,run:b.run});
    assert.equal(saved.company[0].stats.reach,reach);
    assert.equal(saved.company[0].stats.power,10);
    saved.relics.reach=1;
    assert.equal(new CompanyBattle(saved).stats.reach,reach*1.25);
  }
});

test('an arrow only hits the nearest target on its path, even at point blank range',()=>{
  const b=room('archer');
  const behind=target(b,-1,0,8),side=target(b,5,13),far=target(b,15),near=target(b,11);
  b.act(b.player,false);
  assert.ok(b.enemies.every(e=>e.hp===100));
  b.projectiles();
  assert.equal(near.hp,100-b.stats.power);
  assert.ok([behind,side,far].every(e=>e.hp===100));
  assert.equal(b.waves.length,0);
});

test('swept arrows graze between frames and work in every direction',()=>{
  for(const angle of [0,-Math.PI/2,Math.PI,Math.PI*.73]){
    const b=room('archer'),c=Math.cos(angle),s=Math.sin(angle);
    b.player.angle=angle;
    const e=target(b,12.6*c-6.6*s,12.6*s+6.6*c);
    b.act(b.player,false);b.projectiles();assert.equal(e.hp,100);
    b.projectiles();assert.ok(e.hp<100);
  }
});

test('a sword cuts a fan, a shield shoves a face and a hammer lands a circle',()=>{
  for(const [role,want] of [['blade',[true,true,false]],['ward',[true,false,false]],['smith',[false,false,true]]]){
    const b=room(role);
    const enemies=[target(b,6,10,1),target(b,14,19,1),target(b,31,0,1)];
    b.act(b.player,false);
    assert.deepEqual(enemies.map(e=>e.hp<100),want,role);
    finish(b);
    assert.ok(enemies.every(e=>e.hp>=100-b.stats.power));
  }
});

test('the bell widens with distance and the water lance pierces in a narrow lane',()=>{
  const b=room('chime'),close=target(b,12,13),far=target(b,61,13);
  b.act(b.player,false);finish(b);
  assert.equal(close.hp,100);assert.ok(far.hp<100);
  const t=room('tide'),one=target(t,21),two=target(t,53),miss=target(t,17,10);
  t.act(t.player,false);finish(t);
  assert.equal(one.hp,100-t.stats.power);assert.equal(two.hp,one.hp);assert.equal(miss.hp,100);
});

test('pillars stop both close and traveling attacks without erasing an earlier impact',()=>{
  for(const role of Object.keys(ROLES)){
    const b=room(role),e=target(b,22);
    b.plan.props=[{x:171,y:139,r:4}];
    b.act(b.player,false);finish(b);
    assert.equal(e.hp,100,role);
  }
  const b=room('archer'),e=target(b,20);
  b.plan.props=[{x:181,y:139,r:4}];
  b.act(b.player,false);finish(b);
  assert.ok(e.hp<100);
});

test('a split third strike and its close attack cannot damage one enemy twice',()=>{
  for(const role of Object.keys(ROLES)){
    const b=room(role),e=target(b,18,0,10),far=target(b,47);
    b.stats.split=true;b.player.flags|=FRAME.heavy;
    b.act(b.player,false);
    assert.equal(b.waves.length,3);
    assert.equal(new Set(b.waves.map(w=>w.touched)).size,1);
    assert.ok(b.waves.every(w=>w.role===role&&w.heavy&&w.range===b.stats.reach*1.24));
    finish(b);
    assert.equal(e.hp,100-b.stats.power-b.stats.heavy,role);
    assert.equal(far.hp,role==='ward'||role==='smith'?100:e.hp,role);
  }
});

test('the conductor volley preserves every ally’s weapon and locks aim without repeating the leader sound',()=>{
  const allies=Object.keys(ROLES).filter(id=>id!=='conductor');
  const b=room('conductor',allies);
  target(b,-50);
  assert.ok(b.useSkill(b.player,b.stats,false));
  assert.deepEqual(b.waves.map(w=>w.role).sort(),Object.keys(ROLES).sort());
  assert.ok(b.waves.every(w=>w.heavy&&w.echo===(w.role!=='conductor')));
  assert.ok(b.party().every(p=>Math.cos(p.artAttackAngle)<0));
  assert.equal(b.events.filter(e=>e.type==='heavy').length,1);
  assert.equal(b.effects.some(f=>f.type==='slash'),false);
});

test('attack cues are distinct from skills and the third shot has a lower pitch',()=>{
  const a=new CompanyAudio(true),calls=[];
  a.combat.play=(...args)=>{calls.push(args);return true;};
  for(const role of Object.keys(ROLES)){
    a.playEvent({type:'swing',role});a.playEvent({type:'heavy',role});
    const [regular,heavy]=calls.slice(-2);
    assert.equal(regular[0],role==='blade'?'swing':'attack-'+role);
    assert.equal(heavy[0],role==='blade'?'heavy':'attack-'+role);
    if(role!=='blade')assert.equal(heavy[2],true);
  }
});


test('ruthless keeps full enemy damage but deals 1% friendly damage for every attacker and attack path',()=>{
  for(const role of ['blade','archer'])for(const echo of [false,true]){
    const b=room(echo?'ward':role,[echo?role:'ward']);
    b.run.assist=false;
    const ally=b.echoes[0].actor,attacker=echo?ally:b.player,victim=echo?b.player:ally;
    const distance=role==='blade'?18:44;
    Object.assign(victim,{x:160+distance,hp:100,maxHp:100,inv:0});
    attacker.gear.ruthless=1;
    const e=target(b,distance);
    e.maxHp=100;
    b.act(attacker,echo,attacker.slot);
    finish(b);
    const damage=100-e.hp, friendly=100-victim.hp;
    assert.ok(damage>0,role);
    assert.ok(Math.abs(friendly-damage*.01)<1e-8,`${role} echo=${echo}: ${friendly} vs ${damage*.01}`);
  }
});
