// Keep the four-column atlas in illustration order, independent of the loot table.
// Each set of N, R and SR cards uses its shared key.
export const relicArt=`
edge heart reach glide
split fang brake coil
spring haste wide stride
normal crit critPower restHeal
drain stun combo execute
opener breach iframe barrier
reprisal counter openingEcho echoReach
resolve vanguard crossfire slow
rift theft doubleDash memory
swift armor echoCrit back
command hunt relay sync
last pulse timer field
lightning freeze sand sacrifice
survive sturdy shareHeal oath
formation decay bomb engine
vessel glassTower bank reverse
blood embrace ruthless bounty
comet giant double regicide
chorus alone mirror archive
`.trim().split(/\s+/);

// Six retired items are still displayed in pre-update expeditions.
// They use their original cells in the 8 × 4 PixelLab sheet.
const retired={tempo:1,spine:9,ribbon:10,arc:11,heel:12,crystal:30};

export function relicIcon(id,tier){
  const slot=relicArt.indexOf(id);
  const modern=slot!==-1,cols=modern?4:8;
  if(!modern&&!Object.hasOwn(retired,id))throw Error('Missing relic art for '+id);
  const index=modern?slot:retired[id];
  const aura=tier==='R'||tier==='SR'?' data-aura="'+tier+'"':'';
  return '<i aria-hidden="true" class="relic-sprite"'+aura+(modern?' data-relic="'+id+'"':'')+
    ' style="--col:'+index%cols+';--row:'+Math.floor(index/cols)+'"></i>';
}
