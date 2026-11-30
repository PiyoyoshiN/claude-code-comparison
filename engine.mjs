import { SCORE_ROOMS, Chord, scorePlan, bellPhrases, pendulumAt, TRACE_LENGTH, TRACE_WARNING } from './score.mjs';

export const W = 448, H = 252, HZ = 50, TAU = Math.PI * 2;
export const REWIND_TICKS = 58;
export const FRAME = { swing: 1, heavy: 2, dashStart: 4, dashing: 8, walking: 16 };
export const FLOORS = [
  { name: '落針の前庭', tint: '#295849', accent: '#e8b96b', foes: ['mite', 'mite', 'guard', 'seer', 'mite'] },
  { name: '青錆の振子廊', tint: '#236773', accent: '#82d7c5', foes: ['guard', 'mite', 'ram', 'seer', 'mite', 'guard', 'seer', 'ram'] },
  { name: '煤けた星図室', tint: '#54416c', accent: '#b1a4ed', foes: ['seer', 'guard', 'mite', 'ram', 'seer', 'guard', 'mite', 'ram', 'guard', 'seer'] },
  { name: '逆さの礼拝堂', tint: '#714038', accent: '#eda77b', foes: ['ram', 'seer', 'guard', 'mite', 'seer', 'ram', 'guard', 'mite', 'seer', 'guard', 'ram', 'seer'] },
  { name: '零時の鐘座', tint: '#705021', accent: '#ffd277', foes: ['boss', 'mite', 'guard', 'seer', 'mite'] }
];

export const roomsFor = run => run.route==='score' ? SCORE_ROOMS : FLOORS;

export const RELICS = {
  edge:   { name: '錆金の砥石', mark: 'edge', desc: 'すべての斬撃の威力が 1 上がる。', max: 3 },
  tempo:  { name: '早鐘の歯車', mark: 'gear', desc: '斬撃の間隔が 15% 短くなる。', max: 3 },
  reach:  { name: '長針の破片', mark: 'needle', desc: '飛ぶ斬撃の射程が 25% 伸びる。', max: 3 },
  heart:  { name: '琥珀の心臓', mark: 'heart', desc: '最大体力がハート 1 個分増える。', max: 3 },
  split:  { name: '双子の振子', mark: 'split', desc: '3 撃目に、左右にも斬撃が飛ぶ。', max: 1 },
  spark:  { name: '雷鳴の拍車', mark: 'spark', desc: '回避を始めると、周囲を衝撃波で攻撃する。', max: 1 },
  siphon: { name: '命継ぎの鈴', mark: 'bell', desc: '自分と残響で敵を 4 体倒すたびに、体力を 1 回復する。', max: 1 },
  glide:  { name: '燕の銀靴', mark: 'wing', desc: '移動速度が 12% 上がり、回避の待ち時間が 12% 短くなる。', max: 2 }
};

export const LEGACY = {
  heart: { name: '生命の刻印', mark: 'heart', desc: '初期体力 +1', costs: [3, 7] },
  edge:  { name: '刃の刻印', mark: 'edge', desc: '初期攻撃力 +1', costs: [4, 8] },
  dash:  { name: '風の刻印', mark: 'wing', desc: '回避の待ち時間 −10%', costs: [2, 5] }
};

export function random(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = Math.imul(value ^ (value >>> 15), value | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const packAngle = angle => Math.round(angle * 65536 / TAU) & 65535;
const unpackAngle = angle => angle * TAU / 65536;
const snap = n => Math.round(n * 32) / 32;

export function newRun(seed, marks = {}, route = 'tower') {
  return { seed: seed >>> 0, route, floor: 0, phase: 'battle', relics: {}, marks: { ...marks },
    rewinds: 0, kills: 0, echoKills: 0, ticks: 0, earned: 0 };
}
export function statsFor(run) {
  const r = run.relics, m = run.marks;
  return {
    hp: 4 + (r.heart || 0) + (m.heart || 0), power: 3 + (r.edge || 0) + (m.edge || 0),
    cooldown: Math.round(21 * .85 ** (r.tempo || 0)), reach: 79 * (1 + .25 * (r.reach || 0)),
    speed: 83 * (1 + .12 * (r.glide || 0)), dashCd: Math.round(54 * .88 ** (r.glide || 0) * .9 ** (m.dash || 0)),
    split: !!r.split, spark: !!r.spark, siphon: !!r.siphon
  };
}
export function choicesFor(run) {
  const available = Object.keys(RELICS).filter(id => (run.relics[id] || 0) < RELICS[id].max);
  return shuffled(available, random(run.seed ^ ((run.floor + 9) * 370003))).slice(0, 3);
}

const pillarLayouts = [
  [[118,92], [330,92], [155,169], [293,169]],
  [[103,138], [345,138], [170,84], [278,84]],
  [[126,80], [322,80], [113,180], [335,180], [224,125]],
  [[130,113], [319,143], [191,179], [258,78]],
  [[94,90], [354,90], [100,185], [348,185]]
];
const entryPads = [[55,61],[393,61],[74,186],[374,186],[155,49],[294,49],[45,128],[403,128],[224,51]];

export function floorPlan(run) {
  if(run.route==='score')return scorePlan(SCORE_ROOMS[run.floor]);
  const rng = random(run.seed ^ Math.imul(run.floor + 1, 936391));
  const layout = run.floor === 4 ? pillarLayouts[4] : pillarLayouts[Math.floor(rng() * 4)];
  const mirror = rng() > .5;
  const props = layout.map(([x, y], i) => ({
    x: (mirror ? W - x : x) + Math.round(rng() * 8 - 4), y: y + Math.round(rng() * 8 - 4),
    r: i === 4 ? 8 : 9, kind: (i + run.floor) % 3
  }));
  const pads = shuffled(entryPads, rng);
  const kinds = FLOORS[run.floor].foes;
  const spawns = kinds.map((kind, i) => {
    const [x,y] = kind === 'boss' ? [224,69] : pads[i % pads.length];
    const at = i < 2 && run.floor !== 4 ? i * 9 : i * (run.floor === 4 ? 98 : 48 + run.floor * 3);
    return { x, y, kind, at, id: i, variant: Math.floor(rng() * 1000) };
  });
  const pairs = [
    [[142,205],[306,205]], [[67,128],[379,128]], [[177,55],[269,202]],
    [[81,201],[371,62]], [[154,134],[294,134]]
  ];
  const plates = pairs[run.floor].map(([x,y]) => ({x:mirror?W-x:x,y}));
  return { props, spawns, plates };
}

// Four 16-bit words per simulation step. Ghosts read the actual resulting pose,
// including collision and knockback, along with the actions that really fired.
const CHUNK = 512;
export class Tape {
  constructor() { this.length = 0; this.blocks = []; }
  add(x, y, angle, flags) {
    const offset = (this.length % CHUNK) * 4;
    if (!offset) this.blocks.push(new Uint16Array(CHUNK * 4));
    const block = this.blocks[this.blocks.length - 1];
    block[offset] = Math.round(x * 32); block[offset + 1] = Math.round(y * 32);
    block[offset + 2] = packAngle(angle); block[offset + 3] = flags;
    this.length++;
  }
  at(i) {
    if (i < 0 || i >= this.length) return null;
    const data = this.blocks[Math.floor(i / CHUNK)], p = (i % CHUNK) * 4;
    return { x: data[p] / 32, y: data[p + 1] / 32, angle: unpackAngle(data[p + 2]), flags: data[p + 3] };
  }
  encode() {
    const out = [];
    for (let i = 0; i < this.length; i++) {
      const a = this.blocks[Math.floor(i / CHUNK)], p = i % CHUNK * 4, n = out.length;
      if (n && out[n-5] < 65535 && out[n-4] === a[p] && out[n-3] === a[p+1] && out[n-2] === a[p+2] && out[n-1] === a[p+3]) out[n-5]++;
      else out.push(1, a[p], a[p+1], a[p+2], a[p+3]);
    }
    const bytes = new Uint8Array(new Uint16Array(out).buffer);
    let str = '';
    for (let i = 0; i < bytes.length; i += 8192) str += String.fromCharCode(...bytes.subarray(i, i+8192));
    return btoa(str);
  }
  static decode(encoded) {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    if (bytes.length % 10) throw new Error('Invalid echo recording');
    const words = new Uint16Array(bytes.buffer), tape = new Tape();
    for (let i = 0; i < words.length; i += 5) {
      if (!words[i] || words[i+1] > W * 32 || words[i+2] > H * 32) throw new Error('Invalid echo frame');
      for (let j = 0; j < words[i]; j++) tape.add(words[i+1] / 32, words[i+2] / 32, unpackAngle(words[i+3]), words[i+4]);
    }
    return tape;
  }
}

const TYPES = {
  mite:  { hp: 4,  speed: 44, r: 5, near: 19, wind: 18, recover: 29 },
  guard: { hp: 9,  speed: 30, r: 8, near: 27, wind: 25, recover: 39 },
  seer:  { hp: 6,  speed: 26, r: 6, near: 144, wind: 34, recover: 70 },
  ram:   { hp: 11, speed: 36, r: 8, near: 111, wind: 32, recover: 49 },
  boss:  { hp: 172, speed: 33, r: 14, near: 175, wind: 43, recover: 40 },
  mirror:{ hp: 72, speed: 26, r: 12, near: 170, wind: 36, recover: 42 }
};
const bounds = { l: 17, r: W-17, t: 32, b: H-13 };
const idleInput = { x: 0, y: 0 };

export class Battle {
  constructor(run, tapes = []) {
    this.run = run;
    this.stats = statsFor(run);
    this.plan = floorPlan(run);
    this.room = roomsFor(run)[run.floor];
    this.phraseCache = new WeakMap();
    this.tapes = tapes;
    this.events = [];
    this.reset();
  }
  reset() {
    this.age = 0; this.phase = 'active'; this.rewindClock = 0;
    this.player = { x: W/2, y: H-44, angle: -Math.PI/2, hp: this.stats.hp, inv: 24, dash: 0,
      dashCd: 0, cd: 0, combo: 0, dashAngle: -Math.PI/2, flags: 0 };
    this.tape = new Tape();
    this.resonance = { lit: [false,false], charge: 0, used: false, hinted: false };
    this.chord=this.plan.bells ? new Chord(this.plan.bells) : null;
    this.pendulum=this.room.pendulum ? pendulumAt(0) : null;
    this.trace=null;
    this.echoes = this.tapes.map((tape, i) => {
      if(this.chord && !this.phraseCache.has(tape))this.phraseCache.set(tape,bellPhrases(tape,this.plan.bells,FRAME.swing));
      return {tape,i,pose:null,phrases:this.phraseCache.get(tape)};
    });
    if(this.chord){
      this.cues=this.echoes.flatMap(g=>g.phrases).sort((a,b)=>a.start-b.start);
      this.recordedBells=[...new Set(this.cues.map(p=>p.bell))].sort();
      this.performers=this.echoes.filter(g=>g.phrases.length).length;
      this.lastNoteEnd=this.cues.reduce((last,phrase)=>Math.max(last,phrase.end),-1);
      this.nextCue=0;
    }
    this.enemies = this.plan.spawns.map(s => {
      const type = TYPES[s.kind], hp = type.hp + (s.kind === 'boss' || s.kind === 'mirror' ? 0 : this.run.floor);
      return { ...s, ...type, hp, maxHp: hp, alive: true, mode: 'portal', timer: 0, angle: Math.PI/2,
        cd: 12 + (s.variant % 15), hit: 0, stunned: 0, pattern: 0, attack: '', hitPlayer: false };
    });
    this.bolts = []; this.waves = []; this.effects = [];
    this.killsThisLife = 0; this.shake = 0; this.hitFlash = 0;
  }
  get remaining() { return this.enemies.reduce((n, e) => n + Number(e.alive), 0); }
  event(type, data = {}) { this.events.push({ type, ...data }); }
  effect(type, x, y, duration, extra = {}) {
    this.effects.push({ type, x, y, left: duration, duration, ...extra });
  }
  move(a, vx, vy, radius) {
    a.x = clamp(a.x + vx / HZ, bounds.l + radius, bounds.r - radius);
    a.y = clamp(a.y + vy / HZ, bounds.t + radius, bounds.b - radius);
    for (const o of this.plan.props) {
      const dx = a.x - o.x, dy = a.y - o.y, d = Math.hypot(dx, dy), min = o.r + radius;
      if (d < min) {
        a.x = o.x + (d ? dx/d : 1) * min;
        a.y = o.y + (d ? dy/d : 0) * min;
      }
    }
  }
  closestEnemy(a) {
    let best = null, distance = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.mode === 'portal') continue;
      const d = dist(a,e);
      if (d < distance) { best = e; distance = d; }
    }
    return best;
  }
  control(input) {
    const p = this.player, s = this.stats;
    p.inv = Math.max(0, p.inv-1); p.cd = Math.max(0,p.cd-1); p.dashCd = Math.max(0,p.dashCd-1);
    const dx = input.x || 0, dy = input.y || 0, mag = Math.hypot(dx,dy), moveAngle = Math.atan2(dy,dx);
    let aim = p.angle;
    if (Number.isFinite(input.aim)) aim = input.aim;
    else if (input.attack) {
      const enemy = this.closestEnemy(p);
      aim = enemy ? angleTo(p,enemy) : mag ? moveAngle : aim;
    } else if (mag) aim = moveAngle;
    p.angle = unpackAngle(packAngle(aim));
    let flags = mag ? FRAME.walking : 0;
    if (input.dash && p.dashCd === 0) {
      p.dash = 10; p.dashCd = s.dashCd; p.inv = Math.max(p.inv, 12);
      p.dashAngle = mag ? moveAngle : p.angle;
      flags |= FRAME.dashStart;
    }
    if (p.dash > 0) {
      flags |= FRAME.dashing; p.dash--;
      this.move(p, Math.cos(p.dashAngle)*246, Math.sin(p.dashAngle)*246, 5);
    } else if (mag) this.move(p, dx / Math.max(1,mag)*s.speed, dy / Math.max(1,mag)*s.speed, 5);
    p.x = snap(p.x); p.y = snap(p.y);
    if (input.attack && !p.cd && !(flags & FRAME.dashing)) {
      flags |= FRAME.swing; p.combo++; p.cd = s.cooldown;
      if (p.combo % 3 === 0) flags |= FRAME.heavy;
    }
    p.flags = flags;
    this.tape.add(p.x, p.y, p.angle, flags);
  }
  act(pose, echo, performer=-1) {
    const flags = pose.flags;
    if (flags & FRAME.dashStart) {
      this.effect('dash', pose.x,pose.y, 10, { angle: pose.angle, echo });
      if (!echo) this.event('dash');
      if (this.stats.spark) {
        this.effect('pulse', pose.x, pose.y, 16, { radius: 31, echo });
        for (const e of this.enemies) if (e.alive && e.mode !== 'portal' && dist(pose,e) < 31+e.r) this.strike(e, this.stats.power, echo, angleTo(pose,e));
      }
    }
    if (!(flags & FRAME.swing)) return;
    const bell=this.chord?.ring(pose,performer,this.age);
    if(bell) {
      this.effect('note',bell.x,bell.y,23,{echo});
      this.event('note',{index:bell.i,pan:(bell.x-W/2)/(W/2)});
    }
    const heavy = !!(flags & FRAME.heavy), damage = this.stats.power + (heavy ? 2 : 0);
    this.effect('slash', pose.x, pose.y-5, 11, { angle: pose.angle, heavy, echo });
    if (!echo) this.event(heavy ? 'heavy' : 'swing');
    const touched = new Set();
    for (const e of this.enemies) {
      if (!e.alive || e.mode === 'portal' || dist(pose,e) > (heavy?34:27) + e.r) continue;
      if (Math.cos(angleTo(pose,e)-pose.angle) < -.15) continue;
      touched.add(e.id); this.strike(e, damage, echo, pose.angle);
    }
    const offsets = heavy && this.stats.split ? [-.32, 0, .32] : [0];
    for (const offset of offsets) {
      const angle = pose.angle + offset;
      this.waves.push({ x: pose.x, y: pose.y, angle, distance: 0, range: this.stats.reach * (heavy ? 1.24 : 1),
        heavy, damage, echo, touched, dead: false });
    }
  }
  strike(e, damage, echo, angle) {
    if(e.kind==='mirror' && !this.chord.solved) {
      if(!e.hit)this.effect('ward',e.x,e.y-12,12);
      e.hit=5;
      return;
    }
    if (e.kind==='boss' && e.hp<=e.maxHp/2 && !echo && !this.resonance.used) damage=Math.max(1,Math.ceil(damage*.5));
    const wasArmored=e.hp<=e.maxHp/2;
    e.hp -= damage; e.hit = 6;
    if (e.kind==='boss' && !wasArmored && e.hp<=e.maxHp/2 && !this.resonance.used) this.event('armor');
    this.effect('hit',e.x,e.y-6,10,{angle,echo});
    if (e.hp <= 0) {
      e.alive = false; this.killsThisLife++; this.run.kills++;
      if (echo) this.run.echoKills++;
      const major=e.kind==='boss'||e.kind==='mirror';
      this.effect('break',e.x,e.y-5,22,{echo, big:major, variant:e.variant});
      this.shake = Math.max(this.shake, major?7:2.2);
      if(e.kind==='mirror')this.trace=null;
      this.event('kill',{echo});
      if (this.stats.siphon && this.killsThisLife%4 === 0 && this.player.hp < this.stats.hp) {
        this.player.hp++; this.effect('heal',this.player.x,this.player.y,22); this.event('heal');
      }
    } else {
      if (e.kind !== 'boss' && e.kind !== 'mirror') this.move(e, Math.cos(angle)*85, Math.sin(angle)*85,e.r);
      this.event('hit',{echo});
    }
  }
  hurt(damage) {
    const p = this.player;
    if (p.inv || p.hp <= 0) return;
    p.hp = Math.max(0,p.hp-damage); p.inv = 47; this.hitFlash=13; this.shake=4;
    this.effect('hurt',p.x,p.y-6,15); this.event('hurt');
  }
  targetFor(e) {
    let target = this.player, best = dist(e, target);
    for (const ghost of this.echoes) {
      if (!ghost.pose) continue;
      const d = dist(e, ghost.pose) + 10;
      if (d < best) { target = ghost.pose; best = d; }
    }
    return target;
  }
  resonate() {
    const r=this.resonance;
    if(r.used)return;
    let illuminated=0;
    for(let i=0;i<this.plan.plates.length;i++) {
      const plate=this.plan.plates[i];
      r.lit[i]=dist(plate,this.player)<=12 || this.echoes.some(g=>g.pose && dist(plate,g.pose)<=12);
      if(r.lit[i])illuminated++;
    }
    if(illuminated && !r.hinted) {r.hinted=true;this.event('plate');}
    r.charge=illuminated===2?r.charge+1:0;
    if(r.charge<7)return;
    r.used=true;this.bolts.length=0;this.shake=4;
    for(const plate of this.plan.plates)this.effect('resonance',plate.x,plate.y,44,{radius:W*.77,echo:true});
    for(const e of this.enemies) {
      if(!e.alive||e.mode==='portal')continue;
      this.strike(e,e.kind==='boss'?32:10,true,angleTo(this.player,e));
      e.stunned=56;
    }
    this.event('resonance');
  }
  walk(e, angle, speed) {
    let vx = Math.cos(angle), vy = Math.sin(angle);
    // Steer around the nearest pedestal in the intended line of travel.
    let near = Infinity, avoid = null;
    for (const o of this.plan.props) {
      const dx = o.x-e.x, dy = o.y-e.y, ahead = dx*vx+dy*vy, side = dx*(-vy)+dy*vx;
      if (ahead > -1 && ahead < e.r+o.r+15 && Math.abs(side) < e.r+o.r+2 && ahead < near) {
        near = ahead; avoid = {o,side};
      }
    }
    if (avoid) {
      const a = angleTo(avoid.o,e) + (avoid.side >= 0 ? Math.PI/2 : -Math.PI/2);
      vx = vx*.22 + Math.cos(a); vy = vy*.22 + Math.sin(a);
    }
    for (const other of this.enemies) {
      if (other === e || !other.alive || other.mode === 'portal') continue;
      const dx=e.x-other.x, dy=e.y-other.y, d=Math.hypot(dx,dy), min=e.r+other.r+1;
      if (d < min && d > 0) { vx+=dx/d*(min-d)*.15; vy+=dy/d*(min-d)*.15; }
    }
    const norm = Math.max(1,Math.hypot(vx,vy));
    this.move(e,vx/norm*speed,vy/norm*speed,e.r);
  }
  fire(e, angle, speed, size=2.3) {
    this.bolts.push({ x:e.x, y:e.y, angle, speed, size, left:210, dead:false });
  }
  beginTell(e, target) {
    e.angle = angleTo(e,target); e.mode='tell'; e.hitPlayer=false;
    e.attack = ({mite:'bite',guard:'cleave',ram:'rush',seer:'shot'})[e.kind];
    if (e.kind==='boss') { e.attack=['fan','ring','rush'][e.pattern%3]; e.pattern++; }
    e.timer = e.wind - (e.kind==='boss' && e.hp < e.maxHp*.5 ? 8 : 0);
    if(e.kind==='mirror') {
      e.attack=e.pattern++%2===0?'trace':'fan';
      if(e.attack==='trace') {
        const frames=[];
        for(let i=Math.max(0,this.tape.length-TRACE_LENGTH);i<this.tape.length;i++)frames.push(this.tape.at(i));
        this.trace={frames,index:-1,pose:null};
        e.timer=TRACE_WARNING;
      }
    }
    e.tellLength=e.timer;
  }
  release(e) {
    e.mode='recover'; e.timer=e.recover;
    if(e.attack==='trace') {
      if(this.trace){this.trace.index=0;e.timer+=this.trace.frames.length;}
      this.event('mirrorCast');
      return;
    }
    const angry=e.kind==='boss' && e.hp <= e.maxHp/2;
    if (e.attack==='bite' || e.attack==='cleave' || e.attack==='rush') {
      e.mode='lunge'; e.timer=e.attack==='rush' ? 21 : 7;
      if (e.attack==='cleave') this.effect('enemySlash',e.x,e.y-5,13,{angle:e.angle});
      return;
    }
    if (e.attack==='ring') {
      const count=angry?14:10;
      for (let i=0;i<count;i++) this.fire(e,e.angle+TAU*(i+.5)/count,angry?71:59,2.6);
      this.effect('alarm',e.x,e.y,19,{radius:27});
    } else if (e.attack==='fan') {
      const spread=e.kind==='mirror'&&e.hp>e.maxHp/2?1:angry?3:2;
      for(let i=-spread;i<=spread;i++) this.fire(e,e.angle+i*.18,94,2.6);
    } else this.fire(e,e.angle,85+this.run.floor*4);
    this.event('enemyShot');
  }
  enemyStep(e) {
    if (!e.alive || this.age < e.at) return;
    if (e.hit) e.hit--;
    if (e.stunned>0) {e.stunned--;return;}
    if (e.mode==='portal') {
      if (this.age-e.at < 35) return;
      e.mode='hunt'; this.effect('entry',e.x,e.y,14);
    }
    if (e.mode==='tell') { if (--e.timer<=0) this.release(e); return; }
    if (e.mode==='lunge') {
      const speed=e.attack==='rush' ? (e.kind==='boss'?180:202) : 78;
      this.move(e, Math.cos(e.angle)*speed,Math.sin(e.angle)*speed,e.r);
      const p=this.player, reach=e.attack==='cleave'?26:e.r+6;
      if (!e.hitPlayer && dist(e,p)<reach+3 && (e.attack!=='cleave' || Math.cos(angleTo(e,p)-e.angle)>-.2)) {
        this.hurt(e.kind==='boss'?2:1); e.hitPlayer=true;
      }
      if (--e.timer<=0) { e.mode='recover'; e.timer=e.recover; }
      return;
    }
    if (e.mode==='recover') { if (--e.timer<=0) { e.mode='hunt'; e.cd=5; } return; }
    const target=this.targetFor(e), distance=dist(e,target);
    e.angle=angleTo(e,target);
    if (e.cd>0) e.cd--;
    if (distance < e.near && !e.cd) this.beginTell(e,target);
    else this.walk(e,e.angle,e.speed);
  }
  blocked(x,y,r=0) {
    return x<bounds.l || y<bounds.t || x>bounds.r || y>bounds.b ||
      this.plan.props.some(o=>Math.hypot(x-o.x,y-o.y)<o.r+r);
  }
  projectiles() {
    for (const w of this.waves) {
      const speed=w.heavy?4.6:4.2;
      w.x+=Math.cos(w.angle)*speed; w.y+=Math.sin(w.angle)*speed; w.distance+=speed;
      if (w.distance>w.range || this.blocked(w.x,w.y)) { w.dead=true; continue; }
      for (const e of this.enemies) {
        if (!e.alive || e.mode==='portal' || w.touched.has(e.id) || dist(w,e)>e.r+(w.heavy?6:4)) continue;
        w.touched.add(e.id); this.strike(e,w.damage,w.echo,w.angle);
        if (!w.heavy) { w.dead=true; break; }
      }
    }
    this.waves=this.waves.filter(w=>!w.dead);
    for (const b of this.bolts) {
      b.x+=Math.cos(b.angle)*b.speed/HZ; b.y+=Math.sin(b.angle)*b.speed/HZ;
      if (--b.left<=0 || this.blocked(b.x,b.y)) b.dead=true;
      else if (dist(this.player,b)<5+b.size) { this.hurt(1); b.dead=true; }
    }
    this.bolts=this.bolts.filter(b=>!b.dead);
  }
  rewind() {
    if (this.phase!=='active' || !this.tape.length) return;
    this.phase='rewind'; this.rewindClock=0; this.run.rewinds++;
    this.event('rewind');
  }
  scoreStep() {
    while(this.nextCue<this.cues.length && this.cues[this.nextCue].start<=this.age)this.nextCue++;
    if(this.chord.resolve(this.age)) {
      this.shake=3;
      for(const bell of this.plan.bells)this.effect('resonance',bell.x,bell.y,38,{radius:95,echo:true});
      this.event('chord');
    }
    if(this.pendulum) {
      this.pendulum=pendulumAt(this.age);
      if(dist(this.player,this.pendulum)<12)this.hurt(1);
    }
    const trace=this.trace;
    if(!trace || trace.index<0)return;
    if(trace.index>=trace.frames.length){this.trace=null;return;}
    const pose=trace.pose=trace.frames[trace.index++];
    const slash=pose.flags&FRAME.swing;
    if(slash)this.effect('enemySlash',pose.x,pose.y-5,11,{angle:pose.angle});
    if(dist(this.player,pose)<10 || (slash && dist(this.player,pose)<27 && Math.cos(angleTo(pose,this.player)-pose.angle)>0))this.hurt(1);
  }
  tick(input=idleInput) {
    this.events.length=0;
    if (this.phase==='clear') return;
    if (this.phase==='rewind') {
      if (++this.rewindClock>=REWIND_TICKS) {
        this.tapes.push(this.tape); this.reset(); this.event('joined');
      }
      return;
    }
    this.run.ticks++; this.shake*=.78; this.hitFlash=Math.max(0,this.hitFlash-1);
    this.effects=this.effects.filter(f=>--f.left>0);
    this.control(input);
    for (const g of this.echoes) { g.pose=g.tape.at(this.age); if (g.pose) this.act(g.pose,true,g.i); }
    this.act(this.player,false);
    if(this.chord)this.scoreStep();else this.resonate();
    for (const e of this.enemies) this.enemyStep(e);
    this.projectiles(); this.age++;
    if (!this.remaining && (!this.chord || this.chord.solved)) { this.phase='clear'; this.event('clear'); }
    else if (this.player.hp<=0 || input.rewind) this.rewind();
  }
}
