export const SCORE_ROOMS = [
  { name:'呼び交わす回廊', accent:'#91e7d7', tint:'#28505a', numeral:'I', voices:'二重奏',
    bells:[[148,159],[300,159]], pillars:[[168,88],[280,88]],
    passage:'二つの鐘の余韻が重なり、壁の奥で振り子がひとつ動き出した。' },
  { name:'振り子の三重奏', accent:'#ecb785', tint:'#58414c', numeral:'II', voices:'三重奏',
    bells:[[131,157],[224,91],[317,157]], pillars:[[157,94],[291,94]], pendulum:true,
    passage:'三つの音がそろうと、鏡の向こうから四つ目の足音が返ってきた。' },
  { name:'忘刻の鏡座', accent:'#c4adff', tint:'#413456', numeral:'III', voices:'鏡の封印',
    bells:[[145,165],[303,165]], pillars:[[122,96],[326,96]], boss:true }
];

export const BELL_RADIUS = 19;
export const NOTE_TICKS = 65;
export const TRACE_WARNING = 55;
export const TRACE_LENGTH = 85;

export function scorePlan(room) {
  return {
    props:room.pillars.map(([x,y],i)=>({x,y,r:8,kind:i===0?2:1})), plates:[],
    bells:room.bells.map(([x,y],i)=>({x,y,i})),
    spawns:room.boss?[{x:224,y:90,kind:'mirror',at:0,id:0,variant:3}]:[]
  };
}

function nearestBell(pose, bells) {
  return bells.find(bell=>Math.hypot(bell.x-pose.x,bell.y-pose.y)<=BELL_RADIUS);
}

// Keep one note per performer. Running between two bells can never supply two voices.
export class Chord {
  constructor(bells,window=NOTE_TICKS) {
    this.window=window;
    this.bells=bells;
    this.notes=new Map();
    this.lit=bells.map(()=>false);
    this.lastHeard=bells.map(()=>-Infinity);
    this.solved=false;
    this.playerHit=false;
  }
  ring(pose, performer, age) {
    if(this.solved)return null;
    const bell=nearestBell(pose,this.bells);
    if(!bell)return null;
    this.notes.set(performer,{bell:bell.i,at:age});
    if(performer===-1)this.playerHit=true;
    if(age-this.lastHeard[bell.i]<15)return null;
    this.lastHeard[bell.i]=age;
    return bell;
  }
  resolve(age) {
    if(this.solved)return false;
    this.lit.fill(false);
    for(const [id,note] of this.notes) {
      if(age-note.at>=this.window)this.notes.delete(id);
      else this.lit[note.bell]=true;
    }
    this.solved=this.lit.every(Boolean);
    return this.solved;
  }
}

// Index the first strike of each phrase, so a player can see when a recorded voice enters.
export function bellPhrases(tape,bells,swingFlag) {
  const phrases=[];
  let previous=null;
  for(let t=0;t<tape.length;t++) {
    const pose=tape.at(t);
    if(!(pose.flags&swingFlag))continue;
    const bell=nearestBell(pose,bells);
    if(!bell)continue;
    if(!previous || previous.bell!==bell.i || t-previous.end>=NOTE_TICKS) {
      previous={bell:bell.i,start:t,end:t}; phrases.push(previous);
    } else previous.end=t;
  }
  return phrases;
}

export function pendulumAt(tick) {
  const angle=Math.sin(tick*Math.PI*2/215)*.99;
  return {x:224+Math.sin(angle)*111,y:43+Math.cos(angle)*111};
}
