// Grounded scenery. All variants share the existing circular collision footprint;
// their silhouettes and decoration do not change movement or attack rules.
const palettes={
  tower:['#27373a','#52615b','#c29959','#ffe0a0'],
  forge:['#302c2a','#6c5140','#d58b46','#ffd17b'],
  sky:['#282c49','#56567e','#a294db','#d9e4ff'],
  tide:['#203b40','#397176','#6bbcb7','#b5f4de'],
  heart:['#362c3c','#69465a','#c8899e','#ffceca']
};
const TAU=Math.PI*2;
function polygon(c,points,ink){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();c.fillStyle=ink;c.fill();
}
function stroke(c,points,ink,w=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=ink;c.lineWidth=w;c.stroke();
}
function ellipse(c,x,y,rx,ry,ink,fill=false,w=1){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(fill){c.fillStyle=ink;c.fill();}else{c.strokeStyle=ink;c.lineWidth=w;c.stroke();}
}
function jewel(c,x,y,r,ink){
  polygon(c,[[x,y-r],[x+r*.7,y],[x,y+r],[x-r*.7,y]],ink);
}
function dial(c,x,y,r,mid,trim,light,angle=0){
  ellipse(c,x,y,r+1,r+1,trim,true);ellipse(c,x,y,r-1,r-1,mid,true);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    stroke(c,[[x+Math.cos(a)*(r-2),y+Math.sin(a)*(r-2)],[x+Math.cos(a)*(r-3.5),y+Math.sin(a)*(r-3.5)]],light);
  }
  stroke(c,[[x-2,y+2],[x,y],[x+Math.cos(angle)*(r-2),y+Math.sin(angle)*(r-2)]],light);
}
function stand(c,dark,mid,trim){
  polygon(c,[[-8,-4],[-6,-7],[6,-7],[8,-4],[8,0],[4,2],[-6,1]],dark);
  stroke(c,[[-7,-4],[0,-2],[7,-4]],trim);
  polygon(c,[[-5,-7],[5,-7],[4,-3],[-4,-3]],mid);
}
function bell(c,d,m,a,l){
  polygon(c,[[-7,-9],[-5,-16],[-3,-19],[3,-19],[6,-15],[7,-9]],m);
  polygon(c,[[-7,-10],[-4,-16],[-2,-18],[-3,-10]],a);
  stroke(c,[[-8,-9],[0,-7],[8,-9]],a,2);ellipse(c,0,-6,2,2,l,true);
}
function glass(c,d,m,a,l){
  stroke(c,[[-6,-22],[6,-22]],a,2);stroke(c,[[-6,-8],[6,-8]],a,2);
  polygon(c,[[-5,-21],[5,-21],[3,-17],[0,-15],[4,-11],[5,-9],[-5,-9],[-3,-12],[0,-15],[-4,-18]],m);
  stroke(c,[[-3,-19],[0,-16],[0,-14],[3,-11]],l);
}
function rings(c,d,m,a,l){
  ellipse(c,0,-16,10,5,a);ellipse(c,0,-16,5,10,m,false,2);
  c.save();c.translate(0,-16);c.rotate(-.65);ellipse(c,0,0,10,3,a);c.restore();
  jewel(c,0,-16,3,l);
}
function gear(c,x,y,r,a,m){
  for(let i=0;i<8;i++){
    const t=i*TAU/8;stroke(c,[[x+Math.cos(t)*(r-1),y+Math.sin(t)*(r-1)],[x+Math.cos(t)*(r+2),y+Math.sin(t)*(r+2)]],a,2);
  }
  ellipse(c,x,y,r,r,a,true);ellipse(c,x,y,r-2,r-2,m,true);
  ellipse(c,x,y,2,2,a,true);
}
export function drawMapProp(c,o,t,region,accent){
  const [d,m,a,l]=palettes[region]||palettes.tower;
  c.save();c.translate(Math.round(o.x),Math.round(o.y));
  ellipse(c,2,2,o.r+4,4,'#050b0c94',true);
  stand(c,d,m,a);
  const k=o.kind%3;
  if(region==='tower'){
    if(k===0){stroke(c,[[-7,-6],[-7,-24],[7,-24],[7,-6]],m,2);bell(c,d,m,a,l);}
    if(k===1){dial(c,0,-16,8,m,a,l,-1.1);stroke(c,[[0,-7],[0,-5]],a,2);}
    if(k===2){stroke(c,[[-6,-23],[6,-23],[6,-7]],a,2);stroke(c,[[0,-22],[0,-12]],m,2);jewel(c,0,-11,4,l);}
  }else if(region==='forge'){
    if(k===0){polygon(c,[[-7,-7],[-7,-19],[-4,-23],[6,-23],[8,-19],[7,-7]],m);
      polygon(c,[[-4,-9],[-4,-17],[0,-20],[4,-17],[4,-9]],d);
      stroke(c,[[-2,-11],[0,-16],[2,-11]],l,2);}
    if(k===1){gear(c,0,-16,7,a,m);stroke(c,[[-4,-8],[4,-8]],a,2);}
    if(k===2){polygon(c,[[-6,-7],[-6,-20],[1,-24],[7,-20],[7,-8]],m);
      for(let y=-19;y<=-10;y+=3)stroke(c,[[-4,y],[5,y-2]],a,1.5);}
  }else if(region==='sky'){
    if(k===0){rings(c,d,m,a,l);stroke(c,[[0,-8],[0,-5]],a,2);}
    if(k===1){polygon(c,[[-8,-18],[3,-24],[8,-19],[-3,-12]],m);
      stroke(c,[[-7,-17],[3,-23],[8,-19]],a,2);stroke(c,[[0,-15],[-3,-7],[4,-7],[0,-15]],a,1.5);}
    if(k===2){polygon(c,[[-6,-7],[-4,-19],[4,-19],[6,-7]],m);
      ellipse(c,0,-20,8,3,a);jewel(c,0,-22,4,l);
      stroke(c,[[-3,-15],[2,-12],[-1,-9]],l);}
  }else if(region==='tide'){
    if(k===0){glass(c,d,m,a,l);stroke(c,[[-3,-12],[3,-12]],l,2);}
    if(k===1){polygon(c,[[-8,-12],[-5,-20],[0,-24],[5,-20],[8,-12],[3,-8],[-3,-8]],m);
      for(const x of [-5,0,5])stroke(c,[[0,-9],[x,-18],[0,-22]],a);}
    if(k===2){stroke(c,[[0,-7],[0,-23]],a,2);ellipse(c,0,-16,7,4,m,true);
      stroke(c,[[-7,-16],[7,-16]],l);jewel(c,0,-24,3,l);}
  }else if(region==='heart'){
    if(k===0){glass(c,d,m,a,l);}
    if(k===1){dial(c,0,-16,8,m,a,l,.7);stroke(c,[[-5,-22],[-2,-17],[-4,-14]],d,2);}
    if(k===2){polygon(c,[[-7,-8],[-5,-19],[0,-24],[6,-19],[7,-8]],m);
      stroke(c,[[-7,-17],[-3,-14],[2,-18],[7,-15]],a,2);jewel(c,0,-21,3,l);}
  }
  c.restore();
}
