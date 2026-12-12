import {plates} from './plates.mjs';
import {hold,axes} from './hold.mjs';
import {reflect} from './reflect.mjs';
import {water,sync} from './water.mjs';
import {chimes,rest} from './chimes.mjs';
import {finale} from './chorus.mjs';
import {crosscut} from './crosscut.mjs';
export {updateEcho} from './chorus.mjs';
export const systems={plates,hold,axes,reflect,water,sync,bell:chimes,rest,finale};
export function roomSystems(room){
  const devices=(room.mechanics||[]).map(name=>systems[name]);
  if(room.returnOnDeath)devices.push(crosscut);
  return devices;
}
export function shielded(b,e){
  if(!e.major)return false;
  if(b.final)return b.final.form===0?!b.chimes.done:b.final.form===1?!b.final.trapped:true;
  return !b.systems.every(s=>s.isCleared(b));
}
