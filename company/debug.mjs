import {relicIcon} from '../ui/relics.mjs';
import {soundLabels as sounds} from './sound-list.mjs';
import {gear,gearIds,label,series,equip,amount,stack} from './gear.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {expedition,lifeStats,recordLife} from './campaign.mjs';
import {ROLES,GUARDIAN_JOBS} from './roles.mjs';
import {awakenLord} from './lord.mjs';

const upgrades='edge heart hasteR vigor reach glide split edge hasteSR heart vigor normalR fang spring reach brake glide heart hasteR vigor critR stride barrier stride coil crit'.split(' ');
const powers=[0,50,75,100];

export function settingsFor(search){
  const params=new URLSearchParams(search),form=params.get('lord');
  const finale=form==='1'||form==='2';
  return {position:finale?ROOMS.length-1:4,role:'blade',allies:finale?Object.keys(ROLES).filter(role=>role!=='conductor'):[],
    power:finale?75:0,secondForm:form==='2',secondHalf:finale&&params.get('half')==='1',showFloor:false};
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
    for(const id of Object.keys(relics))if(gear[id].series)delete relics[id];
    for(const id of statGear)if(gear[id]?.series)equip(relics,id);
  }
  return preset;
}

export function createRun(settings){
  const run=expedition(412,settings.role,GUARDIAN_JOBS.length,settings.position);
  const power=settings.position===ROOMS.length-1&&powers.includes(settings.power)?settings.power:0;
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

function statInputs(){
  return Object.entries(series).map(([key,s])=>
    '<div class="debug-stat" data-series="'+key+'"><strong>'+relicIcon(key)+s.title+'</strong><output></output>'+
    s.ids.map(id=>{
      const {tier,value}=gear[id];
      return '<label><i class="rarity" data-tier="'+tier+'">'+tier+'</i>'+amount(key,value)+
        '<select data-stat="'+id+'" aria-label="'+s.title+' '+tier+'の枚数">'+
        Array.from({length:s.max+1},(_,n)=>'<option value="'+n+'">'+n+'枚</option>').join('')+
        '</select></label>';
    }).join('')+'</div>').join('');
}

export function formMarkup(inBattle){
  const options=TOWERS.map(tower=>'<optgroup label="'+tower.name+'">'+ROOMS.filter(r=>r.tower===tower.id).map(r=>
    '<option value="'+r.index+'">'+String(r.index+1).padStart(2,'0')+'　'+r.name+(r.guardian?'（番人）':r.rest?'（休息）':'')+'</option>'
  ).join('')+'</optgroup>').join('');
  const roles=Object.entries(ROLES);
  return '<form id="debug-form"><label class="debug-select">部屋<select name="position">'+options+'</select></label>'+
    '<div class="debug-audio"><label class="debug-select">操作する職<select name="role">'+
      roles.map(([id,r])=>'<option value="'+id+'">'+r.name+'</option>').join('')+'</select></label>'+
    '<label class="debug-select" title="全員の遺物と生命力">全員の初期装備・生命力<select name="power">'+
      powers.map(n=>'<option value="'+n+'">'+n+'%</option>').join('')+'</select></label></div>'+
    '<fieldset><legend>連れていく残響</legend><div class="debug-allies">'+roles.map(([id,r])=>
      '<label><input type="checkbox" name="ally" value="'+id+'">'+r.name+'</label>').join('')+'</div></fieldset>'+
    '<details class="gear-list debug-stats"><summary>自分の能力を調整（N・R・SR）</summary>'+statInputs()+'</details>'+
    '<details class="gear-list"><summary>ほかの遺物を追加（各1枚）</summary><div class="debug-gear">'+
      gearIds.filter(id=>!gear[id].series).map(id=>'<label><input type="checkbox" name="gear" value="'+id+'">'+
        relicIcon(gear[id].icon)+'<i class="rarity" data-tier="'+gear[id].tier+'">'+gear[id].tier+'</i><span>'+label(id)+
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
  const {position,role,power,secondForm,secondHalf,showFloor}=form.elements;
  position.value=String(settings.position);role.value=settings.role;
  secondForm.checked=settings.secondForm;power.value=String(settings.power);
  secondHalf.checked=settings.secondHalf;showFloor.checked=settings.showFloor;
  for(const box of form.querySelectorAll('[name="ally"]'))box.checked=settings.allies.includes(box.value);
  for(const box of form.querySelectorAll('[name="gear"]'))box.checked=!!settings.gear?.includes(box.value);
  const rows=[...form.querySelectorAll('[data-series]')];
  function refresh(row){
    const key=row.dataset.series,max=series[key].max;
    const inputs=row.querySelectorAll('[data-stat]');
    const owned=Object.fromEntries([...inputs].map(el=>[el.dataset.stat,Number(el.value)]));
    const {count,total}=stack(owned,key);
    row.querySelector('output').textContent=(total?amount(key,total)+'　':'')+count+'/'+max+'枚';
    for(const el of inputs){
      const available=max-count+Number(el.value);
      for(const option of el.options)option.disabled=Number(option.value)>available;
    }
  }
  function setStats(cards){
    for(const row of rows){
      for(const el of row.querySelectorAll('[data-stat]'))el.value=String(cards[el.dataset.stat]||0);
      row.onchange=()=>refresh(row);
      refresh(row);
    }
  }
  function updatePhase(){
    for(const option of [secondForm,power]){
      option.disabled=Number(position.value)!==ROOMS.length-1;
      option.parentElement.hidden=option.disabled;
    }
    if(secondForm.disabled){secondForm.checked=false;power.value='0';}
    secondHalf.disabled=!ROOMS[Number(position.value)].guardian;
    if(secondHalf.disabled)secondHalf.checked=false;
  }
  updatePhase();
  const preset=statGear=>playerGear(Number(power.value),statGear).relics;
  setStats(preset(settings.statGear));
  position.onchange=()=>{
    const previous=power.value;
    updatePhase();
    if(previous!==power.value)setStats(preset());
  };
  power.onchange=()=>setStats(preset());
  form.onsubmit=event=>{
    event.preventDefault();
    const statGear=[...form.querySelectorAll('[data-stat]')].flatMap(el=>Array(Number(el.value)).fill(el.dataset.stat));
    start({statGear,gear:new FormData(form).getAll('gear'),position:Number(position.value),role:role.value,allies:new FormData(form).getAll('ally'),
      power:Number(power.value),secondForm:!secondForm.disabled&&secondForm.checked,
      secondHalf:!secondHalf.disabled&&secondHalf.checked,showFloor:showFloor.checked});
  };
}
