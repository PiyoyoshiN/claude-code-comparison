// Six eighths to a bar. The answering bell enters when a past life is present.
const chords = [[50,53,57],[46,50,53],[53,57,60],[48,52,55],
  [50,53,57],[43,46,50],[45,50,52],[45,49,52]];
const melody = [
  [74,0,69,72,0,69],[70,0,65,69,67,0],[72,0,69,77,0,76],[72,67,0,64,0,67],
  [74,0,77,81,0,77],[79,0,74,70,0,74],[76,0,74,69,0,71],[73,0,69,76,0,0]
];
const frequency = midi => 440 * 2 ** ((midi-69)/12);

export class BelfryAudio {
  constructor(enabled=true) {
    this.enabled=enabled; this.context=null; this.master=null; this.gate=0;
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
    } catch { /* A browser can disable audio while allowing play. */ }
  }
  setEnabled(value) {
    this.enabled=value;
    if(this.master) this.master.gain.setTargetAtTime(value?.55:0,this.context.currentTime,.012);
    if(value)this.wake();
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
  play(type,echo=false) {
    if(!this.enabled)return;
    switch(type){
      case 'swing': this.tone(310,74,.085,'sawtooth',.045);break;
      case 'heavy': this.tone(390,59,.14,'sawtooth',.06);this.tone(690,236,.13,'triangle',.06);break;
      case 'dash': this.tone(110,510,.14,'triangle',.09);break;
      case 'hit': case 'kill': {
        const t=this.context?.currentTime||0;
        if(t<this.gate)return;this.gate=t+.035;
        if(echo){this.tone(733,498,.18,'sine',.12);this.tone(1100,934,.15,'sine',.035);}
        else {this.tone(type==='kill'?164:320,55,.09,'square',.055);if(type==='kill')this.tone(550,370,.19,'triangle',.07);}
        break;
      }
      case 'hurt': this.tone(170,43,.21,'sawtooth',.13);this.tone(75,37,.28,'sine',.13);break;
      case 'enemyShot': this.tone(410,190,.16,'triangle',.045);break;
      case 'rewind': [880,660,523,392,262,147].forEach((n,i)=>this.tone(n,n*.69,.24,'triangle',.11,i*.083));break;
      case 'joined': this.tone(294,294,.6,'sine',.14);this.tone(587,587,.7,'sine',.06,.07);break;
      case 'bell': case 'heal': case 'pick': case 'win':
        (type==='win'?[293.66,369.99,440,587.33,739.99]:[293.66,440,587.33]).forEach((n,i)=>this.tone(n,n*.998,type==='win'?1.3:.7,'sine',.13/(1+i*.13),i*.083));break;
      case 'ui': this.tone(554,440,.085,'triangle',.055);break;
    }
  }
  beat(tick,floor,echoCount) {
    const stride=floor===4?11:14;
    if(!this.enabled || tick%stride)return;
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
