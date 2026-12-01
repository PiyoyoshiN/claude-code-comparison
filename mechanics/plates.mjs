import {W,dist,angleTo} from '../content/math.mjs';
export const plates={
  setup(b){b.resonance={lit:[false,false],charge:0,used:false,hinted:false};},
  onAct(){},
  onTick(b){
    const r=b.resonance;
    if(r.used)return;
    let illuminated=0;
    for(let i=0;i<b.plan.plates.length;i++) {
      const plate=b.plan.plates[i];
      r.lit[i]=dist(plate,b.player)<=12 || b.echoes.some(g=>g.pose && dist(plate,g.pose)<=12);
      if(r.lit[i])illuminated++;
    }
    if(illuminated && !r.hinted) {r.hinted=true;b.event('plate');}
    r.charge=illuminated===2?r.charge+1:0;
    if(r.charge<(b.run.assist?3:7))return;
    r.used=true;b.bolts.length=0;b.shake=4;
    for(const plate of b.plan.plates)b.effect('resonance',plate.x,plate.y,44,{radius:W*.77,echo:true});
    for(const e of b.enemies) {
      if(!e.alive||e.mode==='portal')continue;
      b.strike(e,(e.major?32:10)+(b.run.relics.knell?6:0),true,angleTo(b.player,e));
      e.stunned=56;
    }
    b.event('resonance');
  },
  isCleared(b){return !b.room.guardian || b.resonance.used;}
};
