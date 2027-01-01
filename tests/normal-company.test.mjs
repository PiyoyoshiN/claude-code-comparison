import test from 'node:test';
import assert from 'node:assert/strict';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,sharedCompanyFor,lifeStats,lifeLevel,fieldCompany,readExpedition,recordLife,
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
  const win=cleared(),record=sharedCompanyFor(saved(win),win);
  const hard=reload(newHard(record)),deployed=fieldCompany(hard);
  assert.equal(hard.normalCount,2);
  assert.deepEqual(hard.company,[{...win.company[1],lifeStart:0},{...win.company[2],lifeStart:17}]);
  assert.deepEqual(deployed,hard.company);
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
  assert.equal(hard.company[0].training,8);assert.equal(hard.company[0].drainCount,9);
  assert.equal(record[0].training,7);assert.equal(record[0].drainCount,8);
  assert.deepEqual(reload(hard).company,hard.company);
  const updated=sharedCompanyFor({...saved(hard),roster:record},hard);
  assert.deepEqual(updated,hard.company);
  hard.company[0].relics.crit=4;
  assert.equal(record[0].relics.crit,3);
  assert.equal(updated[0].relics.crit,3);
  assert.deepEqual(newHard(record).company,record);
});

test('all eight records survive a restart and either difficulty, without adding a living keeper',()=>{
  const win=cleared(),record=sharedCompanyFor(null,win);
  const hard=reload(newHard(record));
  assert.deepEqual(record.map(g=>g.role),['ward','smith']);
  const roles=['blade','chime','tide','conductor','weaver','archer'];
  for(const role of roles)hard.company.push(recordLife({...hard,position:27,role,relics:{bounty:1,heart:1}}));
  const archive=sharedCompanyFor({version:1,roster:record},reload(hard));
  assert.equal(archive.length,8);
  assert.equal(new Set(archive.map(g=>g.role)).size,8);
  hard.phase='won';hard.position=29;
  assert.deepEqual(sharedCompanyFor(null,reload(hard)),archive);
  const again=reload(expedition(19,'blade',5,0,false,archive));
  assert.deepEqual(again.company,archive);
  assert.deepEqual(again.relics,{});
  assert.equal(again.normalCount,8);
  assert.deepEqual(new CompanyBattle(again).echoes.map(g=>g.actor.role),archive.map(g=>g.role));
  fall(again);
  assert.deepEqual(inheritanceFor(again,'chime').items,['heart']);
  assert.equal(succeedLife(again,'chime',['bounty']),false);
  assert.equal(archive.find(g=>g.role==='chime').relics.bounty,1);
  assert.deepEqual(newHard(sharedCompanyFor({version:1,roster:archive},again)).company,archive);
  assert.deepEqual(expedition(1,'blade',0,0,false,archive).company.map(g=>g.role),['ward','blade','chime']);
  assert.deepEqual(expedition(1,'blade',5,29,false,archive).company,[]);
});

test('the strongest build wins, newest on ties, across old and new checkpoints',()=>{
  const win=cleared(),old={version:1,normalCompany:win.company};
  const archive=sharedCompanyFor(old,null);
  assert.deepEqual(archive,sharedCompanyFor(null,win));
  const hard=reload({...newHard([]),company:win.company,normalCount:3});
  assert.equal(hard.normalCount,3);
  assert.deepEqual(sharedCompanyFor(old,hard),archive);
  const other=expedition(12,'blade',5);
  other.company=[recordLife({...other,role:'smith',position:2,relics:{edge:1}})];
  assert.deepEqual(sharedCompanyFor(old,other),archive);
  const n=lifeLevel(archive[1])-1;
  other.company.push(recordLife({...other,role:'smith',position:4,relics:{edge:n}}));
  const latest=sharedCompanyFor({version:1,roster:archive},other);
  assert.equal(latest[1].origin,4);assert.equal(latest[1].lifeStart,0);
  assert.deepEqual(sharedCompanyFor({version:1,roster:[null,{role:'missing'}]},null),[]);
  assert.deepEqual(sharedCompanyFor({...old,version:2},null),[]);
  assert.deepEqual(newHard([]).company,[]);
});

test('compaction preserves a chosen room 30 retry and the first fresh start',()=>{
  const r=expedition(77,'smith',5,29);
  fall(r);assert.ok(chooseRestart(r,11));
  assert.ok(succeedLife(r,'ward'));r.position=24;r.relics={heart:2,edge:3,haste:4};
  fall(r);
  const roster=sharedCompanyFor(null,reload(r));
  assert.equal(roster[1].lifeStart,11);
  const fresh=reload(expedition(81,'blade',5,0,false,roster));
  fresh.position=6;fresh.relics={edge:1};fall(fresh);
  assert.equal(inheritanceFor(fresh,'ward').cleared,13);
  assert.equal(inheritanceFor(fresh,'blade').cleared,6);
  assert.equal(sharedCompanyFor(null,reload(fresh)).at(-1).lifeStart,0);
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
  assert.equal(offer.generation,1);assert.equal(offer.cleared,21);
  assert.deepEqual(offer.items.sort(),['bank','critR','heart']);
  assert.equal(succeedLife(hard,'ward',['haste']),false);
  assert.ok(succeedLife(hard,'ward',['bank','critR','heart']));
  assert.deepEqual(reload(hard).company.slice(0,2),sharedCompanyFor(null,win));
  assert.ok(earnedTitles([],reload(hard)).includes('heir'));
  assert.ok(!earnedTitles([],reload(hard)).includes('carry'));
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
  assert.equal(r.company.length,4);assert.equal(r.normalCount,2);
});

test('legacy normal echoes keep their original gear and stats without applying retired rules to a hard keeper',()=>{
  const win=expedition(51,'blade',5,29);
  win.phase='won';win.gearVersion=1;
  win.company=[recordLife({...win,role:'smith',position:18,relics:{crystal:1,tempo:2,drain:3,normal:2,echoReach:1}})];
  const old=reload(win),hard=reload(newHard(sharedCompanyFor(saved(old),old)));
  assert.equal(hard.gearVersion,2);assert.deepEqual(hard.company,[{...old.company[0],lifeStart:0}]);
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
