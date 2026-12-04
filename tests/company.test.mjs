import test from 'node:test';
import assert from 'node:assert/strict';
import {angleTo,dist,HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {scaleEnemy} from '../content/enemies.mjs';
import {SAVE_KEY,ROLES,expedition,practice,lifeStats,recordLife,readExpedition,settleRoom,succeedLife,advanceRoom,loot} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {movement} from './campaign-inputs.mjs';
import {SAVE_KEY as CLASSIC_KEY} from '../ui/progress.mjs';

const restore=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
function idle(b,max=4500){for(let i=0;i<max&&b.phase==='active';i++)b.tick();return b.phase;}
test('a real death stores that exact build once, including after closing and reopening the game',()=>{
  const r=expedition(51021,'chime');
  r.relics={edge:2,reach:3,heart:1,split:1,tempo:2};r.vigor=1;r.hp=lifeStats(r).hp;
  const fight=new CompanyBattle(r),expected={...fight.stats};
  assert.equal(idle(fight),'fallen');assert.ok(settleRoom(fight));assert.equal(settleRoom(fight),false);
  const loaded=restore(r);assert.deepEqual(loaded.company[0].stats,expected);assert.equal(loaded.company.length,1);
  assert.ok(succeedLife(loaded,'ward'));assert.equal(succeedLife(loaded,'blade'),false);
  const next=new CompanyBattle(loaded),g=next.echoes[0];
  assert.equal(g.actor.hp,expected.hp);assert.equal(g.build.role,'chime');assert.deepEqual(g.build.relics,r.relics);
  assert.notEqual(next.stats.power,expected.power);assert.deepEqual(loaded.relics,{});assert.equal(loaded.position,r.position);
  loaded.relics.reach=1;assert.equal(g.build.relics.reach,3);
  assert.equal(SAVE_KEY===CLASSIC_KEY,false);
  assert.equal(readExpedition({version:1,run:{...loaded,phase:'inherit',company:[]}}),null);
});
test('an heir independently changes target and uses the late life’s range, power and attack interval',()=>{
  const run=expedition(7,'ward'),past=expedition(7,'chime');
  past.relics={edge:3,reach:2,tempo:2};run.company.push(recordLife(past));
  const b=new CompanyBattle(run),g=b.echoes[0],p=g.actor,s=g.build.stats;
  b.plan.props=[];Object.assign(p,{x:210,y:138});Object.assign(b.player,{x:210,y:180});
  const foe=x=>({...scaleEnemy({kind:'guard',x,y:138,id:x,variant:0,at:0},run),mode:'recover',timer:1000,hp:100,maxHp:100});
  const left=foe(120),right=foe(306);b.enemies=[left,right];b.updateEchoes();
  assert.equal(p.cd,s.cooldown);assert.ok(Math.cos(p.angle)<0);assert.equal(b.waves.length,1);
  assert.equal(b.waves[0].range,s.reach);assert.equal(b.waves[0].damage,s.power);
  for(let i=0;i<26;i++)b.projectiles();assert.equal(left.hp,100-s.power);
  left.alive=false;
  for(let i=0;i<s.cooldown;i++)b.updateEchoes();
  assert.ok(Math.cos(p.angle)>0);assert.equal(b.waves[0].damage,s.power);
  const trial=new CompanyBattle(practice());assert.equal(idle(trial),'clear');assert.equal(trial.run.echoKills,8);
});
test('guarding, healing, dodging, downed companions and re-entry respect each actor’s state',()=>{
  const b=new CompanyBattle(practice()),[guard,healer]=b.echoes;
  for(const g of b.echoes){g.actor.x=b.player.x;g.actor.y=b.player.y;g.actor.inv=0;}
  const old=b.player.hp;b.player.inv=0;
  b.useSkill(guard.actor,guard.build.stats,true);b.damageActor(b.player,2,{});
  assert.equal(b.player.hp,old);assert.ok(b.boltContact({x:b.player.x+12,y:b.player.y,size:2}));
  guard.actor.ward=0;b.damageActor(b.player,2,{});assert.equal(b.player.hp,old-2);
  assert.ok(b.useSkill(healer.actor,healer.build.stats,true));assert.equal(b.player.hp,old);
  assert.equal(b.useSkill(healer.actor,healer.build.stats,true),false);
  b.bolts=[{x:healer.actor.x-15,y:healer.actor.y,angle:0,size:2,dead:false}];
  assert.ok(b.evade(healer,null));assert.equal(healer.actor.dashCd,healer.build.stats.dashCd);
  b.damageActor(guard.actor,99,{});assert.equal(guard.pose,null);
  assert.equal(b.run.company.length,2);assert.equal(new CompanyBattle(b.run).echoes[0].actor.hp,guard.build.stats.hp);
});
test('an expedition can finish all thirty rooms with real combat inputs, joined lives and resumed rewards',()=>{
  let run=expedition(27182,'blade'),wins=0,attempts=0;
  const first=new CompanyBattle(run);assert.equal(idle(first),'fallen');settleRoom(first);succeedLife(run,'ward');
  while(run.phase!=='won'&&attempts++<75){
    const b=new CompanyBattle(run);
    for(let tick=0;tick<9000&&b.phase==='active';tick++){
      const e=b.closestEnemy(b.player);
      let goal={x:224,y:154};
      if(e){
        const a=angleTo(e,b.player),gap=dist(e,b.player);
        goal=gap>60?e:{x:e.x+45*Math.cos(a+.68),y:e.y+45*Math.sin(a+.68)};
      }
      const danger=b.bolts.some(q=>dist(q,b.player)<16);
      b.tick({...movement(b,goal),attack:true,skill:!!e&&(run.role!=='blade'||dist(e,b.player)<42),dash:danger&&!b.player.inv});
    }
    assert.notEqual(b.phase,'active','Stalled at '+b.room.name);assert.ok(settleRoom(b));
    run=restore(run);
    if(run.phase==='inherit'){succeedLife(run,['blade','ward','chime'][run.company.length%3]);continue;}
    wins++;
    if(run.phase==='reward'){
      const options=loot(run),item=['edge','tempo','spine','split','heart'].find(id=>options.includes(id))||options[0]||'rest';
      const n=run.position;assert.ok(advanceRoom(run,item));assert.equal(advanceRoom(run,item),false);assert.equal(run.position,n+1);
    }
  }
  assert.equal(run.phase,'won');assert.equal(wins,ROOMS.length);assert.ok(run.echoKills>0);assert.ok(run.ticks>HZ*30);
  assert.ok(Object.hasOwn(ROLES,run.company[0].role));
});
