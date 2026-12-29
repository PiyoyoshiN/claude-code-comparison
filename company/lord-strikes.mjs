// Artwork only. The marks and the impact tick come directly from the cast.
import {TAU} from '../content/math.mjs';

let burst;
export function prepareStrikeArt(){
  if(!burst||burst.complete&&!burst.naturalWidth){
    burst=new Image();
    burst.src=new URL('../assets/company/impact-heart.png',import.meta.url);
  }
  return burst;
}

function flare(c,x,y,size,frame){
  if(!burst?.naturalWidth||frame<0||frame>=12)return;
  c.save();
  c.globalCompositeOperation='lighter';
  c.drawImage(burst,frame%4*70,Math.floor(frame/4)*70,70,70,x-size/2,y-size/2,size,size);
  c.restore();
}

// Faceted brass clock hand. The dark bevel stays legible across bright marks.
function hand(c,length,width,violet){
  c.beginPath();
  c.moveTo(0,0);c.lineTo(length*.13,-width);
  c.lineTo(length*.75,-width*.35);c.lineTo(length*.79,-width*.76);
  c.lineTo(length,0);c.lineTo(length*.79,width*.76);
  c.lineTo(length*.75,width*.35);c.lineTo(length*.13,width);c.closePath();
  c.fillStyle=violet?'#552a85':'#7b341d';c.fill();
  c.lineWidth=1;c.strokeStyle=violet?'#e7c3ff':'#ffe281';c.stroke();
  c.beginPath();c.moveTo(0,0);c.lineTo(length*.13,-width);
  c.lineTo(length*.75,-width*.35);c.lineTo(length,0);c.closePath();
  c.fillStyle=violet?'#c79dff':'#ffe07c';c.fill();
  c.fillStyle='#fff8d3';c.fillRect(0,-.55,length*.89,1.1);
}

function crossedHands(c,m,progress,reverse){
  c.rotate(m.a);
  for(let side=0;side<2;side++){
    const length=reverse?440-290*progress:88+290*progress;
    hand(c,length,m.half*.54,reverse);
    c.rotate(Math.PI);
  }
}

function brokenDial(c,r,progress){
  // Twelve cracked rim pieces spin off the positions left on the tape.
  for(let i=0;i<12;i++){
    c.save();c.rotate(i*TAU/12);
    c.translate((.6+progress*(i%2?.66:.32))*r,0);
    c.rotate((i%3-1)*progress*1.8);
    c.beginPath();c.moveTo(-3,-r*.11);c.lineTo(2,-r*.15);c.lineTo(2,r*.13);c.lineTo(-1,r*.09);c.closePath();
    c.fillStyle=i%3?'#87372e':'#733b81';c.fill();
    c.strokeStyle='#fff2ab';c.lineWidth=.8;c.stroke();
    c.restore();
  }
}

function shackles(c,m,progress){
  const r=m.outer-7-(m.outer-m.inner-10)*progress;
  for(let i=0;i<12;i++){
    c.rotate(TAU/12);
    c.save();c.translate(r,0);c.rotate(Math.PI);
    hand(c,Math.min(15,r*.52),Math.min(4,r*.14),true);
    c.restore();
    c.beginPath();c.ellipse(r,0,2.4,r*.27,0,0,TAU);
    c.strokeStyle='#401838';c.lineWidth=2.8;c.stroke();
    c.strokeStyle='#ffe396';c.lineWidth=1.3;c.stroke();
  }
}

function beam(c,m,progress){
  c.rotate(m.a);
  const end=120+325*progress;
  const glow=c.createLinearGradient(0,-18,0,18);
  glow.addColorStop(0,'#8824ef00');glow.addColorStop(.5,'#b052ff');
  glow.addColorStop(1,'#8824ef00');
  c.fillStyle=glow;c.fillRect(60,-18,end-60,36);
  hand(c,end,6,true);
}

export function drawStrike(c,{attack,marks},age,reduced){
  const frame=reduced?3:Math.floor(age);
  const progress=1-(1-frame/12)**3;
  for(const m of marks){
    c.save();c.translate(m.x,m.y);
    if(attack==='hands'||m.kind==='lane'){
      crossedHands(c,m,progress,attack==='reprise');
    }else if(attack==='debt'){
      brokenDial(c,m.outer,progress);
      flare(c,0,0,m.outer*2.25,frame);
    }else if(attack==='prison'){
      shackles(c,m,progress);
      if(m.inner){
        const r=(m.inner+m.outer)/2;
        for(let n=0;n<6;n++){
          c.rotate(TAU/6);flare(c,r,0,32,frame);
        }
      }else flare(c,0,0,m.outer*2,frame);
    }else if(attack==='eclipse'){
      beam(c,m,progress);
      flare(c,52+progress*65,0,32,frame);
    }else if(attack==='reprise'){
      c.rotate(-progress*TAU/3);
      hand(c,m.outer,4,true);
      c.rotate(TAU/4);hand(c,m.outer*.68,4,true);
    }
    c.restore();
  }
  // A single pivot is drawn last so crossing lanes never stack their flashes.
  if(attack==='hands'||attack==='eclipse'||attack==='reprise'){
    const pivot=marks[attack==='hands'&&marks.length>2?1:0];
    flare(c,pivot.x,pivot.y,attack==='reprise'?88:62,frame);
  }
}
