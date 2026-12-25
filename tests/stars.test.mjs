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

test('five chambers per expedition, no extras in rest rooms, guardian fights or the tutorial',()=>{
  const chances=[0,0],count=4000;
  for(let seed=0;seed<count;seed++){
    if(seed<100){
      const towers=[];
      for(const room of ROOMS){
        const r=expedition(seed,'blade',0,room.index),visit=encounter(r);
        assert.deepEqual(visit,encounter(resume(r)));
        if(!room.index||room.rest||room.guardian)assert.deepEqual(visit,{stars:false,bird:false});
        if(visit.stars)towers.push(room.tower);
      }
      assert.deepEqual(towers,['tower','forge','sky','tide','heart']);
    }
    const r=expedition(seed,'blade',0,1),plain=encounter(r);
    r.relics.lure=1;
    if(plain.bird){assert.ok(encounter(r).bird);chances[0]++;}
    if(encounter(r).bird)chances[1]++;
  }
  assert.ok(Math.abs(chances[0]/count-.1)<.02&&Math.abs(chances[1]/count-.3)<.025);
  const r=expedition(35,'blade',0,1),bird=()=>new CompanyBattle(r).enemies.find(e=>e.kind==='goldwing');
  const hp=bird().hp;r.relics.lure=1;assert.equal(bird().hp,2*hp);
});
test('star choice is optional, can be declined and cannot duplicate or reroll normal or bird drops',()=>{
  const b=new CompanyBattle(expedition(35,'archer',5,1)),e=b.enemies.find(e=>e.kind==='goldwing');
  Object.assign(e,{mode:'recover',hp:1});hit(b,e);
  assert.ok(b.events.some(v=>v.type==='goldwing'));assert.ok(b.effects.some(f=>f.type==='starBurst'));
  const r=finish(b),item=loot(r)[0],bonus=bonusLoot(r,item),options=starLoot(r);
  assert.ok(r.bird&&r.stars);assert.equal(options.length,3);assert.equal(bonus.length,1);
  assert.ok(['SR','SSR','UR'].includes(gear[bonus[0]].tier));
  assert.deepEqual(options,starLoot(resume(r)));assert.ok(options.every(id=>starIds.includes(id)));
  assert.ok(loot(r).every(id=>regularIds.includes(id)));
  const no=resume(r);assert.ok(advanceRoom(no,item));assert.ok(!no.relics[options[0]]);
  assert.equal(advanceRoom(r,item,item),false);assert.ok(advanceRoom(r,item,options[0]));
  assert.equal(advanceRoom(r,item,options[0]),false);assert.equal(r.relics[options[0]],1);
  assert.deepEqual(resume(r).relics,r.relics);assert.ok(!r.stars&&!r.bird);
});
test('rooms 24–29 cap the entire reward, including stars and flawless clears, in both modes',()=>{
  const seeds=[78,41,119,56,13,126]; // Each chamber has a goldwing, which may survive.
  for(const [i,seed] of seeds.entries())for(const hard of [false,true]){
    for(const kill of [false,true])for(const wounded of [false,true]){
      const run=expedition(seed,'blade',5,23+i,hard);
      run.relics={flawless:1};run.hp=2;
      const b=new CompanyBattle(run);
      b.wounded=wounded;
      b.enemies.find(e=>e.kind==='goldwing').alive=!kill;
      const saved=resume(finish(b)),options=loot(saved),stars=starLoot(saved);
      assert.equal(saved.hp,2);assert.equal(saved.bird,kill);assert.equal(saved.flawless,!wounded);
      assert.equal(options.length,3);assert.equal(stars.length,3);
      for(const item of options){
        const preview=bonusLoot(saved,item);
        assert.equal(preview.length,kill?2:1);
        if(kill)assert.ok(['SR','SSR','UR'].includes(gear[preview[0]].tier));
        for(const star of [null,...stars]){
          const copy=resume(saved),awards=star?[item,...preview.slice(0,-1),star]:[item,...preview];
          assert.ok(advanceRoom(copy,item,star));
          assert.equal(new Set(awards).size,kill?3:2);
          assert.deepEqual(copy.relics,{flawless:1,...Object.fromEntries(awards.map(id=>[id,1]))});
          assert.equal(copy.position,24+i);
        }
      }
    }
  }
});
test('earlier chambers still stack bird, flawless and star rewards independently',()=>{
  const run=expedition(35,'blade',5,1);
  run.relics={flawless:1};
  const b=new CompanyBattle(run);
  b.enemies.find(e=>e.kind==='goldwing').alive=false;b.wounded=false;
  const r=resume(finish(b)),item=loot(r)[0],star=starLoot(r)[0];
  assert.equal(bonusLoot(r,item,star).length,2);
  assert.ok(advanceRoom(r,item,star));
  assert.equal(r.relics[star],1);
  assert.equal(Object.keys(r.relics).length,5);
});
test('an unwounded keeper gets another drop, a healed wound still counts and automatic healing is lost',()=>{
  for(const wounded of [false,true]){
    const b=fight({flawless:1});
    if(wounded)b.damageActor(b.player,1,{});
    b.player.hp=2;
    const r=resume(finish(b));assert.equal(r.hp,2);
    assert.equal(bonusLoot(r,loot(r)[0]).length,wounded?0:1);
  }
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

test('the new direct-hit modifiers multiply, and a miss triggers neither damage nor a secondary hit',()=>{
  const b=fight({regicide:1,blood:1,giant:1,anvil:1,eclipse:1,horizon:1,chorus:1},['ward','smith']);
  const e=b.enemies[0],normal=lifeStats(expedition(2));
  close(b.stats.hp,Math.max(1,normal.hp/2-2));close(b.stats.speed,normal.speed/10);
  close(b.stats.reach,normal.reach*6);assert.equal(b.stats.area,2);
  assert.equal(b.perks.interval(b.player),Math.round(b.stats.cooldown/1.2));
  hit(b);assert.equal(e.hp,400);e.major=true;hit(b,e,b.player,1);assert.equal(e.hp,340);
  const g=fight({gambit:1,decay:1});g.perks.rng=()=>.39;hit(g);
  assert.equal(g.enemies[0].hp,500);assert.equal(g.perks.pending.length,0);assert.ok(g.events.some(e=>e.name==='whiff'));
  g.perks.rng=()=>.4;hit(g);assert.equal(g.enemies[0].hp,480);
  assert.ok(g.events.some(e=>e.type==='hit'&&e.critical));
  const contact=fight({embrace:1});contact.enemies[0].x=176;hit(contact);assert.equal(contact.enemies[0].hp,470);
});
test('dash distance, aim lock, all-heavy attacks, double strikes, skill lock and time stop',()=>{
  const b=fight({comet:1,horizon:1,anvil:1,double:1,still:1,freeze:1}),p=b.player;
  assert.equal(b.perks.freezeTicks,3*HZ);
  const x=p.x;b.control({dash:true,x:1});close(p.x-x,Math.round(738/HZ*4)/4);
  p.dash=0;b.control({attack:true,aim:0});b.act(p,false);
  const facing=p.angle;b.control({aim:Math.PI});assert.equal(p.angle,facing);
  assert.ok(b.waves[0].heavy);step(b,6);assert.equal(b.waves.length,2);
  assert.equal(b.useSkill(p,p.base,false),false);
});
test('wounds shorten skill wait, boundary checks use origin, and rewind restores only position and HP',()=>{
  const b=fight({rewind:1,pain:1,boundary:1}),p=b.player,old={x:p.x,hp:p.hp};
  assert.equal(b.perks.incoming(p,2,{x:0,y:150}),1);
  assert.equal(b.perks.incoming(p,2,{x:p.x,y:150}),4);
  step(b,1);p.x-=24;step(b,2*HZ);p.skillCd=90;b.perks.rng=()=>.1;
  b.damageActor(p,1,{});assert.equal(p.x,old.x);assert.equal(p.hp,old.hp);
  assert.equal(p.skillCd,40);assert.ok(b.wounded);
  assert.equal(b.events.filter(e=>e.name==='heart-rewind').length,1);
});
test('a skill imprint can fire once from its old position, and a twin skill does not chain',()=>{
  const b=fight({seal:1,twins:1},['ward']),p=b.player;
  assert.ok(b.useSkill(p,p.base,false));assert.ok(b.echoes[0].actor.ward);
  assert.ok(p.seal);step(b,15);p.x-=18;
  const before=b.enemies[0].hp;p.flags=FRAME.swing;b.act(p,false);
  assert.equal(p.seal,null);assert.ok(b.enemies[0].hp<before);
  assert.equal(b.events.filter(e=>e.type==='skill').length,3);
  assert.equal(b.events.filter(e=>e.type==='skill'&&e.seal).length,1);
});
test('a mirror shares only current combat stats and releases them when the nearest ally falls',()=>{
  const b=fight({mirror:1},['archer','smith']),p=b.player,[a,s]=b.echoes;
  a.actor.x=p.x+10;s.actor.x=p.x+60;step(b,1);
  assert.equal(p.base.reach,a.build.stats.reach);
  assert.equal(a.actor.base.power,p.base.power);assert.ok(a.build.stats.power<p.base.power);
  a.pose=null;step(b,1);assert.equal(p.base.power,s.build.stats.power);
  s.pose=null;step(b,1);assert.deepEqual(p.base,b.stats);
});
test('eleventh swing replays ten old strikes, without multiplying damage in overlapping areas',()=>{
  const b=fight({archive:1}),p=b.player,e=b.enemies[0];
  p.flags=FRAME.swing;
  for(let i=0;i<10;i++)b.act(p,false);
  p.x=110;e.x=192;const hp=e.hp;
  b.act(p,false);
  assert.equal(p.archive.length,0);assert.equal(b.waves.length,21);
  assert.equal(b.events.filter(e=>e.name==='tenfold').length,1);
  assert.equal(hp-e.hp,p.base.power);
});
test('a piercing shot can damage an ally then continue through two enemies; wall impact and solitude apply separately',()=>{
  const b=fight({ruthless:1},['blade'],'archer'),p=b.player,e=b.enemies[0],a=b.echoes[0].actor;
  const q={...e,id:4,x:223};b.enemies.push(q);
  p.flags=FRAME.swing;const hp=a.hp;b.act(p,false);
  for(let i=0;i<11;i++)b.projectiles();
  assert.equal(a.hp,hp-p.base.power);assert.equal(e.hp,500-p.base.power);assert.equal(q.hp,e.hp);
  const wall=fight({wall:1,alone:1}),target=wall.enemies[0];
  wall.plan.props=[{x:214,y:150,r:6}];hit(wall);
  assert.equal(target.hp,480);assert.equal(target.stunned,HZ);
  assert.equal(wall.events.filter(e=>e.name==='wall-slam').length,1);
  assert.equal(wall.perks.incoming(wall.player,10),7);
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
    while(!encounter(r).stars)r.position++;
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
