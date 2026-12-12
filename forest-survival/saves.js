const legacyKey='forestSurvivalV1';
const prefix='forestSurvivalV4';
export const modes={survival:'生存模式',explore:'探索模式'};
export const talents={swim:'🌊 游泳',rock:'⛰ 攀岩',run:'⚡ 快速奔跑',tree:'🌲 爬树'};
export const allTalents=Object.keys(talents);
export const gameClock=state=>Math.round((state?.clock??0)*1000);

function read(storage,key){
  try{return JSON.parse(storage.getItem(key));}
  catch{return null;}
}
function key(mode,slot){
  if(!Object.hasOwn(modes,mode)||!Number.isInteger(slot)||slot<0||slot>2)throw new RangeError('Invalid saved game slot');
  return `${prefix}:${mode}:${slot}`;
}
export function loadSlot(storage,mode,slot){
  const data=read(storage,key(mode,slot));
  return data?.mode===mode&&data.version===4?data:null;
}
export function slotInfo(storage,mode,slot){
  return loadSlot(storage,mode,slot)??(mode==='survival'&&slot===0?read(storage,legacyKey):null);
}
export function saveSlot(storage,mode,slot,state){
  if(state.mode!==mode)throw new Error('Save mode mismatch');
  storage.setItem(key(mode,slot),JSON.stringify({...state,version:4}));
}
export function upgradeSave(snapshot){
  const s=structuredClone(snapshot);
  if(s.version===4)return s;
  s.mode='survival';
  s.talents=['tree','run'];
  s.clock=0;
  // V3 timestamps used wall time without recording a reliable save instant.
  // Keep old drops and in-flight animals, resume timers on the gameplay clock.
  for(const p of s.prey??[]){
    p.readyAt=p.readyAt?60000:0;
    p.thinkAt=12000;
    p.fleeAt=0;
  }
  for(const drop of s.drops??[]){
    drop.y=drop.floor??0;
    drop.caughtAt=0;
    drop.expiresAt=300000;
  }
  if(s.clan){
    s.clan.campId??='forest';
    for(const item of s.clan.pile??[]){
      if(!Number.isFinite(item.storedAt)||item.storedAt>s.time)item.storedAt=s.time;
    }
  }
  s.version=4;
  return s;
}
