import {W,H,HZ,TAU,FRAME,REWIND_TICKS,clamp,dist,angleTo,packAngle,unpackAngle,snap} from './content/math.mjs';
import {floorPlan,roomFor,capFor} from './content/rooms.mjs';
import {floorPoint,defaultFloor,PLAYER_RADIUS} from './content/arenas.mjs';
import {statsFor} from './content/relics.mjs';
import {scaleEnemy,WATER_SPREAD} from './content/enemies.mjs';
import {roomSystems,shielded,updateEcho} from './mechanics/index.mjs';
import {echoHunter,copyEnemy} from './mechanics/eater.mjs';
import {TRACE_LENGTH,TRACE_WARNING} from './score.mjs';
import {captureMoment} from './mechanics/last-moments.mjs';
export {W,H,HZ,TAU,FRAME,REWIND_TICKS,clamp} from './content/math.mjs';
export {floorPlan,roomsFor,FLOORS} from './content/rooms.mjs';
export {statsFor,choicesFor,RELICS,LEGACY} from './content/relics.mjs';

export function newRun(seed, marks = {}, route = 'tower') {
  return { seed: seed >>> 0, route, floor: 0, phase: 'battle', relics: {}, marks: { ...marks },
    tower:'tower', step:0, form:0, difficulty:0, archive:[], roomTicks:0, roomRewinds:0, roomDeaths:0, loggedRoomTicks:0, loggedRoomRewinds:0,
    assist:false, inverse:false, rewinds: 0, kills: 0, echoKills: 0, crosscuts:0, ticks: 0, earned: 0 };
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

const idleInput = { x: 0, y: 0 };

export class Battle {
  constructor(run, tapes = [], guests = [], setup = {}) {
    this.run = run;
    this.stats = setup.stats ?? statsFor(run);
    this.plan = setup.plan ?? floorPlan(run);
    this.room = setup.room ?? roomFor(run);
    this.systems = setup.systems ?? roomSystems(this.room);
    this.guests=guests.filter(t=>t?.length).slice(0,5);
    this.phraseCache = new WeakMap();
    this.tapes=tapes.slice(-capFor(run));
    this.events = [];
    this.reset();
  }
  reset() {
    this.age = 0; this.phase = 'active'; this.rewindClock = 0;
    const [x,y]=this.plan.arena?.entry??[W/2,H-44];
    this.player = { x,y, angle: -Math.PI/2, hp: this.stats.hp, inv: 24, dash: 0,
      dashCd: 0, cd: 0, combo: 0, dashAngle: -Math.PI/2, flags: 0 };
    this.tape = new Tape();
    this.resonance = { lit: [false,false], charge: 0, used: false, hinted: false };
    this.chord=null;this.pendulum=null;this.trace=null;this.lockRewind=false;
    this.chimes=null;this.hold=null;this.light=null;this.water=null;this.sync=null;this.axes=null;
    const limit=this.run.form===2?5:capFor(this.run);
    this.echoes=[...this.tapes,...this.guests.slice(0,Math.max(0,limit-this.tapes.length))].map((tape,i)=>({tape,i,pose:null,cursor:0,guest:i>=this.tapes.length}));
    this.enemies=this.plan.spawns.map(spawn=>scaleEnemy(spawn,this.run));
    for(const system of this.systems)system.setup(this);
    this.bolts = []; this.waves = []; this.effects = [];
    this.moments=[];this.finalHit=null;
    this.killsThisLife = 0; this.shake = 0; this.hitFlash = 0;
  }
  get remaining() { return this.enemies.reduce((n, e) => n + Number(e.alive), 0); }
  event(type, data = {}) { this.events.push({ type, ...data }); }
  effect(type, x, y, duration, extra = {}) {
    this.effects.push({ type, x, y, left: duration, duration, ...extra });
  }
  move(a, vx, vy, radius) {
    const oldX=a.x,oldY=a.y;
    const x=a.x+vx/HZ,y=a.y+vy/HZ,arena=this.plan.arena;
    if(arena)Object.assign(a,floorPoint(arena,x,y,radius));
    else {
      a.x=clamp(x,defaultFloor.left+radius,defaultFloor.right-radius);
      a.y=clamp(y,defaultFloor.top+radius,defaultFloor.bottom-radius);
    }
    for (const o of this.plan.props) {
      const dx = a.x - o.x, dy = a.y - o.y, d = Math.hypot(dx, dy), min = o.r + radius;
      if (d < min) {
        a.x = o.x + (d ? dx/d : 1) * min;
        a.y = o.y + (d ? dy/d : 0) * min;
        if(arena)Object.assign(a,floorPoint(arena,a.x,a.y,radius));
      }
    }
    if(a===this.player&&this.hold&&!this.hold.held&&!this.hold.done){
      const w=this.hold.wheel,dx=a.x-w.x,dy=a.y-w.y,d=Math.hypot(dx,dy),before=Math.hypot(oldX-w.x,oldY-w.y);
      if(d<22 && d<before){a.x=oldX;a.y=oldY;}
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
      p.dash = s.dashTime; p.dashCd = s.dashCd; p.inv = Math.max(p.inv, 12);
      p.dashAngle = mag ? moveAngle : p.angle;
      flags |= FRAME.dashStart;
    }
    if (p.dash > 0) {
      flags |= FRAME.dashing; p.dash--;
      this.move(p, Math.cos(p.dashAngle)*246, Math.sin(p.dashAngle)*246, PLAYER_RADIUS);
    } else if (mag) this.move(p, dx / Math.max(1,mag)*s.speed, dy / Math.max(1,mag)*s.speed, PLAYER_RADIUS);
    const sx=snap(p.x),sy=snap(p.y);
    if(this.plan.arena?.outline)Object.assign(p,floorPoint(this.plan.arena,sx,sy,PLAYER_RADIUS));
    else {p.x=sx;p.y=sy;}
    if (input.attack && !p.cd && !(flags & FRAME.dashing)) {
      flags |= FRAME.swing; p.combo++; p.cd = s.cooldown;
      if (p.combo % 3 === 0) flags |= FRAME.heavy;
    }
    p.flags = flags;
    this.tape.add(p.x, p.y, p.angle, flags);
  }
  act(pose, echo, performer=-1, stats=this.stats, relics=this.run.relics) {
    const flags = pose.flags;
    if (flags & FRAME.dashStart) {
      this.effect('dash', pose.x,pose.y, 10, { angle: pose.angle, echo });
      if (!echo) this.event('dash');
      if (stats.spark) {
        this.effect('pulse', pose.x, pose.y, 16, { radius: 31, echo });
        for (const e of this.enemies) if (e.alive && e.mode !== 'portal' && dist(pose,e) < 31+e.r) this.strike(e, stats.power, echo, angleTo(pose,e));
      }
    }
    for(const system of this.systems)system.onAct(this,pose,echo,performer);
    if (!(flags & FRAME.swing)) return;
    const heavy=!!(flags&FRAME.heavy),damage=stats.power+(heavy?stats.heavy:0)+(echo?stats.echoPower+(heavy?stats.echoHeavy:0):0);
    this.normalAttack(pose,echo,stats,relics,heavy,damage);
  }
  normalAttack(pose,echo,stats,relics,heavy,damage) {
    this.effect('slash', pose.x, pose.y-5, 11, { angle: pose.angle, heavy, echo });
    if (!echo) this.event(heavy ? 'heavy' : 'swing');
    const touched = new Set();
    for (const e of this.enemies) {
      if (!e.alive || e.mode === 'portal' || dist(pose,e) > (heavy?34:27) + e.r) continue;
      if (Math.cos(angleTo(pose,e)-pose.angle) < -.15) continue;
      touched.add(e.id); this.strike(e, damage, echo, pose.angle,heavy);
    }
    const offsets = heavy && stats.split ? [-.32, 0, .32] : [0];
    for (const offset of offsets) {
      const angle = pose.angle + offset;
      this.waves.push({ x: pose.x, y: pose.y, angle, distance: 0, range: stats.reach*(echo?stats.echoReach:1)*(heavy?1.24+(relics.dial?.20:0):1),
        heavy, damage, echo, touched, dead: false });
    }
  }
  guarded(e, angle) {
    return shielded(this,e) || (e.kind==='smith' && Math.cos(angle-e.angle)<-.1);
  }
  strike(e, damage, echo, angle, heavy=false, role) {
    if(this.guarded(e,angle)) {
      if(!e.hit)this.effect('ward',e.x,e.y-12,12);
      this.event('guard',{echo});
      e.hit=5;return;
    }
    e.hp-=damage;e.hit=6;
    if(echo&&this.run.relics.frost&&!e.major)e.stunned=Math.max(e.stunned,5);
    this.effect('hit',e.x,e.y-6,10,{angle,echo,heavy,role});
    if (e.hp <= 0) {
      e.alive = false; this.killsThisLife++; this.run.kills++;
      if(echo){this.run.echoKills++;if(this.run.relics.thread)this.player.hp=Math.min(this.stats.hp,this.player.hp+.5);}
      const major=e.major;
      this.effect('break',e.x,e.y-5,22,{echo, big:major, variant:e.variant});
      this.shake = Math.max(this.shake, major?7:2.2);
      if(e.kind==='mirror')this.trace=null;
      this.event('kill',{echo,major});
      if (this.stats.siphon && this.killsThisLife%4 === 0 && this.player.hp < this.stats.hp) {
        this.player.hp++; this.effect('heal',this.player.x,this.player.y,22); this.event('heal');
      }
    } else {
      if (!e.major) this.move(e, Math.cos(angle)*85, Math.sin(angle)*85,e.r);
      this.event('hit',{echo,heavy});
    }
  }
  hurt(damage,source) {
    const p = this.player;
    if (p.inv || p.hp <= 0) return;
    p.hp = Math.max(0,p.hp-damage*(this.run.assist ? .5 : 1)); p.inv=this.stats.grace+(this.run.relics.veil&&this.echoes.length?15:0); this.hitFlash=13; this.shake=4;
    if(!p.hp&&source)this.finalHit={id:source.id,kind:source.kind,attack:source.attack,x:source.x,y:source.y};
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
    this.bolts.push({ x:e.x, y:e.y, angle, speed, size, left:210, dead:false,source:{id:e.id,kind:e.kind,attack:e.attack,x:e.x,y:e.y} });
  }
  beginTell(e, target) {
    e.angle = angleTo(e,target); e.mode='tell'; e.hitPlayer=false;
    e.attack=e.attacks[e.pattern++%e.attacks.length];
    e.timer=e.wind-(e.major&&e.hp<e.maxHp*.5?8:0);
    if(e.attack==='trace'){
      const frames=[];for(let i=Math.max(0,this.tape.length-TRACE_LENGTH);i<this.tape.length;i++)frames.push(this.tape.at(i));
      this.trace={frames,index:-1,pose:null};e.timer=TRACE_WARNING;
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
    } else if(e.attack==='beam'){
      for(let i=0;i<5;i++)this.fire(e,e.angle,100+i*23,2.4);
    } else if(WATER_SPREAD[e.attack]){
      WATER_SPREAD[e.attack].forEach((offset,i)=>this.fire(e,e.angle+offset,59+i*3,3.2));
    } else if (e.attack==='fan') {
      const spread=e.kind==='mirror'&&e.hp>e.maxHp/2?1:angry?3:2;
      for(let i=-spread;i<=spread;i++) this.fire(e,e.angle+i*.18,94,2.6);
    } else this.fire(e,e.angle,85+this.run.floor*4);
    this.event('enemyShot');
  }
  specialEnemy(e) { return echoHunter(this,e) || copyEnemy(this,e); }
  meleeContact(e) {
    const p=this.player, reach=e.attack==='cleave'?26:e.r+6;
    if (dist(e,p)>=reach+3 || (e.attack==='cleave' && Math.cos(angleTo(e,p)-e.angle)<=-.2)) return false;
    this.hurt(e.kind==='boss'?2:1,e);
    return true;
  }
  boltContact(b) {
    if (dist(this.player,b)>=5+b.size) return false;
    this.hurt(1,b.source);
    return true;
  }
  enemyStep(e) {
    if (!e.alive || this.age < e.at) return;
    if (e.hit) e.hit--;
    if (e.stunned>0) {e.stunned--;return;}
    if (e.mode==='portal') {
      if (this.age-e.at < 35) return;
      e.mode='hunt'; this.effect('entry',e.x,e.y,14);
    }
    if(this.specialEnemy(e))return;
    if (e.mode==='tell') { if (--e.timer<=0) this.release(e); return; }
    if (e.mode==='lunge') {
      const speed=e.attack==='rush' ? (e.kind==='boss'?180:202) : 78;
      this.move(e, Math.cos(e.angle)*speed,Math.sin(e.angle)*speed,e.r);
      if (!e.hitPlayer) e.hitPlayer=this.meleeContact(e);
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
    if(this.plan.arena){
      const p=floorPoint(this.plan.arena,x,y,r);
      if(p.x!==x||p.y!==y)return true;
    }else if(x<defaultFloor.left||y<defaultFloor.top||x>defaultFloor.right||y>defaultFloor.bottom)return true;
    return this.plan.props.some(o=>Math.hypot(x-o.x,y-o.y)<o.r+r);
  }
  stepWave(w) {
    const speed=w.heavy?4.6:4.2;
    w.x+=Math.cos(w.angle)*speed; w.y+=Math.sin(w.angle)*speed; w.distance+=speed;
    if (w.distance>w.range || this.blocked(w.x,w.y,this.plan.arena?(w.heavy?6:4):0)) { w.dead=true; return; }
    for (const e of this.enemies) {
      if (!e.alive || e.mode==='portal' || w.touched.has(e.id) || dist(w,e)>e.r+(w.heavy?6:4)) continue;
      w.touched.add(e.id); this.strike(e,w.damage,w.echo,w.angle,w.heavy);
      if (!w.heavy) { w.dead=true; break; }
    }
  }
  projectiles() {
    for (const w of this.waves) this.stepWave(w);
    this.waves=this.waves.filter(w=>!w.dead);
    for (const b of this.bolts) {
      if(b.dead)continue;
      b.x+=Math.cos(b.angle)*b.speed/HZ; b.y+=Math.sin(b.angle)*b.speed/HZ;
      if (--b.left<=0 || this.blocked(b.x,b.y,this.plan.arena?b.size:0)) b.dead=true;
      else if (this.boltContact(b)) b.dead=true;
    }
    this.bolts=this.bolts.filter(b=>!b.dead);
  }
  rewind() {
    if (this.phase!=='active' || !this.tape.length || this.lockRewind) return;
    this.phase='rewind'; this.rewindClock=0; this.run.rewinds++;this.run.roomRewinds++;
    this.event('rewind');
  }
  updateEchoes() {
    for(const g of this.echoes)updateEcho(this,g);
  }
  tick(input=idleInput) {
    this.events.length=0;
    if(this.phase==='clear'||this.phase==='fallen')return;
    if(this.phase==='advance'){
      this.run.step++;this.room=roomFor(this.run);this.systems=roomSystems(this.room);this.plan=floorPlan(this.run);
      const hp=this.player.hp;this.reset();this.player.hp=Math.min(this.stats.hp,hp+1);this.event('circuit');return;
    }
    if (this.phase==='rewind') {
      if (++this.rewindClock>=REWIND_TICKS) {
        this.tapes.push(this.tape);if(this.tapes.length>capFor(this.run))this.tapes.shift();this.reset(); this.event('joined');
      }
      return;
    }
    this.run.ticks++;this.run.roomTicks++; this.shake*=.78; this.hitFlash=Math.max(0,this.hitFlash-1);
    this.effects=this.effects.filter(f=>--f.left>0);
    this.control(input);
    this.updateEchoes();
    this.act(this.player,false);
    for(const system of this.systems)system.onTick(this);
    for (const e of this.enemies) this.enemyStep(e);
    this.projectiles();captureMoment(this);this.age++;
    if(!this.remaining && this.systems.every(s=>s.isCleared(this))) {
      if(this.room.step+1<this.room.steps)this.phase='advance';
      else {this.phase='clear';this.event('clear');}
    }
    else if(this.player.hp<=0 && this.room.returnOnDeath){this.phase='fallen';this.event('fallen');}
    else if((this.player.hp<=0 || input.rewind)&&!this.lockRewind)this.rewind();
  }
}
