import {random,shuffled} from './math.mjs';
export const RELICS = {
  edge:   { name: '錆金の砥石', mark: 'edge', desc: '攻撃の威力が 1 上がる。', max: 3 },
  tempo:  { name: '早鐘の歯車', mark: 'gear', desc: '通常攻撃の間隔が 15% 短くなる。', max: 3 },
  reach:  { name: '長針の破片', mark: 'needle', desc: '通常攻撃の射程が 25% 伸びる。', max: 3 },
  heart:  { name: '琥珀の心臓', mark: 'heart', desc: '最大体力がハート 1 個分増える。', max: 3 },
  split:  { name: '双子の振子', mark: 'split', desc: '3 撃目の攻撃が 3 方向に飛ぶ。', max: 1 },
  spark:  { name: '雷鳴の拍車', mark: 'spark', desc: '回避を始めると、周囲を衝撃波で攻撃する。', max: 1 },
  siphon: { name: '命継ぎの鈴', mark: 'bell', desc: '自分と残響で敵を 4 体倒すたびに、体力を 1 回復する。', max: 1 },
  glide:  { name: '燕の銀靴', mark: 'wing', desc: '移動速度が 12% 上がり、回避の待ち時間が 12% 短くなる。', max: 2 }
};

export const LEGACY = {
  heart: { name: '生命の刻印', mark: 'heart', desc: '初期体力 +1', costs: [3, 7] },
  edge:  { name: '刃の刻印', mark: 'edge', desc: '初期攻撃力 +1', costs: [4, 8] },
  dash:  { name: '風の刻印', mark: 'wing', desc: '回避の待ち時間 −10%', costs: [2, 5] },
  voices:{name:'重唱の刻印',mark:'ghost',desc:'残響の上限 +1',costs:[7,12]},
  luggage:{name:'旅支度の刻印',mark:'gem',desc:'近道にも持ち込み遺物を引き継ぐ',costs:[6]},
  grace:{name:'薄明の刻印',mark:'heart',desc:'被弾後の無敵時間 +0.2秒',costs:[4,8]},
  tone:{name:'余韻の刻印',mark:'bell',desc:'合奏の猶予 +0.2秒',costs:[4,8]},
  echo:{name:'面影の刻印',mark:'ghost',desc:'残響の攻撃 +1',costs:[5,9]},
  crystal:{name:'時晶の刻印',mark:'gem',desc:'各部屋の時晶 +1',costs:[5]},
  step:{name:'旅路の刻印',mark:'wing',desc:'移動速度 +6%',costs:[3,7]}
};

export const FAMILIES={blade:'刃',gear:'歯車',echo:'残響',bell:'鐘'};
const groups={blade:['edge','tempo','reach','split'],gear:['spark','glide'],echo:[],bell:['heart','siphon']};
for(const [family,ids] of Object.entries(groups))for(const id of ids)RELICS[id].family=family;
const additions={
  blade:[['fang','赤錆の牙','強撃 +2'],['spine','研師の背骨','攻撃の威力 +1'],['ribbon','銀糸の柄巻','通常攻撃の間隔 −8%'],['arc','半月の刃','射程 +18%']],
  gear:[['heel','脱進靴','移動速度 +9%'],['spring','青鋼の発条','回避の待ち時間 −15%'],['brake','焼入れの留具','被弾後の無敵 +0.3秒'],['coil','二重の香箱','回避時間 +0.06秒'],['axle','油差しの鍵','保持の所要時間 −35%'],['dial','分針の爪','強撃の射程 +20%']],
  echo:[['shade','薄鏡の刃','残響の攻撃 +1'],['twin','双影の腕輪','残響の強撃 +3'],['hush','静謐の布','時喰いの消去時間 +0.6秒'],['trail','残照のしるし','残響の射程 +25%'],['frost','霜硝子の靴','残響の攻撃で敵を一瞬止める'],['veil','記憶の肩当て','残響がいる間の被弾後の無敵 +0.3秒'],['silver','銀の反射鏡','反射に必要な光の数 −1（最低1）'],['thread','糸巻きの心','残響の撃破時に体力を0.5回復']],
  bell:[['clapper','古鐘の舌','共鳴の猶予 +0.4秒'],['cup','銅の聖杯','入室時の最大体力 +1'],['choir','調律の小槌','機構が解けた時に体力を1回復'],['knell','夕刻の鈴','時盤の衝撃波 +6'],['pearl','時晶の真珠','部屋の時晶 +1'],['glass','水晶の耳飾り','攻撃の威力 +1、共鳴の猶予 +0.1秒']]
};
for(const [family,rows] of Object.entries(additions))for(const [id,name,desc] of rows)
  RELICS[id]={name,desc,family,mark:({blade:'edge',gear:'gear',echo:'ghost',bell:'bell'})[family],max:1};
export const SET_EFFECTS={blade:'攻撃の威力＋1',gear:'回避待ち時間−15%',echo:'残響の威力＋1',bell:'最大体力＋1'};
export function familyCounts(r){
  const counts={blade:0,gear:0,echo:0,bell:0};
  for(const [id,n] of Object.entries(r))if(n&&RELICS[id])counts[RELICS[id].family]++;
  return counts;
}
export function setsFor(r){
  return Object.fromEntries(Object.entries(familyCounts(r)).map(([id,n])=>[id,n>=3]));
}

export function statsFor(run) {
  const r = run.relics, m = run.marks;
  const sets=setsFor(r);
  return {
    hp: 4 + (r.heart||0)+(m.heart||0)+(r.cup||0)+Number(sets.bell), power:3+(r.edge||0)+(m.edge||0)+(r.spine||0)+(r.glass||0)+Number(sets.blade),
    cooldown: Math.round(21*.85**(r.tempo||0)*(r.ribbon?.92:1)),reach:79*(1+.25*(r.reach||0)+.18*(r.arc||0)),
    speed:83*(1+.12*(r.glide||0)+.09*(r.heel||0)+.06*(m.step||0)),dashCd:Math.round(54*.88**(r.glide||0)*.9**(m.dash||0)*(r.spring?.85:1)*(sets.gear?.85:1)),
    heavy:2+2*(r.fang||0),echoPower:(m.echo||0)+(r.shade||0)+Number(sets.echo),echoHeavy:3*(r.twin||0),echoReach:r.trail?1.25:1,
    grace:47+10*(m.grace||0)+15*(r.brake||0),dashTime:10+3*(r.coil||0),window:10*(m.tone||0)+20*(r.clapper||0)+5*(r.glass||0)+(run.assist?40:0),
    split: !!r.split, spark: !!r.spark, siphon: !!r.siphon
  };
}
export function choicesFor(run) {
  const available = Object.keys(RELICS).filter(id => (run.relics[id] || 0) < RELICS[id].max);
  return shuffled(available, random(run.seed ^ ((run.floor + 9) * 370003))).slice(0, 3);
}
