export const frontier={
  coldSeconds:10, warmPrice:55, horsePrice:70, horseWalk:5.2, horseRun:10, whistleRange:35,
  recallSeconds:10, repairGold:16, forgeGold:35, upgradeGold:45
};
export const elements={
  fire:{name:'火焰',color:'#ff8746',ore:'fireOre',duration:3},
  ice:{name:'冰霜',color:'#82eaff',ore:'iceOre',duration:1.6},
  storm:{name:'雷电',color:'#ffe16f',ore:'stormOre',duration:1.2}
};
export const snowPass={id:'snow-pass',name:'白松山口',x:-22,z:-326};
export const frostTemple={id:'frost-temple',name:'霜脊神殿',x:12,z:-562};
export const depthEntry={x:1200,z:-86,name:'幽光入口'};
export const depthExit={x:-127,z:151};
export const depths=[
  {id:'depth-gate',...depthEntry},
  {id:'depth-bridge',name:'黑岩石桥',x:1240,z:0},
  {id:'depth-ruin',name:'沉钟遗迹',x:1312,z:97}
];
export const snowBlend=(x,z)=>Math.min(1,Math.max(0,(-z-272)/95))*Math.max(0,1-Math.abs(x)/520);
export const below=(x)=>x>850;
export const skyLayer=(x,y,z)=>!below(x)&&x>-87&&x<302&&z>-18&&z<112&&y>13;
export const depthCoast=(x,z)=>Math.hypot((x-1220)/272,z/257);
