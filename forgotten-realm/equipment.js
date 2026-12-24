export const weapons={
  sword:{name:'短剑',slot:'sword',damage:1,range:2.25,time:.46,price:30,icon:'🗡'},
  longsword:{name:'长剑',slot:'sword',damage:2,range:2.75,time:.59,price:70,icon:'⚔'},
  greatsword:{name:'双手大剑',slot:'sword',damage:3,range:3.35,time:.86,price:100,twoHands:true,icon:'⚔'},
  spear:{name:'长矛',slot:'sword',damage:1,range:3.7,time:.45,price:40,twoHands:true,icon:'🔱'},
  bow:{name:'普通弓',slot:'bow',damage:2,range:30,time:.8,price:60,icon:'🏹'},
  longbow:{name:'长弓',slot:'bow',damage:4,range:60,time:1.5,price:150,icon:'🏹'}
};
export const catalog={
  ...weapons,
  shield:{name:'榆木盾',slot:'shield',price:36,icon:'🛡'},
  ironshield:{name:'银缘盾',slot:'shield',price:58,icon:'🛡'},
  arrows:{name:'箭矢',price:2,icon:'➶'},apple:{name:'苹果',price:6,icon:'🍎',health:2},
  mushroom:{name:'蘑菇',price:5,icon:'🍄',health:1},berries:{name:'野果',price:8,icon:'🫐',health:1},
  fish:{name:'鱼',price:12,icon:'🐟',health:2},rod:{name:'钓鱼竿',price:25,icon:'🎣'},
  roastApple:{name:'烤苹果',price:10,icon:'🍎',health:2},roastFish:{name:'烤鱼',price:20,icon:'🐟',health:4},
  roastMushroom:{name:'烤蘑菇',price:9,icon:'🍄',magic:30},roastBerries:{name:'烤野果',price:12,icon:'🫐',magic:50}
};
export const cookResult={apple:'roastApple',fish:'roastFish',berries:'roastBerries',mushroom:'roastMushroom'};
export const shopKinds=[...Object.keys(weapons),'shield','ironshield','arrows','apple','mushroom','berries','fish','rod'];
export const speedFactor=s=>s.talent==='ranger'?1.2:1;
export const attackDamage=(s,item)=>(weapons[item?.kind]?.damage??1)+(s.talent==='knight'?1:0);
export const slotOf=kind=>catalog[kind]?.slot;
