import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {ROLES,availableRoles,GUARDIAN_JOBS} from './roles.mjs';
import {fieldCompany,retryPosition,mayHaveBird,companyFoes} from './campaign.mjs';
import {gear,companySets,label,weights,starIds,amount,series,stack,upgrade,groupItems} from './gear.mjs';
import {FAMILIES,SET_EFFECTS} from '../content/relics.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {clock} from '../ui/layout.mjs';
import {SECOND_FORM_NAME} from './lord.mjs';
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
const guardians={
  boss:{attacks:'突進・扇状弾・全方位弾',tell:'床の帯は突進の通り道。放射状に光が広がると、弾が一斉に飛ぶ。',counter:'突進は帯を横切ってかわす。弾が広がるまで距離を取り、すき間を抜けよう。'},
  axle:{attacks:'歯車落下・歯車投げ',tell:'赤い円に大歯車が落ちる。続けて小さな歯車が八枚飛んでくる。',counter:'円が出たらすぐに外へ。続く歯車は横へ動きながらかわそう。'},
  observer:{attacks:'眼光・星の輪',tell:'目から光線が伸びたあと、大きさの異なる光の輪が次々に現れる。',counter:'光線を横へかわし、輪の縁から離れよう。輪の中心も安全地帯になる。'},
  priestess:{attacks:'三連波・時止め',tell:'横一列の波が三度押し寄せる。足元の時計が小さくなると時間が止まる。',counter:'波に向かって回避しよう。時止めは金色の目盛りが消える瞬間に回避を合わせる。'},
  lord:{attacks:'断刻の針・時の取り立て・逆巻く時牢・十二時の蝕',
    tell:'床の赤い帯や輪が金色に変わると攻撃が迫る。足跡に時計が開いたら、その場を離れよう。',
    counter:'時牢の外輪が光るまで内側で待ち、外輪の攻撃が終わったらすぐ外へ抜けよう。',
    second:{name:SECOND_FORM_NAME,attacks:'永劫回帰・十二時の蝕',
      tell:'放射光は二撃目で向きが変わる。体力が半分になると、現在、1秒前、2秒前の位置へ順に針が走る。',
      counter:'針が走る帯を横へ抜けよう。残り体力が半分以下のとき、動きを止められるのは時織師の「針止め」の0.2秒だけ。'}}
};
// Defeated guardians already unlock the next profession, including in old saves.
export function guideNotes(mastery=0){
  const notes={...companyNotes};
  GUARDIAN_JOBS.forEach(({tower},i)=>{
    const kind=regions.find(r=>r.id===tower).rooms.find(r=>r.guardian).foes[0];
    const locked=i>=mastery;
    notes[kind]={guardian:true,locked,row:2*Object.keys(ROLES).length+i,...(locked?{}:guardians[kind])};
  });
  return notes;
}
const two=n=>String(n).padStart(2,'0');
const position=save=>save?.phase==='inherit'?retryPosition(save):save?.position??0;
const progress=save=>position(save)+Number(['reward','won'].includes(save?.phase));
const status=save=>({inherit:'次の職を選択',reward:'遺物を選択',won:'全室踏破',battle:'遠征中'})[save.phase];
export const scene=id=>'--district:'+regions.findIndex(t=>t.id===id);

export function gearPreview(owned,id,book=gear,extra=[]){
  const {family}=book[id],count=companySets(owned,book)[family];
  if(count===undefined)return FAMILIES[family]+'の遺物';
  if(count>=3)return FAMILIES[family]+'の揃い発動中';
  const projected={...owned,[id]:1};
  for(const key of extra)projected[key]=1;
  const after=companySets(projected,book)[family];
  if(after>=3)return FAMILIES[family]+'が3種揃う　'+SET_EFFECTS[family];
  return FAMILIES[family]+'の揃い　'+after+' / 3種';
}
export const badge=tier=>'<i class="rarity" data-tier="'+tier+'">'+tier+'</i>';
function progressFor(owned,id,book){
  const {series:key,max}=book[id],change=upgrade(owned,id,book);
  if(max===1||!change)return '';
  const {count,total,after}=change;
  if(key&&count)return amount(key,total)+' → '+amount(key,after);
  if(!count)return max===Infinity?'':'Lv.1 / '+max;
  return 'Lv.'+count+' → '+(count+1);
}
// Even on a simultaneous reward, show the cost before the player commits.
const tradeoffs={
  blood:'直撃2倍、最大HP半減',engine:'固有技待ち−40%、発動時にHP消費',
  glassTower:'全員の与ダメージ＋60%、被ダメージ＋30%',ruthless:'必中・確定会心、味方も貫通'
};
export function bonusLabel(owned,id,book=gear){
  if(tradeoffs[id])return label(id,book)+'（'+tradeoffs[id]+'）';
  const progress=book[id].series?progressFor(owned,id,book):'';
  return label(id,book)+(progress?'（'+progress+'）':'');
}
function rewardItem(owned,id,book,guaranteed){
  const {tier,name,desc,icon}=book[id];
  return '<span class="reward-art">'+relicIcon(icon)+'</span><span class="reward-body">'+
    '<span class="reward-meta">'+badge(tier)+'<em>'+progressFor(owned,id,book)+'</em></span>'+
    '<strong class="'+(name?'named':'plain')+'">'+label(id,book)+'</strong>'+
    (name?'<small>'+desc+'</small>':'')+
    '<small class="set-info">'+gearPreview(owned,id,book,guaranteed)+'</small></span>';
}
export function rewardCard(owned,id,extra,fallback,book=gear,guaranteed=extra){
  const group=[id,...extra],multi=extra.length||fallback;
  const button='<button class="choice-btn'+(multi?' reward-pack':'')+'" data-item="'+id+'" data-tier="'+book[id].tier+'">';
  if(!multi)return button+rewardItem(owned,id,book,guaranteed)+'</button>';
  // Each offer is still a single choice. Never count a replaceable slot as guaranteed.
  const cell=(key,conditional=false)=>'<span class="reward-cell'+(conditional?' star-alternative':'')+
    '" data-reward-id="'+key+'" data-tier="'+book[key].tier+'">'+
    (conditional?'<span class="star-condition">星を見送る場合</span>':'')+
    rewardItem(owned,key,book,group)+'</span>';
  return button+(extra.length?'<span class="bonus-loot">同時に獲得　'+group.length+'個</span>':'')+
    '<span class="reward-stack">'+group.map(key=>cell(key)).join('')+
    (fallback?cell(fallback,true):'')+'</span></button>';
}

function entry(ids,owned,book){
  const id=ids[0],item=book[id],key=item.series,star=starIds.includes(id);
  const count=key?stack(owned,key).count:owned[id];
  const ranks=ids.map(k=>book[k].tier).join(' ');
  let info;
  if(key){
    const equipped=count?'<b>装備中 '+amount(key,stack(owned,key).total)+'　'+count+'枚</b>':'';
    info='<strong>'+series[key].title+'</strong>'+equipped+'<div class="gear-ranks">'+ids.map(k=>
      '<span data-rank="'+book[k].tier+'" data-owned="'+!!owned[k]+'">'+badge(book[k].tier)+
      amount(key,book[k].value)+(owned[k]?' ×'+owned[k]:'')+'</span>').join('')+'</div>';
  }else{
    info=badge(item.tier)+'<strong>'+label(id,book)+'</strong>'+(star?'<b>星降り</b>':item.tier==='UR+'?'<b>ハード限定</b>':'')+
      (count?'<b>装備中 Lv.'+count+'</b>':'')+(item.name?'<small>'+item.desc+'</small>':'');
  }
  return '<div class="gear-entry" data-star="'+star+'" data-tier="'+ranks+'" data-equipped="'+!!count+'">'+
    relicIcon(item.icon)+'<div>'+info+'</div></div>';
}
export function gearList(owned={},book=gear,standalone=false){
  const rows=groupItems(Object.keys(book),book);
  const groups=Object.keys(FAMILIES).map(family=>{
    const items=rows.filter(ids=>book[ids[0]].family===family);
    const count=items.filter(ids=>ids.some(id=>owned[id])).length;
    const effect=family in companySets(owned,book)?(count>=3?'発動中':'3種で')+'　'+SET_EFFECTS[family]:'';
    return '<section><h3>'+FAMILIES[family]+'　'+count+' / '+items.length+'<span>'+effect+'</span></h3>'+
      items.map(ids=>entry(ids,owned,book)).join('')+'</section>';
  }).join('');
  const content='<div class="gear-filters">'+['全て',...Object.keys(weights),'星降り','所持'].map((key,i)=>
      '<button data-filter="'+key+'" aria-pressed="'+!i+'">'+key+'</button>').join('')+'</div>'+
    groups+'<p class="empty-gear" hidden>該当する遺物はありません。</p>';
  if(standalone)return '<div class="gear-list">'+content+'</div>';
  return '<details class="gear-list"><summary>能力図鑑　全'+rows.length+'種</summary>'+content+'</details>';
}

export function filterGear(button){
  const list=button.closest('.gear-list'),filter=button.dataset.filter;
  for(const option of list.querySelectorAll('[data-filter]'))option.setAttribute('aria-pressed',String(option===button));
  for(const row of list.querySelectorAll('.gear-entry')){
    row.hidden=filter==='所持'?row.dataset.equipped!=='true':filter==='星降り'?row.dataset.star!=='true':
      filter!=='全て'&&!row.dataset.tier.split(' ').includes(filter);
    for(const card of row.querySelectorAll('[data-rank]')){
      card.hidden=filter==='所持'?card.dataset.owned!=='true':filter!=='全て'&&card.dataset.rank!==filter;
    }
  }
  for(const group of list.querySelectorAll('section'))group.hidden=!group.querySelector('.gear-entry:not([hidden])');
  list.querySelector('.empty-gear').hidden=!!list.querySelector('section:not([hidden])');
}

export function renderMap(save){
  const done=progress(save);
  const current=save?.phase==='won'?-1:position(save);
  document.getElementById('progress').textContent=done+' / '+ROOMS.length+' 室踏破';
  document.getElementById('record-depth').textContent=save&&save.phase!=='won'?status(save):'';
  document.getElementById('route-title').parentElement.style.setProperty('--progress',100*done/ROOMS.length+'%');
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
  const cards=region.rooms.map(room=>{
    const here=save&&position(save)===room.index&&save.phase!=='won';
    const label=here?status(save):room.index<done?'踏破':room.rest?'休息':room.guardian?'番人':'';
    return '<li '+(here?'aria-current="step"':'')+'><b>'+two(room.index+1)+'</b><span>'+room.name+'</span><em>'+label+'</em></li>';
  }).join('');
  return '<div class="atlas-banner landscape" style="'+scene(region.id)+'"><span>第'+(index+1)+'地域</span>'+
    '<h3>'+region.name+'</h3></div><ol class="room-list">'+cards+'</ol>';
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
