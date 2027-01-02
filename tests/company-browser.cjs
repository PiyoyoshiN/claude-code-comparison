const assert=require('node:assert/strict');

module.exports=async function companyPlaytest({rpc,evaluate,until,url,click,advance,action,value,snap,interfaceOnly}){
  const key='afterbell.inheritance.v1';
  const record=()=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify(key)+'))');
  const stored=async()=>(await record())?.run;
  const tap=sel=>evaluate('document.querySelector('+JSON.stringify(sel)+').click()');
  const pressAt=async(sel,touch=false)=>{
    // Coarse pointers change the size of the arena, so measure after the switch.
    if(touch)await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});
    const point=await evaluate(`(()=>{
      const el=document.querySelector(${JSON.stringify(sel)});
      el.scrollIntoView({block:'center',behavior:'instant'});
      const r=el.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    })()`);
    if(touch){
      try{
        await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});}
    }else for(const type of ['mousePressed','mouseReleased']){
      await rpc('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    }
  };
  const afterEntry=async work=>{
    await work;
    await until("!document.querySelector('#field[aria-busy]')",20000);
  };
  const startRun=async()=>{
    if(await evaluate("document.getElementById('depart').disabled")){await click('fresh');return;}
    await click('depart');await action('resume');
  };
  const depart=()=>afterEntry(startRun());
  const pick=role=>afterEntry(tap('[data-role='+role+']'));
  const chooseItem=()=>afterEntry(tap('[data-item]'));
  const sendKey=(type,code,autoRepeat=false)=>{
    const space=code==='Space',n=space?32:13;
    return rpc('Input.dispatchKeyEvent',{type,code,key:space?' ':'Enter',autoRepeat,
      text:type==='keyDown'?(space?' ':'\r'):'',windowsVirtualKeyCode:n,nativeVirtualKeyCode:n,isKeypad:code==='NumpadEnter'});
  };
  const guardChoice=async sel=>{
    const original=await record();
    await evaluate('document.querySelector('+JSON.stringify(sel)+').focus()');
    const focus="document.activeElement.matches("+JSON.stringify(sel)+")";
    assert.ok(await evaluate(focus),sel);
    const before=await value('panel');
    for(const key of ['Space','Enter','NumpadEnter']){
      await sendKey('keyDown',key);await sendKey('keyDown',key,true);await sendKey('keyUp',key);
      assert.ok(await evaluate(focus),sel+' activated by '+key);
      assert.equal(await value('panel'),before);
      assert.deepEqual(await record(),original);
    }
  };
  const isReady="!!document.querySelector('#landing:not([hidden]) #fresh:enabled')";
  // The title artwork, start button and shortcuts must fit together without scrolling.
  const checkHome=async saved=>{
    for(const [width,height] of [[1280,820],[1024,768],[844,390],[568,320],[768,1024],[390,844],[320,568],[320,480]]){
      await rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1000});
      await until('innerWidth==='+width);
      const layout=await evaluate(`(async()=>{
        await document.fonts.ready;
        const get=id=>document.querySelector(id),doc=document.documentElement;
        const logo=get('.wordmark img'),subtitle=get('.wordmark span');
        await logo.decode();
        const buttons=[...document.querySelectorAll('#landing button:not([hidden])')];
        const obscured=buttons.filter(b=>{
          const r=b.getBoundingClientRect();
          return r.width<36||r.height<36||r.top<0||r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
        const items=[...document.querySelectorAll('.home-menu button')];
        const rows=items.map(b=>b.getBoundingClientRect());
        return {
          logo:logo.naturalWidth>0&&logo.getBoundingClientRect().width>160,
          subtitle:subtitle.textContent==='Fight Alongside Your Fallen Selves'&&
            subtitle.offsetHeight<=parseFloat(getComputedStyle(subtitle).lineHeight)+1,
          overflow:Math.max(0,doc.scrollWidth-innerWidth,doc.scrollHeight-innerHeight),
          obscured:obscured.map(b=>b.id),saved:!get('#depart').disabled,
          progress:!!get('#landing :is(#checkpoint,#saved-note,#journey-info,#record-depth)'),
          column:rows.every((r,i)=>r.left===rows[0].left&&r.width===rows[0].width&&(!i||r.top>=rows[i-1].bottom)),
          labels:items.map(b=>b.textContent)
        };
      })()`);
      assert.deepEqual(layout,{logo:true,subtitle:true,overflow:0,obscured:[],saved,progress:false,column:true,
        labels:['続きから','初めから','図鑑','プレイ記録','設定','終了']},'Home '+width+'x'+height+' '+JSON.stringify(layout));
      await snap('home-'+(saved?'retry':'first')+'-'+width+'x'+height);
    }
  };
  const setSave=async(run,beforeStart,seen)=>{
    await evaluate('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify({version:1,run,seen}))+')');
    await rpc('Page.reload');await until(isReady);
    if(beforeStart)await beforeStart();
    await depart();
  };
  const {expedition,recordLife,lifeStats,loot,rewardExtras,sharedCompanyFor}=await import('../company/campaign.mjs');
  const {titles}=await import('../company/honours.mjs');
  const echoName=titles.find(t=>t.id==='echo').name;
  const {withCompanions,rehearseCompany}=await import('./company-inputs.mjs');
  const openRoster=async()=>{await click('pause');await action('books');await click('roster');};
  const resumeRoster=async()=>{await action('back');await action('back');await action('back');};
  const leavePause=async()=>{
    await action('leave');assert.equal(await value('dialog-heading'),'タイトルへ戻りますか？');
    assert.ok(await evaluate("document.activeElement.dataset.action==='back'"));
    await action('home');
  };
  const watchEffects=()=>evaluate(`(async()=>{
    const {CombatSounds}=await import('./combat-sound.mjs');
    const play=CombatSounds.prototype.start,prepare=CombatSounds.prototype.prepare;
    window.playedEffects=[];
    CombatSounds.prototype.prepare=function(names){
      window.effectBuffers=this.buffers;
      return prepare.call(this,names);
    };
    CombatSounds.prototype.start=function(buffer,clip,level,rate,info){
      const [name]=[...this.buffers].find(([,audio])=>audio===buffer)||['company'];
      play.call(this,buffer,clip,level,rate,info);
      playedEffects.push(name);
    };
  })()`);
  const watchSprites=()=>evaluate(`(async()=>{
    for(const [name,w,h] of [['attacks',320,320],['impacts',768,384]]){
      const image=new Image();image.src='./assets/company/'+name+'.webp';await image.decode();
      if(image.width!==w||image.height!==h)throw Error('Bad '+name+' sheet');
    }
    const atlas=new Image();atlas.src='./assets/company/battle-atlas.webp';await atlas.decode();
    if(atlas.naturalWidth!==768||atlas.naturalHeight!==2352)throw Error('Incorrect battle texture dimensions');
    const pulse=new Image();pulse.src='./assets/company/soul-return.webp';await pulse.decode();
    if(pulse.naturalWidth!==1024||pulse.naturalHeight!==256)throw Error('Incorrect return pulse dimensions');
    const draw=CanvasRenderingContext2D.prototype.drawImage;window.spriteFrames=new Set();window.clockFrames=new Set();window.foeRows=new Set();window.returnFrames=new Set();
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(this.canvas.id==='arena'&&image.src===atlas.src)spriteFrames.add(args[1]/112+':'+args[0]/192);
      if(this.canvas.id==='arena'&&image.src?.endsWith('/foes.png'))foeRows.add(args[1]);
      if(this.canvas.id==='arena'&&image.src?.endsWith('/soul-return.webp'))returnFrames.add(args[1]/128*8+args[0]/128);
      if(this.canvas.id==='arena'&&image.src?.endsWith('/clock-cues.webp')){
        const row=args[1]/160;
        clockFrames.add((row<2?'guardian:':'weaver:')+(row%2*12+args[0]/160));
      }
      return draw.call(this,image,...args);
    };
  })()`);
  const desktop={width:1280,height:820,deviceScaleFactor:1,mobile:false};
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  // Hold the actual texture request before assigning src. No prior atlas decode,
  // screenshot delay or browser cache should mask a draw of a legacy bitmap.
  for(const asset of ['company/battle-atlas.webp','foes.png','rooms/arena.jpg']){
    const {identifier}=await rpc('Page.addScriptToEvaluateOnNewDocument',{source:`{
      const prop=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
      Object.defineProperty(HTMLImageElement.prototype,'src',{...prop,set(url){
        if(window.releaseImage||!String(url).endsWith('/assets/${asset}'))return prop.set.call(this,url);
        Object.defineProperty(this,'complete',{value:false,configurable:true});
        window.releaseImage=fail=>{
          delete this.complete;
          if(fail)this.dispatchEvent(new Event('error'));
          else prop.set.call(this,url);
        };
      }});
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.opening={old:0,crew:0,foes:0,floor:0,ticks:0};
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        if(image.src?.endsWith('/rooms/arena.jpg'))opening.floor++;
        if(this.canvas.id==='arena'){
          if(image instanceof HTMLCanvasElement&&image.width<32)opening.old++;
          if(image.src?.endsWith('/battle-atlas.webp'))opening.crew++;
          if(image.src?.endsWith('/foes.png'))opening.foes++;
        }
        return draw.call(this,image,...args);
      };
    }`});
    await rpc('Page.navigate',{url});await until(isReady);
    await rpc('Page.removeScriptToEvaluateOnNewDocument',{identifier});
    await evaluate(`(async()=>{
      const {CompanyBattle}=await import('./company/battle.mjs'),tick=CompanyBattle.prototype.tick;
      CompanyBattle.prototype.tick=function(input){opening.ticks++;return tick.call(this,input);};
      const {CompanyAudio}=await import('./company/sound.mjs'),play=CompanyAudio.prototype.play;
      window.bells=[];
      CompanyAudio.prototype.play=function(name,...args){
        if(name==='bell')bells.push(opening.crew);
        return play.call(this,name,...args);
      };
    })()`);
    const fresh=!(await stored());
    await startRun();
    if(fresh)await tap('[data-role=blade]');
    await until('!!window.releaseImage');
    const checkpoint=await stored();
    if(fresh){
      await tap('[data-role=ward]');
      assert.deepEqual(await stored(),checkpoint);
      assert.equal(await evaluate("document.querySelector('#company-dialog').open"),true);
    }else await action('resume');
    await advance(40);
    assert.deepEqual(await evaluate('opening'),{old:0,crew:0,foes:0,floor:0,ticks:0},asset);
    assert.deepEqual(await evaluate('bells'),[]);
    if(asset==='foes.png'){
      await evaluate('releaseImage(true)');
      await until("!document.querySelector('#load-error').hidden");
      assert.deepEqual(await stored(),checkpoint);
      assert.ok(await evaluate("document.querySelector('#field').hidden&&!document.querySelector('main').inert"));
      await depart();
    }else{
      if(asset==='rooms/arena.jpg')await evaluate("window.dispatchEvent(new Event('blur'))");
      await evaluate('releaseImage()');
    }
    await until("opening.crew>0");
    if(asset==='rooms/arena.jpg'){
      assert.equal(await value('dialog-heading'),'一時停止');
      await advance(25);
      await action('back');
    }
    if(fresh)assert.ok(await evaluate('bells.length===1&&bells[0]>0'));
    const firstFrame=await evaluate('opening');
    assert.ok(firstFrame.floor===1&&firstFrame.old===0&&firstFrame.ticks===0,JSON.stringify(firstFrame));
    await advance(1);
    assert.equal(await evaluate('opening.ticks'),1);
    await advance(42);
    assert.ok(await evaluate('opening.foes>0&&opening.old===0'),asset);
    assert.deepEqual(await stored(),checkpoint);
  }
  await evaluate('localStorage.removeItem('+JSON.stringify(key)+')');
  await rpc('Page.navigate',{url});await until(isReady);
  // Exercise the build served to Chrome, including the page's versioned imports.
  const bladeShot=await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs');
    const {expedition,recordLife}=await import('./company/campaign.mjs');
    const {FRAME}=await import('./content/math.mjs');
    const {gear}=await import('./company/gear.mjs');
    const run=expedition(37,'archer',5);
    run.company=[recordLife({...run,role:'blade',relics:{}})];
    run.relics={ruthless:1};
    const b=new CompanyBattle(run);b.plan.props=[];
    const p=Object.assign(b.player,{x:175,y:150,angle:0,inv:0,flags:FRAME.swing});
    const ally=Object.assign(b.echoes[0].actor,{x:192,y:150,inv:0,hp:100,maxHp:100});
    const guard=Object.assign(b.enemies[0],{kind:'smith',angle:Math.PI,mode:'hunt',x:198,y:150,hp:500,maxHp:500});
    b.enemies=[guard,{...guard,id:4,x:223}];
    const guarded=b.guarded(guard,0);
    b.act(p,false);
    for(let i=0;i<11;i++)b.projectiles();
    return {guarded,ally:ally.hp,foes:b.enemies.map(e=>e.hp),desc:gear.ruthless.desc};
  })()`);
  assert.deepEqual(bladeShot,{guarded:true,ally:99.82,foes:[482,482],
    desc:'通常攻撃は範囲内で必中。ガードを無視し、必ず会心。会心ダメージはさらに3倍。味方にもダメージが及ぶ。'});
  console.log('PASS Ruthless Blade: ally HP 99.82/100, both enemies 482/500, guard bypass and text intact.');
  const changeVolume=(channel,value)=>evaluate(`(()=>{const s=document.querySelector('[data-level=${channel}]');s.value=${value};s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const audible=()=>evaluate("document.querySelector('[data-audible]').getAttribute('aria-checked')");
  assert.ok(await evaluate("!document.querySelector('#sound')"));
  assert.ok(await evaluate("!document.querySelector('#settings,#landing .utility,#landing #fullscreen,#landing #cover-motion')"));
  await pressAt('#menu-settings');
  assert.ok(await evaluate("!!document.querySelector('#panel #display-fullscreen')&&!document.querySelector('#cover-motion').hidden"));
  assert.equal(await value('dialog-heading'),'設定');
  assert.equal(await audible(),'true');
  const menuTrack="a=>Math.abs(a.duration-60)<.12&&Math.abs(a.start-.8)<.001&&a.end>58&&a.stitched";
  await until("audioStarts.some("+menuTrack+")",20000);
  assert.ok(await evaluate("audioStarts.some("+menuTrack+")"));
  const menuStops=()=>evaluate("audioStops.filter(a=>Math.abs(a.duration-60)<.12&&a.end>58).length");
  assert.ok(await evaluate("!document.querySelector('[data-listen],[data-music],[data-group]')"));
  assert.doesNotMatch(await value('panel'),/試聴|視聴/);
  await changeVolume('music',38);await changeVolume('effects',85);
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.levels output'),o=>o.value)"),['85%','38%']);
  await snap('settings-desktop');
  for(const [width,height] of [[390,844],[320,480],[844,390]]){
    await rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
    await snap('settings-'+width);
  }
  const beforeMute=await menuStops();
  await pressAt('[data-audible]',true);assert.equal(await audible(),'false');
  await until("audioStops.filter(a=>Math.abs(a.duration-60)<.12&&a.end>58).length>"+beforeMute);
  await action('close');assert.ok(await evaluate("document.activeElement.id==='menu-settings'&&!document.querySelector('dialog').open"));
  assert.equal(await stored(),undefined);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await rpc('Page.navigate',{url});await until(isReady);
  await click('menu-settings');
  assert.equal(await audible(),'false');
  await tap('[data-audible]');assert.equal(await audible(),'true');
  await until("audioStarts.some("+menuTrack+")",20000);
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('[data-level]'),e=>e.valueAsNumber)"),[85,38]);
  await changeVolume('music',100);await changeVolume('effects',100);
  await action('help');assert.match(await value('panel'),/青緑の矢印/);
  assert.doesNotMatch(await value('panel'),/UR[+＋]|満ちる月|無慈悲の刃/);await action('back');
  assert.equal(await value('dialog-heading'),'設定');await action('back');

  assert.ok(await evaluate("!document.querySelector('#route,.keeper-book,.home-pages,#landing [data-area]')"));
  assert.doesNotMatch(await value('landing'),/遠征の道のり|全5地域|獲得条件を見る/);
  await checkHome(false);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  assert.equal(await evaluate("document.querySelectorAll('#landing a').length"),0);
  assert.ok(await evaluate("document.querySelector('#depart').disabled&&!document.querySelector('#fresh').disabled"));
  await rpc('Page.reload');await until(isReady);
  const selected=()=>evaluate("document.querySelector('.home-menu .selected').id");
  assert.equal(await selected(),'fresh');
  const arrow=code=>rpc('Input.dispatchKeyEvent',{type:'keyDown',code,key:code});
  await arrow('ArrowUp');assert.equal(await selected(),'exit');
  await sendKey('keyDown','Enter');await sendKey('keyUp','Enter');
  assert.match(await value('dialog-heading'),/ゲームを終了/);
  await action('close');assert.ok(await evaluate("!document.querySelector('dialog').open"));
  await click('exit');
  await until("audioStarts.some("+menuTrack+")",20000);
  const beforeQuit=await menuStops();
  await action('quit');await advance(2);
  assert.equal(await value('dialog-heading'),'ゲームを終了しました');
  assert.ok(await menuStops()>beforeQuit);
  const beforeHome=await evaluate("audioStarts.filter("+menuTrack+").length");
  await action('home');await advance(2);
  await until("audioStarts.filter("+menuTrack+").length>"+beforeHome);
  await arrow('ArrowDown');assert.equal(await selected(),'fresh');
  await arrow('ArrowDown');assert.equal(await selected(),'books');
  await evaluate("document.getElementById('fresh').dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',bubbles:true}))");
  assert.equal(await selected(),'fresh');
  await arrow('ArrowDown');assert.equal(await selected(),'books');
  await sendKey('keyDown','Enter');await sendKey('keyUp','Enter');
  assert.equal(await value('dialog-heading'),'図鑑');
  assert.ok(await evaluate("document.querySelector('#abilities').disabled"));
  assert.match(await value('codex'),/3 \/ 8 職/);
  assert.match(await value('abilities'),/番人01撃破/);
  await action('home');await click('journal');
  assert.ok((await value('panel')).includes('0 / '+titles.length));
  await action('honours');
  assert.equal(await value('dialog-heading'),'称号');
  await action('close');
  assert.equal(await value('dialog-heading'),'プレイ記録');await action('home');
  assert.equal(await stored(),undefined);
  await click('journal');await pressAt('.room-index',true);
  await until("document.querySelector('dialog[data-screen=map]')!==null");
  assert.equal(await evaluate("document.querySelectorAll('.area-tabs button').length"),5);
  const roomCount=await evaluate(`[...document.querySelectorAll('.area-tabs button')].reduce((total,button)=>{
    document.querySelector('#panel [data-area="'+button.dataset.area+'"]').click();
    if(document.querySelector('#panel').textContent.includes('解放'))throw Error('Unexpected unlock hint');
    return total+document.querySelectorAll('.room-list li').length;
  },0)`);
  assert.equal(roomCount,30);await snap('final-region');await action('close');
  assert.equal(await value('dialog-heading'),'プレイ記録');
  assert.ok(await evaluate("!document.querySelector('.gear-list,[data-action=replay]')"));
  await action('honours');
  assert.equal(await value('dialog-heading'),'称号');
  assert.equal(await evaluate("document.querySelectorAll('.honours li.earned').length"),0);
  assert.equal(await evaluate("document.querySelectorAll('.honours li.locked').length"),titles.length);
  assert.doesNotMatch(await value('panel'),/ハード|15秒|残響消去/);
  const checkLongList=async()=>{
    const list=await evaluate(`(()=>{
      const d=document.querySelector('#company-dialog'),cards=[...d.querySelectorAll('.honours li')];
      const rows=cards.map(li=>li.getBoundingClientRect());
      const single=rows.every((r,i)=>r.width>r.height&&(!i||r.top>=rows[i-1].bottom-1));
      const fits=d.scrollWidth<=d.clientWidth&&cards.every(li=>li.scrollWidth<=li.clientWidth+1);
      const pages=d.querySelectorAll('[data-chapter],.title-tabs').length;
      d.scrollTop=d.scrollHeight;
      const last=cards.at(-1).getBoundingClientRect(),box=d.getBoundingClientRect();
      const reached=d.scrollTop>0&&last.top>=box.top&&last.bottom<=box.bottom+1;
      d.scrollTop=0;
      return {single,fits,reached,pages,count:cards.length};
    })()`);
    assert.deepEqual(list,{single:true,fits:true,reached:true,pages:0,count:titles.length});
  };
  await checkLongList();
  await action('close');assert.equal(await value('dialog-heading'),'プレイ記録');await action('home');
  assert.ok(await evaluate("document.getElementById('worn-title').hidden"));
  assert.equal(await record(),null);
  await click('books');await click('bestiary');
  const allSpecies=await evaluate("Array.from(document.querySelectorAll('[data-foe]:disabled .silhouette'),el=>el.parentElement.dataset.foe)");
  assert.equal(new Set(allSpecies).size,19);
  const guardians=['boss','axle','observer','priestess','lord'];
  assert.ok(guardians.every(kind=>allSpecies.includes(kind)));
  assert.ok(allSpecies.includes('goldwing')&&allSpecies.includes('memory'));
  await tap('[data-foe=lord]');await tap('[data-foe=mite]');
  assert.ok(await evaluate("!!document.querySelector('.field-guide')&&!document.querySelector('.field-entry')"));
  assert.doesNotMatch(await value('panel'),/錆虫|残刻の主|予兆|メモ|出現地域/);
  await snap('guardian-locked');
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
  await action('back');assert.equal(await value('dialog-heading'),'図鑑');await action('home');
  // A completed pre-bestiary save with the bird title has seen every species.
  const fullBook=expedition(90,'blade',5,29);fullBook.phase='won';
  const fullData={version:1,run:fullBook,titles:['bird']};
  await evaluate('localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify(fullData))+')');
  await rpc('Page.reload');await until(isReady);
  await click('books');await click('bestiary');
  assert.equal(await evaluate("document.querySelectorAll('[data-foe]:enabled').length"),19);
  await snap('field-guide-desktop');
  for(const kind of allSpecies.filter(id=>!guardians.includes(id))){
    await tap('[data-foe='+kind+']');
    assert.match(await value('panel'),/出現地域/);
    assert.doesNotMatch(await value('panel'),/対処|メモ|？？？/);
    if(kind==='shade')assert.equal(await evaluate("document.querySelector('.foe-attacks').textContent"),'突進・薙ぎ払い');
    if(kind==='guard')assert.equal(await evaluate("document.querySelectorAll('.specimen-notes dd span').length"),5);
    if(kind==='goldwing')await snap('goldwing-guide');
    assert.ok(await evaluate(`(()=>{
      const c=document.querySelector('.specimen-stage canvas'),pose=document.querySelector('[data-pose]');
      const idle=c?.toDataURL();pose.click();
      return pose.getAttribute('aria-pressed')==='true'&&(!c||c.toDataURL()!==idle);
    })()`),kind);
    await action('back');
    assert.equal(await evaluate("document.activeElement.dataset.foe"),kind);
  }
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await tap('[data-foe=greater]');
  assert.equal(await evaluate("document.querySelector('.specimen-notes h3').textContent"),'刻を呑むもの');
  assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth===document.querySelector('#company-dialog').clientWidth"));
  await snap('field-guide-mobile');
  await action('back');await action('back');await click('abilities');
  const visibleTiers=()=>evaluate("[...document.querySelectorAll('.gear-list section:not([hidden])')].map(el=>el.dataset.bookTier)");
  assert.deepEqual(await visibleTiers(),['N','R','SR','SSR','UR']);
  await tap('[data-filter="UR+"]');
  assert.deepEqual(await visibleTiers(),['UR+']);
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry:not([hidden])').length"),2);
  assert.match(await evaluate("document.querySelector('.gear-list').innerText"),/満ちる月/);
  await tap('[data-filter=全て]');
  assert.deepEqual(await visibleTiers(),['N','R','SR','SSR','UR']);
  assert.doesNotMatch(await evaluate("document.querySelector('.gear-list').innerText"),/満ちる月|無慈悲の刃/);
  await action('back');await click('codex');
  const portraitCrops=()=>evaluate(`(async()=>{
    const imgs=[...document.querySelectorAll('.codex-card img.portrait')];
    await Promise.all(imgs.map(img=>img.decode()));await document.fonts.ready;
    return imgs.map(img=>{
      const r=img.getBoundingClientRect(),style=getComputedStyle(img);
      return [img.naturalWidth,img.naturalHeight,r.width,r.height,style.objectFit,style.objectPosition];
    });
  })()`);
  const openMobile=await portraitCrops();
  assert.equal(openMobile.length,8);
  assert.equal(await evaluate("document.querySelectorAll('.locked-job').length"),0);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  const openDesktop=await portraitCrops();
  await action('back');await action('home');
  assert.deepEqual(await record(),fullData);
  await evaluate('localStorage.removeItem('+JSON.stringify(key)+')');
  await rpc('Page.reload');await until(isReady);
  assert.equal(await evaluate("document.getElementById('living-cover').hasAttribute('src')"),false);
  await click('menu-settings');await click('cover-motion');
  await until("document.getElementById('living-cover').classList.contains('visible')");
  assert.equal(await evaluate("document.querySelector('#cover-motion').getAttribute('aria-pressed')"),'true');
  const film=await evaluate("(()=>{const v=document.getElementById('living-cover');return [v.videoWidth,v.videoHeight,v.duration,v.muted,v.loop]})()");
  assert.deepEqual(film.slice(0,2),[1280,720]);assert.ok(Math.abs(film[2]-5)<.15&&film[3]&&film[4]);
  await evaluate("document.getElementById('living-cover').currentTime=4.8");
  await until("(()=>{const v=document.getElementById('living-cover');return v.currentTime<2&&!v.paused&&!v.ended})()");
  await click('cover-motion');assert.equal(await evaluate("document.getElementById('living-cover').paused"),true);
  await action('back');
  await rpc('Emulation.setEmulatedMedia',{features:[]});await rpc('Page.reload');await until(isReady);
  assert.equal(await evaluate("document.getElementById('living-cover').paused"),true);
  await evaluate('localStorage.removeItem('+JSON.stringify(key+'.cover')+')');
  await rpc('Page.reload');await until(isReady);
  await until("!document.getElementById('living-cover').paused");
  await snap('inheritance-title');
  await click('books');await click('codex');
  assert.equal(await evaluate("document.querySelectorAll('article.codex-card').length"),8);
  assert.ok(await evaluate("!document.querySelector('#panel a,button.codex-card,.codex-card button')"));
  assert.equal(await evaluate("document.querySelectorAll('.codex-card:not(.locked-job) img').length"),3);
  assert.equal(await evaluate("document.querySelectorAll('.locked-job img.unknown-role').length"),5);
  assert.ok(await evaluate("Array.from(document.querySelectorAll('.locked-job')).every(c=>c.textContent==='未解放？？？'&&!c.querySelector('b,.guide-guardian')&&c.querySelector('img').src.startsWith('data:image/svg+xml,'))"));
  assert.deepEqual(await portraitCrops(),openDesktop);
  assert.ok(await evaluate(`(()=>{
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=90;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    return [...document.querySelectorAll('.unknown-role')].every(img=>{
      ctx.clearRect(0,0,80,90);ctx.drawImage(img,0,0,80,90);
      const pixels=ctx.getImageData(0,0,80,90).data;
      let ink=0;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]===255){
        if(pixels[i]||pixels[i+1]||pixels[i+2])return false;
        ink++;
      }
      return ink>1500&&ink<6500;
    });
  })()`));
  await tap('.codex-card');
  assert.equal(await value('dialog-heading'),'職業図鑑');
  await until("Array.from(document.querySelectorAll('.codex-card img')).every(img=>img.naturalWidth>=170)");
  await snap('inheritance-codex');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.deepEqual(await portraitCrops(),openMobile);
  assert.equal(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"),true);
  await snap('inheritance-codex-mobile');await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await action('back');assert.equal(await value('dialog-heading'),'図鑑');await action('home');assert.equal(await stored(),undefined);
  const firstKeeper=expedition(405,'blade',0,4);
  const introOpen=()=>evaluate("!!document.querySelector('#arrival[open],#guardian-speech:not([hidden])')");
  const speechReady="!!document.querySelector('#guardian-speech:not([hidden])')";
  const arenaView=()=>evaluate("Math.round(200/document.querySelector('#arena').getContext('2d').getTransform().a)");
  await setSave(firstKeeper);
  assert.ok(await evaluate("document.getElementById('living-cover').paused"));
  assert.ok(!(await record()).seen?.includes('boss'));
  assert.equal(await introOpen(),false);
  await advance(47);
  assert.ok(await introOpen());
  assert.ok(await evaluate("!document.querySelector('dialog[open]')&&document.querySelector('#guardian-line').hidden"));
  const moving=await arenaView();assert.ok(moving>65&&moving<100);
  await advance(18);assert.equal(await arenaView(),65);
  assert.ok((await record()).seen.includes('boss'));
  assert.deepEqual(await stored(),firstKeeper);
  assert.ok(await introOpen());
  assert.equal(await value('boss-name'),'零時の番鐘');
  assert.match(await value('guardian-line'),/よく来たな/);
  assert.ok(await evaluate("document.querySelector('#guardian-speech button').hidden"));
  const bossVisible=()=>evaluate("getComputedStyle(document.querySelector('#boss')).visibility==='visible'");
  assert.ok(await bossVisible());
  await evaluate("window.frozenArena=document.querySelector('#arena').toDataURL()");
  await advance(28);
  assert.ok(await evaluate("frozenArena===document.querySelector('#arena').toDataURL()"));
  await sendKey('keyDown','Space');await sendKey('keyUp','Space');
  await tap('#guardian-speech');assert.ok(await introOpen());
  await advance(90);assert.match(await value('guardian-line'),/待ちわびたぞ/);
  await advance(100);assert.match(await value('guardian-line'),/この鐘を/);
  await evaluate("for(let i=0;i<200&&!document.querySelector('#guardian-line').hidden;i++)advance(1)");
  assert.ok(await evaluate("document.querySelector('#guardian-line').hidden&&!document.querySelector('#guardian-speech').hidden"));
  await advance(10);
  const returning=await arenaView();assert.ok(returning>65&&returning<100);
  await advance(18);assert.equal(await introOpen(),false);assert.equal(await arenaView(),100);
  assert.ok(await bossVisible());
  await click('pause');await action('books');await click('bestiary');await tap('[data-foe=boss]');
  assert.ok(await evaluate("!!document.querySelector('.keeper-memo.sealed svg')&&!document.querySelector('.keeper-memo p')"));
  assert.match(await value('panel'),/撃破で解放/);
  const beforeReplay=await record();
  await action('replay-intro');await until(speechReady);await advance(29);
  assert.ok(await evaluate("!!document.querySelector('#field-replay #guardian-line:not([hidden])')&&!document.querySelector('#arrival').open"));
  assert.ok(await evaluate("!document.querySelector('#guardian-speech button').hidden"));
  await sendKey('keyDown','Space');await sendKey('keyUp','Space');
  assert.equal(await introOpen(),false);
  assert.deepEqual(await record(),beforeReplay);
  assert.ok(await evaluate("!!document.querySelector('#company-dialog[open] .keeper-memo.sealed')"));
  await action('back');await action('close');assert.equal(await value('dialog-heading'),'図鑑');
  await action('back');assert.equal(await value('dialog-heading'),'一時停止');
  await leavePause();await rpc('Page.reload');await until(isReady);
  await click('books');await click('bestiary');
  assert.ok(await evaluate("!!document.querySelector('[data-foe=boss]:enabled')&&!!document.querySelector('[data-foe=axle]:disabled')"));
  await action('back');await action('home');
  await depart();await advance(60);
  assert.equal(await introOpen(),false,'Resuming in the same room skips a known introduction');
  for(const mastery of [0,1]){
    const retry=expedition(408,'blade',mastery,3);
    retry.company=[recordLife({...retry,role:'chime'})];retry.phase='reward';
    await setSave(retry,undefined,['boss']);await chooseItem();await advance(70);
    assert.ok(await introOpen());
    assert.match(await value('guardian-line'),mastery?/よく来たな/:/先ほどより増えたな/);
    await pressAt('#guardian-speech button',mastery===0);
    assert.equal(await introOpen(),false);
  }
  await setSave(expedition(1212,'blade',4,29));
  assert.ok(await introOpen());
  assert.equal(await value('arrival-name'),'残刻の主');
  await advance(28);await snap('intro-05');
  await evaluate("window.dispatchEvent(new Event('blur'))");
  assert.equal(await introOpen(),false);
  assert.equal(await value('dialog-heading'),'一時停止');
  await setSave(withCompanions('archer'),async()=>{
    const before=await record();
    await sendKey('keyDown','Enter');await sendKey('keyDown','Enter',true);await sendKey('keyUp','Enter');
    assert.equal(await value('dialog-heading'),'続きから');
    assert.match(await value('saved-note'),/^02室/);
    assert.match(await evaluate("document.querySelector('.resume-hero').innerText"),/星弓士/);
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.resume-team span'),e=>e.textContent)"),['盾衛','鐘術師']);
    assert.ok(await evaluate("document.querySelector('#field').hidden&&document.activeElement.dataset.action==='resume'"));
    await action('close');assert.deepEqual(await record(),before);
    await watchSprites();await watchEffects();
  });
  assert.ok((await value('player-name')).includes('星弓士'));
  assert.equal(await value('skill-name'),'流星三連');
  await advance(1);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}));advance(7);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE',bubbles:true}));");
  assert.ok((await value('touch-skill')).includes('秒'));
  assert.equal(await evaluate("spriteFrames.has('5:3')&&[...spriteFrames].some(p=>p.startsWith('9:'))"),true);
  if(!interfaceOnly){
    await until("audioStarts.some(a=>a.end===0)");
    const durations=await evaluate(`(async()=>{
      const names=['answer','footsteps','weaver','smith','archer','tide','conductor','tell-tower','tell-forge','tell-sky','tell-tide','tell-heart'];
      const decoder=new OfflineAudioContext(1,1000,16000);
      return Promise.all(names.map(async id=>{
        const response=await fetch('./assets/company/'+id+'.mp3');
        const buffer=await decoder.decodeAudioData(await response.arrayBuffer());
        const data=buffer.getChannelData(0);
        if(!data.some(sample=>Math.abs(sample)>.02))throw Error(id+' is silent');
        return buffer.duration;
      }));
    })()`);
    assert.ok(durations.every(seconds=>seconds>.4&&seconds<10));
  }
  // Start from a reproducible knockout, then approach the lantern with player controls.
  await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs'),update=CompanyBattle.prototype.updateEchoes;
    CompanyBattle.prototype.updateEchoes=function(){
      CompanyBattle.prototype.updateEchoes=update;
      const ally=this.echoes[0].actor;
      Object.assign(ally,{x:this.player.x,y:this.player.y-37,inv:0});
      this.damageActor(ally,99,{});update.call(this);
    };
    advance(5);
  })()`);
  assert.equal(await value('allies'),'1 / 2人');assert.equal(await value('lantern-status'),'魂灯の輪へ');
  if(!interfaceOnly)assert.ok(await evaluate("playedEffects.includes('ally-down')"));
  await snap('inheritance-soul-light');
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));advance(15);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));advance(12)");
  assert.equal(await value('lantern-status'),'盾衛を呼び戻し中');
  await snap('inheritance-lantern');await click('pause');await advance(80);await action('back');
  assert.equal(await value('allies'),'1 / 2人');
  await advance(41);assert.equal(await value('allies'),'2 / 2人');
  if(!interfaceOnly)assert.ok(await evaluate("playedEffects.includes('ally-return')"));
  assert.ok(await evaluate("document.getElementById('lantern-status').hidden&&returnFrames.size>1"));
  await snap('inheritance-lantern-return');
  await click('pause');await leavePause();assert.equal((await stored()).role,'archer');
  await setSave(withCompanions('weaver'),watchSprites);
  await until("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/clock-cues.webp'))");
  const dims=await evaluate("(async()=>{const i=new Image();i.src='./assets/company/clock-cues.webp';await i.decode();return [i.naturalWidth,i.naturalHeight]})()");
  assert.deepEqual(dims,[1920,640]);await advance(1);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));advance(28);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))");
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));advance(25);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}))");
  assert.ok(await evaluate("clockFrames.has('weaver:3')&&clockFrames.has('weaver:8')"));
  await snap('particlefx-timeweaver');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await until("(()=>{const c=document.getElementById('arena');return c.width<700&&c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data.slice(0,3).some(v=>v>5)})()");
  await snap('particlefx-timeweaver-mobile');
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await until("matchMedia('(prefers-reduced-motion: reduce)').matches");
  await until("(()=>{clockFrames.clear();advance(1);return clockFrames.has('weaver:8')})()");
  assert.deepEqual(await evaluate("clockFrames.clear();advance(6);[...clockFrames]"),['weaver:8']);
  await rpc('Emulation.setEmulatedMedia',{features:[]});await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await click('pause');await leavePause();assert.equal((await stored()).role,'weaver');
  await click('menu-settings');await tap('[data-audible]');await action('back');
  await setSave(withCompanions(),watchSprites);
  for(const [code,key,windowsVirtualKeyCode] of [['KeyP','p',80],['Escape','Escape',27]]){
    const press=(type,autoRepeat=false)=>rpc('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode,autoRepeat});
    await press('keyDown');await press('keyDown',true);await press('keyUp');
    assert.equal(await value('dialog-heading'),'一時停止');
    await press('keyDown');await press('keyDown',true);await press('keyUp');
    assert.ok(await evaluate("!document.querySelector('#company-dialog').open&&document.activeElement.id==='arena'"));
  }
  assert.equal(await value('control-value'),'0%');
  await advance(90);assert.equal(await value('allies'),'2 / 2人');
  assert.equal(await evaluate("document.querySelectorAll('#hp .heart-unit').length===Number(document.getElementById('hp').getAttribute('aria-valuemax'))"),true);
  const pausedSave=await record();
  assert.ok(await evaluate("!document.querySelector('#field #members')"));
  await click('pause');
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.pause-menu button'),b=>b.textContent)"),
    ['ゲームに戻る','設定','図鑑','タイトルへ戻る','ゲーム終了']);
  assert.ok(await evaluate("document.activeElement.dataset.action==='back'"));
  await snap('pause-menu');
  await arrow('ArrowDown');
  assert.ok(await evaluate("document.activeElement.dataset.action==='sounds'"));
  await arrow('ArrowUp');
  assert.ok(await evaluate("document.activeElement.dataset.action==='back'"));
  await arrow('ArrowUp');
  assert.ok(await evaluate("document.activeElement.dataset.action==='exit'"));
  await action('leave');await action('back');
  assert.ok(await evaluate("document.activeElement.dataset.action==='back'"));
  await action('exit');assert.equal(await value('dialog-heading'),'ゲームを終了しますか？');await action('back');
  assert.deepEqual(await record(),pausedSave);
  await action('books');await click('codex');await action('back');await action('close');
  assert.equal(await value('dialog-heading'),'一時停止');await action('back');
  await click('touch-dash');await advance(4);
  assert.match(await value('dash-time'),/秒/);
  await advance(56);
  assert.equal(await value('dash-time'),'使用可');
  assert.ok(await evaluate("document.getElementById('touch-dash').classList.contains('ready-flash')"));
  assert.ok(await evaluate('foeRows.size>0'));
  await openRoster();assert.equal(await evaluate("document.querySelectorAll('.roster-row').length"),3);
  await resumeRoster();
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await rpc('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const guarded=selector=>evaluate(`['contextmenu','selectstart','dragstart','gesturestart','gesturechange'].map(type=>
    !document.querySelector('${selector}').dispatchEvent(new Event(type,{bubbles:true,cancelable:true})))`);
  assert.deepEqual(await guarded('#player-name'),Array(5).fill(true));
  assert.ok(await evaluate(`['body','.field-title','#arena','#stick','.company-rail','#touch-attack span'].every(s=>{
    const style=getComputedStyle(document.querySelector(s));return style.userSelect==='none'&&style.touchAction==='none';
  })`));
  await openRoster();
  assert.deepEqual(await guarded('.roster-row'),Array(5).fill(false));
  assert.ok(await evaluate("getComputedStyle(document.body).touchAction!=='none'"));
  await resumeRoster();assert.deepEqual(await guarded('.company-rail'),Array(5).fill(true));
  const points=await evaluate(`['stick','touch-skill','touch-attack'].map((id,i)=>{
    const r=document.getElementById(id).getBoundingClientRect();return {x:r.x+r.width*.57,y:r.y+r.height*.43,id:i+1};
  })`);
  // One thumb moving up can shift the in-app toolbar without hiding the game.
  const touch=(type,touchPoints)=>rpc('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[points[0]]);
  await touch('touchMove',[{...points[0],y:points[0].y-18}]);
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:802,deviceScaleFactor:1,mobile:true});
  const running="!document.querySelector('dialog').open&&document.body.classList.contains('playing')";
  await evaluate("window.dispatchEvent(new Event('blur'))");
  assert.ok(await evaluate(running+"&&!!document.querySelector('#stick i').style.transform&&scrollY===0"));
  await touch('touchEnd',[]);await evaluate("window.dispatchEvent(new Event('focus'))");
  assert.ok(await evaluate(running+"&&!document.querySelector('#stick i').style.transform"));
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await touch('touchStart',[points[2]]);
  await evaluate("window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'))");
  assert.equal(await value('dialog-heading'),'一時停止');
  assert.ok(await evaluate("!document.querySelector('.held')"));
  await touch('touchCancel',[]);await action('back');
  await evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");
  assert.equal(await value('dialog-heading'),'一時停止');await action('back');
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await advance(12);
  assert.ok((await value('skill-time')).includes('秒'));
  await rpc('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points.map((p,i)=>({...p,x:p.x+(i-1)*30}))});
  assert.ok(await evaluate("visualViewport.scale===1&&document.querySelector('#touch-attack').classList.contains('held')"));
  await rpc('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  assert.ok(await evaluate("!document.querySelector('.held')&&!document.querySelector('#stick i').style.transform"));
  // A stray lifted finger must not cut off an attack held by another finger.
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[2]]});
  await evaluate("document.querySelector('#touch-attack').dispatchEvent(new PointerEvent('pointerup',{pointerId:420}))");
  assert.ok(await evaluate("document.querySelector('#touch-attack').classList.contains('held')"));
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.ok(await evaluate("!document.querySelector('.held')"));
  const fits=width=>evaluate('innerWidth==='+width+'&&document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight');
  assert.ok(await fits(390));await snap('inheritance-mobile');
  await rpc('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
  assert.ok(await fits(844));await snap('inheritance-landscape');
  await click('pause');await leavePause();
  assert.equal((await stored()).role,'blade');
  await evaluate('localStorage.removeItem('+JSON.stringify(key)+')');
  await rpc('Page.reload');await until(isReady);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
  await depart();await pick('chime');
  for(let i=0;i<40&&!(await evaluate("document.querySelector('#company-dialog').open"));i++)await advance(100);
  assert.equal(await value('dialog-heading'),'鐘術師が仲間になった');
  let r=await stored();assert.equal(r.phase,'inherit');assert.equal(r.company.length,1);
  assert.ok((await value('panel')).includes(echoName));
  assert.ok((await record()).titles.includes('echo'));
  assert.equal(r.company[0].stats.reach,125);await snap('inheritance-joined');
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await rpc('Page.reload');await until(isReady);
  assert.equal(await value('depart'),'続きから');
  await click('fresh');await action('choose-first');await action('close');
  assert.deepEqual(await stored(),r);
  await depart();
  assert.ok(await evaluate("!document.querySelector('.title-notice')"));
  assert.equal(await value('dialog-heading'),'鐘術師が仲間になった');await pick('ward');
  assert.equal(await value('allies'),'1 / 1人');assert.equal((await stored()).company.length,1);
  await watchSprites();await advance(15);assert.deepEqual(await evaluate('[...returnFrames]'),[4]);
  await rpc('Emulation.setEmulatedMedia',{features:[]});
  await advance(110);await openRoster();assert.equal(await evaluate("document.querySelectorAll('.roster-row').length"),2);
  await resumeRoster();await click('pause');await leavePause();
  r=await stored();await click('books');await click('codex');await action('close');await action('home');
  assert.deepEqual(await stored(),r);
  assert.equal(r.role,'ward');assert.equal(r.company.length,1);
  // The expedition uses the same hold toggle as the test route.
  await setSave(expedition(113,'blade',0,1));
  const attackPressed=()=>evaluate("document.querySelector('#touch-attack').getAttribute('aria-pressed')");
  const holdAttack=async()=>{
    await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',bubbles:true}))");
    await advance(35);
    await evaluate("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',bubbles:true}))");
  };
  assert.equal(await attackPressed(),'false');
  await holdAttack();assert.equal(await attackPressed(),'true');
  await holdAttack();assert.equal(await attackPressed(),'false');
  await holdAttack();assert.equal(await attackPressed(),'true');
  await click('pause');assert.equal(await attackPressed(),'false');
  await action('resume');
  // Release a held dash after a real battle finishes and the first card gets focus.
  const dashEnd=expedition(45,'archer',5);
  dashEnd.relics={edge:300,reachSR:5,hasteSR:5,heartSR:10,split:1};
  dashEnd.hp=lifeStats(dashEnd).hp;
  await setSave(dashEnd);
  await sendKey('keyDown','Space');await advance(5);
  assert.match(await value('dash-time'),/秒/);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',bubbles:true}))");
  for(let n=0;n<25&&!(await evaluate("document.querySelector('[data-item]')!==null"));n++)await advance(60);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',bubbles:true}))");
  assert.ok(await evaluate("document.activeElement.matches('[data-item]')"));
  await sendKey('keyDown','Space',true);await sendKey('keyUp','Space');
  assert.equal((await stored()).phase,'reward');
  assert.equal((await stored()).position,0);
  await guardChoice('[data-item]');
  await afterEntry(pressAt('[data-item]'));
  assert.equal((await stored()).position,1);
  // Star and bird rewards can coexist. Reopening the pending choice must
  // never grant the first item twice or silently equip a cursed second item.
  await setSave({...expedition(35,'blade',0,1),phase:'reward',stars:true,bird:true});
  assert.equal(await evaluate("document.querySelectorAll('.bonus-loot').length"),3);
  await chooseItem();
  assert.equal(await value('dialog-heading'),'星の遺物をひとつ');
  const stars=await evaluate("[...document.querySelectorAll('[data-item]')].map(b=>b.dataset.item)");
  assert.equal(stars.length,3);
  await guardChoice('[data-item]');await guardChoice('[data-action=leave-star]');
  await action('back');
  assert.deepEqual((await stored()).relics,{});
  await chooseItem();
  await snap('star-offer');
  await chooseItem();
  assert.equal((await stored()).position,2);assert.equal((await stored()).relics[stars[0]],1);
  assert.equal(Object.keys((await stored()).relics).length,3);
  const starRecord=await record();
  assert.ok(starRecord.titles.includes('bird')&&starRecord.titles.includes('star'));
  assert.ok(!starRecord.titles.includes('pass')&&starRecord.pending.includes('star'));
  // A new unlock from a reward is saved immediately, but announced at the
  // next result. Resuming the fight should deliver that notice exactly once.
  await rpc('Page.reload');await until(isReady);await depart();
  for(let i=0;i<60&&!(await evaluate("document.querySelector('#company-dialog').open"));i++)await advance(100);
  assert.ok((await value('panel')).includes(titles.find(t=>t.id==='star').name));
  assert.equal((await record()).pending,undefined);
  await rpc('Page.reload');await until(isReady);await depart();
  assert.ok(await evaluate("!document.querySelector('.title-notice')"));
  // The resting place is found only after the regular encounter is won.
  const approach=expedition(1729,'archer',5,6);
  approach.relics={heartSR:5,reachSR:4,hasteSR:4,normalSR:5};
  await setSave({...approach,phase:'reward',hp:10});
  assert.doesNotMatch(await value('panel'),/次は休息/);
  await chooseItem();
  assert.equal((await stored()).phase,'battle');
  assert.equal(await value('room-name'),'炉端の鐘');
  assert.ok(await evaluate("document.body.classList.contains('playing')"));
  await rpc('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyZ',key:'z'});
  await evaluate("for(let t=0;t<400&&!document.querySelector('dialog').open;t++)advance(1,80.001)");
  await rpc('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyZ',key:'z'});
  assert.match(await value('panel'),/石の腰掛けを見つけた/);
  const rested=await stored();
  assert.equal(rested.position,7);assert.equal(rested.phase,'reward');
  assert.equal(rested.hp,lifeStats(rested).hp);
  assert.match(await value('panel'),/体力が全回復した/);
  assert.ok(await evaluate("!document.body.classList.contains('playing')"));
  await snap('rest-stop');
  await rpc('Page.reload');await until(isReady);await click('depart');
  assert.match(await value('saved-note'),/^08室/);
  assert.equal(await value('record-depth'),'遺物を選択');
  await afterEntry(action('resume'));await advance(5);
  assert.equal(await value('dialog-heading'),'ひとときの休息');
  assert.deepEqual(await stored(),rested);
  await guardChoice('[data-item]');
  await chooseItem();assert.equal((await stored()).position,8);
  // Fall in the next fight and resume the
  // class picker after a reload, checking both the map and actual spawn.
  const forge=expedition(1729,'blade',1,8);
  forge.relics={reach:2,hasteR:1};forge.hp=1;
  await setSave(forge);
  for(let n=0;n<30&&!(await evaluate("document.querySelector('#company-dialog').open"));n++)await advance(80);
  assert.equal((await stored()).phase,'inherit');
  assert.ok((await value('panel')).includes('第6室「蒸気弁の踊場」'));
  await rpc('Page.reload');await until(isReady);
  assert.equal(await selected(),'depart');
  const pendingLife=await stored();
  await click('depart');
  assert.equal(await value('dialog-heading'),'続きから');
  assert.match(await value('saved-note'),/^06室/);
  assert.match(await value('panel'),/ノーマル/);
  assert.match(await value('panel'),/前の職/);
  assert.match(await value('panel'),/出撃残響/);
  assert.equal(await value('record-depth'),'次の職を選択');
  await action('home');assert.deepEqual(await stored(),pendingLife);
  await click('books');
  assert.match(await value('codex'),/4 \/ 8 職/);
  assert.ok((await value('bestiary')).includes((await record()).seen.length+' / 19 種'));
  assert.ok(await evaluate("!document.querySelector('#abilities').disabled"));
  await action('home');
  await click('journal');
  assert.match(await value('panel'),/5 \/ 30/);
  await tap('.room-index');
  assert.equal(await evaluate("document.querySelector('.area-tabs [aria-pressed=true]').textContent"),'機関室');
  assert.equal(await evaluate("document.querySelector('.room-list [aria-current] b').textContent"),'06');
  await action('back');assert.equal(await value('dialog-heading'),'プレイ記録');await action('home');
  await click('journal');await pressAt('[data-action=honours]',true);
  await until("!!document.querySelector('dialog[open] button[data-title=echo]')");
  await tap('button[data-title=echo]');await action('back');
  assert.ok(await evaluate("document.activeElement.dataset.action==='honours'"));
  await action('home');assert.ok((await value('worn-title')).includes(echoName));
  assert.deepEqual(await stored(),pendingLife);
  await click('books');await click('abilities');assert.equal(await value('dialog-heading'),'能力図鑑');
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry').length"),90);
  assert.doesNotMatch(await evaluate("document.querySelector('.gear-list').outerHTML"),/UR[+＋]|満ちる月|無慈悲の刃/);
  await tap('[data-filter=星降り]');
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry:not([hidden])').length"),8);
  await tap('[data-filter=所持]');
  assert.ok(await evaluate("!document.querySelector('.empty-gear').hidden"));
  await action('close');
  assert.ok(await evaluate("document.querySelector('dialog[open][data-screen=books]')&&document.activeElement.id==='abilities'"));
  await action('home');

  await checkHome(true);
  await pressAt('#books',true);
  const escape=async()=>{
    for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  };
  for(const id of ['codex','abilities','bestiary']){
    await pressAt('#'+id,true);await escape();
    assert.ok(await evaluate("!!document.querySelector('dialog[open][data-screen=books]')"));
    assert.equal(await evaluate("document.activeElement.id"),id);
  }
  await escape();assert.ok(await evaluate("!document.querySelector('dialog').open"));
  await pressAt('#journal',true);await pressAt('[data-action=honours]',true);
  await until("!!document.querySelector('dialog[open] button[data-title=echo]')");
  await action('close');await action('home');
  assert.deepEqual(await stored(),pendingLife);
  await pressAt('#fresh',true);await until("!!document.querySelector('[data-action=choose-first]')");
  await action('choose-first');await action('home');
  assert.deepEqual(await stored(),pendingLife);
  assert.equal((await record()).equipped,'echo');
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  console.log('PASS home: titles, ability filters, retry entry, eight layouts with and without a checkpoint, touch and cancelled restart.');
  await click('journal');assert.ok((await value('panel')).includes('06　蒸気弁の踊場'));
  await action('home');
  await click('books');await click('abilities');
  assert.equal(await evaluate("document.querySelectorAll('.gear-list .gear-entry').length"),90);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.gear-entry [data-relic=haste]')].map(icon=>{
    const style=getComputedStyle(icon);
    return [icon.dataset.aura||'N',style.filter];
  }).map(([tier,filter])=>[tier,filter==='none'?'none':filter.match(/rgb[(][^)]+[)]/)?.[0]])`),
    [['N','none'],['R','rgb(136, 215, 255)'],['SR','rgb(214, 179, 255)']]);
  assert.ok(await evaluate(`(async()=>{
    const icons=['survive','spring'].map(key=>getComputedStyle(document.querySelector('.gear-entry [data-relic="'+key+'"]')));
    const img=new Image();img.src='./assets/company/resolve-step.png';await img.decode();
    return icons.every(s=>s.backgroundImage.includes(img.src))&&icons[0].backgroundPositionX!==icons[1].backgroundPositionX&&
      img.width===192&&img.height===96;
  })()`));
  await evaluate("document.querySelector('[data-filter=UR]').click()");
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry:not([hidden])').length"),7);
  await evaluate("document.querySelector('[data-filter=星降り]').click()");
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry:not([hidden])').length"),8);
  await evaluate("document.querySelector('[data-filter=R]').click()");
  assert.equal(await evaluate("document.querySelectorAll('.gear-entry:not([hidden]) small').length"),0);
  await snap('company-abilities');await action('back');await action('home');
  await depart();await pick('blade');
  assert.equal(await value('dialog-heading'),'遺物の継承');
  await evaluate("document.querySelector('[data-carry=reach]').click()");
  assert.equal(await value('carry-count'),'1 / 2種');
  await snap('carry-options');await action('previous');
  assert.equal((await stored()).phase,'inherit');
  await pick('ward');
  const retry=await stored();
  assert.ok(!(await record()).titles.includes('carry'));
  assert.equal(retry.position,5);assert.deepEqual(retry.relics,{});
  assert.deepEqual(retry.company[0].relics,forge.relics);
  assert.equal(retry.company[0].origin,8);assert.equal(retry.mastery,1);
  assert.equal(await value('room-name'),'蒸気弁の踊場');
  await snap('inheritance-region-retry');
  // The browser may report naturalWidth as soon as the JPEG header arrives.
  // Only the first complete frame should replace the placeholder, even if
  // the image dimensions never change between those two draws.
  assert.ok(await evaluate(`(async()=>{
    const {Renderer}=await import('./art.mjs');
    const image=new Image();image.src='./assets/rooms/arena.jpg';await image.decode();
    const renderer={rooms:new Map([['rooms/arena',image]]),c:document.createElement('canvas').getContext('2d')};
    const draw=()=>Renderer.prototype.background.call(renderer,{plan:{arena:{image:'arena'}},run:{route:'company',seed:1,floor:0}});
    Object.defineProperty(image,'complete',{value:false,configurable:true});
    draw();const placeholder=renderer.scenery;
    delete image.complete;
    draw();const ready=renderer.scenery;
    draw();return placeholder!==ready&&ready===renderer.scenery;
  })()`));
  const {settleRoom}=await import('../company/campaign.mjs');
  const veteran=expedition(17,'blade',4,25);
  veteran.relics={bank:1,vessel:1,hasteR:3,heart:2,crit:2,normal:1,reach:1,barrier:1,spring:2,edge:2,wide:2};
  settleRoom({run:veteran,phase:'fallen',stats:lifeStats(veteran)});
  await setSave(veteran);
  assert.equal(await evaluate("document.querySelectorAll('input[name=restart]').length"),0);
  await pick('blade');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await guardChoice('[data-carry=vessel]');
  await pressAt('[data-carry=vessel]',true);
  await guardChoice('[data-continue]');
  assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
  await snap('carry-mobile');
  await afterEntry(tap('[data-continue]'));
  assert.deepEqual((await stored()).relics,{vessel:1});
  assert.equal((await record()).pending,undefined);
  assert.equal((await stored()).company[0].relics.hasteR,3);
  await openRoster();await evaluate("document.querySelectorAll('[data-member]')[1].click()");
  await evaluate(`window.memberCopy='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async s=>{window.memberCopy=s;}
  }});document.querySelector('[data-copy]').click()`);
  assert.ok(await evaluate("memberCopy.length>20"));
  assert.equal(await evaluate("document.querySelectorAll('.member-item').length"),11);
  assert.ok(await evaluate("document.querySelector('.member-item').dataset.tier==='UR'&&!document.querySelector('.member-banner').textContent.includes('射程')"));
  assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
  await snap('party-mobile');
  await rpc('Emulation.setDeviceMetricsOverride',desktop);await snap('party-desktop');
  await evaluate("document.querySelector('[data-member]').click()");
  assert.equal(await evaluate("document.querySelectorAll('.member-item').length"),1);
  await resumeRoster();await advance(3);
  assert.ok(await evaluate("!!document.querySelector('#hp .life-bar')"));

  await setSave(veteran);await pick('blade');
  for(const id of ['vessel','bank','hasteR'])await tap('[data-carry='+id+']');
  await afterEntry(tap('[data-continue]'));
  assert.deepEqual((await record()).pending,['heir']);

  // Resume the same encounter on both difficulties. Catch the first crest
  // before the second one hits and read values from the actual HUD.
  for(const hard of [false,true]){
    await setSave(expedition(35,'ward',5,22,hard));await advance(175);
    assert.equal(await evaluate("Number(document.querySelector('#boss .meter').getAttribute('aria-valuemax'))"),hard?24000:4000);
    assert.equal(await evaluate("Number(document.querySelector('#hp').getAttribute('aria-valuenow'))"),hard?1:5);
    await snap(hard?'hard-surf':'normal-surf');
  }

  // A final-room fall alone lets the player return to a cleared region.
  const finalFall=expedition(321,'blade',5,29,true);
  finalFall.relics={critR:1,heart:2,edge:1};
  settleRoom({run:finalFall,phase:'fallen',stats:lifeStats(finalFall)});
  await setSave(finalFall);
  const selectedRoom=()=>evaluate("Number(document.querySelector('input[name=restart]:checked').value)");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('input[name=restart]')].map(i=>Number(i.value))"),[0,5,11,17,23]);
  assert.equal(await selectedRoom(),23);
  await snap('final-retry');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await pressAt('input[name=restart][value="5"]',true);
  assert.equal((await stored()).retryAt,5);
  await snap('final-retry-mobile');
  await pick('blade');
  assert.match(await value('panel'),/第6室/);
  await action('previous');assert.equal(await selectedRoom(),5);
  await action('home');await rpc('Page.reload');await until(isReady);await depart();
  assert.equal(await selectedRoom(),5);
  await pick('blade');await tap('[data-carry=critR]');await afterEntry(tap('[data-continue]'));
  const resumed=await stored();
  assert.equal(resumed.position,5);assert.equal(resumed.lifeStart,5);
  assert.ok(resumed.reprise);assert.deepEqual(resumed.relics,{critR:1});
  assert.deepEqual(resumed.company[0].relics,finalFall.relics);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);

  const equalRewards=async count=>{
    assert.ok(await evaluate(`[...document.querySelectorAll('[data-item]')].every(button=>{
      const rows=[...button.querySelectorAll('.reward-cell')];
      if(rows.length!==${count})return false;
      const first=rows[0].getBoundingClientRect();
      return rows.every(row=>{
        const box=row.getBoundingClientRect();
        return box.width>0&&Math.abs(first.width-box.width)<1&&Math.abs(first.height-box.height)<1&&
          row.clientWidth>=row.scrollWidth&&row.clientHeight>=row.scrollHeight&&
          getComputedStyle(row.querySelector('strong')).fontSize===getComputedStyle(rows[0].querySelector('strong')).fontSize&&
          row.querySelector('.relic-sprite')?.clientWidth===rows[0].querySelector('.relic-sprite').clientWidth;
      });
    })`),'unequal or clipped '+count+'-relic offer');
    assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
  };
  const triple={...expedition(18,'blade',5,23,true),phase:'reward',relics:{bounty:1}};
  await setSave(triple);await equalRewards(3);await snap('three-rewards');
  await rpc('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true});
  await equalRewards(3);await snap('three-rewards-mobile');
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await chooseItem();assert.equal(Object.keys((await stored()).relics).length,4);

  // Moon, goldwing and star all fit into four slots.
  const chamber={...expedition(217,'blade',5,23,true),phase:'reward',stars:true,bird:true,relics:{bounty:1}};
  await setSave(chamber);
  assert.equal(await evaluate("document.querySelectorAll('[data-item]').length"),3);
  assert.match(await value('panel'),/星を見送る場合/);
  assert.match(await value('panel'),/満ちる月 ＋1/);
  assert.doesNotMatch(await value('panel'),/(最大|同時に獲得\s*)[2-4]個/);
  await equalRewards(4);await snap('late-offer');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
  await equalRewards(4);await snap('late-mobile');
  const primary=loot(chamber)[0],{fixed,fallback}=rewardExtras(chamber,primary);
  await pressAt('[data-item]',true);
  await until("document.querySelector('[data-action=leave-star]')!==null");
  await snap('late-star-mobile');
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  assert.match(await value('panel'),/星を見送る　／　/);
  const starChoice=await evaluate("document.querySelector('[data-item]').dataset.item");
  await chooseItem();
  const picked=await stored();
  assert.deepEqual(Object.keys(picked.relics).sort(),['bounty',primary,...fixed,starChoice].sort());
  assert.equal(picked.relics[starChoice],1);
  assert.equal(Object.values(picked.relics).reduce((s,n)=>s+n,0),5);
  await setSave(chamber);await chooseItem();await afterEntry(action('leave-star'));
  const skipped=await stored();
  assert.ok((await record()).titles.includes('pass'));
  assert.ok(!(await record()).titles.includes('star'));
  assert.equal(Object.values(skipped.relics).reduce((s,n)=>s+n,0),5);
  assert.equal(skipped.relics[starChoice],undefined);
  assert.deepEqual(Object.keys(skipped.relics).sort(),['bounty',primary,...fixed,fallback].sort());

  // The book survives an invalid run. A checkpoint also respects a more
  // recent title change made from a second tab.
  await evaluate(`localStorage.setItem('${key}',JSON.stringify({version:1,run:null,titles:['rescue','invalid'],equipped:'rescue'}))`);
  await rpc('Page.reload');await until(isReady);
  assert.ok((await value('worn-title')).includes(titles.find(t=>t.id==='rescue').name));
  await setSave({...expedition(101,'blade',5,28),phase:'reward'});
  await evaluate(`(()=>{
    const data=JSON.parse(localStorage.getItem('${key}'));
    data.titles=['rescue','invalid','trained','together'];data.retiredTitles=['carry'];data.equipped='rescue';
    localStorage.setItem('${key}',JSON.stringify(data));
  })()`);
  await chooseItem();
  const merged=await record();
  assert.equal(merged.run.position,29);assert.equal(merged.equipped,'rescue');
  assert.deepEqual(merged.retiredTitles,['carry','trained','together']);
  assert.ok(!merged.titles.some(id=>['trained','together','eight','carry'].includes(id)));
  assert.ok(merged.titles.includes('rescue')&&merged.titles.includes('tower')&&!merged.titles.includes('invalid'));

  await setSave({...chamber,relics:{bank:1}});
  await guardChoice('[data-action=skip]');
  await afterEntry(action('skip'));
  assert.ok(!(await record()).titles.includes('pass'));
  await setSave({...expedition(253,'blade',4,28),phase:'reward',relics:{bank:1}});
  await afterEntry(action('skip'));assert.equal((await stored()).skips,1);
  assert.deepEqual((await stored()).relics,{bank:1});
  await setSave({...expedition(253,'blade',4,28),phase:'reward'});
  assert.equal(await evaluate("document.querySelectorAll('.bonus-loot').length"),3);
  await equalRewards(2);await snap('two-rewards');
  assert.doesNotMatch(await value('panel'),/第二形態|残響消去|一騎打ち/);
  await chooseItem();
  assert.equal(Object.keys((await stored()).relics).length,2);
  assert.equal((await stored()).position,29);
  // Observe the image actually drawn to the scenery layer after resuming each room.
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const original=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(image.src?.includes('/assets/rooms/'))window.paintedRoom=image.src.split('/').pop();
      return original.call(this,image,...args);
    };
  }`});
  const rooms=[[0,'arena'],[4,'01_bell'],[5,'forge'],[10,'02_forge'],[11,'sky'],
    [16,'03_observatory'],[17,'tide'],[22,'04_tide'],[23,'heart']];
  for(const [position,image] of rooms){
    if(position===17)await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await setSave({...expedition(412),position});
    await until('(()=>{advance(1);return window.paintedRoom==='+JSON.stringify(image+'.jpg')+'})()');
    await advance(68);
    const keeper=[4,10,16,22].indexOf(position);
    assert.equal(await introOpen(),keeper!==-1,image);
    if(keeper!==-1){
      assert.equal(await value('boss-name'),['零時の番鐘','大歯車の番人','天球儀の観測者','満ち潮の巫女'][keeper]);
      assert.match(await value('guardian-line'),[/よく来たな/,/歯車に触るな/,/星ハ　何処ニ在ル/,/痛むのですね/][keeper]);
      assert.equal(await arenaView(),65);
      assert.ok(await evaluate("!document.querySelector('dialog[open]')&&!!document.querySelector('#field .company-stage #guardian-line:not([hidden])')"));
      await advance(24);await snap('intro-'+image);
      if(position===22){
        await rpc('Emulation.setDeviceMetricsOverride',{width:672,height:360,deviceScaleFactor:1,mobile:true});
        await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});
        await until("document.querySelector('#arena').width===896");
        assert.equal(await arenaView(),65);
        assert.ok(await evaluate(`(()=>{
          const rect=selector=>document.querySelector(selector).getBoundingClientRect();
          const stage=rect('#arena'),bar=rect('#boss'),line=rect('#guardian-line');
          return bar.right<stage.left+stage.width*.42&&line.top>stage.top+stage.height*.65&&
            getComputedStyle(document.querySelector('.touch-buttons')).visibility==='hidden';
        })()`));
        await snap('intro-landscape');
      }
      await pressAt('#guardian-speech',position===22);
      assert.ok(await introOpen());
      await until("(()=>{advance(10);return document.querySelector('#guardian-speech').hidden})()");
      assert.equal(await introOpen(),false);assert.equal(await arenaView(),100);
    }
    await snap('room-'+image);
  }
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  // The last enemy can be the Observer. Go straight to the normal checkpoint and reward.
  const skyRun=expedition(888,'blade',2,16);
  await setSave(skyRun,undefined,['observer','memory']);
  await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs'),tick=CompanyBattle.prototype.tick;
    CompanyBattle.prototype.tick=function(input){
      CompanyBattle.prototype.tick=tick;
      const [boss,...rest]=this.enemies;
      for(const e of [...rest,boss]){e.mode='recover';this.strike(e,e.hp,false,0);}
      return tick.call(this,input);
    };
    advance(2);
  })()`);
  assert.equal(await value('dialog-heading'),'番人を越えた');
  assert.ok(await evaluate("!document.querySelector('#night-sky,.skip-film,#arrival[open]')"));
  const afterSky=await record();
  assert.equal(afterSky.run.phase,'reward');assert.ok(afterSky.titles.includes('memory'));
  await rpc('Page.reload');await until(isReady);await depart();
  assert.equal(await value('dialog-heading'),'番人を越えた');
  assert.deepEqual(await record(),afterSky);
  const guardian=expedition(4447,'ward');guardian.position=4;guardian.relics={reach:2,hasteR:1,heart:1};guardian.hp=lifeStats(guardian).hp;
  guardian.company=[{role:'ward',relics:{heart:1}},{role:'chime',relics:{reach:1,edge:1}},{role:'blade',relics:{edge:2,hasteR:1}}]
    .map(build=>recordLife({...guardian,...build}));
  await setSave(guardian,undefined,['boss']);
  await watchSprites();
  assert.equal(await evaluate("document.querySelector('.field-tools [data-audible],#sound,.field-tools #settings')===null"),true);
  await click('pause');await action('sounds');await action('help');await action('back');
  assert.equal(await value('dialog-heading'),'設定');
  assert.equal(await audible(),'false');
  assert.ok(await evaluate("!document.querySelector('[data-listen],[data-music]')"));
  await tap('[data-audible]');await action('back');await action('back');
  if(!interfaceOnly){
    const pauseStarts=()=>evaluate("audioStarts.filter(a=>Math.abs(a.duration-.47)<.0001&&a.end===0).length");
    await until("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/company/pause.wav'))");
    const before=await pauseStarts();
    await evaluate("window.dispatchEvent(new Event('blur'))");
    assert.equal(await value('dialog-heading'),'一時停止');
    assert.equal(await pauseStarts(),before);
    await evaluate("window.dispatchEvent(new Event('focus'))");await action('back');
    await click('pause');await advance(1);
    await until(`audioStarts.filter(a=>Math.abs(a.duration-.47)<.0001&&a.end===0).length===${before+1}`);
    await action('sounds');await action('back');
    assert.equal(await pauseStarts(),before+1);
    await action('back');
  }
  await evaluate(`(async()=>{
    const {CompanyAudio}=await import('./company/sound.mjs'),cue=CompanyAudio.prototype.cue;
    const samples=new WeakSet(),start=AudioBufferSourceNode.prototype.start;
    window.heardTells=[];window.playedTell=false;window.rewardCues=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      if(samples.has(this.buffer))window.playedTell=true;
      return start.apply(this,args);
    };
    CompanyAudio.prototype.cue=function(name,...rest){
      if(['title','complete','unlock'].includes(name))rewardCues.push(name);
      if(name.startsWith('tell-')){
        heardTells.push(name);
        this.samples.get(name)?.then(buffer=>{if(buffer)samples.add(buffer);});
      }
      return cue.call(this,name,...rest);
    };
  })()`);
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',bubbles:true}))");await advance(50);
  await until("!document.getElementById('boss').hidden&&document.getElementById('boss-face').naturalWidth>200");
  assert.equal(await value('boss-name'),'零時の番鐘');await snap('inheritance-guardian');
  if(!interfaceOnly){
    for(let i=0;i<100&&!(await evaluate('playedTell'));i++)await advance(3);
    assert.equal(await evaluate('playedTell'),true);
  }
  for(let i=0;i<170&&!(await evaluate("clockFrames.has('guardian:8')||document.querySelector('#company-dialog').open"));i++)await advance(4);
  assert.ok(await evaluate("clockFrames.has('guardian:8')"));await snap('particlefx-guardian');
  for(let i=0;i<12&&!(await evaluate("document.querySelector('#company-dialog').open"));i++)await advance(80);
  assert.equal(await evaluate("spriteFrames.has('16:1')&&heardTells.includes('tell-tower')"),true);
  assert.equal(await value('dialog-heading'),'番人を越えた');assert.equal((await stored()).mastery,1);
  assert.deepEqual(await evaluate("rewardCues"),['unlock','title']);
  await snap('inheritance-unlock');assert.ok(await evaluate("!document.querySelector('[data-action=adopt]')"));
  assert.equal((await stored()).role,'ward');assert.deepEqual((await stored()).relics,guardian.relics);
  await rpc('Page.reload');await until(isReady);await depart();
  assert.match(await evaluate("document.querySelector('.unlock-banner em').textContent"),/次の命から.*能力図鑑/);
  assert.equal(await evaluate("document.querySelectorAll('[data-item] .relic-sprite').length"),3);
  await chooseItem();assert.equal(await value('skill-name'),'護りの陣');
  const {finale}=rehearseCompany();
  await setSave(finale.save);
  await watchSprites();
  await evaluate(`(async()=>{
    const {prepareStrikeArt}=await import('./company/lord-strikes.mjs');
    const image=prepareStrikeArt();await image.decode();
    if(image.naturalWidth!==280||image.naturalHeight!==210)throw Error('Invalid strike sheet');
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    window.strikeFrames=new Set();
    CanvasRenderingContext2D.prototype.drawImage=function(sprite,...args){
      if(this.canvas.id==='arena'&&sprite===image)strikeFrames.add(args[1]/70*4+args[0]/70);
      return draw.call(this,sprite,...args);
    };
  })()`);
  // Replay key changes against the real focused game, batching only the
  // intervening frames when movement and all held buttons stay unchanged.
  const keys=finale.inputs.map(({x,y,attack,dash,skill})=>
    (x<0?'A':x>0?'D':'')+(y<0?'W':y>0?'S':'')+(attack?'J':'')+(dash?'K':'')+(skill?'E':''));
  let held='',frame=0;
  async function playUntil(end){
    assert.ok(frame<end&&end<=keys.length);
    while(frame<end){
      const next=keys[frame];
      for(const k of 'WASDJKE')if(held.includes(k)!==next.includes(k)){
        const code=k.charCodeAt(0);
        await rpc('Input.dispatchKeyEvent',{type:next.includes(k)?'keyDown':'keyUp',
          code:'Key'+k,key:k.toLowerCase(),windowsVirtualKeyCode:code,nativeVirtualKeyCode:code});
      }
      held=next;
      const from=frame;
      while(frame<end&&keys[frame]===next)frame++;
      await advance(frame-from);
    }
  }
  for(const [shot,phase,name,hint] of [
    ['form1','第一形態','残刻の主'],['shatter','第一形態','残刻の主','天球の檻'],
    ['form2','第二形態','永劫の囚人'],['erase','第二形態','永劫の囚人','残響消去'],
    ['duel','第二形態','永劫の囚人'],['reunion','第二形態','永劫の囚人'],
    ['release','第二形態','永劫の囚人','時の解放']
  ]){
    await playUntil(finale.shots[shot]);
    assert.equal(await evaluate("document.querySelector('#boss').dataset.form"),phase==='第一形態'?'1':'2');
    assert.equal(await evaluate("document.querySelector('#boss-phase')!==null"),false);
    assert.equal(await value('boss-name'),name);
    assert.ok(await evaluate("!document.querySelector('#lord-hp,#lord-move,#lord-hint,#lord-cast')&&document.getElementById('control-meter').hidden"));
    if(shot==='duel'){
      assert.equal(await value('foes'),'05');
      assert.equal(await value('allies'),'0 / 7人');
      assert.ok(await evaluate("document.querySelector('.foe-box.returning span')?.textContent==='帰還'&&document.querySelector('#lantern-status').hidden"));
      assert.equal(await evaluate("document.querySelectorAll('#companions .erased').length"),7);
      await evaluate('returnFrames.clear()');
      if(!interfaceOnly)await evaluate(`(async()=>{
        const {CompanyAudio}=await import('./company/sound.mjs'),cue=CompanyAudio.prototype.cue;
        const start=AudioBufferSourceNode.prototype.start;
        let answer;
        window.heardReunion=false;
        CompanyAudio.prototype.cue=function(name,...rest){
          if(name==='answer')this.samples.get(name)?.then(buffer=>{answer=buffer});
          return cue.call(this,name,...rest);
        };
        AudioBufferSourceNode.prototype.start=function(...args){
          if(this.buffer===answer)window.heardReunion=true;
          return start.apply(this,args);
        };
      })()`);
    }else if(shot==='reunion'){
      assert.equal(await value('allies'),'7 / 7人');
      assert.ok(await evaluate("document.querySelector('.foe-box').hidden&&!document.querySelector('#companions .erased')&&returnFrames.size>0"));
      assert.match(await value('signal'),/残響7人が帰還/);
      if(!interfaceOnly)assert.ok(await evaluate('heardReunion'));
    }else if(hint){
      const [hp,max]=await evaluate("['aria-valuenow','aria-valuemax'].map(k=>Number(document.querySelector('#boss .meter').getAttribute(k)))");
      if(shot==='erase'){
        assert.ok(max>0&&hp===max/2);
        assert.equal(await evaluate("document.querySelectorAll('#companions .down').length"),7);
      }else assert.equal(hp,0);
      assert.ok(await evaluate("document.querySelector('#lantern-status').hidden&&!document.querySelector('#lord-words').hidden"));
    }else{
      assert.ok(await evaluate("document.querySelector('#boss .meter').offsetWidth>0"));
      assert.ok(await evaluate("document.querySelector('.foe-box').hidden"));
      await until("document.getElementById('boss-face').naturalWidth>0");
      if(shot==='form2'&&!interfaceOnly){
        await until("audioStarts.some(s=>Math.abs(s.offset-15.35)<.001 && s.end>178 && s.stitched)");
      }
    }
    assert.equal((await stored()).phase,'battle');
    await snap('inheritance-lord-'+shot);
  }
  await playUntil(keys.length);
  assert.ok(await evaluate('strikeFrames.size>=1&&Math.max(...strikeFrames)<12'));
  assert.equal((await stored()).phase,'won','Save before playing the epilogue');
  assert.equal(await value('dialog-heading'),'星を眺める');
  await advance(50);await snap('observer-rings');
  const closeup=await evaluate("document.querySelector('#night-sky').toDataURL().length");
  await advance(305);await snap('observer-sky');
  assert.notEqual(await evaluate("document.querySelector('#night-sky').toDataURL().length"),closeup);
  await advance(221);
  assert.equal(await value('dialog-heading'),'最後の鐘を鳴らした');assert.equal((await stored()).mastery,5);
  if(!interfaceOnly)await until("[.695,.84].every(d=>audioStarts.some(a=>Math.abs(a.duration-d)<.001))");
  assert.match(await value('panel'),/ハード 解放/);
  assert.ok(await evaluate("!!document.querySelector('.reprise-unlocked.opening .dial-hinge')"));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.dial-hinge')).animationName"),'turn-key');
  assert.deepEqual((await stored()).company,finale.save.company);
  assert.equal(await evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/assets/sfx/'))"),false);
  await until("document.querySelector('.return-scene')&&getComputedStyle(document.querySelector('.return-scene')).backgroundImage.includes('ending.webp')");
  await snap('inheritance-return');
  const firstReturn=await record();
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.dial-hinge')).animationName"),'none');
  await rpc('Emulation.setEmulatedMedia',{features:[]});
  await action('roster');await action('back');
  assert.ok(await evaluate("!!document.querySelector('.reprise-unlocked:not(.opening) .dial-hinge')"));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.dial-hinge')).animationName"),'none');
  assert.deepEqual(await record(),firstReturn);
  await action('home');
  const {run:completed,titles:collected}=await record();
  for(const id of ['echo','tower','forge','sky','tide','heart'])assert.ok(collected.includes(id),id);
  assert.ok(!collected.includes('reprise'));
  await rpc('Page.reload');await until(isReady);
  assert.equal(await selected(),'fresh');
  assert.ok(await evaluate("document.getElementById('depart').disabled"));
  await click('journal');await action('honours');
  assert.match(await value('panel'),/ハード/);
  assert.equal(await evaluate("document.querySelectorAll('.honours li.locked').length"),titles.length-collected.length);
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.honours li.earned button[data-title]'),b=>b.dataset.title).sort()"),[...collected].sort());
  const checkTitle=async id=>{
    const saved=await record();
    assert.equal(saved.equipped||'',id);
    assert.deepEqual(saved.run,completed);
    assert.deepEqual(saved.titles,collected);
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('button[data-title][aria-pressed=true]'),b=>b.dataset.title)"),id?[id]:[]);
  };
  await pressAt('button[data-title=echo]');await checkTitle('echo');
  await pressAt('button[data-title=tower]');await checkTitle('tower');
  await tap('button[data-title=tower]');await checkTitle('');
  await action('back');assert.equal(await value('dialog-heading'),'プレイ記録');await action('home');
  assert.ok(await evaluate("document.getElementById('worn-title').hidden"));
  await click('journal');await action('honours');
  await tap('button[data-title=echo]');await checkTitle('echo');
  await snap('company-honours');
  await rpc('Page.reload');await until(isReady);
  assert.ok(await evaluate("document.getElementById('worn-title').offsetWidth>0"));
  assert.ok((await value('worn-title')).includes(echoName));
  await snap('company-worn');
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await snap('home-mobile');
  await click('journal');await action('honours');await checkTitle('echo');
  await checkLongList();await snap('company-honours-mobile');
  await action('back');assert.equal(await value('dialog-heading'),'プレイ記録');
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await until("matchMedia('(prefers-reduced-motion: reduce)').matches");
  await action('replay');await advance(10);
  assert.ok(await evaluate("document.querySelector('#night-sky').height>document.querySelector('#night-sky').width&&document.querySelector('.skip-film').offsetHeight>=44"));
  assert.match(await value('panel'),/次へ/);await snap('observer-mobile');
  await action('end-film');assert.equal(await value('dialog-heading'),'プレイ記録');
  assert.ok(await evaluate("!document.querySelector('.reprise-unlocked')"));
  assert.deepEqual(await stored(),completed);
  await action('home');await click('books');await click('bestiary');
  for(const kind of guardians){
    await tap('[data-foe='+kind+']');
    await tap('.keeper-memo summary');
    assert.ok(await evaluate("document.querySelector('.keeper-memo[open] p').textContent.length>10"));
    assert.doesNotMatch(await value('panel'),/対処|撃破で解放|？？？/);
    assert.equal(await evaluate("document.querySelectorAll('.specimen-notes dd span').length"),1);
    const art="getComputedStyle(document.querySelector('.specimen-stage .guide-guardian'))";
    if(kind==='lord'){
      await tap('[data-guide-form]');
      assert.equal(await evaluate("document.querySelector('.specimen-notes h3').textContent"),'永劫の囚人');
      assert.equal(await evaluate(art+'.backgroundPositionY'),'100%');
    }else{
      const rest=await evaluate(art+'.backgroundPositionX');
      await tap('[data-pose]');
      assert.notEqual(await evaluate(art+'.backgroundPositionX'),rest);
    }
    assert.ok(await evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth"));
    if(kind!=='lord')await action('back');
  }
  await snap('guardian-unlocked-mobile');
  await evaluate("document.querySelector('[data-guide-form]').click()");
  assert.equal(await value('dialog-heading'),'魔物図鑑');
  assert.equal(await evaluate("document.querySelector('.specimen-notes h3').textContent"),'残刻の主');
  await action('back');await action('back');await action('home');await depart();
  assert.equal(await evaluate("document.getElementById('reprise').checked"),false);
  const normalParty=sharedCompanyFor(null,completed),fielded=normalParty.length;
  assert.ok(fielded>0);
  assert.ok((await value('panel')).includes('残響'+fielded+'人の記録を保持します'));
  assert.match(await value('panel'),/敵の攻撃力3倍、HP10倍（番人04のみ6倍）/);
  await click('reprise');await snap('company-reprise');
  assert.ok(await evaluate("document.querySelector('#company-dialog').scrollWidth<=document.querySelector('#company-dialog').clientWidth"));
  await action('close');assert.deepEqual(await stored(),completed);
  await depart();await click('reprise');
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await rpc('Emulation.setEmulatedMedia',{features:[]});
  assert.equal(await evaluate("document.querySelectorAll('[data-role]').length"),8);
  await pick('conductor');assert.equal((await stored()).position,0);assert.equal((await stored()).mastery,5);
  assert.equal((await stored()).reprise,true);
  assert.deepEqual((await stored()).company,normalParty);
  assert.deepEqual((await stored()).relics,{});
  assert.equal(await value('allies'),fielded+' / '+fielded+'人');
  await rpc('Page.reload');await until(isReady);
  assert.ok((await value('worn-title')).includes(echoName));
  assert.deepEqual((await record()).roster,normalParty);
  await click('depart');assert.match(await value('journey-info'),/^ハード/);
  await afterEntry(action('resume'));assert.match(await value('region'),/ハード/);
  assert.equal(await value('allies'),fielded+' / '+fielded+'人');
  await advance(2);await snap('hard-party');
  await click('pause');await leavePause();await click('fresh');await action('choose-first');
  assert.equal(await evaluate("document.querySelector('#solo-run').checked"),false);
  await click('solo-run');await click('reprise');await pick('blade');
  assert.equal((await stored()).reprise,true);
  assert.deepEqual((await stored()).company,[]);assert.deepEqual((await record()).roster,normalParty);
  const soloSave=await record();
  await click('pause');await action('exit');await action('quit');await advance(2);
  assert.equal(await value('dialog-heading'),'ゲームを終了しました');
  await escape();await until(isReady);await advance(2);
  assert.deepEqual(await record(),soloSave);
  await click('fresh');await action('choose-first');
  await pick('blade');assert.deepEqual((await stored()).company,normalParty);
  await advance(4);assert.ok(await evaluate("!document.querySelector('#company-dialog').open"));
  await click('pause');await leavePause();await rpc('Page.reload');await until(isReady);
  await click('fresh');await action('choose-first');await click('reprise');await pick('conductor');
  await rpc('Page.reload');await until(isReady);
  const snapshot=await record();
  assert.deepEqual(snapshot.run.company,normalParty);
  assert.deepEqual(snapshot.roster,normalParty);
  assert.equal(snapshot.equipped,'echo');
  assert.ok(collected.every(id=>snapshot.titles.includes(id)));
  await depart();assert.match(await value('region'),/ハード/);
  assert.equal(await evaluate("document.querySelector('#debug-tools').hidden"),true);
  // The alias immediately replaces its document. Poll the main frame URL
  // before reading the DOM to avoid evaluating inside a discarded document.
  const waitForGame=async search=>{
    const target=new URL('index.html'+search,url).href,start=Date.now();
    while((await rpc('Page.getFrameTree')).frameTree.frame.url!==target){
      assert.ok(Date.now()-start<15000,'Did not navigate to '+target);
      await new Promise(resolve=>setTimeout(resolve,50));
    }
  };
  await rpc('Page.navigate',{url:new URL('inheritance.html?debug=1',url).href});
  await waitForGame('?debug=1');
  await until("document.querySelector('#debug-form select')?.options.length===30");
  assert.ok(await evaluate("location.pathname.endsWith('/index.html')&&location.search==='?debug=1'"));
  for(const kind of ['boss','axle','observer','priestess','lord']){
    await tap('[data-intro='+kind+']');
    if(kind!=='lord')await until(speechReady);
    await advance(30);
    assert.ok(await introOpen());
    const surface=kind==='lord'?'#arrival':'#field-replay #guardian-speech';
    assert.equal(await evaluate("document.querySelector('"+surface+"').dataset.kind"),kind);
    assert.match(await value(kind==='lord'?'arrival-line':'guardian-line'),/^「.+」$/);
    if(kind==='observer')assert.equal(await value('guardian-line'),'「星ハ　何処ニ在ル」');
    await advance(380);assert.equal(await introOpen(),false);
  }
  await tap('[data-echo]');await until(speechReady);await advance(35);
  assert.match(await value('guardian-line'),/先ほどより増えたな/);
  await tap('#guardian-speech button');
  assert.ok(await evaluate("!document.querySelector('[data-scene=last]')"));
  await tap('[data-scene=ending]');await advance(40);
  assert.equal(await value('dialog-heading'),'演出テスト');
  await snap('trial-ending');
  await action('end-film');
  assert.ok(await evaluate("!!document.querySelector('#debug-form')"));
  assert.deepEqual(await record(),snapshot);
  await watchEffects();
  if(!interfaceOnly){
    const stats=await evaluate(`(async()=>{
      const {clipURL}=await import('./combat-sound.mjs');
      const names=Array.from(document.querySelector('[name=clip]').options,o=>o.value);
      const ctx=new OfflineAudioContext(1,1,44100);
      return Promise.all(names.map(async name=>{
        const response=await fetch(clipURL(name));
        const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
        return [name,buffer.duration,buffer.getChannelData(0).some(v=>Math.abs(v)>.02)];
      }));
    })()`);
    assert.equal(new Set(stats.map(([name])=>name)).size,66);
    assert.ok(stats.some(([name,seconds])=>name==='arrival'&&Math.abs(seconds-2.4)<.1));
    assert.ok(stats.every(([,seconds,audible])=>seconds>.16&&seconds<10&&audible));
    await click('debug-listen');await until("playedEffects.includes('hit')");
  }
  assert.equal(await evaluate("document.querySelectorAll('#debug-form [name=ally]').length"),8);
  const chooseRoom=position=>evaluate(`(()=>{const room=document.querySelector('#debug-form [name=position]');
    room.value='${position}';room.dispatchEvent(new Event('change'));})()`);
  const startTest=()=>afterEntry(evaluate("document.querySelector('#debug-form').requestSubmit()"));
  await chooseRoom(22);
  await evaluate(`(()=>{const f=document.querySelector('#debug-form');f.elements.role.value='archer';
    f.querySelector('[value=ward][name=ally]').checked=true;f.elements.secondHalf.checked=true;f.elements.showFloor.checked=true;})()`);
  await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await snap('debug-setup-mobile');await startTest();await advance(1);
  assert.ok((await value('room-name')).includes('祭壇'));
  assert.equal(await value('skill-name'),'流星三連');assert.equal(await value('allies'),'1 / 1人');
  assert.equal(await evaluate("document.querySelector('#boss .meter i').style.transform"),'scaleX(0.5)');
  assert.doesNotMatch(await value('signal'),/番人の攻撃が変わった/);
  if(!interfaceOnly)await until("playedEffects.includes('phase-tide')");
  const boundaryDraws=()=>evaluate("window.floorStrokes");
  await evaluate(`window.floorStrokes=0;const stroke=CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke=function(...args){
      if(this.canvas.id==='arena'&&this.strokeStyle==='#8affd2')floorStrokes++;
      return stroke.apply(this,args);
    }`);
  await advance(40);assert.ok(await boundaryDraws()>0);await snap('debug-guardian-mobile');
  await click('debug-floor');const off=await boundaryDraws();await advance(8);assert.equal(await boundaryDraws(),off);
  await afterEntry(click('debug-retry'));assert.equal(await value('room-name'),'満ち潮の祭壇');
  await click('debug-settings');await chooseRoom(7);
  assert.ok(await evaluate("document.querySelector('#debug-form [name=secondHalf]').disabled"));
  await startTest();await advance(2);assert.equal(await value('room-name'),'炉端の鐘');
  assert.ok(await evaluate("!document.querySelector('dialog[open]')"));
  await click('debug-settings');await chooseRoom(4);await startTest();
  for(let i=0;i<22&&!(await evaluate("document.querySelector('#company-dialog').open"));i++)await advance(120);
  assert.equal(await value('dialog-heading'),'戦闘終了');
  await afterEntry(action('debug-retry'));await click('pause');await action('debug-settings');
  assert.equal(await evaluate("document.querySelectorAll('#debug-form [name=gear], #debug-form [data-stat]').length"),92);
  await evaluate(`(()=>{
    for(const id of ['haste','hasteR','hasteSR','barrier']){
      const input=document.querySelector('[data-stat='+id+']');
      input.value='1';input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    for(const id of ['sacrifice','vessel'])document.querySelector('[name=gear][value='+id+']').checked=true;
  })()`);
  assert.match(await evaluate("document.querySelector('[data-series=haste] output').textContent"),/＋50%.*3枚/);
  await evaluate(`(()=>{
    const input=document.querySelector('[data-stat=hasteR]');
    input.value='4';input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  assert.match(await evaluate("document.querySelector('[data-series=haste] output').textContent"),/＋95%.*6枚/);
  await startTest();await advance(3);
  assert.ok(await evaluate("!!document.querySelector('#hp .life-bar')&&!document.querySelector('#shield').hidden"));
  await click('sacrifice');
  await evaluate("document.querySelector('[data-sacrifice]').click()");await advance(6);
  assert.equal(await value('allies'),'0 / 1人');
  assert.ok(await evaluate("document.querySelector('#lantern-status').hidden"));
  await click('debug-settings');
  await evaluate("document.querySelector('#debug-form a').click()");
  await waitForGame('');await until(isReady);
  assert.deepEqual(await record(),snapshot);assert.equal(await evaluate("document.querySelector('#debug-tools').hidden"),true);
  await rpc('Emulation.setDeviceMetricsOverride',desktop);
  await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  for(const position of [1,16]){
    const sky=position===16;
    const run=expedition(35,'archer',5,position);
    run.relics={heart:sky?2:1};run.hp=lifeStats(run).hp;
    run.company=['ward','chime'].map(role=>({...recordLife({...run,role,relics:{heart:1}}),training:sky?4:0}));
    await setSave(run,watchEffects);
    await until("document.querySelector('#arena').width>100");
    if(!interfaceOnly){
      const names=sky?['memory-aim','memory-ray','observer-ray']:['star-room','bird-in','bird-out','star-pick'];
      await until(`${JSON.stringify(names)}.every(n=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/'+n+'.wav')))`);
      // Resource timing ends at download. Wait for Web Audio decoding before
      // advancing 92 ticks at once, past the bird's 180 ms playback window.
      await until(`${JSON.stringify(names)}.every(n=>window.effectBuffers?.has(n))`);
      if(!sky)await until("playedEffects.includes('star-room')");
    }
    await advance(92);
    if(sky){
      assert.equal(await value('boss-name'),'天球儀の観測者');
      if(!interfaceOnly){
        await until("audioStarts.some(s=>Math.abs(s.duration-105.76)<.2&&s.end>105)");
        assert.ok(await evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/score-observer.mp3'))"));
      }
    }else assert.ok(await evaluate("!!document.querySelector('.star-chamber')"));
    await snap(sky?'field-observer':'field-stars');
    if(!interfaceOnly&&sky){
      await advance(110);
      assert.ok(await evaluate("['memory-aim','memory-ray','observer-ray'].every(n=>playedEffects.includes(n))"));
    }
    if(!sky){
      await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',bubbles:true}))");
      for(let i=0;i<30&&!(await evaluate("document.querySelector('#company-dialog').open"));i++)await advance(50);
      assert.equal((await stored()).phase,'reward');
      if(!interfaceOnly)assert.ok(await evaluate("['bird-in','bird-out'].every(n=>playedEffects.includes(n))"));
      await chooseItem();
      assert.equal(await value('dialog-heading'),'星の遺物をひとつ');
      await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await snap('star-offer-mobile');
      await chooseItem();
      assert.equal((await stored()).position,2);
      if(!interfaceOnly)await until("playedEffects.includes('star-pick')");
      await rpc('Emulation.setDeviceMetricsOverride',desktop);
    }
    const checkpoint=await stored();
    await click('pause');await action('sounds');await action('back');
    assert.equal(await value('dialog-heading'),'一時停止');await leavePause();
    assert.deepEqual(await stored(),checkpoint);
  }
  // Start each fight through the saved expedition. Check the actual music
  // source (not just the download), plus the first full attack cycle.
  if(!interfaceOnly)for(const [position,title,file,duration,atlas] of [
    [4,'零時の番鐘','afterbell-boss',89.6],
    [10,'大歯車の番人','score-warden',98.4,'forge'],
    [16,'天球儀の観測者','score-observer',105.76,'sky'],
    [22,'満ち潮の巫女','score-priestess',104.8,'tide']
  ]){
    const run=expedition(35,'blade',5,position);
    run.relics.heart=30;run.hp=lifeStats(run).hp;
    await setSave(run,async()=>{
      await watchEffects();
      await evaluate(`(()=>{
        window.specialFrames=0;
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
          if(this.canvas.id==='arena'&&image.src?.endsWith('/impact-${atlas}.png'))specialFrames++;
          return draw.call(this,image,...args);
        };
      })()`);
    });
    await until(`audioStarts.some(a=>Math.abs(a.duration-${duration})<.1&&a.end>85)`,20000);
    assert.ok(await evaluate(`performance.getEntriesByType('resource').some(r=>r.name.endsWith('/${file}.mp3'))`));
    await advance(4);
    assert.equal(await value('boss-name'),title);
    assert.ok(await evaluate("!document.querySelector('#boss-phase')"));
    if(!atlas)continue;
    await until(`performance.getEntriesByType('resource').some(r=>r.name.endsWith('/impact-${atlas}.png'))`);
    const effect={forge:'gear-drop',sky:'observer-ray',tide:'tide-surge'}[atlas];
    await until(`performance.getEntriesByType('resource').some(r=>r.name.endsWith('/${effect}.wav'))`);
    if(position===22)await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    if(position===16){
      await advance(300);
      assert.equal(await evaluate('specialFrames'),0,atlas+' should not open with a finisher');
    }
    await advance(position===22?90:position===10?76:50);await snap('guardian-'+atlas+'-tell');
    await advance(position===22?128:39);await snap('guardian-'+atlas+'-cast');
    if(position===16){await advance(80);await snap('guardian-sky-orbits');}
    assert.ok(await evaluate('specialFrames>0'),atlas);
    assert.ok(await evaluate(`playedEffects.includes('${effect}')`),effect);
    if(position===22){
      // Yield between frames so async sound scheduling sees the same clock as gameplay.
      for(let step=0;step<25;step++)await advance(5);
      await until("playedEffects.includes('tell-clock')&&audioStarts.some(a=>Math.abs(a.duration-1.4)<.001)");
      await snap('guardian-clock-mobile');
      await advance(75);await snap('guardian-locked-mobile');
      await click('pause');await advance(300);
      assert.equal(await value('dialog-heading'),'一時停止');
      await action('back');await click('touch-dash');await advance(3);
      assert.doesNotMatch(await value('dash-time'),/秒/);
      await advance(225);await click('touch-dash');await advance(4);
      assert.match(await value('dash-time'),/秒/);
      assert.equal(await evaluate("playedEffects.filter(n=>n==='tell-clock').length"),1);
      await click('pause');await leavePause();
      assert.equal((await stored()).position,22);
      await rpc('Emulation.setDeviceMetricsOverride',desktop);
    }
  }
  console.log('PASS inheritance: primary route, journal, titles, guide, hearts, cooldowns, resume, restart cancellation, animation, touch, unlocks, inheritance, party profiles, ending and debug shortcut.');
};
