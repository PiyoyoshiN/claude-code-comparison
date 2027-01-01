import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ} from '../content/math.mjs';
import {expedition,recordLife,settleRoom} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {awakenLord,returnEchoes,insideMark,inDanger,ECHO_ABSENCE,ERASE,RELEASE,SHATTER} from '../company/lord.mjs';
import {createRun,settingsFor} from '../company/debug.mjs';
import {angleTo,dist} from '../content/math.mjs';
import {movement} from './campaign-inputs.mjs';

function encounter(allies=[]){
  const run=expedition(412,'blade',4,29);
  run.company=allies.map(role=>recordLife({...run,role}));
  return new CompanyBattle(run);
}
function advance(b,n,input={}){
  for(let i=0;i<n;i++)b.tick(input);
}

test('the cage and the erasure each intercept overkill once without recording an early kill',()=>{
  const b=encounter(['ward','chime']),e=b.lord;
  const roster=structuredClone(b.run.company);
  assert.equal(e.maxHp,8500);
  b.fire(e,0,40);
  b.waves.push({x:e.x,y:e.y,angle:0,distance:0,range:40,damage:5000,touched:new Set()});
  b.strike(e,99999,true,0);
  b.strike(e,99999,false,0);
  assert.equal(e.mode,'shatter');assert.equal(e.hp,0);assert.equal(b.remaining,1);
  assert.equal(b.events.filter(x=>x.cue==='shatter').length,1);
  assert.equal(b.bolts.length,0);
  assert.equal(settleRoom(b),false);assert.equal(b.run.mastery,4);
  advance(b,SHATTER,{attack:true,skill:true});
  assert.equal(e.form,2);assert.equal(e.hp,15000);assert.equal(b.waves.length,0);
  assert.equal(b.player.skillCd,0);assert.equal(b.recall.used,false);
  assert.equal(b.run.kills,0);assert.equal(b.run.echoKills,0);
  assert.equal(b.events[0].cue,'awaken');
  b.strike(e,7499,false,0);assert.ok(b.echoes.every(g=>g.pose));
  b.strike(e,9999,true,0);b.strike(e,9999,false,0);
  assert.equal(e.mode,'erase');assert.equal(e.hp,7500);
  assert.equal(b.events.filter(x=>x.cue==='erase').length,1);
  assert.ok(!b.canRecall&&b.echoes.every(g=>g.erased&&!g.pose));
  advance(b,ERASE);assert.equal(b.events[0].type,'duel');
  assert.equal(b.run.kills,0);assert.deepEqual(b.run.company,roster);
  b.strike(e,9999,false,0);
  advance(b,RELEASE-1);
  assert.equal(b.phase,'active');assert.equal(b.run.mastery,4);
  b.tick();assert.equal(b.phase,'clear');assert.equal(b.run.kills,1);assert.equal(b.run.echoKills,0);
  assert.ok(b.echoes.every(g=>!g.pose));
  assert.ok(settleRoom(b));assert.equal(b.run.mastery,5);assert.equal(b.run.phase,'won');
});

test('only the captured echoes return after 15 playable seconds, with their builds, HP and lantern charge intact',()=>{
  for(const used of [false,true]){
    const b=encounter(['ward','chime','smith']),e=b.lord;
    const [guard,healer,fallen]=b.echoes,roster=structuredClone(b.run.company);
    awakenLord(b,e);
    Object.assign(b.player,{x:18,y:66,inv:20*HZ});
    Object.assign(fallen.actor,{x:18,y:66,inv:0});
    b.damageActor(fallen.actor,99,e);
    b.recall.used=used;
    b.tendLantern();
    Object.assign(guard.actor,{hp:2,ward:60,dashLeft:3});
    b.strike(e,e.hp/2,false,0);
    assert.equal(b.recall.target,null);assert.equal(b.recall.ticks,0);
    assert.equal(b.protectedAt(guard.actor),false);
    assert.equal(e.returnTicks,0);
    advance(b,ERASE);
    assert.equal(e.returnTicks,15*HZ);
    advance(b,ECHO_ABSENCE-1);
    assert.equal(e.returnTicks,1);
    assert.ok(!b.canRecall&&b.echoes.every(g=>!g.pose));
    assert.equal(b.recall.ticks,0);
    b.tick();
    assert.equal(e.returnTicks,0);
    assert.deepEqual(b.events.filter(x=>x.type==='echoesReturn'),[{type:'echoesReturn',count:2}]);
    assert.equal(guard.actor.hp,2);assert.equal(guard.actor.ward,0);assert.equal(guard.actor.dashLeft,0);
    for(const g of [guard,healer]){
      assert.equal(g.pose,g.actor);assert.equal(g.erased,false);assert.equal(g.previousPose,null);
      assert.ok(g.actor.inv>0&&!b.blocked(g.pose.x,g.pose.y,g.actor.r));
    }
    assert.equal(fallen.pose,null);
    assert.equal(b.recall.used,used);assert.equal(b.canRecall,!used);
    for(let i=0;i<HZ;i++)b.tendLantern();
    assert.equal(!!fallen.pose,!used);
    b.strike(e,1,true,0);
    assert.equal(e.hp,e.maxHp/2-1);
    advance(b,HZ*2);
    assert.ok(e.hp<e.maxHp/2-1);
    assert.deepEqual(b.run.company,roster);
  }
});

test('a fatal blow on the last solo frame prevents an automatic return',()=>{
  const b=encounter(['chime']),e=b.lord;
  awakenLord(b,e);b.strike(e,e.hp/2,false,0);advance(b,ERASE);
  e.returnTicks=1;b.player.hp=1;b.player.inv=0;
  e.mode='tell';e.timer=1;e.attack='debt';e.step=0;
  e.cast={marks:[{kind:'ring',x:b.player.x,y:b.player.y,outer:10,inner:0}]};
  e.beats=[e.cast];
  b.tick();assert.equal(b.phase,'fallen');assert.equal(b.echoes[0].pose,null);
  assert.ok(!b.events.some(x=>x.type==='echoesReturn'));
  advance(b,HZ);assert.equal(b.echoes[0].pose,null);
});

test('an entire cross of clock hands hits once, honors wards and rewards only a dash through the mark',()=>{
  for(const style of ['stand','ward','dash','clear']){
    const b=encounter(),p=b.player,e=b.lord;
    advance(b,50);
    assert.equal(e.attack,'hands');assert.ok(inDanger(e,p));
    const first=structuredClone(e.cast);
    advance(b,e.timer-5,style==='clear'?{x:1,y:-1}:{});
    assert.deepEqual(e.cast,first);
    if(style==='ward')p.ward=20;
    if(style==='clear')assert.ok(!inDanger(e,p));
    p.skillCd=90;
    b.tick({dash:style==='dash',x:1});advance(b,4);
    assert.equal(p.hp,style==='stand'?2:4);
    assert.equal(p.skillCd,style==='dash'?85-HZ:85);
    assert.equal(e.hp,style==='dash'?e.maxHp-75:e.maxHp);
    assert.equal(b.events.some(x=>x.type==='reclaim'),style==='dash');
  }
});

test('clock sectors, parallel lanes and both edges of the prison use foot positions',()=>{
  const lane={x:0,y:0,kind:'lane',a:0,half:11};
  assert.ok(insideMark(lane,{x:-100,y:11}));assert.ok(!insideMark(lane,{x:1,y:-12}));
  const sector={...lane,kind:'sector',half:.3};
  assert.ok(insideMark(sector,{x:50,y:3}));assert.ok(!insideMark(sector,{x:-50,y:3}));
  const rim={x:0,y:0,kind:'ring',outer:80,inner:39};
  assert.deepEqual([38,39,80,81].map(x=>insideMark(rim,{x,y:0})),[false,true,true,false]);
});

test('the last spell rewinds two seconds of recorded footsteps and locks each new warning before it fires',()=>{
  const b=encounter(),e=b.lord;
  awakenLord(b,e);
  b.strike(e,e.maxHp/2,false,0);advance(b,ERASE);e.timer=101;
  advance(b,50,{x:1});advance(b,50,{y:-1});b.tick();
  assert.equal(e.attack,'reprise');
  const origins=e.beats.map(beat=>beat.origin);
  for(const [i,m] of origins.entries()){
    const {x,y}=b.tape.at(b.tape.length-1-i*HZ);
    assert.deepEqual([m.x,m.y],[x,y]);
  }
  b.player.ward=400;
  for(let i=0;i<3;i++){
    assert.equal(e.step,i);assert.equal(e.cast.marks.length,i===2?3:2);
    const fixed=structuredClone(e.cast.marks);
    advance(b,e.timer,{x:-1});
    assert.deepEqual(e.impact.marks,fixed);
    assert.equal(b.events.filter(x=>x.cue==='strike').length,1);
  }
  advance(b,e.timer);assert.notEqual(e.attack,'reprise');
});

test('slower parties can fight past one minute and still finish both forms',()=>{
  // The least powerful party can win at either end of melee range
  // without needing the boss to stay stunned.
  for(const [power,n,radius=33] of [[50,7,30],[50,7,42],[75,6],[75,7],[100,7]]){
    const settings=settingsFor('?lord=1');
    const b=new CompanyBattle(createRun({...settings,power,allies:settings.allies.slice(0,n)}));
    const e=b.lord,p=b.player;
    for(let t=0;t<150*HZ&&b.phase==='active';t++){
      const a=angleTo(e,p),gap=dist(e,p);
      const goal=gap>48?e:{x:e.x+radius*Math.cos(a+.67),y:e.y+radius*Math.sin(a+.67)};
      const danger=b.bolts.some(q=>dist(q,p)<16)||e.timer<=10&&inDanger(e,p);
      b.tick({...movement(b,goal),attack:true,skill:gap<50,dash:!p.inv&&danger});
    }
    assert.equal(b.phase,'clear',JSON.stringify({power,n,radius,age:b.age,form:e.form,hp:e.hp,player:p.hp}));assert.ok(e.erasureUsed);
    assert.ok(b.age>60*HZ&&b.reclaims>0);
    assert.ok(b.echoes.every(g=>!g.erased));
  }
});

test('two companions cannot clear the finale for an idle leader',()=>{
  const b=encounter(['ward','chime']);
  advance(b,90*HZ);
  assert.equal(b.phase,'fallen');assert.equal(b.run.kills,0);
  assert.ok(settleRoom(b));assert.equal(b.run.mastery,4);
});

test('only time stop interrupts form two from the transformation, for ten ticks in either mode',()=>{
  for(const hard of [false,true]){
    for(const role of ['smith','weaver']){
      const run=expedition(63,role,5,29,hard);
      run.relics={slow:1,stun:1};
      const b=new CompanyBattle(run),e=b.lord,p=b.player;
      const skill=()=>{
        p.x=e.x+4;p.y=e.y;p.skillCd=0;
        assert.ok(b.useSkill(p,p.base,false));
      };
      e.hp=e.maxHp/2;b.perks.rng=()=>0;
      b.perks.maybeStun(e);assert.equal(e.stunned,HZ);
      awakenLord(b,e);
      b.perks.maybeStun(e);assert.equal(e.stunned,0);
      b.perks.rng=()=>1;
      skill();assert.equal(e.stunned,role==='weaver'?.2*HZ:0);
      e.hp=e.maxHp/2+1;
      b.perks.rng=()=>0;
      b.perks.afterHit(e,1,{actor:p,kind:'normal'});
      assert.ok(e.slowUntil>b.perks.time);
      b.strike(e,1,false,0,false,null,{kind:'extra',actor:p});
      assert.equal(e.mode,'erase');assert.equal(e.stunned+e.slowUntil,0);
      advance(b,ERASE);
      assert.equal(e.hp,e.maxHp/2);
      b.perks.maybeStun(e);assert.equal(e.stunned,0);
      b.perks.afterHit(e,1,{actor:p,kind:'normal'});
      assert.equal(e.slowUntil,0);
      skill();
      const duration=role==='weaver'?.2*HZ:0,timer=e.timer;
      assert.equal(e.stunned,duration);
      for(let i=0;i<duration;i++)b.enemyStep(e);
      assert.equal(e.timer,timer);
      b.enemyStep(e);assert.equal(e.timer,timer-1);
      e.hp=1;b.perks.maybeStun(e);assert.equal(e.stunned,0);
    }
  }
});

test('returning companions obey the same late duel resistance as the keeper',()=>{
  const b=encounter(['smith','weaver']),e=b.lord;
  awakenLord(b,e);b.strike(e,e.hp/2,false,0);advance(b,ERASE);
  returnEchoes(b);
  for(const {actor} of b.echoes){
    Object.assign(actor,{x:e.x+6,y:e.y,skillCd:0});
    assert.ok(b.useSkill(actor,actor.base,true));
    assert.equal(e.stunned,actor.role==='smith'?0:10);
  }
});

test('each strike retains the exact warning geometry as the next beat begins',()=>{
  const seen=new Set();
  for(const form of [1,2]){
    const b=encounter(),e=b.lord;
    if(form===2){
      awakenLord(b,e);b.strike(e,e.hp/2,false,0);advance(b,ERASE);
    }
    b.player.inv=2000;
    for(let i=0;i<1100;i++){
      const warning=e.mode==='tell'&&e.timer===1?structuredClone(e.cast.marks):null;
      const move=e.attack;
      b.tick({x:i%120<60?.5:-.5});
      if(!warning)continue;
      assert.equal(e.impact.attack,move);
      assert.equal(e.impact.at,b.age-1);
      assert.deepEqual(e.impact.marks,warning);
      seen.add(move);
    }
  }
  assert.deepEqual(seen,new Set(['hands','debt','prison','eclipse','reprise']));
});

test('both final forms use the requested fixed HP and hard multiplier',()=>{
  for(const hard of [false,true]){
    const b=new CompanyBattle(expedition(412,'blade',5,29,hard)),e=b.lord;
    assert.equal(e.maxHp,hard?85000:8500);
    awakenLord(b,e);
    assert.equal(e.maxHp,hard?150000:15000);
    b.strike(e,e.maxHp/2,false,0);
    assert.equal(e.mode,'erase');
    assert.equal(e.hp,hard?75000:7500);
  }
});
