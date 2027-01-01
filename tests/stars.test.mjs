import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ,FRAME} from '../content/math.mjs';
import {ROOMS,floorPlan} from '../content/rooms.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {gear,regularIds,starIds} from '../company/gear.mjs';
import {advanceRoom,bonusLoot,dodgeLevel,encounter,expedition,lifeStats,loot,readExpedition,recordLife,settleRoom,starLoot} from '../company/campaign.mjs';

const resume=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
function fight(gear={},party=[],role='blade'){
  const run=expedition(37,role,5);
  run.relics=gear;run.hp=lifeStats(run).hp;
  run.company=party.map(role=>recordLife({...run,role,relics:{}}));
  const b=new CompanyBattle(run);b.plan.props=[];
  Object.assign(b.player,{x:175,y:150,angle:0,inv:0});
  for(const g of b.echoes)Object.assign(g.actor,{x:192,y:150,inv:0});
  const e=Object.assign(b.enemies[0],{mode:'recover',timer:900,x:198,y:150,hp:500,maxHp:500});
  b.enemies=[e];return b;
}
const hit=(b,e=b.enemies[0],p=b.player,d=10)=>b.strike(e,d,p!==b.player,0,false,p.role,{actor:p,kind:'normal'});
const step=(b,n)=>{for(let i=0;i<n;i++)b.perks.step();};
const finish=b=>{b.phase='clear';assert.ok(settleRoom(b));return b.run;};
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y);

test('independent 5% stars and 10% birds, stable across saves, with no guaranteed room',()=>{
  let stars=0,birds=0,both=0,empty=0,n=0;
  for(let seed=0;seed<2000;seed++){
    let any=false;
    for(const room of ROOMS){
      const r=expedition(seed,'blade',0,room.index),visit=encounter(r);
      if(seed<10)assert.deepEqual(visit,encounter(resume(r)));
      if(!room.index||room.rest||room.guardian){
        assert.deepEqual(visit,{stars:false,bird:false});continue;
      }
      n++;stars+=visit.stars;birds+=visit.bird;both+=visit.bird&&visit.stars;any||=visit.stars;
    }
    if(!any)empty++;
  }
  assert.ok(Math.abs(stars/n-.05)<.005&&Math.abs(birds/n-.1)<.005);
  assert.ok(Math.abs(both/n-.005)<.002&&empty>500&&empty<850);
});
test('star choice is optional, can be declined and cannot duplicate or reroll normal or bird drops',()=>{
  const b=new CompanyBattle(expedition(35,'archer',5,1)),e=b.enemies.find(e=>e.kind==='goldwing');
  Object.assign(e,{mode:'recover',hp:1});hit(b,e);
  assert.ok(b.events.some(v=>v.type==='goldwing'));assert.ok(b.effects.some(f=>f.type==='starBurst'));
  const r=finish(b),item=loot(r)[0],bonus=bonusLoot(r,item),options=starLoot(r);
  assert.ok(r.bird&&r.stars);assert.equal(options.length,3);assert.equal(bonus.length,1);
  assert.ok(['SR','SSR','UR','UR+'].includes(gear[bonus[0]].tier));
  assert.deepEqual(options,starLoot(resume(r)));assert.ok(options.every(id=>starIds.includes(id)));
  assert.ok(loot(r).every(id=>regularIds.includes(id)));
  const no=resume(r);assert.ok(advanceRoom(no,item));assert.ok(!no.relics[options[0]]);
  assert.equal(advanceRoom(r,item,item),false);assert.ok(advanceRoom(r,item,options[0]));
  assert.equal(advanceRoom(r,item,options[0]),false);assert.equal(r.relics[options[0]],1);
  assert.deepEqual(resume(r).relics,r.relics);assert.ok(!r.stars&&!r.bird);
});
test('rooms 24–29 stack moon and bird bonuses on top of the two slots in both modes',()=>{
  const seeds=[217,75,68,240,116,30]; // Each chamber has a goldwing, which may survive.
  for(const [i,seed] of seeds.entries())for(const hard of [false,true]){
    for(const kill of [false,true])for(const moon of [false,true]){
      const run=expedition(seed,'blade',5,23+i,hard);
      if(moon)run.relics.bounty=1;run.hp=2;
      const b=new CompanyBattle(run);
      b.enemies.find(e=>e.kind==='goldwing').alive=!kill;
      const saved=resume(finish(b)),options=loot(saved),stars=starLoot(saved);
      assert.equal(saved.hp,3);assert.equal(saved.bird,kill);
      assert.equal(options.length,3);assert.equal(stars.length,3);
      for(const item of options){
        const preview=bonusLoot(saved,item);
        assert.equal(preview.length,1+kill+moon);
        if(kill)assert.ok(['SR','SSR','UR','UR+'].includes(gear[preview[0]].tier));
        for(const star of [null,...stars]){
          const copy=resume(saved),awards=star?[item,...preview.slice(0,-1),star]:[item,...preview];
          assert.ok(advanceRoom(copy,item,star));
          assert.equal(new Set(awards).size,2+kill+moon);
          assert.deepEqual(copy.relics,{...saved.relics,...Object.fromEntries(awards.map(id=>[id,1]))});
          assert.equal(copy.position,24+i);
        }
      }
    }
  }
});
test('earlier chambers still stack bird, moon and star rewards independently',()=>{
  const run=expedition(35,'blade',5,1);
  run.relics={bounty:1};
  const b=new CompanyBattle(run);
  b.enemies.find(e=>e.kind==='goldwing').alive=false;
  const r=resume(finish(b)),item=loot(r)[0],star=starLoot(r)[0];
  assert.equal(bonusLoot(r,item,star).length,2);
  assert.ok(advanceRoom(r,item,star));
  assert.equal(r.relics[star],1);
  assert.equal(Object.keys(r.relics).length,5);
});
test('moon applies to all reward rooms even after damage, and retired gear drops out of saves',()=>{
  for(const room of ROOMS.slice(0,-1)){
    const r=expedition(10,'blade',5,room.index);
    r.relics={bounty:1,flawless:1,twins:1,eclipse:1};r.phase='reward';
    const saved=resume(r);
    assert.deepEqual(saved.relics,{bounty:1});
    assert.equal(bonusLoot(saved,loot(saved)[0]).length,room.index>=23?2:1);
  }
  const b=fight({bounty:1});b.damageActor(b.player,1,{});
  const r=finish(b);assert.equal(r.hp,4);assert.equal(bonusLoot(r,loot(r)[0]).length,1);
});
test('star ghosts lock a visible line, resolve at its actual edge, and exist only with the Observer',()=>{
  for(const d of [7.99,8.01]){
    const b=new CompanyBattle(expedition(33,'blade',2,16)),e=b.enemies[1],p=b.player;
    assert.deepEqual(b.enemies.map(e=>e.kind),['observer','memory','memory']);
    Object.assign(e,{x:100,y:110});Object.assign(p,{x:180,y:110,inv:0});
    b.beginTell(e,p);assert.equal(e.attack,'starlight');
    const hp=p.hp;p.y+=d;assert.equal(e.starEnd.y,110);
    for(let i=0;i<e.wind;i++)b.enemyStep(e);
    assert.equal(p.hp,hp-Number(d<8));
    assert.equal(b.effects.at(-1).type==='starlight'||b.effects.some(f=>f.type==='starlight'),true);
  }
  assert.deepEqual(floorPlan(expedition(33,'blade',2,16)).spawns.map(s=>s.kind),['observer','reader','eater']);
  assert.deepEqual(new CompanyBattle(expedition(1,'blade',3,22)).enemies.map(e=>e.kind),['priestess']);
});
test('only surviving deployed companions train, and level 5 restores the original dodge window',()=>{
  const b=fight({},['archer','ward']),[g,down]=b.echoes,p=g.actor;
  b.bolts=[{x:p.x-22,y:p.y,angle:0,size:2}];down.pose=null;
  assert.equal(dodgeLevel(g.build),1);assert.equal(b.evade(g,null),false);
  for(let i=0;i<8;i++){b.run.phase='battle';finish(b);}
  assert.equal(dodgeLevel(resume(b.run).company[0]),5);assert.equal(dodgeLevel(down.build),1);
  assert.ok(b.evade(g,null));assert.equal(p.dashCd,p.base.dashCd);
  assert.equal(b.stats.dashCd,lifeStats(expedition(1)).dashCd);
});

test('chorus has no health penalty and giant, blood, regicide and embrace still multiply',()=>{
  const b=fight({regicide:1,blood:1,giant:1,chorus:1},['ward','smith']);
  const e=b.enemies[0],normal=lifeStats(expedition(2));
  close(b.stats.hp,normal.hp/2);close(b.stats.speed,normal.speed/10);
  assert.equal(b.perks.interval(b.player),Math.round(b.stats.cooldown/1.2));
  hit(b);assert.equal(e.hp,450);e.major=true;hit(b,e,b.player,1);assert.equal(e.hp,420);
  const contact=fight({embrace:1});contact.enemies[0].x=176;hit(contact);assert.equal(contact.enemies[0].hp,470);
});
test('double repeats each attack once including archive swings and blocks player and echo skills',()=>{
  const b=fight({double:1,archive:1},['ward']),p=b.player,a=b.echoes[0].actor;
  p.flags=FRAME.swing;
  for(let i=0;i<11;i++)b.act(p,false);
  step(b,12);assert.equal(b.waves.length,42);
  assert.equal(b.useSkill(p,p.base,false),false);
  a.gear.double=1;a.flags=FRAME.swing|FRAME.heavy;
  assert.equal(b.useSkill(a,a.base,true),false);
  b.act(a,true,0,a.base,a.gear);step(b,12);assert.equal(b.waves.length,44);
});
test('double applies only to the bearer for player controls, autonomous casts and repeat swings',()=>{
  for(const leader of [false,true])for(const ally of [false,true]){
    const b=fight(leader?{double:1}:{},['ward'],'ward'),p=b.player,a=b.echoes[0].actor;
    if(ally)a.gear.double=1;
    b.control({skill:true});b.updateEchoes();
    assert.equal(p.ward>0,!leader);assert.equal(a.ward>0,!ally);
    assert.equal(b.perks.followups.length,Number(ally));
    b.perks.followups.length=0;
    p.flags=a.flags=FRAME.swing;
    b.act(p,false);b.act(a,true);
    assert.deepEqual(b.perks.followups.map(f=>f.actor===p?'leader':'ally'),
      [...(leader?['leader']:[]),...(ally?['ally']:[])]);
    step(b,6);assert.equal(b.perks.followups.length,0);
  }
});
test('mirrors take independent party maxima for the bearer only, without feedback after deaths',()=>{
  const b=fight({mirror:1},['archer','smith']),p=b.player,[a,s]=b.echoes;
  a.actor.x=p.x+10;s.actor.x=p.x+60;step(b,1);
  assert.equal(p.base.reach,a.build.stats.reach);assert.equal(p.base.power,s.build.stats.power);
  assert.equal(a.actor.base.power,a.build.stats.power);
  a.pose=null;step(b,1);assert.equal(p.base.reach,b.stats.reach);
  s.pose=null;step(b,1);assert.deepEqual(p.base,b.stats);
  const run=expedition(43,'archer',5);run.company=['ward','smith'].map(role=>recordLife({...run,role,relics:{mirror:1}}));
  const c=new CompanyBattle(run),[w,h]=c.echoes;
  assert.equal(w.actor.base.reach,c.stats.reach);assert.equal(w.actor.base.power,h.build.stats.power);
  h.pose=null;step(c,1);assert.equal(w.actor.base.power,w.build.stats.power);
});
test('eleventh swing replays ten old strikes, all ten can hit the same enemy',()=>{
  const b=fight({archive:1}),p=b.player,e=b.enemies[0];
  p.flags=FRAME.swing;
  for(let i=0;i<10;i++)b.act(p,false);
  p.x=110;e.x=192;e.major=true;const hp=e.hp;
  b.act(p,false);
  assert.equal(p.archive.length,0);assert.equal(b.waves.length,21);
  assert.equal(b.events.filter(e=>e.name==='tenfold').length,1);
  assert.equal(hp-e.hp,10*p.base.power);
});
test('ruthless ignores guards, pierces both foes at triple critical damage and deals 1% to allies',()=>{
  const b=fight({ruthless:1},['blade'],'archer'),p=b.player,e=b.enemies[0],a=b.echoes[0].actor;
  Object.assign(e,{kind:'smith',angle:Math.PI,mode:'hunt'});
  assert.ok(b.guarded(e,0));
  const q={...e,id:4,x:223};b.enemies.push(q);
  p.flags=FRAME.swing;a.hp=a.maxHp=100;b.act(p,false);
  for(let i=0;i<11;i++)b.projectiles();
  close(a.hp,100-p.base.power*6*.01);assert.equal(e.hp,500-p.base.power*6);assert.equal(q.hp,e.hp);
  const c=fight({ruthless:1,critPower:1});hit(c);close(c.enemies[0].hp,431);
});
test('solitude requires zero surviving allies',()=>{
  const b=fight({alone:1},['blade']);hit(b);assert.equal(b.enemies[0].hp,490);
  assert.equal(b.perks.incoming(b.player,10),10);b.echoes[0].pose=null;
  hit(b);assert.equal(b.enemies[0].hp,475);assert.equal(b.perks.incoming(b.player,10),7);
});

test('a long dodge cannot tunnel through a thin obstacle or turn between steps',()=>{
  const b=fight({comet:1},['ward']),p=b.player;
  b.plan.props=[{x:p.x+7,y:p.y,r:1}];
  b.control({dash:true,x:1});b.control({x:-1,aim:Math.PI});
  assert.ok(p.x<=b.plan.props[0].x-p.r-1);
  assert.equal(p.angle,0);
  const ally=b.echoes[0].actor;
  ally.x=175;ally.gear.comet=1;ally.dashAngle=0;b.moveDash(ally,5);
  assert.ok(ally.x<=b.plan.props[0].x-6);
});

test('all star relics are obtainable in normal expeditions, without changing the regular draw',()=>{
  const seen=new Set();
  for(let seed=1;seed<=240;seed++){
    const r=expedition(seed,'blade',0,1);
    while(r.position<ROOMS.length&&!encounter(r).stars)r.position++;
    if(r.position===ROOMS.length)continue;
    r.phase='reward';
    const before=loot(r);
    r.stars=true;
    const offer=starLoot(r);
    assert.equal(new Set(offer).size,3);
    for(const id of offer)seen.add(id);
    assert.deepEqual(loot(r),before);
    r.relics[offer[0]]=1;
    assert.ok(!starLoot(r).includes(offer[0]));
  }
  assert.deepEqual(seen,new Set(starIds));
});
