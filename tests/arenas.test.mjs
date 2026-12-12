import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,newRun,Tape} from '../engine.mjs';
import {ROOMS,roomsFor} from '../content/rooms.mjs';
import {floorPoint} from '../content/arenas.mjs';
import {expedition,recordLife} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';

function battleAt(room,coop){
  const run=coop?expedition(412):newRun(412);
  run.tower=room.tower;run.floor=roomsFor(run).findIndex(r=>r.id===room.id);
  run.position=room.index;
  if(!coop)return new Battle(run);
  run.company=['ward','chime','archer'].map(role=>recordLife({...run,role}));
  return new CompanyBattle(run);
}

test('both campaigns place every combatant and plate on its regional floor',()=>{
  const images=new Set();
  for(const room of ROOMS){
    for(const coop of [false,true]){
      const b=battleAt(room,coop),arena=b.plan.arena;
      if(room.rest||(!coop&&room.foes[0]==='lord')){assert.equal(arena,null);continue;}
      images.add(arena.image);
      for(const a of [b.player,...b.enemies,...b.echoes.map(g=>g.actor),...b.plan.plates]){
        assert.equal(b.blocked(a.x,a.y,a.r??5),false,room.name+' '+(a.kind||'party or plate'));
      }
      if(room.guardian){
        assert.deepEqual([b.enemies[0].x,b.enemies[0].y],arena.boss);
        assert.deepEqual([b.player.x,b.player.y],arena.entry);
        if(room.tower==='tide')assert.deepEqual(b.enemies.map(e=>e.kind),['priestess']);
      }
    }
  }
  assert.equal(images.size,9);
});

test('wall contact follows the northern wall, curved rim and concave shoreline',()=>{
  const cases=[
    ['tower',[224,50],[224,65]],['forge',[225,55],[225,76]],['sky',[224,46],[224,66]],
    ['tide',[224,58],[224,77]],['heart',[224,50],[224,71]]
  ];
  for(const [tower,wall,floor] of cases){
    const b=battleAt(ROOMS.find(r=>r.tower===tower),true);
    assert.ok(b.blocked(...wall));assert.ok(!b.blocked(...floor,5));
  }
  for(const [tower,off,on] of [
    ['tower',[26,222],[63,228]],['forge',[44,116],[68,122]],
    ['sky',[63,220],[100,210]],['tide',[49,157],[44,189]]
  ]){
    const b=battleAt(ROOMS.find(r=>r.tower===tower&&r.guardian),true);
    assert.ok(b.blocked(...off));assert.ok(!b.blocked(...on,5));
    const field=b.plan.arena;
    for(const r of [5,14]){
      const body={x:b.player.x,y:b.player.y};
      const waypoints=[[224,125]];
      for(const [i,[x,y]] of field.outline.entries()){
        const [nx,ny]=field.outline[(i+1)%field.outline.length];
        waypoints.push([x,y],[(x+nx)/2,(y+ny)/2]);
      }
      for(const [i,[x,y]] of waypoints.entries()){
        const target=floorPoint(field,x,y,r);
        for(let j=0;j<110;j++){
          const a=Math.atan2(target.y-body.y,target.x-body.x);
          const speed=Math.min(246,50*Math.hypot(target.x-body.x,target.y-body.y));
          b.move(body,speed*Math.cos(a),speed*Math.sin(a),r);
          assert.ok(!b.blocked(body.x,body.y,r),field.image+' rim '+i);
          if(Math.hypot(target.x-body.x,target.y-body.y)<5)break;
        }
        assert.ok(Math.hypot(target.x-body.x,target.y-body.y)<5,field.image+' unreachable rim '+i);
      }
    }
  }
});

test('player dash, archived ghosts and both projectile types respect the new wall',()=>{
  const room=ROOMS.find(r=>r.tower==='sky'&&r.guardian),b=battleAt(room,false);
  const tape=new Tape();tape.add(224,49,0,0);
  b.guests=[tape];b.reset();b.updateEchoes();
  assert.ok(!b.blocked(b.echoes[0].pose.x,b.echoes[0].pose.y,5));
  Object.assign(b.player,{x:224,y:109});
  for(let i=0;i<16;i++)b.control({y:-1,dash:i===0});
  assert.equal(b.player.y,106);
  b.bolts=[{x:224,y:107,angle:-Math.PI/2,speed:200,size:3,left:2}];
  b.waves=[{x:224,y:109,angle:-Math.PI/2,heavy:true,distance:0,range:100,touched:new Set()}];
  b.projectiles();assert.equal(b.bolts.length,0);assert.equal(b.waves.length,0);
});
