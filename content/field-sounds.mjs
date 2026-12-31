// One-shot recordings. Gains follow the loudest 60 ms, then the role of
// each sound in a crowded fight. Only non-timing-critical cues may wait.
export const soundGroups=['星降りの間','天球儀の眼','星の遺物','攻防'];
export const fieldClips={
  'star-room':{label:'星降りの間に入る',group:0,gain:.23,gap:950,wait:650},
  'bird-in':{label:'金鈴鳥の出現',group:0,gain:.17,gap:700,wait:180},
  'bird-out':{label:'金鈴鳥の撃破',group:0,gain:.35,gap:550,alert:true,wait:220},
  'star-pick':{label:'星の遺物を装備',group:0,gain:.31,gap:450,wait:650},
  'memory-aim':{label:'残影の予告',group:1,gain:.165,gap:210,alert:true},
  'memory-ray':{label:'残影の光線',group:1,gain:.17,gap:95,alert:true},
  'memory-fall':{label:'残影の消滅',group:1,gain:.24,gap:125},
  'observer-ray':{label:'観測者の光線',group:1,gain:.28,gap:350,alert:true},
  'heart-rewind':{label:'巻き戻る心臓',group:2,gear:'rewind',gain:.34,gap:440,alert:true},
  'wall-slam':{label:'鳴動の槌',group:2,gear:'wall',gain:.24,gap:175},
  'seal-echo':{label:'星の焼印',group:2,gear:'seal',gain:.26,gap:265},
  tenfold:{label:'十刻の記憶',group:2,gear:'archive',gain:.3,gap:390},
  critical:{label:'会心の一撃',group:3,gain:.22,gap:115},
  whiff:{label:'空振り',group:3,gear:'gambit',gain:.16,gap:160},
  'last-heart':{label:'食いしばり',group:3,gear:'survive',gain:.34,gap:550,alert:true},
  'gear-drop':{label:'大歯車の落下',group:'guardian',tower:'forge',gain:.33,gap:300,alert:true},
  'tide-surge':{label:'満ち潮の波',group:'guardian',tower:'tide',gain:.46,gap:450,alert:true},
  'tell-clock':{label:'満ち潮の巫女・静止',group:'guardian',tower:'tide',gain:.73,gap:1000,alert:true},
  'ice-lock':{label:'入室時の時間停止',group:3,gain:.23,gap:850,wait:450}
};
// Previously recorded skills, enemy warnings and progression cues live
// outside the short combat clips. The debug sound check reuses their buffers.
export const companyClips={
  smith:'mp3',archer:'mp3',tide:'mp3',conductor:'mp3',
  'tell-tower':'mp3','tell-forge':'mp3','tell-sky':'mp3','tell-tide':'mp3',
  arrival:'mp3',answer:'mp3',footsteps:'mp3',pause:'wav',title:'wav',complete:'wav',unlock:'wav'
};
export function visitSounds(battle){
  const {room,encounter,perks}=battle;
  if(battle.lord||room.rest)return [];
  const names=['critical'];
  if(encounter.stars)names.push('star-room','star-pick');
  if(encounter.bird)names.push('bird-in','bird-out');
  if(perks.freezeTicks)names.push('ice-lock');
  for(const [name,clip] of Object.entries(fieldClips)){
    const here=room.guardian&&(clip.tower===room.tower||clip.group===1&&room.tower==='sky');
    if(here||clip.gear&&perks.team[clip.gear])names.push(name);
  }
  return names;
}
