import {album} from './content/soundtrack.mjs';
import {CombatSounds} from './combat-sound.mjs';
// Six eighths to a bar. The answering bell enters when a past life is present.
const chords = [[50,53,57],[46,50,53],[53,57,60],[48,52,55],
  [50,53,57],[43,46,50],[45,50,52],[45,49,52]];
const melody = [
  [74,0,69,72,0,69],[70,0,65,69,67,0],[72,0,69,77,0,76],[72,67,0,64,0,67],
  [74,0,77,81,0,77],[79,0,74,70,0,74],[76,0,74,69,0,71],[73,0,69,76,0,0]
];
const frequency = midi => 440 * 2 ** ((midi-69)/12);

const soundtrack = {
  battle: {path:'./assets/afterbell-battle.mp3', start:8.24, loopStart:21.75, loopEnd:43.286, gain:.34},
  boss: {path:'./assets/afterbell-boss.mp3', start:8.46, loopStart:8.46, loopEnd:42.442, gain:.29},
  hall: {path:'./assets/afterbell-battle.mp3', start:43.29, loopStart:59.414, loopEnd:80.805, gain:.17},
  mirror: {path:'./assets/afterbell-boss.mp3', start:48.81, loopStart:50.934, loopEnd:84.915, gain:.24}
};
for(const song of album)soundtrack[song.cue]={path:'./assets/score-'+song.cue+'.mp3',start:0,loopStart:0,gain:song.cue==='post' ? .22 : .29};

function prepareLoop(buffer, track) {
  const rate = buffer.sampleRate;
  const end = Math.min(buffer.length, Math.round((track.loopEnd ?? buffer.duration) * rate));
  const requestedStart = Math.max(0, Math.round((track.loopStart ?? 0) * rate));
  const start = requestedStart < end ? requestedStart : 0;
  const samples = Math.min(Math.round(rate * .04), start, end - start);
  // Blend into the samples leading up to the next downbeat to avoid a click at the loop boundary.
  if (samples > 1) {
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const audio = buffer.getChannelData(channel);
      for (let i = 0; i < samples; i++) {
        const weight = (1 - Math.cos(Math.PI * i / (samples - 1))) / 2;
        const index = end - samples + i;
        audio[index] += (audio[start - samples + i] - audio[index]) * weight;
      }
    }
  }
  return {buffer, loopStart:start / rate, loopEnd:end / rate};
}

export class BelfryAudio {
  constructor(enabled=true, tracks=soundtrack) {
    this.enabled=enabled; this.context=null; this.master=null; this.gate=0;
    this.tracks=tracks;
    this.combat=new CombatSounds(this);
    this.musicBuffers=new Map();
    this.track=null;
    this.musicVoice=null;
    this.musicOffset=0;
    this.floorOffset=0;
    this.musicWanted=false;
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
          // Keep the procedural score playing and retry when the player enters another floor.
          musicBuffers.set(track.path,false);
        });
      return;
    }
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
    gain.connect(this.master);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(now,offset);
    this.musicVoice={source,gain,now,offset};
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
    if(stereo){stereo.pan.value=pan;g.connect(stereo);stereo.connect(this.master);}else g.connect(this.master);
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
      case 'mirrorCast': this.tone(587,293.66,.43,'triangle',.095);break;
      case 'chord': [293.66,440,698.46,880].forEach((n,i)=>this.tone(n,n*.999,1.05,'sine',.13,i*.075));break;
      case 'rewind': [880,660,523,392,262,147].forEach((n,i)=>this.tone(n,n*.69,.24,'triangle',.11,i*.083));break;
      case 'joined': this.tone(294,294,.6,'sine',.14);this.tone(587,587,.7,'sine',.06,.07);break;
      case 'bell': case 'heal': case 'pick': case 'win':
        (type==='win'?[293.66,369.99,440,587.33,739.99]:[293.66,440,587.33]).forEach((n,i)=>this.tone(n,n*.998,type==='win'?1.3:.7,'sine',.13/(1+i*.13),i*.083));break;
      case 'ui': this.tone(554,440,.085,'triangle',.055);break;
    }
  }
  beat(tick,floor,echoCount) {
    if(this.track===this.tracks.hall){
      if(this.enabled&&!this.musicVoice && tick%100===0)this.tone(146.83,146.83,.8,'sine',.04);
      return;
    }
    const stride=floor===4?11:14;
    if(!this.enabled || this.musicVoice || tick%stride)return;
    const step=Math.floor(tick/stride), beat=step%6, bar=Math.floor(step/6)%chords.length;
    const chord=chords[bar], note=melody[bar][beat];
    if(beat===0 || beat===3) {
      const bass=frequency(chord[beat===0?0:2]-12);
      this.tone(bass,bass,.7,'triangle',beat===0?.065:.043);
      if(floor>=2)this.tone(beat===0?114:86,43,.12,'sine',.065);
    }
    if(note){
      const bell=frequency(note);this.tone(bell,bell*.998,.53,'sine',.039,0,-.20);
      this.tone(bell*2.01,bell*2,.15,'sine',.012,0,-.20);
    }
    if(echoCount && (beat===2||beat===5)){
      const reply=frequency(chord[(bar+beat)%3]+12);
      this.tone(reply,reply*.999,.67,'triangle',.030,.045,.43);
    }
    if(floor===4 && beat%3!==0)this.tone(1450,660,.036,'triangle',.026,0,.2);
  }
}
