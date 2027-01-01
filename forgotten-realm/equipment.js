import {elements,frontier} from './frontier-config.js?v=6';

export const weapons={
  sword:{name:'短剑',slot:'sword',damage:1,range:2.25,time:.46,price:30,icon:'🗡'},
  longsword:{name:'长剑',slot:'sword',damage:2,range:2.75,time:.59,price:70,icon:'⚔'},
  greatsword:{name:'双手大剑',slot:'sword',damage:3,range:3.35,time:.86,price:100,twoHands:true,icon:'⚔'},
  spear:{name:'长矛',slot:'sword',damage:1,range:3.7,time:.45,price:40,twoHands:true,icon:'🔱'},
  bow:{name:'普通弓',slot:'bow',damage:2,range:30,time:.8,price:60,icon:'🏹'},
  longbow:{name:'长弓',slot:'bow',damage:4,range:60,time:1.5,price:150,icon:'🏹'}
};
for(const [element,info] of Object.entries(elements)){
  weapons[element+'Sword']={...weapons.longsword,name:info.name+'剑',damage:5,durability:50,element,price:110};
  weapons[element+'Bow']={...weapons.longbow,name:info.name+'弓',damage:4,durability:50,element,price:120};
}
weapons.dragonSword={...weapons.iceSword,name:'冰龙剑',damage:7,durability:100,unique:true,price:0};
weapons.dragonBow={...weapons.iceBow,name:'冰龙长弓',damage:6,durability:100,unique:true,range:80,price:0};
export const attachments={
  horn:{damage:2,color:'#e9c692'},fang:{damage:1,color:'#f6edce'},
  fireOre:{damage:3,element:'fire',color:'#ff9b53'},iceOre:{damage:3,element:'ice',color:'#9eefff'},
  stormOre:{damage:3,element:'storm',color:'#ffe671'},rock:{damage:3,color:'#89979b'},wood:{range:1.25,color:'#8d624a'}
};
weapons.staff={name:'沉钟法杖',slot:'sword',damage:8,range:15,time:.44,unique:true,durability:1,icon:'✦'};
export const attachmentOf=item=>attachments[item?.attachment];
export const weaponReach=item=>(weapons[item?.kind]?.range??0)+(attachmentOf(item)?.range??0);
export const weaponElement=item=>attachmentOf(item)?.element??weapons[item?.kind]?.element;
export const catalog={
  ...weapons,
  horn:{name:'怪物角',icon:'◆'},fang:{name:'怪物牙',icon:'◆'},rock:{name:'岩块',icon:'◆'},
  fireOre:{name:'熔纹矿',icon:'◆'},iceOre:{name:'霜蓝矿',icon:'◆'},stormOre:{name:'鸣雷矿',icon:'◆'},
  wood:{name:'枯枝',icon:'╱'},
  glowFruit:{name:'幽光果',icon:'✦',health:2},torch:{name:'火把',price:12,icon:'♨'},
  winter:{name:'防寒服',price:frontier.warmPrice,icon:'❄'},
  shield:{name:'榆木盾',slot:'shield',price:36,icon:'🛡'},
  ironshield:{name:'银缘盾',slot:'shield',price:58,icon:'🛡'},
  arrows:{name:'箭矢',price:2,icon:'➶'},apple:{name:'苹果',price:6,icon:'🍎',health:1},
  mushroom:{name:'蘑菇',price:5,icon:'🍄',health:1},berries:{name:'野果',price:8,icon:'🫐',health:1},
  fish:{name:'鱼',price:12,icon:'🐟',health:2},rod:{name:'钓鱼竿',price:25,icon:'🎣'},
  roastApple:{name:'烤苹果',price:10,icon:'🍎',health:2},roastFish:{name:'烤鱼',price:20,icon:'🐟',health:4},
  roastMushroom:{name:'烤蘑菇',price:9,icon:'🍄',health:2},roastBerries:{name:'烤野果',price:12,icon:'🫐',health:3}
};
export const cookResult={apple:'roastApple',fish:'roastFish',berries:'roastBerries',mushroom:'roastMushroom'};
export const shopKinds=[...Object.keys(weapons).filter(k=>!weapons[k].element),'torch','winter','shield','ironshield','arrows','apple','mushroom','berries','fish','rod'];
export const bagCapacity=40;
export const speedFactor=s=>s.talent==='ranger'?1.2:1;
export const attackDamage=(s,item)=>item?.kind==='staff'?8:(weapons[item?.kind]?.damage??1)+(s.talent==='knight'?1:0)+(item?.upgraded?1:0)+(attachmentOf(item)?.damage??0);
export const maxDurability=item=>(catalog[item?.kind]?.durability??30)+(item?.upgraded?10:0);
export const slotOf=kind=>catalog[kind]?.slot;
