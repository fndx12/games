import {catalog,slotOf,bagCapacity,maxDurability} from './equipment.js?v=6';
import {initialCreatures} from './creatures.js?v=6';
import {spawn,terrain} from './world.js?v=6';

export const saveKey='forgotten-realm-v4';
const thirdKey='forgotten-realm-v3';
const previousKey='forgotten-realm-v2';
export const legacyKey='forgotten-realm-v1';
export const names={...Object.fromEntries(Object.entries(catalog).map(([kind,info])=>[kind,info.name])),
  glider:'风帆滑翔伞',fragment:'爱心碎片'};
export const stackable=new Set(Object.keys(catalog).filter(kind=>!slotOf(kind)&&kind!=='rod'));
export const dayAt=time=>Math.floor((time-260)/1200);
export function grantHeart(state,reward){
  if(state.heartRewards.includes(reward))return false;
  state.heartRewards.push(reward);
  state.maxHp=Math.min(16,6+2*state.heartRewards.length);
  state.hp=state.maxHp;
  return true;
}
export function canAdd(state,kind,count=1){
  return count>0&&(state.bag.length<bagCapacity||stackable.has(kind)&&state.bag.some(item=>item.kind===kind));
}
export function tryBuy(state,kind,count,id){
  const price=catalog[kind]?.price*count;
  if(!Number.isFinite(price)||count!==1&&!stackable.has(kind)||state.gold<price||!canAdd(state,kind,count))return false;
  if(!addItem(state,kind,count,id))return false;
  state.gold-=price;return true;
}
export function sellOne(state,item){
  const price=catalog[item?.kind]?.price;
  if(!price||!state.bag.includes(item))return false;
  const value=Math.max(1,Math.floor(price*.4*(item.durability==null?1:item.durability/maxDurability(item))));
  consume(state,item);
  if(!state.bag.includes(item)&&state.equipped[slotOf(item.kind)]===item.id)delete state.equipped[slotOf(item.kind)];
  if(item.kind==='winter'&&!state.bag.some(i=>i.kind==='winter'))state.warm=false;
  if(item.kind==='torch'&&!state.bag.some(i=>i.kind==='torch'))state.torch=false;
  state.gold+=value;return true;
}
export function newState(){
  const position={...spawn,y:terrain(spawn.x,spawn.z)};
  return {version:4,memories:[],mapPins:[],story:{},difficulty:'normal',staffElement:'fire',frontier:{},recall:false,warm:false,torch:false,horse:null,iceDefeated:false,iceReward:null,purchaseCount:0,gold:0,talent:null,heartRewards:[],magic:false,slimeDefeated:false,
    chests:{},exploration:{},discoveries:[],travel:[],caveSolved:[],movables:{},weather:'clear',worldDay:0,...position,yaw:0,hp:6,maxHp:6,time:290,bag:[],equipped:{},collected:[],
    fragments:[],checkpoint:position,creatures:initialCreatures(),drops:[],crate:{x:0,z:48.5},
    templeOpen:false,bossDefeated:false,glider:false,returned:false,portals:false};
}
export function addItem(state,kind,count,id){
  if(!canAdd(state,kind,count))return false;
  if(stackable.has(kind)){
    const existing=state.bag.find(v=>v.kind===kind);
    if(existing){existing.count+=count;return true;}
  }
  const item={id,kind,count};
  const slot=slotOf(kind);
  if(slot){
    item.durability=maxDurability(item);
    state.equipped[slot]??=id;
  }
  state.bag.push(item);return true;
}
export const equipped=(s,kind)=>s.bag.find(item=>item.id===s.equipped[kind]&&slotOf(item.kind)===kind&&item.durability>0);
export function damageEquipment(s,kind){
  const item=equipped(s,kind);
  if(!item)return false;
  if(item.kind==='staff')return true;
  if(--item.durability<=0){
    if(!catalog[item.kind]?.unique)s.bag=s.bag.filter(v=>v!==item);
    delete s.equipped[kind];
  }
  return true;
}
export function consume(s,item){
  if(!item||!s.bag.includes(item)||item.count<=0)return false;
  if(--item.count===0)s.bag=s.bag.filter(v=>v!==item);
  return true;
}
export function collectFragment(s,id){
  if(s.fragments.includes(id))return false;
  s.fragments.push(id);
  if(s.fragments.length===4)grantHeart(s,'fragments');
  return true;
}
export function readSave(storage){
  try{
    const raw=storage.getItem(saveKey)??storage.getItem(thirdKey)??storage.getItem(previousKey)??storage.getItem(legacyKey);
    const s=JSON.parse(raw);
    if(![1,2,3,4].includes(s?.version)||!Array.isArray(s.bag)||!Array.isArray(s.creatures)||!Number.isFinite(s.y))return null;
    if(s.version===4)return s;
    if(s.version>=2){
      const migrated={...newState(),...s,version:4};
      delete migrated.magicEnergy;
      const known=new Map(s.creatures.map(e=>[e.id,e]));
      const current=initialCreatures();
      migrated.creatures=current.map(e=>{
        const old=known.get(e.id);
        if(!old)return e;
        if(e.desert)return {...old,...e,hp:old.hp,state:old.hp?'patrol':old.state};
        return {...e,...old};
      });
      const activeIds=new Set(current.map(e=>e.id));
      migrated.retiredCreatures=s.creatures.filter(e=>!activeIds.has(e.id));
      return migrated;
    }
    const base=newState();
    const migrated={...base,...s,version:4,worldDay:dayAt(s.time),heartRewards:[]};
    migrated.bag=s.bag.filter(item=>item.kind!=='bedroll');
    delete migrated.bed;
    delete migrated.magicEnergy;
    if(s.fragments.length===4)migrated.heartRewards.push('fragments');
    if(s.bossDefeated)migrated.heartRewards.push('temple');
    migrated.maxHp=Math.min(16,6+2*migrated.heartRewards.length);
    if(migrated.maxHp>s.maxHp)migrated.hp=migrated.maxHp;
    migrated.travel=s.portals?['spawn','temple']:[];
    migrated.creatures=base.creatures.map(newEnemy=>{
      const previous=s.creatures.find(enemy=>enemy.id===newEnemy.id);
      if(!previous)return newEnemy;
      return {...newEnemy,...previous,hp:previous.hp<=0?0:Math.min(newEnemy.maxHp,previous.hp+(newEnemy.boss?0:2))};
    });
    return migrated;
  }catch{return null;}
}
export function writeSave(storage,s){storage.setItem(saveKey,JSON.stringify(s));}
