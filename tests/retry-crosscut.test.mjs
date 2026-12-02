import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,Tape,newRun,REWIND_TICKS} from '../engine.mjs';
import {nearbyPartner} from '../mechanics/crosscut.mjs';
import {MEMORY_TICKS} from '../mechanics/last-moments.mjs';
import {freshMeta,createExpedition,battleFor,retryCheckpoint,readSave,measure} from '../ui/progress.mjs';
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
  assert.equal(new Battle(newRun(24,{},'score'),[part]).crosscut,undefined);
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
test('repeated deaths preserve the route and equipment, cap the tape list and report elapsed time once',()=>{
  const meta=freshMeta();meta.clears=['tower'];
  let r=createExpedition(meta,'forge',0,73);r.floor=1;r.step=1;r.relics.tempo=1;
  let b=battleFor(r);const bank=meta.bank;let elapsed=0;
  for(let take=1;take<=4;take++){
    for(let i=0;i<6000&&b.phase==='active';i++)b.tick({x:i<5*take?.55:0});
    assert.equal(b.phase,'fallen');assert.ok(b.finalHit?.kind);
    const fatal=b.tape.at(b.tape.length-1);elapsed+=b.tape.length;
    const {moments}=b;assert.equal(moments.at(-1).tick,b.tape.length-1);
    assert.ok(moments.length<=MEMORY_TICKS/4+2);
    const slot=retryCheckpoint(meta,b);assert.equal(slot.run.seed,73);assert.equal(slot.run.step,1);
    assert.equal(slot.run.relics.tempo,1);assert.equal(slot.run.roomDeaths,take);
    assert.equal(meta.bank,bank);assert.equal(meta.metrics[b.room.id].deaths,take);
    assert.equal(meta.metrics[b.room.id].ticks,elapsed);
    assert.equal(slot.tapes.length,Math.min(3,take));assert.equal(meta.metrics[b.room.id].echoes,take);
    const {slots}=readSave({version:2,meta,slot});r=slots.tower.run;
    const tapes=slots.tower.tapes.map(data=>Tape.decode(data));assert.deepEqual(tapes.at(-1).at(b.tape.length-1),fatal);
    b=battleFor(r,tapes);
  }
  b.tick({attack:true});measure(meta,b,true);
  assert.equal(meta.metrics[b.room.id].ticks,elapsed+1);assert.equal(meta.metrics[b.room.id].echoes,4);
});
test('retrying the last minute restores the archived chorus without recording a new performer',()=>{
  const meta=freshMeta(),r=newRun(12);r.tower='heart';r.floor=6;r.form=2;
  const tape=recordPartner();r.archive=[{data:tape.encode(),rank:'A',room:'heart-24'}];
  const b=battleFor(r);for(let i=0;i<20;i++)b.tick();
  b.player.inv=0;b.hurt(99,{kind:'lord',attack:'beam',x:224,y:69});b.tick();
  assert.equal(b.phase,'fallen');const slot=retryCheckpoint(meta,b);
  assert.equal(slot.tapes.length,0);assert.equal(slot.run.rewinds,0);assert.equal(slot.run.form,2);
  const next=battleFor(readSave({version:2,meta,slot}).slots.tower.run);
  assert.equal(next.echoes.length,1);assert.ok(next.lockRewind);assert.equal(next.final.left,60);
});
