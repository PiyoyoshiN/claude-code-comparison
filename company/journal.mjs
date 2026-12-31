import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {ROLES,availableRoles} from './roles.mjs';
import {fieldCompany,retryPosition} from './campaign.mjs';
import {gear,companySets,label,weights,starIds,amount,series,stack,upgrade,groupItems} from './gear.mjs';
import {SET_EFFECTS} from '../content/relics.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {clock} from '../ui/layout.mjs';

const regions=TOWERS.map(t=>({...t,rooms:ROOMS.filter(room=>room.tower===t.id)}));
const two=n=>String(n).padStart(2,'0');
const position=save=>save?.phase==='inherit'?retryPosition(save):save?.position??0;
const progress=save=>position(save)+Number(['reward','won'].includes(save?.phase));
export const checkpointStatus=save=>({inherit:'次の職を選択',reward:'遺物を選択',won:'全室踏破',battle:'戦闘中'})[save.phase];
const areaIndex=id=>regions.findIndex(t=>t.id===id);
export const scene=id=>'--district:'+areaIndex(id);

export function gearPreview(owned,id,book=gear,extra=[]){
  const {family}=book[id],count=companySets(owned,book)[family];
  if(count===undefined)return '';
  if(count>=3)return '揃い発動中　'+SET_EFFECTS[family];
  const projected={...owned,[id]:1};
  for(const key of extra)projected[key]=1;
  const after=companySets(projected,book)[family];
  if(after>=3)return '3種で発動　'+SET_EFFECTS[family];
  return '揃い　'+after+' / 3種　'+SET_EFFECTS[family];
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
  const present=ids.some(k=>!!owned[k]);
  const ranks=ids.map(k=>book[k].tier).join(' ');
  let info;
  if(key){
    const equipped=present?'<b>装備中 '+amount(key,stack(owned,key).total)+'　'+count+'枚</b>':'';
    info='<strong>'+series[key].title+'</strong>'+equipped+'<div class="gear-ranks">'+ids.map(k=>
      '<span data-rank="'+book[k].tier+'" data-owned="'+!!owned[k]+'">'+badge(book[k].tier)+
      amount(key,book[k].value)+(owned[k]?' ×'+owned[k]:'')+'</span>').join('')+'</div>';
  }else{
    info=badge(item.tier)+'<strong>'+label(id,book)+'</strong>'+(star?'<b>星降り</b>':item.tier==='UR+'?'<b>ハード限定</b>':'')+
      (count?'<b>装備中 Lv.'+count+'</b>':'')+(item.name?'<small>'+item.desc+'</small>':'');
  }
  return '<div class="gear-entry" data-star="'+star+'" data-tier="'+ranks+'" data-equipped="'+present+'">'+
    relicIcon(item.icon)+'<div>'+info+'</div></div>';
}
// The book is ordered by rarity, not the old material families. Keep the
// underlying family/set rules intact for existing builds and saves.
export function gearList(owned={},book=gear,standalone=false,cleared=false){
  const tiers=Object.keys(weights);
  const visible=Object.keys(book).filter(id=>cleared||book[id].tier!=='UR+');
  const groups=tiers.map(tier=>{
    if(tier==='UR+'&&!cleared){
      return '<section data-book-tier="UR+"><h3>UR＋</h3>'+
        Object.values(book).filter(x=>x.tier==='UR+').map(item=>
        '<div class="gear-entry locked-relic" data-tier="UR+" data-star="false" data-equipped="false">'+
        '<span class="locked-relic-art" aria-hidden="true">'+relicIcon(item.icon)+'</span><div><strong>？？？</strong><small>ノーマルクリア後に解放</small></div></div>').join('')+'</section>';
    }
    const ids=visible.filter(id=>book[id].tier===tier);
    const items=groupItems(ids,book);
    if(!items.length)return '';
    return '<section data-book-tier="'+tier+'"><h3>'+tier+'</h3>'+
      items.map(group=>entry(group,owned,book)).join('')+'</section>';
  }).join('');
  const filters=['全て',...tiers.filter(t=>cleared||t!=='UR+'),'星降り','所持'];
  const content='<div class="gear-filters">'+filters.map((key,i)=>
      '<button data-filter="'+key+'" aria-pressed="'+!i+'">'+key+'</button>').join('')+'</div>'+
    groups+'<p class="empty-gear" hidden>該当する遺物はありません。</p>';
  if(standalone)return '<div class="gear-list">'+content+'</div>';
  return '<details class="gear-list"><summary>能力図鑑</summary>'+content+'</details>';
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

export function mapDetails(save,index){
  const region=regions[index],done=progress(save);
  const cards=region.rooms.map(room=>{
    const here=save&&position(save)===room.index&&save.phase!=='won';
    const label=here?checkpointStatus(save):room.index<done?'踏破':room.rest?'休息':room.guardian?'番人':'';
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
    save?checkpointStatus(save)+'　／　'+(save.company.length+1)+'代目・'+ROLES[save.role].name:'未プレイ';
  return '<div class="atlas-banner landscape" style="'+scene(current.tower)+'">'+
    '<button class="room-index glass-action" data-area="'+areaIndex(current.tower)+'">部屋一覧　›</button><span>'+note+'</span><h3>'+
    two(current.index+1)+'　'+current.name+'</h3></div><dl class="record-grid">'+stats.map(([key,n])=>'<div><dt>'+key+'</dt><dd>'+n+'</dd></div>').join('')+
    '</dl>'+(save?'<p class="panel-copy">討伐 '+save.kills+'体　うち残響が倒した敵 '+save.echoKills+'体</p>':'');
}
