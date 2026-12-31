// The reunion line has priority over incidental combat notices.
export function canReplaceSignal(currentKind,until,now,nextKind){
  return currentKind!=='reunion'||now>=until||nextKind==='reunion';
}
