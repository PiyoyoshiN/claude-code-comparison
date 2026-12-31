import assert from 'node:assert/strict';
import {angleTo,dist,HZ} from '../content/math.mjs';
import {availableRoles} from '../company/roles.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,recordLife,inheritanceFor,chooseRestart,advanceRoom,loot,starLoot,readExpedition,settleRoom,succeedLife} from '../company/campaign.mjs';
import {inDanger,suspended} from '../company/lord.mjs';
import {movement} from './campaign-inputs.mjs';

function command(b){
  const p=b.player,e=b.closestEnemy(p);
  if(suspended(b.lord))return {};
  let goal={x:224,y:154};
  if(e){
    const a=angleTo(e,p),gap=dist(e,p);
    // Circle the other way through the three recorded positions in the normal duel.
    const turn=e.erasureUsed&&!b.run.reprise?-.68:.68;
    goal=gap>60?e:{x:e.x+45*Math.cos(a+turn),y:e.y+45*Math.sin(a+turn)};
  }
  if(b.guardian?.kind==='priestess'){
    const wave=b.guardian.technique?.rows?.some(row=>row.y+18>=p.y&&row.y<p.y&&!row.hit.has(p));
    if(wave||b.guardian.clockTell===3)return {x:p.x<224?1:-1,attack:true,skill:true,dash:true};
  }
  const danger=b.bolts.some(q=>dist(q,p)<16)||
    (b.lord&&b.lord.timer<=5&&inDanger(b.lord,p));
  const skill=!!e&&(p.role!=='blade'||dist(e,p)<42)&&(!b.lord||!p.skillCd&&dist(e,p)<47);
  return {...movement(b,goal),attack:true,skill,dash:!!danger&&!p.inv&&!p.dashCd};
}

export function withCompanions(role='blade'){
  const run=expedition(1212,role,5,1);
  const allies=[['ward',{heart:1}],['chime',{reach:1}],['blade',{edge:1}]];
  run.company=allies.filter(([id])=>id!==role).slice(0,2).map(([role,relics])=>
    ({...recordLife({...run,role,relics}),training:8}));
  return run;
}

// Generate the final checkpoint and keyboard replay together from an ordinary
// expedition. The browser doesn't need access to the live battle object.
export function rehearseCompany({reprise=false}={}){
  const wins=new Set(),roles=['ward','weaver','smith','archer','tide','chime','blade'];
  // Keep a second-form telegraph before the half-HP cutscene in the normal replay.
  let run=expedition(reprise?27182:27183,'blade',reprise?5:0,0,reprise),attempts=0,finale;
  const first=new CompanyBattle(run);
  for(let t=0;t<4500&&first.phase==='active';t++)first.tick();
  assert.equal(first.phase,'fallen');settleRoom(first);assert.ok(succeedLife(run,roles[0]));
  // The hard rehearsal starts without a saved party. Allow several attempts
  // from earlier regions to build one, and longer fights in the last room.
  const attemptsLimit=reprise?600:300,tickLimit=reprise?18000:9000;
  while(run.phase!=='won'&&attempts++<attemptsLimit){
    const b=new CompanyBattle(run),lord=b.lord;
    if(lord)finale={save:structuredClone(run),inputs:[],shots:{},reclaims:0};
    for(let tick=0;tick<tickLimit&&b.phase==='active';tick++){
      // Collect all seven roles for the reunion replay without relying on a timeout.
      const input=lord&&b.echoes.length<roles.length?{}:command(b);
      b.tick(input);
      if(!lord)continue;
      finale.inputs.push(input);
      if(b.events.some(e=>e.type==='reclaim'))finale.reclaims++;
      if(lord.mode==='tell'&&lord.timer===22)finale.shots['form'+lord.form]??=b.age;
      if(suspended(lord)&&lord.timer===50)finale.shots[lord.mode]=b.age;
      if(lord.returnTicks===5*HZ-5)finale.shots.duel=b.age;
      if(b.events.some(e=>e.type==='echoesReturn'))finale.shots.reunion=b.age+10;
    }
    assert.notEqual(b.phase,'active','Stalled at '+b.room.name);assert.ok(settleRoom(b));
    run=readExpedition(JSON.parse(JSON.stringify({version:1,run})));
    if(run.phase==='inherit'){
      const index=run.company.length-1;
      // A fall before the tide guardian is defeated cannot unlock the lancer.
      const unlocked=availableRoles(run.mastery);
      const role=reprise?roles[index%roles.length]:
        roles.find(id=>unlocked.includes(id)&&!run.company.some(g=>g.role===id))||'blade';
      const offer=reprise&&inheritanceFor(run,role);
      if(reprise&&lord)assert.ok(chooseRestart(run,11));
      assert.ok(succeedLife(run,role,offer?offer.items.slice(0,offer.limit):[]));
      continue;
    }
    wins.add(run.position);
    if(run.phase==='reward'){
      const options=loot(run),priority=['vessel','survive'];
      if(reprise)priority.push('reverse','heartSR','barrierSR');
      priority.push('heart','barrier');
      if(reprise)priority.push('armor','swift','sturdy');
      priority.push('doubleDash','edge','hasteR','hasteSR','split');
      const item=priority.find(id=>options.includes(id))||options.find(id=>!['ruthless','blood','glassTower'].includes(id))||options[0]||'rest';
      const stars=starLoot(run);
      const star=['archive','mirror','chorus',reprise?'regicide':'alone'].find(id=>stars.includes(id));
      const n=run.position;assert.ok(advanceRoom(run,item,star));assert.equal(advanceRoom(run,item),false);assert.equal(run.position,n+1);
    }
  }
  assert.equal(run.phase,'won');
  return {run,wins:wins.size,finale};
}
