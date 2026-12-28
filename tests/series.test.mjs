import assert from 'node:assert/strict';
import test from 'node:test';
import {HZ,random} from '../content/math.mjs';
import {series,gear,regularIds,starIds,catalog,groupOf,stack,upgrade,equip,companySets,drawGear} from '../company/gear.mjs';
import {expedition,readExpedition,loot,bonusLoot,advanceRoom,recordLife,lifeLevel,lifeStats,
  settleRoom,inheritanceFor,succeedLife,ROLES} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {gearList,rewardCard} from '../company/journal.mjs';
import {profile,memberText} from '../company/party.mjs';
import {SHATTER,ERASE,RELEASE} from '../company/lord.mjs';
import {createRun,settingsFor} from '../company/debug.mjs';

const restore=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const valueTable={
  haste:[5,15,30],normal:[8,18,35],crit:[7,15,25],reach:[12,25,40],
  stride:[6,12,20],heart:[1,2,3],spring:[6,12,20],barrier:[10,20,35]
};

test('all 24 card values apply to the adjusted stats of every class and their echo',()=>{
  for(const role of Object.keys(ROLES)){
    const r=expedition(6,role,5),base=lifeStats(r);
    for(const [key,values] of Object.entries(valueTable)){
      const {ids}=series[key];
      assert.ok(ids.every(id=>gear[id].max===Infinity));
      assert.deepEqual(ids.map(id=>gear[id].tier),['N','R','SR']);
      for(const [i,value] of values.entries()){
        const id=ids[i],fraction=value/100;
        assert.equal(gear[id].value,value);
        r.relics={[id]:1};r.hp=lifeStats(r).hp;
        r.company=[recordLife(r)];
        const battle=new CompanyBattle(restore(r));
        for(const p of battle.party()){
          const s=p.base;
          close(s.cooldown,base.cooldown/(key==='haste'?1+fraction:1));
          close(s.crit,key==='crit'?fraction:0);
          close(s.speed,base.speed*(key==='stride'?1+fraction:1));
          close(s.reach,base.reach*(key==='reach'?1+fraction:1));
          close(s.area,1);
          close(s.hp,base.hp+(key==='heart'?value:0));
          close(s.dashCd,Math.round(base.dashCd*(key==='spring'?1-fraction:1)));
          close(p.shield,key==='barrier'?p.maxHp*fraction:0);
          if(key==='normal'){
            const hit=kind=>battle.perks.modify(battle.enemies[0],100,{actor:p,kind});
            close(hit('normal'),100+value);close(hit('skill'),100);
          }
        }
      }
    }
  }
});

test('a minute of consecutive attacks tracks the exact fractional cooldown, without banking idle frames',()=>{
  for(const role of Object.keys(ROLES)){
    const r=expedition(52,role,5),base=lifeStats(r);
    for(const [id,amount] of [['haste',5],['hasteR',15],['hasteSR',30]]){
      r.relics={[id]:1};r.company=[recordLife(r)];
      const b=new CompanyBattle(r),p=b.player,echo=b.echoes[0].actor;
      const exact=base.cooldown/(1+amount/100),time=60*HZ;
      b.plan.props=[];b.enemies=[Object.assign(b.enemies[0],{x:222,y:150,mode:'recover',hp:1e8,maxHp:1e8,at:0})];
      Object.assign(echo,{x:210,y:150,skillCd:time+1});
      Object.assign(p,{x:210,y:150});
      for(let i=0;i<time;i++){
        b.control({attack:true});b.updateEchoes();
        b.waves.length=0;b.effects.length=0;
      }
      for(const actor of [p,echo])assert.ok(Math.abs(actor.combo-time/exact)<=1,role+' '+id+' '+actor.combo);
      for(let i=0;i<50;i++)b.control({});
      b.control({attack:true});assert.equal(p.cd,Math.round(exact));
    }
  }
});

test('mixed ranks add to level and power, but each stat still counts once towards sets',()=>{
  const r=expedition(126);
  r.relics={haste:2,hasteR:1};r.phase='reward';
  assert.ok(loot(r).includes('hasteSR'));
  assert.deepEqual(upgrade(r.relics,'hasteSR'),{count:3,total:25,after:55});
  assert.match(rewardCard(r.relics,'hasteSR',[]),/＋25% → ＋55%/);
  assert.doesNotMatch(rewardCard(r.relics,'hasteSR',[]),/合計/);
  const pack=rewardCard({crit:1},'heart',['critR','haste']);
  assert.match(pack,/会心率＋15%/);
  assert.match(pack,/＋7% → ＋22%/);
  assert.doesNotMatch(pack,/合計|pt/i);
  assert.doesNotMatch(gearList(r.relics)+rewardCard({},'edge',[]),/Infinity|交換|3\/3/);
  const saved=restore(r),level=lifeLevel(saved);
  assert.ok(advanceRoom(saved,'hasteSR'));
  assert.deepEqual(restore(saved).relics,{haste:2,hasteR:1,hasteSR:1});
  assert.equal(lifeLevel(saved),level+1);assert.equal(companySets(saved.relics).blade,1);
  close(lifeStats(saved).cooldown,21/1.55);
  assert.match(profile(saved,0),/攻撃速度＋55%/);
  assert.match(memberText(saved,0),/攻撃速度＋55%/);
  for(let n=0;n<7;n++)assert.ok(equip(saved.relics,'hasteSR'));
  assert.equal(stack(saved.relics,'haste').total,265);
  saved.relics.reach=1;saved.relics.normal=1;
  assert.equal(companySets(saved.relics).blade,3);
  assert.equal(lifeStats(saved).power,5);
});

test('flat stats scale beyond the old limits, while special effects stay unique',()=>{
  const r=expedition(7);
  for(const id of ['edge','glide','fang','brake','coil','critPower','wide','restHeal','iframe',
    'echoReach','memory','swift','armor','echoCrit','sturdy','critSR','springSR','heart','barrier']){
    for(let i=0;i<5;i++)assert.ok(equip(r.relics,id));
  }
  for(const id of ['drain','stun','combo','doubleDash','engine','reverse','alone']){
    assert.ok(equip(r.relics,id));assert.equal(equip(r.relics,id),false);
  }
  assert.deepEqual(restore(r).relics,r.relics);
  const s=lifeStats(r);
  assert.equal(s.crit,1);assert.equal(s.dashCd,1);
  assert.equal(s.hp,14);assert.equal(s.barrierRate,1);
  assert.equal(s.power,10);assert.equal(s.heavy,12);
  assert.equal(s.grace,122);assert.equal(s.dashTime,25);
  assert.equal(s.critMultiplier,3.5);assert.equal(s.area,2);
  const echo=recordLife({...r,role:'ward',relics:{}});
  r.hp=s.hp;r.company=[echo];
  const b=new CompanyBattle(r),a=b.echoes[0].actor;
  close(a.maxHp,echo.stats.hp*2.5);close(a.base.reach,echo.stats.reach*2);
  close(b.perks.incoming(a,10),10*.8**5);
  close(b.perks.movement(a),1.75);
  const foe=b.enemies[0];close(b.perks.power(a,foe),2);
  b.perks.rng=()=>.74;
  close(b.perks.modify(foe,1,{actor:a,kind:'normal'}),4);
});

test('each card in a tier has equal odds and a bundle never repeats a stat family',()=>{
  const rng=random(967);
  const distinct=ids=>assert.equal(new Set(ids.map(id=>groupOf(id))).size,ids.length);
  for(const tier of ['N','R','SR']){
    const pool=regularIds.filter(id=>gear[id].tier===tier);
    for(const [i,id] of pool.entries()){
      assert.deepEqual(drawGear(pool,1,()=>(i+.5)/pool.length),[id]);
    }
  }
  for(let i=0;i<1000;i++)distinct(drawGear(regularIds,3,rng));
  for(let seed=1;seed<=500;seed++){
    const run=expedition(seed,'blade',5,23,true);
    run.phase='reward';run.relics={bounty:1,heartN:2,heart:1};run.bird=true;
    const options=loot(run);distinct(options);
    for(const id of options){
      for(const star of [null,'comet']){
        const extra=bonusLoot(run,id,star);
        assert.equal(extra.length,star?2:3);
        distinct([id,...extra]);
        assert.ok(!['N','R'].includes(gear[extra[0]].tier));
      }
    }
  }
});

test('mixed stacks are preserved on the recorded life but only the highest tier can be inherited',()=>{
  const r=expedition(36,'blade',4,22);
  r.relics={heartN:2,heartSR:1,hasteR:1,haste:1,edge:1};
  settleRoom({run:r,phase:'fallen',stats:lifeStats(r)});
  const next=restore(r),offer=inheritanceFor(next,'blade');
  assert.deepEqual(new Set(offer.items),new Set(['heartSR','hasteR','edge']));
  assert.equal(succeedLife(next,'blade',['heartN']),false);
  assert.ok(succeedLife(next,'blade',['heartSR','hasteR']));
  assert.equal(next.hp,7);
  assert.deepEqual(next.company[0].relics,r.relics);
  assert.deepEqual(next.relics,{heartSR:1,hasteR:1});
  next.relics={stride:9,strideR:1,strideSR:1,heart:2,heartSR:3,crystal:1};
  assert.deepEqual(restore(next).relics,{stride:9,strideR:1,strideSR:1,heart:2,heartSR:3});
});

test('previously earned UR+ stays on the old life but cannot be inherited in normal',()=>{
  for(const hard of [false,true]){
    const r=expedition(90,'blade',5,7,hard);
    r.relics={heart:1,bounty:1,ruthless:1};
    settleRoom({run:r,phase:'fallen',stats:lifeStats(r)});
    const saved=restore(r),offer=inheritanceFor(saved,'blade');
    assert.equal(saved.company[0].relics.bounty,1);
    assert.equal(offer.items.includes('bounty'),hard);
    assert.equal(offer.items.includes('ruthless'),hard);
    assert.equal(succeedLife(saved,'blade',['bounty']),hard);
  }
});

function kill(b,attacker,kind='guard'){
  const enemy={...b.enemies[0],kind,id:b.run.kills,hp:1,maxHp:1,alive:true,mode:'recover'};
  for(let i=0;i<2;i++)b.strike(enemy,10,attacker!==b.player,0,false,attacker.role,{actor:attacker,kind:'extra'});
}
test('every actual kill counts once for each bearer across rooms, bonuses and a checkpoint',()=>{
  const r=expedition(412);
  r.relics={heart:3,drain:1};r.hp=4;
  r.company=[recordLife({...r,role:'ward',relics:{drain:1}}),recordLife({...r,role:'chime',relics:{}})];
  const b=new CompanyBattle(r);
  for(let i=0;i<9;i++)kill(b,i<6?b.player:b.echoes[1].actor);
  assert.equal(b.player.hp,4);assert.equal(b.player.drainCount,9);
  assert.equal(b.echoes[0].actor.drainCount,9);
  b.phase='clear';assert.ok(settleRoom(b));
  const saved=restore(r);assert.equal(saved.company[0].drainCount,9);
  assert.ok(advanceRoom(saved,loot(saved).find(id=>!gear[id].series&&gear[id].tier!=='UR')??loot(saved)[0]));
  const next=new CompanyBattle(restore(saved)),[owner,killer]=next.echoes.map(g=>g.actor);
  owner.hp=killer.hp=1;next.player.hp=4;
  kill(next,killer,'goldwing');
  close(next.player.hp,7);close(owner.hp,1+.3*owner.maxHp);close(killer.hp,1);
  assert.equal(next.player.drainCount,0);
  kill(next,next.player);assert.equal(next.player.drainCount,1);
  next.player.hp=next.player.maxHp;
  for(let i=0;i<9;i++)kill(next,next.player);
  assert.equal(next.player.drainCount,0);
  assert.equal(next.run.kills,20);
});

test('overheal shares only with the heal relic, and the final boss counts once across both transitions',()=>{
  const r=expedition(412,'blade',4,29);
  r.relics={drain:1,shareHeal:1};r.drainCount=9;
  r.company=[recordLife({...r,role:'ward',relics:{}})];
  const b=new CompanyBattle(r),e=b.lord,g=b.echoes[0].actor;
  g.hp=1;b.perks.heal(b.player,.3*b.player.maxHp);close(g.hp,1+.3*g.maxHp);
  for(const [ticks,count] of [[SHATTER,9],[ERASE,9],[RELEASE,0]]){
    b.strike(e,99999,false,0);
    for(let t=0;t<ticks;t++)b.tick();
    assert.equal(b.player.drainCount,count);
  }
  assert.equal(r.kills,1);
});

test('old in-progress saves retain stats, retired gear and the original kill counter under the new odds',()=>{
  const r=expedition(10507,'chime',4,23);
  delete r.gearVersion;r.phase='reward';
  r.relics={haste:2,heart:2,reach:3,tempo:2,glide:1,normal:2,crit:3,crystal:1};
  const old=restore(r),stats=lifeStats(old);
  assert.equal(old.gearVersion,1);assert.deepEqual(old.relics,r.relics);
  assert.equal(stats.hp,5);assert.equal(stats.cooldown,10);close(stats.reach,184.25);close(stats.speed,92.96);
  assert.equal(stats.dashCd,48);close(stats.crit,.3);
  assert.deepEqual(loot(old),['stride','vanguard','command']);
  assert.deepEqual(loot(old).map(id=>bonusLoot(old,id)),[['stun'],['stride'],['bomb']]);
  assert.match(gearList(old.relics,catalog(old)),/残響の結晶/);
  assert.ok(advanceRoom(old,'command'));
  old.relics.drain=3;old.drainCount=9;old.hp=1;
  old.company=[recordLife({...old,role:'blade',relics:{}})];
  const b=new CompanyBattle(restore(old));
  kill(b,b.echoes[0].actor);assert.equal(b.player.hp,1);
  kill(b,b.player);close(b.player.hp,1+.09*stats.hp);
  b.echoes[0].actor.inv=0;
  b.damageActor(b.echoes[0].actor,999,{});assert.equal(b.perks.shards.length,1);
  assert.equal(gear.crystal,undefined);
  assert.equal(gear.embrace.tier,'UR');assert.ok(!starIds.includes('embrace'));
  assert.equal(gear.sturdy.tier,'SR');assert.equal(gear.shareHeal.tier,'SR');
  assert.equal(gear.breach.tier,'SR');assert.equal(gear.drain.max,1);
});

test('manual test counts replace the selected player preset without editing the echoes',()=>{
  const settings=settingsFor('?debug=1&lord=1');
  const r=createRun({...settings,statGear:{haste:2,hasteSR:1,strideR:2,edge:7}});
  assert.equal(stack(r.relics,'haste').total,40);
  assert.equal(stack(r.relics,'stride').total,24);
  assert.equal(stack(r.relics,'heart').count,0);assert.equal(r.relics.edge,7);
  assert.deepEqual(r.company,createRun(settings).company);
});
