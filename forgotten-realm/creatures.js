import {airborne,animateAirborne} from './frontier-models.js?v=5';
import {frostTemple} from './frontier-config.js?v=5';
import * as T from '../forest-survival/three.module.js';
import {grounds,caveSites,skySatellites,darkForest} from './regions.js?v=5';
import {joint,material,mesh,gear,hero,pose} from './models.js?v=5';
import {creatureHomes,skyY,terrain} from './world.js?v=5';

const basalt=material('#626f72',{flatShading:true});
const jade=material('#467f77',{flatShading:true});
const bronze=material('#b59154',{metalness:.5});
const eye=material('#ffe092',{emissive:'#e5a93e',emissiveIntensity:.55});
const slit=material('#302b26');
const rubble=new T.IcosahedronGeometry(1,0);
function stone(parent,mat,x,y,z,rx,ry,rz,tilt=0){
  const m=mesh(parent,rubble,mat,x,y,z);m.scale.set(rx,ry,rz);m.rotation.z=tilt;return m;
}
const species=['stone','slime','goblin','skeleton'];
export function initialCreatures(){
  const ordinary=(id,x,z,kind,level)=>({id,x,z,homeX:x,homeZ:z,hp:5,maxHp:5,kind,level});
  const ground=[
    ...creatureHomes.map(([x,z],i)=>ordinary('stone-'+i,x,z,'stone')),
    ...grounds.flatMap((site,i)=>Array.from({length:3},(_,j)=>
      ordinary(site.id+'-'+j,site.x+(j-1)*5,site.z-6,species[(i+j+1)%4]))),
    ...[[-130,-24],[106,-32],[196,70],[-63,147],[122,163],[183,154]].map(([x,z],i)=>ordinary('wild-'+i,x,z,species[(i+1)%4])),
    ...caveSites.map((site,i)=>ordinary(site.id+'-guard',site.x,site.z+6,species[i+1]))
  ];
  const floating=skySatellites.filter((_,i)=>[0,1,3,4].includes(i)).map((site,i)=>
    ordinary(site.id+'-guard',site.x-1,site.z+2,species[i],site.y));
  const snow=Array.from({length:10},(_,i)=>({...ordinary('snow-'+i,-91+i%5*42,-370-Math.floor(i/5)*93,i%2?'goblin':'slime'),frost:true}));
  const depths=Array.from({length:10},(_,i)=>ordinary('depth-'+i,1155+i%5*31,-43+Math.floor(i/5)*84,i%3?'bat':'stone'));
  return [...ground,...floating,...snow,...depths,
    {...ordinary('ruin-machine',-112,101,'machine'),hp:20,maxHp:20,elite:true},
    {...ordinary('depth-machine',1308,94,'machine'),hp:20,maxHp:20,elite:true},
    {...ordinary('ice-dragon',frostTemple.x,frostTemple.z-72,'dragon'),hp:40,maxHp:40,boss:true},
    {id:'temple-keeper',kind:'stone',x:0,z:61.2,homeX:0,homeZ:61.2,hp:10,maxHp:10,boss:true,level:skyY},
    {id:'mire-crown',kind:'slime',x:darkForest.x,z:darkForest.z+17,homeX:darkForest.x,homeZ:darkForest.z+17,
      hp:30,maxHp:30,boss:true}
  ].map(e=>({...e,state:'patrol',timer:0,yaw:0,falls:0,cool:0}));
}
const slimeSkin=material('#54cd88',{transparent:true,opacity:.75,roughness:.47,metalness:.10});
const slimeCore=material('#ccde75',{emissive:'#294d28',emissiveIntensity:.4});
const boneColor=material('#ddceac');
function shaped(parent,mat,x,y,z,sx,sy,sz){
  const g=mesh(parent,new T.SphereGeometry(1,15,10),mat,x,y,z);
  g.scale.set(sx,sy,sz);
  return g;
}
function nonStone(scene,e){
  const root=joint(scene),body=joint(root);
  if(e.kind==='slime'){
    const jelly=new T.LatheGeometry([[.02,.035],[.6,.02],[.82,.17],[.87,.4],[.73,.73],[.51,.96],[.22,1.13],[0,1.15]]
      .map(pair=>new T.Vector2(...pair)),24);
    mesh(body,jelly,e.frost?material('#abdff2',{transparent:true,opacity:.8,roughness:.25}):slimeSkin);
    if(e.frost)for(let i=0;i<5;i++){
      const a=i*2.4;
      stone(body,material('#a9ebff',{metalness:.3}),Math.sin(a)*.53,.68+i%2*.2,Math.cos(a)*.50,.1,.28,.13,a*.11);
    }
    shaped(body,slimeCore,0,.45,-.09,.26,.31,.28);
    for(const side of [-1,1]){
      shaped(body,boneColor,side*.23,.64,.63,.126,.095,.068);
      shaped(body,slit,side*.23,.64,.681,.056,.066,.035);
    }
    if(e.boss)root.scale.setScalar(2.65);
    return {g:root,body,kind:e.kind};
  }
  if(e.kind==='goblin'){
    const rig=hero(root,{noGear:true,skin:e.frost?'#d3e4ec':'#809b56',clothes:e.frost?'#506485':'#795141',hair:e.frost?'#b7ccd5':'#393e2c'});
    rig.root.scale.setScalar(.79);
    for(const side of [-1,1]){
      const ear=shaped(rig.head,slimeCore,side*.140,.113,-.009,.069,.034,.021);
      ear.rotation.z=side*.48;
    }
    const sword=gear(rig.arms[1].palm,'sword');
    sword.position.set(0,-.046,.023);sword.rotation.x=Math.PI/2;
    return {g:root,body,kind:e.kind,rig};
  }
  const torso=joint(body,0,.57),head=joint(torso,0,.54,.045);
  shaped(torso,boneColor,0,.19,0,.09,.25,.08);
  for(let i=0;i<4;i++){
    const rib=mesh(torso,new T.TorusGeometry(.17-i*.012,.024,6,15,Math.PI*1.7),boneColor,0,.082+i*.083,.03);
    rib.rotation.x=Math.PI/2;
  }
  shaped(head,boneColor,0,.095,.015,.17,.18,.144);
  shaped(head,boneColor,0,-.020,.081,.12,.067,.101);
  for(const side of [-1,1]){
    shaped(head,slit,side*.067,.09,.128,.044,.049,.025);
    shaped(head,eye,side*.067,.092,.149,.016,.020,.014);
  }
  for(let i=-2;i<=2;i++)shaped(head,slit,i*.031,-.024,.166,.004,.037,.013);
  const hands=[],legs=[];
  for(const side of [-1,1]){
    const hand=joint(torso,side*.195,.345,0),leg=joint(body,side*.095,.56,0);
    shaped(hand,boneColor,0,-.19,0,.045,.218,.04);
    shaped(hand,boneColor,0,-.39,.04,.055,.073,.06);
    shaped(leg,boneColor,0,-.21,0,.047,.224,.049);
    shaped(leg,jade,0,-.47,.048,.068,.108,.089);
    hands.push(hand);legs.push(leg);
  }
  gear(hands[0],'bow').position.set(0,-.41,.065);
  return {g:root,body,kind:e.kind,hands,legs};
}
export function createCreatures(scene){
  return initialCreatures().map(e=>{
    if(['dragon','bat'].includes(e.kind))return {...airborne(scene,e.kind==='dragon'),kind:e.kind,id:e.id};
    if(e.kind!=='stone'&&e.kind!=='machine')return {...nonStone(scene,e),id:e.id};
    const machine=e.kind==='machine';
    const g=joint(scene),center=joint(g);
    stone(center,jade,0,.76,0,.42,.35,.27);
    stone(center,basalt,0,1.01,.07,.48,.35,.27,.16);
    const mask=stone(center,e.boss?bronze:jade,0,1.2,.22,.26,.21,.12);
    mask.rotation.y=.25;
    const lens=mesh(center,new T.SphereGeometry(.138,12,8),eye,0,1.22,.322);
    lens.scale.set(1,.75,.52);
    const pupil=mesh(center,new T.SphereGeometry(.051,10,6),slit,0,1.218,.388);pupil.scale.set(.62,1.25,.27);
    if(e.boss){
      for(let i=0;i<5;i++)stone(center,bronze,(i-2)*.145,1.45-Math.abs(i-2)*.07,-.03,.081,.19,.107,(i-2)*-.22);
    }
    const hands=[],legs=[];
    for(const s of [-1,1]){
      const arm=joint(center,s*.45,1.01);
      stone(arm,basalt,s*.09,-.066,0,.227,.223,.21,s*.17);
      stone(arm,jade,s*.14,-.28,.035,.161,.228,.17,s*.12);
      stone(arm,basalt,s*.15,-.49,.067,.202,.19,.182,s*.22);
      const leg=joint(center,s*.235,.51);
      stone(leg,basalt,0,-.155,0,.182,.22,.19);
      stone(leg,jade,s*.027,-.366,.086,.187,.15,.24);
      hands.push(arm);legs.push(leg);
    }
    if(machine){
      stone(center,bronze,0,.86,.31,.29,.33,.12);
      stone(center,eye,0,.93,.43,.145,.17,.081);
      for(const s of [-1,1]){
        stone(center,bronze,s*.52,1.04,.03,.22,.115,.27);
        stone(center,eye,s*.103,1.22,.38,.069,.032,.026);
      }
    }
    g.scale.setScalar(machine?2.37:e.boss?2.12:.94);
    const pieces=[];center.traverse(m=>{if(m.isMesh)pieces.push({m,original:m.position.clone(),rotation:m.rotation.x});});
    return {g,center,hands,legs,lens,pieces,id:e.id};
  });
}
export function drawCreatures(models,data,time,open,viewer){
  const byId=new Map(data.map(e=>[e.id,e]));
  models.forEach((m,i)=>{
    const e=byId.get(m.id);
    if(!e){m.g.visible=false;return;}
    m.g.visible=(e.id!=='temple-keeper'||open)&&(e.hp>0||e.falls>0)&&Math.hypot(e.x-viewer.x,e.z-viewer.z)<56;
    if(!m.g.visible)return;
    const dying=e.hp<=0;
    m.g.position.set(e.x,e.level??terrain(e.x,e.z),e.z);
    m.g.rotation.y=e.yaw;
    if(m.kind){
      m.g.visible=!dying;
      if(m.wings){animateAirborne(m,e,time);return;}
      if(m.kind==='slime'){
        const anticipate=e.state==='wind', land=e.state==='strike', pulse=Math.sin(time*8+i);
        m.body.scale.set(anticipate?1.2:land?1.13:1+pulse*.06,anticipate?.59:land?.69:1+pulse*.08,anticipate?1.2:1);
        m.body.position.y=e.state==='leap'?Math.sin(Math.PI*(1-e.timer/.64))*.83:e.moving?Math.abs(pulse)*.19:0;
      }else if(m.rig){
        const wind=e.state==='wind',strike=e.state==='strike';
        const phase=wind?.45*(1-e.timer/.6):strike?.45+.55*(1-e.timer/.9):0;
        pose(m.rig,{mode:'ground',speed:e.moving?3:0,stride:time*2.7,turn:0,pitch:0,
          action:wind||strike?'attack':'',phase:Math.max(0,phase)},.034);
      }else{
        for(let j=0;j<2;j++){
          m.legs[j].rotation.x=e.moving?Math.sin(time*8)*(.38-j*.76):0;
          m.hands[j].rotation.x=e.state==='wind'?-1.3:j===0?-.30:0;
        }
      }
      return;
    }
    if(dying){
      m.wasDead=true;
      const a=1-e.falls/1.25;
      m.pieces.forEach(({m:part,original},j)=>{
        part.position.copy(original).add(new T.Vector3(Math.sin(j*2.4)*a*.55,Math.max(-original.y,a*.87-a*a*2.3),Math.cos(j*2.4)*a*.57));
        part.rotation.x=a*(1+j*.11);
      });
      return;
    }
    if(m.wasDead){m.pieces.forEach(({m:part,original,rotation})=>{part.position.copy(original);part.rotation.x=rotation;});m.wasDead=false;}
    const wind=e.state==='wind', hit=e.state==='strike';
    const phase=wind?T.MathUtils.clamp(1-e.timer/(e.slam?.96:.68),0,1):0;
    m.center.position.y=.035*Math.sin(time*3+i);
    m.center.rotation.x=e.slam&&wind?-.23*phase:hit?.20:0;
    for(let j=0;j<2;j++){
      const s=j?1:-1;
      m.legs[j].rotation.x=e.moving?Math.sin(time*8+i)*s*.43:0;
      m.hands[j].rotation.x=wind&&(e.slam||j===1)?-2.37*Math.sin(phase*Math.PI/2):
        hit&&(e.slam||j===1)?-1.25:Math.sin(time*7+i)*s*(e.moving?.28:.06);
      m.hands[j].rotation.z=wind?s*.24:s*.08;
    }
    m.lens.scale.x=wind?1.19:1;
  });
}
