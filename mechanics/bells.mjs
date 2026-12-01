import {Chord,bellPhrases,pendulumAt,NOTE_TICKS} from '../score.mjs';
import {FRAME,W,dist,angleTo} from '../content/math.mjs';
export const bells={
  setup(b){
    b.chord=new Chord(b.plan.bells,NOTE_TICKS+b.stats.window);b.pendulum=b.room.pendulum?pendulumAt(0):null;b.trace=null;
    for(const g of b.echoes){if(!b.phraseCache.has(g.tape))b.phraseCache.set(g.tape,bellPhrases(g.tape,b.plan.bells,FRAME.swing));g.phrases=b.phraseCache.get(g.tape);}
    b.cues=b.echoes.flatMap(g=>g.phrases).sort((a,z)=>a.start-z.start);b.recordedBells=[...new Set(b.cues.map(p=>p.bell))].sort();b.performers=b.echoes.filter(g=>g.phrases.length).length;b.lastNoteEnd=b.cues.reduce((n,p)=>Math.max(n,p.end),-1);b.nextCue=0;
  },
  onAct(b,pose,echo,performer){if(!(pose.flags&FRAME.swing))return;const bell=b.chord.ring(pose,performer,b.age);if(bell){b.effect('note',bell.x,bell.y,23,{echo});b.event('note',{index:bell.i,pan:(bell.x-W/2)/(W/2)});}},
  onTick(b){
    while(b.nextCue<b.cues.length && b.cues[b.nextCue].start<=b.age)b.nextCue++;
    if(b.chord.resolve(b.age)) {
      b.shake=3;
      for(const bell of b.plan.bells)b.effect('resonance',bell.x,bell.y,38,{radius:95,echo:true});
      b.event('chord');
    }
    if(b.pendulum) {
      b.pendulum=pendulumAt(b.age);
      if(dist(b.player,b.pendulum)<12)b.hurt(1);
    }
    const trace=b.trace;
    if(!trace || trace.index<0)return;
    if(trace.index>=trace.frames.length){b.trace=null;return;}
    const pose=trace.pose=trace.frames[trace.index++];
    const slash=pose.flags&FRAME.swing;
    if(slash)b.effect('enemySlash',pose.x,pose.y-5,11,{angle:pose.angle});
    if(dist(b.player,pose)<10 || (slash && dist(b.player,pose)<27 && Math.cos(angleTo(pose,b.player)-pose.angle)>0))b.hurt(1);
  },
  isCleared(b){return b.chord.solved;}
};
