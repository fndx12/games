import * as T from './three.module.js';
const $=id=>document.getElementById(id), C={speed:3,stealth:1.2,day:600,night:420,loss:5/60,heal:10/60,respawn:60,attackRange:2,attackGap:.7,foxSpeed:2.2};
const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;$('scene').append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#b7c9bc');scene.fog=new T.Fog('#b7c9bc',28,65);const camera=new T.PerspectiveCamera(55,1,.1,100),sun=new T.DirectionalLight(0xffedce,2.4);sun.position.set(10,25,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun,new T.HemisphereLight(0xdceaff,0x526744,2));
const obstacles=[];
const trees=[[-12,-4],[9,-10],[12,13]].map(([x,z])=>({x,z,leaves:[]}));
const trunk={height:12,rootRadius:.7,topRadius:.35};
const climbTop=trunk.height-.9,treeFoot=1.3;
const spawn={x:-15,z:-18.5};
function mesh(geo,color,x,y,z,sx=1,sy=1,sz=1,parent=scene){const o=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.9}));o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
const ball=new T.SphereGeometry(1,14,10);function rock(x,z,r=1){mesh(new T.IcosahedronGeometry(1,1),'#7d8477',x,r*.6,z,r,r*.8,r);obstacles.push({x,z,r});}
mesh(new T.PlaneGeometry(58,58),'#778c55',0,-.05,0).rotation.x=-Math.PI/2;
const river=z=>5+Math.sin(z*.13)*3;for(let z=-28;z<29;z+=.5)mesh(new T.PlaneGeometry(2.7,.6),'#71aeb7',river(z),.015,z).rotation.x=-Math.PI/2;
for(let i=0;i<50;i++){const a=i/50*Math.PI*2;rock(Math.sin(a)*27,Math.cos(a)*27,2+Math.random());}
trees.forEach(tree=>{
  const {x,z}=tree;
  mesh(new T.CylinderGeometry(trunk.topRadius,trunk.rootRadius,trunk.height,10),
    '#685542',x,trunk.height/2,z);
  obstacles.push({x,z,r:.8});
  for(let j=0;j<7;j++){
    tree.leaves.push(mesh(ball,['#59764c','#6c8651','#819457'][j%3],
      x+Math.sin(j*2)*2.5,9+Math.sin(j)*1.6,z+Math.cos(j*2)*2.5,3,2.5,3));
  }
});
for(let i=0;i<110;i++){const x=Math.random()*48-24,z=Math.random()*48-24;if(Math.abs(x-river(z))<3||Math.hypot(x+15,z+16)<6)continue;mesh(new T.ConeGeometry(.15,.6,4),'#637d48',x,.3,z);if(i%8===0)mesh(ball,'#4f7047',x,.4,z,1,.65,1);}
// Open-front cave with an actual walkable interior.
for(let z=-21;z<-13;z+=2){rock(-19,z,1.5);rock(-11,z,1.5);}for(let x=-19;x<=-11;x+=2)rock(x,-22,1.5);
mesh(ball,'#747b70',-15,4,-18,5,1.4,5);mesh(ball,'#8f9b61',-15,.05,-19,1.6,.12,1.4);
function animal(coat='tabby',eye='#8dbf68',fox=false){const g=new T.Group(),c=fox?'#b87541':({white:'#dddcd2',black:'#303331',tabby:'#927351',bicolor:'#343936'})[coat];const body=mesh(ball,c,0,.83,0,.42,.46,.84,g);const head=mesh(ball,c,0,1.15,.79,.34,.34,.39,g);mesh(ball,coat==='bicolor'?'#eee8d6':c,0,1.02,1.06,.23,.17,.21,g);for(const x of [-.23,.23]){mesh(new T.ConeGeometry(.15,.42,4),c,x,1.51,.78,1,1,.6,g);mesh(ball,eye,x*.8,1.22,1.1,.07,.085,.035,g);}mesh(ball,'#b88785',0,1.08,1.25,.07,.04,.04,g);const legs=[];for(const x of [-.28,.28])for(const z of [-.53,.49]){const l=mesh(ball,coat==='bicolor'?'#e7e4d8':c,x,.4,z,.13,.4,.15,g);legs.push(l);}const tail=mesh(new T.CylinderGeometry(.06,.13,1.2,8),c,0,.95,-1.1,1,1,1,g);tail.rotation.x=-.9;if(coat==='tabby')for(let j=0;j<6;j++)mesh(ball,'#514637',0,1.17,-.55+j*.2,.41,.06,.045,g);scene.add(g);return {g,legs,tail};}
let cat=animal(),fox=animal('tabby','#d9b458',true),state=null,playing=false,stealth=false,yaw=0,pitch=.45,jump=0,vertical=0,climb=null,action=0,cool=0,notice=0;
const prey=Array.from({length:4},(_,i)=>{const g=new T.Group();mesh(ball,i<2?'#827669':'#b19a73',0,.2,0,.18,.18,i<2?.35:.22,g);scene.add(g);return g});
function pos(){let x,z;do{x=Math.random()*44-22;z=Math.random()*44-22;}while(!legal(x,z)||inside(x,z));return {x,z};}function inside(x,z){return x>-18&&x<-12&&z<-14;}function legal(x,z){return Math.hypot(x,z)<24&&Math.abs(x-river(z))>1.8&&!obstacles.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+.4);}
function fresh(){return {name:$('name').value.trim()||'松叶',coat:$('coat').value,eyes:$('eyes').value,...spawn,hp:100,hunger:100,thirst:100,time:0,prey:prey.map(()=>({...pos(),wait:0})),fox:{x:17,z:5,hp:100,gone:false},version:1};}
function start(s){state=s;scene.remove(cat.g);cat=animal(s.coat,s.eyes);playing=true;
  // The original spawn was outside the walkable circle.
  if(s.x===-15&&s.z===-19)Object.assign(s,spawn);
  const entry=s.climb;
  climb=entry&&trees[entry.tree]?{...entry}:null;
  jump=climb?.height??0;
  vertical=0;
  cat.g.position.set(s.x,jump,s.z);
  updateClimbPose();
  $('menu').hidden=true;$('controls').hidden=false;$('hud').hidden=false;$('gear').hidden=false;}
function tell(t){$('notice').textContent=t;notice=3;}function active(){return playing&&!document.querySelector('dialog[open]');}
$('new').onclick=()=>$('creator').showModal();$('random').onclick=()=>$('name').value=['松叶','夜影','雪羽','溪石','灰尾','霜爪'][Math.floor(Math.random()*6)];$('enter').onclick=()=>{$('creator').close();start(fresh());};
let saved;try{saved=JSON.parse(localStorage.getItem('forestSurvivalV1'));}catch{}$('continue').disabled=!saved;$('continue').onclick=()=>start(structuredClone(saved));$('settings').onclick=$('gear').onclick=()=>$('options').showModal();$('close').onclick=()=>$('options').close();$('save').onclick=()=>{if(!state)return;try{const snapshot={...state,climb:climb?{...climb}:null};localStorage.setItem('forestSurvivalV1',JSON.stringify(snapshot));saved=structuredClone(snapshot);$('continue').disabled=false;tell('游戏已保存');}catch{tell('保存失败，请检查浏览器存储空间');}};
$('revive').onclick=()=>{$('death').close();Object.assign(state,{...spawn,hp:100,hunger:100,thirst:100});jump=0;vertical=0;climb=null;$('jump').disabled=false;};$('restart').onclick=()=>{$('death').close();playing=false;$('creator').showModal();};
let keys={},stick={x:0,y:0},drag=null;window.onkeydown=e=>{if(!/INPUT|SELECT/.test(e.target.tagName))keys[e.code]=true;};window.onkeyup=e=>keys[e.code]=false;window.onblur=()=>{keys={};stick={x:0,y:0};};$('stick').onpointerdown=e=>{$('stick').setPointerCapture(e.pointerId);moveStick(e);};function moveStick(e){if(!e.buttons)return;const r=$('stick').getBoundingClientRect();stick.x=Math.max(-1,Math.min(1,(e.clientX-r.x-r.width/2)/45));stick.y=Math.max(-1,Math.min(1,(e.clientY-r.y-r.height/2)/45));$('stick').firstChild.style.transform=`translate(${stick.x*30}px,${stick.y*30}px)`;}$('stick').onpointermove=moveStick;$('stick').onpointerup=$('stick').onpointercancel=()=>{stick={x:0,y:0};$('stick').firstChild.style.transform='';};renderer.domElement.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);};renderer.domElement.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag.x)*.008;pitch=Math.max(.15,Math.min(1.1,pitch+(e.clientY-drag.y)*.004));drag={x:e.clientX,y:e.clientY};};renderer.domElement.onpointerup=renderer.domElement.onpointercancel=()=>drag=null;
$('crouch').onclick=()=>{stealth=!stealth;$('crouch').textContent=stealth?'站起':'潜行';};$('jump').onclick=()=>{if(active()&&!climb&&!vertical)vertical=5;};$('attack').onclick=()=>{if(!active()||climb||cool>0)return;cool=C.attackGap;action=.4;const f=state.fox;if(!f.gone&&Math.hypot(f.x-state.x,f.z-state.z)<C.attackRange){f.hp-=20;fox.g.scale.setScalar(1.15);if(f.hp<=0){f.gone=true;tell('狐狸退走了');}}};$('pounce').onclick=()=>{if(!active()||climb||cool>0)return;cool=1;action=.6;const p=state.prey.find(p=>p.wait<=0&&Math.hypot(p.x-state.x,p.z-state.z)<2.5);if(p&&stealth){p.wait=C.respawn;state.hunger=Math.min(100,state.hunger+30);tell('捕猎成功');}else tell('需要潜行靠近猎物');};
function nearbyTree(){
  if(jump||vertical)return -1;
  return trees.findIndex(tree=>Math.hypot(tree.x-state.x,tree.z-state.z)<2.5);
}

$('interact').onclick=()=>{
  if(!active())return;
  if(climb){
    climb.autoDown=!climb.autoDown;
    return;
  }
  const treeIndex=nearbyTree();
  if(treeIndex>=0){
    const tree=trees[treeIndex];
    const angle=Math.atan2(state.x-tree.x,state.z-tree.z);
    climb={tree:treeIndex,angle,height:0,autoDown:false,leaving:false};
    $('jump').disabled=true;
    return;
  }
  if(inside(state.x,state.z)){
    state.time=(Math.floor(state.time/C.day)+1)*C.day;
    state.hp=100;
    state.fox={...pos(),hp:100,gone:false};
    tell('新的一天');
  }else if(Math.abs(state.x-river(state.z))<3.4){
    state.thirst=Math.min(100,state.thirst+20);
    action=1;
  }
};

function updateClimbPose(){
  $('jump').disabled=Boolean(climb);
  if(!climb)return;
  cat.g.rotation.y=climb.angle+Math.PI;
  cat.g.rotation.x=-Math.PI/2;
  cat.g.scale.y=1;
}

function moveOnTree(input,dt,now){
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
  cat.legs.forEach((leg,i)=>leg.rotation.x=moving?Math.sin(now*.015+i%3*Math.PI)*.4:0);
  if(climb.leaving&&Math.abs(nextRadius-treeFoot)<.001){
    climb=null;
    $('jump').disabled=false;
  }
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
    const c=x*x+z*z-(trunk.rootRadius+.34)**2;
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

  const rise=2+pitch*4;
  cameraOffset.set(Math.sin(yaw)*6,rise,Math.cos(yaw)*6);
  let clear=clearCameraFraction(cameraTarget,cameraOffset);
  // When shortening would put the camera on top of the cat, try a nearby angle.
  if(clear<.4){
    for(let step=1;step<=12;step++){
      const angle=yaw+Math.ceil(step/2)*(step%2?1:-1)*Math.PI/6;
      candidateOffset.set(Math.sin(angle)*6,rise,Math.cos(angle)*6);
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

  candidateOffset.subVectors(cameraTarget,camera.position);
  for(const tree of trees){
    const climbingIntoCanopy=tree===trees[climb?.tree]&&jump>6;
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
}

let audio; $('sound').onclick=()=>{if(!audio){audio=new AudioContext();const b=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()-.5)*.1;const n=audio.createBufferSource();n.buffer=b;n.loop=true;const f=audio.createBiquadFilter();f.frequency.value=500;n.connect(f);f.connect(audio.destination);n.start();}else if(audio.state==='running')audio.suspend();else audio.resume();$('sound').textContent='环境声音：'+(audio.state==='running'?'开启':'关闭');};
let last=performance.now(),foxCool=0;function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if(active()){state.time+=dt;state.hunger=Math.max(0,state.hunger-C.loss*dt);state.thirst=Math.max(0,state.thirst-C.loss*dt);state.hp=Math.max(0,Math.min(100,state.hp+((!state.hunger||!state.thirst)?-C.loss:state.hunger>=50&&state.thirst>=50?C.heal:0)*dt));cool-=dt;action=Math.max(0,action-dt);let x=stick.x+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),z=stick.y+(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0),len=Math.max(1,Math.hypot(x,z));x/=len;z/=len;const dx=(x*Math.cos(yaw)+z*Math.sin(yaw))*(stealth?C.stealth:C.speed)*dt,dz=(-x*Math.sin(yaw)+z*Math.cos(yaw))*(stealth?C.stealth:C.speed)*dt;if(climb){
  moveOnTree(-z,dt,now);
}else{
  if(legal(state.x+dx,state.z))state.x+=dx;
  if(legal(state.x,state.z+dz))state.z+=dz;
  if(x||z)cat.g.rotation.y=Math.atan2(dx,dz);
  cat.legs.forEach((l,i)=>l.rotation.x=x||z?Math.sin(now*.012+i%3*Math.PI)*.4:0);
  if(vertical||jump){
    const old=jump;
    vertical-=dt*9;
    jump+=vertical*dt;
    if(jump<=0){
      if(old>0&&vertical<-8)state.hp=Math.max(0,state.hp-10);
      jump=0;
      vertical=0;
    }
  }
  cat.g.scale.y=stealth?.75:1;
  cat.g.rotation.x=action?-.2:0;
}
cat.g.position.set(state.x,jump,state.z);
state.prey.forEach((p,i)=>{if(p.wait>0){p.wait-=dt;if(p.wait<=0)Object.assign(p,pos());}else{const dist=Math.hypot(p.x-state.x,p.z-state.z);const angle=dist<(stealth?1:4)?Math.atan2(p.x-state.x,p.z-state.z):Math.sin(now*.0003+i*8)*5;const speed=dist<(stealth?1:4)?3:.35;const nx=p.x+Math.sin(angle)*speed*dt,nz=p.z+Math.cos(angle)*speed*dt;if(legal(nx,nz)){p.x=nx;p.z=nz;}}prey[i].visible=p.wait<=0;prey[i].position.set(p.x,i>1&&Math.hypot(p.x-state.x,p.z-state.z)<3?1.5:0,p.z);});const f=state.fox;fox.g.visible=!f.gone;fox.g.scale.lerp(new T.Vector3(1,1,1),dt*5);foxCool-=dt;if(!f.gone&&state.time%C.day>C.night&&!inside(state.x,state.z)&&!climb){const d=Math.hypot(f.x-state.x,f.z-state.z);if(d>1.4){const nx=f.x+(state.x-f.x)/d*C.foxSpeed*dt,nz=f.z+(state.z-f.z)/d*C.foxSpeed*dt;if(legal(nx,nz)){f.x=nx;f.z=nz;}}else if(foxCool<=0){state.hp=Math.max(0,state.hp-10);foxCool=1.5;}}fox.g.position.set(f.x,0,f.z);fox.g.rotation.y=Math.atan2(state.x-f.x,state.z-f.z);const interact=climb?(climb.autoDown?'停止下树':'自动下树'):nearbyTree()>=0?'爬树':inside(state.x,state.z)?'睡觉':Math.abs(state.x-river(state.z))<3.4?'喝水':'';
$('interact').hidden=!interact;
$('interact').textContent=interact;
$('climb-help').hidden=!climb;
if(climb)$('climb-help').textContent=climb.height===climbTop?'已到树顶 · 向下回到地面':'W / ↑ 或摇杆向上爬 · S / ↓ 或摇杆向下爬';
$('hud').textContent=state.name;for(const [k,n,c]of [['hp','生命','#cc6664'],['hunger','饥饿','#d7a154'],['thirst','口渴','#73b5cc']]){const row=document.createElement('div');row.textContent=n+' '+Math.ceil(state[k]);const m=document.createElement('meter');m.max=100;m.value=state[k];m.style.accentColor=c;row.append(m);$('hud').append(row);}if(state.hp<=0)$('death').showModal();}
updateCamera(dt);sun.intensity=state&&state.time%C.day>C.night?.25:2.4;notice-=dt;if(notice<0)$('notice').textContent='';renderer.render(scene,camera);}function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}window.onresize=resize;resize();requestAnimationFrame(frame);
