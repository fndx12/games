const legacyKey='forestSurvivalV1';
const prefix='forestSurvivalV5';
export const modes={survival:'生存模式',clan:'族群模式',explore:'探索模式'};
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
function oldKey(mode,slot){
  return `forestSurvivalV4:${mode==='clan'?'survival':mode}:${slot}`;
}
export function loadSlot(storage,mode,slot){
  const current=read(storage,key(mode,slot));
  if(current?.mode===mode&&current.version===5)return current;
  const prior=read(storage,oldKey(mode,slot))??(mode!=='explore'&&slot===0?read(storage,legacyKey):null);
  if(!prior)return null;
  if(Boolean(prior.clan?.members?.length)!==(mode==='clan'))return null;
  return {...upgradeSave(prior),mode,version:5};
}
function summary(state){
  return {name:state.name,day:Math.floor((state.time??0)/600)+1};
}
export function slotInfo(storage,mode,slot){
  const id=key(mode,slot);
  const info=read(storage,id+':summary');
  if(typeof info?.name==='string'&&Number.isInteger(info.day))return info;
  // Older saves have no index. Defer parsing their payload until Continue.
  try{
    if(storage.getItem(id))return {name:'存档'};
    if(storage.getItem(oldKey(mode,slot))||(mode!=='explore'&&slot===0&&storage.getItem(legacyKey)))
      return {name:'可检查旧存档'};
  }catch{}
  return null;
}
export function saveSlot(storage,mode,slot,state){
  if(state.mode!==mode)throw new Error('Save mode mismatch');
  const id=key(mode,slot);
  storage.setItem(id,JSON.stringify({...state,version:5}));
  try{storage.setItem(id+':summary',JSON.stringify(summary(state)));}catch{}
}
export function upgradeSave(snapshot){
  const s=structuredClone(snapshot);
  if(s.version>=4)return s;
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
