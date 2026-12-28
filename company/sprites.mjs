import {FRAME} from '../content/math.mjs';
import {ROLES} from './roles.mjs';
import {prepareAttackArt} from './attack-art.mjs';
import {drawLord} from './lord-art.mjs';

const roles=Object.keys(ROLES);
const guardians=['boss','axle','observer','priestess','lord'];
const cellWidth=192,cellHeight=112,baseline=105;
let atlas;

export function prepareCompanySprites(){
  if(atlas&&(!atlas.complete||atlas.naturalWidth))return atlas;
  if(!atlas)prepareAttackArt();
  atlas=new Image();
  atlas.src=new URL('../assets/company/battle-atlas.webp',import.meta.url);
  return atlas;
}

function paint(c,row,pose,x,y,face,scale,flash=false){
  if(!atlas?.naturalWidth)return false;
  c.save();c.translate(Math.round(x),Math.round(y));c.scale(face,1);
  c.imageSmoothingEnabled=true;
  if(flash)c.filter='brightness(1.7)';
  c.drawImage(atlas,pose*cellWidth,row*cellHeight,cellWidth,cellHeight,
    -cellWidth/2*scale,-baseline*scale,cellWidth*scale,cellHeight*scale);
  c.restore();
  return true;
}

const followThrough={blade:3.5,ward:4,chime:-1,weaver:1,smith:3,archer:-2,tide:4,conductor:1.5};
export function drawCrewSprite(c,p,t,face,echo,reduced){
  const row=roles.indexOf(p.role);
  if(row<0)return false;
  let pose=0,x=p.x,y=p.y;
  if(p.flags&FRAME.dashing)pose=2;
  else if(t<p.artAttackUntil||p.flags&FRAME.swing){
    // The old shield attack has a sword arc baked into the sprite.
    pose=p.role==='ward'?1:3;
    const angle=p.artAttackAngle??p.angle;
    face=Math.cos(angle)<-.08?-1:1;
    const progress=1-((p.artAttackUntil??t+9)-t)/9;
    const push=reduced?0:followThrough[p.role]*Math.sin(Math.PI*Math.sqrt(Math.max(0,progress)));
    x+=Math.cos(angle)*push;y+=Math.sin(angle)*push;
  }
  else if(p.flags&FRAME.walking)pose=1+(Math.floor((t+(p.slot??0)*3)/6)%2);
  return paint(c,row+(echo?roles.length:0),pose,x,y,face,.34);
}

export function drawGuardianSprite(c,e,t,reduced){
  if(e.kind==='lord'&&drawLord(c,e,t,reduced))return true;
  const i=guardians.indexOf(e.kind);
  if(i<0||!atlas?.naturalWidth)return false;
  let pose=0;
  if(e.mode==='tell')pose=1;
  else if(e.mode==='channel'||e.mode==='lunge'||(e.mode==='recover'&&e.timer>=e.recover-6))pose=2;
  else if(e.mode==='recover')pose=3;
  c.save();c.fillStyle='#02080baa';c.beginPath();
  c.ellipse(e.x,e.y+1,e.r+3,e.r*.32,0,0,2*Math.PI);c.fill();c.restore();
  return paint(c,2*roles.length+i,pose,e.x,e.y,Math.cos(e.angle)<-.08?-1:1,i===4?.61:.52,e.hit>2);
}
