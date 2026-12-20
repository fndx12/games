import {initialCreatures} from './creatures.js?v=2';
import {spawn,terrain} from './world.js?v=2';

export const saveKey='forgotten-realm-v1';
export const names={sword:'遗迹短剑',shield:'榆木盾',bow:'层木弓',arrows:'箭矢',apple:'苹果',mushroom:'蘑菇',glider:'风帆滑翔伞',fragment:'爱心碎片'};
export const stackable=new Set(['arrows','apple','mushroom']);
const equipment=new Set(['sword','shield','bow']);

export function newState(){
  const position={...spawn,y:terrain(spawn.x,spawn.z)};
  return {version:1,...position,yaw:0,hp:6,maxHp:6,time:290,bag:[],equipped:{},collected:[],
    fragments:[],checkpoint:position,creatures:initialCreatures(),drops:[],crate:{x:0,z:48.5},
    templeOpen:false,bossDefeated:false,glider:false,returned:false,portals:false};
}
export function addItem(state,kind,count,id){
  if(stackable.has(kind)){
    const existing=state.bag.find(v=>v.kind===kind);
    if(existing){existing.count+=count;return true;}
  }
  if(state.bag.length===20)return false;
  const item={id,kind,count};
  if(equipment.has(kind)){
    item.durability=30;
    state.equipped[kind]??=id;
  }
  state.bag.push(item);return true;
}
export const equipped=(s,kind)=>s.bag.find(item=>item.id===s.equipped[kind]&&item.kind===kind);
export function damageEquipment(s,kind){
  const item=equipped(s,kind);
  if(!item)return false;
  if(--item.durability<=0){
    s.bag=s.bag.filter(v=>v!==item);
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
  if(s.fragments.length===4){s.maxHp=8;s.hp=8;}
  return true;
}
export function readSave(storage){
  try{
    const s=JSON.parse(storage.getItem(saveKey));
    if(s?.version!==1||!Array.isArray(s.bag)||!Array.isArray(s.creatures)||!Number.isFinite(s.y))return null;
    s.bag=s.bag.filter(item=>item.kind!=='bedroll');
    delete s.bed;
    return s;
  }catch{return null;}
}
export function writeSave(storage,s){storage.setItem(saveKey,JSON.stringify(s));}
