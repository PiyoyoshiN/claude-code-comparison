import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareLoop} from '../audio.mjs';
import {CompanyAudio} from '../company/sound.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,recordLife} from '../company/campaign.mjs';
import {clipURL} from '../combat-sound.mjs';
import {fieldClips,visitSounds} from '../content/field-sounds.mjs';
import {soundLabels} from '../company/sound-list.mjs';
import {ROOMS} from '../content/rooms.mjs';

function monitor(room){
  const audio=new CompanyAudio(),mix=audio.combat,heard=[];
  mix.enter(room);
  audio.context={state:'running',currentTime:1};
  for(const name of Object.keys(soundLabels))mix.buffers.set(name,{name});
  mix.start=({name},clip,level,rate,info)=>heard.push({name,level,...info});
  return {mix,audio,heard};
}
test('each recording has headroom, a distinct transient, trimmed leader and quiet end',()=>{
  const heads=new Set();
  for(const name of [...Object.keys(fieldClips),'pause']){
    const file=readFileSync(clipURL(name));
    assert.equal(file.toString('ascii',8,12),'WAVE');
    assert.equal(file.readUInt16LE(22),1);assert.equal(file.readUInt32LE(24),24000);
    const bytes=file.readUInt32LE(40);
    const pcm=new Int16Array(file.buffer,file.byteOffset+44,bytes/2);
    assert.ok(pcm.length>4000&&pcm.length<40000);
    assert.ok(pcm.findIndex(v=>Math.abs(v)>400)<2400,name);
    assert.ok(pcm.every(x=>Math.abs(x)<26900),name);
    assert.ok(pcm.slice(-24).every(x=>Math.abs(x)<1000),name);
    heads.add(file.toString('hex',44,1244));
  }
  assert.equal(heads.size,20);
});
test('preload follows the room and all deployed gear, including shelters and excluding the final guardian',()=>{
  const r=expedition(51,'blade',0);
  r.company.push(recordLife({...r,role:'ward',relics:{archive:1}}));
  const b=new CompanyBattle(r);
  assert.deepEqual(visitSounds(b),['critical','tenfold']);
  const rare=visitSounds(new CompanyBattle(expedition(35,'archer',5,1)));
  assert.ok(['star-room','bird-in','bird-out','star-pick'].every(k=>rare.includes(k)));
  for(const [position,expected] of [[10,['gear-drop']],[16,[]],[22,['tide-surge','tell-clock']]]){
    const clips=visitSounds(new CompanyBattle(expedition(35,'archer',5,position)));
    assert.deepEqual(clips.filter(name=>fieldClips[name].group==='guardian'),expected);
  }
  const sky=visitSounds(new CompanyBattle(expedition(35,'archer',5,16)));
  assert.ok(['memory-aim','memory-ray','memory-fall','observer-ray'].every(k=>sky.includes(k)));
  for(const room of ROOMS.filter(r=>r.shelter)){
    assert.ok(visitSounds(new CompanyBattle(expedition(51,'blade',5,room.index))).length>0);
  }
  assert.deepEqual(visitSounds(new CompanyBattle(expedition(51,'blade',5,29))),[]);
});
test('a dead caster loses its warning, while the other caster on the opposite side can fire',()=>{
  const b=new CompanyBattle(expedition(35,'archer',5,16)),p=b.player,[observer,left,right]=b.enemies;
  const {mix,heard,audio}=monitor(b.room);
  const dispatch=()=>b.events.splice(0).forEach(e=>audio.playEvent(e));
  Object.assign(left,{x:52,y:160,hp:1,mode:'hunt'});
  Object.assign(right,{x:380,y:160,mode:'hunt'});
  b.age=right.at+35;p.inv=90;
  b.beginTell(left,p);b.beginTell(right,p);dispatch();
  assert.deepEqual(heard.map(s=>s.name),['memory-aim','memory-aim']);
  assert.ok(heard[0].pan<0&&heard[1].pan>0);
  const stopped=[];
  for(const e of [left,right])mix.voices.add({owner:e.id,source:{stop:()=>stopped.push(e.id)},gain:{gain:{cancelScheduledValues(){},setTargetAtTime(){}}}});
  b.strike(left,999,false,0,false,p.role,{actor:p,kind:'normal'});dispatch();
  assert.deepEqual(stopped,[left.id]);
  for(let i=0;i<right.wind;i++){b.enemyStep(left);b.enemyStep(right);}
  dispatch();
  assert.deepEqual(heard.slice(2).map(s=>s.name),['memory-fall','memory-ray']);
  assert.equal(heard.at(-1).owner,right.id);
  observer.attack='beam';b.release(observer);dispatch();
  assert.equal(heard.at(-1).name,'observer-ray');
});
test('special sounds replace ordinary hits, including real bird drops, without double playback',()=>{
  const b=new CompanyBattle(expedition(35,'archer',5,1)),{heard,audio}=monitor(b.room);
  const bird=b.enemies.find(e=>e.kind==='goldwing');
  b.age=bird.at+35;b.enemyStep(bird);b.enemyStep(bird);
  b.strike(bird,999,false,0,false,'archer',{actor:b.player,kind:'normal'});
  for(const event of b.events)audio.playEvent(event);
  audio.playEvent({type:'hit',critical:true});audio.playEvent({type:'hit',critical:true});
  assert.deepEqual(heard.map(s=>s.name),['bird-in','bird-out','critical']);
});
test('loads cannot replay old signals after a room switch and attack tells never wait for network',async()=>{
  const {mix,heard}=monitor(ROOMS[1]);
  mix.buffers.clear();
  let resolve;const load=new Promise(done=>{resolve=done;});
  mix.load=()=>load;
  assert.equal(mix.field('memory-aim'),false);
  assert.equal(mix.field('star-room'),true);
  mix.enter(ROOMS[2]);mix.buffers.set('star-room',{name:'star-room'});
  resolve(mix.buffers.get('star-room'));await load;
  assert.deepEqual(heard,[]);
});
test('effects and music keep independent levels through mute, including values set before wake',()=>{
  const audio=new CompanyAudio();audio.setLevel('music',38);
  const changed=[];
  audio.context={state:'running',currentTime:2};
  audio.buses=Object.fromEntries(['effects','music'].map(k=>[k,{gain:{setTargetAtTime:v=>changed.push([k,v])}}]));
  audio.setLevel('effects',62);audio.setLevel('music',-5);
  audio.setLevel('music',NaN);audio.setLevel('other',11);
  audio.setEnabled(false);audio.setEnabled(true);
  assert.deepEqual(audio.levels,{effects:62,music:0});
  assert.deepEqual(changed,[['effects',.62],['music',0]]);
});

test('a delayed pause click is dropped when combat resumes or sound is turned off',async()=>{
  for(const cancel of ['resume','mute','none']){
    const {audio,mix,heard}=monitor(ROOMS[0]);
    let resolve;
    const ready=new Promise(done=>{resolve=done;});
    audio.samples.set('pause',ready);
    audio.cue('pause','ui');
    if(cancel==='resume')mix.stop();
    if(cancel==='mute')audio.setEnabled(false);
    resolve({name:'pause'});await ready;
    assert.deepEqual(heard.map(e=>e.name),cancel==='none'?['pause']:[]);
  }
});

test('pausing after several loops resumes in the playable region, skipping only the blended intro',()=>{
  const audio=new CompanyAudio(),track=audio.tracks.sky;
  const sampleRate=1000;
  const data=Float32Array.from({length:10000},(_,i)=>i/10000);
  const buffer={sampleRate,length:data.length,duration:10,numberOfChannels:1,getChannelData:()=>data};
  const region=prepareLoop(buffer,track);
  assert.equal(region.loopEnd,10-track.trim);
  assert.equal(region.loopStart,track.overlap);
  const {loopStart,loopEnd}=region;
  assert.equal(data[Math.round(loopEnd*sampleRate)-1],data[Math.round(loopStart*sampleRate)-1]);
  const starts=[];
  audio.context={
    currentTime:0,state:'running',
    createBufferSource:()=>({connect(){},start(t,offset){starts.push(offset);},stop(){}}),
    createGain:()=>({connect(){},gain:{cancelScheduledValues(){},setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}}})
  };
  audio.buses={music:{}};
  audio.musicBuffers.set(track.path,new Map([[track,region]]));
  audio.beginFloor('sky');
  audio.context.currentTime=loopEnd+2*(loopEnd-loopStart)+.25;
  audio.setMusicPlaying(false);
  audio.context.currentTime+=6;
  audio.setMusicPlaying(true);
  assert.equal(starts.length,2);
  assert.equal(starts[0],0);
  assert.ok(Math.abs(starts[1]-(loopStart+.25))<1e-6);
});
