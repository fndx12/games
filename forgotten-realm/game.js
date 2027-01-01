import {makeKingdom,castleContains,frostContains} from './kingdom.js?v=6';
import {forestTemple,castle,inRiver,riverY,inCastleLake} from './kingdom-config.js?v=6';
import {makeFrontier} from './frontier.js?v=6';
import {below,skyLayer,elements,frontier} from './frontier-config.js?v=6';
import {makeActivities} from './activities.js?v=6';
import {weapons,catalog,slotOf,attackDamage,speedFactor,bagCapacity,maxDurability,attachments,weaponReach,weaponElement} from './equipment.js?v=6';
import {village,near,skySatellites,darkForest} from './regions.js?v=6';
import {createAudio} from './audio.js?v=6';
import * as T from '../forest-survival/three.module.js';
import {hero,pose,mesh,material,gear} from './models.js?v=6';
import {createCreatures,drawCreatures} from './creatures.js?v=6';
import {createWorld,terrain,coast,lake,lakeDistance,inside,skyY,gates,plate,campfire} from './world.js?v=6';
import {addItem,collectFragment,consume,damageEquipment,equipped,names,newState,readSave,writeSave,grantHeart,dayAt} from './state.js?v=6';

const $=id=>document.getElementById(id);
const clamp=T.MathUtils.clamp;
const radius=.27;
const view=$('scene');
const scene=new T.Scene();
const slashArc=new T.Mesh(new T.RingGeometry(.90,1.28,28,1,-1.16,2.32),
  new T.MeshBasicMaterial({color:'#ffd76c',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));
slashArc.rotation.x=-Math.PI/2;slashArc.visible=false;scene.add(slashArc);
let slashTime=0;
const camera=new T.PerspectiveCamera(58,1,.08,730);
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
renderer.setPixelRatio(softwareRenderer?.48*defaultScale:defaultScale);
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
if(softwareRenderer)world.setDetail(true);
const sound=createAudio();
const clipNames={magic:'rune',slime:'impact',skeleton:'bone',goblin:'club',chest:'latch',trade:'latch',fish:'water',cook:'fire'};
const clips=new Map();
function wakeEffects(){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return null;
  audio??=new Context();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  return audio;
}
function prepareCue(file,context){
  if(!clips.has(file)){
    const clip=fetch('./effects/'+file+'.mp3').then(response=>{
      if(!response.ok)throw Error('Sound asset unavailable');
      return response.arrayBuffer();
    }).then(data=>context.decodeAudioData(data)).catch(()=>null);
    clips.set(file,clip);
  }
  return clips.get(file);
}
function cue(kind){
  const file=clipNames[kind],context=audio;
  if(!file||!context||!sound.effects())return;
  prepareCue(file,context).then(clip=>{
    if(!clip||!playing||!sound.effects())return;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=clip;gain.gain.value=sound.effects()*.48;
    source.connect(gain).connect(context.destination);source.start();
  });
}
let state=newState(),playing=false;
let mode='ground',speed=0,velocity=0,fallFrom=state.y,climb=null,push=false;
let action='',actionTime=0,actionDuration=1,hitDone=false,invincible=0;
let viewYaw=0,pitch=.23,stride=0,running=false,shield=false,aim=false,notice=0;
let camDistance=5.85,selected=null,joyX=0,joyY=0,moveTouch=null,lookTouch=null,lastX=0,lastY=0;
let crackleAt=0;
let hookAim=false,swimReserve=14,parryAt=-10,staffAt=0;
let aimSeconds=0,dodgeReady=0,dodgeGround=0,lastSafe=null;
let recoilX=0,recoilZ=0;
const bodyRadius=e=>e.kind==='slime'?(e.boss?1.78:.64):e.boss?1:.35;
let audio=null,shots=[],hostile=[],transition=0,shadowAge=1;
const keys=new Set(), drops=new Map();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const isSafe=()=>!state.creatures.some(e=>e.hp>0&&Math.abs(baseHeight(e)-state.y)<3&&distance(state,e)<10&&(!e.boss||state.templeOpen));
const baseHeight=e=>(e.level??terrain(e.x,e.z))+(e.flight??0);
const active=()=>playing&&!document.querySelector('dialog[open]')&&!document.hidden;
const blocked=(c,x,y,z,pad=radius,height=1.62)=>!c.disabled&&y<c.y-.055&&y+height>c.y-c.h+.06&&inside(c,x,z,pad);
const legal=(x,y,z,skip)=>storyLegal(x,y,z)&&coast(x,z)<.955&&!world.solids.some(c=>c!==skip&&blocked(c,x,y,z));
function recoverPosition(){
  const embedded=world.solids.some(c=>state.y<c.y-.13&&blocked(c,state.x,state.y,state.z,-.035));
  if(!embedded&&storyLegal(state.x,state.y,state.z)&&coast(state.x,state.z)<.955&&state.y>=terrain(state.x,state.z)-.20)return false;
  const candidates=[lastSafe&&distance(state,lastSafe)<5&&Math.abs(state.y-lastSafe.y)<3?lastSafe:null];
  for(const r of [.35,.7,1.2,2,3,4.5])for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=state.x+Math.sin(a)*r,z=state.z+Math.cos(a)*r;
    const y=floorAt(x,z,state.y+.12);
    if(Math.abs(state.y-y)<2&&!world.solids.some(c=>!inside(c,state.x,state.z,radius)&&blocked(c,(x+state.x)/2,y,(z+state.z)/2)))candidates.push({x,y,z});
  }
  const p=candidates.find(p=>p&&legal(p.x,p.y,p.z));
  if(!p)return false;
  Object.assign(state,p);mode='ground';climb=null;velocity=0;fallFrom=p.y;push=false;action='';actionTime=0;
  say('已移至附近的安全落脚点。');return true;
}
function storyLegal(x,y,z){
  if(!playing)return true;
  if(state.memories.length<8&&castleContains(x,z))return false;
  if(!(state.frontier.plate&&state.frontier.lift)&&frostContains(x,z))return false;
  return true;
}
function waterTop(x,z){return inRiver(x,z)?riverY(z):inCastleLake(x,z)?.95:lake.y;}
function waterAt(x,z){return (inRiver(x,z)||inCastleLake(x,z)||lakeDistance(x,z)<1.04)&&terrain(x,z)<waterTop(x,z)-.23;}
function floorAt(x,z,fromY){
  let y=waterAt(x,z)?waterTop(x,z)-.56:terrain(x,z);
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
function discardShot(root){
  root.removeFromParent();root.traverse(part=>{if(part.isMesh){part.geometry.dispose();part.material.dispose();}});
}
function cleanShots(){
  for(const arrow of [...shots,...hostile])discardShot(arrow.g);
  shots=[];hostile=[];
}
function start(saved){
  state=saved;playing=true;
  if(!storyLegal(state.x,state.y,state.z)){
    const x=state.memories.length<8&&castleContains(state.x,state.z)?castle.x:12;
    const z=x===castle.x?castle.z-34:-561;
    Object.assign(state,{x,z,y:x===castle.x?3.9:terrain(x,z)});
  }
  $('difficulty').textContent='难度 · '+(state.difficulty==='easy'?'简单':'普通');
  kingdom.reset();hookAim=false;swimReserve=14;staffAt=0;recallAim=false;lastSafe=null;dodgeReady=0;recoilX=recoilZ=0;crackleAt=state.time;
  const context=wakeEffects();
  if(context)for(const file of new Set(Object.values(clipNames)))prepareCue(file,context);viewYaw=state.yaw;pitch=.23;
  velocity=0;climb=null;push=false;speed=0;mode='ground';stride=0;
  action='';actionTime=0;invincible=0;fallFrom=state.y;aim=shield=running=false;
  $('run').setAttribute('aria-pressed','false');clearInput();cleanShots();expansion.reset();
  for(const item of drops.values()){
    world.seeds.splice(world.seeds.indexOf(item),1);item.g.removeFromParent();
  }
  drops.clear();
  for(const data of state.drops)if(!state.collected.includes(data.id))makeDrop(data);
  gateUpdate(1);activities.reset(state);
  const ground=floorAt(state.x,state.z,state.y);
  mode=state.y>ground+.35?'air':waterAt(state.x,state.z)&&state.y<waterTop(state.x,state.z)?'swim':'ground';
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
  playing=false;$('settings').close();clearInput();$('hud').hidden=true;$('title').hidden=false;refreshMenu();
};
$('save').onclick=()=>{
  try{writeSave(localStorage,state);$('save-status').textContent='旅程已保存。';playTone(620,.18);}
  catch{$('save-status').textContent='存档失败，请检查浏览器的存储设置。';}
};
function pause(){
  if(!playing)return;
  $('save-status').textContent='';
  $('settings').showModal();clearInput();
}
$('pause').onclick=pause;
$('unstuck').onclick=()=>{
  $('settings').close();
  if(!recoverPosition())say('附近没有需要脱离的障碍。');
};
function openBag(){if(active()){selected=null;drawBag();$('inventory').showModal();clearInput();}}
$('bag').onclick=openBag;
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
function drawBag(){
  const slots=$('slots');slots.replaceChildren();
  for(let i=0;i<bagCapacity;i++){
    const item=state.bag[i],b=document.createElement('button');
    b.type='button';b.disabled=!item;
    b.textContent=item?names[item.kind]+(item.count>1?' ×'+item.count:''):'·';
    b.setAttribute('aria-pressed',String(item?.id===selected));
    b.onclick=()=>{selected=item.id;drawBag();};slots.append(b);
  }
  const item=state.bag.find(i=>i.id===selected);
  const equippedNow=item&&state.equipped[slotOf(item.kind)]===item.id;
  const detail=item?names[item.kind]+(weapons[item.kind]?' · 攻击 '+attackDamage(state,item):'')+(item.kind==='staff'?' · 无限耐久':item.durability!=null?' · 耐久 '+item.durability+'/'+maxDurability(item):'')+(equippedNow?' · 已装备':''):'选择物品 · '+state.bag.length+'/'+bagCapacity;
  $('inventory-detail').textContent=detail+(state.glider?' · 已获得滑翔伞':'')+' · 爱心碎片 '+state.fragments.length+'/4';
  if(item?.attachment)$('inventory-detail').textContent+=' · '+names[item.attachment];
  $('fuse').hidden=!item||slotOf(item.kind)!=='sword'||item.kind==='staff';
  $('item-discard').disabled=!item||Boolean(catalog[item?.kind]?.unique);
  $('item-use').disabled=!(item&&(item.durability>0||catalog[item.kind]?.health||['winter','torch'].includes(item.kind)));
  $('item-use').textContent=item?.kind==='winter'?(state.warm?'脱下':'穿上'):
    item?.kind==='torch'?(state.torch?'收起':'手持火把'):item?.durability!=null?'装备':'食用';
}
$('item-use').onclick=()=>{
  const item=state.bag.find(i=>i.id===selected);
  if(!item)return;
  if(item.kind==='winter')state.warm=!state.warm;
  else if(item.kind==='torch')state.torch=!state.torch;
  else if(item.durability>0){state.torch=false;state.equipped[slotOf(item.kind)]=item.id;}
  else if((catalog[item.kind]?.health)){
    const info=catalog[item.kind];
    if(state.hp===state.maxHp){$('inventory-detail').textContent='恢复值已满。';return;}
    if(consume(state,item)){
      state.hp=Math.min(state.maxHp,state.hp+(info.health??0));
      playTone(500,.12);
    }
  }
  drawBag();updateHUD();
};
function hurt(amount,source){
  if(!amount||invincible>0||action==='down'||action==='dodge')return;
  if(shield&&source&&equipped(state,'shield')&&Math.cos(heading(state,source)-state.yaw)>.04){
    damageEquipment(state,'shield');invincible=.2;
    say(equipped(state,'shield')?'成功防御':'盾牌损坏');playTone(165,.12,'triangle');return;
  }
  state.hp=Math.max(0,state.hp-amount*(source&&state.difficulty==='easy'?.5:1));invincible=.65;
  if(!state.hp){aim=false;hookAim=false;kingdom.reset();$('hud').classList.remove('air-focus');}
  begin(state.hp?'hurt':'down',state.hp?.36:1.17);
  playTone(113,.18,'triangle');
}
function respawn(){
  kingdom.reset();hookAim=false;aim=shield=false;swimReserve=14;
  Object.assign(state,state.checkpoint,{hp:state.maxHp});
  activities.release();expansion.reset();viewYaw=state.yaw;mode='ground';action='';velocity=0;climb=null;push=false;invincible=1.8;transition=.55;
  for(const e of state.creatures)if(e.hp>0){e.state='return';e.timer=0;}
  say('你在最近的安全处醒来。');
}
function makeDrop(data){
  const d=world.item(data.id,data.kind,data.x,data.level??terrain(data.x,data.z),data.z,data.count);
  drops.set(data.id,d);
}
function strikeEnemy(e,damage,element){
  if(e.hp<=0)return false;
  e.hp=Math.max(0,e.hp-damage);
  playTone(e.hp?188:94,.17,'triangle');
  if(element){
    expansion.flash(e.x,baseHeight(e)+.9,e.z,elements[element].color);cue('magic');
    if(e.hp>0&&element==='fire'){e.burn=3;e.burnTick=1;}
    if(e.hp>0&&element!=='fire')e.stun=elements[element].duration*(e.boss?.42:1);
  }
  if(!e.hp){
    e.falls=1.25;
    if(e.id==='temple-keeper'){
      state.bossDefeated=true;grantHeart(state,'temple');
      say('天空守卫碎裂。生命上限增加，滑翔伞的石栅正在开启。',5);
    }else if(e.id==='forest-scorpion'){
      state.story.hook=true;grantHeart(state,'forest');say('机械蝎子落定。已解锁钩索，生命上限增加。',5);
    }else if(e.id==='royal-mage'){
      state.story.mageDefeated=true;state.story.replay=false;say('封印松动。取走法杖，前往监牢释放公主。',6);
    }else if(e.id==='ice-dragon'){
      state.iceDefeated=true;grantHeart(state,'dragon');state.gold+=80;
      say('冰龙倒下。生命上限增加，可在神殿后厅选择一件武器。',6);
    }else if(e.id==='mire-crown'){
      state.slimeDefeated=true;grantHeart(state,'slime');
      say('泥冠史莱姆落定。生命上限增加，幽影宝箱已解锁。',5);
    }else{
      const kind=e.frost&&e.kind==='goblin'?'iceSword':e.elite?'stormOre':
        {stone:'sword',slime:e.frost?'iceOre':'berries',goblin:'longsword',skeleton:'bow',bat:'wood',scorpion:'rock'}[e.kind];
      state.gold+=e.level==null?8:12;
      for(const [j,type,count] of [[0,kind,1],[1,'arrows',4],[2,e.kind==='goblin'?'fang':e.kind==='slime'?'rock':'horn',1]]){
        const x=e.x+j*.5,z=e.z,id=e.id+'-'+state.worldDay+'-loot-'+j;
        const item={id,kind:type,x,z,y:baseHeight(e),level:e.level,count};
        state.drops.push(item);makeDrop(item);
      }
    }
  }
  return true;
}
function canFight(e){
  if(e.hp<=0)return false;
  if(below(state.x)!==below(e.x))return false;
  if(e.castle)return state.memories.length===8&&castleContains(state.x,state.z)&&state.y>2&&state.y<10;
  if(e.id==='forest-scorpion')return state.story.forestOpen&&Math.abs(state.x-forestTemple.x)<9&&state.z>forestTemple.z+.8&&state.z<forestTemple.z+15;
  if(e.id==='ice-dragon')return state.frontier.plate&&state.frontier.lift&&state.z<-612&&state.z>-648&&Math.abs(state.x-12)<15;
  if(e.id==='temple-keeper')return state.templeOpen&&state.y>skyY-1&&state.z>55;
  if(e.level!=null)return Math.abs(state.y-e.level)<2.45;
  return !skyLayer(state.x,state.y,state.z)&&!near(state,village,village.radius);
}
function swipe(){
  if(aim){setAim(false,true,true);return;}
  if(!active()||shield||(actionTime>0&&action!=='jump')||!['ground','air'].includes(mode))return;
  if(!equipped(state,'sword')){say('先找到并装备单手剑。');return;}
  const weapon=weapons[equipped(state,'sword').kind];
  if(equipped(state,'sword').kind==='staff'&&state.time<staffAt)return;
  state.torch=false;push=false;aim=false;begin('attack',weapon.time/speedFactor(state));
}
function swordContact(){
  const item=equipped(state,'sword'),weapon=weapons[item?.kind];
  if(!weapon)return;
  const reach=weaponReach(item),element=item.kind==='staff'?state.staffElement:weaponElement(item);
  const target=state.creatures.filter(e=>canFight(e)&&Math.abs(state.y-baseHeight(e))<1.8&&
    distance(state,e)<reach+(e.boss?.9:0)&&(distance(state,e)<.25||Math.cos(heading(state,e)-state.yaw)>.36))
    .sort((a,b)=>(distance(state,a)+Math.abs(approachAngle(heading(state,a),state.yaw))*.55)-(distance(state,b)+Math.abs(approachAngle(heading(state,b),state.yaw))*.55))[0];
  if(target&&distance(target,state)>.2)rotateTo(heading(state,target),.026);
  const origin=new T.Vector3(state.x,state.y+1,state.z),tip=origin.clone();
  if(item.kind==='staff'){
    staffAt=state.time+2;
    origin.y+=.38;
    const end=origin.clone().add(new T.Vector3(Math.sin(state.yaw)*15,0,Math.cos(state.yaw)*15));
    const impact=firstImpact(origin,end);
    if(impact.enemy)strikeEnemy(impact.enemy,8,element);
    expansion.hit(origin,impact.point,element);
    expansion.flash(...impact.point.toArray(),elements[element].color);cue('magic');return;
  }
  if(element){
    slashTime=.31;slashArc.visible=true;slashArc.material.color.set(elements[element].color);
    slashArc.position.set(state.x,state.y+1.06,state.z);
    slashArc.rotation.set(-Math.PI/2,0,state.yaw+Math.PI/2);
    slashArc.scale.setScalar(Math.min(2.6,reach*.46));
    expansion.flash(state.x+Math.sin(state.yaw)*1.2,state.y+1,state.z+Math.cos(state.yaw)*1.2,elements[element].color);
    cue('magic');
  }
  if((target&&strikeEnemy(target,attackDamage(state,item),element))||
    expansion.hit(origin,tip,element,true,state.yaw,reach)){
    damageEquipment(state,'sword');
    if(!equipped(state,'sword'))say('短剑损坏。可在背包中装备替代品。');
  }else playTone(265,.05,'triangle');
}
function setAim(on,shoot=false,keep=false){
  if(on){
    if(!active()||shield||!['ground','air'].includes(mode)||actionTime>0)return;
    if(!equipped(state,'bow')||!state.bag.some(v=>v.kind==='arrows')){say('需要装备弓和箭矢。');return;}
    state.torch=false;aim=true;aimSeconds=0;shield=false;push=false;
    return;
  }
  if(!aim)return;
  aim=keep;
  if(!shoot||!active())return;
  const ammo=state.bag.find(v=>v.kind==='arrows');
  const item=equipped(state,'bow');
  const weapon=weapons[item?.kind];
  if(!weapon)return;
  if(aimSeconds<weapon.time/speedFactor(state)){say('继续拉弓，蓄满后松手。');return;}
  if(!consume(state,ammo)){aim=false;return;}
  aimSeconds=0;
  damageEquipment(state,'bow');
  const sight=new T.Vector3();
  camera.getWorldDirection(sight);
  const range=weapon.range;
  const origin=camera.position.clone();
  const point=firstImpact(origin,origin.clone().addScaledVector(sight,range)).point;
  const launch=new T.Vector3(state.x+.22*Math.cos(state.yaw),state.y+1.37+(expansion.ride()?1.38:0),state.z-.22*Math.sin(state.yaw));
  const direction=point.clone().sub(launch).normalize();
  const arrow=mesh(scene,new T.CylinderGeometry(.013,.013,.56,6),material(elements[weapon.element]?.color??'#9c673e'),...launch.toArray());
  arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
  const trail=mesh(arrow,new T.CylinderGeometry(.01,.037,1.05,5),new T.MeshBasicMaterial({
    color:elements[weapon.element]?.color??(mode==='air'?'#b1eaff':'#eac994'),transparent:true,opacity:mode==='air'?.63:.35
  }),0,-.58);
  trail.castShadow=false;
  shots.push({g:arrow,v:direction.multiplyScalar(35),life:range/35,damage:attackDamage(state,item),element:weapon.element});
  begin('shoot',.26);playTone(353,.068,'triangle');
}
function firstImpact(from,to){
  const span=to.clone().sub(from),length=span.length();
  if(length<1e-5)return {point:to,blocked:false};
  const ray=new T.Ray(from,span.normalize());
  let limit=length,enemy=null,wall=false;
  const probe=new T.Vector3();
  const spanSolids=world.solids.filter(c=>!c.disabled&&
    c.x+(c.r??c.w/2)>Math.min(from.x,to.x)&&c.x-(c.r??c.w/2)<Math.max(from.x,to.x)&&
    c.z+(c.r??c.d/2)>Math.min(from.z,to.z)&&c.z-(c.r??c.d/2)<Math.max(from.z,to.z));
  for(let d=0;d<=length+.07;d+=.07){
    const step=Math.min(d,length);
    ray.at(step,probe);
    if(probe.y<terrain(probe.x,probe.z)||spanSolids.some(c=>blocked(c,probe.x,probe.y,probe.z,0,0))){
      limit=step;wall=true;break;
    }
  }
  for(const e of state.creatures){
    if(!canFight(e))continue;
    const center=new T.Vector3(e.x,baseHeight(e)+(e.kind==='bat'?(e.state==='strike'?1.12:e.state==='wind'?1.64:2.18):e.boss?1.45:e.elite?1.9:.83),e.z);
    const hit=ray.intersectSphere(new T.Sphere(center,e.kind==='dragon'?1.75:e.boss?1.1:e.elite?.86:.62),probe);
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
    const actuated=activities.arrowImpact(prior,hit.point)||expansion.hit(prior,hit.point,s.element);
    if(hit.enemy&&!actuated)strikeEnemy(hit.enemy,s.damage,s.element);
    if(actuated||hit.enemy||hit.blocked||s.life<=0){
      discardShot(s.g);return false;
    }
    return true;
  });
}
const aggressiveStates=new Set(['chase','wind','strike','leap']);
function sendHostile(e,angle=0){
  const from=new T.Vector3(e.x,baseHeight(e)+(e.boss?1.34:.91),e.z);
  const to=new T.Vector3(state.x,state.y+.82,state.z);
  const direction=to.sub(from).normalize().applyAxisAngle(new T.Vector3(0,1,0),angle), slime=e.kind==='slime';
  const spell=e.kind==='mage'?e.element:null;
  const projectile=spell?new T.IcosahedronGeometry(.28,1):slime?new T.SphereGeometry(.22,10,8):e.kind==='machine'?new T.CylinderGeometry(.065,.022,1.4,8):
    e.kind==='dragon'?new T.IcosahedronGeometry(.21,1):new T.CylinderGeometry(.016,.016,.46,6);
  const ball=mesh(scene,projectile,
    material(spell?elements[spell].color:e.kind==='dragon'?'#83deff':e.kind==='machine'?'#f3cd79':slime?'#83c265':'#c7a471'),...from.toArray());
  ball.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
  hostile.push({g:ball,v:direction.multiplyScalar(slime?9:18),life:2.4,source:e,history:[],spell});
}
function moveHostile(dt){
  hostile=hostile.filter(shot=>{
    if(shot.rewinding)return true;
    shot.history.push(shot.g.position.clone());
    if(shot.history.length>600)shot.history.shift();
    const from=shot.g.position.clone(),to=from.clone().addScaledVector(shot.v,dt);
    const line=new T.Line3(from,to);
    const body=new T.Vector3(state.x,state.y+.82,state.z);
    const hit=!shot.reflected&&line.closestPointToPoint(body,true,new T.Vector3()).distanceTo(body)<.49
      &&!near(state,village,village.radius);
    const wall=to.y<terrain(to.x,to.z)||world.solids.some(c=>blocked(c,to.x,to.y,to.z,.025,.05));
    const reflected=shot.reflected&&firstImpact(shot.g.position,to).enemy;
    if(reflected&&!wall)strikeEnemy(reflected,shot.spell?12:2,shot.spell);
    if(hit&&!wall&&shield&&equipped(state,'shield')&&shot.spell&&shot.spell!=='storm'&&state.time-parryAt<.28&&Math.cos(heading(state,from)-state.yaw)>.02){
      shot.reflected=true;shot.v.negate();shot.life=2;damageEquipment(state,'shield');
      expansion.flash(...from.toArray(),'#fff4a8');playTone(720,.18,'triangle');return true;
    }
    if(hit&&!wall)hurt(shot.spell?2:1,shot.source);
    shot.life-=dt;
    if(hit||reflected||wall||shot.life<=0){shot.g.removeFromParent();shot.g.geometry.dispose();shot.g.material.dispose();return false;}
    shot.g.position.copy(to);return true;
  });
}
function separatedFromPlayer(e,x,z){
  return Math.abs(state.y-baseHeight(e))>=2||Math.hypot(x-state.x,z-state.z)>=bodyRadius(e)+radius;
}
function moveOnFoot(x,z,collide=true){
  const canMove=(nx,nz)=>(expansion.ride()?expansion.horseLegal(nx,state.y,nz):legal(nx,state.y,nz))&&(!collide||state.creatures.every(e=>
    !canFight(e)||Math.abs(state.y-baseHeight(e))>=2||
    Math.hypot(nx-e.x,nz-e.z)>=bodyRadius(e)+radius||Math.hypot(nx-e.x,nz-e.z)>distance(state,e)));
  if(canMove(x,state.z))state.x=x;
  if(canMove(state.x,z))state.z=z;
}
function validCreatureStep(e,x,z){
  if(!separatedFromPlayer(e,x,z))return false;
  if(e.kind==='dragon'&&(Math.abs(x-12)>12.7||z>-613||z<-644))return false;
  if(near({x,z},village,village.radius)||!legal(x,e.level??terrain(x,z),z))return false;
  if(e.id==='temple-keeper')return z>=56&&z<=65.2&&Math.abs(x)<=7.6;
  if(e.castle)return castleContains(x,z);
  if(e.level!=null)return skySatellites.some(p=>p.y===e.level&&inside(p,x,z,-.4));
  return !waterAt(x,z);
}
function creatures(dt){
  let alerted=state.creatures.filter(e=>!e.boss&&!e.elite&&e.hp>0&&aggressiveStates.has(e.state)).length;
  for(const e of state.creatures){
    if(e.hp<=0){e.falls=Math.max(0,e.falls-dt);continue;}
    const rangeToPlayer=distance(e,state);
    if(e.burn>0){
      e.burn-=dt;e.burnTick-=dt;
      if(e.burnTick<=0){e.burnTick+=1;strikeEnemy(e,1);if(!e.hp)continue;}
    }
    if(e.stun>0){e.stun-=dt;e.moving=false;continue;}
    if(e.kind==='dragon'){dragonAI(e,dt);continue;}
    if(e.kind==='mage'||e.id==='forest-scorpion'){storyEnemy(e,dt);continue;}
    const same=canFight(e)&&Math.abs(state.y-baseHeight(e))<2.45;
    const aggressive=aggressiveStates.has(e.state);
    if(aggressive&&(!same||rangeToPlayer>(e.boss?21:15))){
      e.state='return';
      if(!e.boss&&!e.elite)alerted--;
    }
    if(!aggressiveStates.has(e.state)&&same&&rangeToPlayer<(e.boss?18:8)&&(e.boss||e.elite||alerted<3)){
      e.state='chase';if(!e.boss&&!e.elite)alerted++;
    }
    if(rangeToPlayer>66&&!aggressiveStates.has(e.state))continue;
    e.moving=false;e.cool=Math.max(0,e.cool-dt);e.timer-=dt;
    const machine=e.kind==='machine',ranged=e.kind==='skeleton'||machine&&((e.state==='wind'||e.state==='strike')?e.laser:(e.attacks??0)%2===0);
    const slime=e.kind==='slime',goblin=e.kind==='goblin';
    const range=ranged?10:e.boss?3:slime?3.1:machine?2.9:1.45;
    if(e.state==='wind'){
      if(e.timer>.23)e.yaw=heading(e,state);
      if(e.timer>0)continue;
      cue(e.kind==='machine'?'magic':e.kind);
      if(ranged||e.spit)sendHostile(e);
      else if(slime){
        e.leapX=state.x;e.leapZ=state.z;e.state='leap';e.timer=.64;continue;
      }else{
        const within=rangeToPlayer<(e.slam?4.2:range+.35),facing=e.slam||Math.cos(heading(e,state)-e.yaw)>.22;
        if(same&&within&&facing)hurt(1,e);
      }
      e.state='strike';e.timer=goblin?.9:.55;continue;
    }
    if(e.state==='leap'){
      const goal={x:e.leapX,z:e.leapZ},a=heading(e,goal);
      const d=Math.min(distance(e,goal),dt*(e.boss?8:5.3));
      const x=e.x+Math.sin(a)*d,z=e.z+Math.cos(a)*d;
      const impact=same&&!separatedFromPlayer(e,x,z);
      if(validCreatureStep(e,x,z))Object.assign(e,{x,z});
      if(impact||e.timer<=0){
        if(same&&distance(e,state)<bodyRadius(e)+radius+.28){
          const facing=heading(e,state),previous=state.hp;
          hurt(1,e);
          if(state.hp<previous){recoilX=Math.sin(facing)*4.3;recoilZ=Math.cos(facing)*4.3;}
        }
        e.state='strike';e.timer=.56;
      }
      continue;
    }
    if(e.state==='strike'){
      if(e.timer<=0){e.state='chase';e.cool=slime?2:goblin?1.5:e.boss?.64:.80;}
      continue;
    }
    if(e.state==='chase'&&!e.cool&&rangeToPlayer<(e.id==='mire-crown'?10:range)){
      e.state='wind';e.laser=machine&&ranged;e.slam=e.id==='temple-keeper'&&((e.attacks??0)%2===1);
      e.spit=e.id==='mire-crown'&&((e.attacks??0)%2===1||rangeToPlayer>6.2);
      e.attacks=(e.attacks??0)+1;e.timer=e.slam||slime?.96:ranged?.84:goblin?.6:machine?1.05:.68;continue;
    }
    const home={x:e.homeX,z:e.homeZ};
    const target=e.state==='chase'?state:e.state==='return'?home:
      {x:home.x+Math.sin(state.time*.32+e.homeX)*2.4,z:home.z+Math.cos(state.time*.32+e.homeX)*2.4};
    if(e.state==='return'&&distance(e,home)<.7)e.state='patrol';
    if(e.boss&&e.state==='patrol')continue;
    if(e.state==='chase'&&distance(e,target)<range*.70&&(!ranged||rangeToPlayer>3.5))continue;
    const retreat=ranged&&e.state==='chase'&&rangeToPlayer<3.5;
    const a=heading(e,target)+(retreat?Math.PI:0),v=e.state==='chase'?(e.boss?2.65:slime?3.1:4):1.25;
    for(const offset of [0,.65,-.65,1.15,-1.15]){
      const x=e.x+Math.sin(a+offset)*v*dt,z=e.z+Math.cos(a+offset)*v*dt;
      const separated=state.creatures.every(other=>other===e||other.hp<=0||other.boss!==e.boss||Math.hypot(other.x-x,other.z-z)>.57);
      if(!separated||!validCreatureStep(e,x,z))continue;
      Object.assign(e,{x,z,yaw:retreat?a-Math.PI:a+offset,moving:true});break;
    }
  }
}

function storyEnemy(e,dt){
  if(!canFight(e)){e.state='patrol';e.timer=0;return;}
  e.timer-=dt;
  const mage=e.kind==='mage',d=distance(e,state);
  e.yaw=heading(e,state);
  if(e.state==='wind'){
    if(e.timer>0)return;
    if(mage){
      for(const angle of e.element==='ice'?[-.17,0,.17]:[0])sendHostile(e,angle);
      expansion.flash(e.x,baseHeight(e)+1.2,e.z,elements[e.element].color);cue('magic');
    }else{
      if(d<(e.move==='tail'?5.3:3.4))hurt(e.move==='tail'?2:1,e);
      expansion.flash(e.x,baseHeight(e)+.7,e.z,'#e4b066');cue('goblin');
    }
    e.state='strike';e.timer=1.65;return;
  }
  if(e.state==='strike'&&e.timer>0)return;
  if(!mage&&d>3){
    const x=e.x+Math.sin(e.yaw)*dt*2,z=e.z+Math.cos(e.yaw)*dt*2;
    if(validCreatureStep(e,x,z)){e.x=x;e.z=z;e.moving=true;}
  }
  if(d>19)return;
  const n=e.attacks??0;e.attacks=n+1;e.state='wind';e.timer=mage?1.25:.95;
  if(mage){e.element=['fire','ice','storm'][n%3];say(['火球正在凝聚','冰锥正在凝聚','雷电正在凝聚'][n%3],1.2);}
  else{e.move=n%2?'tail':'claw';say(e.move==='tail'?'机械蝎子抬起尾刺':'机械蝎子张开双钳',1.2);}
}
function dragonAI(e,dt){
  if(!canFight(e)){e.state='patrol';e.timer=0;e.flight=0;return;}
  e.timer-=dt;
  const d=distance(e,state),angle=heading(e,state);
  const fly=e.move==='dive'&&e.state==='wind';
  e.flight=T.MathUtils.damp(e.flight??0,fly?4.6:0,e.state==='leap'?4.4:2.5,dt);
  if(e.state==='wind'){
    e.yaw=angle;
    if(e.timer>0)return;
    if(e.move==='breath'){
      for(const a of [-.28,-.14,0,.14,.28])sendHostile(e,a);
      expansion.flash(e.x,baseHeight(e)+1.1,e.z,'#a5eaff');e.state='strike';e.timer=1.25;
    }else if(e.move==='tail'){
      if(d<4.6)hurt(2,e);
      expansion.flash(e.x,baseHeight(e)+.35,e.z,'#6eb9e9');e.state='strike';e.timer=1.15;
    }else{
      e.leapX=state.x;e.leapZ=state.z;e.state='leap';e.timer=.64;
    }
    return;
  }
  if(e.state==='leap'){
    const a=heading(e,{x:e.leapX,z:e.leapZ});
    const x=e.x+Math.sin(a)*dt*12,z=e.z+Math.cos(a)*dt*12;
    if(validCreatureStep(e,x,z))Object.assign(e,{x,z});
    if(e.timer<=0||d<3.1){
      if(d<3.6)hurt(2,e);
      expansion.flash(e.x,terrain(e.x,e.z)+.3,e.z,'#9bdeff');e.state='strike';e.timer=1.65;
    }
    return;
  }
  if(e.state==='strike'&&e.timer>0)return;
  if(e.state==='strike'){e.state='chase';e.timer=.80;return;}
  e.yaw=angle;
  if(d>4.1){
    const x=e.x+Math.sin(angle)*dt*3,z=e.z+Math.cos(angle)*dt*3;
    if(validCreatureStep(e,x,z))Object.assign(e,{x,z,moving:true});
  }else e.moving=false;
  if(e.timer<=0){
    e.move=['breath','dive','tail'][(e.attacks??0)%3];e.attacks=(e.attacks??0)+1;
    e.state='wind';e.timer=e.move==='dive'?1.85:1.02;
    say({breath:'冰龙正在蓄积吐息',dive:'冰龙腾空，即将俯冲',tail:'冰龙收拢翅膀，准备横扫'}[e.move],1.5);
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
  if(!active()||action==='down'||action==='sleep'||push||expansion.ride())return;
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
  if(!active()||mode!=='ground'||actionTime>0||state.time<dodgeReady||expansion.ride())return;
  push=false;aim=shield=false;dodgeReady=state.time+1;dodgeGround=state.y;
  begin('dodge',.4);playTone(196,.09,'triangle');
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
    const foot={x:state.x,z:state.z,[side]:c[side]+sign*((side==='x'?c.w:c.d)/2-.49)};
    if(!legal(foot.x,c.y,foot.z,c)){state.y=c.y-.28;return;}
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
  if(action==='dodge'){
    const step=Math.min(dt,actionTime),phase=1-(actionTime-step)/actionDuration;
    const x=state.x-Math.sin(state.yaw)*step*5,z=state.z-Math.cos(state.yaw)*step*5;
    moveOnFoot(x,z);
    state.y=dodgeGround+.49*Math.sin(phase*Math.PI);
    if(phase>=.999){
      const floor=floorAt(state.x,state.z,dodgeGround);
      if(floor<dodgeGround-.43){mode='air';velocity=0;fallFrom=dodgeGround;}
      else state.y=floor;
    }
    speed=0;return 0;
  }
  if(Math.abs(recoilX)+Math.abs(recoilZ)>.06){
    moveOnFoot(state.x+recoilX*dt,state.z+recoilZ*dt);
    const damping=Math.exp(-8*dt);recoilX*=damping;recoilZ*=damping;
  }
  if(action==='sleep'||action==='down'||activities.holds()||activities.workPose()==='cook'){speed=0;return 0;}
  const isWater=waterAt(state.x,state.z)&&state.y<waterTop(state.x,state.z)+.12;
  if(isWater&&mode==='ground')mode='swim';
  else if(!isWater&&mode==='swim')mode='ground';
  if(aim||shield)rotateTo(viewYaw,dt);
  else if(input.mag&&!push&&action!=='attack'&&action!=='dodge')rotateTo(Math.atan2(input.x,input.z),dt);
  let targetSpeed=mode==='swim'?2.24:mode==='glide'?5.5:running?6:3;
  targetSpeed=expansion.ride()?(running?frontier.horseRun:frontier.horseWalk):targetSpeed*speedFactor(state);
  let dx=input.x,dz=input.z;
  if(aim||shield)targetSpeed*=.55;
  if(action==='attack'||action==='hurt')targetSpeed*=.38;
  if(mode==='glide'&&!input.mag){dx=Math.sin(state.yaw)*.16;dz=Math.cos(state.yaw)*.16;}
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
  moveOnFoot(x,z);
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
      if(state.glider&&state.bossDefeated&&state.skyDeparture&&!below(state.x)&&ground<10&&!state.returned)activatePortals();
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
      const protectedLanding=mode==='glide'||waterAt(state.x,state.z)&&ground<waterTop(state.x,state.z);
      const fromSky=state.skyDeparture||fallFrom>=skyY-1;
      state.y=ground;mode=waterAt(state.x,state.z)&&ground<waterTop(state.x,state.z)?'swim':'ground';velocity=0;
      for(const e of state.creatures){
        if(!canFight(e)||separatedFromPlayer(e,e.x,e.z))continue;
        const angle=distance(e,state)>.02?heading(e,state):state.yaw+Math.PI;
        const gap=bodyRadius(e)+radius+.03;
        for(const turn of [0,.65,-.65,1.3,-1.3]){
          const x=e.x+Math.sin(angle+turn)*gap,z=e.z+Math.cos(angle+turn)*gap;
          if(!legal(x,ground,z)||Math.abs(floorAt(x,z,ground)-ground)>.45)continue;
          moveOnFoot(x,z);break;
        }
      }
      const drop=fallFrom-ground;
      if(drop>5.7&&!protectedLanding)hurt(Math.ceil((drop-4.6)/4.3));
      else if(drop>.6&&action!=='attack')begin('land',.22);
      if(state.glider&&state.bossDefeated&&fromSky&&!below(state.x)&&ground<10&&!state.returned){
        activatePortals();
      }
    }
  }
  return clamp(approachAngle(state.yaw,lastYaw)/Math.max(dt,.001)*.14,-1,1);
}

function activatePortals(){
  state.returned=state.portals=true;
  if(state.templePrimed&&!state.travel.includes('temple'))state.travel.push('temple');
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
  if(recallAim)return {label:'回溯 / 停止',run:()=>expansion.recallAt(camera,hostile)};
  if(hookAim)return {label:'发射钩索',run:()=>kingdom.hook(camera)};
  const storyline=kingdom.interact();if(storyline&&!activities.aiming()&&!aim)return storyline;
  const nearbyActivity=activities.getInteraction(mode,()=>{if(!isSafe()){say('附近有敌人，无法休息。');return;}
    state.checkpoint={x:state.x,y:state.y,z:state.z};begin('sleep',1.45);
  },aim);
  if(nearbyActivity&&(!push||activities.aiming()))return nearbyActivity;
  if(activities.aiming())return null;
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
      else{
        const original=state.drops.find(item=>item.id===d.id);
        if(original?.durability!=null)Object.assign(state.bag.find(item=>item.id===d.id),{durability:original.durability,upgraded:original.upgraded,attachment:original.attachment});
        say('获得'+names[d.kind]+(d.count>1?' ×'+d.count:''));playTone(481,.13);
      }
      state.collected.push(d.id);
    }};
  }
  if(mode==='ground'&&distance(state,world.crateSolid)<1.77&&state.y>skyY-.4&&!state.templeOpen){
    return {label:'推石块',run:()=>{push=true;say('朝石块移动，将它推到发光的压力板上。',4);}};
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
  $('aim-mark').hidden=!aim&&!hookAim&&!recallAim&&!activities.aiming();
  $('aim-mark').classList.toggle('ready',aim&&aimSeconds>=(weapons[equipped(state,'bow')?.kind]?.time??1)/speedFactor(state));
  const boss=state.creatures.find(e=>e.boss&&canFight(e)&&distance(state,e)<20);
  $('boss-hud').hidden=!boss;
  if(boss){
    const meter=$('boss-hud').querySelector('meter');
    $('boss-hud').firstChild.nodeValue=boss.id==='temple-keeper'?'神殿守卫 ':boss.id==='ice-dragon'?'霜脊冰龙 ':boss.kind==='mage'?'沉钟邪术师 ':boss.kind==='scorpion'?'古代机械蝎子 ':'泥冠史莱姆 ';
    meter.max=boss.maxHp;meter.value=boss.hp;
  }
}
function tick(dt){
  const real=dt,focus=aim&&mode==='air';
  if(aim)aimSeconds+=real;
  dt*=focus?.2:1;
  state.time+=dt;
  slashTime=Math.max(0,slashTime-dt);slashArc.visible=slashTime>0;slashArc.material.opacity=slashTime*2.2;
  $('hud').classList.toggle('air-focus',focus);
  $('swim-meter').hidden=mode!=='swim';
  if(mode==='swim'){
    swimReserve=Math.max(0,swimReserve-dt);
    if(swimReserve===0){say('游泳体力耗尽，已返回安全处。');respawn();}
  }else swimReserve=14;
  $('swim-meter').value=swimReserve;
  $('hook').hidden=!state.story.hook;
  const day=dayAt(state.time);
  if(day>state.worldDay){
    state.worldDay=day;state.weather=day%3===1?'cloudy':'clear';
    for(const e of state.creatures.filter(e=>!e.boss&&!e.elite&&e.hp===0)){
      Object.assign(e,{x:e.homeX,z:e.homeZ,hp:e.maxHp,state:'patrol',falls:0,cool:0,timer:0});
    }
  }
  if(state.time>=crackleAt&&distance(state,campfire)<5&&Math.abs(state.y-campfire.y)<2.5){
    crackleAt=state.time+.28+Math.random()*.58;
    playTone(58+Math.random()*42,.042,'triangle',0,.26);
  }
  invincible=Math.max(0,invincible-dt);transition=Math.max(0,transition-dt);notice=Math.max(0,notice-dt);
  if(!notice)$('notice').textContent='';
  const dodging=action==='dodge';
  if(actionTime>0&&!dodging){
    actionTime=Math.max(0,actionTime-dt);
    if(action==='attack'&&!hitDone&&actionTime<actionDuration*.56){hitDone=true;swordContact();}
    if(actionTime===0){
      if(action==='sleep'){
        state.time=(Math.floor(state.time/1200)+1)*1200+260;
        state.hp=state.maxHp;transition=.9;say('晨光照亮了岛屿。');
      }
      if(action==='down')respawn();
      action='';
    }
  }
  const pulling=kingdom.pullStep(state,dt);
  if(pulling){mode='air';velocity=0;fallFrom=state.y;}
  const turn=pulling?0:movePlayer(dt);
  if(dodging){
    actionTime=Math.max(0,actionTime-dt);
    if(!actionTime)action='';
  }
  if(!['climb','mantle'].includes(mode)&&action!=='down'){
    recoverPosition();
    if(mode==='ground'&&action!=='dodge'&&legal(state.x,state.y,state.z))lastSafe={x:state.x,y:state.y,z:state.z};
  }
  const dir=actionInput();
  activities.update(dt,{...dir,lift:activities.lift()+(keys.has('KeyR')?1:0)-(keys.has('KeyF')?1:0)},camera,(x,y,z,skip)=>
    coast(x,z)<.955&&!world.solids.some(c=>c!==skip&&blocked(c,x,y-.48,z,.47,.96)));
  kingdom.update(dt,camera,hookAim);gateUpdate(dt);creatures(dt);projectiles(dt);expansion.tick(dt,camera,hostile,speed);moveHostile(dt);
  if(mode==='ground'&&near(state,village,14))state.checkpoint={x:state.x,y:state.y,z:state.z};
  if(state.y>skyY-.2&&state.z>39&&state.z<46&&mode==='ground'&&isSafe())state.checkpoint={x:state.x,y:state.y,z:state.z};
  if(mode==='ground'&&state.y<8&&distance(state,{x:-9,z:-40})<7&&isSafe())state.checkpoint={x:state.x,y:state.y,z:state.z};
  pose(model,{speed,stride,turn,pitch,mode,action:activities.workPose()||action,phase:1-actionTime/actionDuration,block:shield,aim,
    sword:equipped(state,'sword')?.kind,shield:equipped(state,'shield')?.kind,bow:equipped(state,'bow')?.kind,talent:activities.outfit(),warm:state.warm,ride:expansion.ride(),torch:state.torch,fusion:equipped(state,'sword')?.attachment},dt);
  updateHUD();
}

const activities=makeActivities({
  scene,world,stateAt:()=>state,say,active,clearInput,cue,hurt,
  warp(site){
    Object.assign(state,{x:site.x,y:site.y,z:site.z,yaw:0});
    state.checkpoint={x:site.x,y:site.y,z:site.z};
    viewYaw=0;velocity=0;fallFrom=site.y;mode='ground';transition=.8;recallAim=false;
  }
});
function weaponPreview(kind){
  const canvas=document.createElement('canvas');canvas.width=72;canvas.height=72;
  canvas.className='weapon-preview';canvas.setAttribute('aria-hidden','true');
  const preview=new T.Scene();
  preview.background=new T.Color('#203947');
  const prop=gear(preview,kind);
  prop.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(prop),center=box.getCenter(new T.Vector3());
  const size=box.getSize(new T.Vector3()).length()*.62;
  const lens=new T.OrthographicCamera(-size*camera.aspect,size*camera.aspect,size,-size,.01,15);
  lens.position.copy(center).add(new T.Vector3(.42,.21,3));lens.lookAt(center);
  preview.add(new T.HemisphereLight('#deefff','#62798b',2.2));
  const key=new T.DirectionalLight('#dcf7ff',2.6);key.position.set(2,3,3);preview.add(key);
  renderer.render(preview,lens);
  const source=renderer.domElement,extent=Math.min(source.width,source.height);
  canvas.getContext('2d').drawImage(source,(source.width-extent)/2,(source.height-extent)/2,extent,extent,0,0,72,72);
  prop.traverse(part=>{if(part.isMesh)part.geometry.dispose();});
  return canvas;
}
const expansion=makeFrontier({scene,world,stateAt:()=>state,say,cue,hurt,active,legal,weaponPreview,dialogs:activities.dialogs,
  changeAbility(){recallAim=false;activities.release();},
  warp(site){
    Object.assign(state,{x:site.x,y:site.y,z:site.z,yaw:0});
    state.checkpoint={x:site.x,y:site.y,z:site.z};activities.release();expansion.reset();
    viewYaw=0;velocity=0;fallFrom=site.y;mode='ground';transition=.8;recallAim=false;
  }
});
activities.attach(expansion);
const kingdom=makeKingdom({scene,world,stateAt:()=>state,say,cue,legal,dialogs:activities.dialogs,
  warp(p){Object.assign(state,p);mode='ground';aim=shield=hookAim=false;velocity=0;fallFrom=p.y;transition=.8;clearInput();},
  award:()=>addItem(state,'staff',1,'royal-staff'),
  replayBoss(){
    const e=state.creatures.find(e=>e.id==='royal-mage');
    if(e.hp<=0){e.hp=e.maxHp;e.state='patrol';e.timer=0;state.story.replay=true;}
  }
});
activities.attachStory(kingdom);
$('journal').onclick=()=>{if(active()){activities.dialogs.open('旅程记录');activities.dialogs.line(kingdom.quest().text);activities.dialogs.line(expansion.quest().text);}};
$('hook').onclick=()=>{if(active()&&state.story.hook){hookAim=!hookAim;setAim(false);activities.release();}};
$('difficulty').onclick=()=>{
  if(!isSafe()){say('脱离战斗后可以调整难度。');return;}
  state.difficulty=state.difficulty==='easy'?'normal':'easy';
  $('difficulty').textContent='难度 · '+(state.difficulty==='easy'?'简单':'普通');
  for(const e of state.creatures){
    e.normalMax??=e.maxHp;
    const max=state.difficulty==='easy'?e.normalMax/2:e.normalMax;
    e.hp=e.hp?Math.max(.5,e.hp*max/e.maxHp):0;e.maxHp=max;
  }
};
$('fuse').onclick=()=>{
  const item=state.bag.find(i=>i.id===selected);
  if(!item||slotOf(item.kind)!=='sword'||item.kind==='staff')return;
  $('inventory').close();
  const {open,line,option,close}=activities.dialogs;
  open('余料建造 · '+names[item.kind]);
  if(item.attachment){line('已附加 '+names[item.attachment]+'。拆除后材料消失，耐久不变。');
    option('拆除材料',()=>{delete item.attachment;close();openBag();});return;}
  for(const part of state.bag.filter(i=>attachments[i.kind])){
    const trait=attachments[part.kind];
    option(names[part.kind]+(trait.damage?' · 攻击 +'+trait.damage:' · 延长攻击距离'),()=>{
      if(!item.attachment&&consume(state,part))item.attachment=part.kind;
      close();openBag();
    });
  }
  if(!state.bag.some(i=>attachments[i.kind]))line('可附加怪物角、牙、元素矿石、岩块或木材。');
};
function weaponWheel(){
  if(!active())return;
  const {open,option}=activities.dialogs;open('武器快捷切换');
  for(const item of state.bag.filter(i=>weapons[i.kind]&&i.durability>0)){
    option(names[item.kind]+' · 攻击 '+attackDamage(state,item)+' · '+(item.kind==='staff'?'无限耐久':'耐久 '+item.durability+'/'+maxDurability(item))+
      (item.attachment?' · '+names[item.attachment]:''),()=>{state.equipped[slotOf(item.kind)]=item.id;activities.dialogs.close();});
  }
  if(state.story.staffClaimed)for(const [kind,label] of [['fire','火球'],['ice','冰锥'],['storm','雷电']]){
    option('法杖 · '+label,()=>{state.staffElement=kind;activities.dialogs.close();});
  }
}
let wheelHold=null;
$('weapons').onpointerdown=e=>{
  e.currentTarget.setPointerCapture(e.pointerId);
  wheelHold=setTimeout(weaponWheel,390);
};
$('weapons').onpointercancel=$('weapons').onpointerup=()=>{clearTimeout(wheelHold);wheelHold=null;};
$('weapons').onclick=weaponWheel;
let recallAim=false;
$('recall').onclick=()=>{
  if(!active()||!state.recall)return;
  if(recallAim){recallAim=false;expansion.stopRecall();}
  else{activities.release();recallAim=true;}
};
$('item-discard').onclick=()=>{
  const item=state.bag.find(i=>i.id===selected);
  if(!item||catalog[item.kind]?.unique)return;
  if(item.kind==='torch'&&expansion.torchDrop()){drawBag();return;}
  if(!window.confirm('丢弃一个'+names[item.kind]+'？'))return;
  const aimedX=state.x+Math.sin(state.yaw)*1.12,aimedZ=state.z+Math.cos(state.yaw)*1.12;
  const free=legal(aimedX,state.y,aimedZ)&&!waterAt(aimedX,aimedZ);
  const x=free?aimedX:state.x,z=free?aimedZ:state.z;
  const y=floorAt(x,z,state.y);
  if(waterAt(x,z)&&y<lake.y){say('请到岸上再放下物品。');return;}
  const id='discard-'+(state.discardCount=(state.discardCount??0)+1);
  const drop={id,kind:item.kind,count:1,x,z,y,level:y,durability:item.durability,upgraded:item.upgraded,attachment:item.attachment};
  consume(state,item);
  if(item.kind==='winter'&&!state.bag.some(i=>i.kind==='winter'))state.warm=false;
  if(item.kind==='torch'&&!state.bag.some(i=>i.kind==='torch'))state.torch=false;
  if(!state.bag.includes(item)&&state.equipped[slotOf(item.kind)]===item.id)delete state.equipped[slotOf(item.kind)];
  state.drops.push(drop);makeDrop(drop);
  drawBag();
};

function clearInput(){
  hookAim=false;$('hud').classList.remove('air-focus');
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
  if(on){parryAt=state.time;push=false;setAim(false);if(action==='attack'){action='';actionTime=0;}}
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
  const under=below(state.x)||state.y<-3;
  if(under)currentSky.set('#182b36');
  scene.background.copy(currentSky);scene.fog.color.copy(currentSky);scene.fog.density=under?.022:.0041;
  sky.visible=!under;
  skyUniforms.horizon.value.copy(currentSky);
  skyUniforms.zenith.value.set('#192a4b').lerp(new T.Color('#3d8bbb'),daylight);
  skyUniforms.sun.value.set(Math.cos(t)*.9,altitude,-.44).normalize();
  skyUniforms.day.value=daylight;
  light.intensity=.7+1.26*daylight;
  sun.intensity=.15+2.40*daylight*(state.weather==='cloudy'?.51:1)*(near(state,darkForest,darkForest.radius)?.56:1);sun.color.setRGB(1,.75+.21*daylight,.60+.29*daylight);
  if(under){light.intensity=.88;sun.intensity=0;}
  sunTarget.position.set(state.x,state.y,state.z);sunTarget.updateMatrixWorld();
  sun.position.set(state.x+Math.cos(t)*41,state.y+Math.max(8,altitude*51),state.z-24);
  world.setRegion(state.x,state.z);
  world.animate(now,daylight,state.weather);
  const saddle=expansion.ride()?1.38:0;
  model.root.position.set(state.x,state.y+saddle,state.z);
  model.root.rotation.y=state.yaw;
  expansion.handTorch(model.arms[0].palm);
  const inTitle=!playing;
  if(inTitle||$('realm-activity').open)pose(model,{mode:'ground',speed:0,stride:0,pitch:0,aim:false,block:false,action:'',phase:0,turn:0,talent:activities.outfit(),warm:state.warm,ride:expansion.ride(),torch:state.torch,fusion:equipped(state,'sword')?.attachment},dt);
  const shoulderAim=aim||hookAim||recallAim||activities.aiming();
  const preview=activities.previewing();
  const desired=preview?3.1:inTitle?7.1:shoulderAim?3.25:5.75;
  const yaw=preview?state.yaw+Math.PI:inTitle?-.70:viewYaw,angle=preview?.19:inTitle?.24:pitch;
  shoulder=T.MathUtils.damp(shoulder,shoulderAim?.79:0,10,dt);
  let offsetX=-Math.cos(yaw)*shoulder,offsetZ=Math.sin(yaw)*shoulder;
  const openShoulder=()=>!world.solids.some(c=>blocked(c,state.x+offsetX,state.y+.92,state.z+offsetZ,.14,.40));
  if(!openShoulder()){offsetX*=-1;offsetZ*=-1;}
  const shoulderFree=openShoulder();
  target.set(state.x+(shoulderFree?offsetX:0),state.y+saddle+(action==='down'?.65:1.28),state.z+(shoulderFree?offsetZ:0));
  behind.set(-Math.sin(yaw)*Math.cos(angle),Math.sin(angle),-Math.cos(yaw)*Math.cos(angle));
  const cameraSolids=world.solids.filter(c=>!c.disabled&&Math.abs(c.x-target.x)<desired+(c.r??c.w/2)+.2&&
    Math.abs(c.z-target.z)<desired+(c.r??c.d/2)+.2);
  function clearLength(ray){
    for(let dist=.28;dist<=desired;dist+=.11){
      probe.copy(target).addScaledVector(ray,dist);
      if(probe.y<terrain(probe.x,probe.z)+.20||
        cameraSolids.some(c=>blocked(c,probe.x,probe.y-.10,probe.z,.11,.20))){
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
  model.root.visible=camDistance>.74&&(!shoulderAim||shoulderFree);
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
    if(elapsed<1&&elapsed>dt)state.time+=(elapsed-dt)*(aim&&mode==='air'?.2:1);
    viewYaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*dt*1.75;
    pitch=clamp(pitch+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*dt*1.15,-.49,.95);
    remainder+=dt;
    const step=detail===0?1/60:1/90;
    while(remainder>=step){tick(step);remainder-=step;}
  }else remainder=0;
  if(!document.hidden){render(dt,playing?state.time:now/1000);kingdom.draw(elapsed);}
}
requestAnimationFrame(frame);
