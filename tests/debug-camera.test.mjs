import test from 'node:test';
import assert from 'node:assert/strict';
import {W,H,HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {courses,settingsFor,trialRooms,trialView,createRun} from '../company/debug.mjs';
import {FieldCamera,FieldRenderer,edgePoint,roomView} from '../company/camera.mjs';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' differs from '+y);

test('campaign view follows the room type across the full route and keeps a combat view through the three shelters',()=>{
  const renderer=Object.create(FieldRenderer.prototype);
  renderer.camera=new FieldCamera();
  const player={x:W/2,y:H/2};
  const width=age=>renderer.camera.follow(player,age,W,false,true).width;
  renderer.enterRoom(ROOMS[0],false);
  let prior=80;
  for(const room of ROOMS){
    const expected=[5,11,17,23,30].includes(room.index+1)?100:80;
    assert.equal(roomView(room),expected);
    renderer.enterRoom(room,true);
    near(width(0),W*prior/100);
    near(width(22),W*expected/100);
    prior=expected;
  }
  renderer.enterRoom(ROOMS[0],false);
  near(width(0),W*.8);
  renderer.enterRoom(ROOMS.at(-1),false);
  near(width(0),W);
  renderer.reduced=true;
  renderer.enterRoom(ROOMS[5],true);
  near(width(0),W*.8);
});

test('trial links preserve single-room and finale shortcuts, and stop at the last room',()=>{
  assert.deepEqual(courses,[[3,4,5],[9,10,11],[15,16,17],[21,22,23],[28,29]]);
  const initial=settingsFor('?debug=1');
  assert.deepEqual(trialRooms(initial),[4]);
  assert.deepEqual(settingsFor('?debug=1&course=6&view=900&room=0'),initial);
  const finale=settingsFor('?debug=1&course=3&lord=2&half=1');
  assert.deepEqual(trialRooms(finale),[29]);
  assert.ok(finale.secondForm&&finale.secondHalf);
  const single=settingsFor('?debug=1&room=13&view=65');
  assert.equal(ROOMS[single.position].name,'食刻の観測台');
  assert.deepEqual(single.allies,['ward','chime','archer']);
  for(const room of ROOMS)assert.equal(trialView(room.index,65),room.guardian?100:65);
});

test('each leg rebuilds the same party with full HP, including both legs of the finale',()=>{
  for(const id of [1,2,3,4,5]){
    const settings=settingsFor('?debug=1&course='+id);
    assert.equal(settings.view,80);
    assert.equal(settings.power,id===5?75:0);
    const rooms=trialRooms(settings);
    assert.deepEqual(rooms.map(i=>trialView(i,settings.view)),id===5?[80,100]:[80,100,80]);
    const shape=({role,hp,vigor,relics,company})=>({
      role,hp,vigor,relics,company:company.map(({origin,...build})=>build)
    });
    const setup=position=>createRun({...settings,position,statGear:{normal:7,reach:4},gear:['ruthless']});
    const original=shape(setup(rooms[0]));
    for(const position of rooms){
      const run=setup(position);
      assert.equal(run.position,position);
      assert.ok(run.company.every(ally=>ally.origin===position));
      assert.deepEqual(shape(run),original);
      run.hp=0;run.relics.reach=777;run.company.pop();
    }
  }
});

test('ordinary zoom does not change encounter simulation, equipment or the outcome',()=>{
  const result=view=>{
    const settings=settingsFor('?debug=1&course=2&view='+view);
    return trialRooms(settings).map(position=>{
      const b=new CompanyBattle(createRun({...settings,position}));
      const camera=new FieldCamera();
      camera.change(trialView(position,view),0,true);
      while(b.age<1800&&b.phase==='active'){
        const dodge=position===10&&b.age===80;
        b.tick({x:dodge?1:0,y:0,attack:true,dash:dodge});
        camera.follow(b.player,b.age,W,false,false);
      }
      assert.equal(b.phase,'clear');
      return [b.age,b.player.hp,b.enemies.map(e=>e.hp)];
    });
  };
  const full=result(100);
  assert.deepEqual(result(80),full);assert.deepEqual(result(65),full);
});

test('the lens eases in both directions, tolerates a quick reversal and respects reduced motion',()=>{
  const camera=new FieldCamera(),player={x:W/2,y:H/2};
  const follow=(tick,reduced=false)=>camera.follow(player,tick,W,reduced,false);
  const ticks=Math.round(.44*HZ);
  camera.change(80,0,false);
  near(follow(0).width,W*.8);
  camera.change(100,0,true);
  near(follow(0).width,W*.8);near(follow(ticks/2).width,W*.9);
  near(follow(ticks).height,H);
  camera.change(65,0,true);
  const intermediate=follow(ticks/2).height;
  near(intermediate,H*.825);
  camera.change(80,ticks/2,true);
  near(follow(ticks/2).height,intermediate);near(follow(ticks,true).height,H*.8);
});

test('portrait and desktop keep fast players in frame and correctly invert pointer positions',()=>{
  for(const width of [148,239,W]){
    const r=Object.create(FieldRenderer.prototype);
    const box={left:45,top:81,width:width*3,height:H*3};
    r.canvas={width:width*2,getBoundingClientRect:()=>box};
    r.c={setTransform(a,b,c,d,e,f){this.transform={a,d,e,f};},translate(){}};
    r.camera=new FieldCamera();
    const b={age:0};
    for(const view of [65,80,100,65]){
      r.setView(view,b.age,false);
      for(const player of [{x:19,y:39},{x:W-12,y:H-9},{x:W/2,y:H/2}]){
        b.age++;
        r.positionCamera(b,player);
        if(view===100){assert.equal(r.viewWidth,width);continue;}
        const {x,y,width:w,height:h}=r.camera.frame;
        near(w,width*view/100);near(h,H*view/100);
        assert.ok(x>=0&&y>=0&&x+w<=W+.001&&y+h<=H+.001);
        assert.ok(x<=player.x&&player.x<=x+w&&y<=player.y&&player.y<=y+h);
        const {a,d,e,f}=r.c.transform;
        const aim=r.pointToWorld(box.left+(player.x*a+e)*1.5,box.top+(player.y*d+f)*1.5);
        near(aim.x,player.x);near(aim.y,player.y);
      }
    }
    r.setView(100,0,true);
    r.positionCamera({age:1,lord:{mode:'erase'}},{x:160,y:110});
    assert.equal(r.camera.fraction,1);
  }
});

test('outside indicators cover all four edges and stop once the target is visible',()=>{
  const frame={x:100,y:50,width:200,height:150};
  assert.equal(edgePoint(frame,110,180,7),null);
  for(const [x,y,edge] of [[37,70,'left'],[333,80,'right'],[150,30,'top'],[305,230,'bottom']]){
    const p=edgePoint(frame,x,y,7);
    assert.equal(p.edge,edge);
    assert.ok(p.x>=107&&p.x<=293&&p.y>=57&&p.y<=193);
    assert.ok(Number.isFinite(p.angle)&&p.distance>0);
  }
});
