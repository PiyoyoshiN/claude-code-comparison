import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,Tape,newRun,FRAME,REWIND_TICKS} from '../engine.mjs';
import {hold,axes} from '../mechanics/hold.mjs';
import {reflect} from '../mechanics/reflect.mjs';
import {sync,playbackRate} from '../mechanics/water.mjs';
import {updateEcho} from '../mechanics/chorus.mjs';
import {echoHunter,copyEnemy} from '../mechanics/eater.mjs';
import {scaleEnemy} from '../content/enemies.mjs';
import {freshMeta,fallenTapes,leaveEcho,readSave,createExpedition,battleFor,visit} from '../ui/progress.mjs';

function battle(tower,floor=0,tapes=[]){
  const r=newRun(301);r.tower=tower;r.floor=floor;return new Battle(r,tapes);
}
const swing=p=>({...p,angle:0,flags:FRAME.swing});
function tape(x,y,length=180){
  const t=new Tape();for(let i=0;i<length;i++)t.add(x,y,0,i%13===0?FRAME.swing:0);return t;
}
test('a held gate requires another actor, and all three axles require distinct performers',()=>{
  const b=battle('forge',5),h=b.hold;
  hold.onAct(b,swing(h.wheel));assert.equal(h.charge,0);
  b.echoes=[{pose:h.lever}];hold.onAct(b,swing(h.wheel));hold.onAct(b,swing(h.wheel));assert.equal(h.done,true);
  for(const p of b.axes.nodes)axes.onAct(b,swing(p),false,-1);
  axes.onTick(b);assert.equal(b.axes.done,false);
  b.axes.nodes.forEach((p,i)=>axes.onAct(b,swing(p),i>0,i));axes.onTick(b);assert.ok(b.axes.done);
});
test('only a recorded sword in a lit beam reflects into the crystal',()=>{
  const b=battle('sky'),s=b.light,hit=swing(s.mirror);
  reflect.onAct(b,hit,false);reflect.onAct(b,swing(s.crystal),true);
  b.age=72;reflect.onAct(b,hit,true);assert.equal(s.hits,0);
  b.age=80;reflect.onAct(b,hit,true);b.age=101;reflect.onAct(b,hit,true);assert.ok(s.done);
});
test('half rate, double rate and changing tides preserve exact playback after a rewind',()=>{
  const make=()=>{const b=battle('tide',5),early=b.water.zones.map(p=>tape(p.x,p.y,500));return new Battle(b.run,early);};
  const b=make();
  const scan=()=>{
    const data=[];for(let i=0;i<135;i++){b.tick({x:i<40?.5:0,attack:true});data.push(b.echoes.map(g=>[g.cursor,g.pose?.flags]));}
    return data;
  };
  const first=scan();assert.ok(first[110][0][0]<60);assert.ok(first[110][1][0]>210);
  b.tick({rewind:true});for(let i=0;i<REWIND_TICKS;i++)b.tick();
  assert.deepEqual(scan().map(g=>g.slice(0,2)),first);
  b.age=220;assert.equal(playbackRate(b,b.water.zones[0]),2);
  const solo=battle('tide'),s=solo.sync;sync.onAct(solo,swing(s.nodes[0]),true,0);sync.onAct(solo,swing(s.nodes[1]),true,0);sync.onTick(solo);assert.equal(s.done,false);
  sync.onAct(solo,swing(s.nodes[0]),true,1);sync.onTick(solo);assert.ok(s.done);
});
test('eaters erase one recording until rewind and hostile shades use actual tape coordinates',()=>{
  const t=tape(140,159),b=battle('heart',0,[t]);updateEcho(b,b.echoes[0]);
  const mob=kind=>scaleEnemy({kind,id:44,x:140,y:159,at:0,variant:0},b.run);
  const shade=mob('shade');b.age=13;assert.ok(copyEnemy(b,shade));assert.equal(shade.x,t.at(13).x);
  const eater=mob('greater');for(let i=0;i<41;i++)echoHunter(b,eater);assert.ok(b.echoes[0].erased);
  b.reset();assert.equal(b.echoes[0].erased,undefined);assert.equal(b.echoes[0].tape.length,t.length);
});
test('death preserves the fatal movement for the same room and the last boss reloads the same form',()=>{
  const meta=freshMeta(),b=battle('tower');
  while(b.phase==='active'&&b.age<8000)b.tick({x:b.age<45?1:0});
  assert.equal(b.phase,'fallen');leaveEcho(meta,b);const saved=readSave({version:2,meta});
  const next=createExpedition(saved.meta,'tower',0,999);
  const ghost=fallenTapes(saved.meta,next)[0];assert.deepEqual(ghost.at(35),b.tape.at(35));
  next.floor++;assert.equal(fallenTapes(saved.meta,next).length,0);
  const r=newRun(9);r.tower='heart';r.floor=6;r.form=1;
  const after=readSave({version:2,meta,slot:{run:r,tapes:[tape(242,131).encode()]}});
  assert.equal(battleFor(after.slots.tower.run).final.form,1);assert.equal(after.slots.tower.tapes.length,1);
  r.floor=4;visit(meta,r);assert.equal(meta.shortcuts.heart,4);
});
