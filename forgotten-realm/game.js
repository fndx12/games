import {createAudio} from './audio.js?v=2';
import * as T from '../forest-survival/three.module.js';
import {hero,pose,mesh,material,gear} from './models.js?v=2';
import {createCreatures,drawCreatures} from './creatures.js?v=2';
import {createWorld,terrain,coast,lake,lakeDistance,inside,skyY,gates,plate,campfire} from './world.js?v=2';
import {addItem,collectFragment,consume,damageEquipment,equipped,names,newState,readSave,writeSave} from './state.js?v=2';

const $=id=>document.getElementById(id);
const clamp=T.MathUtils.clamp;
const radius=.27;
const view=$('scene');
const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.08,730);
scene.background=new T.Color('#9ac8ce');
scene.fog=new T.FogExp2('#b0d4ce',.0041);
let renderer;
try{
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
}catch(error){
  $('boot').textContent='无法启动 WebGL。此游戏需要支持 WebGL 的浏览器。';
  throw error;
}
const touchLayout=matchMedia('(pointer: coarse)').matches;
const gl=renderer.getContext();
const info=gl.getExtension('WEBGL_debug_renderer_info');
const softwareRenderer=Boolean(info&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
const defaultScale=Math.min(devicePixelRatio,touchLayout?1.05:1.4);
renderer.setPixelRatio(softwareRenderer?.56*defaultScale:defaultScale);
renderer.shadowMap.enabled=!softwareRenderer;
renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.needsUpdate=true;
renderer.shadowMap.type=T.PCFShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;
view.append(renderer.domElement);
const light=new T.HemisphereLight('#e3eee8','#799263',2.0);
scene.add(light);
const sun=new T.DirectionalLight('#fff0ca',2.55);
const sunTarget=new T.Object3D();scene.add(sun,sunTarget);sun.target=sunTarget;
sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:.1,far:115});
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0004;sun.shadow.normalBias=.11;
const skyUniforms={
  horizon:{value:new T.Color('#aed8cf')},zenith:{value:new T.Color('#4a9dbb')},
  sun:{value:new T.Vector3(0,1,0)},day:{value:1}
};
const sky=new T.Mesh(new T.SphereGeometry(130,28,16),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:skyUniforms,
  vertexShader:'varying vec3 skyRay; void main(){skyRay=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`varying vec3 skyRay;
    uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sun; uniform float day;
    void main(){
      vec3 ray=normalize(skyRay);float elevation=smoothstep(-.06,.85,ray.y);
      float look=max(0.0,dot(ray,sun));
      vec3 color=mix(horizon,zenith,elevation);
      color+=day*(vec3(.50,.27,.064)*pow(look,13.0)+vec3(1.,.73,.43)*smoothstep(.9984,.9991,look));
      gl_FragColor=vec4(color,1.0);
      #include <colorspace_fragment>
    }`
}));
sky.renderOrder=-100;sky.frustumCulled=false;scene.add(sky);
const model=hero(scene), world=createWorld(scene), creatureModels=createCreatures(scene);
if(softwareRenderer)world.setDetail(true);
const sound=createAudio();
let state=newState(),playing=false;
let mode='ground',speed=0,velocity=0,fallFrom=state.y,climb=null,push=false;
let action='',actionTime=0,actionDuration=1,hitDone=false,invincible=0;
let viewYaw=0,pitch=.23,stride=0,running=false,shield=false,aim=false,notice=0;
let camDistance=5.85,selected=null,joyX=0,joyY=0,moveTouch=null,lookTouch=null,lastX=0,lastY=0;
let crackleAt=0;
let audio=null,shots=[],transition=0,shadowAge=1;
const keys=new Set(), drops=new Map();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const isSafe=()=>!state.creatures.some(e=>e.hp>0&&Math.abs(baseHeight(e)-state.y)<3&&distance(state,e)<10&&(!e.boss||state.templeOpen));
const baseHeight=e=>e.boss?skyY:terrain(e.x,e.z);
const active=()=>playing&&!document.querySelector('dialog[open]')&&!document.hidden;
const blocked=(c,x,y,z,pad=radius,height=1.62)=>!c.disabled&&inside(c,x,z,pad)&&y<c.y-.055&&y+height>c.y-c.h+.06;
const legal=(x,y,z,skip)=>coast(x,z)<.955&&!world.solids.some(c=>c!==skip&&blocked(c,x,y,z));
function waterAt(x,z){return lakeDistance(x,z)<1.04&&terrain(x,z)<lake.y-.23;}
function floorAt(x,z,fromY){
  let y=waterAt(x,z)?lake.y-.56:terrain(x,z);
  for(const c of world.solids){
    if(c.disabled||c.id==='gate'||c.id==='loot'||!inside(c,x,z,-.025)||c.y>fromY+.17)continue;
    y=Math.max(y,c.y);
  }
  return y;
}
function playTone(freq=480,seconds=.15,wave='sine',at=0,level=1){
  if(sound.effects()<=0)return;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    audio??=new Audio();
    if(audio.state!=='running')audio.resume().catch(()=>{});
    const t=audio.currentTime+at,osc=audio.createOscillator(),gain=audio.createGain();
    osc.type=wave;osc.frequency.setValueAtTime(freq,t);gain.gain.setValueAtTime(Math.max(.0011,.073*sound.effects()*level),t);
    gain.gain.exponentialRampToValueAtTime(.001,t+seconds);
    osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+seconds);
  }catch{}
}
function say(message,seconds=3.1){$('notice').textContent=message;notice=seconds;}
function begin(kind,seconds){
  action=kind;actionTime=actionDuration=seconds;hitDone=false;
}
function refreshMenu(){ $('continue').disabled=!readSave(localStorage); }
function cleanShots(){for(const arrow of shots)arrow.g.removeFromParent();shots=[];}
function start(saved){
  state=saved;playing=true;crackleAt=state.time;sound.start();viewYaw=state.yaw;pitch=.23;
  velocity=0;climb=null;push=false;speed=0;mode='ground';stride=0;
  action='';actionTime=0;invincible=0;fallFrom=state.y;aim=shield=running=false;
  $('run').setAttribute('aria-pressed','false');clearInput();cleanShots();
  for(const item of drops.values()){
    world.seeds.splice(world.seeds.indexOf(item),1);item.g.removeFromParent();
  }
  drops.clear();
  for(const data of state.drops)if(!state.collected.includes(data.id))makeDrop(data);
  gateUpdate(1);
  const ground=floorAt(state.x,state.z,state.y);
  mode=state.y>ground+.35?'air':waterAt(state.x,state.z)&&state.y<lake.y?'swim':'ground';
  $('title').hidden=true;$('hud').hidden=false;
  say(saved.collected.length?'海风与你一同回到这片土地。':'沿脚下的碎石路寻找装备。拱门附近有一处古老遗迹。',5);
  updateHUD();
}
$('new').onclick=()=>{
  if(readSave(localStorage)&&!window.confirm('开始新的旅程？现有手动存档会保留，直到你再次保存。'))return;
  start(newState());playTone(310);
};
$('continue').onclick=()=>{const saved=readSave(localStorage);if(saved)start(saved);};
$('quit').onclick=()=>{
  playing=false;sound.stop();$('settings').close();clearInput();$('hud').hidden=true;$('title').hidden=false;refreshMenu();
};
$('save').onclick=()=>{
  try{writeSave(localStorage,state);$('save-status').textContent='旅程已保存。';playTone(620,.18);}
  catch{$('save-status').textContent='存档失败，请检查浏览器的存储设置。';}
};
function pause(){
  if(!playing)return;
  $('save-status').textContent='';
  $('settings').showModal();sound.pause(true);clearInput();
}
$('pause').onclick=pause;
$('settings').addEventListener('close',()=>{if(playing)sound.pause(false);});
function openBag(){if(active()){selected=null;drawBag();$('inventory').showModal();clearInput();}}
$('bag').onclick=openBag;
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
function drawBag(){
  const slots=$('slots');slots.replaceChildren();
  for(let i=0;i<20;i++){
    const item=state.bag[i],b=document.createElement('button');
    b.type='button';b.disabled=!item;
    b.textContent=item?names[item.kind]+(item.count>1?' ×'+item.count:''):'·';
    b.setAttribute('aria-pressed',String(item?.id===selected));
    b.onclick=()=>{selected=item.id;drawBag();};slots.append(b);
  }
  const item=state.bag.find(i=>i.id===selected);
  const equippedNow=item&&state.equipped[item.kind]===item.id;
  const detail=item?names[item.kind]+(item.durability!=null?' · 耐久 '+item.durability+'/30':'')+(equippedNow?' · 已装备':''):'选择物品 · '+state.bag.length+'/20';
  $('inventory-detail').textContent=detail+(state.glider?' · 已获得滑翔伞':'')+' · 爱心碎片 '+state.fragments.length+'/4';
  $('item-use').disabled=!(item&&(item.durability!=null||['apple','mushroom'].includes(item.kind)));
  $('item-use').textContent=item?.durability!=null?'装备':'食用';
}
$('item-use').onclick=()=>{
  const item=state.bag.find(i=>i.id===selected);
  if(!item)return;
  if(item.durability!=null)state.equipped[item.kind]=item.id;
  else if(['apple','mushroom'].includes(item.kind)){
    if(state.hp===state.maxHp){$('inventory-detail').textContent='生命值已满。';return;}
    if(consume(state,item)){state.hp=Math.min(state.maxHp,state.hp+(item.kind==='apple'?2:1));playTone(500,.12);}
  }
  drawBag();updateHUD();
};
function hurt(amount,source){
  if(!amount||invincible>0||action==='down'||action==='dodge')return;
  if(shield&&source&&equipped(state,'shield')&&Math.cos(heading(state,source)-state.yaw)>.04){
    damageEquipment(state,'shield');invincible=.2;
    say(equipped(state,'shield')?'成功防御':'盾牌损坏');playTone(165,.12,'triangle');return;
  }
  state.hp=Math.max(0,state.hp-amount);invincible=.65;
  begin(state.hp?'hurt':'down',state.hp?.36:1.17);
  playTone(113,.18,'triangle');
}
function respawn(){
  Object.assign(state,state.checkpoint,{hp:state.maxHp});
  viewYaw=state.yaw;mode='ground';action='';velocity=0;climb=null;push=false;invincible=1.8;transition=.55;
  for(const e of state.creatures)if(e.hp>0){e.state='return';e.timer=0;}
  say('你在最近的安全处醒来。');
}
function makeDrop(data){
  const d=world.item(data.id,data.kind,data.x,terrain(data.x,data.z),data.z,data.count);
  drops.set(data.id,d);
}
function strikeEnemy(e,damage){
  if(e.hp<=0)return false;
  e.hp=Math.max(0,e.hp-damage);
  playTone(e.hp?188:94,.17,'triangle');
  if(!e.hp){
    e.falls=1.25;
    if(e.boss){
      state.bossDefeated=true;say('守卫碎裂。滑翔伞所在的石栅正在开启。',5);
      playTone(392,.34,'sine',.13);playTone(587,.38,'sine',.29);
    }else{
      const kind=['sword','shield','bow'][Number(e.id.at(-1))%3];
      for(const [j,type,count] of [[0,kind,1],[1,'arrows',5]]){
        const x=e.x+j*.5,z=e.z,id=e.id+'-loot-'+j;
        const item={id,kind:type,x,z,y:terrain(x,z),count};
        state.drops.push(item);makeDrop(item);
      }
    }
  }
  return true;
}
function canFight(e){return e.hp>0&&(e.boss?state.templeOpen&&state.y>skyY-1&&state.z>55:state.y<skyY-6);}
function swipe(){
  if(!active()||(actionTime>0&&action!=='jump')||!['ground','air'].includes(mode))return;
  if(!equipped(state,'sword')){say('先找到并装备单手剑。');return;}
  push=false;aim=false;begin('attack',.46);
}
function swordContact(){
  const target=state.creatures.filter(e=>canFight(e)&&Math.abs(state.y-baseHeight(e))<1.8&&
    distance(state,e)<(e.boss?3.2:2.25)&&Math.cos(heading(state,e)-state.yaw)>.42)
    .sort((a,b)=>distance(state,a)-distance(state,b))[0];
  if(target&&strikeEnemy(target,1)){
    damageEquipment(state,'sword');
    if(!equipped(state,'sword'))say('短剑损坏。可在背包中装备替代品。');
  }else playTone(265,.05,'triangle');
}
function setAim(on,shoot=false){
  if(on){
    if(!active()||!['ground','air'].includes(mode)||actionTime>0)return;
    if(!equipped(state,'bow')||!state.bag.some(v=>v.kind==='arrows')){say('需要装备弓和箭矢。');return;}
    aim=true;shield=false;push=false;
    return;
  }
  if(!aim)return;
  aim=false;
  if(!shoot||!active())return;
  const ammo=state.bag.find(v=>v.kind==='arrows');
  if(!equipped(state,'bow')||!consume(state,ammo))return;
  damageEquipment(state,'bow');
  const sight=new T.Vector3();
  camera.getWorldDirection(sight);
  const range=58;
  const origin=camera.position.clone();
  const point=firstImpact(origin,origin.clone().addScaledVector(sight,range)).point;
  const launch=new T.Vector3(state.x+.22*Math.cos(state.yaw),state.y+1.37,state.z-.22*Math.sin(state.yaw));
  const direction=point.clone().sub(launch).normalize();
  const arrow=mesh(scene,new T.CylinderGeometry(.013,.013,.56,6),material('#9c673e'),...launch.toArray());
  arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
  shots.push({g:arrow,v:direction.multiplyScalar(35),life:1.84});
  begin('shoot',.26);playTone(353,.068,'triangle');
}
function firstImpact(from,to){
  const span=to.clone().sub(from),length=span.length();
  if(length<1e-5)return {point:to,blocked:false};
  const ray=new T.Ray(from,span.normalize());
  let limit=length,enemy=null,wall=false;
  const probe=new T.Vector3();
  for(let d=0;d<=length+.07;d+=.07){
    const step=Math.min(d,length);
    ray.at(step,probe);
    if(probe.y<terrain(probe.x,probe.z)||world.solids.some(c=>blocked(c,probe.x,probe.y,probe.z,0,0))){
      limit=step;wall=true;break;
    }
  }
  for(const e of state.creatures){
    if(!canFight(e))continue;
    const center=new T.Vector3(e.x,baseHeight(e)+(e.boss?1.45:.83),e.z);
    const hit=ray.intersectSphere(new T.Sphere(center,e.boss?1.1:.62),probe);
    if(!hit)continue;
    const d=from.distanceTo(hit);
    if(d<limit){limit=d;wall=false;enemy=e;}
  }
  return {point:ray.at(limit,new T.Vector3()),blocked:wall,enemy};
}
function projectiles(dt){
  shots=shots.filter(s=>{
    const prior=s.g.position.clone();
    const hit=firstImpact(prior,prior.clone().addScaledVector(s.v,dt));
    s.g.position.copy(hit.point);s.life-=dt;
    if(hit.enemy)strikeEnemy(hit.enemy,1);
    if(hit.enemy||hit.blocked||s.life<=0){
      s.g.removeFromParent();s.g.geometry.dispose();s.g.material.dispose();return false;
    }
    return true;
  });
}
function creatures(dt){
  let alerted=state.creatures.filter(e=>!e.boss&&e.hp>0&&['chase','wind','strike'].includes(e.state)).length;
  for(const e of state.creatures){
    if(e.hp<=0){e.falls=Math.max(0,e.falls-dt);continue;}
    const near=distance(e,state),same=canFight(e)&&Math.abs(state.y-baseHeight(e))<2.45;
    const aggressive=['chase','wind','strike'].includes(e.state);
    if(aggressive&&(!same||near>15)){e.state='return';if(!e.boss)alerted--;}
    if(!['chase','wind','strike'].includes(e.state)&&same&&near<(e.boss?18:8)&&(e.boss||alerted<2)){
      e.state='chase';if(!e.boss)alerted++;
    }
    e.moving=false;e.cool=Math.max(0,e.cool-dt);e.timer-=dt;
    const range=e.boss?2.8:1.4;
    if(e.state==='wind'){
      if(e.timer>0){
        if(e.timer>.25)e.yaw=heading(e,state);
      }else{
        const within=near<(e.slam?4.2:range+.35), facing=e.slam||Math.cos(heading(e,state)-e.yaw)>.22;
        if(same&&within&&facing)hurt(1,e);
        if(e.slam){playTone(64,.3,'triangle');transition=Math.max(transition,.15);}
        e.state='strike';e.timer=.55;
      }
      continue;
    }
    if(e.state==='strike'){
      if(e.timer<=0){e.state='chase';e.cool=e.boss?.54:.76;}
      continue;
    }
    if(e.state==='chase'&&!e.cool&&near<range){
      e.state='wind';e.slam=e.boss&&((e.attacks??0)%2===1);
      e.attacks=(e.attacks??0)+1;e.timer=e.slam?.96:.68;continue;
    }
    const home={x:e.homeX,z:e.homeZ};
    const target=e.state==='chase'?state:e.state==='return'?home:
      {x:home.x+Math.sin(state.time*.32+e.homeX)*2.4,z:home.z+Math.cos(state.time*.32+e.homeX)*2.4};
    if(e.state==='return'&&distance(e,home)<.7)e.state='patrol';
    if(e.boss&&e.state==='patrol'||distance(e,target)<(e.state==='chase'?range*.7:.36))continue;
    const a=heading(e,target),v=e.state==='chase'?(e.boss?2.65:4):1.25;
    for(const offset of [0,.65,-.65,1.15,-1.15]){
      const x=e.x+Math.sin(a+offset)*v*dt,z=e.z+Math.cos(a+offset)*v*dt;
      const separated=state.creatures.every(other=>other===e||other.hp<=0||other.boss!==e.boss||Math.hypot(other.x-x,other.z-z)>.55);
      if(!separated||!legal(x,baseHeight(e),z)||(!e.boss&&waterAt(x,z))||(e.boss&&(z<56||z>65.2||Math.abs(x)>7.6)))continue;
      Object.assign(e,{x,z,yaw:a+offset,moving:true});break;
    }
  }
}

function nearestClimb(){
  return world.solids.filter(c=>c.climb&&state.y<c.y-.13&&state.y+1.65>c.y-c.h+.06&&inside(c,state.x,state.z,.82))
    .sort((a,b)=>Math.abs(a.y-state.y)-Math.abs(b.y-state.y))[0];
}
function grip(c){
  if(!c||mode==='climb'||mode==='mantle')return;
  const dx=(state.x-c.x)/(c.w/2),dz=(state.z-c.z)/(c.d/2);
  const side=Math.abs(dx)>Math.abs(dz)?'x':'z';
  const sign=Math.sign(side==='x'?dx:dz)||1;
  const w=side==='x'?c.w:c.d;
  const tangent=side==='x'?'z':'x',extent=(side==='x'?c.d:c.w)/2-.25;
  state[tangent]=clamp(state[tangent],c[tangent]-extent,c[tangent]+extent);
  state[side]=c[side]+sign*(w/2+radius+.02);
  state.y=Math.max(state.y,terrain(state.x,state.z)+.045);
  state.yaw=side==='x'?-sign*Math.PI/2:sign>0?Math.PI:0;
  climb={c,side,sign,mantle:0,start:null};
  velocity=0;mode='climb';push=false;shield=aim=false;
  if(!state.climbHint){state.climbHint=true;say('摇杆向前或按 W 攀爬，跳跃可松手。',3.2);}
}
function jump(){
  if(!active()||action==='down'||action==='sleep'||push)return;
  if(mode==='climb'){
    state.x-=Math.sin(state.yaw)*.14;state.z-=Math.cos(state.yaw)*.14;
    fallFrom=state.y;velocity=3.7;mode='air';climb=null;invincible=Math.max(invincible,.18);return;
  }
  if(mode==='ground'||mode==='swim'){
    velocity=mode==='swim'?5.5:6.75;mode='air';fallFrom=state.y;if(action!=='attack')begin('jump',.26);
    playTone(252,.075,'triangle');
  }
}
function toggleGlide(){
  if(!active()||!state.glider||!['air','glide'].includes(mode))return;
  if(mode==='air'){mode='glide';velocity=Math.max(velocity,-2.0);begin('deploy',.27);playTone(313,.18);}
  else{mode='air';fallFrom=state.y;begin('fold',.19);}
}
function dodge(){
  if(!active()||mode!=='ground'||actionTime>0)return;
  push=false;aim=shield=false;begin('dodge',.40);
}
function actionInput(){
  let x=joyX,y=joyY;
  x+=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
  y+=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0);
  const mag=Math.min(1,Math.hypot(x,y)),a=viewYaw-Math.atan2(x,y);
  return {x:Math.sin(a)*mag,z:Math.cos(a)*mag,mag,forward:clamp(y,-1,1),sideways:clamp(x,-1,1)};
}
const approachAngle=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
function rotateTo(to,dt){state.yaw+=approachAngle(to,state.yaw)*Math.min(1,dt*14);}
function handleClimb(dt,input){
  const {c,side,sign}=climb;
  if(mode==='mantle'){
    climb.mantle=Math.min(1,climb.mantle+dt/.45);
    const t=climb.mantle;
    state.y=T.MathUtils.lerp(climb.start.y,c.y+.055,Math.sin(t*Math.PI/2));
    state[side]=T.MathUtils.lerp(climb.start[side],c[side]+sign*((side==='x'?c.w:c.d)/2-.49),T.MathUtils.smoothstep(t,.28,1));
    if(t===1){state.y=c.y;mode='ground';climb=null;fallFrom=c.y;begin('land',.19);}
    return;
  }
  const travel=input.forward*dt*2.38;
  const tangent=side==='x'?'z':'x';
  const limit=(side==='x'?c.d:c.w)/2-.34;
  const lateral=input.sideways*dt*1.65*(side==='x'?-sign:sign);
  const next=clamp(state[tangent]+lateral,c[tangent]-limit,c[tangent]+limit);
  if(!world.solids.some(o=>o!==c&&blocked(o,tangent==='x'?next:state.x,state.y,tangent==='z'?next:state.z))){
    state[tangent]=next;
  }
  const minY=Math.max(terrain(state.x,state.z),c.y-c.h-1.1);
  state.y=Math.max(minY,state.y+travel);
  stride+=Math.hypot(travel,lateral)*1.45;
  if(state.y>=c.y-.27){
    climb.start={x:state.x,y:state.y,z:state.z};mode='mantle';
  }else if(travel<0&&state.y<=minY+.001){
    climb=null;mode='air';velocity=0;fallFrom=state.y;
  }
}
function movePlayer(dt){
  const input=actionInput();
  const lastYaw=state.yaw;
  if(mode==='climb'||mode==='mantle'){
    handleClimb(dt,input);speed=0;return 0;
  }
  if(action==='sleep'||action==='down'){speed=0;return 0;}
  const isWater=waterAt(state.x,state.z)&&state.y<lake.y+.12;
  if(isWater&&mode==='ground')mode='swim';
  else if(!isWater&&mode==='swim')mode='ground';
  if(aim||shield)rotateTo(viewYaw,dt);
  else if(input.mag&&!push&&action!=='attack'&&action!=='dodge')rotateTo(Math.atan2(input.x,input.z),dt);
  let targetSpeed=mode==='swim'?2.24:mode==='glide'?5.5:running?6:3;
  let dx=input.x,dz=input.z;
  if(aim||shield)targetSpeed*=.55;
  if(action==='attack'||action==='hurt')targetSpeed*=.38;
  if(action==='dodge'){dx=Math.sin(state.yaw);dz=Math.cos(state.yaw);targetSpeed=8.6;}
  if(mode==='glide'&&!input.mag){dx=Math.sin(state.yaw)*.73;dz=Math.cos(state.yaw)*.73;}
  if(push){
    const c=world.crateSolid;
    if(distance(state,c)>2.05||state.templeOpen||mode!=='ground'){push=false;}
    else{
      const a=heading(state,c),vx=Math.sin(a),vz=Math.cos(a);
      rotateTo(a,dt);
      const advance=clamp(dx*vx+dz*vz,0,1)*1.35*dt;
      if(advance>0){
        const x=c.x+vx*advance,z=c.z+vz*advance;
        const free=legal(x,skyY,z,c)&&!world.solids.some(o=>o!==c&&o!==world.gateSolid&&blocked(o,x,skyY,z,.69,1.03));
        if(free){Object.assign(state.crate,{x,z});Object.assign(c,{x,z});state.x+=vx*advance;state.z+=vz*advance;}
      }
      if(distance(c,plate)<.38){
        state.templeOpen=true;push=false;
        Object.assign(state.crate,{x:plate.x,z:plate.z});
        say('压力机关触发，石门正在升起。',4);playTone(196,.6,'triangle');
      }
      speed=advance/dt;stride+=advance;return 0;
    }
  }
  const x=state.x+dx*dt*targetSpeed,z=state.z+dz*dt*targetSpeed,previous={x:state.x,z:state.z},previousY=state.y;
  if(legal(x,state.y,state.z))state.x=x;
  if(legal(state.x,state.y,z))state.z=z;
  if(mode==='air'&&input.mag&&invincible<.13&&(Math.abs(state.x-x)>.01||Math.abs(state.z-z)>.01)){
    const wall=nearestClimb();
    if(wall){grip(wall);return 0;}
  }
  const traveled=distance(previous,state);
  speed=traveled/dt;stride+=traveled;
  if(mode==='ground'||mode==='swim'){
    const ground=floorAt(state.x,state.z,state.y+.14);
    if(ground<state.y-.43&&mode!=='swim'){
      mode='air';velocity=0;fallFrom=state.y;
    }else{
      state.y=ground;
      if(state.glider&&state.bossDefeated&&state.skyDeparture&&ground<10&&!state.returned)activatePortals();
    }
  }else{
    if(mode==='glide')velocity=T.MathUtils.lerp(velocity,-1.55,Math.min(1,dt*7));
    else velocity-=15.6*dt;
    state.y+=velocity*dt;
    if(velocity>0){
      const ceiling=world.solids.find(c=>!c.disabled&&inside(c,state.x,state.z,.14)&&previousY+1.62<=c.y-c.h&&state.y+1.62>c.y-c.h);
      if(ceiling){state.y=ceiling.y-ceiling.h-1.63;velocity=-.2;}
    }
    const ground=floorAt(state.x,state.z,previousY);
    fallFrom=Math.max(fallFrom,state.y);
    if(velocity<=0&&state.y<=ground){
      const protectedLanding=mode==='glide'||waterAt(state.x,state.z)&&ground<lake.y;
      const fromSky=state.skyDeparture||fallFrom>=skyY-1;
      state.y=ground;mode=waterAt(state.x,state.z)&&ground<lake.y?'swim':'ground';velocity=0;
      const drop=fallFrom-ground;
      if(drop>5.7&&!protectedLanding)hurt(Math.ceil((drop-4.6)/4.3));
      else if(drop>.6&&action!=='attack')begin('land',.22);
      if(state.glider&&state.bossDefeated&&fromSky&&ground<10&&!state.returned){
        activatePortals();
      }
    }
  }
  return clamp(approachAngle(state.yaw,lastYaw)/Math.max(dt,.001)*.14,-1,1);
}

function activatePortals(){
  state.returned=state.portals=true;
  say('两座传送阵苏醒。今后可从传送阵往返。',5);
  transition=.9;
  [330,440,659].forEach((f,i)=>playTone(f,.4,'sine',i*.12));
}

function gateUpdate(dt){
  Object.assign(world.crateSolid,state.crate);
  world.crate.position.set(state.crate.x,skyY,state.crate.z);
  world.gate.position.y=T.MathUtils.damp(world.gate.position.y,state.templeOpen?skyY+3.75:skyY,3.15,dt);
  world.gateSolid.disabled=world.gate.position.y>skyY+2.0;
  world.pressure.position.y=T.MathUtils.damp(world.pressure.position.y,skyY+(state.templeOpen?.021:.075),7,dt);
  world.floorGlyph.position.y=world.pressure.position.y+.079;
  world.lootRail.position.y=T.MathUtils.damp(world.lootRail.position.y,state.bossDefeated?skyY-2.45:skyY,4,dt);
  world.lootSolid.disabled=world.lootRail.position.y<skyY-1.9;
  for(const g of world.glyphs){
    const target=state.portals?1.25:.09;
    g.emissiveIntensity=T.MathUtils.damp(g.emissiveIntensity,target,1.9,dt);
    g.emissive.set(state.portals?'#35bfec':'#133e45');
    g.color.set(state.portals?'#8dddfb':'#365858');
  }
}
function nextInteraction(){
  if(action==='sleep'||action==='down'||mode==='climb'||mode==='mantle')return null;
  if(push)return {label:'松开石块',run:()=>{push=false;}};
  const candidates=world.seeds.filter(d=>!state.collected.includes(d.id)&&
    (d.kind!=='glider'||state.bossDefeated&&world.lootSolid.disabled)&&distance(d,state)<(d.kind==='apple'?1.75:1.37)&&Math.abs(d.y-state.y)<(d.kind==='apple'?3.05:1.65));
  candidates.sort((a,b)=>distance(a,state)-distance(b,state));
  if(candidates.length){
    const d=candidates[0];
    return {label:(d.kind==='apple'?'采摘':'拾取')+names[d.kind],run:()=>{
      if(d.kind==='fragment'){
        if(!collectFragment(state,d.id))return;
        if(state.fragments.length===4){say('四块碎片汇聚 · 最大生命值增加一颗爱心',5);transition=1.16;[392,523,659,784].forEach((f,i)=>playTone(f,.44,'sine',i*.13));}
        else{say('爱心碎片 '+state.fragments.length+'/4');playTone(650,.17);}
      }else if(d.kind==='glider'){
        state.glider=true;state.skyDeparture=true;say('获得滑翔伞。回到地面可以唤醒传送阵。',5);playTone(659,.35);
      }else if(!addItem(state,d.kind,d.count,d.id)){say('背包已满。');return;}
      else{say('获得'+names[d.kind]+(d.count>1?' ×'+d.count:''));playTone(481,.13);}
      state.collected.push(d.id);
    }};
  }
  if(mode==='ground'&&distance(state,world.crateSolid)<1.77&&state.y>skyY-.4&&!state.templeOpen){
    return {label:'推石块',run:()=>{push=true;say('朝石块移动，将它推到发光的压力板上。',4);}};
  }
  const g=gates.findIndex(p=>distance(p,state)<1.88&&Math.abs(p.y-state.y)<1.5);
  if(g>=0&&state.portals&&mode==='ground')return {label:'传送',run:()=>{
    const dest=gates[1-g];Object.assign(state,dest);velocity=0;fallFrom=dest.y;mode='ground';viewYaw=state.yaw=g?0:.16;
    transition=.9;playTone(520,.25);say(g?'返回地面草原':'抵达天空神殿');
  }};
  if(distance(state,campfire)<2.65&&Math.abs(state.y-campfire.y)<.65&&mode==='ground'){
    return isSafe()?{label:'休息',run:()=>{state.checkpoint={x:state.x,y:state.y,z:state.z};begin('sleep',1.45);}}:null;
  }
  const c=nearestClimb();
  if(c&&mode==='ground')return {label:'攀爬',run:()=>grip(c)};
  return null;
}
function interact(){if(active())nextInteraction()?.run();}
function updateHUD(){
  const cells=Math.ceil(state.maxHp/2), display=$('hearts');
  const signature=state.hp+'/'+state.maxHp;
  if(display.dataset.hp!==signature){
    display.dataset.hp=signature;
    display.setAttribute('aria-label',state.hp/2+' / '+state.maxHp/2+' 颗爱心');
    display.replaceChildren(...Array.from({length:cells},(_,i)=>{
      const span=document.createElement('span');span.className='heart';span.textContent='♥';
      span.style.setProperty('--fill',clamp((state.hp-i*2)/2,0,1)*100+'%');return span;
    }));
  }
  const next=nextInteraction(), button=$('interact');
  button.hidden=!next;if(next&&button.textContent!==next.label)button.textContent=next.label;
  $('glide').hidden=!state.glider||!['air','glide'].includes(mode);
  $('glide').textContent=mode==='glide'?'收起滑翔伞':'滑翔';
  $('aim-mark').hidden=!aim;
  const boss=state.creatures.find(e=>e.boss);
  $('boss-hud').hidden=!(state.templeOpen&&!state.bossDefeated&&state.y>skyY-2&&state.z>55);
  $('boss-hud').querySelector('meter').value=boss.hp;
}
function tick(dt){
  state.time+=dt;
  if(state.time>=crackleAt&&distance(state,campfire)<5&&Math.abs(state.y-campfire.y)<2.5){
    crackleAt=state.time+.28+Math.random()*.58;
    playTone(58+Math.random()*42,.042,'triangle',0,.26);
  }
  invincible=Math.max(0,invincible-dt);transition=Math.max(0,transition-dt);notice=Math.max(0,notice-dt);
  if(!notice)$('notice').textContent='';
  if(actionTime>0){
    actionTime=Math.max(0,actionTime-dt);
    if(action==='attack'&&!hitDone&&actionTime<.26){hitDone=true;swordContact();}
    if(actionTime===0){
      if(action==='sleep'){
        state.time=(Math.floor(state.time/1200)+1)*1200+260;
        state.hp=state.maxHp;transition=.9;say('晨光照亮了岛屿。');
      }
      if(action==='down')respawn();
      action='';
    }
  }
  const turn=movePlayer(dt);
  gateUpdate(dt);creatures(dt);projectiles(dt);
  if(state.y>skyY-.2&&state.z>39&&state.z<46&&mode==='ground'&&isSafe())state.checkpoint={x:state.x,y:state.y,z:state.z};
  if(mode==='ground'&&state.y<8&&distance(state,{x:-9,z:-40})<7&&isSafe())state.checkpoint={x:state.x,y:state.y,z:state.z};
  pose(model,{speed,stride,turn,pitch,mode,action,phase:1-actionTime/actionDuration,block:shield,aim,
    sword:!!equipped(state,'sword'),shield:!!equipped(state,'shield'),bow:!!equipped(state,'bow')},dt);
  updateHUD();
}

function clearInput(){
  keys.clear();joyX=joyY=0;moveTouch=lookTouch=null;
  $('stick').firstElementChild.style.transform='';shield=false;setAim(false);
}
function toggleRun(){
  if(!active())return;
  running=!running;$('run').setAttribute('aria-pressed',String(running));
}
function guard(on){
  if(on&&(!active()||!['ground','air'].includes(mode)||!equipped(state,'shield')))return;
  shield=on;
  if(on){push=false;setAim(false);}
}
for(const [id,fn] of Object.entries({run:toggleRun,jump,attack:swipe,dodge,interact,glide:toggleGlide})){
  const button=$(id);
  button.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();
    fn();
  };
  button.onclick=e=>{if(e.detail===0)fn();};
}
function hold(id,on,off){
  const button=$(id);let owner=null;
  button.onpointerdown=e=>{
    if(owner!=null)return;
    owner=e.pointerId;button.setPointerCapture(owner);on();
  };
  const end=(e,commit)=>{
    if(e.pointerId!==owner)return;
    owner=null;off(commit);
  };
  button.onpointerup=e=>end(e,true);
  button.onpointercancel=button.onlostpointercapture=e=>end(e,false);
}
hold('block',()=>guard(true),()=>guard(false));
hold('bow',()=>setAim(true),shoot=>setAim(false,shoot));
const stick=$('stick');
function moveStick(e){
  if(e.pointerId!==moveTouch)return;
  const rect=stick.getBoundingClientRect(),limit=rect.width*.36;
  const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
  const divisor=Math.max(limit,Math.hypot(x,y));
  joyX=x/divisor;joyY=-y/divisor;
  stick.firstElementChild.style.transform='translate('+joyX*limit+'px,'+(-joyY*limit)+'px)';
}
stick.onpointerdown=e=>{
  if(moveTouch!=null||!active())return;
  moveTouch=e.pointerId;stick.setPointerCapture(moveTouch);moveStick(e);
};
stick.onpointermove=moveStick;
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
  if(e.pointerId!==moveTouch)return;
  moveTouch=null;joyX=joyY=0;stick.firstElementChild.style.transform='';
};
const canvas=renderer.domElement;
canvas.onpointerdown=e=>{
  if(lookTouch!=null||!active())return;
  lookTouch=e.pointerId;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(lookTouch);
};
canvas.onpointermove=e=>{
  if(e.pointerId!==lookTouch||!active())return;
  viewYaw-=(e.clientX-lastX)*.006;
  pitch=clamp(pitch-(e.clientY-lastY)*.005,-.49,.95);
  lastX=e.clientX;lastY=e.clientY;
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===lookTouch)lookTouch=null;};
const hotkeys={ShiftLeft:toggleRun,ShiftRight:toggleRun,Space:jump,KeyJ:swipe,KeyQ:dodge,KeyG:toggleGlide,
  KeyE:interact,KeyI:openBag,KeyK:()=>guard(true),KeyL:()=>setAim(true),Escape:pause};
window.addEventListener('keydown',e=>{
  if(!active())return;
  if(e.code in hotkeys||['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  keys.add(e.code);
  if(!e.repeat)hotkeys[e.code]?.();
});
window.addEventListener('keyup',e=>{
  keys.delete(e.code);
  if(e.code==='KeyK')guard(false);
  if(e.code==='KeyL')setAim(false,true);
});
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',clearInput);
for(const name of ['contextmenu','dragstart','selectstart','gesturestart','gesturechange','gestureend']){
  document.addEventListener(name,e=>e.preventDefault(),{passive:false});
}
document.addEventListener('touchmove',e=>{if(!e.target.closest('dialog'))e.preventDefault();},{passive:false});

let shoulder=0;
const target=new T.Vector3(), behind=new T.Vector3(), probe=new T.Vector3(), alternative=new T.Vector3();
const dayColor=new T.Color('#9fcdd3'), dawnColor=new T.Color('#d8ad8c'), nightColor=new T.Color('#263f59'), currentSky=new T.Color();
function render(dt,now){
  shadowAge+=dt;
  if(shadowAge>=.092){
    renderer.shadowMap.needsUpdate=true;
    shadowAge=0;
  }
  const t=state.time/1200*Math.PI*2;
  const altitude=Math.sin(t-.22), daylight=T.MathUtils.smoothstep(altitude,-.28,.22);
  currentSky.copy(nightColor).lerp(dayColor,daylight);
  currentSky.lerp(dawnColor,Math.pow(1-Math.min(1,Math.abs(altitude)*4.2),2)*.62);
  scene.background.copy(currentSky);scene.fog.color.copy(currentSky);
  skyUniforms.horizon.value.copy(currentSky);
  skyUniforms.zenith.value.set('#192a4b').lerp(new T.Color('#3d8bbb'),daylight);
  skyUniforms.sun.value.set(Math.cos(t)*.9,altitude,-.44).normalize();
  skyUniforms.day.value=daylight;
  light.intensity=.7+1.26*daylight;
  sun.intensity=.15+2.40*daylight;sun.color.setRGB(1,.75+.21*daylight,.60+.29*daylight);
  sunTarget.position.set(state.x,state.y,state.z);sunTarget.updateMatrixWorld();
  sun.position.set(state.x+Math.cos(t)*41,state.y+Math.max(8,altitude*51),state.z-24);
  world.animate(now,daylight);
  model.root.position.set(state.x,state.y,state.z);
  model.root.rotation.y=state.yaw;
  const inTitle=!playing;
  if(inTitle)pose(model,{mode:'ground',speed:0,stride:0,pitch:0,aim:false,block:false,action:'',phase:0,turn:0},dt);
  const desired=inTitle?7.1:aim?3.25:5.75;
  const yaw=inTitle?-.70:viewYaw,angle=inTitle?.24:pitch;
  shoulder=T.MathUtils.damp(shoulder,aim?.79:0,10,dt);
  let offsetX=-Math.cos(yaw)*shoulder,offsetZ=Math.sin(yaw)*shoulder;
  const openShoulder=()=>!world.solids.some(c=>blocked(c,state.x+offsetX,state.y+.92,state.z+offsetZ,.14,.40));
  if(!openShoulder()){offsetX*=-1;offsetZ*=-1;}
  const shoulderFree=openShoulder();
  target.set(state.x+(shoulderFree?offsetX:0),state.y+(action==='down'?.65:1.28),state.z+(shoulderFree?offsetZ:0));
  behind.set(-Math.sin(yaw)*Math.cos(angle),Math.sin(angle),-Math.cos(yaw)*Math.cos(angle));
  function clearLength(ray){
    for(let dist=.28;dist<=desired;dist+=.11){
      probe.copy(target).addScaledVector(ray,dist);
      if(probe.y<terrain(probe.x,probe.z)+.20||
        world.solids.some(c=>blocked(c,probe.x,probe.y-.10,probe.z,.11,.20))){
        return Math.max(.25,dist-.14);
      }
    }
    return desired;
  }
  let length=clearLength(behind);
  if(length<1.8){
    for(const spread of [-.47,.47,-.83,.83]){
      const shaft=yaw+spread,elevation=clamp(angle+.16,-.49,.96);
      alternative.set(-Math.sin(shaft)*Math.cos(elevation),Math.sin(elevation),-Math.cos(shaft)*Math.cos(elevation));
      const open=clearLength(alternative);
      if(open>length+.15){length=open;behind.copy(alternative);}
      if(length>2.55)break;
    }
  }
  camDistance=length<camDistance?length:T.MathUtils.damp(camDistance,length,6.5,dt);
  if(transition>.1)camDistance=Math.min(camDistance,length);
  camera.position.copy(target).addScaledVector(behind,camDistance);
  camera.lookAt(target);sky.position.copy(camera.position);
  model.root.visible=camDistance>.74&&(!aim||shoulderFree);
  for(const d of world.seeds){
    d.g.visible=distance(d,state)<57&&!state.collected.includes(d.id)&&(d.kind!=='glider'||state.bossDefeated);
    if(d.g.visible&&['fragment','glider'].includes(d.kind)){d.g.rotation.y=now*.79;d.g.position.y=d.y+Math.sin(now*2.48+d.x)*.083;}
  }
  drawCreatures(creatureModels,state.creatures,now,state.templeOpen,state);
  if(transition>.26)renderer.toneMappingExposure=1.15+Math.min(.75,transition*.57);
  else renderer.toneMappingExposure=T.MathUtils.damp(renderer.toneMappingExposure,1.15,6.5,dt);
  renderer.render(scene,camera);
}
function resize(){
  renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
addEventListener('resize',resize);
resize();refreshMenu();$("new").disabled=false;
$('boot').textContent='WASD 或摇杆移动 · 拖动画面旋转镜头';
let previous=performance.now(),remainder=0,performanceSample=0,performanceFrames=0,detail=softwareRenderer?0:2;
function adjustDetail(elapsed){
  if(!playing||document.hidden){performanceSample=performanceFrames=0;return;}
  performanceSample+=elapsed;performanceFrames++;
  if(performanceSample<2.2)return;
  if(performanceFrames/performanceSample<19&&detail>0){
    detail--;
    renderer.setPixelRatio(defaultScale*(detail===1?.8:.64));
    if(!detail){renderer.shadowMap.enabled=false;world.setDetail(true);}
    resize();
  }
  performanceSample=performanceFrames=0;
}
function frame(now){
  requestAnimationFrame(frame);
  const elapsed=Math.max(0,(now-previous)/1000);
  const dt=Math.min(.20,elapsed);previous=now;
  adjustDetail(elapsed);
  if(active()){
    viewYaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*dt*1.75;
    pitch=clamp(pitch+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*dt*1.15,-.49,.95);
    remainder+=dt;
    while(remainder>=1/90){tick(1/90);remainder-=1/90;}
  }else remainder=0;
  if(!document.hidden)render(dt,playing?state.time:now/1000);
}
requestAnimationFrame(frame);
