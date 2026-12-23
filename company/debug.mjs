import {gear,gearIds,label} from './gear.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {expedition,lifeStats,recordLife} from './campaign.mjs';
import {ROLES,GUARDIAN_JOBS} from './roles.mjs';
import {awakenLord} from './lord.mjs';

const upgrades='edge heart tempo vigor reach glide split edge tempo heart vigor spine fang spring reach brake glide heart tempo vigor ribbon edge heel arc reach coil'.split(' ');
const powers=[0,50,75,100];

export function settingsFor(search){
  const params=new URLSearchParams(search),form=params.get('lord');
  const finale=form==='1'||form==='2';
  return {position:finale?ROOMS.length-1:4,role:'blade',allies:finale?Object.keys(ROLES).filter(role=>role!=='conductor'):[],
    power:finale?75:0,secondForm:form==='2',secondHalf:finale&&params.get('half')==='1',showFloor:false};
}
export const initialSettings=settingsFor(globalThis.location?.search);
const sounds={
  hit:'命中 Ⅰ','hit-alt':'命中 Ⅱ','heavy-hit':'強撃の命中','echo-hit':'残響の命中',
  guard:'敵のガード','ward-hit':'護りの陣で防御',hurt:'被弾',kill:'敵の撃破',
  swing:'剣士・通常攻撃',heavy:'剣士・強撃',
  ...Object.fromEntries(Object.entries(ROLES).filter(([id])=>id!=='blade').map(([id,r])=>['attack-'+id,r.name+'・通常攻撃'])),
  dash:'回避',crosscut:'交差斬り',projectile:'敵弾の発射',
  'ally-down':'残響の離脱','ally-return':'魂灯からの復帰',relic:'遺物の装備',
  blade:ROLES.blade.skill,ward:ROLES.ward.skill,chime:ROLES.chime.skill,weaver:ROLES.weaver.skill,
  'phase-tower':'零時の番鐘・後半','phase-forge':'大歯車の番人・後半',
  'phase-sky':'天球儀の観測者・後半','phase-tide':'満ち潮の巫女・後半','guardian-fall':'番人の撃破'
};

function gearFor(power,index){
  // Round cumulative totals so 75% of 26 points alternates 20, 19, 20, 19…
  const target=upgrades.length*power/100;
  const count=Math.round((index+1)*target)-Math.round(index*target);
  const relics={};
  let vigor=0;
  for(const item of upgrades.slice(0,count)){
    if(item==='vigor')vigor++;
    else relics[item]=(relics[item]||0)+1;
  }
  return {vigor,relics};
}

export function createRun(settings){
  const run=expedition(412,settings.role,GUARDIAN_JOBS.length,settings.position);
  const power=settings.position===ROOMS.length-1&&powers.includes(settings.power)?settings.power:0;
  Object.assign(run,gearFor(power,0));
  for(const id of settings.gear||[])if(Object.hasOwn(gear,id))run.relics[id]=Math.min(gear[id].max,(run.relics[id]||0)+1);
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

export function formMarkup(inBattle){
  const options=TOWERS.map(tower=>'<optgroup label="'+tower.name+'">'+ROOMS.filter(r=>r.tower===tower.id).map(r=>
    '<option value="'+r.index+'">'+String(r.index+1).padStart(2,'0')+'　'+r.name+(r.guardian?'（番人）':r.rest?'（休息）':'')+'</option>'
  ).join('')+'</optgroup>').join('');
  const roles=Object.entries(ROLES);
  return '<form id="debug-form"><label class="debug-select">部屋<select name="position">'+options+'</select></label>'+
    '<div class="debug-audio"><label class="debug-select">操作する職<select name="role">'+
      roles.map(([id,r])=>'<option value="'+id+'">'+r.name+'</option>').join('')+'</select></label>'+
    '<label class="debug-select" title="全員の遺物と生命力">全員の従来装備・生命力<select name="power">'+
      powers.map(n=>'<option value="'+n+'">'+n+'%</option>').join('')+'</select></label></div>'+
    '<fieldset><legend>連れていく残響</legend><div class="debug-allies">'+roles.map(([id,r])=>
      '<label><input type="checkbox" name="ally" value="'+id+'">'+r.name+'</label>').join('')+'</div></fieldset>'+
    '<details class="gear-list"><summary>自分に遺物を追加（各1段階）</summary><div class="debug-gear">'+
      gearIds.map(id=>'<label><input type="checkbox" name="gear" value="'+id+'">'+
        '<i class="rarity" data-tier="'+gear[id].tier+'">'+gear[id].tier+'</i><span>'+label(id)+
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
  function updatePhase(){
    for(const option of [secondForm,power]){
      option.disabled=Number(position.value)!==ROOMS.length-1;
      option.parentElement.hidden=option.disabled;
    }
    if(secondForm.disabled){secondForm.checked=false;power.value='0';}
    secondHalf.disabled=!ROOMS[Number(position.value)].guardian;
    if(secondHalf.disabled)secondHalf.checked=false;
  }
  updatePhase();position.onchange=updatePhase;
  form.onsubmit=event=>{
    event.preventDefault();
    start({gear:new FormData(form).getAll('gear'),position:Number(position.value),role:role.value,allies:new FormData(form).getAll('ally'),
      power:Number(power.value),secondForm:!secondForm.disabled&&secondForm.checked,
      secondHalf:!secondHalf.disabled&&secondHalf.checked,showFloor:showFloor.checked});
  };
}
