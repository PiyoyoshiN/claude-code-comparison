import {ROOMS} from '../content/rooms.mjs';
import {TOWERS} from '../content/towers.mjs';
import {TYPES} from '../content/enemies.mjs';
import {FIELD_GUIDE} from '../content/field-guide.mjs';
import {companyFoes,mayHaveBird} from './campaign.mjs';
import {ROLES,GUARDIAN_JOBS} from './roles.mjs';
import {SECOND_FORM_NAME} from './lord.mjs';
import {drawVisitor} from './star-art.mjs';

function visitorPortrait(canvas,ready){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);
  drawVisitor(c,{kind:canvas.dataset.specimen,x:22,y:32,r:6,variant:0,angle:0,mode:ready?'tell':'idle'},ready?5:13,false);
}

// The independent-echo campaign has its own attacks and room populations.
const variants={
  goldwing:{portrait:visitorPortrait,attacks:'扇状弾・突進',tell:'金色の翼を広げ、扇状に弾を放つ。まっすぐな帯が伸びたら突進の合図。'},
  memory:{portrait:visitorPortrait,attacks:'星の光線',tell:'両手に光が集まり、足元から細い線が伸びる。'},
  eater:{attacks:'噛みつき',tell:'近くの鐘守や残響に寄り、足を止めて噛みつく。'},
  greater:{attacks:'噛みつき',tell:'刻盤を抱えた時喰いの大物。間合いに入ると正面に噛みつく。'},
  shade:{attacks:'突進・薙ぎ払い',tell:'赤い帯に沿って突進し、次は正面を大きく薙ぎ払う。'}
};

const guardians={
  boss:{attacks:'突進・扇状弾・全方位弾',tell:'床の帯は突進の通り道。放射状に光が広がると、弾が一斉に飛ぶ。',
    memo:'侵入者が来ると喜ぶ。倒した相手が残響を連れて戻ってくると、もっと喜ぶ。戦う相手が増えるのだから。'},
  axle:{attacks:'歯車落下・歯車投げ',tell:'赤い円に大歯車が落ちる。続けて小さな歯車が八枚飛んでくる。',
    memo:'日雇いでレバーを引いているうちに、いつの間にか大歯車の番人になっていた。仕事の邪魔をする侵入者を追い払うと、嬉々としてまたレバーを引く。'},
  observer:{attacks:'眼光・星の輪',tell:'目から光線が伸びたあと、大きさの異なる光の輪が次々に現れる。',
    memo:'星をひと目見たい。塔の中で星を見られずに死んだ人々の願いが集まり、観測者は生まれた。今は訪れる者の眼と心を奪い、星に近いものだけを選び取る。'},
  priestess:{attacks:'三連波・時止め',tell:'横一列の波が三度押し寄せる。足元の時計が小さくなると時間が止まる。',
    memo:'時が止まれば、誰もこれ以上苦しまずに済む。そう信じた巫女は人々の時を奪い、その苦しみをひとりで引き受けようとした。'},
  lord:{attacks:'断刻の針・時の取り立て・逆巻く時牢・十二時の蝕',tell:'床の帯や輪が金色に変わると、攻撃が迫る。足跡には時計が開く。',
    memo:'すべてを欲した主は、ついには人々の時まで閉じ込めた。その時に自らも囚われ、何のために欲したのかさえ忘れた今も、時を奪い続けている。',
    second:{name:SECOND_FORM_NAME,attacks:'永劫回帰・十二時の蝕',tell:'放射光は二撃目で向きが変わる。体力が半分になると、現在、1秒前、2秒前の位置へ順に針が走る。'}}
};

const bosses=GUARDIAN_JOBS.map(job=>ROOMS.find(r=>r.tower===job.tower&&r.guardian).foes[0]);
const habitats=new Map();
for(const room of ROOMS){
  const kinds=new Set(companyFoes(room));
  if(mayHaveBird(room))kinds.add('goldwing');
  for(const kind of kinds){
    if(!habitats.has(kind))habitats.set(kind,new Set());
    habitats.get(kind).add(room.tower);
  }
}
export const species=[...habitats.keys()].filter(k=>!bosses.includes(k)).concat(bosses);

export function mergeSightings(seen,stored){
  if(Array.isArray(stored))for(const kind of stored)if(habitats.has(kind))seen.add(kind);
  return seen;
}

// Before individual sightings were recorded, completed rooms and achievements
// provided evidence. A possible rare spawn alone never counts as an encounter.
export function knownFoes(run,titles=[],stored){
  const seen=mergeSightings(new Set(),stored);
  if(titles.includes('bird')||run?.bird)seen.add('goldwing');
  if(!run)return seen;
  if(!Array.isArray(stored)){
    let cleared=run.position+Number(run.phase==='reward'||run.phase==='won');
    if(run.mastery)cleared=Math.max(cleared,ROOMS.findIndex(r=>r.foes[0]===bosses[run.mastery-1])+1);
    for(const [i,g] of run.company.entries()){
      if(i<(run.normalCount||0)||!ROOMS[g.origin])continue;
      cleared=Math.max(cleared,g.origin);
      if(ROOMS[g.origin]?.guardian)seen.add(ROOMS[g.origin].foes[0]);
    }
    for(const room of ROOMS.slice(0,cleared))for(const kind of companyFoes(room))seen.add(kind);
  }
  for(const kind of bosses.slice(0,run.mastery))seen.add(kind);
  return seen;
}

export function guideNotes(mastery=0,seen=new Set()){
  const notes={};
  for(const kind of species){
    const i=bosses.indexOf(kind),guardian=i>=0,defeated=guardian&&i<mastery;
    const raw=guardians[kind]||variants[kind]||FIELD_GUIDE[kind];
    const row=guardian?2*Object.keys(ROLES).length+i:FIELD_GUIDE[kind]?.row;
    const locked=!defeated&&!seen.has(kind);
    const note={kind,guardian,locked,row,portrait:raw.portrait};
    if(!locked){
      Object.assign(note,{name:TYPES[kind].name,attacks:raw.attacks,tell:raw.tell,
        regions:TOWERS.filter(t=>habitats.get(kind).has(t.id))});
      if(defeated){note.memo=raw.memo;note.second=raw.second;}
    }
    notes[kind]=note;
  }
  return notes;
}
