import {clamp,HZ} from '../content/math.mjs';
import {expedition} from './campaign.mjs';
import {ROLES} from './roles.mjs';
import {CompanyBattle} from './battle.mjs';
import {waveRadius} from './attacks.mjs';
import {CompanyRenderer} from './lantern-art.mjs';
import {prepareCompanySprites} from './sprites.mjs';

const descriptions={
  blade:'扇状の斬撃',ward:'正面の盾打ち',chime:'広がる音波',weaver:'時計の魔弾',
  smith:'槌の打ち下ろし',archer:'一直線の星矢',tide:'貫通する水槍',conductor:'五線と音符'
};
const el=id=>document.getElementById(id);
const stage=document.createElement('canvas'),renderer=new CompanyRenderer(stage);
const x=140,y=146,left=x-28,top=y-45,width=210,height=68;
const target={forward:64,side:0};
let heavy=false,bounds=false,playing=!renderer.reduced;
let frame=5,previous=0;
prepareCompanySprites();

// Observe the real combat sweep, including the last partial step on impact.
class Sample extends CompanyBattle {
  constructor(role){
    super(expedition(412,role,5));
    this.plan.props=[];
    Object.assign(this.player,{x,y,angle:0,combo:heavy?2:0,inv:0});
    const guard=this.enemies.find(e=>e.kind==='guard');
    Object.assign(guard,{x:x+target.forward,y:y+target.side,angle:Math.PI,at:0,
      hp:99,maxHp:99,mode:'recover',timer:999});
    this.enemies=[guard];
    this.path=[];
  }
  stepWave(w){
    const segment={x:w.x,y:w.y,r:waveRadius(w)};
    super.stepWave(w);
    this.path.push({...segment,toX:w.x,toY:w.y});
  }
  advance(){
    this.tick({attack:this.age===0,aim:0});
    if(this.age===1)this.close=this.effects.find(f=>f.type==='attack')?.shape;
  }
}

function overlay(c,b){
  c.save();c.scale(2,2);c.translate(-left,-top-9);
  const s=b.close;
  c.fillStyle='#6fffbc42';c.strokeStyle='#9bffda';c.lineWidth=.75;
  if(s){
    c.beginPath();
    if(s.kind==='fan'){c.moveTo(x,y);c.arc(x,y,s.reach,-s.arc,s.arc);c.closePath();}
    if(s.kind==='wall')c.rect(x,y-s.half,s.reach,s.half*2);
    if(s.kind==='slam')c.arc(x+s.reach,y,s.radius,0,2*Math.PI);
    c.fill();c.stroke();
  }
  c.lineCap='round';c.strokeStyle='#69ffc754';
  for(const p of b.path){
    c.lineWidth=p.r*2;
    c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.toX,p.toY);c.stroke();
  }
  const tip=b.path.at(-1);
  c.lineWidth=.8;
  if(tip){
    c.strokeStyle='#adffdf';c.beginPath();c.arc(tip.toX,tip.toY,tip.r,0,2*Math.PI);c.stroke();
  }
  c.strokeStyle='#ffda84';c.beginPath();
  c.arc(x+target.forward,y+target.side,b.enemies[0].r,0,2*Math.PI);c.stroke();
  c.restore();
}

const lanes=Object.entries(ROLES).map(([role,r])=>{
  const card=document.createElement('article');
  card.style.setProperty('--ink',r.color);
  card.innerHTML='<div><h2>'+r.name+'</h2><small>'+descriptions[role]+'</small></div>'+
    '<canvas width="'+width*2+'" height="'+height*2+'" aria-label="'+r.name+'の通常攻撃"></canvas><output></output>';
  el('lanes').append(card);
  const canvas=card.querySelector('canvas'),c=canvas.getContext('2d');
  canvas.onclick=event=>{
    const rect=canvas.getBoundingClientRect();
    position((event.clientX-rect.left)/rect.width*width+left-x,(event.clientY-rect.top)/rect.height*height+top-y+9);
  };
  return {role,c,card,result:card.querySelector('output')};
});

function render(restart=false){
  for(const lane of lanes){
    const {role,c,card,result}=lane;
    if(restart||!lane.b||lane.b.age>frame)lane.b=new Sample(role);
    const b=lane.b;
    while(b.age<frame)b.advance();
    renderer.draw(b);
    c.drawImage(stage,left*2,top*2,width*2,height*2,0,0,width*2,height*2);
    if(bounds)overlay(c,b);
    const hit=b.enemies[0].hp<99;
    card.dataset.hit=hit?'yes':'no';
    const status=hit?'命中':b.waves.length?'':'外れ';
    if(result.textContent!==status)result.textContent=status;
  }
  el('position').textContent='前方 '+target.forward+'　横ずれ '+target.side;
}
function position(dx,dy){
  target.forward=clamp(Math.round(dx),10,166);
  target.side=clamp(Math.round(dy),-20,20);
  if(playing)frame=1;
  render(true);
}
function mode(useHeavy){
  heavy=useHeavy;
  el('normal').setAttribute('aria-pressed',String(!heavy));
  el('heavy').setAttribute('aria-pressed',String(heavy));
  if(playing)frame=1;
  render(true);
}
function play(value){
  playing=value;el('play').textContent=playing?'一時停止':'再生';
}
function next(){
  frame=frame%38+1;render();
}
el('normal').onclick=()=>mode(false);
el('heavy').onclick=()=>mode(true);
el('reset').onclick=()=>position(64,0);
el('bounds').onclick=()=>{
  bounds=!bounds;el('bounds').setAttribute('aria-pressed',String(bounds));
  el('guide').textContent=bounds?'緑は攻撃の通った範囲、金は標的の判定':'標準装備・正面狙い・1/2倍速';
  render();
};
el('play').onclick=()=>play(!playing);
el('step').onclick=()=>{play(false);next();};
window.addEventListener('keydown',event=>{
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
  if(delta){event.preventDefault();position(target.forward+delta[0],target.side+delta[1]);}
});
function loop(now){
  if(playing&&now-previous>=2000/HZ){
    previous=now-(now-previous)%(2000/HZ);
    next();
  }
  requestAnimationFrame(loop);
}
play(playing);render();
window.addEventListener('load',()=>render());
requestAnimationFrame(loop);
