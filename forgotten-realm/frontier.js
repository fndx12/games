import * as T from '../forest-survival/three.module.js';
import {frontier,elements,snowPass,frostTemple,depthEntry,depthExit,depths,below,snowBlend} from './frontier-config.js?v=6';
import {terrain,batchScenery} from './world.js?v=6';
import {hero,joint,mesh,material} from './models.js?v=6';
import {form,horseRig} from './frontier-models.js?v=6';
import {village,ruins,near,caveSites} from './regions.js?v=6';
import {catalog,weapons,slotOf,maxDurability,attackDamage} from './equipment.js?v=6';
import {addItem,consume,dayAt} from './state.js?v=6';

const stone=material('#576e7a',{flatShading:true});
const wood=material('#78523d',{roughness:.87});
const frost=material('#a4dbea',{metalness:.3,roughness:.38});
const glow=material('#65dffc',{emissive:'#1daac8',emissiveIntensity:.85});
const copper=material('#aa7951',{metalness:.45});
const gold=material('#efd389',{emissive:'#ce8b2a',emissiveIntensity:.8});
const dark=material('#172c35',{flatShading:true});
const box=new T.BoxGeometry(1,1,1),crystal=new T.IcosahedronGeometry(1,0);
const point=(x,z)=>({x,z,y:terrain(x,z)});
const oldGate=point(depthExit.x,depthExit.z);
const underGate=point(depthEntry.x,depthEntry.z-7);
const forge=point(village.x+15,village.z-5),stable=point(village.x-13,village.z-10);
const relic=point(1312,112);
const templeDoor=point(frostTemple.x,frostTemple.z-6);
const horseSites=[{...point(-38,-81),color:'#e1dcd0',name:'雪鬃'},
  {...point(-62,-90),color:'#403b40',name:'乌蹄'},{...point(-86,-99),color:'#a36948',name:'栗风'}];
const ores=[
  [-111,149,'fire'],[-92,108,'storm'],[158,188,'ice'],
  [-21,-342,'fire'],[20,-389,'ice'],[-45,-465,'storm'],[26,-522,'fire'],[-72,-510,'ice'],
  [1180,-71,'ice'],[1197,-28,'fire'],[1261,0,'storm'],[1303,76,'storm']
];
const fruitSites=[[1179,-91],[1202,-65],[1247,7],[1300,62]];
const woodSites=[[-26,-46],[-36,-43],[-80,-76],[-158,-84]];
export const frontierPortals=[snowPass,frostTemple,...depths].map(p=>({...p,y:terrain(p.x,p.z)}));
export const frontierLoot=[
  {id:'snow-cache',name:'雪洞遗藏',x:-54,z:-422,loot:'fireSword',special:true},
  {id:'frost-cache',name:'冰湖遗藏',x:44,z:-483,loot:'iceBow',special:true},
  {id:'depth-cache',name:'深岩遗藏',x:1223,z:-46,loot:'stormSword',special:true}
];

export function makeFrontier({scene,world,stateAt,say,cue,warp,hurt,active,legal,dialogs,changeAbility,weaponPreview}){
  const {open,line,option,close}=dialogs;
  const snow=joint(scene),depth=joint(scene),town=joint(scene);
  snow.visible=depth.visible=town.visible=false;
  const beam=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:'#ffdc7e'}));
  beam.frustumCulled=false;beam.visible=false;scene.add(beam);
  const recallFrame=new T.LineSegments(new T.EdgesGeometry(box),new T.LineBasicMaterial({color:'#ffe08d'}));
  recallFrame.visible=false;scene.add(recallFrame);
  const torchLight=new T.PointLight('#ffad65',0,22,1.45);scene.add(torchLight);
  const flame=joint(scene);form(flame,gold,0,0,0,.14,.27,.14,crystal);
  form(flame,wood,0,-.27,0,.05,.24,.05);
  const bursts=new T.Group();scene.add(bursts);
  const particles=Array.from({length:12},(_,i)=>form(bursts,glow,0,0,0,.07+i%3*.035,.11,.08,crystal));
  const burstColor=new T.Color();const burstMaterial=glow.clone();
  for(const p of particles)p.material=burstMaterial;
  let burstTime=0,burstsAt={x:0,y:0,z:0};
  function flash(x,y,z,color){
    burstTime=.52;burstsAt={x,y,z};burstColor.set(color);
    burstMaterial.color.copy(burstColor);burstMaterial.emissive.copy(burstColor);
  }
  function slab(g,id,x,y,z,w,h,d,mat=stone,climb=false){
    const model=form(g,mat,x,y-h/2,z,w,h,d,box);
    const solid={id,x,y,z,w,h,d,climb};
    world.solids.push(solid);
    return {model,solid};
  }
  function arch(g,p,mat){
    for(const side of [-1,1])slab(g,'frontier-column',p.x+side*1.8,p.y+3.7,p.z,.78,4.2,1.05,mat);
    slab(g,'frontier-arch',p.x,p.y+4.25,p.z,4.7,.82,1.25,mat);
    form(g,glow,p.x,p.y+3.9,p.z-.73,.23,.30,.14,crystal);
  }
  function ledge(g,p,r,h,mat){
    form(g,mat,p.x,p.y+h*.44,p.z,r,h,r*.78,crystal);
    world.solids.push({id:'frontier-rock',x:p.x,y:p.y+h*1.15,z:p.z,r:r*.70,h:h*1.45});
  }
  for(let i=0;i<48;i++){
    const x=Math.sin(i*2.39)*(29+(i%13)*13),z=-332-(i%12)*23-Math.cos(i*4.7)*13;
    if(Math.abs(x)<17&&z<-510)continue;
    const p=point(x,z),h=2.6+(i%4)*.62;
    form(snow,wood,x,p.y+h*.36,z,.19,h*.48,.18);
    world.solids.push({id:'snow-pine',x,z,y:p.y+h*.78,r:.22,h:h*.94});
    for(let j=0;j<3;j++){
      mesh(snow,new T.ConeGeometry(1.2-j*.23,h*.64,7),j===2?frost:stone,x,p.y+h*(.60+j*.21),z);
    }
  }
  for(let i=0;i<17;i++){
    const a=i*2.4,x=-54+Math.cos(a)*(6+i*.42),z=-426+Math.sin(a)*(5+i*.33);
    ledge(snow,point(x,z),1.3+i%3,.9+i%4*.38,frost);
  }
  const snowCave=point(-54,-429);
  arch(snow,snowCave,frost);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const p=point(snowCave.x+side*(3.3+i%2*.35),snowCave.z+1.15+i*2.3);
      slab(snow,'snow-cave-wall',p.x,p.y+4.8,p.z,1.8,5.8,2.65,frost);
      form(snow,stone,p.x,p.y+2.3,p.z,1.46,3.05,1.66,crystal);
    }
  }
  for(let i=0;i<6;i++){
    const p=point(snowCave.x,snowCave.z+i*2.6);
    slab(snow,'snow-cave-ceiling',p.x,p.y+4.8,p.z,6.3,1.1,2.74,stone);
    for(const side of [-1,1])form(snow,glow,p.x+side*2.6,p.y+1.4,p.z,.11,.44,.16,crystal);
  }
  const lake=point(44,-482);
  const glacier=mesh(snow,new T.CircleGeometry(9,40),material('#81bfcf',{roughness:.24,metalness:.37}),lake.x,lake.y+.1,lake.z);
  glacier.rotation.x=-Math.PI/2;
  const lakeTop=slab(snow,'glacial-lake',lake.x,lake.y+.08,lake.z,11,.2,11,frost);
  lakeTop.model.visible=false;
  for(let i=0;i<12;i++)form(snow,frost,lake.x+Math.cos(i*2.4)*8,lake.y+.24,lake.z+Math.sin(i*2.4)*8,.2,.43,.19,crystal);

  // The underground terrain is isolated from the ocean and has its own floor and skyline.
  for(let z=-220;z<=220;z+=88)for(let x=1000;x<=1440;x+=88){
    const floor=new T.PlaneGeometry(88,88,28,28);
    floor.rotateX(-Math.PI/2);floor.translate(x,0,z);
    const at=floor.attributes.position;
    for(let i=0;i<at.count;i++)at.setY(i,terrain(at.getX(i),at.getZ(i)));
    floor.computeVertexNormals();mesh(depth,floor,dark);
  }
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,x=1220+Math.cos(a)*259,z=Math.sin(a)*246;
    ledge(depth,point(x,z),12+i%4*3,13+i%6*2,stone);
  }
  for(let i=0;i<22;i++){
    const a=i*2.4,x=1220+Math.sin(a)*106,z=Math.cos(a)*113;
    const p=point(x,z);form(depth,stone,x,p.y+10,z,2+i%3,9+i%4,2+i%2,crystal);
    form(depth,glow,x+.8,p.y+.4,z+.9,.23,.54,.18,crystal);
  }
  for(let i=0;i<11;i++){
    const x=1214+i*4,z=0,y=-55.5;
    slab(depth,'depth-bridge',x,y,z,4.02,.65,4,stone,true);
    for(const side of [-1,1])form(depth,stone,x,y+.46,z+side*1.99,1.9,.49,.11,box);
  }
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,x=1220+Math.cos(angle)*104,z=Math.sin(angle)*124;
    form(depth,dark,x,-27,z,50,11,45,crystal);
  }
  for(const p of [underGate,relic])arch(depth,p,stone);
  arch(depth,point(1278,55),stone);
  arch(scene,oldGate,stone);
  const shrine={x:12,floor:26};
  for(const side of [-1,1]){
    for(let i=0;i<9;i++)slab(snow,'ice-temple-side',shrine.x+side*(i<5?8:14),shrine.floor+7,-568-i*9,.95,8,9.05,frost,true);
    slab(snow,'ice-temple-face',shrine.x+side*5,33,-568,5.5,7,1.1,frost,true);
  }
  for(let i=0;i<5;i++){
    const z=-572-i*6.6;
    for(const side of [-1,1]){
      const x=12+side*7;
      slab(snow,'temple-buttress',x,32.4,z,1,6.4,1.10,stone);
      form(snow,glow,x-side*.25,30.3,z,.11,.29,.15,crystal);
    }
    slab(snow,'temple-crossbeam',12,33.6,z,16,1.1,.72,stone);
  }
  slab(snow,'ice-temple-back',12,34,-646,28,8,1.1,frost,true);
  arch(snow,templeDoor,stone);
  slab(snow,'ice-vault',12,35,-607,30,1.8,78,frost);
  for(const side of [-1,1])slab(snow,'ice-foundation',12+side*14,34,-628,1.45,12,36,frost);
  const gate1=slab(snow,'ice-gate-one',12,32,-588,15.5,6,1.0,frost);
  const gate2=slab(snow,'ice-gate-two',12,32,-610,27.8,6,1.0,frost);
  const iceBlock=slab(snow,'meltable',8.4,28,-576,2.2,2,2.2,frost);
  const runeBlock=slab(snow,'ice-weight',8.4,27,-576,1,1,1,stone);
  const floorRune=mesh(snow,new T.TorusGeometry(.64,.05,8,24),glow,14.6,26.10,-582);
  floorRune.rotation.x=Math.PI/2;
  const lift=slab(snow,'recall-platform',12,27,-601,3.2,.65,3.2,stone);
  const winterBridge=slab(snow,'temporary-ice',15.8,27.05,-604,5.4,.27,3.8,frost);
  winterBridge.solid.disabled=true;winterBridge.model.visible=false;
  const fireTorch=point(2,-565);
  slab(snow,'braziers',fireTorch.x,fireTorch.y+.9,fireTorch.z,.5,.9,.50,stone);
  const brazier=form(snow,gold,fireTorch.x,fireTorch.y+1.13,fireTorch.z,.23,.42,.23,crystal);
  const vines=joint(depth,1220,terrain(1220,-47),-47);
  for(let i=0;i<6;i++){
    const stem=form(vines,wood,(i-2.5)*.3,.83,Math.sin(i)*.11,.083,1.18,.11);
    stem.rotation.z=(i-2.5)*.16;
    form(vines,material('#558979'),stem.position.x,.8,stem.position.z+.13,.21,.17,.076,crystal);
  }
  const vineBarrier=slab(depth,'burnable-vines',1220,terrain(1220,-47)+2,-47,2.7,2.4,.35,dark);
  vineBarrier.model.visible=false;
  const iceSeal=form(snow,glow,17,27.6,-603,.56,.82,.5,crystal);
  const spark=point(relic.x-4,relic.z-5);
  form(depth,gold,spark.x,spark.y+1.07,spark.z,.39,.58,.39,crystal);
  const mines=ores.map(([x,z,element],i)=>{
    const p=point(x,z),g=joint(below(x)?depth:z<-260?snow:scene,x,p.y,z);
    const oreMat=material(elements[element].color,{emissive:elements[element].color,emissiveIntensity:.38,metalness:.3});
    ledge(g,{x:0,y:0,z:0},.60,.31,stone);
    world.solids.pop(); // Mineral clusters use their interaction footprint instead.
    for(let j=0;j<4;j++)form(g,oreMat,(j-1.5)*.20,.27+j%2*.22,Math.sin(j)*.21,.13,.38,.15,crystal).rotation.z=(j-1.5)*.22;
    return {...p,id:'vein-'+i,kind:elements[element].ore,g};
  });
  const fruit=fruitSites.map(([x,z],i)=>{
    const p=point(x,z),g=joint(depth,x,p.y,z),berry=joint(g);
    for(let j=0;j<5;j++){
      const leaf=form(g,material('#437f77'),Math.sin(j*2.4)*.35,.22+j%3*.15,Math.cos(j*2.4)*.35,.22,.055,.11);
      leaf.rotation.y=j*2.4;
      form(berry,glow,Math.sin(j*2.4)*.27,.38+j%3*.16,Math.cos(j*2.4)*.27,.097,.11,.093);
    }
    return {...p,id:'glow-fruit-'+i,berry};
  });
  for(const p of [point(-128,149),point(1198,-79)])world.item('explore-torch-'+p.x,'torch',p.x,p.y,p.z);
  for(const [i,[x,z]] of woodSites.entries())world.item('branch-'+i,'wood',x,terrain(x,z),z);
  const blacksmith=hero(town,{noGear:true,skin:'#af7656',hair:'#383136',clothes:'#815e47'});
  blacksmith.root.position.set(forge.x,forge.y,forge.z);
  for(const place of [forge,stable]){
    const y=place.y;
    for(const side of [-1,1])for(const dz of [-2,2])slab(town,'shed-post',place.x+side*2.3,y+2.9,place.z+dz,.25,3.3,.25,wood);
    for(const side of [-1,1]){
      const roof=form(town,wood,place.x+side*1.3,y+3.1,place.z,2.8,.23,4.65,box);
      roof.rotation.z=side*-.23;
    }
  }
  slab(town,'anvil',forge.x-1.6,forge.y+1.0,forge.z+.9,.8,1.05,.58,stone);
  form(town,copper,forge.x-1.6,forge.y+1.04,forge.z+.9,.72,.12,.38,crystal);
  const movingSnow=new Set([gate1.model,gate2.model,iceBlock.model,runeBlock.model,lift.model,iceSeal,winterBridge.model,brazier]);
  const movingDepth=new Set([vines,vineBarrier.model,...fruit.map(p=>p.berry.parent),...mines.map(v=>v.g)]);
  batchScenery(snow,snow.children.filter(p=>!movingSnow.has(p)&&!mines.some(v=>v.g===p)));
  batchScenery(depth,depth.children.filter(p=>!movingDepth.has(p)));
  const herd=horseSites.map(p=>({...p,...horseRig(scene,p.color)}));
  const platformHistory=[];
  let cold=0,ride=false,whistling=false,recalling=null,ability='move',clock=0,platformClock=0,platformHold=0;
  const save=()=>stateAt().frontier;
  const nextId=prefix=>prefix+'-'+(stateAt().purchaseCount=(stateAt().purchaseCount??0)+1);
  const closeTo=(a,b,r)=>near(a,b,r)&&Math.abs(a.y-b.y)<2.5;
  const count=(s,kind)=>s.bag.find(i=>i.kind===kind)?.count??0;
  function remove(s,kind,amount){
    const item=s.bag.find(i=>i.kind===kind);
    for(let i=0;i<amount;i++)consume(s,item);
  }
  function horseMenu(){
    const s=stateAt();open('岚溪马厩');line('一匹马 '+frontier.horsePrice+' 金 · 现有 '+s.gold+' 金');
    herd.forEach((h,i)=>option(h.name,()=>{
      if(s.horse&&!window.confirm('放弃现在的坐骑并购买'+h.name+'？'))return;
      if(s.gold<frontier.horsePrice)return;
      s.gold-=frontier.horsePrice;s.horse={i,...point(stable.x,stable.z-3),yaw:0};
      close();cue('trade');say(h.name+'正在马厩外等候。');
    },s.gold<frontier.horsePrice||s.horse?.i===i));
  }
  function smithMenu(){
    const s=stateAt();
    open('铁匠 · 赫锤');
    line('金币 '+s.gold+' · 打造、修复或单次强化。');
    option('用两根枯枝制作火把',()=>{
      if(addItem(s,'torch',1,nextId('torch'))){remove(s,'wood',2);cue('trade');smithMenu();}
      else say('背包已满。');
    },count(s,'wood')<2);
    for(const item of s.bag.filter(i=>weapons[i.kind])){
      option(catalog[item.kind].name+' · 攻击 '+attackDamage(s,item)+' · 耐久 '+item.durability+'/'+maxDurability(item),()=>{
        open('铁匠 · '+catalog[item.kind].name);
        const materialKind=elements[weapons[item.kind].element]?.ore??'fireOre';
        const pay=(price,kind)=>{remove(s,kind,1);s.gold-=price;cue('trade');smithMenu();};
        option('修复至 '+maxDurability(item)+' · '+frontier.repairGold+' 金 + '+catalog[materialKind].name,()=>{
          item.durability=maxDurability(item);pay(frontier.repairGold,materialKind);
        },item.durability===maxDurability(item)||s.gold<frontier.repairGold||!count(s,materialKind));
        option('强化：攻击 '+attackDamage(s,item)+' → '+(attackDamage(s,item)+1)+'，最大耐久 '+maxDurability(item)+' → '+(maxDurability(item)+10),()=>{
          item.upgraded=true;item.durability+=10;pay(frontier.upgradeGold,materialKind);
        },item.upgraded||item.durability<=0||s.gold<frontier.upgradeGold||!count(s,materialKind));
        if(!weapons[item.kind].element&&['sword','longsword','bow','longbow'].includes(item.kind)){
          for(const [element,info] of Object.entries(elements)){
            const dest=element+(slotOf(item.kind)==='bow'?'Bow':'Sword');
            option('打造 '+catalog[dest].name+' · '+frontier.forgeGold+' 金 + '+catalog[info.ore].name,()=>{
              item.kind=dest;item.durability=maxDurability(item);pay(frontier.forgeGold,info.ore);
            },s.gold<frontier.forgeGold||!count(s,info.ore));
          }
        }
        option('返回铁匠铺',smithMenu);
      });
    }
  }
  function equipAbilities(){
    stopRecall();
    open('古代能力');
    option('隔空移物',()=>{ability='move';changeAbility();close();},!stateAt().magic);
    option('时间回溯',()=>{ability='recall';changeAbility();close();},!stateAt().recall);
    line('切换后使用右下角能力按钮。');
  }
  function quest(){
    const s=stateAt(),f=save();
    if(!s.magic)return {...ruins,text:'地面折玺遗迹 · 找齐三枚刻印，解锁隔空移物。'};
    if(!s.glider)return {x:0,z:46,text:'沿五层浮岩进入云庭，解开机关并取得滑翔伞。'};
    if(!s.slimeDefeated)return {x:136,z:234,text:'幽影林深处 · 击败泥冠史莱姆。'};
    if(!s.recall)return s.x>850?{...relic,text:'沉钟遗迹 · 通电、击败机械守卫，再触碰时间刻印。'}:
      {x:-125,z:130,text:'在望石洞附近寻找通往地底的裂隙。'};
    if(!s.bag.some(i=>i.kind==='winter'))return {...forge,text:'岚溪村 · 商人出售防寒服。'};
    if(!s.iceDefeated)return {...frostTemple,text:f.plate?'霜脊神殿 · 通过第二个机关并击败冰龙。':'霜脊神殿 · 带上火元素武器，融冰后将石块放上压力板。'};
    return {...frostTemple,text:s.iceReward?'三地遗迹的主要目标已完成。':'霜脊神殿 · 选择一件冰龙武器。'};
  }
  function taskMenu(){open('旅程记录');line(quest().text);option('关闭',close);}
  document.getElementById('journal').onclick=()=>{if(active())taskMenu();};
  document.getElementById('ability').onclick=()=>{if(active())equipAbilities();};
  function reward(){
    const s=stateAt();open('霜脊遗赠 · 只能选择一件');
    for(const kind of ['dragonSword','dragonBow']){
      const item=catalog[kind];
      const button=option(item.name+' · 攻击 '+item.damage+' · 耐久 '+item.durability,()=>{
        if(s.iceReward)return;
        if(!addItem(s,kind,1,'ice-reward')){say('背包已满，请腾出一格。');return;}
        s.iceReward=kind;close();cue('chest');say('获得'+item.name);
      });
      button.prepend(weaponPreview(kind));
    }
  }
  function interact(){
    const s=stateAt(),f=save(),owned=s.horse,horse=owned&&herd[owned.i];
    if(ride)return {label:'下马',run:()=>{
      for(const a of [s.yaw+Math.PI/2,s.yaw-Math.PI/2,s.yaw+Math.PI]){
        const x=s.x+Math.sin(a)*1.25,z=s.z+Math.cos(a)*1.25,y=terrain(x,z);
        if(legal(x,y,z)){ride=false;Object.assign(s,{x,y,z});return;}
      }
      say('请到开阔地再下马。');
    }};
    if(horse&&closeTo(s,owned,2))return {label:'骑上'+horse.name,run:()=>{Object.assign(s,{x:owned.x,y:owned.y,z:owned.z,yaw:owned.yaw});ride=true;whistling=false;}};
    if(f.torchAt&&closeTo(s,f.torchAt,1.25))return {label:'拾起火把',run:()=>{
      if(addItem(s,'torch',1,nextId('torch'))){delete f.torchAt;s.torch=true;}
      else say('背包已满。');
    }};
    if(closeTo(s,forge,2))return {label:'铁匠铺',run:smithMenu};
    if(closeTo(s,stable,2))return {label:'购买马匹',run:horseMenu};
    const wild=herd.findIndex((h,i)=>owned?.i!==i&&closeTo(s,h,2));
    if(wild>=0)return {label:'喂苹果并上马',run:()=>{
      if(!count(s,'apple')){say('需要一颗苹果。');return;}
      if(owned&&!window.confirm('放弃现在的坐骑并驯服'+herd[wild].name+'？'))return;
      remove(s,'apple',1);const {x,y,z}=herd[wild];
      s.horse={i:wild,x,y,z,yaw:s.yaw};Object.assign(s,{x,y,z});ride=true;whistling=false;cue('trade');
      say('已驯服'+herd[wild].name);
    }};
    if(closeTo(s,oldGate,2.3))return {label:'进入地底世界',run:()=>{warp(underGate);cue('magic');}};
    if(closeTo(s,underGate,2.3))return {label:'返回地面',run:()=>{warp(oldGate);cue('magic');}};
    if(closeTo(s,relic,2.5)&&!s.recall)return {label:'解读时间刻印',run:()=>{
      if(!f.spark||s.creatures.some(e=>e.id==='depth-machine'&&e.hp>0)){
        say('用雷元素为装置供能，并击败沉钟遗迹的机械守卫。');return;
      }
      s.recall=true;cue('magic');
      open('时间回溯已解锁');line('在能力菜单切换到时间回溯。瞄准移动平台或投射物，再按交互键逆转最近十秒轨迹。再次按交互可停止。');
    }};
    if(closeTo(s,templeDoor,2.8))return {label:'阅读冰雪神殿石碑',run:()=>{
      open('霜脊神殿');line('第一室：用火融冰，以隔空移物将石块置于压力板。第二室：回溯浮台，或以冰元素激活霜晶。');
    }};
    if(s.iceDefeated&&!s.iceReward&&closeTo(s,point(12,-632),4))return {label:'选择冰龙武器',run:reward};
    const berry=fruit.find(p=>closeTo(s,p,1.6)&&dayAt(s.time)>=(f[p.id]??-3)+3);
    if(berry)return {label:'采摘幽光果',run:()=>{
      if(addItem(s,'glowFruit',1,nextId('fruit'))){f[berry.id]=dayAt(s.time);cue('trade');}
      else say('背包已满。');
    }};
    return null;
  }
  function hit(from,to,element,melee=false,yaw=0,range=0){
    const s=stateAt(),f=save(),lineSegment=new T.Line3(from,to),probe=new T.Vector3();
    const touched=(p,r)=>{
      const target=new T.Vector3(p.x,p.y,p.z);
      if(melee)return Math.abs(p.y-from.y)<1.9&&near(from,p,range+r)&&Math.cos(Math.atan2(p.x-from.x,p.z-from.z)-yaw)>.24;
      return lineSegment.closestPointToPoint(target,true,probe).distanceTo(target)<r;
    };
    if(melee){
      const vein=mines.find(p=>!f[p.id]&&touched({...p,y:p.y+.45},.60));
      if(vein){
        if(!addItem(s,vein.kind,2,nextId('ore'))){say('背包已满，无法采集。');return false;}
        f[vein.id]=true;flash(vein.x,vein.y+.48,vein.z,'#b7f2ff');cue('chest');say('采集到 '+catalog[vein.kind].name+' ×2');return true;
      }
    }
    if(element==='fire'&&!f.brazier&&touched({...fireTorch,y:fireTorch.y+1.03},.58)){
      f.brazier=true;flash(fireTorch.x,fireTorch.y+1,fireTorch.z,elements.fire.color);cue('cook');return true;
    }
    if(element==='fire'&&!f.vines&&touched({x:vines.position.x,y:vines.position.y+.93,z:vines.position.z},1.28)){
      f.vines=true;flash(vines.position.x,vines.position.y+.8,vines.position.z,elements.fire.color);cue('cook');return true;
    }
    if(element==='fire'&&!f.melt&&touched({x:8.4,y:27,z:-576},1.4)){
      f.melt=true;flash(8.4,27,-576,elements.fire.color);cue('magic');say('冰壳融化，石块可以被抓取。');return true;
    }
    if(element==='ice'&&f.plate&&!f.lift&&touched({x:17,y:27.6,z:-603},.8)){
      f.lift=true;f.iceUntil=s.time+25;flash(17,27.6,-603,elements.ice.color);cue('magic');return true;
    }
    if(element==='storm'&&!f.spark&&touched({...spark,y:spark.y+1.07},.58)){
      f.spark=true;flash(spark.x,spark.y+1,spark.z,elements.storm.color);cue('magic');return true;
    }
    return false;
  }
  function recallAt(camera,shots){
    const s=stateAt();if(!s.recall)return false;
    if(recalling){stopRecall();return true;}
    const ray=new T.Ray(camera.position,camera.getWorldDirection(new T.Vector3()));
    const targets=[{g:lift.model,history:platformHistory,platform:true},...shots].filter(o=>
      o.history?.length>1&&near(s,o.g.position,19)&&ray.distanceSqToPoint(o.g.position)<1.8);
    const selected=targets.sort((a,b)=>a.g.position.distanceToSquared(camera.position)-b.g.position.distanceToSquared(camera.position))[0];
    if(!selected){say('瞄准有运动轨迹的平台或投射物。');return false;}
    recalling={...selected,target:selected,cursor:selected.history.length-1};
    beam.geometry.dispose();beam.geometry=new T.BufferGeometry().setFromPoints(selected.history);
    beam.visible=true;flash(...selected.g.position.toArray(),'#ffda69');cue('magic');return true;
  }
  function tick(dt,camera,shots,moving){
    const s=stateAt(),f=save();clock+=dt;
    const underground=below(s.x),inSnow=snowBlend(s.x,s.z)>.27;
    snow.visible=!underground&&s.z<-217;depth.visible=underground;town.visible=!underground&&near(s,village,65);
    const chilled=inSnow&&!s.warm;
    if(chilled){
      if(cold===0)say('雪山严寒 · 可在岚溪村购买防寒服。');
      cold+=dt;
      if(cold>=frontier.coldSeconds){cold-=frontier.coldSeconds;hurt(1);say('寒冷造成半颗心伤害。');}
    }else cold=0;
    if(ride&&s.horse)Object.assign(s.horse,{x:s.x,y:s.y,z:s.z,yaw:s.yaw});
    if(whistling&&s.horse&&!ride){
      const h=s.horse,d=Math.hypot(s.x-h.x,s.z-h.z);
      if(d<1.7||d>frontier.whistleRange)whistling=false;
      else {
        h.yaw=Math.atan2(s.x-h.x,s.z-h.z);
        for(const offset of [0,.65,-.65,1.2,-1.2]){
          const x=h.x+Math.sin(h.yaw+offset)*dt*4,z=h.z+Math.cos(h.yaw+offset)*dt*4,y=terrain(x,z);
          if(horseLegal(x,y,z)&&Math.abs(y-h.y)<.35){Object.assign(h,{x,y,z});break;}
        }
      }
    }
    herd.forEach((h,i)=>{
      const owned=s.horse?.i===i,p=owned?s.horse:h;
      h.g.visible=near(s,p,75)&&!underground;
      if(!h.g.visible)return;
      h.g.position.set(p.x,p.y,p.z);h.g.rotation.y=p.yaw??Math.sin(clock*.31+i);
      const gait=owned&&(ride?moving:whistling?4:0);
      h.body.position.y=1.38+(gait?Math.sin(clock*gait*3)*.085:0);
      h.neck.rotation.x=.08*Math.sin(clock*(gait?5:2)+i);
      h.tail.rotation.z=Math.sin(clock*3+i)*.19;
      h.legs.forEach(({upper,knee},j)=>{
        const step=gait?Math.sin(clock*gait*2.2+(j%2===0?0:Math.PI)+(j>1?Math.PI*.81:0)):0;
        upper.rotation.x=step*.62;knee.rotation.x=Math.max(0,-step)*.82;
      });
    });
    if(f.plate&&Math.abs(s.z+602)<23){
      platformClock+=dt;platformHold+=dt;
      if(!recalling?.platform){
        if(!platformHistory.length)platformHistory.push(lift.model.position.clone());
        lift.solid.x=12+Math.sin(platformClock*.95)*4.5;lift.model.position.x=lift.solid.x;
        if(platformHold>.07){
          platformHold=0;platformHistory.push(lift.model.position.clone());
          if(platformHistory.length>Math.ceil(frontier.recallSeconds/.07))platformHistory.shift();
        }
      }
    }
    if(recalling){
      if(!recalling.platform&&!shots.includes(recalling.target))recalling=null;
      else {
        const r=recalling; r.cursor-=dt/(r.platform?.07:1/90);
        r.g.position.copy(r.history[Math.max(0,Math.floor(r.cursor))]);
        if(r.platform){
          lift.solid.x=r.g.position.x;
          if(Math.abs(lift.solid.x-12)<.23&&r.cursor<r.history.length-4){f.lift=true;cue('magic');}
        }else r.target.rewinding=true;
        if(r.cursor<=0){
          if(!r.platform){r.target.rewinding=false;r.target.v.negate();r.target.reflected=true;r.target.history=[];}
          else platformClock=0;
          recalling=null;
        }
      }
    }
    beam.visible=recallFrame.visible=Boolean(recalling);
    if(recalling){
      recallFrame.position.copy(recalling.g.position);
      recallFrame.scale.copy(recalling.g.scale).multiplyScalar(1.10);
    }
    gate1.solid.disabled=Boolean(f.plate);gate1.model.visible=!f.plate;
    gate2.solid.disabled=Boolean(f.lift);gate2.model.visible=!f.lift;
    iceBlock.solid.disabled=Boolean(f.melt);iceBlock.model.visible=!f.melt;
    runeBlock.solid.disabled=Boolean(f.melt);runeBlock.model.visible=!f.melt;
    winterBridge.solid.disabled=(f.iceUntil??0)<s.time;
    winterBridge.model.visible=!winterBridge.solid.disabled;
    iceSeal.material=f.lift?gold:glow;
    brazier.visible=Boolean(f.brazier);
    if(brazier.visible)brazier.scale.y=.25+Math.sin(clock*21)*.068;
    vineBarrier.solid.disabled=Boolean(f.vines);vines.visible=!f.vines;
    mines.forEach(v=>{v.g.visible=!f[v.id]&&near(s,v,85);});
    fruit.forEach(v=>{v.berry.visible=dayAt(s.time)>=(f[v.id]??-3)+3;});
    const placed=f.torchAt;
    const source=s.torch?s:placed;
    flame.visible=Boolean(source)&&near(s,source,35);
    if(flame.visible){
      if(s.torch){
        flame.position.set(s.x+Math.sin(s.yaw+.62)*.47,s.y+1.41+(ride?1.38:0),s.z+Math.cos(s.yaw+.62)*.47);
      }else flame.position.set(placed.x,placed.y+.37,placed.z);
      flame.children[0].scale.y=.22+Math.sin(clock*25)*.064;
      torchLight.position.copy(flame.position);
    }
    torchLight.visible=flame.visible;
    torchLight.intensity=flame.visible?(24+Math.sin(clock*23)*4):0;
    burstTime=Math.max(0,burstTime-dt);bursts.visible=burstTime>0;
    if(bursts.visible){
      const progress=1-burstTime/.52;
      bursts.position.set(burstsAt.x,burstsAt.y,burstsAt.z);
      particles.forEach((p,i)=>p.position.set(Math.sin(i*2.4)*progress*1.8,Math.sin(progress*Math.PI)*(.35+i%4*.19),Math.cos(i*2.4)*progress*1.8));
    }
    document.getElementById('whistle').hidden=!s.horse||ride;
    document.getElementById('ability').hidden=!s.recall;
    document.getElementById('recall').hidden=ability!=='recall'||!s.recall;
    document.getElementById('magic').hidden=!s.magic||ability!=='move';
  }
  function horseLegal(x,y,z){
    return !below(x)&&z>-295&&!caveSites.some(c=>Math.abs(c.x-x)<4.2&&z>c.z-3&&z<c.z+16)&&legal(x,y,z)&&[[-.58,0],[.58,0],[0,-.62],[0,.62]].every(([dx,dz])=>legal(x+dx,y,z+dz));
  }
  document.getElementById('whistle').onclick=()=>{
    const s=stateAt();if(!active()||!s.horse||ride)return;
    if(!near(s,s.horse,frontier.whistleRange)||below(s.x)){say('坐骑离得太远，听不见口哨。');return;}
    whistling=true;cue('fish');say('坐骑正向你靠近。');
  };
  function reset(){stopRecall();cold=0;ride=false;whistling=false;ability='move';recalling=null;beam.visible=false;platformHistory.length=0;}
  function torchDrop(){
    const s=stateAt();if(!s.torch)return false;
    if(!consume(s,s.bag.find(i=>i.kind==='torch')))return false;
    s.torch=false;save().torchAt=point(s.x+Math.sin(s.yaw)*.67,s.z+Math.cos(s.yaw)*.67);cue('cook');return true;
  }
  function stopRecall(){
    if(recalling&&!recalling.platform)recalling.target.rewinding=false;
    recalling=null;beam.visible=recallFrame.visible=false;
  }
  function handTorch(palm){
    if(!stateAt().torch||!flame.visible)return;
    palm.getWorldPosition(flame.position);flame.position.y+=.30;
    torchLight.position.copy(flame.position);
  }
  return {tick,hit,interact,quest,recallAt,stopRecall,flash,reset,horseLegal,torchDrop,handTorch,ride:()=>ride};
}
