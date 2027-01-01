import {HZ} from '../content/math.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {GUARDIAN_JOBS,roleArt} from './roles.mjs';
import {catalog,starIds} from './gear.mjs';
import {inheritanceFor,lifeStart} from './campaign.mjs';

// The ID, not the displayed name or its place in the book, is the save key.
const chapters={
  legacy:'残響',relics:'遺物',guardians:'番人',solo:'単独',trials:'挑戦'
};
const guardianNames=['零時を越えて','歯車が止まる日','星を探す瞳','引き潮','最後の鐘守'];
const soloNames=['一騎打ち','手伝い無用','ただ一人の観測者','凪を待たずに','最後の一騎'];
const pages={
  legacy:[
    ['echo','二人目の足音','初めて残響を残す','memory'],
    ['cross','すれ違いざま','回避で残響を横切り、交差斬りを放つ','crossfire'],
    ['rescue','灯火を絶やさず','魂灯のそばで残響を呼び戻す','lightning'],
    ['heir','形見を抱いて','一度に遺物を3種以上継承する','formation'],
    ['company','五人分の昨日','5職以上の残響をそろえる','chorus']
  ],
  relics:[
    ['bird','さえずりのあと','金鈴鳥を倒して部屋を突破する','bounty'],
    ['star','星をひとつ','星の遺物を装備する','comet'],
    ['pass','空に返した星','星降りの間で星の遺物だけを見送る','alone'],
    ['rare','稀代の一品','URの遺物を装備する','vessel'],
    ['ruthless','敵も味方も','UR＋「無慈悲の刃」を装備する','ruthless'],
    ['bounty','月満ちる夜','UR＋「満ちる月」を装備する','bounty']
  ],
  guardians:[
    ...GUARDIAN_JOBS.map(({tower,boss},i)=>[tower,guardianNames[i],boss+'を倒す']),
    ['memory','ふたりを見送って','星待ちの残影2体を倒してから観測者を倒す','mirror'],
    ['still','濡れない裾','自分がダメージを受けずに満ち潮の巫女を倒す','glide'],
    ['finish','託した一撃','残響が番人にとどめを刺す','execute']
  ],
  solo:[
    ...GUARDIAN_JOBS.map(({tower,boss},i)=>['solo-'+tower,soloNames[i],'残響を連れずに'+boss+'を倒す']),
    ['alone','ひとつの足音','残響を一度も連れずに踏破する','alone'],
    ['alone-hard','孤高の鐘守','ハードで残響を一度も連れずに踏破する','regicide']
  ],
  trials:[
    ['untouched','傷ひとつなく','自分がダメージを受けずに戦闘のある部屋を突破する','barrier'],
    ['swift','十秒の早業','通常戦を10秒以内に突破する','haste'],
    ['eight','九人の帰路','残響8人が戦える状態で残刻の主を倒す','command'],
    ['reclaim','奪い返した一秒','最終戦で時を奪い返す','reverse'],
    ['twice','二度鳴る鐘','最終戦を通算2回クリアする','timer'],
    ['reprise','逆さに響く鐘','ハードで全30室を踏破する','archive']
  ]
};
export const titles=Object.entries(pages).flatMap(([chapter,rows])=>
  rows.map(([id,name,task,art])=>({id,name,task,chapter,art})));
export const titleName=id=>titles.find(t=>t.id===id)?.name||'';
// Keep receipts for retired conditions outside the active collection. In
// particular, five echoes in any boss room never imply eight in the finale.
const retired=new Set(['reply','carry','trained','blade','ward','chime','weaver','smith','archer',
  'spear','conductor','blades','gears','both','stack','vigor','together','five','reunion']);
export function previousTitles(data){
  const old=[data?.retiredTitles,data?.titles].filter(Array.isArray).flat();
  return [...new Set(old.filter(id=>retired.has(id)))];
}

function buildTitles(ids,build){
  const {relics}=build,book=catalog(build);
  if(starIds.some(id=>relics[id]))ids.add('star');
  for(const id of Object.keys(relics)){
    if(!relics[id])continue;
    if(book[id]?.tier==='UR')ids.add('rare');
    if(book[id]?.tier==='UR+')ids.add(id);
  }
}

// At the retry entrance, before the first reward is taken, a new life can
// only own inherited gear. Later, even an exact match could be a new drop.
function restoreInheritance(ids,run){
  if(run.company.length===run.normalCount)return;
  const last=run.company.at(-1);
  if(!last||!['battle','reward'].includes(run.phase)||run.position!==lifeStart(run,last))return;
  const picks=Object.keys(run.relics);
  if(picks.length<3)return;
  const offer=inheritanceFor({...run,phase:'inherit'},run.role);
  if(!offer||picks.length>offer.limit||picks.some(id=>run.relics[id]!==1||!offer.items.includes(id)))return;
  ids.add('heir');
}

// Only recover feats provable from the checkpoint. A surviving echo is not
// proof of a rescue, nor is a full health bar proof of a flawless fight.
export function earnedTitles(savedIds,run,extra=[],restore=true){
  const ids=new Set(Array.isArray(savedIds)?savedIds:[]);
  for(const id of extra)ids.add(id);
  if(run){
    if(run.company.length)ids.add('echo');
    if(run.crosscuts)ids.add('cross');
    if(new Set(run.company.map(g=>g.role)).size>=5)ids.add('company');
    if(run.phase==='reward'&&run.bird)ids.add('bird');
    for(const {tower} of GUARDIAN_JOBS.slice(0,run.mastery))ids.add(tower);
    if(run.phase==='won'){
      if(run.reprise)ids.add('reprise');
      // newJob records whether the final guardian unlocked the last job on
      // THIS win. Loading the same ending twice is still a single clear.
      if(run.reprise||run.newJob===false)ids.add('twice');
      if(!run.company.length)ids.add(run.reprise?'alone-hard':'alone');
    }
    buildTitles(ids,run);
    if(restore){
      for(const g of run.company)buildTitles(ids,g);
      restoreInheritance(ids,run);
    }
  }
  return titles.filter(t=>ids.has(t.id)).map(t=>t.id);
}

export function battleTitles(b){
  const ids=[];
  if(b.room.rest||!['clear','fallen'].includes(b.phase))return ids;
  if(b.recall.used)ids.push('rescue');
  if(b.echoFinish)ids.push('finish');
  if(b.shadowsFirst)ids.push('memory');
  if(b.reclaims>0)ids.push('reclaim');
  if(b.phase==='clear'){
    if(!b.wasHit)ids.push('untouched');
    if(!b.room.guardian){
      if(b.age<=10*HZ)ids.push('swift');
    }else{
      if(!b.echoes.length)ids.push('solo-'+b.room.tower);
      if(!b.wasHit&&b.room.tower==='tide')ids.push('still');
      if(b.room.tower==='heart'&&b.echoes.filter(g=>g.pose).length===8)ids.push('eight');
    }
  }
  return ids;
}

const hints={reclaim:'失われた時を取り戻す',eight:'すべての仲間と最後の鐘を鳴らす',
  'alone-hard':'ひとりで最後の鐘の先へ',reprise:'最後の鐘の先で',
  ruthless:'まだ見ぬ刃を手にする',bounty:'まだ見ぬ月を手にする'};
function emblem(t){
  if(t.art)return relicIcon(t.art);
  const tower=t.id.replace(/^solo-/,'');
  return '<img loading="lazy" alt="" src="'+roleArt(tower==='heart'?'lord-1':'guardian-'+tower)+'">';
}
export function titleList(ids,cleared,equipped=''){
  const first=titles.find(t=>t.id===equipped)?.chapter||'legacy';
  let tabs='',lists='';
  for(const [key,label] of Object.entries(chapters)){
    const group=titles.filter(t=>t.chapter===key),active=key===first;
    const count=group.filter(t=>ids.includes(t.id)).length;
    tabs+='<button data-chapter="'+key+'" aria-pressed="'+active+'" aria-controls="page-'+key+'">'+label+
      '<small>'+count+' / '+group.length+'</small></button>';
    const rows=group.map(t=>{
      const earned=ids.includes(t.id),worn=t.id===equipped;
      const task=!earned&&!cleared&&hints[t.id]?hints[t.id]:t.task;
      const content='<span class="title-art">'+emblem(t)+'</span><span class="title-text"><b>'+
        (earned?t.name:'？？？')+'</b><small>'+task+'</small></span>';
      return earned?'<li class="earned"><button aria-pressed="'+worn+'" data-title="'+t.id+'">'+content+'</button></li>':
        '<li class="locked"><div>'+content+'</div></li>';
    }).join('');
    lists+='<ul id="page-'+key+'" aria-label="'+label+'"'+(active?'':' hidden')+'>'+rows+'</ul>';
  }
  return '<div class="honours"><div class="title-tabs" role="group" aria-label="分類">'+tabs+'</div>'+
    '<p class="title-hint">称号を選ぶと名乗れます。もう一度選ぶと外せます。</p>'+
    lists+'</div>';
}

export function titleNotice(fresh,total){
  if(!fresh.length)return '';
  const names=titles.filter(t=>fresh.includes(t.id)).map(t=>'<span>'+t.name+'</span>');
  return '<div class="title-notice" role="status"><small>'+(total===titles.length?'全称号達成':'称号獲得')+
    '</small><strong>'+names.join('')+'</strong></div>';
}
