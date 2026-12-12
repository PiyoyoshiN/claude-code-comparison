import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition} from '../company/campaign.mjs';
import {CompanyAudio} from '../company/sound.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {FRAME} from '../content/math.mjs';

test('impact cues follow actual damage, frontal guards and shield interception',()=>{
  const b=new CompanyBattle(expedition(585,'ward'));
  const foe=b.enemies[0];
  Object.assign(foe,{kind:'smith',mode:'hunt',x:224,y:195,hp:50,angle:Math.PI/2});
  b.enemies=[foe];
  b.act({...b.player,flags:FRAME.swing},false);
  assert.deepEqual(b.events.map(e=>e.type),['swing','guard']);
  assert.equal(foe.hp,50);
  foe.mode='recover';b.events=[];
  b.act({...b.player,flags:FRAME.swing|FRAME.heavy},false);
  assert.ok(b.events.some(e=>e.type==='hit'&&e.heavy&&!e.echo));assert.ok(foe.hp<50);
  b.events=[];b.player.inv=0;b.player.ward=10;
  const hp=b.player.hp;
  b.damageActor(b.player,1,foe);b.boltContact({...b.player,size:2,source:foe});
  assert.deepEqual(b.events.map(e=>e.type),['ward-hit','ward-hit']);assert.equal(b.player.hp,hp);
});

test('overlapping hits are gated, alerts get through and the last guardian uses the original cues',()=>{
  const sound=new CompanyAudio(true),played=[];
  const mix=sound.combat;
  const names=['hit','hit-alt','heavy-hit','echo-hit','hurt','guard','guardian-fall','phase-forge'];
  for(const name of names)mix.buffers.set(name,{name});
  mix.enter(ROOMS.find(r=>r.tower==='forge'&&r.guardian));
  sound.context={state:'running'};
  mix.start=(buffer,clip,level)=>played.push([buffer.name,level]);
  sound.playEvent({type:'hit'});sound.playEvent({type:'hit'});
  sound.playEvent({type:'hit',echo:true});sound.playEvent({type:'hit',heavy:true});
  sound.playEvent({type:'kill',major:true});
  assert.equal(mix.phase(),true);
  for(let i=0;i<6;i++)mix.voices.add(i);
  sound.playEvent({type:'guard'});sound.playEvent({type:'hurt'});
  assert.deepEqual(played.map(([name])=>name),['hit','echo-hit','heavy-hit','guardian-fall','phase-forge','hurt']);
  mix.voices.clear();mix.enter(ROOMS.at(-1));
  assert.equal(mix.phase(),false);assert.equal(mix.play('hit'),false);
  assert.equal(mix.play('ally-down'),false);
});

test('a late phase recording cannot follow a retry or escape mute',async()=>{
  const audio=new CompanyAudio(true),mix=audio.combat;
  const boss=ROOMS.find(r=>r.tower==='sky'&&r.guardian);
  for(const mute of [true,false]){
    audio.enabled=true;mix.enter(boss);
    let resolve;
    const pending=new Promise(done=>{resolve=done;});
    mix.loading.set('phase-sky',pending);
    assert.ok(mix.phase());
    let late=false;audio.play=()=>{late=true;};
    if(mute)audio.setEnabled(false);else mix.enter(ROOMS.at(-1));
    resolve();await pending;
    assert.equal(late,false);
  }
});
