import {CombatSounds} from '../combat-sound.mjs';

// One stereo recording. Four 2.5 s transitions, then pairs of 1 s wind-ups
// and impacts for each form, a dash answer and its reversal into silence.
const transitions=['appear','shatter','awaken','release'];
const moves=['hands','debt','prison','eclipse'];
function region({type,cue,form,move}){
  if(type==='reclaim')return {offset:26,end:27,level:.38};
  if(cue==='erase')return {offset:27,end:30.6,level:.55};
  const i=transitions.indexOf(cue);
  if(i>=0)return {offset:i*2.5,end:(i+1)*2.5,level:.53};
  const m=moves.indexOf(move);
  if(m<0||![1,2].includes(form)||!['tell','strike'].includes(cue))return null;
  const offset=10+(form-1)*8+m*2+Number(cue==='strike');
  return {offset,end:offset+1,level:cue==='tell'?.46:.37};
}

export class LordSounds {
  constructor(audio){
    this.audio=audio;
    // Pause the boss's sounds without cutting off a companion answering a death.
    this.mix=new CombatSounds(audio);
  }
  enter(room){
    this.stop();
    this.active=room?.guardian&&room.tower==='heart';
    this.prepare();
  }
  prepare(){
    const a=this.audio;
    if(!this.active||!a.enabled||!a.context||this.buffer)return;
    a.prepare(['lord-cues']);
    a.samples.get('lord-cues').then(buffer=>{
      if(buffer?.duration>=30.55)this.buffer=buffer;
      else a.samples.delete('lord-cues');
    });
  }
  stop(){
    this.mix.stop();
  }
  play(event){
    const a=this.audio;
    if(!this.active||!a.enabled||a.context?.state!=='running')return;
    const clip=region(event);
    if(!clip)return;
    // Multiple marks can break on the same beat. Keep later beats audible.
    const now=performance.now();
    if(now<(this.mix.nextPlay.get(clip.offset)??0))return;
    this.mix.nextPlay.set(clip.offset,now+95);
    if(this.buffer){
      this.mix.start(this.buffer,clip,clip.level);
      return;
    }
    // Give the signal on its frame even on a slow connection. Never replay
    // an old tell when the recording finally decodes.
    const pitch=event.type==='reclaim'?1175:event.cue==='strike'?164:
      event.cue==='tell'?[880,587,294,196][moves.indexOf(event.move)]:392;
    a.tone(pitch,event.cue==='strike'?55:pitch,.23,'triangle',.13);
  }
}
