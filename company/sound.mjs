import {BelfryAudio} from '../audio.mjs';
import {GUARDIAN_JOBS} from './roles.mjs';
import {LordSounds} from './lord-sound.mjs';

const rewards=new Set(['title','complete','unlock']);
const cues=new Set([...rewards,'answer','footsteps','lord-cues',...GUARDIAN_JOBS.flatMap(job=>[job.role,'tell-'+job.tower])]);
export class CompanyAudio extends BelfryAudio {
  constructor(enabled){
    super(enabled);
    this.samples=new Map();
    this.lastPlayed=new Map();
    this.lord=new LordSounds(this);
  }
  beginFloor(cue,room=null){
    super.beginFloor(cue,room);
    this.lord.enter(room);
  }
  setEnabled(value){
    super.setEnabled(value);
    if(value)this.lord.prepare();
    else this.lord.stop();
  }
  setMusicPlaying(value){
    super.setMusicPlaying(value);
    if(!value)this.lord.stop();
  }
  playEvent(event){
    const {type,role}=event;
    if(type==='lord'||type==='reclaim')return this.lord.play(event);
    if(role&&role!=='blade'&&(type==='swing'||type==='heavy')&&
      this.combat.play('attack-'+role,false,type==='heavy'))return;
    super.playEvent(event);
  }
  prepare(names){
    if(!this.enabled||!this.context)return;
    this.combat.prepare(names);
    for(const name of names){
      if(!cues.has(name)||this.samples.has(name))continue;
      const url=new URL('../assets/company/'+name+(rewards.has(name)?'.wav':'.mp3'),import.meta.url);
      const request=fetch(url).then(async response=>{
        if(!response.ok)throw Error('Missing '+name);
        return this.context.decodeAudioData(await response.arrayBuffer());
      }).catch(()=>null);
      this.samples.set(name,request);
    }
  }
  cue(name,fallback,echo=false,delay=0){
    if(!this.enabled||!this.context)return;
    if(this.combat.play(name,echo))return;
    if(name.startsWith('tell-'))this.combat.duck(370);
    if(!cues.has(name)){this.play(fallback,echo);return;}
    this.prepare([name]);
    const now=performance.now(),previous=this.lastPlayed.get(name)??-Infinity;
    if(now-previous<135)return;
    this.lastPlayed.set(name,now);
    const generation=this.combat.generation;
    this.samples.get(name).then(buffer=>{
      if(this.combat.generation!==generation)return;
      if(!this.enabled||this.context.state!=='running'||this.lastPlayed.get(name)!==now||performance.now()-now>650)return;
      if(!buffer){this.play(fallback,echo);return;}
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=buffer;gain.gain.value=name.startsWith('tell-')?.44:echo?.39:.58;
      source.connect(gain);gain.connect(this.master);
      source.onended=()=>{source.disconnect();gain.disconnect();};
      source.start(this.context.currentTime+delay);
    });
  }
}
