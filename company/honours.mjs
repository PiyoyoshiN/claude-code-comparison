import {HZ} from '../content/math.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {GUARDIAN_JOBS,roleArt} from './roles.mjs';
import {catalog,companySets,series,stack,starIds} from './gear.mjs';
import {dodgeLevel,inheritanceFor,lifeStart} from './campaign.mjs';

// The ID, not the displayed name or its place in the book, is the save key.
const chapters={
  legacy:'継承',jobs:'職技',relics:'遺物',guardians:'番人',trials:'挑戦'
};
const guardianNames=['零時を越えて','歯車の合間','星を探す瞳','潮の引く頃','最後の鐘守'];
const pages={
  legacy:[
    ['echo','二人目の足音','初めて残響を残す','memory'],
    ['reply','返り鐘','残響が敵を倒す','openingEcho'],
    ['cross','すれ違いざま','回避で残響を横切り、交差斬りを放つ','crossfire'],
    ['rescue','灯を絶やさず','魂灯のそばで残響を呼び戻す','lightning'],
    ['carry','手渡し','同じ職の残響から遺物を継承する','relay'],
    ['heir','両手いっぱい','一度に遺物を3種以上継承する','formation'],
    ['trained','身に染みた歩幅','残響の回避をLv.5まで育てる','swift'],
    ['company','五人分の昨日','ひとつの遠征で5職の残響をそろえる','chorus']
  ],
  jobs:[
    ['blade','月は一太刀','剣士の円月斬で敵を2体以上巻き込む'],
    ['ward','ここは通さない','盾衛の護りの陣で攻撃を防ぐ'],
    ['chime','きみに届け','鐘術師の癒しの鐘で残響を回復する'],
    ['weaver','番人の一時休み','時織師の針止めで番人を止める'],
    ['smith','一打二役','鍛冶師の炉心打ちで敵を2体以上巻き込む'],
    ['archer','星を射る','星弓士の流星三連で番人にダメージを与える'],
    ['spear','波打ち際','潮槍士の潮返しで敵弾を消す'],
    ['conductor','せーの、で響け','指揮者の一斉奏に残響が3人以上参加する']
  ],
  relics:[
    ['blades','刃こぼれ知らず','刃の遺物を異なる3種そろえる','edge'],
    ['gears','噛み合う音','歯車の遺物を異なる3種そろえる','coil'],
    ['both','時計仕掛けの剣','刃と歯車の遺物をそれぞれ異なる3種集める','split'],
    ['stack','もう一枚だけ','同じ基礎能力を3枚重ねる（N・R・SR混在可）','combo'],
    ['bird','さえずりのあと','金鈴鳥を倒して部屋を突破する','bounty'],
    ['star','星をひとつ','星の遺物を装備する','comet'],
    ['pass','空に返した星','星降りの間で星の遺物だけを見送る','alone'],
    ['rare','掘り出し物','UR以上の遺物を装備する','vessel']
  ],
  guardians:[
    ...GUARDIAN_JOBS.map(({tower,boss},i)=>[tower,guardianNames[i],boss+'を倒す']),
    ['memory','ふたりを見送って','星待ちの残影2体を倒してから観測者を倒す','mirror'],
    ['still','濡れない裾','自分がダメージを受けずに満ち潮の巫女を倒す','glide'],
    ['finish','とどめは任せた','残響が番人にとどめを刺す','execute'],
    ['solo-tower','鐘はひとりで','残響を同行させず零時の番鐘を倒す','edge'],
    ['solo-forge','手伝い無用','残響を同行させず大歯車を倒す','giant'],
    ['solo-sky','ひとつの眼で','残響を同行させず天球儀の観測者を倒す','mirror'],
    ['solo-tide','潮にひとり','残響を同行させず満ち潮の巫女を倒す','glide'],
    ['solo-heart','最後までひとり','残響を同行させず残刻の主を倒す','heart']
  ],
  trials:[
    ['vigor','脈打つ鐘','ひとつの命で生命力を＋3まで育てる','heart'],
    ['untouched','傷ひとつなく','自分がダメージを受けずに通常戦を突破する','barrier'],
    ['swift','十秒の早業','通常戦を10秒以内に突破する','haste'],
    ['together','点呼、よし','残響が5人以上生きている状態で番人の部屋を突破する','command'],
    ['reclaim','この一秒は私のもの','最終戦で時を奪い返す','reverse'],
    ['five','五度目の正直','最終戦の一戦で時を5回奪い返す','timer'],
    ['reunion','おかえり','残響消去から15秒しのぎ、仲間の帰還を迎える','oath'],
    ['reprise','逆さに響く鐘','ハードで全30室を踏破する','archive']
  ]
};
export const titles=Object.entries(pages).flatMap(([chapter,rows])=>
  rows.map(([id,name,task,art])=>({id,name,task,chapter,art})));
export const titleName=id=>titles.find(t=>t.id===id)?.name||'';
const jobId=role=>role==='tide'?'spear':role; // tide already belongs to the fourth guardian.

function buildTitles(ids,build){
  const {relics}=build,book=catalog(build);
  const {blade,gear}=companySets(relics,book);
  if(blade>=3)ids.add('blades');
  if(gear>=3)ids.add('gears');
  if(blade>=3&&gear>=3)ids.add('both');
  if(build.gearVersion===2&&Object.keys(series).some(key=>stack(relics,key).count>=3))ids.add('stack');
  if(starIds.some(id=>relics[id]))ids.add('star');
  if(Object.keys(relics).some(id=>relics[id]&&['UR','UR+'].includes(book[id]?.tier)))ids.add('rare');
  if(build.vigor>=3)ids.add('vigor');
}

// At the retry entrance, before the first reward is taken, a new life can
// only own inherited gear. Later, even an exact match could be a new drop.
function restoreInheritance(ids,run){
  if(run.company.length===run.normalCount)return;
  const last=run.company.at(-1);
  if(!last||!['battle','reward'].includes(run.phase)||run.position!==lifeStart(run,last))return;
  const picks=Object.keys(run.relics);
  if(!picks.length)return;
  const offer=inheritanceFor({...run,phase:'inherit'},run.role);
  if(!offer||picks.length>offer.limit||picks.some(id=>run.relics[id]!==1||!offer.items.includes(id)))return;
  ids.add('carry');
  if(picks.length>=3)ids.add('heir');
}

// Only recover feats provable from the checkpoint. A surviving echo is not
// proof of a rescue, nor is a full health bar proof of a flawless fight.
export function earnedTitles(savedIds,run,extra=[],restore=true){
  const ids=new Set(Array.isArray(savedIds)?savedIds:[]);
  for(const id of extra)ids.add(id);
  if(run){
    if(run.company.length)ids.add('echo');
    if(run.echoKills)ids.add('reply');
    if(run.crosscuts)ids.add('cross');
    if(new Set(run.company.map(g=>g.role)).size>=5)ids.add('company');
    if(run.company.some(g=>dodgeLevel(g)===5))ids.add('trained');
    if(run.phase==='reward'&&run.bird)ids.add('bird');
    for(const {tower} of GUARDIAN_JOBS.slice(0,run.mastery))ids.add(tower);
    if(run.reprise&&run.phase==='won')ids.add('reprise');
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
  if(b.jobFeat)ids.push(jobId(b.run.role));
  if(b.recall.used)ids.push('rescue');
  if(b.echoFinish)ids.push('finish');
  if(b.shadowsFirst)ids.push('memory');
  if(b.reclaims>0)ids.push('reclaim');
  if(b.reclaims>=5)ids.push('five');
  if(b.reunited)ids.push('reunion');
  if(b.phase==='clear'){
    if(!b.room.guardian){
      if(!b.wasHit)ids.push('untouched');
      if(b.age<=10*HZ)ids.push('swift');
    }else{
      if(b.echoes.length===0&&!b.run?.reprise)ids.push('solo-'+b.room.tower);
      if(!b.wasHit&&b.room.tower==='tide')ids.push('still');
      if(b.echoes.filter(g=>g.pose).length>=5)ids.push('together');
    }
  }
  return ids;
}

const hints={reclaim:'在りし時を取り戻す',five:'最後の鐘が鳴る前に',reunion:'離れ離れになっても',reprise:'最後の鐘の先で'};
function emblem(t){
  if(t.art)return relicIcon(t.art);
  const image=t.chapter==='jobs'?(t.id==='spear'?'tide':t.id):t.id==='heart'?'lord-1':'guardian-'+t.id;
  return '<img loading="lazy" alt="" src="'+roleArt(image)+'">';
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
    '<p class="title-hint job-hint">自分で固有技を使って達成します。</p>'+lists+'</div>';
}

export function titleNotice(fresh,total){
  if(!fresh.length)return '';
  const names=titles.filter(t=>fresh.includes(t.id)).map(t=>'<span>'+t.name+'</span>');
  return '<div class="title-notice" role="status"><small>'+(total===titles.length?'全称号達成':'称号獲得')+
    '</small><strong>'+names.join('')+'</strong></div>';
}
