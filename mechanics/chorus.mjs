import {mechanism,point,near} from './common.mjs';
import {createChimes,chimeAct,chimeTick} from './chimes.mjs';
import {FRAME,TAU,HZ,dist} from '../content/math.mjs';
import {playbackRate} from './water.mjs';
import {scaleEnemy} from '../content/enemies.mjs';
import {floorPoint} from '../content/arenas.mjs';
export const FORM_NAMES=['十二の鐘','写し取り','最後の一分'];
export const finale=mechanism(b=>{
  const form=b.run.form||0;
  b.final={form,trapped:0,done:false,joined:false,bell:point(224,118),left:60};
  if(form===0){
    const nodes=Array.from({length:12},(_,i)=>{const a=(i+1)*TAU/12-Math.PI/2;return point(224+140*Math.cos(a),131+77*Math.sin(a));});
    const shift=b.run.seed%4;b.chimes=createChimes(nodes,[shift,shift+4,shift+8],'十二の鐘');
  }else if(form===1){
    b.final.lever=point(142,157);b.final.trap=point(242,131);b.final.mirror=point(242,131);
    b.water={zones:[{x:242,y:131,r:30,rate:.5},{x:308,y:158,r:26,rate:2}],tide:true};
    for(const g of b.echoes){g.stolen=false;g.stolenAt=-1;}
  }else{
    b.lockRewind=true;b.final.voices=b.echoes.length;
    const calls=[['cog',60,160],['reader',380,70],['drowned',78,75],['vortex',367,175],['ram',224,55],['cog',58,117]];
    calls.forEach(([kind,x,y],i)=>b.enemies.push(scaleEnemy({kind,x,y,id:i+1,at:160+i*415,variant:31+i*17},b.run)));
  }
},(b,p,echo,id)=>{
  const f=b.final;
  if(f.form===0){chimeAct(b,b.chimes,p,id);return;}
  if(f.form===2 && !echo && f.joined && b.echoes.every(g=>g.ready) && p.flags&FRAME.swing && near(p,f.bell,22)){
    f.done=true;b.event('chord');b.effect('resonance',f.bell.x,f.bell.y,55,{radius:190,echo:true});
    b.echoes.forEach(g=>{g.pose.flags=FRAME.swing|FRAME.heavy;b.effect('slash',g.pose.x,g.pose.y-5,15,{angle:g.pose.angle,heavy:true,echo:true});});
    for(const e of b.enemies)e.alive=false;
  }
},b=>{
  const f=b.final;
  if(f.form===0){chimeTick(b,b.chimes);return;}
  if(f.form===2){f.left=Math.max(0,60-Math.floor(b.age/HZ));
    if(!f.left&&!f.joined){
      f.joined=true;b.bolts.length=0;
      for(const e of b.enemies)e.stunned=Infinity;
      b.effect('resonance',f.bell.x,f.bell.y,44,{radius:165,echo:true});b.event('lastBell');
    }
    return;
  }
  if(!f.trapped && b.age>=55 && (b.age-55)%190===0){
    const oldest=b.echoes.find(g=>!g.stolen&&!g.erased);
    if(oldest){oldest.stolen=true;oldest.stolenAt=b.age;oldest.cursor=0;oldest.pose=null;b.event('stolen');}
  }
  f.held=near(b.player,f.lever,18)||b.echoes.some(g=>!g.stolen&&!g.erased&&near(g.pose,f.lever,18));
  for(const g of b.echoes.filter(g=>g.stolen&&!g.erased)){
    const p=g.shade;if(!p)continue;
    if(f.held&&near(p,f.trap,22)&&(p.flags&FRAME.swing)){
      f.trapped++;g.erased=true;g.shade=null;b.event('unsealed',{label:'黒い残響を光の罠に封印'});b.effect('resonance',f.trap.x,f.trap.y,35,{radius:80});
    }else if((p.flags&FRAME.swing)&&dist(p,b.player)<24)b.hurt(1,{kind:'shade',attack:'copy',x:p.x,y:p.y});
  }
},b=>b.final.form===2?b.final.done:true);

export function updateEcho(b,g){
  g.previousPose=g.pose;
  if(g.erased){g.pose=null;return;}
  if(b.final?.form===2 && b.age>=60*HZ){
    const f=b.final, angle=-Math.PI/2+TAU*g.i/b.echoes.length;
    const dest=point(f.bell.x+18*Math.cos(angle),f.bell.y+14*Math.sin(angle));
    g.gatherFrom??=g.pose||g.tape.at(0);
    const progress=Math.min(1,(b.age-60*HZ+1)/45);
    g.pose={x:g.gatherFrom.x+(dest.x-g.gatherFrom.x)*progress,y:g.gatherFrom.y+(dest.y-g.gatherFrom.y)*progress,angle:angle+Math.PI,flags:progress===1?0:FRAME.walking};
    g.ready=progress===1;return;
  }
  const looping=g.guest||g.stolen||b.final?.form===2;
  const count=g.tape.length;if(!count)return;
  const rate=playbackRate(b,g.stolen?g.shade:g.pose);
  const start=Math.floor(g.cursor);g.cursor+=rate;
  const end=Math.floor(g.cursor);
  if(!looping&&start>=count){g.pose=null;return;}
  // Archived guest recordings may have been made on a different battlefield.
  function readPose(frame){
    const pose=g.tape.at(looping?frame%count:frame);
    if(b.plan.arena)Object.assign(pose,floorPoint(b.plan.arena,pose.x,pose.y,5));
    return pose;
  }
  let p=readPose(start);
  let displayed=start;
  // Water changes the tape clock. Dispatch every crossed action exactly once, including double speed.
  for(let q=start;q<end&&(looping||q<count);q++){
    displayed=q;
    if(q!==start)p=readPose(q);
    if(!g.stolen){g.pose=p;b.act(p,true,g.i);}
  }
  if(looping){
    const cycle=Math.floor(displayed/count);
    if(g.cycle!==cycle)g.previousPose=null;
    g.cycle=cycle;
  }
  if(g.stolen){g.shade=end===start?{...p,flags:0}:p;g.pose=null;}
  else g.pose=p;
}
