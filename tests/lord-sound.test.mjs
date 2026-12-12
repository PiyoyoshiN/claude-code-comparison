import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyAudio} from '../company/sound.mjs';
import {ROOMS} from '../content/rooms.mjs';

const finale=ROOMS.at(-1);
const cue=(cue,form,move)=>({type:'lord',cue,form,move});

test('every transition, wind-up, impact and reclaim has its own region of the score',async()=>{
  const audio=new CompanyAudio(true),heard=[];
  audio.context={state:'running'};
  const buffer={duration:30.6};
  audio.samples.set('lord-cues',Promise.resolve(buffer));
  audio.lord.mix.start=(sample,clip,level)=>{
    assert.equal(sample,buffer);
    assert.ok(level>0&&level<.6);
    heard.push([clip.offset,clip.end]);
  };
  audio.beginFloor(null,finale);
  await audio.samples.get('lord-cues');
  for(const name of ['appear','shatter','awaken','release'])audio.playEvent(cue(name));
  for(const form of [1,2])for(const move of ['hands','debt','prison','eclipse']){
    audio.playEvent(cue('tell',form,move));
    audio.playEvent(cue('strike',form,move));
    audio.playEvent(cue('strike',form,move)); // coincident floor marks
  }
  audio.playEvent({type:'reclaim'});
  audio.playEvent(cue('erase',2));
  assert.equal(heard.length,22);
  assert.deepEqual(heard.at(-1),[27,30.6]);
  let cursor=0;
  for(const [start,end] of heard){
    assert.equal(start,cursor);assert.ok(end>start);cursor=end;
  }
  assert.equal(cursor,buffer.duration);
});

test('a late download cannot replay a wind-up or bleed across a retry, pause or mute',async()=>{
  const audio=new CompanyAudio(true),heard=[],stops=[];
  audio.context={state:'running',currentTime:2};
  audio.tone=pitch=>heard.push(pitch);
  let finish;
  const loading=new Promise(resolve=>{finish=resolve;});
  audio.samples.set('lord-cues',loading);
  const hit=cue('tell',1,'hands');
  audio.beginFloor(null,finale);
  audio.playEvent(hit);
  assert.deepEqual(heard,[880]);
  audio.setEnabled(false);
  finish({duration:30.6});
  await loading;
  audio.playEvent(hit);
  assert.deepEqual(heard,[880]);
  audio.setEnabled(true);
  audio.lord.mix.start=()=>audio.lord.mix.voices.add({
    gain:{gain:{cancelScheduledValues(){},setTargetAtTime(){}}},
    source:{stop:time=>stops.push(time)}
  });
  for(const interrupt of [
    ()=>audio.setMusicPlaying(false),
    ()=>audio.setEnabled(false),
    ()=>audio.beginFloor(null,finale),
    ()=>audio.beginFloor(null)
  ]){
    audio.setEnabled(true);audio.setMusicPlaying(true);audio.playEvent(hit);
    assert.equal(audio.lord.mix.voices.size,1);
    interrupt();
    assert.equal(audio.lord.mix.voices.size,0);
  }
  audio.playEvent(hit);
  assert.equal(audio.lord.mix.voices.size,0);
  assert.deepEqual(stops,[2.025,2.025,2.025,2.025]);
});
