import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,recordLife,ROLES} from '../company/campaign.mjs';
import {inTechnique,LOCK_TELL,LOCK_TIME,DROP_RADIUS,RING_WIDTH,BEAM_WIDTH} from '../company/guardians.mjs';
import {HZ,FRAME} from '../content/math.mjs';

function room(position,allies=[],hard=false){
  const run=expedition(35,'blade',5,position,hard);
  run.company=allies.map(role=>recordLife({...run,role}));
  const b=new CompanyBattle(run);
  b.player.maxHp=b.player.hp=90;b.player.inv=0;
  return b;
}
function start(b,attack){
  const e=b.guardian;
  e.attacks=[attack];b.beginTell(e,b.player);
  assert.equal(e.mode,'tell');assert.ok(e.technique);
  return e;
}
function advance(b,n,input){for(let i=0;i<n;i++)b.tick(input);}

test('01–04 double contact and shots before shields. Hard triples all enemies, including adds and 05',()=>{
  for(const hard of [false,true])for(const pos of [4,10,16,22,29]){
    const b=room(pos,['smith'],hard),p=b.player,e=b.guardian??b.lord;
    if(pos===29)assert.equal(b.guardian,undefined);
    const scale=hard?3:1,factor=(pos===29?1:2)*scale;
    for(const actor of b.party()){
      actor.inv=0;actor.hp=actor.maxHp=90;
      b.damageActor(actor,1,{kind:e.kind,id:e.id,attack:'fan'});
      assert.equal(actor.hp,90-factor);
    }
    p.inv=0;p.shield=1;
    b.damageActor(p,2,e);
    assert.equal(p.hp,91-3*factor);
    for(const add of b.enemies.filter(o=>!o.major)){
      p.inv=0;
      const hp=p.hp;b.damageActor(p,1,add);assert.equal(hp-p.hp,scale);
    }
  }
});

test('02 opens with a drop, closes with wheels and 03 keeps its pair, including at half HP',()=>{
  for(const [position,normal,fast] of [
    [10,['drop','rush','fan','ring','gears'],['drop','rush','ring','gears','drop','fan','rush','gears']],
    [16,['beam','fan','ring','gaze','orbits'],['beam','gaze','orbits','fan','gaze','orbits']]
  ]){
    for(const changeAfter of [0,1,2,3,4,5,8,10]){
      const b=room(position),e=b.guardian;
      const expected=Array(Math.ceil(changeAfter/normal.length)).fill(normal).flat().concat(fast,fast);
      const seen=[];
      const begin=b.beginTell.bind(b);
      b.beginTell=(enemy,target)=>{
        begin(enemy,target);
        if(enemy===e)seen.push(enemy.attack);
      };
      for(let t=0;t<3500&&seen.length<expected.length;t++){
        if(seen.length===changeAfter)e.hp=e.maxHp/2;
        b.player.inv=100;
        b.tick();
      }
      assert.deepEqual(seen,expected,e.kind+' after attack '+changeAfter);
    }
  }
});

test('the drop locks the original point, lands on the last frame, and respects the red circumference',()=>{
  for(const [dx,damage] of [[DROP_RADIUS,4],[DROP_RADIUS+.01,0]]){
    const b=room(10),e=start(b,'drop'),p=b.player;
    p.x+=dx;
    for(let i=1;i<e.tellLength;i++)b.enemyStep(e);
    assert.equal(p.hp,90);assert.equal(inTechnique(e,p),!!damage);
    b.enemyStep(e);
    assert.equal(p.hp,90-damage);assert.equal(e.mode,'recover');
    assert.equal(b.effects.filter(f=>f.attack==='drop').length,1);
  }
});

test('eight independent wheels are thrown ten ticks apart, with repeatable scatter and cancellation',()=>{
  function trace(){
    const b=room(10),e=start(b,'gears'),frames=[];
    for(let t=1;t<=e.tellLength+70;t++){
      const n=b.bolts.length;
      b.enemyStep(e);
      if(n<b.bolts.length)frames.push(t);
    }
    assert.deepEqual(frames,[32,42,52,62,72,82,92,102]);
    assert.equal(e.mode,'recover');
    assert.ok(b.bolts.every(q=>q.source.attack==='gears'&&q.size===6));
    const angles=b.bolts.map(q=>q.angle);
    assert.ok(new Set(angles).size>5);
    b.strike(e,e.hp,false,0);b.projectiles();assert.equal(b.bolts.length,0);
    return angles;
  }
  assert.deepEqual(trace(),trace());
});

test('the observer locks a ray from the eye, with a finite width and no hidden back hit',()=>{
  for(const [offset,behind,damage] of [[BEAM_WIDTH-.01,false,4],[BEAM_WIDTH+.01,false,0],[0,true,0]]){
    const b=room(16),e=start(b,'gaze'),m=e.technique,p=b.player;
    const along=behind?-5:30;
    p.x=m.x+m.dx*along-m.dy*offset;p.y=m.y+m.dy*along+m.dx*offset;
    b.release(e);
    assert.equal(p.hp,90-damage);assert.equal(e.technique,null);
    assert.equal(b.events.filter(o=>o.name==='observer-ray').length,1);
  }
});

test('three stellar rings share a fixed centre and only the visible band hits',()=>{
  const b=room(16),e=start(b,'orbits'),p=b.player;
  for(const radius of [106,65,26]){
    assert.equal(e.technique.radius,radius);
    const {x,y}=e.technique;
    assert.ok(!inTechnique(e,{x,y}));
    assert.ok(!inTechnique(e,{x:x+radius+RING_WIDTH+.1,y}));
    assert.ok(!inTechnique(e,{x:x+radius-RING_WIDTH-.1,y}));
    Object.assign(p,{inv:0,x:x+radius,y});b.release(e);
  }
  assert.equal(p.hp,78);assert.equal(e.mode,'recover');assert.equal(e.technique,null);
});

test('surf crosses both shores three times and each row can touch an actor only once',()=>{
  for(const x of [51,223,397]){
    const b=room(22),e=start(b,'surf'),p=b.player;
    Object.assign(p,{x,y:191});const contacts=[];
    for(let i=0;i<250&&e.technique;i++){
      p.inv=0;const hp=p.hp;b.enemyStep(e);
      if(hp!==p.hp)contacts.push([i,hp-p.hp]);
    }
    assert.equal(e.mode,'recover');
    assert.deepEqual(contacts,[[85,2],[147,2],[209,2]]);
  }
});

test('the 04 clock overlaps attacks and holds the keeper for exactly 250 active ticks, without silencing the party or the boss',()=>{
  const b=room(22,['archer']),p=b.player,e=b.guardian;
  b.echoes[0].actor.maxHp=b.echoes[0].actor.hp=80;
  e.hp=e.maxHp=10000;
  let cues=0,shots=0,swings=0,hits=0;
  for(let i=0;i<450&&!p.stillTicks;i++){
    b.tick();
    if(b.events.some(q=>q.type==='tideClock')){
      cues++;assert.equal(e.clockTell,LOCK_TELL);assert.ok(e.technique||e.mode==='recover'||e.mode==='tell');
    }
  }
  assert.equal(cues,1);assert.equal(p.stillTicks,5*HZ);
  const {x,y}=p;
  const input={x:1,y:-1,attack:true,dash:true,skill:true,sacrifice:0};
  for(let i=0;i<LOCK_TIME;i++){
    assert.equal(p.stillTicks,LOCK_TIME-i);
    b.tick(input);
    assert.deepEqual([p.x,p.y,p.flags,p.skillCd,p.dashCd],[x,y,0,0,0]);
    if(b.events.some(q=>q.type==='enemyShot'))shots++;
    if(b.echoes[0].actor.flags&FRAME.swing)swings++;
    if(b.events.some(q=>q.type==='hurt'))hits++;
  }
  assert.equal(p.stillTicks,0);assert.ok(shots>0&&swings>0&&hits>0);
  b.tick({x:1,attack:true});assert.ok(p.x>x);assert.ok(p.flags&FRAME.swing);
});

test('a real dodge at the chime prevents the lock, independent of ordinary hit grace',()=>{
  for(const dash of [true,false]){
    const b=room(22),e=b.guardian,p=b.player;
    e.mode='recover';e.timer=45;e.clockTell=1;p.inv=25;
    b.tick({dash,x:1});
    assert.equal(p.stillTicks||0,dash?0:LOCK_TIME);
  }
});

test('all eight jobs have time to respond to the three waves and the first clock at base speed',()=>{
  for(const role of Object.keys(ROLES)){
    const b=new CompanyBattle(expedition(35,role,5,22)),p=b.player,e=b.guardian;
    let count=0;
    for(let frame=0;frame<400;frame++){
      const crest=e.technique?.rows?.some(row=>row.y+18>=p.y&&row.y<p.y&&!row.hit.has(p));
      const step=(crest||e.clockTell===3)&&!p.dashCd;
      b.tick(step?{dash:true,x:++count%2?1:-1}:{});
      assert.ok(!p.stillTicks,role);
    }
    assert.equal(count,4,role);assert.equal(p.hp,p.maxHp,role);
  }
});

test('no lingering locks, damaging zones, or clock warnings after death or retry',()=>{
  for(const [pos,move] of [[10,'drop'],[16,'orbits'],[22,'surf']]){
    const b=room(pos),e=start(b,move);e.stunned=5;
    const n=e.timer;advance(b,5);assert.equal(e.timer,n);
    if(pos===22){b.player.stillTicks=100;e.clockTell=30;}
    b.strike(e,e.hp,false,0);advance(b,1);
    assert.equal(e.technique,null);assert.equal(b.player.stillTicks,0);
    assert.equal(e.clockTell,0);assert.equal(b.player.hp,90);
    const retry=new CompanyBattle(b.run);
    assert.equal(retry.guardian.mode,'portal');assert.ok(!retry.player.stillTicks);
  }
});
