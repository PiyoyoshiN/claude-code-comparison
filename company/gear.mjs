import {RELICS} from '../content/relics.mjs';

export const weights={N:44.9,R:30,SR:17,SSR:7,UR:1,'UR+':.1};
const luckyWeights={N:19.9,R:30,SR:30,SSR:16,UR:4,'UR+':.1};
const original={
  edge:'R',heart:'R',reach:'R',tempo:'R',glide:'R',split:'SR',fang:'R',arc:'N',
  brake:'R',coil:'N',ribbon:'N',spine:'R',heel:'N',spring:'R'
};
export const originalIds=Object.keys(original);
// Keep IDs, draw order and definitions intact for expeditions already in progress.
export const legacyGear={};
function add(id,tier,family,icon,desc,name='',max=1){
  legacyGear[id]={tier,family,icon,desc,name,max};
}
for(const [id,tier] of Object.entries(original)){
  const r=RELICS[id];
  add(id,tier,r.family,id,r.desc,id==='split'?r.name:'',r.max);
}

// The effect itself is the entire label below SR. No generated titles.
add('normal','N','blade','edge','通常攻撃のダメージ＋15%', '',3);
add('haste','N','blade','tempo','攻撃速度＋12%', '',3);
add('crit','N','blade','fang','会心率＋10%', '',3);
add('critPower','N','blade','spine','会心ダメージ＋30%', '',3);
add('wide','N','blade','arc','攻撃範囲と当たり判定＋15%', '',3);
add('stride','N','gear','heel','移動速度＋12%', '',3);
add('restHeal','N','bell','cup','部屋クリア時の回復量＋15%', '',3);
add('drain','N','bell','siphon','敵を10体倒すたびに最大HPの3%を回復', '',3);
add('stun','N','bell','clapper','衝撃波・音波の命中時、20%の確率で敵が1秒間気絶');
add('combo','R','blade','ribbon','同じ敵に連続で当てるたび与ダメージ＋4%（最大＋40%）');
add('execute','R','blade','dial','HP30%以下の敵への与ダメージ＋35%');
add('opener','R','blade','glass','HPが満タンの敵への初撃が必ず会心になる');
add('breach','R','blade','axle','命中後3秒間、その敵が受ける攻撃ダメージ＋15%');
add('iframe','R','gear','coil','回避の無敵時間＋0.15秒','',2);
add('barrier','R','bell','veil','入室時に最大HPの20%分のシールドを得る','',2);
add('reprisal','R','gear','spark','ダメージを受けると周囲の敵を吹き飛ばし、小ダメージを与える');
add('counter','R','gear','spring','回避ですり抜けた直後の一撃の威力＋60%');
add('openingEcho','R','echo','shade','入室後5秒間、全残響の攻撃力＋50%');
add('echoReach','R','echo','trail','全残響の攻撃範囲＋20%','',2);
add('resolve','R','echo','hush','HPが半分以下の残響は攻撃速度＋35%');
add('vanguard','R','echo','silver','入室時に残響が前に出て、近くの敵を3秒間引きつける');
add('crossfire','R','echo','twin','自分と残響の攻撃が短時間に交差した場所で小爆発が起きる');
add('slow','R','gear','brake','命中時15%の確率で、敵の移動・攻撃速度を3秒間30%下げる');
add('rift','R','gear','glide','回避した跡に3秒間、敵にダメージを与える裂け目が残る');
add('theft','R','gear','pearl','撃破ごとに2秒間、攻撃・移動速度＋10%（最大5回分）');

add('doubleDash','SR','gear','glide','回避をもう1回連続で使える。','二段の残像');
add('memory','SR','echo','shade','全残響の攻撃力＋20%。','鮮明な記憶',2);
add('swift','SR','echo','trail','全残響の移動・攻撃速度＋15%。','俊敏な過去',2);
add('armor','SR','echo','veil','全残響の被ダメージを20%軽減。','残響の鎧');
add('echoCrit','SR','echo','silver','全残響の攻撃に基礎会心率15%を付与。','記憶の定着');
add('back','SR','echo','twin','残響から3m以内にいると、自分とその残響の被ダメージを20%軽減。','背中の預け合い');
add('command','SR','echo','clapper','回避すると近くの残響も同じ方向に突進攻撃する。','号令');
add('hunt','SR','echo','dial','固有技を当てた敵を残響が5秒間優先して狙い、その敵への与ダメージ＋25%。','マーク＆ハント');
add('relay','SR','echo','axle','残響が敵を倒すたび、自分の固有技の待ち時間が1秒減る。','リレー・ストライク');
add('sync','SR','echo','glass','自分が会心を出すと、次の残響の一撃が必ず会心になる。','同期クリティカル');
add('last','SR','echo','hush','出撃した残響が全滅している間、自分の攻撃力＋50%、固有技の待ち時間−30%。','ラストスタンド');
add('pulse','SR','bell','clapper','攻撃が5回当たるたび、命中地点の周囲の敵に30%の音波ダメージ。','共鳴の鐘音');
add('timer','SR','gear','dial','命中した敵に3秒後、固定ダメージ5。','カウントダウン');
add('field','SR','bell','choir','固有技を使った場所に5秒間、味方の攻撃力が20%上がる陣を張る。','反響フィールド');
add('lightning','SR','blade','spark','会心時、近くの別の敵1体にも50%のダメージ。','倍音の雷');
add('freeze','SR','gear','frost','入室直後の2秒間、場にいるすべての敵の動きを止める。','凍結の秒針');
add('sand','SR','gear','pearl','30秒以内に部屋をクリアすると、直後の三択でSR以上の出現率が倍になる。','貪欲な砂時計');
add('sacrifice','SR','bell','siphon','Fまたは「犠牲」で残響を1人選んで離脱させ、自分のHPを30%回復し全員の固有技を再使用可能にする。','犠牲の鐘');

add('survive','SSR','bell','heart','各部屋で一度だけ致死ダメージをHP1で耐え、2秒間無敵になる。','食いしばり');
add('sturdy','SSR','echo','cup','全残響の最大HP＋30%。','残響の耐久化');
add('shareHeal','SSR','bell','choir','自分がHPを回復すると、生きている残響も同じ割合だけ回復。','共鳴ヒール');
add('oath','SSR','echo','veil','自分が受けるダメージの25%を生きている残響全員が分けて引き受ける。','盾の誓い');
add('formation','SSR','echo','twin','残響が2人以上戦っている間、全員の移動速度と攻撃力＋15%。','陣形展開');
add('decay','SSR','gear','brake','命中するたびに風化を付与。3秒間、毎秒1ダメージ。重複可。','劣化の刻');
add('bomb','SSR','echo','spark','残響のHPが0になると爆発し、周囲の敵に最大HPの3倍のダメージ。','残響爆弾');
add('engine','SSR','gear','coil','固有技の待ち時間−40%。発動ごとに現在HPの3%を消費。','永久機関');
add('crystal','SSR','echo','pearl','残響が離脱するたびに時の欠片を落とす。拾うごとにその部屋で全員の攻撃力＋15%。','残響の結晶');

add('vessel','UR','bell','heart','最大HP＋25。現在HPも25回復する。','刻の器');
add('glassTower','UR','blade','glass','全員の与ダメージ＋60%。全員の被ダメージも＋30%。','ガラスの時計塔');
add('bank','UR','gear','cup','三択を見送るたび、自分の全ステータス＋12%。追加報酬も見送る。','時の貯金箱');
add('reverse','UR','bell','dial','自分のHPが最大値から1%減るごとに、全員の攻撃力＋1%。','逆転の針');

add('blood','SSR','bell','heart','直撃ダメージが2倍。最大HPは半分になる。','赤い砂時計');
add('embrace','SSR','blade','ribbon','近づくほど直撃の威力が上がる。密着時は3倍。','零距離');
add('ruthless','UR+','blade','split','通常攻撃は範囲内で必中。ガードを無視し、必ず会心。会心ダメージはさらに3倍。味方も同じ威力で貫く。','無慈悲の刃');
add('bounty','UR+','bell','cup','以降、報酬のあるすべての部屋で遺物を追加で1個獲得する。','満ちる月');

export const legacyRegular=Object.keys(legacyGear);
add('comet','SR','gear','glide','回避距離が3倍。回避中は向きが固定される。','彗星の尾');
add('giant','SSR','blade','edge','直撃の威力が5倍。歩く速さは10分の1になる。','巨人の腕');
add('double','SSR','blade','twin','すべての通常攻撃が2連撃になる。固有技は使えなくなる。','双刃の呪い');
add('regicide','SSR','blade','spine','番人への直撃は3倍。それ以外への直撃は半分になる。','王殺し');
add('chorus','SSR','echo','choir','生きている残響1人につき攻撃速度＋10%。','連星');
add('alone','SSR','echo','shade','生きている残響が0人の間、与ダメージ＋50%、被ダメージ−30%。','孤高の王冠');
add('mirror','UR','echo','silver','装備者の攻撃力・射程・攻撃速度・移動速度が、生きている一行の各最高値になる。','合わせ鏡');
add('archive','UR','echo','trail','11撃目に直前10回の通常攻撃を元の位置から一斉に再現。同じ敵にも全撃が当たる。','十刻の記憶');
export const legacyIds=Object.keys(legacyGear);
export const starIds=legacyIds.slice(legacyRegular.length);

// Values use whole percentage points (or hearts). The tier on the card and the
// value used in combat always come from the same table. The three IDs retain
// the exact mix of cards in the existing {id: count} inventory format.
export const ranks=['N','R','SR'];
const share={N:.50,R:.20,SR:.10};
export const series={
  haste:  {title:'攻撃速度',       values:[5,15,30], max:3,weight:2.2},
  normal: {title:'通常攻撃の威力', values:[8,18,35],max:3,weight:1},
  crit:   {title:'会心率',         values:[7,15,25],max:3,weight:1,unit:'pt'},
  reach:  {title:'通常攻撃の射程', values:[12,25,40],max:2,weight:1},
  stride: {title:'移動速度',       values:[6,12,20],max:2,weight:1.3},
  heart:  {title:'最大HP',         values:[1,2,3],max:3,weight:.5,unit:''},
  spring: {title:'回避待ち時間',   values:[6,12,20],max:2,weight:.5,sign:'−'},
  barrier:{title:'入室シールド',   values:[10,20,35],max:2,weight:.5}
};
export function amount(key,value){
  const s=series[key];
  return (s.sign??'＋')+value+(s.unit??'%');
}
const removed=new Set(['ribbon','tempo','arc','heel','spine','crystal']);
export const gear={};
for(const [id,item] of Object.entries(legacyGear)){
  if(removed.has(id))continue;
  const s=series[id];
  if(!s){gear[id]={...item};continue;}
  s.ids=ranks.map(tier=>tier===item.tier?id:id+tier);
  s.ids.forEach((key,i)=>{
    const value=s.values[i];
    const desc=id==='barrier'?'入室時に最大HPの'+value+'%分の盾を得る':s.title+amount(id,value);
    gear[key]={...item,tier:ranks[i],series:id,value,max:s.max,desc};
  });
}

Object.assign(gear.edge,{max:2,desc:'攻撃力＋1'});
Object.assign(gear.glide,{desc:'移動速度＋8%、回避待ち−8%'});
Object.assign(gear.wide,{desc:'攻撃の幅＋20%'});
Object.assign(gear.drain,{max:1,desc:'敵が10体倒れるたび、自分のHPを30%回復'});
Object.assign(gear.breach,{tier:'SR',name:'砕けた外殻',desc:'命中した敵は3秒間、被ダメージ＋15%'});
gear.sturdy.tier='SR';
gear.shareHeal.tier='SR';
Object.assign(gear.embrace,{tier:'UR',desc:'近いほど直撃が強まり、密着で3倍'});

export const gearIds=Object.keys(gear);
export const regularIds=gearIds.filter(id=>!starIds.includes(id));
export const catalog=build=>build?.gearVersion===1?legacyGear:gear;
export const label=(id,book=gear)=>book[id].name||book[id].desc;
export const groupOf=(id,book=gear)=>book[id].series??id;
export function groupItems(ids,book=gear){
  const groups=new Map();
  for(const id of ids){
    const key=groupOf(id,book);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(id);
  }
  return [...groups.values()];
}
export function companySets(owned,book=gear){
  const count={blade:0,gear:0},seen=new Set();
  for(const id of Object.keys(owned)){
    const family=book[id]?.family;
    if(!owned[id]||!(family in count))continue;
    const key=groupOf(id,book);
    if(!seen.has(key)){seen.add(key);count[family]++;}
  }
  return count;
}
export function stack(owned,key){
  const s=series[key];
  let count=0,total=0,lowest;
  for(const id of s.ids){
    if(!owned[id])continue;
    lowest??=id;
    count+=owned[id];total+=owned[id]*gear[id].value;
  }
  return {count,total,lowest};
}

// One transaction for the preview, actual reward and test loadout.
export function upgrade(owned,id,book=gear){
  const item=book[id];
  if(!item||!Object.hasOwn(book,id))return null;
  if(!item.series)return (owned[id]||0)<item.max?{count:owned[id]||0}:null;
  const {count,total,lowest}=stack(owned,item.series);
  const replace=count>=item.max?lowest:null;
  if(replace&&gear[replace].value>=item.value)return null;
  return {count,total,replace,after:total+item.value-(replace?gear[replace].value:0)};
}
export function equip(owned,id,book=gear){
  const change=upgrade(owned,id,book);
  if(!change)return false;
  if(change.replace){
    const replaced=change.replace;
    if(--owned[replaced]===0)delete owned[replaced];
  }
  owned[id]=(owned[id]||0)+1;
  return true;
}

// Reuse the second random number for both group and card so seeded rewards
// always consume exactly two numbers, even when one group is exhausted.
function pickCard(items,roll,book){
  const part=share[book[items[0]].tier];
  if(book===legacyGear||!part)return items[Math.floor(roll*items.length)];
  const stats=items.filter(id=>gear[id].series);
  const unique=items.filter(id=>!gear[id].series);
  const fraction=stats.length?(unique.length?part:1):0;
  if(roll>=fraction)return unique[Math.min(unique.length-1,Math.floor((roll-fraction)/(1-fraction)*unique.length))];
  let target=roll/fraction*stats.reduce((sum,id)=>sum+series[gear[id].series].weight,0);
  return stats.find(id=>(target-=series[gear[id].series].weight)<0)??stats.at(-1);
}

export function drawGear(pool,count,rng,lucky=false,book=gear){
  const odds=lucky?luckyWeights:weights;
  const rare=pool.filter(id=>book[id].tier==='UR+');
  const tiers=Object.keys(odds).filter(t=>t!=='UR+').map(t=>({weight:odds[t],items:pool.filter(id=>book[id].tier===t)}));
  const result=[];
  while(result.length<count){
    const active=tiers.filter(t=>t.items.length);
    if(!active.length&&!rare.length)break;
    const cutoff=rare.length?1-odds['UR+']/100:1;
    const roll=rng();
    let items=rare;
    if(active.length&&roll<cutoff){
      let pick=roll/cutoff*active.reduce((n,t)=>n+t.weight,0);
      items=(active.find(t=>(pick-=t.weight)<0)??active.at(-1)).items;
    }
    const id=pickCard(items,rng(),book);
    result.push(id);
    if(book[id].series){
      for(const t of tiers)t.items=t.items.filter(k=>book[k].series!==book[id].series);
    }else items.splice(items.indexOf(id),1);
  }
  return result;
}
