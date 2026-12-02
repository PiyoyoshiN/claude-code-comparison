import {FORM_NAMES} from '../mechanics/chorus.mjs';
const teal='#9af2cc',amber='#ffd28a',violet='#d8baff',coral='#ff9d98';
export function objective(b){
  if(b.final){const f=b.final;
    if(f.form===0)return b.chimes.done?'封印解除。残刻の主を斬ろう。':'光る '+b.chimes.targets.map(i=>i+1).join('・')+' 時を、自分と残響で同時に鳴らす。';
    if(f.form===1)return f.trapped?'罠が鏡を割った。残刻の主を攻撃しよう。':'水の鏡「光」で斬る自分を録り、巻き戻したら「保持」へ。最古の残響が奪われる。';
    return f.left?'巻き戻し封印。合唱と残り '+f.left+' 秒を生き延びよう。':'残響が中央へ集まる。最後の鐘のそばで斬撃を続けよう。';
  }
  if(b.chimes&&!b.chimes.done)return b.room.optionalChimes?'左右の鐘で任意の合奏。衝撃波で敵を崩せる。':'二つの鐘で斬撃を重ねる。一方の演奏を録音し、Rで巻き戻す。';
  if(b.restBell)return '休憩の鐘を斬ると休息を終える。左右の小鐘で任意の二重奏。';
  if(b.hold&&!b.hold.done)return '「保持」に立って待ち、巻き戻す。残響がレバーを踏む間に「軸」を2回斬る。';
  if(b.light&&!b.light.done)return '光路の「鏡」で斬り続けて巻き戻す。残響の剣が光を結晶へ返す。';
  if(b.sync&&!b.sync.done)return '青と金の水で同時に斬る。片岸で斬り続けて録り、巻き戻して対岸へ。';
  if(b.axes&&!b.axes.done)return '三つの動力軸を同時に斬る。二つの軸に残響を配置しよう。';
  if(b.room.guardian && b.plan.plates.length && !b.resonance.used)return '二つの時盤に同時に立つと、番鐘の装甲が割れる。';
  if(!b.remaining)return '鐘が応えた。';
  if(b.room.tower==='tower')return b.echoes.length?'回避で残響を横切ると交差斬り。敵や弾を巻き込もう。':'J長押しで斬撃。R長押しで今の動きを録り、前の自分と共闘できる。';
  return '残敵を倒して先へ進む。鍛冶守は残響に盾を向けさせ、背後を狙おう。';
}
export function mechanismTitle(b){return b.final?FORM_NAMES[b.final.form]:b.room.rest?'休憩の鐘':b.room.guardian?'番人の封印':b.room.steps>1?(b.room.step+1)+' / '+b.room.steps+'　'+b.room.station:'この部屋の仕掛け';}
function line(c,a,z,ink,w=1){c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(z.x,z.y);c.stroke();}
function station(c,p,text,ink,lit=false){
  c.save();c.translate(p.x,p.y);c.strokeStyle=ink;c.fillStyle=lit?'#34715ad9':'#13212ce0';c.lineWidth=lit?2:1;
  c.beginPath();c.ellipse(0,0,14,8,0,0,Math.PI*2);c.fill();c.stroke();
  c.fillStyle=ink;c.font='bold 7px sans-serif';c.textAlign='center';c.fillText(text,0,2);c.restore();
}
export function drawMechanisms(c,b){
  c.save();
  if(b.water)for(const z of b.water.zones){
    const slow=(z.rate<1)!==(b.water.tide&&Math.floor(b.age/220)%2===1),ink=slow?'#7dd8ee':'#f2cf8f';
    c.beginPath();c.arc(z.x,z.y,z.r,0,Math.PI*2);c.fillStyle=slow?'#499cc844':'#d49e443d';c.fill();c.strokeStyle=ink;c.lineWidth=.65;c.stroke();
    c.fillStyle=ink;c.font='6px monospace';c.fillText(slow?'× ½':'× 2',z.x-8,z.y+z.r-3);
  }
  if(b.hold){const s=b.hold;line(c,s.lever,s.wheel,s.held?teal:'#a8945b77');station(c,s.lever,'保持',teal,s.held);station(c,s.wheel,'軸',amber,s.done);
    if(!s.held&&!s.done){c.strokeStyle='#dfab72';c.lineWidth=2;c.beginPath();c.ellipse(s.wheel.x,s.wheel.y,22,17,0,0,Math.PI*2);c.stroke();
      for(let i=-2;i<=2;i++)line(c,{x:s.wheel.x+i*7,y:s.wheel.y-12},{x:s.wheel.x+i*7,y:s.wheel.y+10},'#af8a6066');}}
  if(b.light){const s=b.light;line(c,s.source,s.mirror,b.age%80<52?amber:'#a18c6144',1.4);if(s.flash||s.done)line(c,s.mirror,s.crystal,s.flash?'#fff2c6':'#aeb49e',2);
    station(c,s.source,'光源',amber);station(c,s.mirror,'鏡',violet,s.done);station(c,s.crystal,'晶',teal,s.done);}
  if(b.axes||b.sync){const s=b.axes||b.sync;s.nodes.forEach((p,i)=>station(c,p,['Ⅰ','Ⅱ','Ⅲ'][i],s.done?teal:amber,s.done||[...s.notes.values()].some(n=>n.i===i&&b.age-n.t<25)));}
  const notes=b.chimes||b.restChord;if(notes)notes.nodes.forEach((p,i)=>station(c,p,notes.nodes.length===12?String(i+1):['Ⅰ','Ⅱ'][i],notes.targets.includes(i)?amber:'#8b8995',notes.done||b.age-(notes.flashes[i]??-100)<23));
  if(b.restBell)station(c,b.restBell,'休息',teal,true);
  if(b.final?.form===1){const f=b.final;line(c,f.lever,f.trap,f.held?amber:'#a9816077');station(c,f.lever,'保持',teal,f.held);station(c,f.trap,'光',violet,f.held);}
  if(b.final?.form===2)station(c,b.final.bell,'終鐘',amber,!b.final.left);
  for(const e of b.enemies)if(e.alive&&e.consume>0){const target=b.echoes.find(g=>g.pose&&Math.hypot(g.pose.x-e.x,g.pose.y-e.y)<18);if(target)line(c,e,target.pose,coral,1.5);}
  c.restore();
}
