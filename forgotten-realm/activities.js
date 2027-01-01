import {memories} from './kingdom.js?v=6';
import {redland,castle} from './kingdom-config.js?v=6';
import {frontierPortals,frontierLoot} from './frontier.js?v=6';
import {below,skyLayer,snowBlend} from './frontier-config.js?v=6';
import * as T from '../forest-survival/three.module.js';
import {joint,mesh,material,hero,pose} from './models.js?v=6';
import {village,brightForest,darkForest,ruins,caveSites,skySatellites,grounds,areaName,near} from './regions.js?v=6';
import {terrain,coast,skyY,gates,lake,lakeDistance,campfire} from './world.js?v=6';
import {addItem,consume,tryBuy,sellOne,dayAt,names} from './state.js?v=6';
import {catalog,shopKinds,cookResult,attackDamage,bagCapacity} from './equipment.js?v=6';

const $=id=>document.getElementById(id);
const wood=material('#78432c',{roughness:.79});
const steel=material('#c7a56b',{metalness:.5,roughness:.46});
const stone=material('#676d63',{flatShading:true});
const lime=material('#8dcf98',{emissive:'#367d65',emissiveIntensity:.72});
const amber=material('#dd9e51',{emissive:'#733c13',emissiveIntensity:.68});
const plank=new T.BoxGeometry(1,1,1);
const armPortraits=['sword','longsword','greatsword','spear','bow','longbow','shield','ironshield'];
const scaleBox=(parent,mat,x,y,z,w,h,d)=>{
  const part=mesh(parent,plank,mat,x,y,z);part.scale.set(w,h,d);return part;
};
export const waypoints=[
  {id:'spawn',name:'海风起点',...gates[0]},
  {id:'temple',name:'云庭神殿',...gates[1]},
  ...frontierPortals,
  ...[village,brightForest,darkForest].map((area,i)=>{
    const x=area.x-5,z=area.z-7;
    return {id:['village','sunwood','shade'][i],name:area.name,x,z,y:terrain(x,z)};
  })
];
const people=[
  {id:'merchant',name:'商人 · 弥岚',x:village.x-5,z:village.z,home:[-8,-2],skin:'#bc8058',hair:'#442a24',clothes:'#866b3e',
    text:'风从海岸带来旅人，也带来交易。你可以在这里补箭、买武器或换一把钓鱼竿。'},
  {id:'historian',name:'研究者 · 塔临',x:village.x+4,z:village.z+2,home:[8,7],skin:'#d4aa80',hair:'#746e61',clothes:'#476777',
    text:'古王国的巡天队用石桥运送铸件。王都沉寂前，最后一批刻印被人藏进了三座山洞。'},
  {id:'guide',name:'村民 · 乔叶',x:village.x+2,z:village.z-5,home:[8,-2],skin:'#ca947d',hair:'#523722',clothes:'#526b3f',
    text:'晴杉林的树间还有小路，幽影林就深得多了。想继续远行，可以在这里选择今后随身的训练。'}
];
const chestSites=[
  ...frontierLoot,
  ...grounds.map((site,i)=>({id:site.id,name:site.name,x:site.x+1,z:site.z+3,guard:site.id+'-',loot:['spear','arrows','longsword','apple','greatsword'][i]})),
  ...caveSites.map((site,i)=>({id:'treasure-'+site.id,name:site.name,x:site.x,z:site.z+13,puzzle:site.id,guard:site.id+'-guard',loot:['ironshield','greatsword','longbow'][i],special:true})),
  ...skySatellites.map((site,i)=>({id:'treasure-'+site.id,name:site.name,x:site.x-3,z:site.z-2,y:site.y,loot:i===5?'longbow':'arrows',special:i===5})),
  {id:'mire-prize',name:'幽影遗藏',x:darkForest.x+6,z:darkForest.z+20,loot:'longbow',special:true},
  {id:'meadow-cache',name:'薄雾藏箱',x:-63,z:-38,loot:'apple'},
  {id:'sun-cache',name:'晴杉藏箱',x:brightForest.x+15,z:brightForest.z-12,loot:'berries'}
].map(c=>({...c,y:c.y??terrain(c.x,c.z)}));

export function makeActivities({scene,world,stateAt,say,active,clearInput,warp,cue,hurt}){
  let mapScale=1,mapX=0,mapZ=0,pinMode=false;
  let preference='ground',previewTalent=null,magicMode=false,held=null,job=null,serial=0;
  let magicClock=0,mapClock=0,actorClock=0;
  const travelModels=[],switches=[];
  let candidate=null;
  const dialog=$('realm-activity'),heading=$('activity-title'),body=$('activity-body');
  const residents=people.map(person=>{
    const model=hero(scene,{noGear:true,skin:person.skin,clothes:person.clothes,hair:person.hair});
    return {...person,model};
  });
  const boxes=chestSites.map(site=>{
    const g=joint(scene,site.x,site.y,site.z);
    scaleBox(g,wood,0,.25,0,.82,.5,.53);
    const lid=joint(g,0,.5,.245);
    scaleBox(lid,site.special?steel:wood,0,.074,-.245,.85,.19,.56);
    for(const x of [-.26,.26]){
      scaleBox(g,steel,x,.26,.277,.075,.47,.024);
      scaleBox(lid,steel,x,.08,-.245,.077,.20,.57);
    }
    scaleBox(g,steel,0,.35,.291,.14,.154,.03);
    return {...site,g,lid};
  });
  const movableSites=[...caveSites.filter(site=>site.puzzle!=='arrow'),
    {id:'ruin-metal',x:ruins.x-3,z:ruins.z+1,puzzle:'metal'},
    {id:'ice-weight',x:8.4,z:-579,puzzle:'lift'}];
  const pieces=movableSites.map(site=>{
    const x=site.x,z=site.z+3,y=terrain(x,z)+.58;
    const g=joint(scene,x,y,z);
    const part=scaleBox(g,site.puzzle==='push'?wood:site.puzzle==='metal'?steel:stone,0,0,0,1,1,1);
    part.material=part.material.clone();
    const outline=new T.LineSegments(new T.EdgesGeometry(plank),new T.LineBasicMaterial({color:'#75dcff'}));
    outline.scale.setScalar(1.035);outline.visible=false;g.add(outline);
    const ring=mesh(g,new T.TorusGeometry(.25,.024,5,18),lime,0,.02,-.523);
    const collider={id:site.id+'-movable',x,z,y:y+.5,w:1,d:1,h:1};
    world.solids.push(collider);
    return {site,x,y,z,g,part,ring,outline,collider,home:{x,y,z}};
  });
  const mossLight=new T.PointLight('#6af7e8',7,15,1.45);mossLight.visible=false;scene.add(mossLight);
  const rooms=caveSites.map(site=>{
    const g=joint(scene,site.x,0,site.z);
    function wall(x,z,w,d,h){
      const y=terrain(x,z)-.80;
      scaleBox(g,stone,x-site.x,y+h/2,z-site.z,w,h,d);
      world.solids.push({id:site.id+'wall',x,z,y:y+h,w,d,h});
    }
    for(const side of [-1,1]){
      for(let j=0;j<7;j++){
        const x=site.x+side*(4.65+Math.sin(j*1.9)*.28),z=site.z+1.1+j*2.3,y=terrain(x,z);
        const rock=mesh(g,new T.DodecahedronGeometry(1,0),stone,x-site.x,y+2,z-site.z);
        rock.scale.set(.91,3.9,1.65);rock.rotation.set(.13*Math.sin(j),j*.74,.12);
        world.solids.push({id:site.id+'wall',x,z,y:y+5.45,h:6.3,w:1.55,d:2.42});
        const moss=mesh(g,new T.IcosahedronGeometry(.24,0),lime,x-site.x-side*.72,y+.8+j%3*.55,z-site.z);
        moss.scale.set(.5,.9,1.7);
      }
      // Lighting stays baked into emissive geometry to avoid extra light passes on tablets.
      const x=site.x+side*2.72,z=site.z+5.5,y=terrain(x,z);
      scaleBox(g,wood,x-site.x,y+.68,z-site.z,.10,1.21,.10);
      mesh(g,new T.IcosahedronGeometry(.26,0),amber,x-site.x,y+1.40,z-site.z);
    }
    wall(site.x,site.z+16,10.6,.68,6.6);
    const roofY=terrain(site.x,site.z+8)+5.85;
    scaleBox(g,stone,0,roofY,8,10.4,.56,15.2);
    world.solids.push({id:site.id+'-roof',x:site.x,z:site.z+8,y:roofY+.28,w:10.4,d:15.2,h:.56});
    const doorPoint={x:site.x,z:site.z+10.5,y:terrain(site.x,site.z+10.5)};
    const door=scaleBox(scene,stone,doorPoint.x,doorPoint.y+1.6,doorPoint.z,9,4.6,.61);
    const doorCollider={id:site.id+'-door',x:doorPoint.x,z:doorPoint.z,y:doorPoint.y+3.2,h:4.6,w:9,d:.61};
    world.solids.push(doorCollider);

    const grit=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),stone,90),pebble=new T.Object3D();
    for(let i=0;i<90;i++){
      const x=Math.sin(i*4.31)*3.8,z=1+(i*3.493)%14;
      pebble.position.set(x,terrain(site.x+x,site.z+z)+.04,z);
      pebble.scale.set(.09+i%4*.035,.035+i%3*.02,.12);pebble.rotation.y=i;
      pebble.updateMatrix();grit.setMatrixAt(i,pebble.matrix);
    }
    g.add(grit);
    const plateX=site.x,plateZ=site.z+7.9;
    const pedestal={x:plateX,z:plateZ,y:terrain(plateX,plateZ)+(site.puzzle==='lift'?.98:0)};
    const plate=scaleBox(scene,steel,pedestal.x,pedestal.y+.09,pedestal.z,1.46,.18,1.46);
    if(site.puzzle==='lift'){
      scaleBox(scene,stone,plateX,pedestal.y-.49,plateZ,1.3,.98,1.3);
      world.solids.push({id:'echo-pedestal',x:plateX,z:plateZ,y:pedestal.y,w:1.3,d:1.3,h:.98});
    }
    const target=site.puzzle==='arrow'?{x:site.x+1.83,z:site.z+9.8,y:terrain(site.x+1.83,site.z+9.8)+1.52}:null;
    if(target){
      mesh(scene,new T.CylinderGeometry(.33,.33,.07,14),amber,target.x,target.y,target.z).rotation.x=Math.PI/2;
    }
    return {site,door,doorPoint,doorCollider,pedestal,plate,target};
  });
  const rune=joint(scene,ruins.x+2,terrain(ruins.x+2,ruins.z-3),ruins.z-3);
  const stones=[];
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3,x=rune.position.x+Math.sin(a)*1.9,z=rune.position.z+Math.cos(a)*1.9;
    const group=joint(scene,x,terrain(x,z),z);
    scaleBox(group,stone,0,.42,0,.44,.85,.44);
    const crest=mesh(group,new T.OctahedronGeometry(.28),amber,0,.89);
    stones.push({id:'rune-'+i,x,z,y:group.position.y,crest});
  }
  const fire=world.villageFire;
  for(const point of waypoints){
    const x=point.x+2.55,z=point.z;
    const y=point.id==='temple'?skyY:terrain(x,z);
    const altar=joint(scene,x,y,z);
    scaleBox(altar,stone,0,.26,0,.65,.52,.60);
    const key=mesh(altar,new T.OctahedronGeometry(.235),amber,.02,.65);
    switches.push({...point,x,y,z,key});
    // The two original portal models still animate in the base game.
    if(point.id==='spawn'||point.id==='temple')continue;
    const g=joint(scene,point.x,point.y,point.z);
    const plate=mesh(g,new T.CylinderGeometry(1.34,1.6,.22,12),stone,0,.015);
    const glyph=mesh(g,new T.TorusGeometry(1.08,.049,7,26),lime.clone(),0,.16);
    glyph.rotation.x=-Math.PI/2;travelModels.push({id:point.id,glyph});
  }
  const bob=mesh(scene,new T.SphereGeometry(.12,10,8),amber);bob.visible=false;
  const fishingLine=new T.Line(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(new Float32Array(6),3)),
    new T.LineBasicMaterial({color:'#dce7d2'}));
  fishingLine.frustumCulled=false;fishingLine.visible=false;scene.add(fishingLine);
  const cookingFood=Object.fromEntries(Object.keys(cookResult).map(kind=>{
    const item=world.item('cooking-only-'+kind,kind,0,0,0);
    world.seeds.splice(world.seeds.indexOf(item),1);
    item.g.visible=false;
    return [kind,item.g];
  }));

  function open(title){
    heading.textContent=title;body.replaceChildren();
    if(!dialog.open){clearInput();dialog.showModal();}
  }
  function line(msg){
    const p=document.createElement('p');p.textContent=msg;body.append(p);
  }
  function option(label,callback,disabled=false){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;button.disabled=disabled;
    button.onclick=callback;body.append(button);return button;
  }
  function showArm(button,kind){
    const i=armPortraits.indexOf(kind);
    if(i<0)return;
    const picture=document.createElement('span');
    picture.className='shop-portrait';picture.setAttribute('aria-hidden','true');
    picture.style.backgroundPosition=(-i*38)+'px 0';
    button.prepend(picture);
  }
  dialog.addEventListener('close',()=>{previewTalent=null;});
  function shop(selling=false){
    const s=stateAt();open(selling?'出售物品':'岚溪商店');
    line('金币 '+s.gold+' · 背包 '+s.bag.length+'/'+bagCapacity);
    option(selling?'购买物品':'出售物品',()=>shop(!selling));
    if(selling){
      for(const item of s.bag){
        const entry=catalog[item.kind];if(!entry?.price)continue;
        const price=Math.max(1,Math.floor(entry.price*.4*(item.durability==null?1:item.durability/30)));
        const row=option(entry.icon+' '+entry.name+' ×'+item.count+' · 卖 '+price+' 金',()=>{
          if(sellOne(s,item)){cue('trade');shop(true);}
        });
        showArm(row,item.kind);
      }
    }else{
      for(const kind of shopKinds){
        const entry=catalog[kind];
        const row=option(entry.icon+' '+entry.name+' · '+entry.price+' 金'+(entry.damage?' · 攻击 '+entry.damage+' · 耐久 30':'')+
          (entry.slot==='shield'?' · 耐久 30':''),()=>{
          if(tryBuy(s,kind,1,'bought-'+(++s.purchaseCount)))cue('trade');else say('金币不足或背包已满。');
          shop(false);
        },s.gold<entry.price);
        showArm(row,kind);
      }
    }
  }
  function talent(){
    const s=stateAt();open('选择天赋');
    if(s.talent){line('已选择 '+(s.talent==='ranger'?'游侠':'骑士'));return;}
    line('游侠穿轻便绿装，移动、挥击与拉弓速度提高 20%。');
    line('骑士穿绿色内衬和银甲，所有武器攻击力增加 1。');
    option('预览游侠',()=>{previewTalent='ranger';confirm.disabled=false;});
    option('预览骑士',()=>{previewTalent='knight';confirm.disabled=false;});
    const confirm=option('永久确认所选天赋',()=>{
      if(!previewTalent||s.talent)return;
      s.talent=previewTalent;dialog.close();cue('magic');say('已选择'+(s.talent==='ranger'?'游侠':'骑士'));
    },true);
  }
  function talk(person){
    open(person.name);line(person.text);
    if(person.id==='merchant')option('交易',()=>shop());
    if(person.id==='guide')option('了解天赋',talent);
  }
  function chest(site){
    const s=stateAt();
    if(site.puzzle&&!s.caveSolved.includes(site.puzzle)||site.id==='mire-prize'&&!s.slimeDefeated){
      say('箱锁与附近的机关相连。');return;
    }
    if(site.guard&&s.creatures.some(e=>e.id.startsWith(site.guard)&&e.hp>0)){say('先击败附近的守卫。');return;}
    const ready=s.chests[site.id];
    if(ready!=null&&(site.special||dayAt(s.time)<ready+3)){say('宝箱已经打开。');return;}
    const coins=site.special?54:18,count=site.loot==='arrows'?8:1;
    if(!addItem(s,site.loot,count,'chest-'+site.id+'-'+dayAt(s.time))){say('背包已满，宝箱未开启。');return;}
    s.chests[site.id]=dayAt(s.time);s.gold+=coins;
    say('宝箱 · '+names[site.loot]+' ×'+count+' · 金币 '+coins);cue('chest');
  }
  function activate(point){
    const s=stateAt(),templeOrder=['temple','spawn'].includes(point.id);
    if(templeOrder&&!s.portals){
      if(point.id==='temple'&&s.bossDefeated&&s.glider){
        s.templePrimed=true;cue('magic');say('神殿石阵已校准，首次落回地面后生效。');
      }else say('击败神殿守卫并携滑翔伞返回地面后，可启动石阵。');
      return;
    }
    if(!s.travel.includes(point.id)){
      s.travel.push(point.id);say(point.name+'传送阵已激活。');cue('magic');
    }
  }
  function waypoint(point){
    const s=stateAt();
    if(!s.travel.includes(point.id)){say('请先触碰旁边的刻印石。');return;}
    open('传送 · '+point.name);
    for(const destination of waypoints.filter(p=>p.id!==point.id&&s.travel.includes(p.id))){
      option(destination.name,()=>{dialog.close();warp(destination);cue('magic');});
    }
    if(s.travel.length<2)line('继续探索并激活其他传送阵。');
  }
  let extension=null,kingdomStory=null;
  function getMap(){
    open('世界地图');
    option('地面',()=>{preference='ground';mapScale=1;mapX=mapZ=0;getMap();});
    option('天空',()=>{preference='sky';mapScale=1;mapX=mapZ=0;getMap();});
    option('地底',()=>{preference='depth';mapScale=1;mapX=mapZ=0;getMap();});
    const canvas=document.createElement('canvas');canvas.width=340;canvas.height=275;
    canvas.setAttribute('aria-label','探索地图');body.append(canvas);drawMap(canvas);
    canvas.className='realm-map';
    option('＋',()=>{mapScale=Math.min(4,mapScale*1.3);drawMap(canvas);});
    option('−',()=>{mapScale=Math.max(.75,mapScale/1.3);drawMap(canvas);});
    const pin=option('放置标记',()=>{pinMode=!pinMode;pin.setAttribute('aria-pressed',String(pinMode));});
    option('清除此层标记',()=>{stateAt().mapPins=stateAt().mapPins.filter(p=>p.layer!==preference);drawMap(canvas);});
    let previous=null;
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);previous={x:e.clientX,y:e.clientY,drag:false};};
    canvas.onpointermove=e=>{
      if(!previous)return;
      const rect=canvas.getBoundingClientRect(),dx=e.clientX-previous.x,dy=e.clientY-previous.y;
      if(Math.abs(dx)+Math.abs(dy)>2)previous.drag=true;
      if(previous.drag&&!pinMode){mapX+=dx*canvas.width/rect.width;mapZ+=dy*canvas.height/rect.height;drawMap(canvas);}
      previous.x=e.clientX;previous.y=e.clientY;
    };
    canvas.onpointerup=e=>{
      if(previous&&!previous.drag&&pinMode&&stateAt().mapPins.length<30){
        const rect=canvas.getBoundingClientRect(),b=mapBounds();
        const x=((e.clientX-rect.left)/rect.width*canvas.width-mapX)/mapScale/canvas.width*b.w+b.x;
        const z=((e.clientY-rect.top)/rect.height*canvas.height-mapZ)/mapScale/canvas.height*b.h+b.z;
        stateAt().mapPins.push({x,z,layer:preference});drawMap(canvas);
      }
      previous=null;
    };
    canvas.onpointercancel=()=>{previous=null;};
    canvas.onwheel=e=>{e.preventDefault();mapScale=Math.min(4,Math.max(.75,mapScale*(e.deltaY<0?1.16:.86)));drawMap(canvas);};
    line('拖动地图可平移。虚线圈表示尚未恢复的记忆的大致范围。');
  }
  function cellKey(x,z,size){return Math.floor(x/size)+','+Math.floor(z/size);}
  function mapBounds(){
    if(preference==='sky')return {x:-87,z:-20,w:390,h:125,grid:6};
    if(preference==='depth')return {x:945,z:-260,w:550,h:520,grid:14};
    return {x:-910,z:-1570,w:1820,h:2480,grid:35};
  }
  function drawMap(canvas){
    const ctx=canvas.getContext('2d'),s=stateAt(),sky=preference==='sky';
    const under=preference==='depth';
    const bounds=mapBounds();
    const fx=x=>(x-bounds.x)/bounds.w*canvas.width,fz=z=>(z-bounds.z)/bounds.h*canvas.height;
    ctx.fillStyle='#334d55';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(mapX,mapZ);ctx.scale(mapScale,mapScale);
    for(let x=bounds.x;x<bounds.x+bounds.w;x+=bounds.grid){
      for(let z=bounds.z;z<bounds.z+bounds.h;z+=bounds.grid){
        const px=x+bounds.grid/2,pz=z+bounds.grid/2;
        const land=sky?([...skySatellites,{x:0,z:51,w:47,d:40}].some(c=>Math.abs(px-c.x)<c.w/2&&Math.abs(pz-c.z)<c.d/2)):coast(px,pz)<1;
        if(!land)continue;
        const known=s.exploration[preference+':'+cellKey(px,pz,bounds.grid)];
        ctx.fillStyle=known?(sky?'#acce8a':near({x:px,z:pz},darkForest,darkForest.radius)?'#456f52':
          below(px)?'#47737d':snowBlend(px,pz)>.25?'#c1dde6':lakeDistance(px,pz)<1?'#528d9a':redland(px,pz)>.22?'#c38661':'#83a569'):'#2b4750';
        ctx.fillRect(fx(x),fz(z),bounds.grid/bounds.w*canvas.width+1,bounds.grid/bounds.h*canvas.height+1);
      }
    }
    const marker=(p,color,label)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(fx(p.x),fz(p.z),3.7,0,6.28);ctx.fill();
      if(label){ctx.font='12px sans-serif';ctx.fillStyle='#fff4ce';ctx.fillText(label,fx(p.x)+6,fz(p.z)-3);}
    };
    for(const p of waypoints.filter(p=>s.travel.includes(p.id)&&(p.id==='temple'?'sky':below(p.x)?'depth':'ground')===preference))marker(p,'#80edf5',p.name);
    if(!sky){
      for(const p of [village,brightForest,darkForest,ruins,...caveSites,...frontierPortals].filter(p=>below(p.x)===under)){
        if(s.discoveries.includes(p.name))marker(p,'#e8ddad',p.name);
      }
    }
    for(const box of boxes)if(s.discoveries.includes(box.id)&&sky===(box.y>=16))marker(box,'#daaa6e','');
    if(preference===(below(s.x)?'depth':skyLayer(s.x,s.y,s.z)?'sky':'ground')){
      ctx.save();ctx.translate(fx(s.x),fz(s.z));ctx.rotate(-s.yaw);
      ctx.fillStyle='#ffcf65';ctx.beginPath();ctx.moveTo(0,7);ctx.lineTo(-4,-4);ctx.lineTo(4,-4);ctx.fill();ctx.restore();
    }
    for(const p of s.mapPins.filter(p=>p.layer===preference))marker(p,'#ff9370','◆');
    if(preference==='ground'&&s.memories.length===8)marker(castle,'#efd681','湖心城堡');
    ctx.strokeStyle='#edddb3';ctx.setLineDash([3,3]);
    for(const m of memories.filter(m=>m.layer===preference&&!s.memories.includes(m.id))){
      const grid=preference==='sky'?18:preference==='ground'?70:35;
      const x=Math.floor(m.x/grid)*grid+grid/2,z=Math.floor(m.z/grid)*grid+grid/2;
      ctx.beginPath();ctx.ellipse(fx(x),fz(z),Math.max(6,grid/bounds.w*canvas.width*.63),Math.max(6,grid/bounds.h*canvas.height*.66),0,0,7);ctx.stroke();
    }
    ctx.setLineDash([]);
    const goal=kingdomStory?.quest().x!=null?kingdomStory.quest():extension?.quest();
    if(goal&&(below(goal.x)?'depth':goal.z===46?'sky':'ground')===preference)marker(goal,'#ff993f','目标');
    ctx.restore();
  }
  function restOrCook(site){
    open('火堆');
    option('休息至次日早晨',()=>{
      dialog.close();site.rest();
    });
    line('选一种食材烤制。');
    for(const [kind,result] of [...Object.entries(cookResult),['glowFruit',null]]){
      const s=stateAt(),item=s.bag.find(i=>i.kind===kind);
      option((result?names[kind]+' → '+names[result]:'将幽光果放入火焰')+(item?' · '+item.count:''),()=>{
        let count=1;
        function quantities(){
          open('烤制 '+names[kind]);
          line('持有 '+item.count+' 个 · 选中 '+count+' 个。'+
            (result?'烤制后每个恢复 '+catalog[result].health/2+' 颗心。':'没有烤制品。接触火焰会爆裂。'));
          option('− 减少数量',()=>{count--;quantities();},count<=1);
          option('+ 增加数量',()=>{count++;quantities();},count>=Math.min(5,item.count));
          option('确认烧制',()=>{
            if(result&&s.bag.length>=bagCapacity&&item.count>count&&!s.bag.some(i=>i.kind===result)){
              say('需要为烤制品腾出一格背包。');return;
            }
            dialog.close();
            const duration=2+count*.4;
            job={kind:'cook',start:s.time,end:s.time+duration,item:result,ingredient:kind,source:item.id,site,count};
            cue('cook');say('正在烤制 '+count+' 个'+names[kind],duration);
          });
        }
        quantities();
      },!item);
    }
  }
  function fish(){
    const s=stateAt();
    if(job?.kind==='fish'){
      if(s.time>=job.bite&&s.time<=job.end){
        if(addItem(s,'fish',1,'fish-'+(++serial)))say('钓到一条鱼。');
        else say('背包已满，鱼被放回湖里。');
      }else say('鱼还没咬钩，重新抛竿试试。');
      job=null;cue('fish');return;
    }
    const x=T.MathUtils.lerp(s.x,lake.x,.18),z=T.MathUtils.lerp(s.z,lake.z,.18);
    job={kind:'fish',start:s.time,bite:s.time+2.8+x%1,end:s.time+4.45+x%1,x,z,origin:{x:s.x,z:s.z},signaled:false};
    cue('fish');say('鱼漂下沉时立即收竿。');
  }
  function positionPiece(piece,x,y,z){
    piece.g.position.set(x,y,z);Object.assign(piece.collider,{x,y:y+.5,z});
    stateAt().movables[piece.site.id]={x,y,z};
  }
  function release(){held=null;magicMode=false;candidate=null;}
  function toggleMagic(){
    const s=stateAt();if(!active()||!s.magic||job)return;
    if(magicMode){release();return;}
    magicMode=true;cue('magic');
  }
  function resetPiece(piece){positionPiece(piece,piece.home.x,piece.home.y,piece.home.z);}
  function finishPuzzle(id){
    const s=stateAt();
    if(s.caveSolved.includes(id))return;
    s.caveSolved.push(id);cue('chest');say('刻印亮起，石门正在开启。');
  }
  function arrowImpact(from,to){
    const ray=new T.Line3(from,to);
    for(const room of rooms){
      if(!room.target||stateAt().caveSolved.includes(room.site.id))continue;
      const point=new T.Vector3(room.target.x,room.target.y,room.target.z),hit=new T.Vector3();
      ray.closestPointToPoint(point,true,hit);
      if(hit.distanceTo(point)<.33){finishPuzzle(room.site.id);return true;}
    }
    return false;
  }
  function getInteraction(mode,rest,shooting){
    const s=stateAt();
    if(held)return {label:'释放物体',run:release};
    if(magicMode)return candidate?{label:'抓取',run:()=>{held=candidate;cue('magic');}}:null;
    if(mode!=='ground'||shooting)return null;
    if(job?.kind==='fish')return {label:'收竿',run:fish};
    if(job)return null;
    const extra=extension?.interact();if(extra)return extra;
    const d=(p,r)=>near(s,p,r)&&Math.abs(s.y-(p.y??terrain(p.x,p.z)))<2.0;
    const p=residents.find(n=>n.model.root.visible&&d({x:n.model.root.position.x,z:n.model.root.position.z,y:n.model.root.position.y},1.65));
    if(p)return {label:'与'+p.name.split(' · ')[1]+'对话',run:()=>talk(p)};
    const runeSwitch=switches.find(p=>d(p,1.22)&&!s.travel.includes(p.id));
    if(runeSwitch)return {label:'触碰石阵刻印',run:()=>activate(runeSwitch)};
    const point=waypoints.find(p=>d(p,1.85));
    if(point)return {label:s.travel.includes(point.id)?'传送':'检查石阵',run:()=>waypoint(point)};
    const site=[campfire,fire].find(p=>d(p,2.48));
    if(site)return {label:'火堆',run:()=>restOrCook({...site,rest})};
    if(s.bag.some(i=>i.kind==='rod')&&lakeDistance(s.x,s.z)>1.01&&lakeDistance(s.x,s.z)<1.22){
      return {label:'钓鱼',run:fish};
    }
    const c=boxes.find(c=>d(c,1.55));
    if(c)return {label:'检查宝箱',run:()=>chest(c)};
    const crest=stones.find(p=>d(p,1.65));
    if(crest&&!s.magic)return {label:'点亮刻印',run:()=>{
      s.runes??=[];if(!s.runes.includes(crest.id))s.runes.push(crest.id);
      if(s.runes.length===3){s.magic=true;cue('magic');say('三枚刻印共鸣。已解锁隔空移物。',5);}
      else say('已点亮 '+s.runes.length+'/3 枚刻印');
    }};
    const piece=pieces.find(p=>!p.collider.disabled&&d(p.collider,1.7)&&!s.caveSolved.includes(p.site.id));
    if(piece&&piece.site.puzzle==='push')return {label:'推木箱',run:()=>{
      const a=Math.atan2(piece.collider.x-s.x,piece.collider.z-s.z);
      const x=piece.collider.x+Math.sin(a)*.85,z=piece.collider.z+Math.cos(a)*.85;
      if(world.solids.some(c=>c!==piece.collider&&!c.disabled&&Math.abs(c.x-x)<(c.w??c.r*2)/2+.4&&Math.abs(c.z-z)<(c.d??c.r*2)/2+.4&&c.y>terrain(x,z)+.3&&c.y-c.h<terrain(x,z)+.9))return;
      positionPiece(piece,x,terrain(x,z)+.52,z);cue('trade');
    }};
    if(piece)return {label:s.magic?'抓取机关石块':'检查机关石块',run:()=>{
      if(!s.magic){say('前往地面古代遗迹，点亮三枚刻印以解锁隔空移物。',5);return;}
      candidate=held=piece;magicMode=true;cue('magic');
    }};
    const entryReset=pieces.find(p=>p.site.puzzle!=='metal'&&!s.caveSolved.includes(p.site.id)&&
      d({x:p.site.x+1.25,z:p.site.z-1.1},1.3));
    if(entryReset)return {label:'复位洞穴机关',run:()=>{resetPiece(entryReset);say('机关物件已回到原位。');}};
    return null;
  }
  function update(dt,dir,camera,canPlace){
    const s=stateAt();magicClock+=dt;mapClock+=dt;actorClock+=dt;
    if(mapClock>.35){
      mapClock=0;const level=below(s.x)?'depth':skyLayer(s.x,s.y,s.z)?'sky':'ground',size=level==='depth'?14:level==='sky'?6:35;
      const reach=s.y>16?2:Math.max(0,Math.min(2,Math.floor((s.y-7)/2.5)));
      for(let x=-reach;x<=reach;x++)for(let z=-reach;z<=reach;z++){
        s.exploration[level+':'+cellKey(s.x+x*size,s.z+z*size,size)]=true;
      }
      for(const box of boxes){
        if((level==='sky')===(box.y>=16)&&near(s,box,3.25)&&!s.discoveries.includes(box.id))s.discoveries.push(box.id);
      }
      if(level==='sky'){
        for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)s.exploration['ground:'+cellKey(s.x+x*35,s.z+z*35,35)]=true;
      }
      if(level!=='sky')for(const p of [village,brightForest,darkForest,ruins,...caveSites,...frontierPortals]){
        if(near(s,p,p.radius??8)&&!s.discoveries.includes(p.name))s.discoveries.push(p.name);
      }
    }
    if(actorClock>.14){
      const night=s.time%1200>925||s.time%1200<220;
      for(const [i,n] of residents.entries()){
        const pos=n.model.root.position;
        const x=night?village.x+n.home[0]:n.x+Math.sin(s.time*.24+i)*1.6;
        const z=night?village.z+n.home[1]:n.z+Math.cos(s.time*.24+i)*1.3;
        const dx=x-pos.x,dz=z-pos.z,d=Math.hypot(dx,dz);
        if(d>.07){
          const step=Math.min(1,actorClock*2.25/d);
          pos.x+=dx*step;pos.z+=dz*step;
          n.model.root.rotation.y=Math.atan2(dx,dz);
        }
        pos.y=terrain(pos.x,pos.z);
        n.model.root.visible=near(s,pos,39)&&(!night||d>.45);
        if(n.model.root.visible){
          pose(n.model,{mode:'ground',speed:d>.1?1.4:0,stride:s.time*.66,action:'',turn:0,pitch:0,phase:0},actorClock);
        }
      }
      actorClock=0;
    }
    if(magicMode&&!held){
      const forward=new T.Vector3();camera.getWorldDirection(forward);
      const ray=new T.Ray(camera.position,forward);
      const pointer=new T.Vector3();
      candidate=pieces.filter(piece=>!piece.collider.disabled&&!s.caveSolved.includes(piece.site.id))
        .find(p=>near(s,p.collider,12)&&ray.distanceSqToPoint(p.g.position)<.72&&
          ray.closestPointToPoint(p.g.position,pointer).distanceTo(p.g.position)<.86)??null;
    }
    if(held){
      const x=held.g.position.x+dir.x*dt*2.6,z=held.g.position.z+dir.z*dt*2.6;
      const n=held.g.position,y=T.MathUtils.clamp(n.y+dir.lift*dt*2.25,terrain(x,z)+.5,terrain(x,z)+3.6);
      if((!near(s,{x,z},.77)||Math.abs(y-s.y-1)>.99)&&canPlace(x,y,z,held.collider)&&Math.hypot(x-held.home.x,z-held.home.z)<9)positionPiece(held,x,y,z);
    }
    for(const p of pieces){
      if(p.site.id==='ice-weight'){
        p.collider.disabled=!s.frontier.melt;
        p.g.visible=s.frontier.melt&&near(s,p.collider,75);
        if(p.collider.disabled)continue;
        if(p!==held&&near(p.collider,{x:14.6,z:-582},.65)&&Math.abs(p.g.position.y-26.56)<.4&&!s.frontier.plate){
          s.frontier.plate=true;cue('chest');say('石块压下机关，第一扇门已经打开。');
        }
      }
      if(p!==held){
        const n=p.g.position;
        const room=rooms.find(r=>r.site.id===p.site.id),plate=room?.pedestal;
        const target=plate&&near(n,plate,.65)&&n.y>=plate.y+.43?plate.y+.56:terrain(n.x,n.z)+.52;
        if(n.y>target+.02)positionPiece(p,n.x,Math.max(target,n.y-dt*3.8),n.z);
        if(plate&&near(n,plate,.60)&&Math.abs(n.y-plate.y-.56)<.30)finishPuzzle(p.site.id);
      }
      p.outline.visible=p===held||candidate===p;
      p.part.material.emissive.set(p===held?'#318be8':candidate===p?'#234879':'#000');
      p.ring.scale.setScalar(p===held?1.15+Math.sin(magicClock*8)*.14:1);
    }
    const nearbyRoom=rooms.find(r=>near(s,r.site,19));
    mossLight.visible=Boolean(nearbyRoom);
    if(nearbyRoom){
      const {x,z}=nearbyRoom.site;
      mossLight.position.set(x,terrain(x,z+6)+3.25,z+6);
    }
    for(const r of rooms){
      const solved=s.caveSolved.includes(r.site.id),height=r.doorPoint.y+1.6;
      r.door.position.y=T.MathUtils.damp(r.door.position.y,height+(solved?3.4:0),3.3,dt);
      r.doorCollider.disabled=r.door.position.y>height+1.7;
    }
    for(const c of boxes){
      const day=s.chests[c.id],opened=day!=null&&(c.special||dayAt(s.time)<day+3);
      c.lid.rotation.x=T.MathUtils.damp(c.lid.rotation.x,opened?-1.33:0,5,dt);
      c.g.visible=near(s,c,58);
    }
    for(const p of switches)p.key.material=s.travel.includes(p.id)?lime:amber;
    for(const p of travelModels)p.glyph.material.emissiveIntensity=s.travel.includes(p.id)?1.75:.1;
    for(const crest of stones)crest.crest.material= s.runes?.includes(crest.id)?lime:amber;
    bob.visible=fishingLine.visible=job?.kind==='fish';
    for(const [kind,g] of Object.entries(cookingFood))g.visible=job?.kind==='cook'&&job.ingredient===kind;
    if(job?.kind==='fish'){
      const cast=Math.min(1,(s.time-job.start)/.42);
      bob.position.set(T.MathUtils.lerp(job.origin.x,job.x,cast),
        lake.y+(s.time>=job.bite?-.16:.075+Math.sin(s.time*4)*.038)+Math.sin(cast*Math.PI)*.82,
        T.MathUtils.lerp(job.origin.z,job.z,cast));
      const positions=fishingLine.geometry.attributes.position;
      positions.setXYZ(0,s.x,s.y+1.47,s.z);positions.setXYZ(1,...bob.position.toArray());
      positions.needsUpdate=true;
      if(!near(s,job.origin,2.25))job=null;
      else if(s.time>job.end){job=null;say('鱼已经游走。');}
      else if(!job.signaled&&s.time>=job.bite){job.signaled=true;cue('fish');say('鱼咬钩了！现在收竿。',1.8);}
    }else if(job?.kind==='cook'){
      const food=cookingFood[job.ingredient];
      if(food){food.position.set(job.site.x,job.site.y+.73,job.site.z);food.rotation.y=s.time*5;}
      if(s.time>=job.end){
        const ingredient=s.bag.find(item=>item.id===job.source);
        const room=!job.item||s.bag.length<bagCapacity||ingredient?.count===job.count||s.bag.some(item=>item.kind===job.item);
        if(!ingredient||ingredient.count<job.count||!room)say('食材或背包空间不足。');
        else{
          for(let i=0;i<job.count;i++)consume(s,ingredient);
          if(job.item){
            addItem(s,job.item,job.count,'cooked-'+(++serial));say('已烤制 '+names[job.item]);
          }else{
            extension?.flash(job.site.x,job.site.y+.62,job.site.z,'#69dfff');
            cue('slime');hurt(1);say('幽光果遇火爆裂。');
          }
        }
        job=null;cue('cook');
      }
    }
    $('magic-up').hidden=$('magic-down').hidden=!held;
    $('activity-progress').hidden=job?.kind!=='cook';
    if(job?.kind==='cook')$('activity-progress').value=T.MathUtils.clamp((s.time-job.start)/(job.end-job.start),0,1);
  }
  function reset(s){
    magicMode=false;candidate=null;held=null;job=null;previewTalent=null;
    for(const [i,n] of residents.entries()){
      n.model.root.position.set(n.x,terrain(n.x,n.z),n.z);
      n.model.root.visible=false;n.atHome=false;
    }
    for(const p of pieces){const pos=s.movables[p.site.id]??p.home;positionPiece(p,pos.x,pos.y,pos.z);}
    for(const room of rooms)room.doorCollider.disabled=s.caveSolved.includes(room.site.id);
  }
  $('realm-map').onclick=()=>{if(active())getMap();};
  $('magic').onpointerdown=e=>{e.preventDefault();toggleMagic();};
  $('magic').onclick=e=>{if(e.detail===0)toggleMagic();};
  const lifts=new Set();
  for(const [id,value] of [['magic-up',1],['magic-down',-1]]){
    const button=$(id);
    button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);lifts.add(value);};
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>lifts.delete(value);
  }
  return {attachStory(system){kingdomStory=system;},attach(system){extension=system;},dialogs:{open,line,option,close:()=>dialog.close()},update,getInteraction,arrowImpact,reset,release,toggleMagic,restOrCook,
    lift:()=>Number(lifts.has(1))-Number(lifts.has(-1)),holds:()=>Boolean(held),aiming:()=>magicMode,
    outfit:()=>previewTalent??stateAt().talent,previewing:()=>Boolean(previewTalent),
    workPose:()=>job?.kind??(held?'magic':null),area:()=>areaName(stateAt().x,stateAt().z)};
}
