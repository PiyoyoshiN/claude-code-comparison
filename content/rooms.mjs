import {SCORE_ROOMS,scorePlan} from '../score.mjs';
import {towerById} from './towers.mjs';
import {random,shuffled} from './math.mjs';
import {arenaFor,floorPoint} from './arenas.mjs';
import {TYPES} from './enemies.mjs';

// Order is also the permanent ID used by ranks, inscriptions and save migration.
const rooms = [
 ['tower','落針の前庭','mite mite guard seer mite','plates','鐘の舌には、二人分の指の跡がある。'],
 ['tower','青錆の振子廊','guard mite ram seer mite guard seer ram','plates','戻る針ほど、深く石を削る。'],
 ['tower','煤けた星図室','seer guard mite ram seer guard mite ram guard seer','plates','星図には、まだ生まれていない足跡が打ってある。'],
 ['tower','逆さの礼拝堂','ram seer guard mite seer ram guard mite seer guard ram seer','plates bell','誰もいない席から、返事の鐘が鳴る。'],
 ['tower','零時の鐘座','boss mite guard seer mite','plates','鐘は止まった。余韻だけが地下へ落ちていく。'],
 ['forge','蒸気弁の踊場','cog cog guard mite cog','hold','レバーの柄だけが、手の温度を覚えている。'],
 ['forge','炉床の渡り橋','smith cog mite cog guard smith','hold','二つの靴跡の間に、橋が渡された。'],
 ['forge','炉端の鐘','', 'rest','炉火のそばに、手を休める場所がある。'],
 ['forge','三番歯車の工房','smith ram cog cog smith guard','hold bell','歯車に付いた印は、一周ごとに誰かを待つ。'],
 ['forge','逆回転の送風室','cog smith ram cog seer smith ram','hold','風が止むと、向こう側の足音が聞こえる。'],
 ['forge','三軸の動力炉','axle cog smith','hold axes','三本の軸は、一つの槌では止まらない。'],
 ['sky','星を研ぐ回廊','reader reader mite eater','reflect','光は刃の腹で、別の星を選ぶ。'],
 ['sky','食刻の観測台','eater reader guard eater seer','reflect','影に歯形が残り、足音が一つ消えた。'],
 ['sky','消灯した天文台','','rest','灯を落として初めて見える星がある。'],
 ['sky','二重星の測量室','reader eater ram reader guard eater','reflect hold','星の名を消しても、二点を結ぶ線は残る。'],
 ['sky','光条の螺旋階段','reader eater seer reader ram eater guard','reflect bell','踊り場の鏡だけ、夜明けを背にしている。'],
 ['sky','天球儀の眼','observer reader eater','reflect','観測者は自分の眼から来る光を見ない。'],
 ['tide','浅瀬の秒針','drowned vortex drowned mite','water sync','青い水面に、遅れて二つ目の波紋が立つ。'],
 ['tide','逆流の量水路','vortex drowned ram vortex seer','water sync','金の流れは先回りして岸に着く。'],
 ['tide','干潮の船着場','','rest','この舟は、帰ってくる音だけを乗せる。'],
 ['tide','水鏡の閘門','drowned vortex reader drowned guard vortex','water reflect','水底の星も、刃を返せば道しるべになる。'],
 ['tide','沈み鐘の堤','vortex drowned smith vortex ram drowned','water hold sync','片方の岸が沈むとき、もう片方が息を吸う。'],
 ['tide','満ち潮の祭壇','priestess','water sync','二つの波が重なる一瞬、潮は音を手放す。'],
 ['heart','逆さ文字の門','shade greater cog guard','hold reflect','扉の銘は、背を向けた者にだけ読める。'],
 ['heart','沈む光の井戸','reader vortex greater drowned','water reflect','星が沈む速さは、水位で変わる。'],
 ['heart','黒い針の座','shade greater smith shade seer','hold sync','足跡の先に、先ほどの自分が立っている。'],
 ['heart','重なりの回廊','vortex reader shade greater smith','water hold reflect','開いた扉の光を、次の誰かが受け取る。'],
 ['heart','五線の継ぎ目','shade greater drowned reader ram shade','water sync bell','五本の線には、それぞれ別の呼吸がある。'],
 ['heart','最後の香箱','greater smith reader vortex shade greater','hold reflect water sync','巻き上げた時間は、仲間の姿をしている。'],
 ['heart','残刻の主','lord','finale','針を止めた手と、進める手が重なる。']
];
const geometry=[
 [[105,91],[341,91],[106,177],[342,177]],[[93,145],[355,145],[160,73],[288,73]],
 [[103,103],[344,103],[163,181],[285,181]],[[99,173],[349,173],[153,82],[295,82]]
];
// Each entry is a latched section of the same room. Turning a section moves the
// machinery, but a rewind never closes a section the player has already opened.
const circuits=[
 [],[['振子の裏','plates',1]],[['北天の星座','plates',2]],[['逆さの身廊','plates bell',1]],[],
 [['放圧弁','hold',1],['復水器','hold bell',2]],
 [['吊り橋','hold bell',2],['連結軸','hold',1],['橋の留め金','axes',0]],[],
 [['空転軸','axes',1],['鐘槌','bell',2],['三番歯車','hold axes',0]],
 [['排気口','hold',2],['歯の欠けた軸','hold bell',1],['逆転機','axes',2]],[],
 [['西の鏡台','reflect',1],['薄暮の二重星','reflect bell',2]],
 [['対物鏡','reflect',2],['食刻の焦点','reflect hold',1],['星の出口','reflect bell',0]],[],
 [['分光器','hold reflect',2],['星間距離','bell reflect',1],['二つの焦点','hold reflect',0]],
 [['南の踊り場','reflect bell',2],['折り返す光条','reflect hold',1],['子午線','reflect bell',0]],[],
 [['澪の分岐','water sync',1],['早瀬の鐘','water sync bell',2]],
 [['流入口','water hold',2],['水位計','water reflect',1],['逆流口','water sync',0]],[],
 [['水面の反射','water reflect',2],['干潮弁','water hold sync',1],['光の閘門','water reflect sync',0]],
 [['沈む鐘','water bell',2],['流量軸','water hold',1],['堤の双鐘','water hold sync',0]],[],
 [['裏面の銘','hold reflect',1],['封蝋の留め金','hold axes',2]],
 [['底の星','water reflect',2],['戻り潮','water reflect sync',1]],
 [['影の織機','hold bell',2],['残像の歯列','hold sync',1]],
 [['光路の交点','hold reflect',1],['水に透ける扉','water reflect sync',2]],
 [['沈む三和音','water axes',2],['小節線','water sync bell',1]],
 [['香箱の芯','water hold reflect',2],['巻き止め','hold reflect water sync',1]],
 []
];
export const ROOMS=rooms.map(([tower,name,foes,systems,inscription],i)=>{
  const area=towerById[tower], kinds=foes.split(' ').filter(Boolean);
  return {id:tower+'-'+(i+1),index:i,tower,name,foes:kinds,mechanics:systems.split(' '),inscription,
    accent:area.accent,tint:area.tint,layout:i%geometry.length,variation:i%3,
    guardian:['boss','axle','observer','priestess','lord'].includes(kinds[0]),rest:systems==='rest',circuits:circuits[i],
    targetMinutes:[3,4,4.5,5,5.5][['tower','forge','sky','tide','heart'].indexOf(tower)]};
});
export const FLOORS=ROOMS.filter(r=>r.tower==='tower');
export const roomsFor=run=>run.route==='score'?SCORE_ROOMS:ROOMS.filter(r=>r.tower===(run.tower||'tower'));
export function roomFor(run){
  const room=roomsFor(run)[run.floor];
  if(run.route==='score')return room;
  const step=Math.max(0,Math.min(run.step||0,room.circuits.length)),current=room.circuits[step-1];
  return {...room,step,steps:room.circuits.length+1,station:current?.[0]||'入口',direction:current?.[2]||0,returnOnDeath:true,
    optionalChimes:room.tower==='tower'&&!room.guardian,mechanics:current?current[1].split(' '):room.mechanics};
}
export const capFor=run=>run.inverse?3:Math.min(5,3+(run.marks.voices||0)+(run.assist?1:0));
const entry=[[55,61],[393,61],[74,186],[374,186],[155,49],[294,49],[45,128],[403,128],[224,51]];
const oldPillars=[[[118,92],[330,92],[155,169],[293,169]],[[103,138],[345,138],[170,84],[278,84]],[[126,80],[322,80],[113,180],[335,180],[224,125]],[[130,113],[319,143],[191,179],[258,78]],[[94,90],[354,90],[100,185],[348,185]]];
const platePairs=[[[142,205],[306,205]],[[67,128],[379,128]],[[177,55],[269,202]],[[81,201],[371,62]],[[154,134],[294,134]]];
export function floorPlan(run) {
  const room=roomFor(run);
  if(run.route==='score')return scorePlan(room);
  const arena=arenaFor(room);
  const original=room.tower==='tower', rng=random(run.seed^Math.imul(room.index+1,936391));
  const layout=original?(run.floor===4?oldPillars[4]:oldPillars[Math.floor(rng()*4)]):geometry[room.layout];
  const mirror=rng()>.5, props=layout.map(([x,y],i)=>({x:(mirror?448-x:x)+Math.round(rng()*8-4),y:y+Math.round(rng()*8-4),r:i===4?8:9,kind:(i+run.floor)%3}));
  const obstacles=arena?.boss?[]:props;
  function place(px,py,radius){
    const p=floorPoint(arena,px,py,radius);
    if(!arena)return p;
    for(const o of obstacles){
      const dx=p.x-o.x,dy=p.y-o.y,gap=Math.hypot(dx,dy),clearance=radius+o.r+1;
      if(gap>=clearance)continue;
      const angle=gap?Math.atan2(dy,dx):0;
      for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI]){
        const q=floorPoint(arena,o.x+clearance*Math.cos(angle+turn),o.y+clearance*Math.sin(angle+turn),radius);
        if(obstacles.every(other=>Math.hypot(q.x-other.x,q.y-other.y)>=other.r+radius))return q;
      }
    }
    return p;
  }
  const pads=shuffled(entry,rng), kinds=[...room.foes];
  if(room.step){const shift=(room.step*2)%kinds.length;kinds.push(...kinds.splice(0,shift));}
  if(!original&&!room.rest&&!room.guardian)for(let i=0;i<(run.difficulty||0)+(run.inverse?2:0);i++)kinds.push(room.foes[i%room.foes.length]);
  const spawns=kinds.map((kind,i)=>{
    const [px,py]=room.guardian&&i===0?(arena?.boss??[224,69]):pads[i%pads.length];
    const {x,y}=place(px,py,TYPES[kind].r+3);
    const at=original?(i<2&&!room.guardian?i*9:i*(room.guardian?98:48+run.floor*3)):(i<2?i*22:i*(room.guardian?120:85));
    return {x,y,kind,at,id:i,variant:Math.floor(rng()*1000),elite:!original&&run.floor>=3&&!room.guardian&&i%3===2};
  });
  const plates=original?platePairs[run.floor].map(([x,y])=>place(mirror?448-x:x,y,12)):[];
  return {arena,props:obstacles,spawns,plates};
}
