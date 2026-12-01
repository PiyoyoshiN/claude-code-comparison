import {mechanism,near,stationPoint,actors,solved} from './common.mjs';
import {FRAME} from '../content/math.mjs';
export const hold=mechanism(b=>{
  const v=b.room.variation||0;
  b.hold={label:'保持',lever:stationPoint(b,136+v*9,153),wheel:stationPoint(b,302-v*6,105),held:false,charge:0,done:false};
},(b,p)=>{
  const h=b.hold;if(h.done||!(p.flags&FRAME.swing)||!near(p,h.wheel))return;
  if(actors(b).some(a=>near(a,h.lever,15))){h.charge++;if(h.charge>=(b.run.relics.axle?1:2))solved(b,h);}
},b=>{b.hold.held=actors(b).some(a=>near(a,b.hold.lever,15));},b=>b.hold.done);

export const axes=mechanism(b=>{
  b.axes={label:'三軸停止',nodes:[stationPoint(b,143,163),stationPoint(b,224,99),stationPoint(b,305,163)],notes:new Map(),done:false};
},(b,p,echo,id)=>{const a=b.axes;if(a.done||!(p.flags&FRAME.swing))return;
  const i=a.nodes.findIndex(n=>near(n,p));if(i>=0)a.notes.set(id,{i,t:b.age});
},b=>{const a=b.axes; if(!a.done&&new Set([...a.notes.values()].filter(n=>b.age-n.t<52+b.stats.window).map(n=>n.i)).size===3)solved(b,a);},b=>b.axes.done);
