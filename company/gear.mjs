import {RELICS} from '../content/relics.mjs';

export const weights={N:45,R:30,SR:17,SSR:7,UR:1};
const luckyWeights={N:20,R:30,SR:30,SSR:16,UR:4};
const original={
  edge:'R',heart:'R',reach:'R',tempo:'R',glide:'R',split:'SR',fang:'R',arc:'N',
  brake:'R',coil:'N',ribbon:'N',spine:'R',heel:'N',spring:'R'
};
export const originalIds=Object.keys(original);
export const gear={};
function add(id,tier,family,icon,desc,name='',max=1){
  gear[id]={tier,family,icon,desc,name,max};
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

// Keep the existing 70-item draw order, including rewards waiting in a save.
export const regularIds=Object.keys(gear);
add('giant','SSR','blade','edge','直撃の威力が5倍。歩く速さは10分の1になる。','巨人の腕');
add('gambit','SR','blade','fang','直撃は必ず会心。ただし40%の確率で外れる。','運命の賽子');
add('lure','SR','bell','pearl','金鈴鳥の出現率が3倍になり、体力も2倍になる。','金の呼び鈴');
add('comet','SR','gear','glide','回避距離が3倍。回避中は向きが固定される。','彗星の尾');
add('double','SSR','blade','twin','通常攻撃を同じ方向にもう一度放つ。固有技は使えない。','双刃の呪い');
add('horizon','SR','blade','trail','通常攻撃の射程が3倍。次の攻撃まで向きを変えられない。','水平線');
add('flawless','SR','bell','cup','無傷で戦闘を終えると追加報酬。部屋クリア時の自動回復を失う。','欠けない月');
add('regicide','SSR','blade','spine','番人への直撃は3倍。それ以外への直撃は半分になる。','王殺し');
add('blood','SSR','bell','heart','与える直撃ダメージが2倍。最大体力は半分になる。','赤い砂時計');
add('still','SR','gear','frost','入室時に敵を1秒間停止。凍結の秒針と合わせると3秒間。','止まった一秒');
add('eclipse','SSR','blade','arc','通常攻撃の範囲と威力が2倍。攻撃速度は半分になる。','日蝕');
add('anvil','SR','blade','axle','通常攻撃がすべて強撃になる。攻撃間隔は40%長くなる。','鉄床の響き');
add('embrace','SSR','blade','ribbon','近づくほど直撃の威力が上がる。密着時は3倍。','零距離');
add('rewind','UR','gear','dial','被弾時に25%の確率で体力と位置が2秒前に戻る。','巻き戻る心臓');
add('boundary','SR','gear','veil','通常射程の外から受けるダメージは半分、内側からは2倍になる。','遠い守り');
add('chorus','SSR','echo','choir','出撃中の残響1人につき攻撃速度＋10%。最大体力−2。','連星');
add('wall','SR','gear','clapper','直撃で敵を押し出す。壁や柱にぶつけると追加ダメージ5と1秒の気絶。番人は動かない。','鳴動の槌');
add('seal','SSR','gear','glass','固有技を使った場所に5秒間、印を残す。通常攻撃が印に触れると、そこから一度だけ再発動。','星の焼印');
add('mirror','UR','echo','silver','最も近い残響と、攻撃力・射程・攻撃速度・移動速度の高い方を共有。','合わせ鏡');
add('archive','UR','echo','trail','11撃目に直前10回の通常攻撃を元の場所から一斉に再現。再現分は敵ごとに1回命中する。','十刻の記憶');
add('pain','SR','gear','brake','被弾するたびに固有技の残り時間を1秒短縮。','苦痛の代償');
add('twins','UR','echo','twin','固有技を使うと最寄りの残響も自分の固有技を放つ。8秒ごとに1回。','双魂の指輪');
add('alone','SSR','echo','shade','生きている残響が2人未満なら、不足1人につき与ダメージ＋25%、被ダメージ−15%。','孤高の王冠');
add('ruthless','SSR','blade','split','通常攻撃が全員を貫通。味方にも同じ威力で命中する。','無慈悲の刃');
export const gearIds=Object.keys(gear);
export const starIds=gearIds.slice(regularIds.length);
export const label=id=>gear[id].name||gear[id].desc;
export function companySets(owned){
  const count={blade:0,gear:0};
  for(const id of Object.keys(owned)){
    const family=gear[id]?.family;
    if(owned[id]&&family in count)count[family]++;
  }
  return count;
}

// Draw a rarity, then an item within it. Only an exhausted pool loses its weight.
export function drawGear(pool,count,rng,lucky=false){
  const odds=lucky?luckyWeights:weights;
  const tiers=Object.keys(odds).map(t=>({weight:odds[t],items:pool.filter(id=>gear[id].tier===t)}));
  const result=[];
  while(result.length<count){
    const active=tiers.filter(t=>t.items.length);
    if(!active.length)break;
    let roll=rng()*active.reduce((n,t)=>n+t.weight,0);
    const {items}=active.find(t=>(roll-=t.weight)<0)??active.at(-1);
    result.push(...items.splice(Math.floor(rng()*items.length),1));
  }
  return result;
}
