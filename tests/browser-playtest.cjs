const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

async function finalRehearsal(sound){
  const {freshMeta,createExpedition,battleFor,visit,measure,reward}=await import('../ui/progress.mjs');
  const {solveRoom}=await import('./campaign-inputs.mjs');
  const {choicesFor}=await import('../content/relics.mjs');
  const meta=freshMeta();meta.sound=sound;meta.assist=true;meta.clears=['tower','forge','sky','tide'];
  meta.marks={edge:2,heart:2,echo:2,grace:2,voices:2,step:1,tone:2};
  const run=createExpedition(meta,'heart',0,1473);
  for(let floor=0;floor<6;floor++){
    run.floor=floor;run.step=0;run.roomTicks=0;run.roomRewinds=0;
    visit(meta,run);const b=battleFor(run);solveRoom(b);measure(meta,b,true);reward(meta,b);
    const pick=choicesFor(run)[0];run.relics[pick]=(run.relics[pick]||0)+1;
  }
  run.floor=6;run.step=0;run.roomTicks=0;run.roomRewinds=0;
  for(let form=0;form<2;form++){run.form=form;solveRoom(battleFor(run));}
  run.form=2;visit(meta,run);
  const saved=JSON.stringify({version:2,meta,slot:{run,tapes:[]}});
  const b=battleFor(run),tick=b.tick.bind(b),frames=[];
  b.tick=(input={})=>{
    const angle=Number.isFinite(input.aim)?input.aim:b.player.angle;
    frames.push([input.x||0,input.y||0,!!input.dash,b.player.x+40*Math.cos(angle),b.player.y-6+40*Math.sin(angle)]);
    tick(input);
  };
  solveRoom(b);assert.ok(b.final.done&&b.final.voices===5);
  return {saved,frames};
}
async function testCampaign({rpc,evaluate,until,click,press,advance,action,value,state,snap,interfaceOnly}){
  await click('pause');await action('home');
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
  await rpc('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false});
  const key='afterbell.belfry.save.v1';
  async function restore(saved){
    await evaluate('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(saved)+')');
    await rpc('Page.reload');await until("document.getElementById('start-label')?.textContent==='鐘守の詰所へ' && document.querySelector('#start canvas').width===24");
  }
  await restore(JSON.stringify({version:2,meta:{sound:false}}));
  await click('start');await action('field-guide');
  assert.equal(await value('dialog-title'),'魔物手帳');
  const allSpecies=await evaluate(`(()=>{
    const found=new Set(),region=document.querySelector('[data-region]');
    for(const option of region.options){
      region.value=option.value;region.dispatchEvent(new Event('change',{bubbles:true}));
      for(const button of document.querySelectorAll('[data-foe]')){
        button.click();found.add(button.dataset.foe);
        if(document.querySelector('.specimen-notes h3').textContent!==button.textContent)throw Error('Wrong species');
      }
    }
    return [...found];
  })()`);
  assert.equal(allSpecies.length,12);
  const completeSheet=await evaluate(`(async()=>{
    const {FIELD_GUIDE,FOE_SHEET,FOE_CELL,FOE_POSES}=await import('./content/field-guide.mjs');
    const sheet=new Image();sheet.src=FOE_SHEET;await sheet.decode();
    const entries=Object.values(FIELD_GUIDE);
    if(sheet.width!==FOE_CELL*FOE_POSES||sheet.height!==FOE_CELL*entries.length)return false;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=FOE_CELL;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    return entries.every(({row})=>{
      const poses=new Set();
      for(let i=0;i<FOE_POSES;i++){
        ctx.clearRect(0,0,FOE_CELL,FOE_CELL);
        ctx.drawImage(sheet,i*FOE_CELL,row*FOE_CELL,FOE_CELL,FOE_CELL,0,0,FOE_CELL,FOE_CELL);
        if(!ctx.getImageData(0,0,FOE_CELL,FOE_CELL).data.some((v,n)=>n%4===3&&v))return false;
        poses.add(canvas.toDataURL());
      }
      return poses.size>1;
    });
  })()`);
  assert.ok(completeSheet);
  await evaluate("document.querySelector('[data-pose]').click()");
  assert.equal(await evaluate("document.querySelector('[data-pose]').getAttribute('aria-pressed')"),'true');
  await snap('field-guide-desktop');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("(()=>{const el=document.querySelector('[data-species]');el.value='greater';el.dispatchEvent(new Event('change',{bubbles:true}));})()");
  assert.equal(await evaluate("document.querySelector('.specimen-notes h3').textContent"),'刻を呑むもの');
  assert.ok(await evaluate("document.querySelector('[data-species]').clientWidth>0&&document.querySelector('#dialog').scrollWidth===document.querySelector('#dialog').clientWidth"));
  await snap('field-guide-mobile');
  await rpc('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false});
  await action('close');await action('close');
  await click('start');await action('settings');await action('assist');assert.equal(await evaluate("document.querySelector('[data-action=assist]').getAttribute('aria-pressed')"),'true');
  await action('assist');await action('back');await action('depart');
  await click('pause');await action('field-guide');await action('close');
  assert.equal(await value('dialog-title'),'一時停止');await action('close');
  await evaluate(`(()=>{
    const ctx=document.getElementById('arena').getContext('2d'),draw=ctx.drawImage;
    window.foePoses=new Set();
    ctx.drawImage=function(image,...args){
      if(image.src?.endsWith('/foes.png'))foePoses.add(args[0]);
      return draw.call(this,image,...args);
    };
  })()`);
  const moveKey=(k,down)=>press(down?'keyDown':'keyUp','Key'+k,k.toLowerCase(),k.charCodeAt(0));
  async function waitForFall(){
    for(let n=0;n<60&&await value('dialog')==='';n++)await advance(100);
    assert.equal(await value('dialog-title'),'最期の記録');
  }
  await moveKey('D',true);await advance(18);await moveKey('D',false);
  await moveKey('A',true);await advance(18);await moveKey('A',false);await waitForFall();
  assert.ok(await evaluate("foePoses.has(0)&&[...foePoses].some(x=>x>0)"));
  const firstDeath=await state();assert.equal(firstDeath.slot.tapes.length,1);
  await evaluate("(()=>{const r=document.getElementById('memory-time');r.value=r.max;r.dispatchEvent(new Event('input',{bubbles:true}))})()");
  assert.equal(await value('memory-clock'),'被弾');
  assert.ok(await evaluate("document.querySelector('.memory figcaption b').textContent!=='最後の被弾'"));
  await action('memory-play');await advance(12);assert.ok((await value('memory-clock')).includes('秒'));
  await snap('memory-desktop');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await snap('memory-mobile');
  const retry=await evaluate("(()=>{const r=document.querySelector('[data-action=retry-here]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,visible:r.bottom<=innerHeight&&r.left>=0&&document.documentElement.scrollWidth===innerWidth}})()");
  assert.ok(retry.visible);
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:retry.x,y:retry.y,id:1}]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until("document.getElementById('modal-layer').hidden");
  assert.equal(await value('echo-count'),'01');assert.equal((await state()).slot.run.seed,firstDeath.slot.run.seed);
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
  await rpc('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false});
  await advance(42);
  await moveKey('A',true);await advance(18);await moveKey('A',false);
  await moveKey('D',true);await moveKey('K',true);await advance(8);await moveKey('K',false);await moveKey('D',false);
  assert.ok((await value('notice')).includes('交差斬り'));await snap('crosscut');
  await click('pause');assert.equal((await state()).slot.run.crosscuts,1);await action('close');
  await waitForFall();const secondDeath=await state();assert.equal(secondDeath.slot.tapes.length,2);
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await rpc('Page.reload');await until("document.querySelector('#start canvas')?.width===24");await click('start');await action('resume');
  assert.equal(await value('echo-count'),'02');assert.equal((await state()).slot.run.seed,firstDeath.slot.run.seed);
  await waitForFall();await advance(45);assert.equal(await value('memory-clock'),'被弾');
  await action('memory-play');await advance(12);assert.ok((await value('memory-clock')).includes('秒'));
  await action('fall-post');assert.equal((await state()).slot,null);
  await action('depart');assert.equal(await value('echo-count'),'03');
  await click('pause');await action('home');await action('close');
  await rpc('Emulation.setEmulatedMedia',{features:[]});
  const ending=await finalRehearsal(!interfaceOnly);await restore(ending.saved);
  await click('start');await action('resume');await advance(0);
  assert.equal(await value('echo-count'),'05');
  await until("document.querySelector('#arena').getBoundingClientRect().width>300");
  const box=await evaluate("(()=>{const r=document.getElementById('arena').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()");
  await evaluate(`window.addEventListener('pointerdown',e=>window.testPointer=e.pointerId,{capture:true,once:true});
    window.driveEnding=(rows)=>{
      window.testKeys??=new Set();
      const area=document.getElementById('arena'), rect=area.getBoundingClientRect();
      for(const [x,y,dash,ax,ay] of rows){
        const desired={KeyA:x<0,KeyD:x>0,KeyW:y<0,KeyS:y>0,KeyK:dash,KeyJ:true};
        for(const [code,down] of Object.entries(desired))if(testKeys.has(code)!==down){
          window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code.slice(-1).toLowerCase(),bubbles:true,cancelable:true}));
          down?testKeys.add(code):testKeys.delete(code);
        }
        area.dispatchEvent(new PointerEvent('pointermove',{pointerId:testPointer,pointerType:'mouse',clientX:rect.left+ax*rect.width/448,clientY:rect.top+ay*rect.height/252,bubbles:true,buttons:1}));
        advance(1);
      }
    };`);
  await rpc('Input.dispatchMouseEvent',{type:'mousePressed',x:box.x+box.w/2,y:box.y+box.h/2,button:'left',buttons:1,clickCount:1});
  for(let at=0;at<ending.frames.length;at+=110){
    await evaluate('driveEnding('+JSON.stringify(ending.frames.slice(at,at+110))+')');
    if(at===550)await snap('heart-chorus');
  }
  await rpc('Input.dispatchMouseEvent',{type:'mouseReleased',x:box.x+box.w/2,y:box.y+box.h/2,button:'left',buttons:0,clickCount:1});
  await advance(150);assert.equal(await value('dialog-title'),'最後の鐘');await snap('ending');
  assert.ok((await state()).meta.ending);await action('post');await action('settings');await action('inverse');
  assert.equal(await evaluate("document.querySelector('[data-action=inverse]').getAttribute('aria-pressed')"),'true');
  if(!interfaceOnly){
    const tracks=await evaluate(`(async()=>{
      const {album}=await import('./content/soundtrack.mjs');
      const paths=['afterbell-battle','afterbell-boss',...album.map(s=>'score-'+s.cue)];
      const decoder=new OfflineAudioContext(1,500,16000),results=[];
      for(const path of paths){
        const response=await fetch('./assets/'+path+'.mp3');if(!response.ok)throw Error(path+' '+response.status);
        const decoded=await decoder.decodeAudioData(await response.arrayBuffer()),samples=decoded.getChannelData(0);
        let peak=0;for(let n=0;n<samples.length;n+=101)peak=Math.max(peak,Math.abs(samples[n]));
        results.push([path,Math.round(decoded.duration),peak]);
      }
      return results;
    })()`);
    assert.equal(tracks.length,10);assert.ok(tracks.every(t=>t[1]>45&&t[2]>.01));console.log('Decoded original MP3 recordings:',tracks.map(t=>t[0]+' '+t[1]+'s').join(', '));
  }
  console.log('PASS campaign: scrubbed death replay, touch retry, crosscut via keyboard, checkpoint reload, reduced motion, three death traces, hub, five performers, final bell, credits and inverse unlock.');
}

module.exports=async({rpc,evaluate,until,url,click,press})=>{
  const interfaceOnly=process.argv.includes('--interface-only');
  const saveKey='afterbell.belfry.save.v1';
  function harness(){
    let time=100,queue=[];
    Object.defineProperty(performance,'now',{value:()=>time});
    window.requestAnimationFrame=fn=>{queue.push(fn);return queue.length;};
    window.advance=n=>{for(let t=0;t<n;t++){time+=20.001;const callbacks=queue;queue=[];for(const fn of callbacks)fn(time);}};
    window.audioStarts=[];
    const make=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function(){const node=make.call(this),start=node.start;
      node.start=function(when,offset){const d=this.buffer,v=d.getChannelData(0),a=Math.round(this.loopStart*d.sampleRate),z=Math.round(this.loopEnd*d.sampleRate);
        window.audioStarts.push({offset,start:this.loopStart,end:this.loopEnd,stitched:Math.abs(v[z-1]-v[a-1])<.00001});return start.apply(this,arguments);};return node;};
    const key='afterbell.belfry.save.v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,meta:{bank:3,best:3,sound:true,marks:{},loops:7},slot:{run:{seed:8744,floor:2,phase:'choice',marks:{},relics:{edge:1},ticks:731},tapes:[]}}));
  }
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:'('+harness.toString()+')()'});
  const desktop={width:1280,height:820,deviceScaleFactor:1,mobile:false};
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await rpc('Page.navigate',{url});await until("document.querySelector('#score-start canvas')?.width===24");
  await until("document.fonts.check('700 24px Barlow Condensed') && document.querySelector('.cover')?.clientHeight>300");
  const advance=n=>evaluate('advance('+n+')');
  const state=()=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify(saveKey)+'))');
  const action=v=>evaluate('document.querySelector(\'[data-action="'+v+'"]\').click()');
  const value=id=>evaluate('document.getElementById('+JSON.stringify(id)+').textContent');
  const snap=async(name)=>{if(!process.env.AFTERBELL_SCREENSHOTS)return;const artifact=await rpc('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(process.env.AFTERBELL_SCREENSHOTS,name+'.png'),Buffer.from(artifact.data,'base64'));};
  const key=async(k,down)=>{const upper=k.toUpperCase();await press(down?'keyDown':'keyUp','Key'+upper,k,upper.charCodeAt(0));};
  const move=async(keys,n)=>{for(const k of keys)await key(k,true);await advance(n);for(const k of keys)await key(k,false);};
  const goBell=async(direction,diagonal,straight)=>{await key('j',true);await move([direction,'w'],diagonal);await move([direction],straight);};
  const rewind=async()=>{await key('r',true);await advance(33);await key('r',false);await key('j',false);await advance(58);};
  const checkpointNote=async()=>{await advance(74);await rewind();};
  await until("document.getElementById('start-label').textContent==='鐘守の詰所へ'");
  await snap('title');await click('score-start');await until('audioStarts.some(s=>s.offset===43.29)');
  assert.equal(await value('floor-count'),'SCORE 01 / 03');
  await goBell('a',42,17);await advance(30);
  assert.equal(await value('foes'),'1 / 2');await snap('duet');await checkpointNote();
  assert.equal(await value('echo-count'),'01');await click('pause');await action('home');
  let s=await state();assert.equal(s.slot.run.seed,8744);assert.equal(s.slot.run.phase,'choice');assert.equal(s.slot.run.relics.edge,1);assert.equal(s.scoreSlot.tapes.length,1);
  await rpc('Page.reload');await until("document.getElementById('score-state')?.textContent.includes('再開')");
  await click('score-start');assert.equal(await value('echo-count'),'01');assert.ok((await value('score-cue')).includes('Ⅰ'));
  await goBell('d',42,17);await advance(85);await key('j',false);
  assert.equal(await value('dialog-title'),'二重奏、成立');
  await action('home');s=await state();assert.equal(s.meta.bank,4);assert.equal(s.scoreSlot.run.phase,'interlude');
  await click('score-start');assert.equal(await value('dialog-title'),'二重奏、成立');await action('next');
  await goBell('a',43,26);await checkpointNote();
  await key('j',true);await move(['w'],71);await advance(15);await snap('trio');await checkpointNote();
  assert.equal(await value('echo-count'),'02');await goBell('d',43,26);await advance(90);await key('j',false);
  assert.equal(await value('dialog-title'),'三重奏、成立');await action('next');
  await until('audioStarts.some(s=>s.offset===48.81 && s.stitched)');
  await goBell('a',37,22);await advance(20);assert.ok((await value('boss-bar')).includes('封印'));await checkpointNote();
  await goBell('d',37,22);await advance(13);assert.equal(await value('score-task'),'鏡守戦');await snap('mirror');
  await move(['a','w'],27);await move(['a'],18);
  for(let i=0;i<35 && !(await evaluate("document.getElementById('dialog-title')?.textContent==='残響の譜、完奏'"));i++){
    await move([i%2?'a':'d'],20);await advance(4);
    if(i===1)await snap('mirror-cast');
  }
  await key('j',false);await advance(35);
  assert.equal(await value('dialog-title'),'残響の譜、完奏');
  s=await state();assert.equal(s.scoreSlot,null);assert.equal(s.meta.bank,10);assert.equal(s.meta.scoreWins,1);assert.equal(s.meta.loops,7);assert.ok(s.meta.scoreFastest>0);assert.equal(s.slot.run.floor,2);
  await action('home');await click('records');assert.ok((await value('dialog')).includes('最速の完奏'));await action('close');
  if(interfaceOnly)await click('sound');
  await click('start');assert.equal(await value('dialog-title'),'鐘守の詰所');await snap('post');
  if(!interfaceOnly)await until('audioStarts.some(s=>s.offset===0)');
  await action('resume');assert.equal(await value('dialog-title'),'遺物をひとつ選ぶ');
  await evaluate("document.querySelector('[data-relic]').click()");assert.equal(await value('floor-count'),'FLOOR 04 / 05');await click('pause');await action('home');await action('close');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await snap('mobile-title');await click('score-start');await advance(103);
  await until("document.getElementById('touch-attack').getBoundingClientRect().width>40");
  const pts=await evaluate(`(()=>{const p=id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}};return [p('stick'),p('touch-attack'),p('touch-rewind')];})()`);
  const pt=(p,id,dx=0,dy=0)=>({x:p.x+dx,y:p.y+dy,id,radiusX:3,radiusY:3,force:.7});
  const touches=(type,...touchPoints)=>rpc('Input.dispatchTouchEvent',{type,touchPoints});
  const attack=pt(pts[1],2), stick=pt(pts[0],1,-22,-14), wind=pt(pts[2],3);
  await touches('touchStart',stick,attack);await advance(75);await touches('touchEnd');
  await touches('touchStart',attack);await advance(10);assert.equal(await value('foes'),'1 / 2');
  await touches('touchStart',attack,wind);await advance(36);await touches('touchEnd');await advance(60);
  assert.equal(await value('echo-count'),'01');
  await advance(7);await snap('mobile-duet');
  const bounds=await evaluate(`(()=>{const r=document.querySelector('#score-guide').getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();return {inside:r.left>=s.left && r.right<=s.right && r.bottom<=s.bottom,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  assert.ok(bounds.inside&&!bounds.overflow);
  await testCampaign({rpc,evaluate,until,url,click,press,advance,action,value,state,snap,interfaceOnly});
  await require('./company-browser.cjs')({rpc,evaluate,until,url,click,advance,action,value,snap,interfaceOnly});
  console.log('PASS browser: all three movements completed through player controls, mirror defeated, existing tower save, independent reload, rewards and records, both alternate Suno cues, mobile multitouch rewind and HUD.');
};
