import {makeTerritoryBattle,maxHealth} from './territory-battle.js';
import {updateSeason,seasonNames} from './seasons.js';
import * as T from '../forest-survival/three.module.js';
import {allTalents,talents,modes,gameClock,loadSlot,saveSlot,upgradeSave} from './saves.js?v=5';
import {freezeLake,islandRadius,lakeRadius,islandDen,camps,entryPoints,mountainCave,grassCave,deepWater,waterDepth,rockFace,distanceFromCenter} from './regions.js?v=5';
import {createPredators} from './predators.js?v=5';
import {makeMinimap} from './minimap.js?v=5';
import {makeCat,poseCat} from './models.js?v=5';
import {bridge,highGround,radius,branchPoint,creek,waterFloor,branchSurface,bushAt,buildForest,den,inBridge,inWater,inside,river,setupBranches} from './forest.js?v=5';
import {makeClan,hurt} from './clan.js?v=5';
import {createWildlife,preyCount,preyNames} from './wildlife.js?v=5';

const $=id=>document.getElementById(id);
const C={speed:4.5,stealth:1.2,day:600,night:420,loss:5/60,heal:10/60,respawn:60,attackRange:2,attackGap:.7,foxSpeed:2.2};
const renderer=new T.WebGLRenderer({antialias:true});
const quality=$('quality');
const territoryBattle=makeTerritoryBattle({renderer,tell,save:()=>saveGame()});
const touchScreen=matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio,touchScreen?1.2:1.5));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
$('scene').append(renderer.domElement);

const scene=new T.Scene(), camera=new T.PerspectiveCamera(55,1,.1,105);
const daySky=new T.Color('#becdb7'), nightSky=new T.Color('#344757');
scene.background=daySky.clone();
scene.fog=new T.Fog(daySky,24,62);
const sun=new T.DirectionalLight('#ffe4b2',2.25);
sun.position.set(-16,28,-8);
sun.castShadow=true;
const shadowResolution=touchScreen?1024:1536;
sun.shadow.mapSize.set(shadowResolution,shadowResolution);
Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:.5,far:100});
sun.shadow.normalBias=.07;
sun.shadow.bias=-.0002;
const skyLight=new T.HemisphereLight('#e0ebdb','#777253',1.72);
const bounce=new T.DirectionalLight('#dbe1bd',.36);
bounce.position.set(9,8,12);
scene.add(sun,skyLight,bounce);
const skyTop=new T.Color('#91b4be'), skyDusk=new T.Color('#17253d');
const skyDome=new T.Mesh(new T.SphereGeometry(74,28,14),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{horizon:{value:scene.background},zenith:{value:skyTop.clone()}},
  vertexShader:'varying vec3 heightDirection; void main(){heightDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform vec3 horizon; uniform vec3 zenith; varying vec3 heightDirection;
    void main(){
      float high=smoothstep(-0.05,0.63,normalize(heightDirection).y);
      gl_FragColor=vec4(mix(horizon,zenith,high),1.0);
      #include <colorspace_fragment>
    }`
}));
skyDome.renderOrder=-1;
scene.add(skyDome);

const obstacles=[];
const trees=[[-12,-4],[9,-10],[12,13],[-25,-9],[-29,20],[-28,28],[-4,17],[18,18],[31,6],[29,-19],[12,-28],[0,62]].map(([x,z])=>({x,z,leaves:[],branches:[]}));
const branches=setupBranches(trees);
const trunk={height:12,rootRadius:.7,topRadius:.35};
const climbTop=trunk.height-.9,treeFoot=1.3;
const spawn={x:-15,z:-18.5};
const forest=buildForest(scene,trees,branches,obstacles);
const flakes=new Float32Array(2700);
for(let i=0;i<flakes.length;i+=3){
  flakes[i]=(Math.random()-.5)*40;
  flakes[i+1]=Math.random()*22;
  flakes[i+2]=(Math.random()-.5)*40;
}
const snowGeometry=new T.BufferGeometry();
snowGeometry.setAttribute('position',new T.BufferAttribute(flakes,3));
const snow=new T.Points(snowGeometry,new T.PointsMaterial({color:'#eff8ff',size:.085,transparent:true,opacity:.78,depthWrite:false}));
snow.frustumCulled=false;
snow.visible=false;
scene.add(snow);
const fox=makeCat(scene,'tabby','#c69c53',true);
fox.g.visible=false;

const obstacleCells=new Map(), cellWidth=4;
for(const obstacle of obstacles){
  const key=Math.floor(obstacle.x/cellWidth)+','+Math.floor(obstacle.z/cellWidth);
  if(!obstacleCells.has(key))obstacleCells.set(key,[]);
  obstacleCells.get(key).push(obstacle);
}
function legal(x,z){
  if(distanceFromCenter(x,z)>=radius)return false;
  const cx=Math.floor(x/cellWidth),cz=Math.floor(z/cellWidth);
  for(let ix=cx-1;ix<=cx+1;ix++)for(let iz=cz-1;iz<=cz+1;iz++){
    const nearby=obstacleCells.get(ix+','+iz);
    if(nearby?.some(o=>(x-o.x)**2+(z-o.z)**2<(o.r+.4)**2))return false;
  }
  return true;
}
const wildlife=createWildlife({scene,trees,branches,foxModel:fox,legal,constants:C});
const predators=createPredators(scene,legal,C.day,C.night);
const minimap=makeMinimap($('minimap'));
let currentMode='survival',currentSlot=0,running=false,swimming=false,rockClimb=null,manualDive=false,diveReleased=true;
const has=talent=>Boolean(state?.talents.includes(talent));
const maxClimb=()=>has('tree')?climbTop:4.25;
const clan=makeClan({scene,trees,branches,legal,wildlife,tell});
let pounce=null,sleepBlend=0;
let cat=makeCat(scene), state=null, playing=false, stealth=false, yaw=.28, pitch=.45;
let jump=0,vertical=0,climb=null,branch=null,airborne=false,bank={...spawn},stride=0;
let action='',actionTime=0,actionLength=1,cool=0,notice=0;
function catInfo(){
  const tree=trees[branch?.tree];
  const atTrunk=Boolean(climb)||(tree&&Math.hypot(state.x-tree.x,state.z-tree.z)<1.60);
  return {x:state.x,z:state.z,height:jump,ground:highGround(state.x,state.z),stealth,running,swimming,climbing:Boolean(climb||rockClimb),atTrunk,
    hidden:stealth&&!airborne&&jump-highGround(state.x,state.z)<.5&&Boolean(bushAt(state.x,state.z)),
    branch:airborne?undefined:branch?.id};
}

function fresh(){
  const origin=currentMode==='survival'?'forest':$('origin').value;
  const camp=camps[origin];
  const clan=currentMode==='clan'?{
    name:'',campId:origin,pile:[],herbs:{silk:0,gold:0},day:-1,gathered:{},loners:[],
    members:['warrior','warrior','healer'].map((role,i)=>({
      id:'founder-'+i,name:['松风','叶影','溪羽'][i],role,task:'hunt',
      x:camp.nest.x+i*.75,z:camp.nest.z,coat:['tabby','black','white'][i],
      eyes:'#8dbf68',talent:allTalents[Math.floor(Math.random()*allTalents.length)],hp:100,hunger:100
    }))
  }:undefined;
  return {name:$('name').value.trim()||'松叶',coat:$('coat').value,eyes:$('eyes').value,sex:$('sex').value,clan,...(clan?camp.entry:entryPoints[origin]),
    mode:currentMode,origin,clock:0,talents:currentMode==='explore'?[...allTalents]:
      [...$('talents').querySelectorAll('input:checked')].map(input=>input.value),
    hp:100,hunger:100,thirst:100,time:0,prey:Array.from({length:preyCount},(_,i)=>wildlife.newPrey(i)),
    drops:[],fox:null,foxNight:-1,version:5};
}

function applySeason(){
  updateSeason(state);
  const frozen=state.season===3;
  freezeLake(frozen);
  forest.ice.visible=frozen;
  forest.lake.visible=!frozen;
  forest.winter.value=Number(frozen);
  snow.visible=state.snowing;
  $('season-status').textContent=seasonNames[state.season]+(state.snowing?' · 下雪':' · 晴');
}
function start(s){
  const originalVersion=s.version;
  s=upgradeSave(s);
  state=s;
  applySeason();
  $('season-row').hidden=s.mode!=='explore';
  $('season-picker').value=s.fixedSeason??'auto';
  if(!s.talents)s.talents=['run','tree'];
  // Re-seat characters saved on trees whose V3 locations moved off the lake.
  const legacyTree=s.climb?.tree??(s.branch!=null?branches[s.branch]?.tree:null);
  if(originalVersion<4&&legacyTree!=null&&[5,6,7,10].includes(legacyTree)){
    const tree=trees[legacyTree];
    if(s.climb){s.x=tree.x+Math.sin(s.climb.angle);s.z=tree.z+Math.cos(s.climb.angle);}
    else{
      const point=branchPoint(trees,branches[s.branch],.13);
      Object.assign(s,{x:point.x,z:point.z,height:point.y});
    }
  }
  if((!s.climb&&!legal(s.x,s.z))||deepWater(s.x,s.z)&&!has('swim')){
    const point=s.bank&&legal(s.bank.x,s.bank.z)&&!inWater(s.bank.x,s.bank.z)?s.bank:entryPoints[s.origin??'forest'];
    Object.assign(s,point,{branch:null,climb:null,height:highGround(point.x,point.z),airborne:false});
  }
  if(s.x===-15&&s.z===-19)Object.assign(s,spawn);
  cat.herbCargo?.removeFromParent();
  const oldCat=cat.g;
  scene.remove(oldCat);
  oldCat.traverse(child=>{
    child.geometry?.dispose();
    if(child.material&&!child.material.vertexColors)child.material.dispose();
  });
  cat=makeCat(scene,s.coat,s.eyes);
  wildlife.normalize(s);
  clan.init(s,cat);
  predators.init(s);
  territoryBattle.init(s,defeated=>{
    if(!defeated)return;
    jump=highGround(s.x,s.z);branch=null;climb=null;airborne=false;
    tell('族长已回到营地，等待医药猫治疗');
  });
  running=Boolean(s.running);swimming=Boolean(s.swimming)&&deepWater(s.x,s.z);
  rockClimb=s.rockClimb??null;manualDive=Boolean(s.manualDive);diveReleased=s.diveReleased??true;
  pounce=null;sleepBlend=0;
  const entry=s.climb;
  climb=entry&&trees[entry.tree]?{...entry}:null;
  branch=branches[s.branch]??null;
  const ground=inBridge(s.x,s.z)?bridge.height:highGround(s.x,s.z);
  const lakeDistance=distanceFromCenter(s.x,s.z);
  const onIce=s.season===3&&lakeDistance>islandRadius&&lakeDistance<lakeRadius;
  jump=onIce?Math.max(ground,s.height??ground):climb?.height??s.height??ground;
  bank=s.bank??(!inWater(s.x,s.z)?{x:s.x,z:s.z}:{...spawn});
  airborne=Boolean(s.airborne)&&!climb;
  vertical=airborne?s.vertical??0:0;
  stealth=Boolean(s.stealth);
  yaw=s.yaw??0;
  stride=0;
  action='';actionTime=0;cool=0;
  playing=true;
  s.heightLive=jump;
  cat.g.position.set(s.x,jump,s.z);
  updateClimbPose();
  $('crouch').textContent=stealth?'站起':'潜行';
  $('run').textContent=running?'行走':'奔跑';
  $('run').setAttribute('aria-pressed',String(running));
  for(const id of ['controls','hud','gear','rename-row','save','minimap','exit-game'])$(id).hidden=false;
  $('menu').hidden=true;
  updateHud();
}

function tell(message){$('notice').textContent=message;notice=3;}
function active(){return playing&&!document.querySelector('dialog[open]');}
function beginAction(kind,duration){action=kind;actionTime=actionLength=duration;}
clan.onSocial(beginAction);

export function openGame({mode,slot,resume}){
  currentMode=mode;
  currentSlot=slot;
  const snapshot=resume?loadSlot(localStorage,mode,slot):fresh();
  if(!snapshot)throw new Error('Saved game unavailable');
  start(snapshot);
}
$('settings').onclick=$('gear').onclick=()=>{
  $('rename-row').hidden=!playing;
  $('save').hidden=!playing;
  $('exit-game').hidden=!playing;
  if(state)$('rename').value=state.name;
  $('options').showModal();
};
$('close').onclick=()=>$('options').close();
$('rename').onchange=()=>{
  if(!state)return;
  state.name=$('rename').value.trim()||state.name;
  $('rename').value=state.name;
  updateHud();
};
function saveGame(automatic=false){
  if(!state||!playing)return;
  try{
    const snapshot={...state,climb,branch:branch?.id??null,height:jump,airborne,vertical,bank,stealth,yaw,
      running,swimming,rockClimb,manualDive,diveReleased,version:5};
    saveSlot(localStorage,currentMode,currentSlot,snapshot);
    tell(automatic?'新的一天 · 已自动存档':'游戏已保存');
    return true;
  }catch{tell('保存失败，请检查浏览器存储空间');}
}
$('season-picker').onchange=()=>{
  if(state?.mode!=='explore')return;
  const value=$('season-picker').value;
  state.fixedSeason=value==='auto'?null:Number(value);
  applySeason();
  if(deepWater(state.x,state.z)&&jump<=.2)swimming=true;
};
$('save').onclick=()=>saveGame();
$('exit-game').onclick=()=>{
  $('options').close();playing=false;
  for(const id of ['controls','hud','gear','minimap','manage-clan','camp-hint','bleeding','climb-help'])$(id).hidden=true;
  $('menu').hidden=false;yaw=.28;pitch=.45;cat.g.position.set(0,0,0);cat.g.rotation.set(0,0,0);
  freezeLake(false);forest.winter.value=0;forest.ice.visible=false;forest.lake.visible=true;snow.visible=false;
  clan.preview(false);swimming=false;forest.beams.visible=false;
};
$('revive').onclick=()=>{
  $('death').close();
  const point=entryPoints[state.origin??'forest'];
  Object.assign(state,{...point,hp:maxHealth(state),hunger:100,thirst:100,bleeding:false});
  bank={...point};jump=highGround(point.x,point.z);vertical=0;climb=null;branch=null;airborne=false;swimming=false;rockClimb=null;state.diveTime=0;
  $('jump').disabled=false;
};
$('restart').onclick=()=>{$('death').close();$('creator').showModal();};

let keys={},stick={x:0,y:0},drag=null;
window.onkeydown=e=>{if(!/INPUT|SELECT/.test(e.target.tagName))keys[e.code]=true;};
window.onkeyup=e=>keys[e.code]=false;
function resetStick(){
  stick={x:0,y:0};
  $('stick').firstChild.style.transform='';
}
window.onblur=()=>{keys={};drag=null;resetStick();};
$('stick').onpointerdown=e=>{$('stick').setPointerCapture(e.pointerId);moveStick(e);};
function moveStick(e){
  if(!e.buttons)return;
  const r=$('stick').getBoundingClientRect();
  stick.x=T.MathUtils.clamp((e.clientX-r.x-r.width/2)/45,-1,1);
  stick.y=T.MathUtils.clamp((e.clientY-r.y-r.height/2)/45,-1,1);
  $('stick').firstChild.style.transform=`translate(${stick.x*30}px,${stick.y*30}px)`;
}
$('stick').onpointermove=moveStick;
$('stick').onpointerup=$('stick').onpointercancel=$('stick').onlostpointercapture=resetStick;
renderer.domElement.onpointerdown=e=>{
  if(!playing)return;
  drag={x:e.clientX,y:e.clientY,pointer:e.pointerId};
  renderer.domElement.setPointerCapture(e.pointerId);
};
renderer.domElement.onpointermove=e=>{
  if(drag?.pointer!==e.pointerId)return;
  yaw-=(e.clientX-drag.x)*.008;
  pitch=T.MathUtils.clamp(pitch+(e.clientY-drag.y)*.004,.15,1.1);
  drag.x=e.clientX;drag.y=e.clientY;
};
renderer.domElement.onpointerup=renderer.domElement.onpointercancel=
  renderer.domElement.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)drag=null;};

$('crouch').onclick=()=>{
  if(!active())return;
  stealth=!stealth;
  $('crouch').textContent=stealth?'站起':'潜行';
};
$('jump').onclick=()=>{
  if(!active()||climb||rockClimb||swimming||airborne||pounce||action==='sleep')return;
  vertical=5;airborne=true;
};
$('attack').onclick=()=>{
  if(!active()||climb||rockClimb||cool>0||action==='sleep'||pounce)return;
  cool=C.attackGap;
  beginAction('attack',.4);
  const f=state.fox;
  if(f&&jump-highGround(state.x,state.z)<.7&&Math.hypot(f.x-state.x,f.z-state.z)<C.attackRange){
    f.hp-=20;f.provoked=true;
    if(f.hp<=0){state.fox=null;fox.g.visible=false;tell('狐狸退走了');}
  }else{
    const struck=predators.strike(state,catInfo());
    if(struck){const label=struck.kind==='eagle'?'老鹰':'獾';tell(struck.hp<=0?label+'退走了':label+'受到爪击');}
  }
};
$('pounce').onclick=()=>{
  if(!active()||climb||rockClimb||swimming||airborne||cool>0||action==='sleep')return;
  cool=1;
  const target=wildlife.targetPrey(state,catInfo());
  const angle=target?Math.atan2(target.p.x-state.x,target.p.z-state.z):cat.g.rotation.y;
  pounce={angle,index:target?.index,hit:false};
  beginAction('pounce',.64);
};
$('run').onclick=()=>{
  if(!active())return;
  running=!running;
  if(running){stealth=false;$('crouch').textContent='潜行';}
  $('run').textContent=running?'行走':'奔跑';$('run').setAttribute('aria-pressed',String(running));
};
$('dive').onclick=()=>{
  if(!active()||!swimming)return;
  manualDive=jump>=-.38&&diveReleased;
  if(!manualDive){diveReleased=false;jump=-.16;}
};
$('fish').onclick=()=>{
  if(!active()||!has('swim')&&inWater(state.x,state.z)||cool>0||action==='sleep')return;
  const fish=wildlife.targetPrey(state,catInfo(),true);
  if(!fish)return;
  cool=.7;beginAction('attack',.4);
  cat.g.rotation.y=Math.atan2(fish.p.x-state.x,fish.p.z-state.z);
  const caught=wildlife.catchPrey(state,catInfo(),gameClock(state),fish.index,true);
  if(caught)tell('捕到了一条鱼');
};
$('carry-prey').onclick=()=>{
  if(!active())return;
  const now=gameClock(state),item=wildlife.edible(state,catInfo(),now);
  if(item){
    item.remaining=item.expiresAt-now;
    if(clan.take(item))tell('已叼起猎物');
  }else if(clan.loadOldPile())tell('已叼起搬迁口粮');
};
$('use-prey').onclick=()=>{
  if(!active()||action==='sleep')return;
  const drop=state.carry??wildlife.edible(state,catInfo(),gameClock(state))??clan.takeFromPile();
  if(!drop)return;
  if(state.carry===drop)state.carry=null;
  state.drops=state.drops.filter(d=>d.id!==drop.id);
  const recover=Math.min(30,100-state.hunger);
  if(state.mode!=='explore')state.hunger+=recover;
  beginAction('eat',1.16);
  tell(state.mode!=='explore'?`饥饿值恢复 ${Math.round(recover)} 点`:'已食用猎物');
};

function nearbyTree(){
  if(airborne||jump-highGround(state.x,state.z)>.5)return -1;
  return trees.findIndex(tree=>Math.hypot(tree.x-state.x,tree.z-state.z)<2.5);
}

function branchExit(){
  if(!climb)return null;
  return trees[climb.tree].branches.find(b=>Math.abs(branchPoint(trees,b,0).y-jump)<.41);
}

function attachToTree(treeIndex,height,angle){
  const tree=trees[treeIndex];
  climb={tree:treeIndex,height,angle:angle??Math.atan2(state.x-tree.x,state.z-tree.z),autoDown:false,leaving:false};
  branch=null;
  updateClimbPose();
}

function chooseInteraction(){
  if(climb)return climb.autoDown?'停止下树':'自动下树';
  if(rockClimb)return '离开岩壁';
  if(airborne||swimming||action==='sleep')return '';
  if(has('rock')&&Math.abs(state.x-rockFace.x)<2.2&&Math.abs(state.z-rockFace.z)<8&&state.z<43.4)return '攀岩';
  if(branch)return Math.hypot(state.x-trees[branch.tree].x,state.z-trees[branch.tree].z)<2.1?'继续爬树':'';
  if(nearbyTree()>=0)return '爬树';
  if(inside(state.x,state.z)||islandDen(state.x,state.z)||clan.nearNest()||clan.nearBed())return '睡觉';
  if(state.mode!=='explore'&&!inBridge(state.x,state.z)&&[[1.9,0],[-1.9,0],[0,-1.9],[0,1.9],[0,0]]
    .some(([x,z])=>inWater(state.x+x,state.z+z)))return '喝水';
  return '';
}

$('interact').onclick=()=>{
  if(!active())return;
  switch(chooseInteraction()){
    case '自动下树':
    case '停止下树':climb.autoDown=!climb.autoDown;break;
    case '攀岩':
      rockClimb={height:jump};state.x=rockFace.x;state.z=Math.min(42.5,state.z);break;
    case '离开岩壁':rockClimb=null;airborne=true;vertical=0;break;
    case '继续爬树':attachToTree(branch.tree,jump,branch.angle);break;
    case '爬树':attachToTree(nearbyTree(),0);break;
    case '睡觉':
      if(action!=='sleep')beginAction('sleep',2.1);
      break;
    case '喝水':
      state.thirst=Math.min(100,state.thirst+20);
      beginAction('drink',1);
      break;
  }
};
$('branch').onclick=()=>{
  const destination=branchExit();
  if(!active()||!destination)return;
  const p=branchPoint(trees,destination,.10);
  Object.assign(state,{x:p.x,z:p.z});
  jump=p.y;climb=null;branch=destination;airborne=false;
  cat.g.rotation.set(0,destination.angle,0,'YXZ');
  $('jump').disabled=false;
};
function updateClimbPose(){
  $('jump').disabled=Boolean(climb);
  if(!climb)return;
  cat.g.rotation.set(-Math.PI/2,climb.angle+Math.PI,0,'YXZ');
  cat.g.scale.y=1;
}

function moveOnTree(input,dt){
  const tree=trees[climb.tree];
  const radius=Math.hypot(state.x-tree.x,state.z-tree.z);
  const grip=height=>T.MathUtils.lerp(trunk.rootRadius,trunk.topRadius,height/trunk.height)+.34;
  if(climb.height===0){
    if(input>0)climb.leaving=false;
    else if(input<0||climb.autoDown)climb.leaving=true;
  }

  let nextRadius=grip(climb.height);
  let moving=false;
  if(climb.leaving){
    nextRadius=radius+T.MathUtils.clamp(treeFoot-radius,-3*dt,3*dt);
    moving=true;
  }else if(Math.abs(radius-nextRadius)>.001){
    nextRadius=radius+T.MathUtils.clamp(nextRadius-radius,-3*dt,3*dt);
    moving=true;
  }else{
    const height=T.MathUtils.clamp(climb.height+(climb.autoDown?-1:input)*3*dt,0,maxClimb());
    moving=height!==climb.height;
    if(moving&&height===0)climb.leaving=true;
    climb.height=height;
    nextRadius=grip(height);
  }

  state.x=tree.x+Math.sin(climb.angle)*nextRadius;
  state.z=tree.z+Math.cos(climb.angle)*nextRadius;
  jump=climb.height;
  updateClimbPose();
  if(moving)stride+=dt*3;
  if(climb.leaving&&Math.abs(nextRadius-treeFoot)<.001){
    climb=null;
    branch=null;
    $('jump').disabled=false;
  }
  return moving;
}

const cameraTarget=new T.Vector3(),cameraOffset=new T.Vector3(),candidateOffset=new T.Vector3();
const leafStart=new T.Vector3(),leafDirection=new T.Vector3();
let cameraFraction=1;

function clearCameraFraction(target,offset){
  let fraction=1;
  const a=offset.x**2+offset.z**2;
  for(const tree of trees){
    const x=target.x-tree.x,z=target.z-tree.z;
    const b=x*offset.x+z*offset.z;
    // Pad the widest part of the trunk to keep the camera's near plane clear.
    const c=x*x+z*z-(trunk.rootRadius+.41)**2;
    const discriminant=b*b-a*c;
    if(discriminant<0)continue;
    const root=Math.sqrt(discriminant);
    const enter=Math.max(0,(-b-root)/a,(-.34-target.y)/offset.y);
    const exit=Math.min(1,(-b+root)/a,(trunk.height+.34-target.y)/offset.y);
    if(enter<exit)fraction=Math.min(fraction,Math.max(0,enter-.015));
  }
  return fraction;
}

function updateCamera(dt){
  cameraTarget.set(0,1,0);
  if(playing){
    cameraTarget.copy(cat.g.position);
    if(climb){
      // With the cat upright on the trunk, its body projects out from its paws.
      cameraTarget.x+=Math.sin(climb.angle)*.82;
      cameraTarget.y+=.45;
      cameraTarget.z+=Math.cos(climb.angle)*.82;
    }else cameraTarget.y+=1;
  }

  const rise=playing?(swimming&&jump<-.38?.28+pitch*.45:1.45+pitch*3.6):1.05;
  const distance=playing?(swimming&&jump<-.38?3.7:5.35):4.55;
  cameraOffset.set(Math.sin(yaw)*distance,rise,Math.cos(yaw)*distance);
  let clear=clearCameraFraction(cameraTarget,cameraOffset);
  // When shortening would put the camera on top of the cat, try a nearby angle.
  if(clear<.4){
    for(let step=1;step<=12;step++){
      const angle=yaw+Math.ceil(step/2)*(step%2?1:-1)*Math.PI/6;
      candidateOffset.set(Math.sin(angle)*distance,rise,Math.cos(angle)*distance);
      const candidate=clearCameraFraction(cameraTarget,candidateOffset);
      if(candidate>clear){
        clear=candidate;
        cameraOffset.copy(candidateOffset);
      }
      if(clear>=.4)break;
    }
  }
  cameraFraction=Math.min(clear,T.MathUtils.damp(cameraFraction,clear,8,dt));
  camera.position.copy(cameraTarget).addScaledVector(cameraOffset,cameraFraction);
  if(playing&&swimming&&jump<-.38)camera.position.y=Math.min(-.24,camera.position.y);
  if(playing&&mountainCave(state.x,state.z))camera.position.y=Math.min(4.4,camera.position.y);
  if(playing&&grassCave(state.x,state.z))camera.position.y=Math.min(2.73,camera.position.y);
  camera.lookAt(cameraTarget);
  if(!playing)camera.translateX(-.92);

  candidateOffset.subVectors(cameraTarget,camera.position);
  for(const tree of trees){
    const climbingIntoCanopy=(tree===trees[climb?.tree]||tree===trees[branch?.tree])&&jump>6;
    for(const leaf of tree.leaves){
      // Check the whole view segment, including when the camera is inside a leaf mesh.
      leafStart.subVectors(camera.position,leaf.position).divide(leaf.scale);
      leafDirection.copy(candidateOffset).divide(leaf.scale);
      const closest=T.MathUtils.clamp(-leafStart.dot(leafDirection)/leafDirection.lengthSq(),0,1);
      const blocksCat=leafStart.addScaledVector(leafDirection,closest).lengthSq()<1.08;
      const targetOpacity=blocksCat?.12:climbingIntoCanopy?.24:1;
      const opacity=T.MathUtils.damp(leaf.material.opacity,targetOpacity,14,dt);
      const faded=opacity<.99;
      if(leaf.material.transparent!==faded){
        leaf.material.transparent=faded;
        leaf.material.depthWrite=!faded;
        leaf.material.needsUpdate=true;
      }
      leaf.material.opacity=faded?opacity:1;
    }
  }
  for(const leaf of forest.foliage){
    const near=playing&&Math.hypot(cat.g.position.x-leaf.position.x,cat.g.position.z-leaf.position.z)<leaf.scale.x*.91&&jump<1.7;
    const opacity=T.MathUtils.damp(leaf.material.opacity,near?.48:1,10,dt);
    const faded=opacity<.99;
    if(leaf.material.transparent!==faded){
      leaf.material.transparent=faded;
      leaf.material.depthWrite=!faded;
      leaf.material.needsUpdate=true;
    }
    leaf.material.opacity=faded?opacity:1;
  }
}


function supportsAt(x,z){
  return branchSurface(trees,branches,x,z);
}

function movingCat(dt){
  let x=stick.x+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  let z=stick.y+(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
  const len=Math.max(1,Math.hypot(x,z));
  x/=len;z/=len;
  if(climb)return moveOnTree(-z,dt);
  if(rockClimb){
    rockClimb.height=T.MathUtils.clamp(rockClimb.height-z*2.8*dt,0,rockFace.top);
    jump=rockClimb.height;
    state.x=rockFace.x;
    // Follow the slope face rather than moving through the solid terrain.
    let lo=34,hi=43;
    for(let i=0;i<12;i++){const mid=(lo+hi)/2;if(highGround(state.x,mid)<jump)lo=mid;else hi=mid;}
    state.z=lo-.20;
    cat.g.rotation.set(-Math.PI/2,0,0,'YXZ');
    if(z<0&&jump>=rockFace.top){state.z=44;rockClimb=null;jump=highGround(state.x,state.z);}
    if(z>0&&jump<=.03){state.z=33.6;rockClimb=null;}
    if(z)stride+=2.8*dt;
    return Boolean(z);
  }
  if(action==='sleep'||state.battleInfirmary)return false;
  const wading=inWater(state.x,state.z)&&!inBridge(state.x,state.z);
  const speed=(swimming?3.65:wading?C.speed*.5:stealth?C.stealth:C.speed*(running?(has('run')?2:1.5):1))*(state.dueDay!=null?.75:1);
  const thrust=pounce&&actionTime<.54&&actionTime>.16?4.3:0;
  const dx=pounce?Math.sin(pounce.angle)*thrust*dt:(x*Math.cos(yaw)+z*Math.sin(yaw))*speed*dt;
  const dz=pounce?Math.cos(pounce.angle)*thrust*dt:(-x*Math.sin(yaw)+z*Math.cos(yaw))*speed*dt;
  const beforeX=state.x,beforeZ=state.z;
  function stepAllowed(x,z){
    if(!legal(x,z)||deepWater(x,z)&&!has('swim'))return false;
    const run=Math.hypot(x-state.x,z-state.z);
    const rise=highGround(x,z)-highGround(state.x,state.z);
    return inWater(x,z)||inWater(state.x,state.z)||Math.abs(rise)<=.035+run*.78;
  }
  if(stepAllowed(state.x+dx,state.z))state.x+=dx;
  if(stepAllowed(state.x,state.z+dz))state.z+=dz;
  const moved=Math.hypot(state.x-beforeX,state.z-beforeZ);
  if(moved>.001){
    stride+=moved;
    cat.g.rotation.y=Math.atan2(state.x-beforeX,state.z-beforeZ);
  }
  cat.g.rotation.x=0;
  const surface=branch||airborne?supportsAt(state.x,state.z):null;
  const onDeck=inBridge(state.x,state.z);
  const wet=inWater(state.x,state.z)&&!onDeck;
  swimming=wet&&has('swim')&&(deepWater(state.x,state.z)||creek(state.x,state.z));
  if(swimming){
    airborne=false;vertical=0;branch=null;
    const movingForward=z<-.2;
    if(pitch<.62&&!manualDive)diveReleased=true;
    const down=diveReleased&&(manualDive||movingForward&&pitch>.74);
    const up=movingForward&&pitch<.35;
    const minDepth=Math.min(-.16,waterFloor(state.x,state.z)+.65);
    let depth=T.MathUtils.clamp(jump,minDepth,-.16);
    if(up){manualDive=false;depth=Math.min(-.16,depth+2.35*dt);}
    else if(down&&minDepth<-.5)depth=Math.max(minDepth,depth-1.75*dt);
    if(depth<-.38)state.diveTime=(state.diveTime??0)+dt;
    else state.diveTime=0;
    if(state.diveTime>=30){state.diveTime=0;manualDive=false;diveReleased=false;depth=-.16;tell('已浮出水面');}
    jump=depth;
    return moved>.001;
  }
  state.diveTime=0;manualDive=false;diveReleased=true;
  const ground=onDeck?bridge.height:wet?Math.max(-.62,waterFloor(state.x,state.z)):highGround(state.x,state.z);
  if(!airborne&&branch){
    if(surface?.branch===branch)jump=surface.y;
    else{airborne=true;vertical=0;branch=null;}
  }
  if(airborne){
    const old=jump;
    vertical-=dt*9;
    jump+=vertical*dt;
    // Branches have underside collision and a rounded, curved top footprint.
    if(vertical>0&&surface){
      const bottom=surface.y-surface.radius*2;
      if(old+1.15<=bottom&&jump+1.15>=bottom){jump=bottom-1.15;vertical=0;}
    }
    const branchLanding=vertical<=0&&surface&&old>=surface.y-.105&&jump<=surface.y;
    const groundLanding=vertical<=0&&jump<=ground&&old>=ground-.29;
    if(branchLanding||groundLanding){
      if(vertical<-8)hurt(state,10);
      jump=branchLanding?surface.y:ground;
      branch=branchLanding?surface.branch:null;
      vertical=0;airborne=false;
    }
  }else if(!branch)jump=ground;
  if(jump<=.10&&creek(state.x,state.z)&&!onDeck){
    Object.assign(state,bank);jump=0;vertical=0;airborne=false;
    tell('小溪太深，回到了岸边');
  }else if(!airborne&&!branch&&!onDeck&&!inWater(state.x,state.z)){
    bank={x:state.x,z:state.z};
  }
  return moved>.001;
}

let audio, stream, stepSound, stepAt=0;
$('sound').onclick=async()=>{
  if(!audio){
    audio=new AudioContext();
    const buffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()-.5)*.4;
    const source=audio.createBufferSource(),filter=audio.createBiquadFilter();
    source.buffer=buffer;source.loop=true;source.connect(filter);
    filter.type='bandpass';filter.frequency.value=620;filter.Q.value=.57;
    stream=audio.createGain();stream.gain.value=0;filter.connect(stream).connect(audio.destination);
    source.start();
    stepSound=buffer;
  }else if(audio.state==='running')await audio.suspend();
  else await audio.resume();
  $('sound').textContent='环境声音：'+(audio.state==='running'?'开启':'关闭');
};

function updateSound(moving){
  if(audio?.state!=='running')return;
  const t=audio.currentTime;
  const near=playing?Math.abs(state.x-river(state.z)):22;
  stream.gain.setTargetAtTime(Math.max(.008,.21-near*.014),t,.14);
  if(!active()||!moving||airborne||t<stepAt)return;
  const foot=audio.createBufferSource(),filter=audio.createBiquadFilter(),level=audio.createGain();
  foot.buffer=stepSound;
  filter.type='lowpass';filter.frequency.value=inBridge(state.x,state.z)?360:780;
  level.gain.setValueAtTime(stealth?.075:.19,t);
  level.gain.exponentialRampToValueAtTime(.001,t+.087);
  foot.connect(filter).connect(level).connect(audio.destination);
  foot.start(t,Math.random()*2.7,.09);
  stepAt=t+(climb?.23:stealth?.39:.19);
}

const statusRows=[['hp','生命','#cc6664'],['hunger','饥饿','#d7a154'],['thirst','口渴','#73b5cc']]
  .map(([key,label,color])=>{
    const row=document.createElement('div'),text=document.createTextNode(''),meter=document.createElement('meter');
    meter.max=100;meter.style.accentColor=color;
    row.append(text,meter);$('hud').append(row);
    return {key,label,text,meter};
  });
const nameLabel=document.createElement('strong');
$('hud').prepend(nameLabel);

function updateHud(){
  nameLabel.textContent=state.name+' '+state.talents.map(id=>talents[id].split(' ')[0]).join('');
  for(const {key,label,text,meter} of statusRows){
    meter.parentElement.hidden=state.mode==='explore'&&key!=='hp';
    text.nodeValue=label+' '+Math.ceil(state[key]);
    if(key==='hp')meter.max=maxHealth(state);
    meter.value=state[key];
  }
  const interaction=chooseInteraction();
  $('interact').hidden=!interaction;
  $('interact').textContent=interaction;
  $('branch').hidden=!branchExit();
  $('dive').hidden=!swimming||waterDepth(state.x,state.z)<1.2;
  $('dive').textContent=jump<-.38?'上浮':'潜水';
  $('fish').hidden=(!has('swim')&&inWater(state.x,state.z))||!wildlife.targetPrey(state,catInfo(),true);
  $('run').hidden=swimming||Boolean(climb||rockClimb);
  minimap(state,yaw);
  const prey=wildlife.edible(state,catInfo(),gameClock(state));
  $('use-prey').hidden=!prey&&!state.carry&&!clan.pileFood();
  $('use-prey').textContent=state.carry?'吃掉猎物':'使用';
  clan.hud(prey,yaw);
  const hidden=catInfo().hidden;
  $('climb-help').hidden=!climb&&!branch&&!hidden&&!swimming&&!rockClimb;
  if(swimming)$('climb-help').textContent=jump<-.38?`潜水 · ${Math.ceil(30-(state.diveTime??0))} 秒`:'水面游泳 · 向下看并前进可潜水';
  else if(rockClimb)$('climb-help').textContent='摇杆向上攀岩 · 向下返回';
  else if(climb){
    const next=trees[climb.tree].branches.find(b=>b.height>jump&&b.height<maxClimb());
    $('climb-help').textContent=jump===maxClimb()?(has('tree')?'已到树顶 · 向下回到地面':'只能到达低枝 · 向下回到地面'):
      branchExit()?'可以上树枝 · 或继续沿树干爬升':
      next?`向上爬 · 下一根树枝还有 ${Math.max(1,Math.ceil(next.height-jump))} 米`:'用摇杆上下爬 · 键盘 W / S';
  }else if(branch)$('climb-help').textContent='摇杆沿树枝走 · 靠近树干可继续攀爬';
  else if(hidden)$('climb-help').textContent='已在灌木中隐藏';
  $('jump').disabled=Boolean(climb||rockClimb||swimming);
  $('jump').hidden=swimming;
  $('crouch').hidden=swimming;
  $('pounce').hidden=swimming;
}

function advanceSurvival(dt){
  state.time+=dt;
  state.clock=(state.clock??0)+dt;
  if(state.battleInfirmary)return;
  if(state.mode==='explore'){
    state.hp=Math.min(maxHealth(state),state.hp+C.heal*dt);
    if(state.bleeding)state.hp=Math.max(0,state.hp-C.loss*dt);
    return;
  }
  state.hunger=Math.max(0,state.hunger-C.loss*dt);
  state.thirst=Math.max(0,state.thirst-C.loss*dt);
  const recovery=!state.hunger||!state.thirst?-C.loss:state.hunger>=50&&state.thirst>=50?C.heal:0;
  if(recovery<0)hurt(state,-recovery*dt);
  else state.hp=Math.min(maxHealth(state),state.hp+recovery*dt);
  if(state.bleeding)state.hp=Math.max(0,state.hp-C.loss*dt);
}

function step(dt,now,time){
  cool=Math.max(0,cool-dt);
  actionTime=Math.max(0,actionTime-dt);
  let slept=false;
  if(!actionTime){
    if(action==='sleep'){
      state.time=(Math.floor(state.time/C.day)+1)*C.day;
      state.hp=clan.nearBed()?maxHealth(state):Math.min(maxHealth(state),state.hp+30);
      state.fox=null;fox.g.visible=false;
      slept=true;
    }
    action='';pounce=null;
  }
  if(state.weatherDay!==Math.floor(state.time/C.day))applySeason();
  const moving=movingCat(dt);
  if(pounce&&!pounce.hit&&actionTime<=.36){
    pounce.hit=true;
    const caught=pounce.index===undefined?null:wildlife.catchPrey(state,catInfo(),now,pounce.index);
    tell(caught?'捕到了'+preyNames[caught.kind]:'没有扑到猎物');
  }
  sleepBlend=T.MathUtils.clamp(sleepBlend+dt*(action==='sleep'?1.45:-2),0,1);
  cat.g.position.set(state.x,jump,state.z);
  poseCat(cat,{time,distance:moving?stride:0,climbing:Boolean(climb||rockClimb),crouch:stealth,swimming,
    air:airborne?Math.min(1,.4+Math.abs(vertical)*.16):0,action,progress:1-actionTime/actionLength,sleep:sleepBlend});
  state.heightLive=jump;
  wildlife.update(state,catInfo(),dt,now,time);
  predators.update(state,catInfo(),dt,time);
  clan.update(dt,now,time,jump);
  if(slept)saveGame(true);
  return moving;
}

let last=performance.now();
document.addEventListener('visibilitychange',()=>{last=performance.now();});
function frame(now){
  requestAnimationFrame(frame);
  const realElapsed=Math.max(0,(now-last)/1000);
  const elapsed=Math.min(realElapsed,.25);
  last=now;
  const time=now/1000;
  let moving=false;
  if(active()&&!document.hidden){
    const worldElapsed=realElapsed>1?elapsed:realElapsed;
    advanceSurvival(worldElapsed);
    clan.advance(worldElapsed);
    const slices=Math.max(1,Math.ceil(elapsed/.045));
    const real=gameClock(state);
    for(let i=0;i<slices&&(state.hp>0||state.battleInfirmary);i++)moving=step(elapsed/slices,real,time)||moving;
    updateHud();
    territoryBattle.detect();
    if(state.hp<=0&&!state.battleInfirmary&&!$('territory-battle').open)$('death').showModal();
  }else if(!playing){
    cat.g.rotation.y=.26+Math.sin(time*.33)*.32;
    poseCat(cat,{time});
  }
  const night=playing&&state&&state.time%C.day>=C.night;
  sun.intensity=T.MathUtils.damp(sun.intensity,night?.32:2.25,1.8,elapsed);
  skyLight.intensity=T.MathUtils.damp(skyLight.intensity,night?.77:1.72,1.8,elapsed);
  scene.background.lerp(night?nightSky:daySky,1-Math.exp(-elapsed*1.4));
  scene.fog.color.copy(scene.background);
  forest.beams.visible=playing&&swimming&&jump<-.38;
  if(forest.beams.visible){scene.fog.color.set('#4d817c');scene.fog.near=1;scene.fog.far=28;}
  else{scene.fog.near=24;scene.fog.far=71;}

  skyDome.material.uniforms.zenith.value.lerp(night?skyDusk:skyTop,1-Math.exp(-elapsed*1.4));
  forest.waterTime.value=time;
  if(snow.visible){
    snow.position.set(camera.position.x,camera.position.y-7,camera.position.z);
    for(let i=1;i<flakes.length;i+=3)flakes[i]=(flakes[i]+22-elapsed*(1.4+i%5*.25))%22;
    snowGeometry.attributes.position.needsUpdate=true;
  }
  forest.waterfallLight.value=T.MathUtils.damp(forest.waterfallLight.value,night?.15:.8,1.8,elapsed);
  notice-=elapsed;
  if(notice<0)$('notice').textContent='';
  updateSound(moving);
  updateCamera(elapsed);
  skyDome.position.copy(camera.position);
  if(!territoryBattle.render(performance.now()))renderer.render(scene,camera);
}
function resize(){
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
}
function applyQuality(){
  const presets={low:[.85,false],medium:[touchScreen?1.2:1.5,true],high:[2,true]};
  const [ratio,shadows]=presets[quality.value]??presets.medium;
  renderer.setPixelRatio(Math.min(devicePixelRatio,ratio));
  renderer.shadowMap.enabled=shadows;
  resize();
}
quality.addEventListener('change',applyQuality);
window.onresize=resize;
applyQuality();
resize();
requestAnimationFrame(frame);

const editing=target=>target instanceof Element&&Boolean(target.closest('input,textarea,[contenteditable]'));
for(const eventName of ['contextmenu','selectstart','dragstart','dblclick','gesturestart','gesturechange']){
  document.addEventListener(eventName,event=>{
    if(!editing(event.target))event.preventDefault();
  },{passive:false});
}

document.addEventListener('touchmove',event=>{
  if(event.touches.length>1&&!editing(event.target))event.preventDefault();
},{passive:false});
