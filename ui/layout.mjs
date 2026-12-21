export const clock=t=>{const s=Math.floor(t/50);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
