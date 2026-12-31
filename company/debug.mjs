import {relicIcon} from '../ui/relics.mjs';
import {soundLabels as sounds} from './sound-list.mjs';
import {gear,gearIds,label,series,equip,amount,stack} from './gear.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {expedition,lifeStats,recordLife} from './campaign.mjs';
import {ROLES,GUARDIAN_JOBS} from './roles.mjs';
import {awakenLord} from './lord.mjs';
import {FieldRenderer,roomView} from './camera.mjs';
import {H} from '../content/math.mjs';

export const views=[100,80,65];
const viewPercent=value=>views.includes(Number(value))?Number(value):100;

const upgrades='edge heart hasteR vigor reach glide split edge hasteSR heart vigor normalR fang spring reach brake glide heart hasteR vigor critR stride barrier stride coil crit'.split(' ');
const powers=[0,50,75,100];

// A course spans the real rooms on either side of a guardian. There is no
// room after the final battle, and test runs must never start the epilogue.
export const courses=ROOMS.filter(r=>r.guardian).map(({index})=>
  [index-1,index,index+1].filter(i=>i<ROOMS.length));
export const trialRooms=settings=>courses[settings.course-1]||[settings.position];
export const trialView=(position,percent)=>roomView(ROOMS[position],viewPercent(percent));
const roomNumber=i=>String(i+1).padStart(2,'0');
const courseName=(rooms,i)=>'ボス'+roomNumber(i)+'　'+rooms.map(roomNumber).join(' → ');

export function settingsFor(search){
  const params=new URLSearchParams(search),form=params.get('lord');
  const finale=form==='1'||form==='2';
  const id=Number(params.get('course')),room=Number(params.get('room'))-1;
  const course=!finale&&Number.isInteger(id)&&courses[id-1]?id:0;
  const position=finale?ROOMS.length-1:course?courses[course-1][0]:ROOMS[room]?room:4;
  const equipped=finale||course===courses.length;
  const compare=!!course||params.get('scene')==='ending'||(!finale&&!!ROOMS[room]&&params.has('view'));
  return {position,course,view:viewPercent(params.get('view')??(course?80:100)),role:'blade',
    defeated:params.get('defeated')==='1',cut:params.get('cut')==='1'&&form!=='2'&&!!(course||ROOMS[position].guardian),
    allies:equipped?Object.keys(ROLES).filter(role=>role!=='conductor'):compare?['ward','chime','archer']:[],
    power:equipped?75:0,secondForm:form==='2',secondHalf:finale&&params.get('half')==='1',showFloor:false};
}
export const initialSettings=settingsFor(globalThis.location?.search);

function gearFor(power,index){
  // Round cumulative totals so 75% of 26 points alternates 20, 19, 20, 19…
  const target=upgrades.length*power/100;
  const count=Math.round((index+1)*target)-Math.round(index*target);
  const relics={};
  let vigor=0;
  for(const item of upgrades.slice(0,count)){
    if(item==='vigor')vigor++;
    else equip(relics,item);
  }
  return {vigor,relics};
}

function playerGear(power,statGear){
  const preset=gearFor(power,0);
  if(statGear){
    const {relics}=preset;
    for(const id of gearIds){
      if(gear[id].max!==Infinity)continue;
      const n=statGear[id];
      if(Number.isSafeInteger(n)&&n>0)relics[id]=n;
      else delete relics[id];
    }
  }
  return preset;
}

export function createRun(settings){
  const run=expedition(412,settings.role,GUARDIAN_JOBS.length,settings.position);
  const finale=settings.position===ROOMS.length-1||settings.course===courses.length;
  const power=finale&&powers.includes(settings.power)?settings.power:0;
  Object.assign(run,playerGear(power,settings.statGear));
  for(const id of settings.gear||[])equip(run.relics,id);
  run.hp=lifeStats(run).hp;
  // The equipped finale rehearsals model a party trained on earlier floors.
  run.company=settings.allies.map((role,i)=>({...recordLife({...run,role,...gearFor(power,i+1)}),training:power?8:0}));
  return run;
}

export function prepareBattle(battle,settings){
  const boss=battle.enemies.find(e=>e.major);
  if(boss?.kind==='lord'&&settings.secondForm)awakenLord(battle,boss);
  // The first normal simulation tick performs the real phase transition and cue.
  if(boss&&settings.secondHalf)boss.hp=Math.floor(boss.maxHp/2);
}

export function drawFloor(c,battle){
  const ring=floorOutline(battle.plan.arena,PLAYER_RADIUS);
  c.save();c.beginPath();
  ring.forEach(([x,y],i)=>{if(i===0)c.moveTo(x,y);else c.lineTo(x,y);});
  c.closePath();
  for(const prop of battle.plan.props){
    const r=prop.r+PLAYER_RADIUS;
    c.moveTo(prop.x+r,prop.y);c.arc(prop.x,prop.y,r,0,2*Math.PI);
  }
  c.lineJoin='round';c.lineWidth=2.8;c.strokeStyle='#102322';c.stroke();
  c.lineWidth=1.1;c.strokeStyle='#8affd2';c.stroke();
  c.restore();
}

function countInput(id,title){
  return '<input type="number" min="0" step="1" inputmode="numeric" data-stat="'+id+'" aria-label="'+title+'の枚数">';
}
function statInputs(){
  return Object.entries(series).map(([key,s])=>
    '<div class="debug-stat" data-series="'+key+'"><strong>'+relicIcon(key)+s.title+'</strong><output></output>'+
    s.ids.map(id=>{
      const {tier,value}=gear[id];
      return '<label><i class="rarity" data-tier="'+tier+'">'+tier+'</i>'+amount(key,value)+
        countInput(id,s.title+' '+tier)+'</label>';
    }).join('')+'</div>').join('');
}

function trialOptions(){
  return '<div class="trial-options"><label class="debug-select">テスト区間<select name="course">'+
    '<option value="0">1室だけ</option>'+courses.map((rooms,i)=>'<option value="'+(i+1)+'">'+courseName(rooms,i)+'</option>').join('')+
    '</select></label><fieldset class="trial-views"><legend>通常戦の視野</legend>'+
    views.map(v=>'<label><input type="radio" name="view" value="'+v+'"><span>'+v+'%</span></label>').join('')+
    '</fieldset></div><small class="trial-info" id="trial-info"></small>';
}

export function formMarkup(inBattle){
  const options=TOWERS.map(tower=>'<optgroup label="'+tower.name+'">'+ROOMS.filter(r=>r.tower===tower.id).map(r=>
    '<option value="'+r.index+'">'+String(r.index+1).padStart(2,'0')+'　'+r.name+(r.guardian?'（番人）':r.rest?'（休息）':'')+'</option>'
  ).join('')+'</optgroup>').join('');
  const roles=Object.entries(ROLES);
  return '<form id="debug-form"><label class="debug-select">部屋<select name="position">'+options+'</select></label>'+trialOptions()+
    '<div class="debug-switches"><label><input type="checkbox" name="cut">登場カットとカメラを試す（視野65%）</label><label><input type="checkbox" name="defeated">01を討伐済みとして再生</label></div>'+
    '<div class="debug-audio"><label class="debug-select">操作する職<select name="role">'+
      roles.map(([id,r])=>'<option value="'+id+'">'+r.name+'</option>').join('')+'</select></label>'+
    '<label class="debug-select" title="全員の遺物と生命力">全員の初期装備・生命力<select name="power">'+
      powers.map(n=>'<option value="'+n+'">'+n+'%</option>').join('')+'</select></label></div>'+
    '<fieldset><legend>連れていく残響</legend><div class="debug-allies">'+roles.map(([id,r])=>
      '<label><input type="checkbox" name="ally" value="'+id+'">'+r.name+'</label>').join('')+'</div></fieldset>'+
    '<details class="gear-list debug-stats"><summary>自分の能力を調整（N・R・SR）</summary>'+statInputs()+'</details>'+
    '<details class="gear-list"><summary>ほかの遺物を調整</summary><div class="debug-gear">'+
      gearIds.filter(id=>!gear[id].series).map(id=>'<label>'+
        (gear[id].max===Infinity?countInput(id,label(id)):'<input type="checkbox" name="gear" value="'+id+'">')+
        relicIcon(gear[id].icon,gear[id].tier)+'<i class="rarity" data-tier="'+gear[id].tier+'">'+gear[id].tier+'</i><span>'+label(id)+
        (gear[id].name?'　'+gear[id].desc:'')+'</span></label>').join('')+'</div></details>'+
    '<div class="debug-switches"><label><input type="checkbox" name="secondForm">残刻の主を第二形態から開始</label>'+
    '<label><input type="checkbox" name="secondHalf">番人の体力を半分にして開始</label>'+
    '<label><input type="checkbox" name="showFloor">床境界を表示（足元が届く範囲）</label></div>'+
    '<div class="debug-audio"><label class="debug-select">効果音<select name="clip">'+
      Object.entries(sounds).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+
      '</select></label><button type="button" class="glass-action" id="debug-listen">試聴</button></div>'+
    '<div class="panel-actions"><button class="gold-action" type="submit">この条件で開始</button>'+
    (inBattle?'<button class="glass-action" type="button" data-action="back">戦闘に戻る</button>':'')+
    '<a class="plain-action" href="./index.html">通常版へ</a></div></form>';
}

export function bindForm(form,settings,start){
  const {position,role,power,secondForm,secondHalf,showFloor,course,view,cut,defeated}=form.elements;
  defeated.checked=!!settings.defeated;
  cut.checked=!!settings.cut;
  course.value=String(settings.course||0);view.value=String(viewPercent(settings.view));
  let single=settings.position;
  position.value=String(single);role.value=settings.role;
  secondForm.checked=settings.secondForm;power.value=String(settings.power);
  secondHalf.checked=settings.secondHalf;showFloor.checked=settings.showFloor;
  for(const box of form.querySelectorAll('[name="ally"]'))box.checked=settings.allies.includes(box.value);
  for(const box of form.querySelectorAll('[name="gear"]'))box.checked=!!settings.gear?.includes(box.value);
  const counts=[...form.querySelectorAll('[data-stat]')];
  const statCounts=()=>Object.fromEntries(counts.map(el=>[el.dataset.stat,Number(el.value)]));
  function refresh(){
    const owned=statCounts();
    for(const row of form.querySelectorAll('[data-series]')){
      const key=row.dataset.series,{count,total}=stack(owned,key);
      row.querySelector('output').textContent=(total?amount(key,total)+'　':'')+count+'枚';
    }
  }
  function setStats(cards){
    for(const el of counts)el.value=String(cards[el.dataset.stat]||0);
    refresh();
  }
  for(const el of counts)el.oninput=refresh;
  function updatePhase(){
    const rooms=courses[Number(course.value)-1];
    position.disabled=!!rooms;
    if(rooms)position.value=String(rooms[0]);
    const selected=ROOMS[Number(position.value)];
    const percent=Number(view.value);
    const path=rooms?rooms.map(i=>roomNumber(i)+'室 '+trialView(i,percent)+'%').join(' → '):'';
    form.querySelector('#trial-info').textContent=rooms?path+'　各室でHP全快・自動進行':
      selected.guardian||selected.rest?'番人・休息の部屋は視野100%で固定':'戦闘中も視野を変更できます';
    for(const input of view)input.disabled=!rooms&&(selected.guardian||selected.rest);
    for(const option of [secondForm,power]){
      option.disabled=selected.index!==ROOMS.length-1&&!rooms?.includes(ROOMS.length-1);
      option.parentElement.hidden=option.disabled;
    }
    if(secondForm.disabled)secondForm.checked=false;
    cut.disabled=(!rooms&&!selected.guardian)||secondForm.checked;
    cut.parentElement.hidden=cut.disabled;
    defeated.disabled=cut.disabled||!cut.checked||!(rooms?rooms.includes(4):selected.index===4);
    defeated.parentElement.hidden=defeated.disabled;
    if(power.disabled)power.value='0';
    secondHalf.disabled=!rooms&&!selected.guardian;
    if(secondHalf.disabled)secondHalf.checked=false;
  }
  updatePhase();
  cut.onchange=secondForm.onchange=updatePhase;
  const preset=statGear=>playerGear(Number(power.value),statGear).relics;
  setStats(preset(settings.statGear));
  let chosenView=!!settings.course||settings.view!==100;
  for(const input of view)input.onchange=()=>{chosenView=true;updatePhase();};
  course.onchange=()=>{
    if(!position.disabled)single=Number(position.value);
    if(course.value==='0')position.value=String(single);
    else if(!chosenView)view.value='80';
    const previous=power.value;
    updatePhase();
    if(previous!==power.value)setStats(preset());
  };
  position.onchange=()=>{
    const previous=power.value;
    updatePhase();
    if(previous!==power.value)setStats(preset());
  };
  power.onchange=()=>setStats(preset());
  form.onsubmit=event=>{
    event.preventDefault();
    start({course:Number(course.value),view:viewPercent(view.value),statGear:statCounts(),gear:new FormData(form).getAll('gear'),position:Number(position.value),role:role.value,allies:new FormData(form).getAll('ally'),
      power:Number(power.value),secondForm:!secondForm.disabled&&secondForm.checked,cut:!cut.disabled&&cut.checked,defeated:!defeated.disabled&&defeated.checked,
      secondHalf:!secondHalf.disabled&&secondHalf.checked,showFloor:showFloor.checked});
  };
}

export function setupTrialTools(root,pickView,moveTo){
  const tools=document.createElement('div');
  tools.className='trial-tools';
  tools.innerHTML='<div class="trial-buttons" role="group" aria-label="視野">'+
    views.map(v=>'<button type="button" data-view="'+v+'">'+v+'%</button>').join('')+
    '</div><div class="trial-route" role="group" aria-label="部屋へ移動"></div>';
  root.append(tools);
  const route=tools.querySelector('.trial-route'),options=tools.querySelectorAll('[data-view]');
  tools.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    if(button.dataset.view)pickView(Number(button.dataset.view));
    else if(button.dataset.leg!==undefined)moveTo(Number(button.dataset.leg));
  });
  return (settings,step)=>{
    const rooms=trialRooms(settings),position=rooms[step],room=ROOMS[position];
    const locked=room.guardian||room.rest;
    for(const option of options){
      const v=Number(option.dataset.view);
      option.disabled=!!locked;
      option.title=locked?'この部屋は100%固定':'通常戦の視野を'+v+'%に変更';
      option.setAttribute('aria-pressed',String(trialView(position,settings.view)===v));
    }
    route.hidden=rooms.length===1;
    route.innerHTML=rooms.map((i,n)=>'<button type="button" data-leg="'+n+'" aria-label="第'+(i+1)+'室 '+ROOMS[i].name+
      '"'+(n===step?' aria-current="step" disabled':'')+'>'+roomNumber(i)+(ROOMS[i].guardian?' ボス':'室')+'</button>').join('');
  };
}

export {dialogue,observerLast,previewFilm,screenings} from './screenings.mjs';

// Only the test page constructs this renderer. Animate the view on the
// portrait clock while the world stays on the guardian's first visible tick.
export class TrialRenderer extends FieldRenderer {
  arrivalFocus(battle,enemy){
    let last=0,width=this.canvas.width;
    return (time,duration)=>{
      const k=this.reduced?0:Math.min(1,time/.48,(duration-time)/.46);
      if(k===last&&width===this.canvas.width)return;
      last=k;width=this.canvas.width;
      const zoom=k*k*(3-2*k);
      this.focus=zoom?{
        x:battle.player.x+(enemy.x-battle.player.x)*zoom,
        y:H/2+10+(enemy.y+23-H/2)*zoom
      }:null;
      this.cameraRoom=null;
      this.setView(100-35*zoom,battle.age,false);
      this.draw(battle);
    };
  }
  positionCamera(b,player){
    super.positionCamera(b,this.focus||player);
  }
}
