import {clamp,W,H} from './math.mjs';

export const defaultFloor={left:17,right:W-17,top:32,bottom:H-13};
export const PLAYER_RADIUS=5;

// Coordinates are the ground contact line in the 448 × 252 world, clockwise.
const rectangle=(image,left,top,right,bottom)=>({image,left,top,right,bottom});
const fields={
  tower:rectangle('arena',21,55,427,231),
  forge:rectangle('forge',26,62,420,225),
  sky:rectangle('sky',20,52,427,229),
  tide:rectangle('tide',23,65,424,227),
  heart:rectangle('heart',22,58,426,227)
};
const guardians={
  tower:{image:'01_bell',entry:[224,216],boss:[224,123],outline:[
    [66,97],[382,97],[425,133],[430,195],[390,240],[57,240],[18,195],[23,133]]},
  forge:{image:'02_forge',entry:[259,215],boss:[211,126],outline:[
    [70,101],[388,101],[388,89],[448,89],[448,252],[47,252],[47,224],
    [26,224],[29,167],[49,152],[51,115]]},
  sky:{image:'03_observatory',entry:[224,213],boss:[224,125],outline:[
    [80,101],[368,101],[438,138],[429,156],[410,179],[385,200],[350,220],
    [315,232],[282,239],[249,243],[224,244],[200,243],[166,239],[132,232],
    [97,220],[63,200],[38,179],[19,156],[10,138]]},
  tide:{image:'04_tide',entry:[224,210],boss:[224,84],outline:[
    [117,57],[158,52],[192,55],[260,55],[313,52],[341,59],[331,68],[339,73],
    [363,78],[378,89],[371,107],[378,116],[397,124],[407,135],[405,150],
    [393,160],[401,169],[424,180],[431,197],[422,205],[381,216],[367,228],
    [299,252],[147,252],[90,235],[70,224],[55,217],[22,206],[17,196],
    [24,183],[47,171],[60,159],[55,148],[46,137],[45,128],[61,119],
    [80,109],[88,99],[75,87],[84,80],[112,72],[122,65]]}
};

export function arenaFor(room){
  if(room.rest)return null;
  return (room.guardian?guardians:fields)[room.tower]??null;
}

// Offset the boundary by the actor's footprint. Doors, border stones and the
// floor are drawn in the same coordinates regardless of the camera crop.
const outlines=new WeakMap();
function insetOutline(arena,radius){
  let cache=outlines.get(arena);
  if(!cache){cache=new Map();outlines.set(arena,cache);}
  if(cache.has(radius))return cache.get(radius);
  const edges=arena.outline.map(([x,y],i)=>{
    const [nx,ny]=arena.outline[(i+1)%arena.outline.length],len=Math.hypot(nx-x,ny-y);
    const dx=(nx-x)/len,dy=(ny-y)/len;
    return {x:x-radius*dy,y:y+radius*dx,dx,dy};
  });
  let ring;
  // At a narrow bend a large footprint can consume an entire short edge.
  // Drop that edge and intersect its neighbors to keep one continuous rim.
  for(;;){
    ring=edges.map((b,i)=>{
      const a=edges[(i+edges.length-1)%edges.length];
      const cross=a.dx*b.dy-a.dy*b.dx;
      if(Math.abs(cross)<1e-9)return [b.x,b.y];
      const t=((b.x-a.x)*b.dy-(b.y-a.y)*b.dx)/cross;
      return [a.x+t*a.dx,a.y+t*a.dy];
    });
    const collapsed=edges.findIndex(({dx,dy},i)=>{
      const [x,y]=ring[i],[nx,ny]=ring[(i+1)%ring.length];
      return (nx-x)*dx+(ny-y)*dy<=1e-8;
    });
    if(collapsed<0||edges.length<=3)break;
    edges.splice(collapsed,1);
  }
  cache.set(radius,ring);
  return ring;
}

export function floorOutline(arena,radius){
  if(arena?.outline)return insetOutline(arena,radius);
  const {left,right,top,bottom}=arena??defaultFloor;
  return [[left+radius,top+radius],[right-radius,top+radius],
    [right-radius,bottom-radius],[left+radius,bottom-radius]];
}

// Returns the nearest valid center, so a diagonal move slides along the wall.
export function floorPoint(arena,x,y,radius=0){
  if(!arena)return {x,y};
  if(!arena.outline)return {x:clamp(x,arena.left+radius,arena.right-radius),
    y:clamp(y,arena.top+radius,arena.bottom-radius)};
  const ring=insetOutline(arena,radius);
  let inside=false,best=Infinity,nearestX=x,nearestY=y;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[j],[bx,by]=ring[i],dx=bx-ax,dy=by-ay;
    if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)inside=!inside;
    const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    const px=ax+t*dx,py=ay+t*dy,d=(px-x)**2+(py-y)**2;
    if(d<best){best=d;nearestX=px;nearestY=py;}
  }
  return inside||best<1e-12?{x,y}:{x:nearestX,y:nearestY};
}
