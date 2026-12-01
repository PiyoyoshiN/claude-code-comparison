import {mechanism,stationPoint,near,solved} from './common.mjs';
import {FRAME} from '../content/math.mjs';
export const water=mechanism(b=>{
  b.water={zones:[{...stationPoint(b,140,159),r:35,rate:.5},{...stationPoint(b,302,158),r:35,rate:2}],tide:b.room.guardian||b.room.direction===2};
});
export function playbackRate(b,p) {
  if(!b.water||!p)return 1;
  const zone=b.water.zones.find(z=>near(z,p,z.r));
  if(!zone)return 1;
  return b.water.tide&&Math.floor(b.age/220)%2?1/zone.rate:zone.rate;
}
export const sync=mechanism(b=>{
  b.sync={label:'同時打ち',nodes:[stationPoint(b,141,159),stationPoint(b,303,158)],notes:new Map(),done:false};
},(b,p,echo,id)=>{const s=b.sync;if(s.done||!(p.flags&FRAME.swing))return;
  const i=s.nodes.findIndex(n=>near(n,p));if(i>=0)s.notes.set(id,{i,t:b.age});
},b=>{const s=b.sync;if(new Set([...s.notes.values()].filter(n=>b.age-n.t<16+b.stats.window).map(n=>n.i)).size===2)solved(b,s);},b=>b.sync.done);
