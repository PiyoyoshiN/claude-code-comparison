import {HZ} from '../content/math.mjs';

export const MEMORY_TICKS=4*HZ;
const stride=4;
// Player poses already live on the tape. Only the scene around them is sampled.
export function captureMoment(b){
  if(!b.room.returnOnDeath)return;
  const tick=b.tape.length-1;
  if(tick%stride && b.player.hp>0)return;
  const enemies=b.enemies.filter(e=>e.alive&&e.mode!=='portal').map(e=>({...e}));
  const bolts=b.bolts.filter(p=>!p.dead).map(p=>({x:p.x,y:p.y,angle:p.angle,size:p.size}));
  const echoes=[];
  for(const g of b.echoes){
    const pose=g.stolen?g.shade:g.pose;
    if(!g.erased&&pose)echoes.push({...pose,stolen:!!g.stolen});
  }
  b.moments.push({tick,enemies,bolts,echoes});
  while(b.moments.length>1 && b.moments[1].tick<=tick-MEMORY_TICKS)b.moments.shift();
}
