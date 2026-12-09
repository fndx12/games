import * as T from './three.module.js';
import {makeCat,poseCat} from './models.js?v=3';
import {bridge,highGround,radius,branchPoint,branchSurface,bushAt,buildForest,den,inBridge,inWater,inside,river,setupBranches} from './forest.js?v=3';
import {makeClan,hurt} from './clan.js?v=3';
import {createWildlife,preyCount} from './wildlife.js?v=3';

const $=id=>document.getElementById(id);
const C={speed:4.5,stealth:1.2,day:600,night:420,loss:5/60,heal:10/60,respawn:60,attackRange:2,attackGap:.7,foxSpeed:2.2};
const renderer=new T.WebGLRenderer({antialias:true});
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
const trees=[[-12,-4],[9,-10],[12,13],[-25,-9],[-29,20],[-15,29],[-4,34],[13,29],[31,6],[29,-19],[12,-29]].map(([x,z])=>({x,z,leaves:[],branches:[]}));
const branches=setupBranches(trees);
const trunk={height:12,rootRadius:.7,topRadius:.35};
const climbTop=trunk.height-.9,treeFoot=1.3;
const spawn={x:-15,z:-18.5};
const forest=buildForest(scene,trees,branches,obstacles);
const fox=makeCat(scene,'tabby','#c69c53',true);
fox.g.visible=false;

function legal(x,z){
  return Math.hypot(x,z)<radius&&!obstacles.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+.4);
}
const wildlife=createWildlife({scene,trees,branches,foxModel:fox,legal,constants:C});
const clan=makeClan({scene,trees,branches,legal,wildlife,tell});
let pounce=null,sleepBlend=0;
let cat=makeCat(scene), state=null, playing=false, stealth=false, yaw=.28, pitch=.45;
let jump=0,vertical=0,climb=null,branch=null,airborne=false,bank={...spawn},stride=0;
let action='',actionTime=0,actionLength=1,cool=0,notice=0;
function catInfo(){
  const tree=trees[branch?.tree];
  const atTrunk=Boolean(climb)||(tree&&Math.hypot(state.x-tree.x,state.z-tree.z)<1.60);
  return {x:state.x,z:state.z,height:jump,ground:highGround(state.x,state.z),stealth,climbing:Boolean(climb),atTrunk,
    hidden:stealth&&!airborne&&jump-highGround(state.x,state.z)<.5&&Boolean(bushAt(state.x,state.z)),
    branch:airborne?undefined:branch?.id};
}

function fresh(){
  return {name:$('name').value.trim()||'松叶',coat:$('coat').value,eyes:$('eyes').value,...spawn,
    hp:100,hunger:100,thirst:100,time:0,prey:Array.from({length:preyCount},(_,i)=>wildlife.newPrey(i)),
    drops:[],fox:null,foxNight:-1,version:3};
}

function start(s){
  state=s;
  if(s.x===-15&&s.z===-19)Object.assign(s,spawn);
  const oldCat=cat.g;
  scene.remove(oldCat);
  oldCat.traverse(child=>{
    child.geometry?.dispose();
    if(child.material&&!child.material.vertexColors)child.material.dispose();
  });
  cat=makeCat(scene,s.coat,s.eyes);
  wildlife.normalize(s);
  clan.init(s,cat);
  pounce=null;sleepBlend=0;
  const entry=s.climb;
  climb=entry&&trees[entry.tree]?{...entry}:null;
  branch=branches[s.branch]??null;
  const ground=inBridge(s.x,s.z)?bridge.height:highGround(s.x,s.z);
  jump=climb?.height??s.height??ground;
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
  for(const id of ['controls','hud','gear','rename-row','save'])$(id).hidden=false;
  $('menu').hidden=true;
  updateHud();
}

function tell(message){$('notice').textContent=message;notice=3;}
function active(){return playing&&!document.querySelector('dialog[open]');}
function beginAction(kind,duration){action=kind;actionTime=actionLength=duration;}

$('new').onclick=()=>$('creator').showModal();
$('random').onclick=()=>$('name').value=['松叶','夜影','雪羽','溪石','灰尾','霜爪'][Math.floor(Math.random()*6)];
$('enter').onclick=()=>{$('creator').close();start(fresh());};
let saved;
try{saved=JSON.parse(localStorage.getItem('forestSurvivalV1'));}catch{}
$('continue').disabled=!saved;
$('continue').onclick=()=>start(structuredClone(saved));
$('settings').onclick=$('gear').onclick=()=>{
  $('rename-row').hidden=!state;
  $('save').hidden=!state;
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
$('save').onclick=()=>{
  if(!state)return;
  try{
    const snapshot={...state,climb,branch:branch?.id??null,height:jump,airborne,vertical,bank,stealth,yaw};
    localStorage.setItem('forestSurvivalV1',JSON.stringify(snapshot));
    saved=structuredClone(snapshot);
    $('continue').disabled=false;
    tell('游戏已保存');
  }catch{tell('保存失败，请检查浏览器存储空间');}
};
$('revive').onclick=()=>{
  $('death').close();
  Object.assign(state,{...spawn,hp:100,hunger:100,thirst:100,bleeding:false});
  bank={...spawn};jump=0;vertical=0;climb=null;branch=null;airborne=false;
  $('jump').disabled=false;
};
$('restart').onclick=()=>{$('death').close();playing=false;$('creator').showModal();};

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
  if(!active()||climb||airborne||pounce||action==='sleep')return;
  vertical=5;airborne=true;
};
$('attack').onclick=()=>{
  if(!active()||climb||cool>0||action==='sleep'||pounce)return;
  cool=C.attackGap;
  beginAction('attack',.4);
  const f=state.fox;
  if(f&&jump-highGround(state.x,state.z)<.7&&Math.hypot(f.x-state.x,f.z-state.z)<C.attackRange){
    f.hp-=20;
    if(f.hp<=0){state.fox=null;fox.g.visible=false;tell('狐狸退走了');}
  }
};
$('pounce').onclick=()=>{
  if(!active()||climb||airborne||cool>0||action==='sleep')return;
  cool=1;
  const target=wildlife.targetPrey(state,catInfo());
  const angle=target?Math.atan2(target.p.x-state.x,target.p.z-state.z):cat.g.rotation.y;
  pounce={angle,index:target?.index,hit:false};
  beginAction('pounce',.64);
};
$('carry-prey').onclick=()=>{
  if(!active())return;
  const now=Date.now(),item=wildlife.edible(state,catInfo(),now);
  if(item){
    item.remaining=item.expiresAt-now;
    if(clan.take(item))tell('已叼起猎物');
  }
};
$('use-prey').onclick=()=>{
  if(!active()||action==='sleep')return;
  const drop=state.carry??wildlife.edible(state,catInfo(),Date.now())??clan.takeFromPile();
  if(!drop)return;
  if(state.carry===drop)state.carry=null;
  state.drops=state.drops.filter(d=>d.id!==drop.id);
  const recover=Math.min(30,100-state.hunger);
  state.hunger+=recover;
  beginAction('eat',1.16);
  tell(`饥饿值恢复 ${Math.round(recover)} 点`);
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
  if(airborne||action==='sleep')return '';
  if(branch)return Math.hypot(state.x-trees[branch.tree].x,state.z-trees[branch.tree].z)<2.1?'继续爬树':'';
  if(nearbyTree()>=0)return '爬树';
  if(inside(state.x,state.z)||clan.nearNest())return '睡觉';
  if(!inBridge(state.x,state.z)&&Math.abs(state.x-river(state.z))<3.4)return '喝水';
  return '';
}

$('interact').onclick=()=>{
  if(!active())return;
  switch(chooseInteraction()){
    case '自动下树':
    case '停止下树':climb.autoDown=!climb.autoDown;break;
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
    const height=T.MathUtils.clamp(climb.height+(climb.autoDown?-1:input)*3*dt,0,climbTop);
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

  const rise=playing?1.45+pitch*3.6:1.05;
  const distance=playing?5.35:4.55;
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
  if(action==='sleep')return false;
  const speed=stealth?C.stealth:C.speed;
  const thrust=pounce&&actionTime<.54&&actionTime>.16?4.3:0;
  const dx=pounce?Math.sin(pounce.angle)*thrust*dt:(x*Math.cos(yaw)+z*Math.sin(yaw))*speed*dt;
  const dz=pounce?Math.cos(pounce.angle)*thrust*dt:(-x*Math.sin(yaw)+z*Math.cos(yaw))*speed*dt;
  const beforeX=state.x,beforeZ=state.z;
  if(legal(state.x+dx,state.z))state.x+=dx;
  if(legal(state.x,state.z+dz))state.z+=dz;
  const moved=Math.hypot(state.x-beforeX,state.z-beforeZ);
  if(moved>.001){
    stride+=moved;
    cat.g.rotation.y=Math.atan2(state.x-beforeX,state.z-beforeZ);
  }
  cat.g.rotation.x=0;
  const surface=supportsAt(state.x,state.z);
  const onDeck=inBridge(state.x,state.z);
  const ground=onDeck?bridge.height:highGround(state.x,state.z);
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
  if(jump<=.10&&inWater(state.x,state.z)&&!onDeck){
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
  nameLabel.textContent=state.name;
  for(const {key,label,text,meter} of statusRows){
    text.nodeValue=label+' '+Math.ceil(state[key]);
    meter.value=state[key];
  }
  const interaction=chooseInteraction();
  $('interact').hidden=!interaction;
  $('interact').textContent=interaction;
  $('branch').hidden=!branchExit();
  const prey=wildlife.edible(state,catInfo(),Date.now());
  $('use-prey').hidden=!prey&&!state.carry&&!clan.pileFood();
  $('use-prey').textContent=state.carry?'吃掉猎物':'使用';
  clan.hud(prey,yaw);
  const hidden=catInfo().hidden;
  $('climb-help').hidden=!climb&&!branch&&!hidden;
  if(climb){
    const next=trees[climb.tree].branches.find(b=>b.height>jump);
    $('climb-help').textContent=jump===climbTop?'已到树顶 · 向下回到地面':
      branchExit()?'可以上树枝 · 或继续沿树干爬升':
      next?`向上爬 · 下一根树枝还有 ${Math.max(1,Math.ceil(next.height-jump))} 米`:'用摇杆上下爬 · 键盘 W / S';
  }else if(branch)$('climb-help').textContent='摇杆沿树枝走 · 靠近树干可继续攀爬';
  else if(hidden)$('climb-help').textContent='已在灌木中隐藏';
  $('jump').disabled=Boolean(climb);
}

function advanceSurvival(dt){
  state.time+=dt;
  state.hunger=Math.max(0,state.hunger-C.loss*dt);
  state.thirst=Math.max(0,state.thirst-C.loss*dt);
  const recovery=!state.hunger||!state.thirst?-C.loss:state.hunger>=50&&state.thirst>=50?C.heal:0;
  if(recovery<0)hurt(state,-recovery*dt);
  else state.hp=Math.min(100,state.hp+recovery*dt);
  if(state.bleeding)state.hp=Math.max(0,state.hp-C.loss*dt);
}

function step(dt,now,time){
  cool=Math.max(0,cool-dt);
  actionTime=Math.max(0,actionTime-dt);
  if(!actionTime){
    if(action==='sleep'){
      state.time=(Math.floor(state.time/C.day)+1)*C.day;
      state.hp=100;
      state.fox=null;fox.g.visible=false;
      tell('新的一天');
    }
    action='';pounce=null;
  }
  const moving=movingCat(dt);
  if(pounce&&!pounce.hit&&actionTime<=.36){
    pounce.hit=true;
    const caught=pounce.index===undefined?null:wildlife.catchPrey(state,catInfo(),now,pounce.index);
    tell(caught?'捕到了'+(caught.kind==='bird'?'小鸟':'老鼠'):'需要潜行靠近猎物');
  }
  sleepBlend=T.MathUtils.clamp(sleepBlend+dt*(action==='sleep'?1.45:-2),0,1);
  cat.g.position.set(state.x,jump,state.z);
  poseCat(cat,{time,distance:moving?stride:0,climbing:Boolean(climb),crouch:stealth,
    air:airborne?Math.min(1,.4+Math.abs(vertical)*.16):0,action,progress:1-actionTime/actionLength,sleep:sleepBlend});
  state.heightLive=jump;
  wildlife.update(state,catInfo(),dt,now,time);
  clan.update(dt,now,time,jump);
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
    advanceSurvival(realElapsed);
    clan.advance(realElapsed);
    const slices=Math.max(1,Math.ceil(elapsed/.045));
    const real=Date.now();
    for(let i=0;i<slices&&state.hp>0;i++)moving=step(elapsed/slices,real,time)||moving;
    updateHud();
    if(state.hp<=0)$('death').showModal();
  }else if(!playing){
    cat.g.rotation.y=.26+Math.sin(time*.33)*.32;
    poseCat(cat,{time});
  }
  const night=state&&state.time%C.day>=C.night;
  sun.intensity=T.MathUtils.damp(sun.intensity,night?.32:2.25,1.8,elapsed);
  skyLight.intensity=T.MathUtils.damp(skyLight.intensity,night?.77:1.72,1.8,elapsed);
  scene.background.lerp(night?nightSky:daySky,1-Math.exp(-elapsed*1.4));
  scene.fog.color.copy(scene.background);
  skyDome.material.uniforms.zenith.value.lerp(night?skyDusk:skyTop,1-Math.exp(-elapsed*1.4));
  forest.waterTime.value=time;
  notice-=elapsed;
  if(notice<0)$('notice').textContent='';
  updateSound(moving);
  updateCamera(elapsed);
  skyDome.position.copy(camera.position);
  renderer.render(scene,camera);
}
function resize(){
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
}
window.onresize=resize;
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
