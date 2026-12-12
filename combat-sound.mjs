// Clip gains are set against the loudest 60 ms of each recording. Keep space
// for the music, guardian tells and the player's damage cue during group hits.
const clips={
  swing:{gain:.105,gap:75,end:.23},
  heavy:{gain:.115,gap:90,offset:.038,end:.33},
  'attack-ward':{gain:.85,gap:90,end:.36},
  'attack-chime':{gain:.20,gap:95,end:.39},
  'attack-weaver':{gain:.16,gap:80,end:.32},
  'attack-smith':{gain:.135,gap:95,end:.36},
  'attack-archer':{gain:.72,gap:75,end:.27},
  'attack-tide':{gain:.115,gap:80,end:.35},
  'attack-conductor':{gain:1.33,gap:85,end:.39},
  dash:{gain:.14,gap:100,end:.34},
  hit:{gain:.41,gap:62,end:.29},
  'hit-alt':{gain:.53,gap:62,end:.31},
  'heavy-hit':{gain:.24,gap:85,end:.45},
  'echo-hit':{gain:1.38,gap:115,end:.39},
  guard:{gain:.28,gap:105},
  'ward-hit':{gain:.92,gap:110},
  hurt:{gain:.56,gap:130,alert:true},
  kill:{gain:.34,gap:95},
  'guardian-fall':{gain:.42,gap:600,alert:true,end:.68},
  crosscut:{gain:.39,gap:180},
  projectile:{gain:.32,gap:130},
  relic:{gain:.53,gap:130},
  'ally-down':{gain:.82,gap:270,alert:true},
  'ally-return':{gain:.55,gap:270,alert:true,offset:.10},
  blade:{gain:.48,gap:145},
  ward:{gain:.36,gap:145},
  chime:{gain:.34,gap:160},
  weaver:{gain:.74,gap:160},
  'phase-tower':{gain:.56,gap:700,alert:true},
  'phase-forge':{gain:.43,gap:700,alert:true},
  'phase-sky':{gain:.57,gap:700,alert:true},
  'phase-tide':{gain:.39,gap:700,alert:true}
};
const regular=['swing','heavy','dash','hit','hit-alt','heavy-hit','echo-hit','guard','hurt','kill','crosscut','projectile','relic'];

export class CombatSounds {
  constructor(audio){
    this.audio=audio;
    this.buffers=new Map();
    this.loading=new Map();
    this.nextPlay=new Map();
    this.voices=new Set();
    this.room=null;
    this.generation=0;
  }
  enter(room){
    this.stop();
    this.room=room&&!room.rest&&!(room.guardian&&room.tower==='heart')?room:null;
    this.alternate=false;
    this.prepareField();
  }
  prepareField(){
    if(!this.room)return;
    if(this.room.guardian)this.prepare(['guardian-fall']);
    this.prepare(regular);
  }
  prepare(names){
    if(!this.room||!this.audio.enabled||!this.audio.context)return;
    for(const name of names)if(Object.hasOwn(clips,name))this.load(name);
  }
  load(name){
    if(this.buffers.has(name))return this.buffers.get(name);
    if(this.loading.has(name))return this.loading.get(name);
    const url=new URL('./assets/sfx/'+name+'.mp3',import.meta.url);
    const request=fetch(url).then(response=>{
      if(!response.ok)throw Error('Missing sound '+name);
      return response.arrayBuffer();
    }).then(data=>this.audio.context.decodeAudioData(data)).then(buffer=>{
      this.buffers.set(name,buffer);
      return buffer;
    }).catch(()=>null).finally(()=>this.loading.delete(name));
    this.loading.set(name,request);
    return request;
  }
  async preview(name){
    if(!Object.hasOwn(clips,name)||!this.audio.enabled)return false;
    this.stop();
    const generation=this.generation;
    this.audio.wake();
    const context=this.audio.context;
    if(!context)return false;
    if(context.state==='suspended')await context.resume();
    const buffer=await this.load(name);
    if(!buffer||generation!==this.generation||context.state!=='running')return false;
    this.start(buffer,clips[name],clips[name].gain);
    return true;
  }
  stop(){
    for(const {source,gain} of this.voices){
      const now=this.audio.context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0,now,.006);
      source.stop(now+.025);
    }
    this.voices.clear();
    this.nextPlay.clear();
    this.quietUntil=0;
    this.generation++;
  }
  // Only a phase start can precede loading on the first debug frame. Never
  // play a delayed swing or hit, or carry a pending cue into a new attempt.
  phase(){
    if(!this.room?.guardian)return false;
    const name='phase-'+this.room.tower;
    if(this.play(name))return true;
    const request=this.loading.get(name);
    if(!request)return false;
    const generation=this.generation,started=performance.now();
    request.then(()=>{
      if(this.generation!==generation||performance.now()-started>650)return;
      if(!this.play(name))this.audio.play('bell');
    });
    return true;
  }
  duck(ms){
    this.quietUntil=Math.max(this.quietUntil,performance.now()+ms);
  }
  play(name,echo=false,accent=false){
    const {enabled,context}=this.audio;
    if(!this.room||!enabled||context?.state!=='running'||!Object.hasOwn(clips,name))return false;
    const now=performance.now();
    const gate=echo?'echo:'+name:name;
    if(now<(this.nextPlay.get(gate)??0))return true;
    const variant=name==='hit'&&this.alternate&&this.buffers.has('hit-alt')?'hit-alt':name;
    const buffer=this.buffers.get(variant);
    if(!buffer)return false;
    const clip=clips[variant];
    this.nextPlay.set(gate,now+clip.gap);
    if(!clip.alert&&this.voices.size>=6)return true;
    if(name==='hit')this.alternate=!this.alternate;
    if(clip.alert)this.duck(270);
    const level=clip.gain*(echo ? .58 : 1)*(now<this.quietUntil&&!clip.alert ? .52 : 1);
    this.start(buffer,clip,accent?level*1.16:level,accent?.91:1);
    return true;
  }
  start(buffer,clip,level,rate=1){
    const {context,master}=this.audio;
    const source=context.createBufferSource(),gain=context.createGain();
    const at=context.currentTime,offset=clip.offset??0;
    const duration=(Math.min(clip.end??buffer.duration,buffer.duration)-offset)/rate;
    source.buffer=buffer;
    source.playbackRate.value=rate;
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(level,at+.001);
    gain.gain.setValueAtTime(level,at+duration-.035);
    gain.gain.linearRampToValueAtTime(0,at+duration);
    source.connect(gain);gain.connect(master);
    const voice={source,gain};
    this.voices.add(voice);
    source.onended=()=>{this.voices.delete(voice);source.disconnect();gain.disconnect();};
    source.start(at,offset,duration*rate);
  }
}
