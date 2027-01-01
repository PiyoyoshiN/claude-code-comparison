import {HZ} from '../content/math.mjs';

// A gesture belongs to one physical press. Count only live combat ticks, so
// pausing or losing focus cannot finish a long press in the background.
const threshold=Math.round(.6*HZ);
export function attackToggle(button){
  let source=null,ticks=0,enabled=false;
  function set(value){
    enabled=value;
    button.setAttribute('aria-pressed',String(value));
  }
  function reset(){
    source=null;ticks=0;set(false);
  }
  reset();
  return {
    reset,
    press(id){
      if(source!==null)return;
      source=id;ticks=0;
    },
    release(id){
      if(id===source)source=null;
    },
    tick(){
      if(source===null)return enabled;
      if(ticks<threshold&&++ticks===threshold)set(!enabled);
      // A second hold stops the attack immediately, even before release.
      return enabled||ticks<threshold;
    }
  };
}
