import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle, Tape, newRun, FRAME, REWIND_TICKS} from '../engine.mjs';
import {Chord, NOTE_TICKS, SCORE_ROOMS, scorePlan, pendulumAt} from '../score.mjs';

test('a chord needs different performers with overlapping notes',()=>{
  const {bells}=scorePlan(SCORE_ROOMS[1]);
  const chord=new Chord(bells);
  chord.ring(bells[0],-1,0);
  chord.ring(bells[1],-1,1);
  chord.ring(bells[2],0,2);
  assert.equal(chord.resolve(2),false);
  assert.deepEqual(chord.lit,[false,true,true]);
  chord.ring(bells[0],1,2+NOTE_TICKS);
  assert.equal(chord.resolve(2+NOTE_TICKS),false);
  assert.deepEqual(chord.lit,[true,false,false]);
  chord.ring(bells[1],-1,3+NOTE_TICKS);
  chord.ring(bells[2],0,4+NOTE_TICKS);
  assert.equal(chord.resolve(4+NOTE_TICKS),true);
  assert.equal(chord.resolve(5+NOTE_TICKS),false);
});

function scoreBattle(floor,tapes=[]) {
  const run=newRun(123,{},'score');run.floor=floor;
  return new Battle(run,tapes);
}
function playAt(b,point,ticks) {
  for(let i=0;i<ticks&&b.phase==='active';i++){
    const x=point.x-b.player.x,y=point.y-b.player.y,d=Math.hypot(x,y);
    b.tick({x:d>1?x/d:0,y:d>1?y/d:0,attack:true});
  }
}
function recordPart(b,bell) {
  playAt(b,bell,190);assert.equal(b.phase,'active');
  b.tick({attack:true,rewind:true});
  for(let i=0;i<REWIND_TICKS;i++)b.tick();
  assert.equal(b.phase,'active');
}

test('a saved duet and a three-part score can be played using ordinary movement and rewind',()=>{
  for(const floor of [0,1]){
    let b=scoreBattle(floor);
    for(const bell of b.plan.bells.slice(0,-1))recordPart(b,bell);
    b=scoreBattle(floor,b.tapes.map(tape=>Tape.decode(tape.encode())));
    assert.equal(b.echoes.length,b.plan.bells.length-1);
    assert.deepEqual(b.recordedBells,b.plan.bells.slice(0,-1).map(p=>p.i));
    playAt(b,b.plan.bells.at(-1),190);
    assert.equal(b.phase,'clear');
    assert.equal(b.chord.solved,true);
  }
});

test('mirror stays shielded until the duet and casts the actual recorded movement and attacks',()=>{
  const b=scoreBattle(2);
  recordPart(b,b.plan.bells[0]);
  const boss=b.enemies[0];
  let checked=false;
  for(let i=0;i<140 && !(checked && b.chord.solved);i++){
    playAt(b,b.plan.bells[1],1);
    if(b.trace && !checked){
      const path=b.trace.frames;
      assert.deepEqual(path.at(-1),b.tape.at(b.tape.length-1));
      assert.ok(path.some(p=>p.flags&FRAME.swing));
      assert.ok(path.some(p=>p.x!==path[0].x));
      checked=true;
    }
    if(!b.chord.solved && boss.mode!=='portal'){
      b.strike(boss,10,false,0);assert.equal(boss.hp,boss.maxHp);
    }
  }
  assert.ok(checked && b.chord.solved);
  const exposedHp=boss.hp;b.strike(boss,10,false,0);assert.equal(boss.hp,exposedHp-10);
  b.tick({rewind:true});for(let i=0;i<REWIND_TICKS;i++)b.tick();
  assert.equal(b.chord.solved,false);assert.equal(b.enemies[0].hp,boss.maxHp);assert.equal(b.trace,null);
});

test('the pendulum follows the same route after rewind and tower rooms keep their combat objective',()=>{
  const b=scoreBattle(1);
  for(let i=0;i<100;i++){b.tick();assert.deepEqual(b.pendulum,pendulumAt(i));}
  b.tick({rewind:true});for(let i=0;i<REWIND_TICKS;i++)b.tick();
  for(let i=0;i<100;i++){b.tick();assert.deepEqual(b.pendulum,pendulumAt(i));}
  const tower = new Battle(newRun(123));tower.tick();
  assert.equal(tower.chord,null);assert.equal(tower.phase,'active');assert.equal(tower.remaining,5);
});
