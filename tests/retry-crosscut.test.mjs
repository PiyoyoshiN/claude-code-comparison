import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,Tape,newRun,REWIND_TICKS} from '../engine.mjs';
import {nearbyPartner} from '../mechanics/crosscut.mjs';
import {scaleEnemy} from '../content/enemies.mjs';

function recordPartner(){
  const b=new Battle(newRun(411));
  for(let i=0;i<85;i++)b.tick({x:i<19?1:0});
  b.tick({rewind:true});for(let i=0;i<REWIND_TICKS;i++)b.tick();
  return b.tapes[0];
}
function dashRight(b){
  const events=[];
  for(let i=0;i<10;i++){b.tick({x:1,dash:i===0});events.push(...b.events.filter(e=>e.type==='crosscut'));}
  return events;
}
const bolt=(x,y)=>({x,y,speed:0,size:2,angle:0,left:200,dead:false});
test('one dash through overlapping recorded allies cuts once, clears nearby bullets and respects distance',()=>{
  const recording=recordPartner(),b=new Battle(newRun(411),[recording,recording]);
  for(let i=0;i<24;i++)b.tick();
  assert.ok(nearbyPartner(b));
  const foe=scaleEnemy({kind:'guard',id:81,x:260,y:207,at:0,variant:0},b.run);
  Object.assign(foe,{mode:'recover',timer:500});b.enemies.push(foe);
  b.bolts.push(bolt(269,208),bolt(338,208));
  assert.deepEqual(dashRight(b),[{type:'crosscut',hits:1,parries:1}]);
  assert.equal(foe.hp,foe.maxHp-b.stats.power-2);assert.equal(b.bolts.length,1);
  assert.equal(b.bolts[0].x,338);assert.equal(b.run.crosscuts,1);
  assert.equal(nearbyPartner(b),null);
});
test('sealed bosses resist crosscuts, and walking, a shared spawn or a disappearing ally cannot trigger them',()=>{
  const part=recordPartner(),run=newRun(100);run.floor=4;
  const bossRoom=new Battle(run,[part]);for(let i=0;i<24;i++)bossRoom.tick();
  const boss=bossRoom.enemies[0];Object.assign(boss,{x:262,y:208,mode:'recover',timer:500});
  assert.equal(dashRight(bossRoom)[0].hits,0);assert.equal(boss.hp,boss.maxHp);
  const b=new Battle(newRun(24),[part]);b.tick();assert.equal(dashRight(b).length,0);
  const walker=new Battle(newRun(24),[part]);for(let i=0;i<65;i++)walker.tick({x:i>27?1:0});
  assert.equal(walker.run.crosscuts,0);
  const short=new Tape();short.add(247,208,0,0);
  const expired=new Battle(newRun(24),[short]);expired.tick();assert.equal(dashRight(expired).length,0);
  const jumping=new Tape();jumping.add(45,208,0,0);jumping.add(390,208,0,0);
  const guest=new Battle(newRun(24),[],[jumping]);guest.tick();assert.equal(dashRight(guest).length,0);
});
test('a nearby guest restarting its tape cannot activate a crossing on the loop boundary',()=>{
  const tape=new Tape();tape.add(234,208,0,0);tape.add(244,208,0,0);
  const battle=new Battle(newRun(24),[],[tape]);
  battle.tick();battle.tick();
  assert.equal(battle.echoes[0].pose.x,244);
  battle.tick({x:1,dash:true});
  assert.equal(battle.echoes[0].pose.x,234);
  assert.equal(battle.run.crosscuts,0);
});
