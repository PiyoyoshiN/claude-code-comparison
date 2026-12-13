import {Renderer} from '../art.mjs';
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

export class CompanyRenderer extends Renderer {
  draw(battle){
    super.draw(battle);
    if(battle.lord)drawLordOverlay(this.c,battle,this.viewX,this.viewWidth,this.reduced);
  }
  background(battle){
    super.background(battle);
    if(battle.lord)drawLordFloor(this.c,battle,this.reduced);
    this.floorOverlay?.(this.c,battle);
    const c=this.c,recall=battle.recall;
    if(recall.pulse)drawReturn(c,recall.pulse,battle.age,this.reduced);
    if(!battle.canRecall)return;
    for(const ghost of battle.echoes){
      if(ghost.pose)continue;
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
