const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

module.exports=async({rpc,evaluate,until,url,click})=>{
  const interfaceOnly=process.argv.includes('--interface-only');
  function harness(){
    let time=100,queue=[];
    Object.defineProperty(performance,'now',{value:()=>time});
    window.requestAnimationFrame=fn=>{queue.push(fn);return queue.length;};
    window.advance=(n,dt=20.001)=>{for(let t=0;t<n;t++){time+=dt;const callbacks=queue;queue=[];for(const fn of callbacks)fn(time);}};
    window.audioStarts=[];window.audioStops=[];
    const make=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function(){const node=make.call(this),start=node.start,stop=node.stop;
      node.stop=function(){if(this.loop)window.audioStops.push({duration:this.buffer?.duration,end:this.loopEnd});return stop.apply(this,arguments);};
      node.start=function(when,offset){const d=this.buffer,v=d.getChannelData(0),a=Math.round(this.loopStart*d.sampleRate),z=Math.round(this.loopEnd*d.sampleRate);
        window.audioStarts.push({offset,duration:d.duration,start:this.loopStart,end:this.loopEnd,stitched:Math.abs(v[z-1]-v[a-1])<.00001});return start.apply(this,arguments);};return node;};
  }
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:'('+harness.toString()+')()'});
  const advance=n=>evaluate('advance('+n+')');
  const action=v=>evaluate('document.querySelector(\'[data-action="'+v+'"]\').click()');
  const value=id=>evaluate('document.getElementById('+JSON.stringify(id)+').textContent');
  const snap=async(name)=>{if(!process.env.AFTERBELL_SCREENSHOTS)return;const artifact=await rpc('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(process.env.AFTERBELL_SCREENSHOTS,name+'.png'),Buffer.from(artifact.data,'base64'));};
  await require('./company-browser.cjs')({rpc,evaluate,until,url,click,advance,action,value,snap,interfaceOnly});
  await require('./camera-browser.cjs')({rpc,evaluate,until,url,click,advance,action,value,snap});
  if(!interfaceOnly){
    const tracks=await evaluate(`(async()=>{
      const {BelfryAudio,prepareLoop}=await import('./audio.mjs');
      const tracks=new BelfryAudio().tracks;
      const decoder=new OfflineAudioContext(1,500,16000),results=[];
      for(const [cue,track] of Object.entries(tracks)){
        const path=track.path.split('/').at(-1).slice(0,-4);
        const response=await fetch(track.path);if(!response.ok)throw Error(path+' '+response.status);
        const decoded=await decoder.decodeAudioData(await response.arrayBuffer()),samples=decoded.getChannelData(0);
        let peak=0;for(let n=0;n<samples.length;n+=101)peak=Math.max(peak,Math.abs(samples[n]));
        const {loopStart,loopEnd}=prepareLoop(decoded,track);
        const a=Math.round(loopStart*decoded.sampleRate),z=Math.round(loopEnd*decoded.sampleRate);
        if(!(z>a&&z<=decoded.length))throw Error('Invalid loop '+cue);
        if(cue!=='credits'){
          if(!a)throw Error('No seam '+cue);
          for(let c=0;c<decoded.numberOfChannels;c++){
            const x=decoded.getChannelData(c);
            if(Math.abs(x[z-1]-x[a-1])>.00001)throw Error('Click at '+cue);
            // Scan the actual join for a quarter second of near silence.
            for(let start=z-24000;start<z;start+=800){
              let energy=0;
              for(let i=start;i<start+4000;i++){
                const v=x[i<z?i:a+i-z];energy+=v*v;
              }
              if(!(energy/4000>1e-5))throw Error('Silent join '+cue+' at '+start);
            }
          }
        }
        results.push([path,Math.round(decoded.duration),peak]);
      }
      return results;
    })()`);
    assert.equal(tracks.length,14);assert.ok(tracks.every(t=>t[1]>45&&t[2]>.01));console.log('Decoded original MP3 recordings:',tracks.map(t=>t[0]+' '+t[1]+'s').join(', '));
  }
};
