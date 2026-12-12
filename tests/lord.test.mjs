import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ} from '../content/math.mjs';
import {expedition,recordLife,settleRoom} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {awakenLord,insideMark,inDanger,ERASE,RELEASE,SHATTER} from '../company/lord.mjs';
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
  assert.equal(e.maxHp,13500);
  b.fire(e,0,40);
  b.waves.push({x:e.x,y:e.y,angle:0,distance:0,range:40,damage:5000,touched:new Set()});
  b.strike(e,99999,true,0);
  b.strike(e,99999,false,0);
  assert.equal(e.mode,'shatter');assert.equal(e.hp,0);assert.equal(b.remaining,1);
  assert.equal(b.events.filter(x=>x.cue==='shatter').length,1);
  assert.equal(b.bolts.length,0);
  assert.equal(settleRoom(b),false);assert.equal(b.run.mastery,4);
  advance(b,SHATTER,{attack:true,skill:true});
  assert.equal(e.form,2);assert.equal(e.hp,6800);assert.equal(b.waves.length,0);
  assert.equal(b.player.skillCd,0);assert.equal(b.recall.used,false);
  assert.equal(b.run.kills,0);assert.equal(b.run.echoKills,0);
  assert.equal(b.events[0].cue,'awaken');
  b.strike(e,3399,false,0);assert.ok(b.echoes.every(g=>g.pose));
  b.strike(e,9999,true,0);b.strike(e,9999,false,0);
  assert.equal(e.mode,'erase');assert.equal(e.hp,3400);
  assert.equal(b.events.filter(x=>x.cue==='erase').length,1);
  assert.ok(b.recall.used&&b.echoes.every(g=>g.erased&&!g.pose));
  advance(b,ERASE);assert.equal(b.events[0].type,'duel');
  assert.equal(b.run.kills,0);assert.deepEqual(b.run.company,roster);
  b.strike(e,9999,false,0);
  advance(b,RELEASE-1);
  assert.equal(b.phase,'active');assert.equal(b.run.mastery,4);
  b.tick();assert.equal(b.phase,'clear');assert.equal(b.run.kills,1);assert.equal(b.run.echoKills,0);
  assert.ok(settleRoom(b));assert.equal(b.run.mastery,5);assert.equal(b.run.phase,'won');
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

test('the last bell separates a three-quarter party of eight from a smaller or less equipped party',()=>{
  for(const [power,n] of [[50,7],[75,6],[75,7],[100,7]]){
    const settings=settingsFor('?lord=1');
    const b=new CompanyBattle(createRun({...settings,power,allies:settings.allies.slice(0,n)}));
    const e=b.lord,p=b.player;
    for(let t=0;t<150*HZ&&b.phase==='active';t++){
      const a=angleTo(e,p),gap=dist(e,p);
      const goal=gap>48?e:{x:e.x+33*Math.cos(a+.67),y:e.y+33*Math.sin(a+.67)};
      const danger=b.bolts.some(q=>dist(q,p)<16)||e.timer<=6&&inDanger(e,p);
      b.tick({...movement(b,goal),attack:true,skill:gap<50,dash:!p.inv&&danger});
    }
    if(n===7&&power>=75){
      assert.equal(b.phase,'clear');assert.ok(e.erased);
      if(power===75)assert.ok(e.bell>0&&e.bell<5*HZ);
    }else{
      assert.equal(b.phase,'fallen');assert.equal(e.bell,0);
    }
  }
});

test('two companions cannot clear the finale for an idle leader',()=>{
  const b=encounter(['ward','chime']);
  advance(b,90*HZ);
  assert.equal(b.phase,'fallen');assert.equal(b.run.kills,0);
  assert.ok(settleRoom(b));assert.equal(b.run.mastery,4);
});
