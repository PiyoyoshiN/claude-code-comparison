import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {scaleEnemy} from '../content/enemies.mjs';
import {SAVE_KEY,ROLES,expedition,lifeStats,recordLife,readExpedition,fieldCompany,settleRoom,succeedLife} from '../company/campaign.mjs';
import {availableRoles,GUARDIAN_JOBS} from '../company/roles.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {rehearseCompany,withCompanions} from './company-inputs.mjs';

const restore=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
function idle(b,max=4500){for(let i=0;i<max&&b.phase==='active';i++)b.tick();return b.phase;}
test('a real death stores that exact build once, including after closing and reopening the game',()=>{
  const r=expedition(51021,'chime');
  r.relics={edge:2,reach:2,heart:1,split:1,hasteR:2};r.vigor=1;r.hp=lifeStats(r).hp;
  const fight=new CompanyBattle(r),expected={...fight.stats};
  assert.equal(idle(fight),'fallen');assert.ok(settleRoom(fight));assert.equal(settleRoom(fight),false);
  const loaded=restore(r);assert.deepEqual(loaded.company[0].stats,expected);assert.equal(loaded.company.length,1);
  assert.ok(succeedLife(loaded,'ward'));assert.equal(succeedLife(loaded,'blade'),false);
  const next=new CompanyBattle(loaded),g=next.echoes[0];
  assert.equal(g.actor.hp,expected.hp);assert.equal(g.build.role,'chime');assert.deepEqual(g.build.relics,r.relics);
  assert.notEqual(next.stats.power,expected.power);assert.deepEqual(loaded.relics,{});assert.equal(loaded.position,r.position);
  loaded.relics.reach=1;assert.equal(g.build.relics.reach,2);
  assert.equal(SAVE_KEY,'afterbell.inheritance.v1');
  assert.equal(readExpedition({version:1,run:{...loaded,phase:'inherit',company:[]}}),null);
});
test('an heir independently changes target and uses the late life’s range, power and attack interval',()=>{
  const run=expedition(7,'ward'),past=expedition(7,'chime');
  past.relics={edge:2,reach:2,hasteR:2};run.company.push(recordLife(past));
  const b=new CompanyBattle(run),g=b.echoes[0],p=g.actor,s=g.build.stats;
  b.plan.props=[];Object.assign(p,{x:210,y:138});Object.assign(b.player,{x:210,y:180});
  const foe=x=>({...scaleEnemy({kind:'guard',x,y:138,id:x,variant:0,at:0},run),mode:'recover',timer:1000,hp:100,maxHp:100});
  const left=foe(120),right=foe(306);b.enemies=[left,right];b.updateEchoes();
  assert.equal(p.cd,Math.round(s.cooldown));assert.ok(Math.cos(p.angle)<0);assert.equal(b.waves.length,1);
  assert.equal(b.waves[0].range,s.reach);assert.equal(b.waves[0].damage,s.power);
  for(let i=0;i<26;i++)b.projectiles();assert.equal(left.hp,100-s.power);
  left.alive=false;
  for(let i=0;i<s.cooldown;i++)b.updateEchoes();
  assert.ok(Math.cos(p.angle)>0);assert.equal(b.waves[0].damage,s.power);
  const party=new CompanyBattle(withCompanions());assert.equal(idle(party),'clear');assert.equal(party.run.echoKills,8);
});
test('guarding, healing, dodging, downed companions and re-entry respect each actor’s state',()=>{
  const b=new CompanyBattle(withCompanions()),[guard,healer]=b.echoes;
  for(const g of b.echoes){g.actor.x=b.player.x;g.actor.y=b.player.y;g.actor.inv=0;}
  const old=b.player.hp;b.player.inv=0;
  b.useSkill(guard.actor,guard.build.stats,true);b.damageActor(b.player,2,{});
  assert.equal(b.player.hp,old);assert.ok(b.boltContact({x:b.player.x+12,y:b.player.y,size:2}));
  guard.actor.ward=0;b.damageActor(b.player,2,{});assert.equal(b.player.hp,old-2);
  assert.ok(b.useSkill(healer.actor,healer.build.stats,true));assert.equal(b.player.hp,old);
  assert.equal(b.useSkill(healer.actor,healer.build.stats,true),false);
  b.bolts=[{x:healer.actor.x-15,y:healer.actor.y,angle:0,size:2,dead:false}];
  assert.ok(b.evade(healer,null));assert.equal(healer.actor.dashCd,healer.build.stats.dashCd);
  b.damageActor(guard.actor,99,{});assert.equal(guard.pose,null);
  assert.equal(b.run.company.length,2);assert.equal(new CompanyBattle(b.run).echoes[0].actor.hp,guard.build.stats.hp);
});
test('tending a soul lantern takes a continuous second and returns one equipped ally per room',()=>{
  const b=new CompanyBattle(withCompanions()),[guard,healer]=b.echoes;
  const roster=structuredClone(b.run.company);
  for(const [i,g] of b.echoes.entries()){
    Object.assign(g.actor,{x:180+i*20,y:140,inv:0});
    b.damageActor(g.actor,99,{});
  }
  Object.assign(b.player,{x:181,y:140});
  for(let i=0;i<HZ-1;i++)b.tendLantern();
  assert.equal(b.recall.target,guard);assert.equal(guard.pose,null);
  b.player.x=260;b.tendLantern();assert.equal(b.recall.ticks,0);
  b.player.x=199;b.tendLantern();assert.equal(b.recall.target,healer);
  b.player.x=181;
  for(let i=1;i<HZ;i++)b.tendLantern();
  assert.equal(healer.pose,healer.actor);assert.equal(healer.actor.hp,Math.ceil(healer.build.stats.hp/2));
  assert.ok(healer.actor.inv>0);assert.ok(b.recall.used);
  assert.deepEqual(b.recall.pulse,{x:200,y:140,at:b.age});
  for(let i=0;i<HZ;i++)b.tendLantern();
  assert.equal(guard.pose,null);assert.equal(b.events.filter(e=>e.type==='allyReturn').length,1);
  assert.deepEqual(b.run.company,roster);
  const next=new CompanyBattle(b.run);
  assert.equal(next.recall.used,false);assert.ok(next.echoes.every(g=>g.pose.hp===g.build.stats.hp));
});
test('an expedition can finish all thirty rooms with real combat inputs, joined lives and resumed rewards',()=>{
  const {run,wins,finale}=rehearseCompany();
  assert.deepEqual(Object.keys(finale.shots),['form1','shatter','form2','erase','duel','reunion','release']);
  assert.equal(fieldCompany(finale.save).length,7);
  assert.deepEqual(run.company,finale.save.company);
  assert.ok(finale.reclaims>0);
  assert.equal(finale.save.mastery,4);
  assert.equal(run.kills,finale.save.kills+1);
  assert.equal(run.phase,'won');assert.equal(wins,ROOMS.length);assert.ok(run.echoKills>0);assert.ok(run.ticks>HZ*30);
  assert.ok(Object.hasOwn(ROLES,run.company[0].role));
  assert.equal(run.mastery,5);
});

test('each role fields its highest level life, breaking ties by recency and preserving the older save',()=>{
  const r=expedition(44);
  for(const [role,relics] of [['blade',{edge:2}],['ward',{}],['blade',{}],['blade',{reach:2}]]){
    r.company.push(recordLife({...r,role,relics}));
  }
  assert.deepEqual(fieldCompany(r),[r.company[3],r.company[1]]);
  const previous=structuredClone(r);delete previous.mastery;delete previous.changedRole;previous.position=11;
  const restored=restore(previous);assert.equal(restored.company.length,4);assert.equal(restored.mastery,2);
  const b=new CompanyBattle(restored);assert.equal(b.echoes.length,2);
  assert.deepEqual(b.echoes[0].build.stats,r.company[3].stats);
  b.echoes[0].actor.hp=1;assert.equal(new CompanyBattle(restored).echoes[0].actor.hp,r.company[3].stats.hp);
});

test('every guardian unlocks a future role without transferring the current equipment',()=>{
  assert.throws(()=>expedition(45,'weaver'));
  const r=expedition(45);r.relics={heart:1,edge:1};r.vigor=1;
  for(const [i,room] of ROOMS.filter(room=>room.guardian).entries()){
    r.position=room.index;r.phase='battle';
    const fight={run:r,phase:'active',player:{hp:1},stats:lifeStats(r)};
    assert.equal(settleRoom(fight),false);assert.equal(r.mastery,i);
    fight.phase='clear';assert.ok(settleRoom(fight));assert.equal(r.mastery,i+1);
    assert.ok(restore(r).newJob);
    const replay=expedition(45,'blade',i+1,room.index);
    assert.ok(settleRoom({...fight,run:replay}));
    assert.equal(restore(replay).newJob,false);
    const role=GUARDIAN_JOBS[i].role;
    assert.ok(availableRoles(r.mastery).includes(role));
    const loaded=restore(r);
    assert.equal(loaded.role,'blade');assert.equal(loaded.hp,lifeStats(loaded).hp);
    assert.deepEqual(loaded.relics,{heart:1,edge:1});
    assert.equal(succeedLife(loaded,role),false);
    if(i<4){
      loaded.phase='battle';loaded.position++;
      assert.ok(settleRoom({run:loaded,phase:'fallen',stats:lifeStats(loaded)}));
      assert.ok(succeedLife(loaded,role));
      assert.deepEqual(loaded.relics,{});assert.equal(loaded.role,role);
    }else{
      assert.equal(r.phase,'won');
      assert.equal(expedition(46,role,restore(r).mastery).role,'conductor');
    }
  }
});

test('only the first four guardians are tougher and ordinary waves have no elite variants',()=>{
  const hp=[188,264,1800,4000,13500];
  for(const [i,r] of ROOMS.filter(room=>room.guardian).entries()){
    const b=new CompanyBattle(expedition(247,'blade',5,r.index));
    assert.equal(b.enemies.find(e=>e.major).maxHp,hp[i]);
  }
  for(const room of ROOMS.filter(r=>!r.guardian&&!r.rest)){
    const b=new CompanyBattle(expedition(247,'blade',5,room.index));
    for(const e of b.enemies)assert.ok(!Object.hasOwn(e,'elite'));
    if(room.index===8)assert.deepEqual(b.enemies.filter(e=>e.kind==='cog').map(e=>e.hp),[16,16]);
  }
});

test('each guardian signals its own phase change exactly once at half health',()=>{
  for(const room of ROOMS.filter(r=>r.guardian)){
    const run=expedition(247);run.position=room.index;
    const b=new CompanyBattle(restore(run)),guardian=b.enemies.find(e=>e.major);
    guardian.hp=guardian.maxHp/2+1;b.enemyStep(guardian);
    assert.equal(b.effects.some(f=>f.type==='clock'),false);
    guardian.hp=guardian.maxHp/2;b.enemyStep(guardian);b.enemyStep(guardian);
    assert.deepEqual(b.effects.filter(f=>f.type==='clock').map(f=>f.guardianId),[guardian.id]);
    assert.equal(b.events.filter(e=>e.type==='enrage').length,1);
  }
});

test('new skills control distinct targets and chime heals only the most injured living member',()=>{
  function setup(role){
    const b=new CompanyBattle(withCompanions(role));b.plan.props=[];
    Object.assign(b.player,{x:180,y:140,angle:0});
    b.enemies=[['guard',207,140],['boss',213,155],['guard',143,140]].map(([kind,x,y],id)=>
      ({...scaleEnemy({kind,x,y,id,at:0,variant:0},b.run),mode:'recover',hp:100,maxHp:100}));
    b.bolts=[{x:210,y:140,size:2},{x:146,y:140,size:2}];
    return b;
  }
  const cast=b=>b.useSkill(b.player,b.stats,false);
  let b=setup('weaver');cast(b);assert.deepEqual(b.enemies.map(x=>x.stunned),[80,25,80]);assert.ok(b.bolts.every(x=>x.dead));
  const clock=b.effects.find(f=>f.type==='clock');
  assert.deepEqual([clock.x,clock.y,clock.radius,clock.echo],[b.player.x,b.player.y,ROLES.weaver.range,false]);
  b=setup('smith');cast(b);assert.ok(b.enemies.every(x=>x.hp<100&&x.stunned>0));assert.ok(b.bolts.every(x=>!x.dead));
  b=setup('archer');cast(b);assert.equal(b.waves.length,3);assert.ok(b.waves.every(w=>w.heavy&&w.tint));
  b.bolts=[];b.enemies[1].x=230;b.enemies[1].y=140;
  for(let i=0;i<16;i++)b.projectiles();
  assert.ok(b.enemies[0].hp<100&&b.enemies[1].hp<100);assert.equal(b.enemies[2].hp,100);
  b=setup('tide');cast(b);assert.ok(b.enemies[0].x>207);assert.equal(b.enemies[1].x,213);assert.equal(b.enemies[2].hp,100);
  assert.ok(b.bolts[0].dead&&!b.bolts[1].dead);
  b=setup('conductor');cast(b);assert.equal(b.waves.filter(w=>w.echo).length,2);
  assert.equal(b.waves.filter(w=>!w.echo).length,1);assert.ok(b.waves.every(w=>w.heavy));
  assert.equal(cast(b),false);
  b=setup('chime');const [front,guard]=b.echoes.map(g=>g.actor);
  for(const actor of [front,guard])Object.assign(actor,{x:b.player.x,y:b.player.y});
  front.hp=1;guard.hp=guard.maxHp-1;b.player.hp=b.player.maxHp-1;
  const before=[b.player.hp,guard.hp];assert.ok(cast(b));assert.equal(front.hp,3);
  assert.deepEqual([b.player.hp,guard.hp],before);
});
