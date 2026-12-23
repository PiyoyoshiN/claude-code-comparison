import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {ROLES,GUARDIAN_JOBS,availableRoles} from './roles.mjs';
import {fieldCompany,gearIds,retryPosition,mayHaveBird,companyFoes} from './campaign.mjs';
import {gear,companySets,label,weights,starIds} from './gear.mjs';
import {FAMILIES,SET_EFFECTS} from '../content/relics.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {clock} from '../ui/layout.mjs';
import {drawVisitor} from './star-art.mjs';

const regions=TOWERS.map(t=>({...t,rooms:ROOMS.filter(room=>room.tower===t.id)}));
// These enemies have different attacks when the echoes act independently.
export const guideFoes=room=>mayHaveBird(room)?[...companyFoes(room),'goldwing']:companyFoes(room);
function visitorPortrait(canvas,ready){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);
  drawVisitor(c,{kind:canvas.dataset.specimen,x:22,y:32,r:6,variant:0,angle:0,mode:ready?'tell':'idle'},ready?5:13,false);
}
export const companyNotes={
  goldwing:{portrait:visitorPortrait,attacks:'扇状弾・突進',
    tell:'金色の翼を広げ、扇状に弾を放つ。まっすぐな帯が伸びたら突進の合図。',
    counter:'弾のすき間へ抜け、突進は横へかわす。倒すと部屋を出るときに遺物がひとつ増える。'},
  memory:{portrait:visitorPortrait,attacks:'星の光線',
    tell:'かつて誰かのために星に願った人々の面影。両手に光が集まり、足元に細い線が伸びる。',
    counter:'光の線は一度決まると動かない。横へ離れるか、光を放つ前に残影を倒そう。'},
  eater:{attacks:'噛みつき',tell:'近くの鐘守や残響に寄り、足を止めて噛みつく。',counter:'足元に赤い扇が出たら距離を取ろう。仲間を狙っているときは横から攻撃できる。'},
  greater:{attacks:'噛みつき',tell:'刻盤を抱えた時喰いの大物。間合いに入ると正面に噛みつく。',counter:'通常の時喰いより体力が多い。残響と挟み、狙われた側が一歩退こう。'},
  shade:{attacks:'突進・薙ぎ払い',tell:'赤い帯に沿って突進し、次は正面を大きく薙ぎ払う。',counter:'突進を横へかわそう。次の赤い扇の外から背後に回り込める。'}
};
const two=n=>String(n).padStart(2,'0');
const position=save=>save?.phase==='inherit'?retryPosition(save):save?.position??0;
const progress=save=>position(save)+Number(['reward','won'].includes(save?.phase));
const status=save=>({inherit:'次の職を選択',reward:'遺物を選択',won:'全室踏破',battle:'遠征中'})[save.phase];
export const scene=id=>'--district:'+regions.findIndex(t=>t.id===id);

const collections=Object.keys(FAMILIES).map(family=>({
  family,items:gearIds.filter(id=>gear[id].family===family)
}));

export function gearPreview(owned,id){
  const {family}=gear[id],count=companySets(owned)[family];
  if(count===undefined)return FAMILIES[family]+'の遺物';
  if(count>=3)return FAMILIES[family]+'の揃い発動中';
  if(count===2&&!owned[id])return FAMILIES[family]+'が3種揃う　'+SET_EFFECTS[family];
  return FAMILIES[family]+'の揃い　'+(count+(owned[id]?0:1))+' / 3種';
}
export const badge=tier=>'<i class="rarity" data-tier="'+tier+'">'+tier+'</i>';
export function rewardCard(owned,id,extra){
  const {tier,name,desc,icon,max}=gear[id],level=owned[id]||0;
  const progress=max===1?'':level?'Lv.'+level+' → '+(level+1):'Lv.1 / '+max;
  return '<button class="choice-btn" data-item="'+id+'" data-tier="'+tier+'">'+
    '<div class="reward-art">'+relicIcon(icon)+'</div><span class="reward-body">'+
    '<span class="reward-meta">'+badge(tier)+'<em>'+progress+'</em></span>'+
    '<strong class="'+(name?'named':'plain')+'">'+label(id)+'</strong>'+
    (name?'<small>'+desc+'</small>':'')+
    '<small class="set-info">'+gearPreview(owned,id)+'</small>'+
    (extra.length?'<small class="bonus-loot">同時に獲得'+extra.map(x=>
      '<span>'+badge(gear[x].tier)+label(x)+(gear[x].name?'　'+gear[x].desc:'')+'</span>').join('')+'</small>':'')+
    '</span></button>';
}

export function gearList(owned={}){
  const groups=collections.map(({family,items})=>{
    const count=items.filter(id=>owned[id]).length;
    const effect=family in companySets(owned)?(count>=3?'発動中':'3種で')+'　'+SET_EFFECTS[family]:'';
    return '<section><h3>'+FAMILIES[family]+'　'+count+' / '+items.length+'<span>'+effect+'</span></h3>'+
      items.map(id=>{
        const item=gear[id];
        const star=starIds.includes(id);
        return '<div class="gear-entry" data-star="'+star+'" data-tier="'+item.tier+'" data-equipped="'+!!owned[id]+'">'+relicIcon(item.icon)+
          '<div>'+badge(item.tier)+'<strong>'+label(id)+'</strong>'+(star?'<b>星降り</b>':'')+
          (owned[id]?'<b>装備中 Lv.'+owned[id]+'</b>':'')+(item.name?'<small>'+item.desc+'</small>':'')+'</div></div>';
      }).join('')+'</section>';
  }).join('');
  return '<details class="gear-list"><summary>能力図鑑　全'+gearIds.length+'種</summary>'+
    '<div class="gear-filters">'+['全て',...Object.keys(weights),'星降り','所持'].map((key,i)=>
      '<button data-filter="'+key+'" aria-pressed="'+!i+'">'+key+'</button>').join('')+'</div>'+
    groups+'<p class="empty-gear" hidden>該当する遺物はありません。</p></details>';
}

export function filterGear(button){
  const list=button.closest('.gear-list'),filter=button.dataset.filter;
  for(const option of list.querySelectorAll('[data-filter]'))option.setAttribute('aria-pressed',String(button===option));
  for(const row of list.querySelectorAll('.gear-entry')){
    row.hidden=filter==='所持'?row.dataset.equipped!=='true':filter==='星降り'?row.dataset.star!=='true':filter!=='全て'&&row.dataset.tier!==filter;
  }
  for(const group of list.querySelectorAll('section'))group.hidden=!group.querySelector('.gear-entry:not([hidden])');
  list.querySelector('.empty-gear').hidden=!!list.querySelector('section:not([hidden])');
}

export function renderMap(save){
  const done=progress(save);
  const current=save?.phase==='won'?-1:position(save);
  document.getElementById('progress').textContent=done+' / '+ROOMS.length+' 室踏破';
  document.getElementById('record-depth').textContent=save?status(save):'';
  document.getElementById('route').innerHTML=regions.map((t,i)=>{
    const a=t.rooms[0].index,b=t.rooms.at(-1).index;
    const here=current>=a&&current<=b;
    const state=done>b?'踏破':here?save?'現在地':'出発地':'';
    return '<button class="route-stop landscape" data-area="'+i+'" style="'+scene(t.id)+'" '+
      (here?'aria-current="step"':'')+'><span class="route-range">'+two(a+1)+' – '+two(b+1)+'</span>'+
      '<span class="stop-name"><canvas data-icon="'+t.mark+'" data-ink="'+t.accent+'" aria-hidden="true"></canvas>'+
      '<strong>'+t.short+'</strong></span>'+(state?'<small>'+state+'</small>':'')+'</button>';
  }).join('');
}

export function mapDetails(save,index){
  const region=regions[index],done=progress(save);
  const job=GUARDIAN_JOBS.find(j=>j.tower===region.id);
  const cards=region.rooms.map(room=>{
    const here=save&&position(save)===room.index&&save.phase!=='won';
    const label=here?status(save):room.index<done?'踏破':room.rest?'休息':room.guardian?'番人':'';
    return '<li '+(here?'aria-current="step"':'')+'><b>'+two(room.index+1)+'</b><span>'+room.name+'</span><em>'+label+'</em></li>';
  }).join('');
  return '<div class="atlas-banner landscape" style="'+scene(region.id)+'"><span>第'+(index+1)+'地域</span>'+
    '<h3>'+region.name+'</h3></div><ol class="room-list">'+cards+'</ol>'+
    '<p class="region-reward"><i class="gem bell"></i>'+job.boss+'を倒すと、'+ROLES[job.role].name+'が解放されます。</p>';
}

export function report(save){
  const stats=[['踏破した部屋',progress(save)+' / '+ROOMS.length],['解放した職',availableRoles(save?.mastery||0).length+' / 8'],
    ['出撃残響',(save?fieldCompany(save).length:0)+'人'],['戦闘時間',clock(save?.ticks||0)]];
  const current=ROOMS[position(save)];
  const note=save?.phase==='inherit'?'次の職を選択　／　第'+(save.company.length+1)+'代の出発地点':
    save?status(save)+'　／　'+(save.company.length+1)+'代目・'+ROLES[save.role].name:'最初の遠征はここから始まります。';
  return '<div class="atlas-banner landscape" style="'+scene(current.tower)+'"><span>'+note+'</span><h3>'+
    two(current.index+1)+'　'+current.name+'</h3></div><dl class="record-grid">'+stats.map(([key,n])=>'<div><dt>'+key+'</dt><dd>'+n+'</dd></div>').join('')+
    '</dl>'+(save?'<p class="panel-copy">討伐 '+save.kills+'体　うち残響が倒した敵 '+save.echoKills+'体</p>':'');
}
