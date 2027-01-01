import * as T from '../forest-survival/three.module.js';
import {joint,mesh,material,hero} from './models.js?v=6';
import {terrain,inside,batchScenery} from './world.js?v=6';
import {castle,forestTemple,moreIslands,riverX,riverY,canyonX} from './kingdom-config.js?v=6';

export const memories=[
  ['繁荣的王国',-54,-32,null,'钟声越过麦田。百年前的王国曾把机械用于耕作、筑桥和守卫。你站在王旗之下，受命保护这里。'],
  ['公主的约定',53,-12,null,'公主在镜水湖边把一枝山花交给你。她说，王国真正值得守护的是生活在这里的人。你答应与她并肩。'],
  ['古代科技',35,51,25,'天空工坊建成了第一批守卫。大魔法师教会工匠把星辉储入核心，令石头和金属听从居民的号令。'],
  ['黑暗阴谋',1245,32,null,'沉钟之下，宫廷魔法师改写了机械核心。他要让整支军团只听从一人的声音。'],
  ['灾难降临',169,191,null,'林中警钟响起。昔日的守卫翻过城墙，百姓沿着树林逃往河岸。你留在最后一座桥上。'],
  ['最后的抵抗',-19,-350,null,'暴风雪中，你和幸存者守住山道。等天空放晴，王城的信号已经熄灭。'],
  ['百年封印',68,83,15,'湖心城堡陷落。邪术师将公主封在监牢的水晶中，她的心跳停在了封印降临的那一瞬。'],
  ['未来的希望',-103,103,null,'王国的大魔法师以最后的力量送你越过百年。记忆消散之前，他请你回来打开湖心城堡。']
].map(([title,x,z,y,caption],id)=>({id,title,x,z,y:y??terrain(x,z),caption,layer:id===3?'depth':id===2||id===6?'sky':'ground'}));
export const castleContains=(x,z)=>Math.abs(x-castle.x)<23&&Math.abs(z-castle.z)<30;
export const frostContains=(x,z)=>Math.abs(x-12)<13.7&&z<-610&&z>-647;
const $=id=>document.getElementById(id);
const gem=material('#9df4f1',{emissive:'#2bbedb',emissiveIntensity:1.25});
const sandstone=material('#a3563f',{flatShading:true});
const brick=material('#747388',{flatShading:true});
const trim=material('#b5a991',{flatShading:true});
const wood=material('#896141');
const box=new T.BoxGeometry(1,1,1);
const crystal=new T.IcosahedronGeometry(1,0);
function surfacePattern(mat,pattern){
  mat.customProgramCacheKey=()=>pattern;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsurfacePoint=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader='varying vec3 surfacePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n'+pattern);
  };
}
surfacePattern(brick,`
  float row=floor(surfacePoint.y*2.8);
  float along=surfacePoint.x+surfacePoint.z;
  vec2 joint=fract(vec2(along*.93+row*.5,surfacePoint.y*2.8));
  float seam=smoothstep(.025,.065,min(min(joint.x,1.-joint.x),min(joint.y,1.-joint.y)));
  float grain=.9+.11*sin(floor(along*.93+row*.5)*15.+row*8.);
  diffuseColor.rgb*=mix(.61,grain,seam);
`);
surfacePattern(wood,`
  float plank=smoothstep(.025,.105,fract(surfacePoint.z*1.05));
  float grain=.95+.045*sin(surfacePoint.x*30.+sin(surfacePoint.z*3.5)*3.);
  diffuseColor.rgb*=mix(.57,grain,plank);
`);
function rockGeometry(seed){
  const vertices=[],colors=[];
  const n=10;
  const shape=(j,i)=>{
    const a=i/n*2*Math.PI,r=(1-j*.155)*(1+.19*Math.sin(seed+i*7.14+j*.64));
    return [Math.cos(a)*r,j*.29+Math.sin(i*2.1+j+seed)*.095,Math.sin(a)*r];
  };
  const add=(a,b,c,j)=>{
    vertices.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(.72+j*.055,.59+j*.07,.49+j*.08);
  };
  for(let j=0;j<4;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n;
    add(shape(j,i),shape(j+1,i),shape(j,k),j);
    add(shape(j,k),shape(j+1,i),shape(j+1,k),j);
    if(j===3)add(shape(4,i),[0,1.19,0],shape(4,k),4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  return g;
}
export function makeKingdom({scene,world,stateAt,say,cue,warp,legal,dialogs,award,replayBoss}){
  const story=$('memory-player');
  const painting=$('memory-art');
  const ctx=painting.getContext('2d');
  const mist=material('#865eef',{transparent:true,opacity:.54,emissive:'#472ea8',side:T.DoubleSide});
  const anchors=[],streams=[];
  const desert=joint(scene),royal=joint(scene),woods=joint(scene),sky=joint(scene),river=joint(scene);
  const rockMat=material('#ba7051',{vertexColors:true,flatShading:true});
  const rockShapes=[rockGeometry(1),rockGeometry(4),rockGeometry(9)];
  function slab(parent,id,x,y,z,w,h,d,mat=brick,climb=false){
    const p=mesh(parent,box,mat,x,y-h/2,z);p.scale.set(w,h,d);
    const solid={id,x,y,z,w,h,d,climb};world.solids.push(solid);return {p,solid};
  }
  function spire(parent,x,z,r,h,y=terrain(x,z),mat=rockMat,i=0){
    const p=mesh(parent,rockShapes[i%3],mat,x,y,z);p.scale.set(r,h,r*.83);
    world.solids.push({id:'strata',x,y:y+h*1.1,z,w:r*1.35,d:r*1.25,h:h*1.35,climb:true});
    return p;
  }
  function structure(parent,x,z,w,l,y=terrain(x,z)){
    for(const side of [-1,1]){
      slab(parent,'masonry',x+side*w/2,y+7,z,1.1,8,l,brick);
      for(let i=0;i<4;i++)slab(parent,'buttress',x+side*(w/2+.45),y+7,z-l/2+i*l/3,1.2,7,1.15,trim);
    }
    for(const side of [-1,1]){
      slab(parent,'masonry',x+side*(w/4+1),y+6.9,z+l/2,w/2-2,7.3,1.25,brick);
      slab(parent,'masonry',x+side*(w/4+1),y+6.9,z-l/2,w/2-2,7.3,1.25,brick);
    }
    slab(parent,'vault',x,y+7.7,z,w+1,1.1,l+1,brick);
  }
  function anchor(parent,x,y,z){
    const p=mesh(parent,new T.TorusGeometry(.29,.073,7,18),gem.clone(),x,y,z);
    anchors.push({x,y,z,p});return p;
  }
  for(let i=0;i<75;i++){
    const z=260+i%13*25,x=canyonX(z)+Math.sin(i*2.399)*(26+i%7*15);
    spire(desert,x,z,2+i%7*1.6,2+i%11*1.45,terrain(x,z)-.25,rockMat,i);
  }
  for(const [x,z] of [[492,375],[375,442],[524,505]])structure(desert,x,z,7,9);
  const archZ=345,archX=529,archY=terrain(archX,archZ);
  for(const side of [-1,1])spire(desert,archX+side*6,archZ,3,8,archY,rockMat,1);
  const arch=mesh(desert,rockShapes[2],rockMat,archX,archY+8.3,archZ);arch.scale.set(9,2.6,3.1);
  const bridgeZ=397,bridgeX=canyonX(bridgeZ),bridgeY=Math.max(terrain(bridgeX-22,bridgeZ),terrain(bridgeX+22,bridgeZ))+1;
  for(let i=-25;i<=25;i++)slab(desert,'canyon-bridge',bridgeX+i,bridgeY,bridgeZ,1.04,.32,4,wood);
  for(const side of [-1,1])anchor(desert,bridgeX+side*23,bridgeY+2,bridgeZ);
  function flow(parent,geometry,x,y,z){
    const clock={value:0};
    const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{clock},vertexShader:`
      varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
    `,fragmentShader:`
      uniform float clock;varying vec2 tex;
      void main(){float foam=pow(.5+.5*sin(tex.x*90.+sin(tex.y*13.+clock)*2.6),10.);
        float ripples=.5+.5*sin(tex.y*56.-clock*9.+sin(tex.x*6.)*3.);
        gl_FragColor=vec4(mix(vec3(.035,.37,.44),vec3(.82,.98,1.),foam*.48+ripples*.21),1.);
        #include <colorspace_fragment>
      }
    `});
    const m=mesh(parent,geometry,mat,x,y,z);m.castShadow=false;streams.push(clock);return m;
  }
  for(let z=-427;z<-11;z+=8){
    const g=new T.PlaneGeometry(7.8,8.1);g.rotateX(-Math.PI/2);
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){const p=z+pos.getZ(i);pos.setXYZ(i,pos.getX(i)+riverX(p),riverY(p),p);}
    g.computeVertexNormals();flow(river,g,0,0,0);
  }
  for(const z of [-61,-172,-295]){
    const x=riverX(z),y=Math.max(terrain(x-9,z),terrain(x+9,z),riverY(z))+1;
    for(let i=-10;i<=10;i++)slab(river,'brook-bridge',x+i,y,z,1.04,.38,3.3,wood);
    anchor(river,x+9,y+2,z);anchor(river,x-9,y+2,z);
  }
  flow(river,new T.PlaneGeometry(6.6,11),riverX(-428),riverY(-428)+4.8,-428);
  const pond=new T.CircleGeometry(1,48);pond.rotateX(-Math.PI/2);pond.scale(67,1,52);flow(royal,pond,castle.x,.95,castle.z);
  const oasis=new T.CircleGeometry(1,28);oasis.rotateX(-Math.PI/2);oasis.scale(9,1,6);
  flow(desert,oasis,489,terrain(489,469)+.08,469);
  for(const p of moreIslands){
    const top=p.y;
    for(let j=0;j<5;j++){
      const x=p.x-5+j*2.5,z=p.z+3+(j%2)*2;
      const trunk=mesh(sky,new T.CylinderGeometry(.12,.27,3.5,7),wood,x,top+1.73,z);
      trunk.rotation.z=(j-2)*.055;
      const c=mesh(sky,crystal,material('#729f66'),x,top+3.25,z);c.scale.set(1.6,1.8,1.7);
      if(j===0)anchor(sky,x,top+2.35,z);
    }
    if(p.w>20){
      const lake=new T.CircleGeometry(5,32);lake.rotateX(-Math.PI/2);
      flow(sky,lake,p.x,p.y+.075,p.z-4);
      flow(sky,new T.PlaneGeometry(3,17),p.x,p.y-8.4,p.z-p.d/2+.08);
      structure(sky,p.x+6,p.z+2,5,6,p.y);
    }
    anchor(sky,p.x-p.w/2+1,p.y+1.35,p.z);
  }
  for(const t of world.solids.filter(c=>c.id==='tree').slice(0,65))anchor(scene,t.x,t.y-1,t.z);
  function quest(){
    const s=stateAt();
    if(!s.story.hook)return {...forestTemple,text:'森林深处 · 启动齿轮并击败机械蝎子，取得钩索。'};
    if(s.memories.length<8)return {text:'恢复记忆石 '+s.memories.length+'/8。世界地图显示尚未恢复的大致范围。'};
    if(!s.story.mageDefeated)return {...castle,text:'进入湖心城堡，在王座室击败沉钟邪术师。'};
    if(!s.story.rescued)return {...castle,text:'从大厅进入地下监牢，解除公主的封印。'};
    return {text:'已救出公主，可以继续探索，或在王座室挑战残影。'};
  }
  const f=forestTemple;
  const templeFloor=terrain(f.x,f.z);
  structure(woods,f.x,f.z,18,29,templeFloor);
  const forestGate=slab(woods,'forest-gate',f.x,templeFloor+7,f.z,16.5,8,1.1,trim);
  for(let j=0;j<12;j++){
    const x=f.x-8+Math.sin(j*1.7)*2,z=f.z-13+j*2.3;
    const vine=mesh(woods,new T.CylinderGeometry(.04,.075,3+j%3,5),material('#507854'),x,templeFloor+5,z);
    vine.rotation.z=Math.sin(j)*.27;
  }
  const switchPos={x:f.x,z:f.z-10,y:terrain(f.x,f.z-10)};
  mesh(woods,crystal,gem,switchPos.x,switchPos.y+1.1,switchPos.z);
  const c=castle,base=3.9;
  for(const side of [-1,1]){
    slab(royal,'castle-wall',c.x+side*23,base+9,c.z,1.3,9,60,brick);
    for(const dz of [-27,27]){
      const tower=mesh(royal,new T.CylinderGeometry(3.7,4.2,18,10),brick,c.x+side*23,base+9,c.z+dz);
      const roof=mesh(royal,new T.ConeGeometry(4.7,7.5,10),material('#344e67'),tower.position.x,base+21.5,tower.position.z);
      roof.rotation.y=.2;
      world.solids.push({id:'tower',x:tower.position.x,z:tower.position.z,y:base+18,r:3.9,h:18,climb:true});
    }
    for(const dz of [-30,30])slab(royal,'castle-wall',c.x+side*13.5,base+9,c.z+dz,19,9,1.4,brick);
  }
  const royalGate=slab(royal,'castle-veil',c.x,base+11,c.z-30,9,11,1.5,mist);
  for(const side of [-1,1])for(let j=0;j<8;j++){
    const x=c.x+side*4.7,z=c.z-30.8,y=base+.8+j;
    const voussoir=mesh(royal,box,trim,x,y,z);voussoir.scale.set(.75,.85,1.2);voussoir.rotation.z=(j%2?-.025:.025)*side;
  }
  for(let i=0;i<9;i++){
    const a=i*Math.PI/8,x=c.x+Math.cos(a)*4.7,y=base+7.5+Math.sin(a)*3.1;
    const lintel=mesh(royal,box,trim,x,y,c.z-30.8);lintel.scale.set(1.22,.59,1.3);lintel.rotation.z=a-Math.PI/2;
  }
  const veilRunes=joint(royal,c.x,base+4.2,c.z-30.85);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,node=mesh(veilRunes,crystal,mist,Math.cos(a)*2.3,Math.sin(a)*2.3,0);
    node.scale.set(.16,.33,.09);node.rotation.z=a;
  }
  const ring=mesh(veilRunes,new T.TorusGeometry(1.85,.025,5,36),mist);
  ring.castShadow=false;
  slab(royal,'courtyard',c.x,base,c.z,46,.65,60,trim);
  for(let z=c.z-52;z<c.z-29;z++)slab(royal,'causeway',c.x,base,z,5,.32,1.04,wood);
  structure(royal,c.x,c.z+9,27,25,base);
  for(const side of [-1,1])for(let j=0;j<6;j++){
    slab(royal,'royal-pillar',c.x+side*8.9,base+6,c.z-1+j*4,.76,6,.76,trim);
  }
  slab(royal,'throne',c.x,base+1,c.z+18,4,1,2.1,trim);
  const dungeon={x:c.x+12,z:c.z+15,y:-8};
  slab(royal,'dungeon-floor',dungeon.x,dungeon.y,dungeon.z,13,.6,12,brick);
  structure(royal,dungeon.x,dungeon.z,13,12,dungeon.y);
  const princess=hero(royal,{noGear:true,skin:'#c58c75',clothes:'#b37794',hair:'#524665'});
  princess.root.position.set(dungeon.x,dungeon.y,dungeon.z+2);
  const seal=mesh(royal,new T.OctahedronGeometry(1),mist,dungeon.x,dungeon.y+1.1,dungeon.z+2);seal.scale.set(1.65,2.9,1.65);
  const animatedRoyal=new Set([royalGate.p,princess.root,seal,veilRunes]);
  batchScenery(royal,royal.children.filter(p=>!animatedRoyal.has(p)&&!p.material?.uniforms?.clock));
  const stones=memories.map(m=>mesh(scene,new T.DodecahedronGeometry(.48,0),gem,m.x,m.y+.91,m.z));
  batchScenery(desert,desert.children.filter(p=>!streams.some(v=>p.material?.uniforms?.clock===v)&&!anchors.some(a=>a.p===p)));
  let playback=null,elapsed=0,pull=null,selected=null,readyAt=0;
  const lineGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
  const cable=new T.Line(lineGeo,new T.LineBasicMaterial({color:'#ffc678'}));cable.frustumCulled=false;cable.visible=false;scene.add(cable);
  const finale={title:'王国的新晨',caption:'水晶在黎明中碎裂。公主走出城堡，向湖岸等待的人们招手。守护王国的约定，终于有了新的开始。',id:8};
  function drawMemory(id,t,talent){
    const w=painting.width,h=painting.height;
    const palettes=[['#88b8ba','#f6d0a6','#3b6560'],['#526e98','#f4bfac','#264a62'],['#688bbe','#cdeaff','#394d77'],['#383757','#b07a9d','#221e39'],['#564453','#eb986b','#4f4136'],['#7a9cbd','#eff5fc','#344f72'],['#535286','#ac8bcc','#3e325e'],['#7c617e','#f2ca99','#3a455d'],['#e6ab85','#ffdf9d','#527e6d']];
    const [a,b,c]=palettes[id];
    const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,a);gradient.addColorStop(.78,b);gradient.addColorStop(1,c);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(-t*35,0);
    ctx.fillStyle=b;ctx.beginPath();ctx.arc(120+id*61%490,106,41,0,7);ctx.fill();
    for(let k=0;k<4;k++){
      ctx.globalAlpha=.32+k*.18;ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(-45,h);
      for(let x=-45;x<w+90;x+=27)ctx.lineTo(x, h*(.44+k*.12)+Math.sin(x*.012+k*1.31+id)*42+Math.cos(x*.027+k)*25);
      ctx.lineTo(w+88,h);ctx.fill();
    }
    ctx.globalAlpha=1;
    for(let i=0;i<13;i++){
      const x=63+i*62,h1=25+(i*37+id*13)%95,y=306+Math.sin(i*.7)*15;
      ctx.fillStyle=c;ctx.fillRect(x,y-h1,31,h1);
      ctx.beginPath();ctx.moveTo(x-7,y-h1);ctx.lineTo(x+15,y-h1-24);ctx.lineTo(x+38,y-h1);ctx.fill();
      ctx.fillStyle=b;ctx.fillRect(x+12,y-h1+18,5,10);
    }
    function figure(x,y,color,role){
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x-10,y-62);ctx.lineTo(x+12,y-62);ctx.lineTo(x+30,y);ctx.lineTo(x-22,y);ctx.fill();
      ctx.fillStyle='#d29b78';ctx.beginPath();ctx.arc(x,y-70,10,0,7);ctx.fill();
      ctx.fillStyle='#483342';ctx.beginPath();ctx.arc(x-2,y-74,11,Math.PI,Math.PI*2);ctx.fill();
      if(role==='knight'){ctx.strokeStyle='#cbd9df';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x-14,y-49);ctx.lineTo(x+13,y-46);ctx.stroke();}
    }
    if([1,6,8].includes(id))figure(459,h-51,'#c185a5');
    figure(409,h-39,talent==='knight'?'#4c5971':'#3b7065',talent);
    ctx.restore();
  }
  function play(m){
    if(story.open)return;
    playback=m;elapsed=0;$('memory-heading').textContent=m.title;
    $('memory-caption').textContent=m.caption;drawMemory(m.id,0,stateAt().talent);
    story.showModal();cue('magic');
  }
  $('memory-close').onclick=()=>story.close();
  story.onclose=()=>{playback=null;};
  $('memories').onclick=()=>{
    dialogs.open('记忆 · '+stateAt().memories.length+'/8');
    for(const m of memories){
      const known=stateAt().memories.includes(m.id);
      dialogs.option(known?m.title:'◼　未恢复的记忆 '+(m.id+1),()=>{dialogs.close();play(m);},!known);
    }
    if(stateAt().story.rescued)dialogs.option('重播结局',()=>{dialogs.close();play(finale);});
  };
  function nearby(s,p,r=2){return Math.hypot(s.x-p.x,s.z-p.z)<r&&Math.abs(s.y-p.y)<2.6;}
  function interact(){
    const s=stateAt();
    const memory=memories.find(m=>!s.memories.includes(m.id)&&nearby(s,m,2.1));
    if(memory)return {label:'触碰记忆石',run:()=>{
      if(s.memories.includes(memory.id))return;
      s.memories.push(memory.id);play(memory);
      if(s.memories.length===8)say('八段记忆已恢复，湖心城堡的屏障消散。',5);
    }};
    if(nearby(s,switchPos)&&!s.story.forestOpen)return {label:'启动遗迹齿轮',run:()=>{s.story.forestOpen=true;cue('magic');say('机械蝎子已苏醒。');}};
    if(s.memories.length<8&&nearby(s,{x:c.x,y:base,z:c.z-32},3))return {label:'查看紫色封印',run:()=>say('恢复全部八段记忆才能进入湖心城堡。')};
    if(s.story.mageDefeated&&nearby(s,{x:c.x,y:base,z:c.z+19},3))return {label:'挑战王座残影',run:()=>replayBoss()};
    if(s.memories.length===8&&nearby(s,{x:c.x+11,y:base,z:c.z+13},2.5))return {label:'下到监牢',run:()=>warp(dungeon)};
    if(nearby(s,dungeon,2.5))return {label:'返回大厅',run:()=>warp({x:c.x+11,z:c.z+10,y:base})};
    if(!s.story.rescued&&nearby(s,{...dungeon,z:dungeon.z+3.5},2)){
      return {label:'解除公主封印',run:()=>{
        if(!s.story.mageDefeated){say('封印仍由王座上的魔法师维持。');return;}
        s.story.rescued=true;play(finale);
      }};
    }
    if(s.story.mageDefeated&&!s.story.staffClaimed&&nearby(s,{x:c.x,y:base,z:c.z+13},3)){
      return {label:'领取沉钟法杖',run:()=>{if(award()){s.story.staffClaimed=true;cue('magic');}else say('背包已满，请先腾出一格。');}};
    }
    return null;
  }
  function hook(camera){
    const s=stateAt();
    if(!s.story.hook||s.time<readyAt||pull)return;
    if(!selected){say('请瞄准发光的钩环。');return;}
    pull=selected;readyAt=s.time+2;cue('magic');
  }
  function pullStep(s,dt){
    if(!pull)return false;
    const start=new T.Vector3(s.x,s.y+.75,s.z),target=new T.Vector3(pull.x,pull.y,pull.z);
    const delta=target.sub(start),length=delta.length();
    if(length<1.15){pull=null;return false;}
    const next=start.addScaledVector(delta,Math.min(1,dt*17/length));
    if(!legal(next.x,next.y-.75,next.z)||next.y-.75<terrain(next.x,next.z)-.06){pull=null;return false;}
    s.x=next.x;s.y=next.y-.75;s.z=next.z;
    const positions=lineGeo.attributes.position;
    positions.setXYZ(0,s.x,s.y+1.22,s.z);positions.setXYZ(1,pull.x,pull.y,pull.z);positions.needsUpdate=true;
    return true;
  }
  function update(dt,camera,hookAim){
    const s=stateAt();royal.visible=Math.abs(s.x-c.x)<200;
    woods.visible=Math.abs(s.x-f.x)<120&&Math.abs(s.z-f.z)<120;
    sky.visible=Math.abs(s.z-55)<210&&s.x<440;desert.visible=s.x>215&&s.z>120;
    river.visible=s.x<190&&s.x>-140&&s.z<90;
    streams.forEach(v=>{v.value=s.time;});
    forestGate.p.visible=!s.story.forestOpen;
    forestGate.solid.disabled=Boolean(s.story.forestOpen);
    royalGate.solid.disabled=s.memories.length===8;royalGate.p.visible=veilRunes.visible=!royalGate.solid.disabled;
    veilRunes.rotation.z=s.time*.13;
    seal.visible=!s.story.rescued;
    stones.forEach((p,i)=>{
      const m=memories[i];p.visible=!s.memories.includes(i)&&Math.hypot(s.x-m.x,s.z-m.z)<52&&Math.abs(s.y-m.y)<23;
      if(p.visible){p.rotation.y=s.time*.8;p.position.y=m.y+.91+Math.sin(s.time*3)*.11;}
    });
    const ray=hookAim?new T.Ray(camera.position,camera.getWorldDirection(new T.Vector3())):null;
    let score=Infinity;selected=null;
    for(const a of anchors){
      const d=Math.hypot(a.x-s.x,a.y-s.y,a.z-s.z);
      a.p.visible=d<27&&(hookAim||a===pull);
      const p=a.p.position;
      if(!ray||d>25||d<1.3)continue;
      const miss=ray.distanceSqToPoint(p);
      if(miss<.7&&miss+d*.009<score){selected=a;score=miss+d*.009;}
    }
    for(const a of anchors)a.p.material.emissiveIntensity=a===selected?3.4:1.08;
    cable.visible=Boolean(pull);
  }
  function draw(dt){
    if(!playback)return;
    elapsed+=dt;
    if(elapsed>=20){story.close();return;}
    drawMemory(playback.id,elapsed/20,stateAt().talent);
    painting.style.opacity=Math.min(1,elapsed*2,(20-elapsed)*1.1);
  }
  return {interact,hook,pullStep,update,draw,quest,reset(){pull=selected=null;readyAt=0;cable.visible=false;}};
}
