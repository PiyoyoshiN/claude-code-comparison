import {mechanism,near,stationPoint,solved} from './common.mjs';
import {FRAME} from '../content/math.mjs';
export const reflect=mechanism(b=>{
  const y=112+(b.room.variation||0)*14;
  b.light={label:'反射',source:stationPoint(b,40,y),mirror:stationPoint(b,204,y),crystal:stationPoint(b,294,63),hits:0,flash:0,done:false};
},(b,p,echo)=>{
  const s=b.light;
  if(s.done||!echo||!(p.flags&FRAME.swing)||!near(p,s.mirror,17)||b.age%80>=52+b.stats.window)return;
  s.hits++;s.flash=15;b.event('note',{index:1,pan:.25});
  if(s.hits>=(b.run.relics.silver?1:2))solved(b,s);
},b=>{if(b.light.flash)b.light.flash--;},b=>b.light.done);
