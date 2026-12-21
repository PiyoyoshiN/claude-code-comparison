// The order of the 32 cells in assets/relics.png is independent of loot order.
const cells='edge tempo reach heart split spark siphon glide fang spine ribbon arc heel spring brake coil axle dial shade twin hush trail frost veil silver thread clapper cup choir knell pearl glass'.split(' ');

export function relicIcon(id){
  const i=cells.indexOf(id);
  return `<i aria-hidden="true" class="relic-sprite" style="--col:${i%8};--row:${Math.floor(i/8)}"></i>`;
}
