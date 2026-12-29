import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,normalCompanyFor,lifeStats,lifeLevel,fieldCompany,readExpedition,recordLife,
  settleRoom,chooseRestart,succeedLife,inheritanceFor,loot,bonusLoot,advanceRoom} from '../company/campaign.mjs';
import {gear} from '../company/gear.mjs';
import {earnedTitles} from '../company/honours.mjs';
import {profile} from '../company/party.mjs';

const saved=run=>JSON.parse(JSON.stringify({version:1,run}));
const reload=run=>readExpedition(saved(run));
const newHard=company=>expedition(101,'blade',5,0,true,company);
const fall=run=>assert.ok(settleRoom({run,phase:'fallen',stats:lifeStats(run)}));

function cleared(){
  const r=expedition(14,'archer',4,29);
  r.relics={vessel:1,edge:4};
  r.company=[
    recordLife({...r,position:3,role:'ward',relics:{edge:1}}),
    {...recordLife({...r,position:21,role:'ward',vigor:2,skips:1,
      relics:{bank:1,crit:3,critR:1,haste:2,heart:4,drain:1}}),training:7,drainCount:8},
    {...recordLife({...r,position:27,role:'smith',relics:{edge:1,heart:3,hasteSR:2}}),training:5}
  ];
  assert.ok(settleRoom({run:r,phase:'clear',player:{hp:1}}));
  return reload(r);
}

test('a previous normal clear starts hard with its roster but a fresh keeper and counters',()=>{
  const win=cleared(),record=normalCompanyFor(saved(win),win);
  const hard=reload(newHard(record)),deployed=fieldCompany(hard);
  assert.equal(hard.normalCount,3);
  assert.deepEqual(hard.company,win.company);
  assert.deepEqual(deployed,[hard.company[1],hard.company[2]]);
  assert.equal(lifeLevel(deployed[0]),lifeLevel(win.company[1]));
  assert.deepEqual(hard.relics,{});assert.equal(hard.hp,lifeStats(hard).hp);
  assert.equal(hard.position,0);assert.equal(hard.kills+hard.crosscuts+hard.echoKills+hard.ticks,0);
  const b=new CompanyBattle(hard);
  assert.deepEqual(b.echoes.map(g=>g.actor.role),['ward','smith']);
  assert.equal(b.echoes[0].actor.drainCount,8);
  assert.equal(b.echoes[0].actor.base.crit,.36*1.12); // One bank skip on the donor.
  assert.equal(b.echoes[0].actor.base.power,deployed[0].stats.power);
  b.perks.killed(b.player);
  assert.ok(settleRoom({run:hard,phase:'clear',echoes:b.echoes,player:b.player}));
  assert.equal(hard.company[1].training,8);assert.equal(hard.company[1].drainCount,9);
  assert.equal(hard.company[0].training,0);
  assert.equal(record[1].training,7);assert.equal(record[1].drainCount,8);
  assert.deepEqual(reload(hard).company,hard.company);
  hard.company[1].relics.crit=4;
  assert.equal(record[1].relics.crit,3);
  assert.deepEqual(normalCompanyFor({...saved(hard),normalCompany:record},hard),win.company);
  assert.deepEqual(newHard(record).company,win.company);
});

test('only a normal win supplies a new roster, never a living keeper, hard win or unfinished run',()=>{
  const win=cleared(),hard=newHard(win.company),again=expedition(19,'blade',5,0,false,hard.company);
  assert.deepEqual(again.company,[]);
  assert.deepEqual(expedition(19,'blade',4,0,true,win.company).company,[]);
  assert.deepEqual(normalCompanyFor(saved(hard),hard),[]);
  assert.deepEqual(normalCompanyFor(saved(again),again),[]);
  hard.phase='won';hard.position=29;
  hard.company.push(recordLife({...hard,role:'tide',relics:{bounty:1}}));
  assert.deepEqual(normalCompanyFor({...saved(hard),normalCompany:win.company},hard),win.company);
  const solo={...win,company:[]};
  assert.deepEqual(normalCompanyFor({...saved(solo),normalCompany:win.company},solo),[]);
  assert.deepEqual(newHard([]).company,[]);
  assert.deepEqual(normalCompanyFor({version:1,normalCompany:[null,{role:'missing'}]},hard),[]);
});

test('normal gear stays on its owner, and the hard keeper inherits only eligible tiers',()=>{
  const win=cleared(),hard=newHard(win.company);
  for(const position of [0,23,24,25,26,27,28]){
    const r={...hard,position,phase:'reward',lucky:true,bird:true,relics:{bounty:1,sand:1}};
    for(const pick of loot(r))for(const id of [pick,...bonusLoot(r,pick)])assert.notEqual(gear[id].tier,'N');
  }
  const r=reload({...hard,role:'ward',position:23,relics:{bank:1}});
  assert.ok(!earnedTitles([],r).includes('carry'));
  fall(hard);
  const offer=inheritanceFor(hard,'ward');
  assert.equal(offer.generation,2);assert.equal(offer.cleared,21);
  assert.deepEqual(offer.items.sort(),['bank','critR','heart']);
  assert.equal(succeedLife(hard,'ward',['haste']),false);
  assert.ok(succeedLife(hard,'ward',['bank','critR','heart']));
  assert.deepEqual(reload(hard).company.slice(0,3),win.company);
  assert.ok(earnedTitles([],reload(hard)).includes('heir'));
  assert.ok(earnedTitles([],reload(hard)).includes('carry'));
});

test('the first new life in hard counts from room one even if the last normal fall was in room 28',()=>{
  let r=newHard(cleared().company);
  for(let i=0;i<6;i++){
    assert.ok(settleRoom({run:r,phase:'clear',player:{hp:r.hp}}));
    assert.ok(advanceRoom(r,loot(r)[0]));r=reload(r);
  }
  r.relics={edge:2,heart:1};fall(r);r=reload(r);
  const offer=inheritanceFor(r,'blade');
  assert.equal(offer.cleared,6);assert.equal(offer.limit,2);
  assert.ok(succeedLife(r,'blade',['edge','heart']));
  assert.equal(r.position,5);assert.deepEqual(r.relics,{edge:1,heart:1});
  r.position=29;fall(r);assert.ok(chooseRestart(r,11));r=reload(r);
  assert.ok(succeedLife(r,'tide'));assert.equal(r.position,11);
  assert.equal(r.company.length,5);assert.equal(r.normalCount,3);
});

test('legacy normal echoes keep their original gear and stats without applying retired rules to a hard keeper',()=>{
  const win=expedition(51,'blade',5,29);
  win.phase='won';win.gearVersion=1;
  win.company=[recordLife({...win,role:'smith',position:18,relics:{crystal:1,tempo:2,drain:3,normal:2,echoReach:1}})];
  const old=reload(win),hard=reload(newHard(normalCompanyFor(saved(old),old)));
  assert.equal(hard.gearVersion,2);assert.deepEqual(hard.company,old.company);
  assert.match(profile(hard,0),/残響の結晶/);
  assert.equal(hard.company[0].gearVersion,1);
  const b=new CompanyBattle(hard),echo=b.echoes[0].actor;
  assert.equal(echo.base.forward,undefined);
  assert.ok(Number.isFinite(echo.base.reach));
  echo.hp=1;
  for(let n=0;n<10;n++)b.perks.killed(b.player);
  assert.equal(echo.hp,1);
  for(let n=0;n<10;n++)b.perks.killed(echo);
  assert.ok(Math.abs(echo.hp-1-.09*echo.maxHp)<1e-8);
  b.perks.fallen(b.echoes[0]);assert.equal(b.perks.shards.length,1);
  fall(hard);
  assert.deepEqual(inheritanceFor(hard,'smith').items,['echoReach']);
});
