import * as T from '../forest-survival/three.module.js';
import {joint,material,mesh} from './models.js?v=2';
import {creatureHomes,skyY,terrain} from './world.js?v=2';

const basalt=material('#626f72',{flatShading:true});
const jade=material('#467f77',{flatShading:true});
const bronze=material('#b59154',{metalness:.5});
const eye=material('#ffe092',{emissive:'#e5a93e',emissiveIntensity:.55});
const slit=material('#302b26');
const rubble=new T.IcosahedronGeometry(1,0);
function stone(parent,mat,x,y,z,rx,ry,rz,tilt=0){
  const m=mesh(parent,rubble,mat,x,y,z);m.scale.set(rx,ry,rz);m.rotation.z=tilt;return m;
}
export function initialCreatures(){
  return [...creatureHomes.map(([x,z],i)=>({id:'stone-'+i,x,z,homeX:x,homeZ:z,hp:3})),
    {id:'temple-keeper',x:0,z:61.2,homeX:0,homeZ:61.2,hp:10,boss:true}]
    .map(e=>({...e,state:'patrol',timer:0,yaw:0,falls:0,cool:0}));
}
export function createCreatures(scene){
  return initialCreatures().map(e=>{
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
    g.scale.setScalar(e.boss?2.12:.94);
    const pieces=[];center.traverse(m=>{if(m.isMesh)pieces.push({m,original:m.position.clone(),rotation:m.rotation.x});});
    return {g,center,hands,legs,lens,pieces};
  });
}
export function drawCreatures(models,data,time,open,viewer){
  models.forEach((m,i)=>{
    const e=data[i];
    m.g.visible=(!e.boss||open)&&(e.hp>0||e.falls>0)&&Math.hypot(e.x-viewer.x,e.z-viewer.z)<56;
    if(!m.g.visible)return;
    const dying=e.hp<=0;
    m.g.position.set(e.x,e.boss?skyY:terrain(e.x,e.z),e.z);
    m.g.rotation.y=e.yaw;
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
