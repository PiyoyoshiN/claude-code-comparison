// Angular offsets are shared by the cast and its visible warning.
export const WATER_SPREAD = {
  bubble:[-.25,0,.25],
  spiral:Array.from({length:7},(_,i)=>(i-3)*.66)
};
export const TYPES = {
  mite:  { hp: 4,  speed: 44, r: 5, near: 19, wind: 18, recover: 29 },
  guard: { hp: 9,  speed: 30, r: 8, near: 27, wind: 25, recover: 39 },
  seer:  { hp: 6,  speed: 26, r: 6, near: 144, wind: 34, recover: 70 },
  ram:   { hp: 11, speed: 36, r: 8, near: 111, wind: 32, recover: 49 },
  boss:  { hp: 172, speed: 33, r: 14, near: 175, wind: 43, recover: 40 },
};
const extra=[
 ['cog','歯車虫','mite',8,52,['rush','bite'],'#d89e57'],
 ['smith','鍛冶守','guard',17,23,['cleave'],'#e7ac70'],
 ['eater','時喰い','seer',8,38,['bite'],'#d3a2ff'],
 ['reader','星読み','seer',10,26,['beam','fan'],'#a7b6ff'],
 ['memory','星待ちの残影','seer',11,31,['starlight'],'#ddc8ff'],
 ['goldwing','金鈴鳥','seer',16,62,['fan','rush'],'#ffce64'],
 ['drowned','泡の亡者','guard',13,30,['bubble','bite'],'#86e1d0'],
 ['vortex','渦巻き','ram',12,32,['spiral','rush'],'#82c4ed'],
 ['shade','黒い残響','shade',14,39,['copy','cleave'],'#ff91a0'],
 ['greater','刻を呑むもの','seer',16,44,['bite'],'#ef98e6'],
 ['axle','大歯車の番人','boss',122,24,['rush','fan','ring'],'#f2af64'],
 ['observer','天球儀の観測者','boss',116,20,['beam','fan','ring'],'#baa4fa'],
 ['priestess','満ち潮の巫女','boss',126,25,['bubble','spiral','fan'],'#81e5df'],
 ['lord','残刻の主','boss',120,22,['fan','ring','beam'],'#e6a7b7']
];
for(const [id,name,sprite,hp,speed,attacks,ink] of extra){
  const base=TYPES[sprite==='shade'?'guard':sprite];
  TYPES[id]={...base,name,sprite,hp,speed,attacks,ink,major:sprite==='boss'};
}
for(const [id,attacks] of Object.entries({mite:['bite'],guard:['cleave'],seer:['shot'],ram:['rush'],boss:['fan','ring','rush']})) {
  Object.assign(TYPES[id],{attacks,sprite:id,major:id==='boss'});
}
TYPES.boss.name='零時の番鐘';
TYPES.mite.name='錆虫';TYPES.guard.name='鐘楼の衛兵';TYPES.seer.name='灯火の術師';TYPES.ram.name='鉄角';

// Hard mode uses the finished normal stats, including each final boss form.
export const HARD={hp:10,priestessHp:6,attack:3};
export const repriseHp=(run,hp,kind)=>run.reprise?hp*(kind==='priestess'?HARD.priestessHp:HARD.hp):hp;

// The co-op campaign's difficulty index tracks the number of prior guardian clears.
const companyBossHp={boss:188,axle:264,observer:1800,priestess:4000,lord:8500};

export function scaleEnemy(spawn,run) {
  const type=TYPES[spawn.kind], scaling=1+.15*(run.difficulty||0)+(run.inverse?.35:0);
  let hp=Math.round((type.hp+(type.major?0:run.floor))*scaling);
  if(run.route==='company'){
    const bossHp=companyBossHp[spawn.kind];
    if(bossHp!==undefined)hp=bossHp;
    else if(!type.major&&spawn.kind!=='smith')hp=Math.round(hp*1.2**(run.difficulty||0));
    hp=repriseHp(run,hp,spawn.kind);
  }
  return {...spawn,...type,hp,maxHp:hp,alive:true,mode:'portal',timer:0,angle:Math.PI/2,cd:12+spawn.variant%15,
    hit:0,stunned:0,pattern:0,attack:'',hitPlayer:false,consume:0};
}
