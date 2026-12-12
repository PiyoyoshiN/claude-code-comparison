import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {floorOutline,PLAYER_RADIUS} from '../content/arenas.mjs';
import {expedition,recordLife} from './campaign.mjs';
import {ROLES,GUARDIAN_JOBS} from './roles.mjs';

export const initialSettings={position:4,role:'blade',allies:[],secondHalf:false,showFloor:false};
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

export function createRun(settings){
  const run=expedition(412,settings.role,GUARDIAN_JOBS.length,settings.position);
  run.company=settings.allies.map(role=>recordLife({...run,role}));
  return run;
}

export function prepareBattle(battle,settings){
  const boss=battle.enemies.find(e=>e.major);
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
    '<label class="debug-select">操作する職<select name="role">'+roles.map(([id,r])=>'<option value="'+id+'">'+r.name+'</option>').join('')+'</select></label>'+
    '<fieldset><legend>連れていく残響</legend><div class="debug-allies">'+roles.map(([id,r])=>
      '<label><input type="checkbox" name="ally" value="'+id+'">'+r.name+'</label>').join('')+'</div></fieldset>'+
    '<div class="debug-switches"><label><input type="checkbox" name="secondHalf">番人の体力を半分にして開始</label>'+
    '<label><input type="checkbox" name="showFloor">床境界を表示（足元が届く範囲）</label></div>'+
    '<div class="debug-audio"><label class="debug-select">効果音<select name="clip">'+
      Object.entries(sounds).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+
      '</select></label><button type="button" class="glass-action" id="debug-listen">試聴</button></div>'+
    '<div class="panel-actions"><button class="gold-action" type="submit">この条件で開始</button>'+
    (inBattle?'<button class="glass-action" type="button" data-action="back">戦闘に戻る</button>':'')+
    '<a class="plain-action" href="./inheritance.html">通常版へ</a></div></form>';
}

export function bindForm(form,settings,start){
  const {position,role,secondHalf,showFloor}=form.elements;
  position.value=String(settings.position);role.value=settings.role;
  secondHalf.checked=settings.secondHalf;showFloor.checked=settings.showFloor;
  for(const box of form.querySelectorAll('[name="ally"]'))box.checked=settings.allies.includes(box.value);
  function updatePhase(){
    secondHalf.disabled=!ROOMS[Number(position.value)].guardian;
    if(secondHalf.disabled)secondHalf.checked=false;
  }
  updatePhase();position.onchange=updatePhase;
  form.onsubmit=event=>{
    event.preventDefault();
    start({position:Number(position.value),role:role.value,allies:new FormData(form).getAll('ally'),
      secondHalf:!secondHalf.disabled&&secondHalf.checked,showFloor:showFloor.checked});
  };
}
