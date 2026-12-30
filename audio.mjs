import {album} from './content/soundtrack.mjs';
import {CombatSounds} from './combat-sound.mjs';
const soundtrack = {
  battle: {path:'./assets/afterbell-battle.mp3', start:8.24, loopStart:21.75, loopEnd:43.286, gain:.34},
  // Original GPT title demo (夜明け前の返り鐘), adopted by the player.
  menu: {path:'./assets/score-menu.mp3',start:0,loopStart:.80,overlap:.80,trim:1.0,gain:.40},
};
for(const song of album)soundtrack[song.cue]={path:'./assets/'+(song.file??'score-'+song.cue)+'.mp3',start:0,loopStart:0,gain:song.cue==='post' ? .22 : .29};
// Open on the first full-orchestra downbeat and loop before the coda.
Object.assign(soundtrack.eclipse,{start:15.35,loopStart:15.35,loopEnd:178.114});

// These full-length recordings trail off before their encoded ends. Overlap
// their tails with the intro on repeat, leaving the first play and MP3s intact.
// Seconds of intro mixed into the tail, seconds of quiet padding to skip.
const joins={
  boss:[.44,1.05], warden:[.36,.06], observer:[.48,0], priestess:[.84,.58],
  forge:[.60,.58], sky:[.66,1.14], tide:[.56,.52], heart:[.55,.40],
  lord:[.70,1.05], post:[.50,.58]
};
for(const [cue,[overlap,trim]] of Object.entries(joins)){
  Object.assign(soundtrack[cue],{loopStart:overlap,overlap,trim});
}

export function prepareLoop(buffer,track) {
  const rate = buffer.sampleRate;
  const last = Math.min(buffer.length, Math.round((track.loopEnd ?? buffer.duration) * rate));
  const trim = Math.round((track.trim ?? 0) * rate);
  const end = trim < last ? last - trim : last;
  const requestedStart = Math.max(0, Math.round((track.loopStart ?? 0) * rate));
  const start = requestedStart < end ? requestedStart : 0;
  const samples = Math.min(Math.round(rate * (track.overlap??.04)), start, end - start);
  // Blend into the samples leading up to the next downbeat to avoid a click at the loop boundary.
  if (samples > 1) {
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const audio = buffer.getChannelData(channel);
      for (let i = 0; i < samples; i++) {
        const index = end - samples + i;
        const intro = audio[start - samples + i];
        const phase = Math.PI * i / (samples - 1);
        if(track.overlap){
          // Keep the attack at full strength after the first 12 ms.
          const fadeIn=Math.min(1,i/(rate*.012));
          audio[index]=audio[index]*Math.cos(phase/2)+intro*fadeIn;
        }else{
          audio[index]+=(intro-audio[index])*(1-Math.cos(phase))/2;
        }
      }
    }
  }
  return {buffer, loopStart:start / rate, loopEnd:end / rate};
}

export class BelfryAudio {
  constructor(enabled=true, tracks=soundtrack) {
    this.enabled=enabled; this.context=null; this.master=null; this.gate=0;
    this.levels={effects:100,music:100};
    this.tracks=tracks;
    this.combat=new CombatSounds(this);
    this.musicBuffers=new Map();
    this.track=null;
    this.musicVoice=null;
    this.musicOffset=0;
    this.floorOffset=0;
    this.musicWanted=false;
  }
  setLevel(channel,value) {
    if(!Object.hasOwn(this.levels,channel)||!Number.isFinite(value))return;
    const percent=Math.max(0,Math.min(100,Math.round(value)));
    this.levels[channel]=percent;
    this.buses?.[channel].gain.setTargetAtTime(percent/100,this.context.currentTime,.012);
  }
  wake() {
    if (!this.enabled) return;
    try {
      if (!this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        this.context=new Audio();
        this.master=this.context.createGain(); this.master.gain.value=.55;
        this.master.connect(this.context.destination);
        this.buses={};
        for(const [key,value] of Object.entries(this.levels)){
          const node=this.context.createGain();
          node.gain.value=value/100;
          node.connect(this.master);this.buses[key]=node;
        }
      }
      if (this.context.state==='suspended') this.context.resume().catch(()=>{});
      this.playMusic();
    } catch { /* A browser can disable audio while allowing play. */ }
  }
  setEnabled(value) {
    this.enabled=value;
    if(this.master) this.master.gain.setTargetAtTime(value?.55:0,this.context.currentTime,.012);
    if(value){this.wake();this.combat.prepareField();}
    else {this.combat.stop();this.pauseMusic();}
  }
  beginFloor(cue,room=null) {
    this.combat.enter(room);
    const track = this.tracks[cue] ?? null;
    if (this.track !== track) {
      this.pauseMusic();
      this.track=track;
      this.musicOffset=track?.start ?? 0;
    }
    if (track && this.musicBuffers.get(track.path) === false) this.musicBuffers.delete(track.path);
    this.floorOffset=this.musicOffset;
    this.setMusicPlaying(!!track);
  }
  rewindMusic() {
    this.pauseMusic();
    this.musicOffset=this.floorOffset;
    this.setMusicPlaying(!!this.track);
  }
  setMusicPlaying(playing) {
    this.musicWanted=playing;
    if (playing) this.playMusic();
    else this.pauseMusic();
  }
  playMusic() {
    const { track, context, musicBuffers } = this;
    if (!this.enabled || !this.musicWanted || !track || !context || this.musicVoice) return;
    this.prepareMusic(track);
    const regions=musicBuffers.get(track.path);
    if(!regions)return;
    const decoded=regions.get(track);
    if (!decoded) return;
    const source=context.createBufferSource(), gain=context.createGain();
    source.buffer=decoded.buffer;
    source.loop=true;
    source.loopStart=decoded.loopStart;
    source.loopEnd=decoded.loopEnd;
    const now=context.currentTime;
    const offset=this.musicOffset<decoded.loopEnd ? this.musicOffset : source.loopStart;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(track.gain ?? .32,now+.18);
    source.connect(gain);
    gain.connect(this.buses.music);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(now,offset);
    this.musicVoice={source,gain,now,offset};
  }
  prepareMusic(track) {
    const {context,musicBuffers}=this;
    if(!this.enabled||!track||!context)return;
    if (!musicBuffers.has(track.path)) {
      musicBuffers.set(track.path,null);
      const load=async url=>{
        const response=await fetch(url);
        if(!response.ok)throw Error('Soundtrack unavailable');
        return context.decodeAudioData(await response.arrayBuffer());
      };
      load(new URL(track.path,import.meta.url))
        .then(buffer => {
          // Cues share one decoded recording; their loop seams occupy different samples.
          const regions=new Map();
          for(const cue of Object.values(this.tracks)) {
            if(cue.path===track.path)regions.set(cue,prepareLoop(buffer,cue));
          }
          musicBuffers.set(track.path,regions);
          if(musicBuffers.size>4)for(const path of musicBuffers.keys()){if(path!==this.track?.path&&path!==track.path&&musicBuffers.get(path)){musicBuffers.delete(path);break;}}
          this.playMusic();
        })
        .catch(() => {
          // Retry on the next visit without bleeding music into the effects channel.
          musicBuffers.set(track.path,false);
        });
    }
  }
  pauseMusic() {
    if (!this.musicVoice) return;
    const {source,gain,now,offset}=this.musicVoice;
    const time=this.context.currentTime;
    const position=offset+time-now;
    this.musicOffset=position < source.loopEnd ? position
      : source.loopStart+(position-source.loopStart)%(source.loopEnd-source.loopStart);
    gain.gain.cancelScheduledValues(time);
    gain.gain.setTargetAtTime(0,time,.012);
    source.stop(time+.05);
    this.musicVoice=null;
  }
  tone(f,hz,seconds,wave='sine',volume=.1,delay=0,pan=0) {
    if(!this.enabled || this.context?.state!=='running')return;
    const a=this.context,when=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();
    o.type=wave;o.frequency.setValueAtTime(f,when);o.frequency.exponentialRampToValueAtTime(Math.max(20,hz),when+seconds);
    g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(volume,when+.007);
    g.gain.exponentialRampToValueAtTime(.0001,when+seconds);
    const stereo=pan && a.createStereoPanner ? a.createStereoPanner() : null;
    o.connect(g);
    if(stereo){stereo.pan.value=pan;g.connect(stereo);stereo.connect(this.buses.effects);}else g.connect(this.buses.effects);
    o.start(when);o.stop(when+seconds+.01);
    o.onended=()=>{o.disconnect();g.disconnect();stereo?.disconnect();};
  }
  bellNote(index,pan) {
    const pitch=[293.66,440,698.46][index];
    this.tone(pitch,pitch*.999,.68,'sine',.21,0,pan);
    this.tone(pitch*2.01,pitch*2,.32,'sine',.078,0,pan);
    this.tone(pitch*3.02,pitch*3,.12,'triangle',.022,0,pan);
  }
  playEvent(event){
    const {type,echo}=event;
    let clip=type;
    if(type==='hit')clip=echo?'echo-hit':event.heavy?'heavy-hit':'hit';
    if(type==='kill'&&event.major)clip='guardian-fall';
    if(type==='enemyShot')clip='projectile';
    this.play(type,echo,clip);
  }
  play(type,echo=false,clip=type) {
    if(!this.enabled)return;
    if(this.combat.play(clip==='pick'?'relic':clip,echo&&clip!=='echo-hit'&&clip!=='guardian-fall'))return;
    switch(type){
      case 'guard': case 'ward-hit':
        if(this.combat.room)this.tone(1280,740,.13,'triangle',.10);
        break;
      case 'ally-down':
        if(this.combat.room){this.tone(587,587,.38,'sine',.14);this.tone(392,392,.52,'sine',.14,.14);}
        break;
      case 'swing': this.tone(310,74,.085,'sawtooth',.045);break;
      case 'heavy': this.tone(390,59,.14,'sawtooth',.06);this.tone(690,236,.13,'triangle',.06);break;
      case 'dash': this.tone(110,510,.14,'triangle',.09);break;
      case 'crosscut':
        this.tone(330,660,.12,'triangle',.11,0,-.33);
        this.tone(495,990,.12,'triangle',.11,.025,.33);
        this.tone(990,987,.45,'sine',.11,.045);
        break;
      case 'hit': case 'kill': {
        const t=this.context?.currentTime||0;
        if(t<this.gate)return;this.gate=t+.035;
        if(echo){this.tone(733,498,.18,'sine',.12);this.tone(1100,934,.15,'sine',.035);}
        else {this.tone(type==='kill'?164:320,55,.09,'square',.055);if(type==='kill')this.tone(550,370,.19,'triangle',.07);}
        break;
      }
      case 'hurt': this.tone(170,43,.21,'sawtooth',.13);this.tone(75,37,.28,'sine',.13);break;
      case 'enemyShot': this.tone(410,190,.16,'triangle',.045);break;
      case 'chord': [293.66,440,698.46,880].forEach((n,i)=>this.tone(n,n*.999,1.05,'sine',.13,i*.075));break;
      case 'rewind': [880,660,523,392,262,147].forEach((n,i)=>this.tone(n,n*.69,.24,'triangle',.11,i*.083));break;
      case 'joined': this.tone(294,294,.6,'sine',.14);this.tone(587,587,.7,'sine',.06,.07);break;
      case 'bell': case 'heal': case 'pick': case 'win':
        (type==='win'?[293.66,369.99,440,587.33,739.99]:[293.66,440,587.33]).forEach((n,i)=>this.tone(n,n*.998,type==='win'?1.3:.7,'sine',.13/(1+i*.13),i*.083));break;
      case 'ui': this.tone(554,440,.085,'triangle',.055);break;
    }
  }
}
