import {W} from '../content/math.mjs';
import {companyClips} from '../content/field-sounds.mjs';
import {clipURL} from '../combat-sound.mjs';
import {BelfryAudio} from '../audio.mjs';
import {GUARDIAN_JOBS} from './roles.mjs';
import {LordSounds} from './lord-sound.mjs';

const cues=new Set([...Object.keys(companyClips),'lord-cues',...GUARDIAN_JOBS.flatMap(job=>[job.role,'tell-'+job.tower])]);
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
    const mix=this.combat,pan=Number.isFinite(event.x)?Math.max(-.68,Math.min(.68,(event.x/W-.5)*1.55)):0;
    if(type==='tideClock'){
      mix.duck(1400);
      if(!mix.field('tell-clock'))this.play('bell');
      return;
    }
    if(type==='enemyShot'&&(event.attack==='surf'||event.attack==='drop')){
      if(mix.field(event.attack==='surf'?'tide-surge':'gear-drop',{pan}))return;
    }
    if(type==='fieldSound')return mix.field(event.name,{pan,echo:event.echo,owner:event.owner});
    if(type==='kill'&&event.kind==='memory'){
      mix.stopVoices(voice=>voice.owner===event.id);
      if(mix.field('memory-fall',{pan}))return;
    }
    if(type==='kill'&&event.kind==='goldwing'&&mix.field('bird-out',{pan}))return;
    if(type==='enemyShot'&&event.kind==='observer'&&event.attack==='beam'&&mix.field('observer-ray',{pan}))return;
    if(type==='hit'&&event.critical&&mix.field('critical',{pan,echo:event.echo}))return;
    if(role&&role!=='blade'&&(type==='swing'||type==='heavy')&&
      this.combat.play('attack-'+role,false,type==='heavy'))return;
    super.playEvent(event);
  }
  prepare(names){
    if(!this.enabled||!this.context)return;
    this.combat.prepare(names);
    for(const name of names){
      if(!cues.has(name)||this.samples.has(name))continue;
      const url=Object.hasOwn(companyClips,name)?clipURL(name):new URL('../assets/company/'+name+'.mp3',import.meta.url);
      const request=fetch(url).then(async response=>{
        if(!response.ok)throw Error('Missing '+name);
        return this.context.decodeAudioData(await response.arrayBuffer());
      }).catch(()=>{this.samples.delete(name);return null;});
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
      const level=name.startsWith('tell-')?.44:echo?.39:.58;
      this.combat.start(buffer,{},level,1,{delay});
    });
  }
}
