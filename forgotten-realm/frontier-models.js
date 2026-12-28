import * as T from '../forest-survival/three.module.js';
import {joint,mesh,material} from './models.js?v=5';

const scales=material('#9fcbdc',{roughness:.47,metalness:.25});
const dark=material('#3e596d',{roughness:.56,metalness:.2});
const ice=material('#9ee8ff',{emissive:'#317398',emissiveIntensity:.74,metalness:.32});
const wingSkin=material('#75aec7',{side:T.DoubleSide,roughness:.56});
const copper=material('#ab8052',{metalness:.6});
const soft=new T.SphereGeometry(1,14,10);
const crystal=new T.IcosahedronGeometry(1,0);

export function form(parent,mat,x,y,z,sx,sy,sz,geometry=soft){
  const part=mesh(parent,geometry,mat,x,y,z);part.scale.set(sx,sy,sz);return part;
}
function link(parent,mat,a,b,r1,r2){
  const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),c=p.addScaledVector(d,.5);
  const part=mesh(parent,new T.CylinderGeometry(r2,r1,d.length(),8),mat,...c.toArray());
  part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return part;
}
function wing(parent,side,mat,bone,span){
  const w=joint(parent,side*.52,.15,0);
  const points=[[0,0,0],[.9,.30,.36],[1.8,.43,.17],[3.1,.16,-.88],[2.02,.01,-.65],[1.88,-.02,-1.14],[1.04,-.03,-.82],[.5,-.04,-.85]];
  const p=i=>points[i].map((v,j)=>v*span*(j===0?side:1));
  const vertices=[];
  for(let i=1;i<points.length-1;i++)vertices.push(...p(0),...p(i),...p(i+1));
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();mesh(w,geo,mat);
  for(const [a,b] of [[0,1],[1,2],[2,3],[2,5],[1,7]])link(w,bone,p(a),p(b),.082*span,.016*span);
  return w;
}
export function airborne(parent,dragon){
  const g=joint(parent),body=joint(g,0,dragon?1.34:.7);
  const wings=[-1,1].map(s=>wing(body,s,dragon?wingSkin:material('#613950',{side:T.DoubleSide}),dragon?scales:dark,dragon?1.28:.55));
  form(body,dragon?scales:dark,0,0,0,dragon?.72:.36,dragon?.66:.38,dragon?1.44:.34);
  const neck=joint(body,0,.15,.83);
  form(neck,scales,0,.23,.19,.33,.63,.34).rotation.x=.5;
  const head=joint(neck,0,.63,.50);
  form(head,dragon?scales:dark,0,.02,0,.36,.25,.39,crystal);
  const jaw=form(head,dark,0,-.115,.25,.24,.10,.35,crystal);
  if(dragon)form(head,scales,0,0,.29,.26,.12,.37,crystal);
  const limbs=[];
  for(const side of [-1,1]){
    form(head,ice,side*.236,.072,.213,.081,.044,.051);
    link(head,scales,[side*.14,.1,-.18],[side*.33,.58,-.31],.12,.009);
    if(!dragon)continue;
    for(const z of [-.78,.61]){
      const leg=joint(body,side*.46,-.18,z);limbs.push(leg);
      form(leg,scales,side*.19,-.38,0,.2,.45,.22).rotation.z=side*.45;
      link(leg,dark,[side*.30,-.68,0],[side*.24,-1.02,.15],.123,.079);
      for(let j=0;j<3;j++)link(leg,ice,[side*.24+(j-1)*.089,-1.02,.14],[side*.24+(j-1)*.104,-1.08,.34],.053,.005);
    }
  }
  const tail=[];let tip=joint(body,0,.012,-1.1);
  if(dragon){
    for(let i=0;i<6;i++){
      const segment=joint(tip,0,.02,-.34);tail.push(segment);tip=segment;
      const r=.39-i*.053;
      form(tip,scales,0,0,-.13,r,r*.82,.42);
      form(tip,ice,0,r*.73,-.18,r*.48,r*.84,.17,crystal);
    }
    for(let i=0;i<7;i++)form(body,ice,0,.52,-1.05+i*.30,.18,.27,.15,crystal);
  }
  return {g,body,wings,head,jaw,limbs,tail};
}
export function animateAirborne(m,e,time){
  const dragon=e.kind==='dragon',air=dragon?e.flight??0:e.state==='strike'?.42:e.state==='wind'?.94:1.5;
  m.g.position.y+=air+(dragon?0:Math.sin(time*6)*.23);
  const dive=dragon&&e.state==='leap',wind=e.state==='wind',sweep=e.move==='tail'&&e.state==='strike';
  m.body.rotation.x=dive?.42:wind?-.19:0;
  m.wings.forEach((w,i)=>{w.rotation.z=(i?1:-1)*(air>.5?Math.sin(time*(dragon?5:11))*.69:.40);});
  m.head.rotation.x=wind?-.32:e.state==='strike'?.18:0;
  m.jaw.rotation.x=wind||e.state==='strike'?.43:0;
  m.limbs.forEach((leg,i)=>leg.rotation.x=air>.5?-.63:e.moving?Math.sin(time*6+i*Math.PI*.5)*.26:0);
  m.tail.forEach((part,i)=>part.rotation.y=sweep?.51*Math.sin((e.timer+i*.085)*6):.14*Math.sin(time*3-i*.6));
}
export function horseRig(parent,color){
  const g=joint(parent),body=joint(g,0,1.38);
  const coat=material(color),mane=material('#392c29'),shoe=material('#282d31'),saddle=material('#78513d');
  form(body,coat,0,0,0,.39,.41,.91);
  form(body,coat,0,-.03,.61,.36,.52,.43);
  form(body,coat,0,.025,-.60,.43,.46,.48);
  const neck=joint(body,0,.18,.51);
  form(neck,coat,0,.28,.18,.25,.58,.29).rotation.x=.43;
  form(neck,mane,0,.31,-.019,.12,.49,.18).rotation.x=.43;
  const head=joint(neck,0,.68,.40);
  form(head,coat,0,0,0,.23,.28,.43).rotation.x=.40;
  form(head,coat,0,-.17,.25,.21,.17,.28);
  for(const side of [-1,1]){
    form(head,coat,side*.13,.28,-.14,.059,.16,.065).rotation.z=side*-.20;
    form(head,shoe,side*.197,.06,.15,.037,.049,.036);
    form(head,shoe,side*.10,-.11,.47,.040,.039,.023);
  }
  const legs=[];
  for(const z of [-.62,.60])for(const side of [-1,1]){
    const upper=joint(body,side*.24,-.18,z),knee=joint(upper,0,-.55,-.02);
    form(upper,coat,0,-.22,0,.14,.34,.18);
    link(knee,coat,[0,0,0],[0,-.51,.035],.081,.059);
    form(knee,shoe,0,-.60,.077,.097,.122,.134);
    legs.push({upper,knee});
  }
  const tail=joint(body,0,.2,-.9);
  link(tail,mane,[0,0,0],[0,-.72,-.34],.094,.03);
  form(body,saddle,0,.33,-.18,.43,.18,.43);
  form(body,copper,0,.46,-.40,.29,.09,.09);
  for(const side of [-1,1])link(body,saddle,[side*.34,.35,-.17],[side*.40,-.29,-.11],.028,.027);
  return {g,body,neck,legs,tail};
}
