import {moreIslands} from './kingdom-config.js?v=6';
export const village={x:-166,z:-75,name:'岚溪村',radius:24};
export const brightForest={x:146,z:82,name:'晴杉林',radius:56};
export const darkForest={x:136,z:217,name:'幽影林',radius:62};
export const ruins={x:-108,z:110,name:'折玺遗迹'};
export const caveSites=[
  {id:'echo',x:108,z:64,name:'回音洞',puzzle:'lift'},
  {id:'root',x:165,z:178,name:'盘根洞',puzzle:'push'},
  {id:'watch',x:-125,z:130,name:'望石洞',puzzle:'arrow'}
];
export const skySatellites=[
  {id:'sky-east',x:35,z:52,y:25,w:15,d:16,h:7,name:'东风台'},
  {id:'sky-west',x:-34,z:50,y:25,w:14,d:19,h:6,name:'折桥台'},
  {id:'sky-north',x:36,z:68,y:25.45,w:13,d:14,h:6,name:'鸣石台'},
  {id:'sky-far-east',x:67,z:54,y:20,w:20,d:18,h:9,name:'青塔岛'},
  {id:'sky-far-west',x:-62,z:59,y:20,w:19,d:17,h:8,name:'晚霞岛'},
  {id:'sky-south',x:13,z:17,y:18,w:12,d:13,h:6,name:'雁栖岩'},
  {id:'sky-orchard',x:68,z:83,y:15,w:21,d:18,h:7,name:'浮果园'},
...moreIslands
].map(site=>({...site,climb:true}));
export const skyBridges=[
  {id:'stone-bridge',x:25.6,z:52,y:25,w:4.9,d:3.1,h:.37},
  {id:'wood-bridge',x:-25.6,z:50,y:25,w:4.9,d:3,h:.28}
];

export const grounds=[
  {id:'camp-hill',x:-80,z:28,name:'野风营地'},
  {id:'camp-ridge',x:75,z:-88,name:'鹿脊营地'},
  {id:'camp-sun',x:136,z:96,name:'晴杉营地'},
  {id:'camp-shadow',x:169,z:220,name:'灰叶营地'},
  {id:'camp-ruin',x:-102,z:119,name:'断墙营地'}
];
export const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
export function areaName(x,z){
  const p={x,z};
  for(const site of [village,brightForest,darkForest])if(near(p,site,site.radius))return site.name;
  return Math.hypot(x-33,z-4)<25?'镜水湖':'海风草原';
}
