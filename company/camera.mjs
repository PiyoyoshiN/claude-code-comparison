import {W,H,HZ,clamp} from '../content/math.mjs';
import {suspended} from './lord.mjs';
import {CompanyRenderer} from './lantern-art.mjs';

// Scale both axes relative to the current device viewport. The optional
// override is supplied only by the battle test, never by an expedition URL.
export const roomView=(room,ordinary=80)=>room.guardian||room.rest?100:ordinary;
const duration=Math.round(.44*HZ);

export class FieldCamera {
  since=0;
  fraction=1;
  target=1;
  start=1;
  change(percent,tick,animate){
    this.target=percent/100;
    if(!animate)this.fraction=this.target;
    this.start=this.fraction;
    this.since=tick;
  }
  follow(player,tick,baseWidth,reduced,reset){
    const k=reduced?1:clamp((tick-this.since)/duration,0,1);
    this.fraction=k===1?this.target:this.start+(this.target-this.start)*k*k*(3-2*k);
    const width=baseWidth*this.fraction,height=H*this.fraction;
    const weight=reduced||reset||!this.frame?1:1-.8**Math.max(0,tick-this.last);
    const track=(previous,focus,size,limit)=>{
      const goal=clamp(focus,size/2,limit-size/2);
      const center=weight===1?goal:previous+(goal-previous)*weight;
      // Keep the keeper visible through a dash or a very fast movement build.
      const bounded=clamp(center,focus-size*.34,focus+size*.34);
      return clamp(bounded-size/2,0,limit-size);
    };
    const x=track(this.centerX,player.x,width,W);
    const y=track(this.centerY,player.y-10,height,H);
    this.centerX=x+width/2;this.centerY=y+height/2;this.last=tick;
    this.frame={x,y,width,height};
    return this.frame;
  }
}

// Pick just one pointer per edge, with the same red and blue-green
// distinction as the original enemy and soul-lantern indicators.
export function edgePoint(frame,x,y,inset){
  const {x:left,y:top,width,height}=frame;
  const dx=x-clamp(x,left,left+width),dy=y-clamp(y,top,top+height);
  if(!dx&&!dy)return null;
  const horizontal=Math.abs(dx)>Math.abs(dy);
  return {
    edge:horizontal?(dx<0?'left':'right'):(dy<0?'top':'bottom'),
    x:clamp(x,left+inset,left+width-inset),
    y:clamp(y,top+inset,top+height-inset),
    angle:Math.atan2(dy,dx),distance:Math.hypot(dx,dy)
  };
}
function arrow(c,p,color){
  c.save();c.translate(p.x,p.y);c.rotate(p.angle);
  c.beginPath();c.moveTo(3,0);c.lineTo(-2,-3);c.lineTo(-2,3);c.closePath();
  c.lineJoin='round';c.lineWidth=1.4;c.strokeStyle='#120f14';c.stroke();
  c.fillStyle=color;c.fill();c.restore();
}

export class FieldRenderer extends CompanyRenderer {
  camera=new FieldCamera();
  enterRoom(room,transition,ordinary){
    // Rest and restored checkpoints show a static frame behind the menu.
    // They cannot finish a tween because the simulation clock is stopped.
    this.setView(roomView(room,ordinary),0,transition&&!room.rest);
  }
  setView(percent,tick,animate){
    this.camera.change(percent,tick,animate&&!this.reduced);
  }
  // Move the existing field camera on the dialogue clock. Combat stays on
  // the first visible tick, so the usual tick-based follow cannot ease here.
  arrivalFocus(battle,enemy){
    let last=0;
    return progress=>{
      if(progress===last)return;
      last=progress;
      const zoom=progress*progress*(3-2*progress);
      this.focus=zoom?{
        x:battle.player.x+(enemy.x-battle.player.x)*zoom,
        y:H/2+10+(enemy.y+(battle.lord?23:-16)-H/2)*zoom
      }:null;
      this.cameraRoom=null;
      this.setView(100-35*zoom,battle.age,false);
      this.draw(battle);
    };
  }
  positionCamera(b,player){
    if(this.focus)player=this.focus;
    if(suspended(b.lord)&&this.camera.fraction!==1)this.camera.change(100,b.age,false);
    const frame=this.camera.follow(player,b.age,this.canvas.width/2,this.reduced,this.cameraRoom!==b);
    if(this.camera.fraction===1){
      if(this.viewWidth!==this.canvas.width/2)this.cameraRoom=null;
      this.viewWidth=this.canvas.width/2;
      super.positionCamera(b,player);
      return;
    }
    this.cameraRoom=b;
    this.viewWidth=frame.width;this.viewX=frame.x;
    const scale=2/this.camera.fraction;
    this.c.setTransform(scale,0,0,scale,-frame.x*scale,-frame.y*scale);
  }
  pointToWorld(x,y){
    if(this.camera.fraction===1)return super.pointToWorld(x,y);
    const frame=this.camera.frame,box=this.canvas.getBoundingClientRect();
    return {x:frame.x+(x-box.left)*frame.width/box.width,y:frame.y+(y-box.top)*frame.height/box.height};
  }
  edgeMarkers(b){
    if(this.camera.fraction===1)return super.edgeMarkers(b);
    const nearest=new Map();
    for(const e of b.enemies){
      if(!e.alive||e.mode==='portal')continue;
      const p=edgePoint(this.camera.frame,e.x,e.y,7);
      if(p&&(!nearest.has(p.edge)||p.distance<nearest.get(p.edge).distance))nearest.set(p.edge,p);
    }
    for(const p of nearest.values())arrow(this.c,p,'#ff795e');
  }
  lanternMarker(x,y){
    if(this.camera.fraction===1)return super.lanternMarker(x,y);
    const p=edgePoint(this.camera.frame,x,y,9);
    if(p)arrow(this.c,p,'#c2f8dc');
    return !!p;
  }
}
