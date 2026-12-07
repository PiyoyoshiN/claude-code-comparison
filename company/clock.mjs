import {HZ} from '../content/math.mjs';

// Clock Phase Cue is a 1.2 s ParticleFX export. The lower two rows carry the timeweaver palette.
const frameCount=24,columns=12,tile=160;
const sourceHalfSize=152,sourceDialRadius=104;
let atlas;

export function prepareClockArt(){
  if(atlas)return;
  atlas=new Image();
  atlas.src=new URL('../assets/company/clock-cues.webp',import.meta.url).href;
}

export function clockCue(battle,actor,radius,details){
  battle.effect('clock',actor.x,actor.y,Math.round(1.2*HZ),{radius,...details});
}

export function drawClock(c,f,enemies,reduced){
  const guardian=f.guardianId!==undefined;
  const target=guardian?enemies.find(e=>e.id===f.guardianId&&e.alive):f;
  if(!target)return;
  const x=target.x,y=target.y-(guardian?(target.kind==='lord'?36:30):2);
  const flat=guardian?.91:.68,r=f.radius,age=f.duration-f.left;
  const size=2*r*sourceHalfSize/sourceDialRadius;
  c.save();
  c.globalAlpha*=f.echo?.76:.95;
  if(reduced)c.globalAlpha*=Math.min(1,(age+1)/6,f.left/8);
  if(atlas?.naturalWidth){
    const frame=reduced?8:Math.min(frameCount-1,Math.floor(age*frameCount/f.duration));
    const row=Math.floor(frame/columns)+(guardian?0:2);
    c.imageSmoothingEnabled=true;
    c.drawImage(atlas,(frame%columns)*tile,row*tile,tile,tile,x-size/2,y-size*flat/2,size,size*flat);
  }else{
    c.strokeStyle=guardian?'#edbc78':'#9adfff';c.lineWidth=1.2;c.beginPath();
    c.ellipse(x,y,r,r*flat,0,0,2*Math.PI);
    c.moveTo(x-r*.28,y-r*.30*flat);c.lineTo(x,y);c.lineTo(x+r*.48,y-r*.46*flat);c.stroke();
  }
  c.restore();
}
