// ParticleFX Studio · AFTERBELL • 番人の登場 ─ 鐘の光輪
// 374262bc-7c97-4142-a09a-d1ef9583a6a1 · 512 px · 2.4 s
// Compact projection of the six emitter layers. Curves are [life fraction, value].
export const seed=7261;
export const layers=[
  {id:"toll",sprite:"ring",bursts:[[0.13,1]],radius:0,inner:0,direction:"angle",
    life:[0.82,0.82],speed:[0,0],size:[450,450],aspect:1,spin:[0,0],rotation:[0,0],
    colors:["#ffb34d","#fff1ad"],alpha:0.36,
    scale:[[0,0.1],[0.22,0.58],[0.55,0.88],[1,1]],fade:[[0,0],[0.1,0.8],[0.58,0.38],[1,0]]},
  {id:"answer",sprite:"ring",bursts:[[0.3,1]],radius:0,inner:0,direction:"angle",
    life:[0.96,0.96],speed:[0,0],size:[396,396],aspect:1,spin:[0,0],rotation:[0,0],
    colors:["#ffb34d","#fff1ad"],alpha:0.24,
    scale:[[0,0.11],[0.22,0.5],[0.55,0.84],[1,1]],fade:[[0,0],[0.1,0.85],[0.5,0.38],[1,0]]},
  {id:"hands",sprite:"line",bursts:[[0.21,51]],radius:64,inner:1,direction:"outward",
    life:[0.39,0.86],speed:[80,202],size:[1.4,3.6],aspect:11,spin:[0,0],rotation:[0,0],
    colors:["#ffb34d","#fff1ad"],alpha:0.9,
    scale:[[0,0.08],[0.18,1],[1,0]],fade:[[0,0],[0.1,1],[0.55,0.82],[1,0]]},
  {id:"cinders",sprite:"glow",bursts:[[0.16,84]],radius:140,inner:0.55,direction:"outward",
    life:[0.8,2.05],speed:[13,52],size:[4,12],aspect:1,spin:[0,0],rotation:[0,0],
    colors:["#ffb34d","#fff1ad"],alpha:0.95,
    scale:[[0,0.1],[0.27,1],[0.78,0.64],[1,0.03]],fade:[[0,0],[0.18,0.99],[0.62,0.74],[1,0]]},
  {id:"fragments",sprite:"diamond",bursts:[[0.42,19]],radius:121,inner:1,direction:"tangent",
    life:[0.79,1.94],speed:[28,91],size:[3.8,9.6],aspect:0.46,spin:[-135,135],rotation:[0,180],
    colors:["#ffb34d","#fff1ad"],alpha:0.85,
    scale:[[0,0.1],[0.2,1],[0.7,0.68],[1,0]],fade:[[0,0],[0.14,1],[0.7,0.84],[1,0]]},
  {id:"sidelights",sprite:"glow",bursts:[[0.65,8],[1.07,7],[1.4,5]],radius:173,inner:0.44,direction:"outward",
    life:[0.43,0.79],speed:[8,27],size:[9,23],aspect:1,spin:[0,0],rotation:[0,0],
    colors:["#fff5be","#ffd77d"],alpha:1,
    scale:[[0,0.1],[0.2,1],[0.7,0.68],[1,0]],fade:[[0,0],[0.14,1],[0.7,0.84],[1,0]]}
];
