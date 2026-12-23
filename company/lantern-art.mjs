import {suspended} from './lord.mjs';
import {Renderer} from '../art.mjs';
import {starFloor} from './star-art.mjs';
import {clamp,HZ,TAU} from '../content/math.mjs';
import {LANTERN_RADIUS} from './battle.mjs';
import {drawLordFloor,drawLordOverlay} from './lord-art.mjs';

// The ParticleFX return pulse is 16 frames at 20 fps, eight 128px tiles per row.
let sheet;
export function prepareLanternArt(){
  if(sheet)return;
  sheet=new Image();
  sheet.src=new URL('../assets/company/soul-return.webp',import.meta.url).href;
}

function drawLantern(c,x,y,progress,age,reduced){
  c.save();c.translate(x,y);
  c.lineWidth=.8;c.strokeStyle=progress?'#a4f6d5':'#94e2cb88';
  c.fillStyle='#123e352c';
  c.beginPath();c.arc(0,0,LANTERN_RADIUS,0,TAU);c.fill();c.setLineDash([2,3]);c.stroke();c.setLineDash([]);
  if(progress){
    c.lineWidth=1.8;c.strokeStyle='#ffda8d';c.beginPath();
    c.arc(0,0,LANTERN_RADIUS,-Math.PI/2,-Math.PI/2+TAU*progress);c.stroke();
  }
  c.fillStyle='#082824b8';c.beginPath();c.ellipse(0,1,7,2.6,0,0,TAU);c.fill();
  c.translate(0,reduced?0:Math.sin(age*.08)*.8);
  c.strokeStyle='#edca87';c.lineWidth=1.1;
  c.beginPath();c.arc(0,-14,2.2,Math.PI,TAU);c.stroke();
  c.fillStyle='#143d38';c.beginPath();
  c.moveTo(0,-14);c.lineTo(5,-11);c.lineTo(3,-3);c.lineTo(0,-1);
  c.lineTo(-3,-3);c.lineTo(-5,-11);c.closePath();c.fill();c.stroke();
  c.fillStyle='#97ffe0';c.beginPath();c.moveTo(1,-11);c.quadraticCurveTo(5,-5,0,-4);
  c.quadraticCurveTo(-4,-5,1,-11);c.fill();
  c.fillStyle='#ffdf99';c.fillRect(-5,-12,10,1.4);c.fillRect(-3,-3,6,1.4);
  c.restore();
}

function drawReturn(c,pulse,age,reduced){
  const tick=age-pulse.at,duration=.8*HZ;
  if(tick<0||tick>=duration)return;
  c.save();c.translate(pulse.x,pulse.y);
  c.globalAlpha*=Math.min(1,(tick+1)/4,(duration-tick)/8);
  if(sheet?.naturalWidth){
    const frame=reduced?4:Math.floor(tick*20/HZ),tile=128;
    c.imageSmoothingEnabled=true;
    c.drawImage(sheet,(frame%8)*tile,Math.floor(frame/8)*tile,tile,tile,-37,-22,74,44);
  }else{
    c.strokeStyle='#a5f4d7';c.lineWidth=1.3;c.beginPath();c.ellipse(0,0,23,14,0,0,TAU);c.stroke();
  }
  c.restore();
}

// Floor markings use the same coordinates, radii and simulation clock as combat.
function drawGearFloor(c,b,reduced){
  const k=b.perks;
  if(!k||suspended(b.lord))return;
  const t=k.time;
  c.save();c.lineWidth=1;
  for(const p of b.party())if(p.seal){
    const m=p.seal;
    c.save();c.translate(m.x,m.y);c.globalAlpha=t<m.armed?.38:Math.min(1,(m.until-t)/20);
    c.strokeStyle='#f7cbff';c.fillStyle='#aa65fc50';
    c.beginPath();c.arc(0,0,m.r,0,TAU);c.fill();c.stroke();
    c.rotate(reduced?0:t*.027);c.strokeRect(-4,-4,8,8);
    c.rotate(TAU/8);c.strokeRect(-4,-4,8,8);c.restore();
  }
  for(const f of k.fields){
    c.globalAlpha=Math.min(1,(f.until-t)/20);
    c.beginPath();c.arc(f.x,f.y,f.radius,0,TAU);
    c.fillStyle='#66fcd515';c.fill();c.strokeStyle='#81efd8ac';c.stroke();
    c.setLineDash([1,4]);c.beginPath();c.arc(f.x,f.y,f.radius-3,0,TAU);c.stroke();c.setLineDash([]);
  }
  for(const path of k.paths){
    c.globalAlpha=Math.min(1,(path.until-t)/25);
    c.lineCap='round';c.lineJoin='round';
    c.beginPath();for(const q of path.points)c.lineTo(q.x,q.y);
    c.strokeStyle='#9772e344';c.lineWidth=18;c.stroke();
    c.strokeStyle='#d6b6fb';c.lineWidth=1;c.stroke();
  }
  c.globalAlpha=1;
  for(const {x,y} of k.shards){
    c.save();c.translate(x,y);
    c.fillStyle='#ffc97145';c.beginPath();c.ellipse(0,1,8,3,0,0,TAU);c.fill();
    c.translate(0,-7+(reduced?0:Math.sin(t*.12)));
    c.fillStyle='#ffe394';c.strokeStyle='#6b4226';c.beginPath();
    c.moveTo(0,-6);c.lineTo(4,0);c.lineTo(0,6);c.lineTo(-4,0);c.closePath();c.stroke();c.fill();
    c.fillStyle='#ffffef';c.fillRect(-1,-3,2,5);c.restore();
  }
  if(b.player.shield>0){
    const {x,y}=b.player;
    c.strokeStyle='#90d6ff';c.beginPath();c.ellipse(x,y,10,4,0,0,TAU);c.stroke();
  }
  for(const e of b.enemies){
    if(!e.alive||e.mode==='portal')continue;
    const freeze=k.team.freeze&&t<=2*HZ;
    if(freeze||e.slowUntil>t||k.mark===e&&k.markEnd>t){
      c.strokeStyle=freeze?'#c8f5ff':k.mark===e&&k.markEnd>t?'#ffca6e':'#8facff';
      c.setLineDash([3,2]);c.beginPath();c.ellipse(e.x,e.y,e.r+5,e.r*.6+2,0,0,TAU);c.stroke();c.setLineDash([]);
    }
  }
  for(const f of k.pending)if(f.kind==='timer'&&f.e.alive){
    c.strokeStyle='#ffdc88';c.lineWidth=1.5;c.beginPath();
    c.arc(f.e.x,f.e.y,f.e.r+3,-TAU/4,TAU*((f.due-t)/(3*HZ)-.25));c.stroke();
  }
  for(const f of b.effects){
    if(f.type!=='link'&&f.type!=='critSpark')continue;
    c.globalAlpha=f.left/f.duration;c.strokeStyle='#fff5bc';c.lineWidth=1.2;c.beginPath();
    if(f.type==='link'){
      c.moveTo(f.x,f.y);c.lineTo((f.x+f.toX)/2+3,(f.y+f.toY)/2-3);c.lineTo(f.toX,f.toY);
    }else{
      c.moveTo(f.x-4,f.y-5);c.lineTo(f.x+4,f.y+5);c.moveTo(f.x+4,f.y-5);c.lineTo(f.x-4,f.y+5);
    }
    c.stroke();
  }
  c.restore();
}

export class CompanyRenderer extends Renderer {
  draw(battle){
    super.draw(battle);
    if(battle.lord)drawLordOverlay(this.c,battle,this.viewX,this.viewWidth,this.reduced);
  }
  background(battle){
    super.background(battle);
    if(battle.encounter?.stars)starFloor(this.c,battle.age,this.reduced);
    drawGearFloor(this.c,battle,this.reduced);
    if(battle.lord)drawLordFloor(this.c,battle,this.reduced);
    this.floorOverlay?.(this.c,battle);
    const c=this.c,recall=battle.recall;
    if(recall.pulse)drawReturn(c,recall.pulse,battle.age,this.reduced);
    if(!battle.canRecall)return;
    for(const ghost of battle.echoes){
      if(ghost.pose||ghost.sacrificed||ghost.erased)continue;
      const {x,y}=ghost.actor;
      const marker=clamp(x,this.viewX+7,this.viewX+this.viewWidth-7);
      if(marker!==x){
        const side=Math.sign(x-marker);
        c.fillStyle='#c2f8dc';c.beginPath();c.moveTo(marker+side*4,y-6);
        c.lineTo(marker-side*2,y-10);c.lineTo(marker-side*2,y-2);c.closePath();c.fill();
      }else drawLantern(c,x,y,recall.target===ghost?recall.ticks/HZ:0,battle.age,this.reduced);
    }
  }
}
