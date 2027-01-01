import {below,depthCoast,snowBlend} from './frontier-config.js?v=6';
import {castle,redland,riverX,riverY,canyonX} from './kingdom-config.js?v=6';
import {slotOf} from './equipment.js?v=6';
import {village,brightForest,darkForest,ruins,caveSites,skySatellites,skyBridges,grounds,near} from './regions.js?v=6';
import * as T from '../forest-survival/three.module.js';
import {gear,joint,material,mesh} from './models.js?v=6';

export const campfire={x:-13,z:-42};
export const spawn={x:-9,z:-40};
export const skyY=25;
export const lake={x:33,z:4,rx:21,rz:16,y:1.35};
export const platforms=Array.from({length:5},(_,i)=>({x:i%2?.85:-.85,z:3+i*6,y:5+i*4,w:4.4,d:4,h:3.1,id:'step'+i,climb:true}));
export const island={x:0,z:51,y:skyY,w:47,d:40,h:10,climb:true,id:'sky'};
export const gates=[{x:-10,z:-9,y:0},{x:-14,z:42,y:skyY}];
export const plate={x:0,z:51,y:skyY};
export const reward={x:0,z:67,y:skyY+.4};
export const creatureHomes=[[-24,-21],[15,-25],[61,8],[-30,33],[20,80],[-72,12]];
export function lakeDistance(x,z){return Math.hypot((x-lake.x)/lake.rx,(z-lake.z)/lake.rz);}
export function coast(x,z){
  const a=Math.atan2(z,x);
  if(below(x))return depthCoast(x,z);
  const distance=Math.hypot(x,z);
  const original=2*(268+13*Math.cos(3*a)+9*Math.sin(5*a)+5*Math.cos(9*a))*(1+.95*Math.max(0,-Math.sin(a))**4);
  return distance/(original*1.47);
}
export function terrain(x,z){
  const r=coast(x,z);
  if(below(x)){
    return -54+2.4*Math.sin(x*.045+z*.032)+2.2*Math.sin(z*.065)+
      8*Math.exp(-((x-1310)**2+(z-86)**2)/4400)-7*Math.exp(-((x-1190)**2+z*z)/4000);
  }
  const snow=snowBlend(x,z);
  const mountains=2*snow*(11+9*Math.cos(x*.037-z*.023)**2+
    34*Math.exp(-((x+103)**2+(z+473)**2)/7900)+39*Math.exp(-((x-126)**2+(z+609)**2)/13500));
  const amplitude=Math.min(1,Math.hypot(x,z+12)/78);
  const ridge=6.3*Math.exp(-((x+77)**2+(z-61)**2)/1700)+4.8*Math.exp(-((x-89)**2+(z+66)**2)/1300);
  const hills=2.9+amplitude*(1.3*Math.sin(x*.043+z*.027)+1.1*Math.cos(z*.036)+.61*Math.sin(z*.08-x*.074))+ridge;
  const outer=1-T.MathUtils.smoothstep(Math.hypot(x-144,z-185),30,126);
  const folds=outer*(2.7+1.7*Math.cos(x*.09)+1.4*Math.sin(z*.08+x*.033));
  const fall=T.MathUtils.smoothstep(r,.86,1.045);
  const d=lakeDistance(x,z), basin=(1-T.MathUtils.smoothstep(d,.81,1.23))*4.2;
  const caveFloor=caveSites.reduce((deep,p)=>Math.max(deep,
    1.8*Math.exp(-((x-p.x)**2/53+(z-p.z-7)**2/93))),0);
  const height=T.MathUtils.lerp(hills+folds+mountains,-3.9,fall)-basin-caveFloor;
  const plaza=(1-T.MathUtils.smoothstep(Math.abs(x-12),18,40))*
    T.MathUtils.smoothstep(-z,542,559)*(1-T.MathUtils.smoothstep(-z,646,675));
  const iceBasin=1-T.MathUtils.smoothstep(Math.hypot(x-44,z+482),9,21);
  const mountainFloor=T.MathUtils.lerp(height,23,iceBasin);
  let y=T.MathUtils.lerp(mountainFloor,26,plaza);
  const river=1-T.MathUtils.smoothstep(Math.abs(x-riverX(z)),4,12);
  if(z<-9&&z>-438)y=T.MathUtils.lerp(y,riverY(z)-1.1,river*T.MathUtils.smoothstep(z,-438,-430));
  const desert=redland(x,z);
  if(desert>.08){
    const canyon=1-T.MathUtils.smoothstep(Math.abs(x-canyonX(z)),7,32);
    y+=desert*(10+22*Math.sin(x*.022+z*.01)**2-22*canyon);
  }
  const lakeRadius=Math.hypot((x-castle.x)/67,(z-castle.z)/52);
  if(lakeRadius<1.16){
    const outer=1-T.MathUtils.smoothstep(lakeRadius,.89,1.16);
    const bank=1-T.MathUtils.smoothstep(lakeRadius,.36,.52);
    y=T.MathUtils.lerp(y,T.MathUtils.lerp(-1.2,3.8,bank),outer);
  }
  return y;
}
campfire.y=terrain(campfire.x,campfire.z);
gates[0].y=terrain(gates[0].x,gates[0].z);
export const stoneFragment={x:-20,z:-27,y:terrain(-20,-27)+1.75,w:3,d:2.8,h:1.75,climb:true,id:'monolith'};
export const inside=(c,x,z,pad=0)=>c.r?Math.hypot(x-c.x,z-c.z)<c.r+pad:Math.abs(x-c.x)<c.w/2+pad&&Math.abs(z-c.z)<c.d/2+pad;
let seed=3771;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const stone=material('#80928b',{flatShading:true}), stoneDark=material('#526c69',{flatShading:true});
const carved=material('#a8b4a2',{flatShading:true}), bronze=material('#908365',{metalness:.4});
const moss=material('#759750',{flatShading:true}), bark=material('#645044',{flatShading:true});
const leafBreeze={value:0};
const leaves=['#527b50','#678c54','#8fab62'].map(c=>{
  const canopy=material(c,{flatShading:true});
  canopy.onBeforeCompile=shader=>{
    shader.uniforms.leafBreeze=leafBreeze;
    shader.vertexShader='uniform float leafBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.x+=.075*sin(leafBreeze*1.65+position.z*.48+position.y*.60);
      transformed.z+=.044*sin(leafBreeze*1.19+position.x*.35);`);
  };
  return canopy;
});
const crystal=material('#9bf5e5',{emissive:'#2c9789',emissiveIntensity:.7});
const rose=material('#e55367',{emissive:'#831937',emissiveIntensity:.7});
const wood=material("#845933"), leather=material("#563a29");
const boulderGeometry=new T.IcosahedronGeometry(1,1);
const leafGeometry=new T.IcosahedronGeometry(1,1);
const tile=new T.BoxGeometry(1,1,1);
function rock(group,x,y,z,rx,ry,rz,mat=stone){
  const r=mesh(group,boulderGeometry,mat,x,y,z);r.scale.set(rx,ry,rz);r.rotation.y=rand()*6;return r;
}
function box(group,mat,x,y,z,w,h,d){
  const b=mesh(group,tile,mat,x,y,z);b.scale.set(w,h,d);return b;
}
function tree(group,x,y,z,size=1){
  const tr=joint(group,x,y,z);tr.scale.setScalar(size);
  const stem=mesh(tr,new T.CylinderGeometry(.11,.28,3.45,7),bark,0,1.72);stem.rotation.z=-.12;
  for(let i=0;i<4;i++){
    const a=i*2.399, s=Math.sin(a),c=Math.cos(a);
    const limb=mesh(tr,new T.CylinderGeometry(.055,.116,1.85,6),bark,s*.52,2.48,c*.52);
    limb.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(s,.95,c).normalize());
    const crown=mesh(tr,leafGeometry,leaves[i%3],s*1.08,3.47+rand()*.6,c*1.08);
    crown.scale.set(1.44,1.22,1.40);crown.rotation.y=a;
  }
  const crown=mesh(tr,leafGeometry,leaves[2],.32,4.45,.08);crown.scale.set(1.55,1.27,1.48);
}
function shelf(scene,c,grass=false){
  const group=joint(scene,c.x,c.y,c.z);
  const positions=[],colors=[];
  const bands=[[0,1],[-c.h*.24,1.02],[-c.h*.73,.74],[-c.h,.33]];
  const count=16, shape=(band,i)=>{
    const [y,r]=bands[band],a=i/count*2*Math.PI;
    const flat=theta=>Math.sign(theta)*Math.pow(Math.abs(theta),.23);
    const jitter=1+(band?Math.sin(i*3+band)*.075:0);
    return [flat(Math.cos(a))*r*c.w/2*jitter,y+(band?Math.sin(i*2)*.2:0),flat(Math.sin(a))*r*c.d/2*jitter];
  };
  const add=(p,q,r,color)=>{positions.push(...p,...q,...r);for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);};
  for(let i=0;i<count;i++){
    add([0,0,0],shape(0,i+1),shape(0,i),new T.Color(grass?'#99b768':'#b0b6a2').multiplyScalar(.9+rand()*.12));
    for(let band=0;band<3;band++){
      const color=new T.Color(band===0&&grass?'#7f9352':'#748782').multiplyScalar(.76+rand()*.37);
      add(shape(band,i),shape(band,i+1),shape(band+1,i),color);
      add(shape(band+1,i),shape(band,i+1),shape(band+1,i+1),color.clone().multiplyScalar(.92));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  mesh(group,geo,material('#fff',{vertexColors:true,side:T.DoubleSide,flatShading:true}));
  return group;
}
function water(scene,width,depth,x,y,z,color){
  const mat=material(color,{roughness:.35,metalness:.15,transparent:true,opacity:.9});
  const time={value:0};
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tide=time;
    shader.vertexShader='varying vec2 surfacePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfacePoint=position.xy;');
    shader.fragmentShader='uniform float tide; varying vec2 surfacePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float waves=sin(surfacePoint.x*0.77+surfacePoint.y*0.34-tide*1.7)*cos(surfacePoint.y*.83-tide*.7);
      diffuseColor.rgb+=vec3(.16,.24,.24)*pow(max(0.0,waves),7.0);`);
  };
  const obj=mesh(scene,new T.PlaneGeometry(width,depth),mat,x,y,z);
  obj.rotation.x=-Math.PI/2;obj.castShadow=false;return time;
}
function column(scene,x,y,z,height,r=.48,tilt=0){
  const o=joint(scene,x,y,z);o.rotation.z=tilt;
  box(o,stoneDark,0,.11,0,r*2.7,.22,r*2.7);
  mesh(o,new T.CylinderGeometry(r*.82,r,height,10),stone,0,height*.5);
  mesh(o,new T.CylinderGeometry(r*1.12,r*.94,.2,10),carved,0,height-.08);
  for(let i=0;i<3;i++)mesh(o,new T.CylinderGeometry(r*(1.07-i*.04),r*(1.07-i*.04),.065,10),bronze,0,.28+i*.11);
  return o;
}
function arch(scene,x,y,z,width,height){
  column(scene,x-width/2,y,z,height*.72,.43);column(scene,x+width/2,y,z,height*.72,.43);
  for(let i=0;i<=10;i++){
    const a=i/10*Math.PI;
    box(scene,i===5?bronze:carved,x+Math.cos(a)*width/2,y+height*.7+Math.sin(a)*width/2,z,.65,.66,.8).rotation.z=a-Math.PI/2;
  }
}
function pad(scene,site){
  const g=joint(scene,site.x,site.y+.025,site.z);
  const foundation=mesh(g,new T.CylinderGeometry(1.86,1.9,.24,28),stoneDark,0,-.09);foundation.castShadow=false;
  const glow=material('#365858',{emissive:'#133e45',emissiveIntensity:.1});
  for(const r of [1.36,1.67]){
    const a=mesh(g,new T.TorusGeometry(r,.026,6,40),glow,0,.052);a.rotation.x=-Math.PI/2;
  }
  for(let i=0;i<12;i++){const a=i/12*6.283;box(g,glow,Math.sin(a)*1.52,.046,Math.cos(a)*1.52,.10,.032,.18).rotation.y=a;}
  return glow;
}

// Bake static meshes into material batches, retaining the editable world colliders.
export function batchScenery(scene,roots){
  scene.updateMatrixWorld(true);
  const batches=new Map();
  for(const root of roots)root.traverse(m=>{
    if(!m.isMesh||m.isInstancedMesh||m.material.transparent||Array.isArray(m.material)||m.geometry.hasAttribute('color'))return;
    const cell=m.matrixWorld.elements;
    const sector=Math.floor(cell[12]/64)+','+Math.floor(cell[14]/64)+','+Math.floor(cell[13]/18);
    const key=m.material.uuid+':'+m.castShadow+':'+m.receiveShadow+':'+sector;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(m);
  });
  const vector=new T.Vector3(), normal=new T.Vector3(), matrix=new T.Matrix3();
  for(const parts of batches.values()){
    if(parts.length<4)continue;
    const attribs={position:[],normal:[],uv:[]};
    for(const part of parts){
      const g=part.geometry,index=g.index;
      const position=g.getAttribute('position'),normals=g.getAttribute('normal'),uv=g.getAttribute('uv');
      matrix.getNormalMatrix(part.matrixWorld);
      for(let i=0,n=index?index.count:position.count;i<n;i++){
        const k=index?index.getX(i):i;
        vector.fromBufferAttribute(position,k).applyMatrix4(part.matrixWorld);
        attribs.position.push(vector.x,vector.y,vector.z);
        normal.fromBufferAttribute(normals,k).applyNormalMatrix(matrix);
        attribs.normal.push(normal.x,normal.y,normal.z);
        attribs.uv.push(uv?.getX(k)??0,uv?.getY(k)??0);
      }
      part.removeFromParent();
    }
    const geo=new T.BufferGeometry();
    for(const [key,values] of Object.entries(attribs))geo.setAttribute(key,new T.Float32BufferAttribute(values,key==='uv'?2:3));
    const output=mesh(scene,geo,parts[0].material);
    output.castShadow=parts[0].castShadow;output.receiveShadow=parts[0].receiveShadow;
  }
}

export function createWorld(scene){
  const trees=[],terrainSectors=[];
  const initialObjects=new Set(scene.children);
  const solids=[...platforms,island,stoneFragment,...skySatellites,...skyBridges], seeds=[];
  const soil=material('#ffffff',{vertexColors:true});
  soil.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 landPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlandPoint=position.xz;');
    shader.fragmentShader='varying vec2 landPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float blades=sin(landPoint.x*18.0+sin(landPoint.y*10.0))*sin(landPoint.y*16.0);
      float flecks=cos(landPoint.x*2.1+sin(landPoint.y*3.0))*sin(landPoint.y*2.3);
      float dune=sin(landPoint.x*.37+cos(landPoint.y*.41));
      float taper=1.0-smoothstep(0.2,2.8,abs(landPoint.x+7.0-sin((landPoint.y+44.0)*.107)*3.0));
      float trail=taper*smoothstep(-46.0,-42.0,landPoint.y)*(1.0-smoothstep(-3.0,3.0,landPoint.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,1.06,.81),trail*.74);
      float winterPath=(1.0-smoothstep(1.8,4.0,abs(landPoint.x+15.0+30.0*sin(landPoint.y*.017))));
      winterPath*=smoothstep(320.0,365.0,-landPoint.y)*(1.0-smoothstep(615.0,645.0,-landPoint.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.69,.79,.84),winterPath*.47);
      diffuseColor.rgb*=.96+flecks*.061+dune*.032+blades*.022;`);
  };
  for(let mz=-6;mz<=4;mz++)for(let mx=-4;mx<=4;mx++){
  if(Math.hypot(mx,mz)>6.1)continue;
  const land=new T.PlaneGeometry(242,242,48,48);
    land.rotateX(-Math.PI/2);land.translate(mx*242,0,mz*242);
  const at=land.attributes.position, colors=[];
  for(let i=0;i<at.count;i++){
    const x=at.getX(i),z=at.getZ(i),y=terrain(x,z),r=coast(x,z);
    at.setY(i,y);
    const color=new T.Color('#81a34e').lerp(new T.Color('#4e773d'),.29+.30*Math.sin(x*.067)*Math.cos(z*.068));
    const p={x,z};
    if(near(p,darkForest,darkForest.radius))color.lerp(new T.Color('#3d6044'),.73);
    else if(near(p,brightForest,brightForest.radius))color.lerp(new T.Color('#83a65b'),.53);
    if(y<1.2&&r>.8)color.lerp(new T.Color('#dfcf9c'),.94);
    if(lakeDistance(x,z)<1.11)color.lerp(new T.Color('#acac74'),.56);
    if(snowBlend(x,z)>0)color.lerp(new T.Color(y>27?'#deeff0':'#a2c4ca'),Math.min(1,snowBlend(x,z)*1.6));
    if(redland(x,z)>.08)color.lerp(new T.Color('#bd754c'),Math.min(1,redland(x,z)*2.5));
    color.multiplyScalar(.89+rand()*.19);colors.push(color.r,color.g,color.b);
  }
  land.setAttribute('color',new T.Float32BufferAttribute(colors,3));land.computeVertexNormals();
    const terrainMesh=mesh(scene,land,soil);terrainMesh.castShadow=false;
    terrainSectors.push({mesh:terrainMesh,x:mx*242,z:mz*242});
  }
  const waves=[water(scene,3000,3000,0,-.23,0,'#3e9baf'),water(scene,44,34,lake.x,lake.y,lake.z,'#498f9c')];
  for(const p of platforms)shelf(scene,p);
  shelf(scene,island,true);shelf(scene,stoneFragment);
  for(const [x,z,w,d,h] of [[-15,-3,3.8,3.2,2.30],[12,21,4.4,4.1,2.85],[-51,17,4.7,4.2,2.96]]){
    const c={id:'boulder'+solids.length,x,z,w,d,h,y:terrain(x,z)+h-.14,climb:true};
    solids.push(c);shelf(scene,c);
  }
  function trunk(x,y,z,size){
    tree(scene,x,y,z,size);
    trees.push({x,y,z,size});
    solids.push({id:'tree',x,z,y:y+3.2*size,h:3.2*size,r:.23*size});
  }
  function columnCollider(x,y,z,height,r){
    solids.push({id:'column',x,z,y:y+height,h:height,r});
  }
  for(const [x,z,s] of [[-34,-40,1.6],[-17,-44,1.3],[8,-28,1.4],[27,-18,.9],[53,19,1.3],[56,-7,1.4],[-38,15,1.1],[74,-21,1],[-12,-26,1.17],[2,-38,1.25],[-19,-51,1.0],[14,-35,1.3],[-29,65,1.1],[7,86,1.3],[-18,42,1.1],[-12,63,1.35],[15,39,1.3]]){
    const y=z>=32&&z<=70&&Math.abs(x)<20?skyY:terrain(x,z);
    trunk(x,y,z,s);
  }
  for(let i=0;i<50;i++){
    const x=(rand()-.5)*490,z=(rand()-.5)*490;
    if(coast(x,z)>.87||Math.hypot(x,z)<60||lakeDistance(x,z)<1.3)continue;
    trunk(x,terrain(x,z),z,.76+rand()*.65);
  }
  for(const site of skySatellites){
    shelf(scene,site,true);
    trunk(site.x+2,site.y,site.z-2,.82);
    rock(scene,site.x-2,site.y+.28,site.z+1,.72,.64,.85,moss);
  }
  for(const c of skyBridges){
    const mat=c.id==='wood-bridge'?wood:carved;
    for(let i=0;i<9;i++){
      const x=c.x-c.w/2+(i+.5)*c.w/9;
      box(scene,mat,x,c.y-c.h/2,c.z,c.w/9*.97,c.h,c.d);
    }
  }
  for(const [patch,count] of [[brightForest,47],[darkForest,65]]){
    for(let i=0;i<count;i++){
      const angle=i*2.39996,r=patch.radius*Math.sqrt((i+1)/count);
      const x=patch.x+Math.sin(angle)*r,z=patch.z+Math.cos(angle)*r;
      if(Math.abs(x-patch.x)<3.6||caveSites.some(c=>near(c,{x,z},9))||grounds.some(c=>near(c,{x,z},7)))continue;
      trunk(x,terrain(x,z),z,1.16+rand()*(patch===darkForest?1.6:1.08));
    }
  }
  function wall(x,y,z,w,h,d){
    const c={x,z,y:y+h,w,d,h,id:'wall'+solids.length};solids.push(c);
    box(scene,stone,x,y+h/2,z,w,h,d);
    for(let j=0;j<Math.floor(w/1.1);j++){
      const bx=x-w/2+(j+.5)*w/Math.floor(w/1.1);
      box(scene,j%2?carved:stoneDark,bx,y+h*.78,z,w/Math.floor(w/1.1)*.93,.22,d+.065);
    }
    return c;
  }
  for(const [x,z,h] of [[-26,-32,2.9],[-22,-34,1.6],[-18,-33,3.5],[-27,-24,2.4],[-13,-31,1.2]]){
    column(scene,x,terrain(x,z),z,h,.43,(rand()-.5)*.2);
    columnCollider(x,terrain(x,z),z,h,.49);
    const rubble=column(scene,x-1.2,terrain(x-1.2,z)+.35,z+.9,1.5,.28,Math.PI*.46);rubble.rotation.y=rand()*6;
  }
  arch(scene,-23,terrain(-23,-29),-29,2.25,2.8);
  for(const [x,z,w] of [[-23,-29,2.25],[0,44,3.3],[0,45.1,4.8],[-57,47,2.15],[76,-51,2.15],[-84,-63,2.15],[33,99,2.15]]){
    for(const side of [-1,1])columnCollider(x+side*w/2,z===44||z===45.1?skyY:terrain(x,z),z,2.6,.46);
  }
  arch(scene,0,skyY,44,3.3,3.4);
  for(const [x,z] of [[-57,47],[76,-51],[-84,-63],[33,99]]){
    const y=terrain(x,z);
    arch(scene,x,y,z,2.15,2.65);
    wall(x-4,y,z+.2,3.4,1.4,.68);
    const fallen=column(scene,x+3,y+.45,z+2,2.9,.36,Math.PI*.47);fallen.rotation.y=.34;
    rock(scene,x-1.7,y+.26,z+3,.59,.42,.4,moss);
  }
  wall(-19,skyY,38,6,1.75,.7);wall(-17,skyY,35,.8,2.4,5);
  for(let i=0;i<23;i++){
    const z=-44+i*2.05,x=-7+Math.sin(i*.22)*3;
    const slab=box(scene,i%3===0?stone:carved,x,terrain(x,z)+.018,z,1.4+rand()*.7,.09,.85+rand()*.5);
    slab.rotation.y=(rand()-.5)*.58;slab.castShadow=false;
  }
  for(let i=0;i<22;i++){
    const a=rand()*6.28,r=3+rand()*8,x=-21+Math.cos(a)*r,z=-28+Math.sin(a)*r;
    const y=terrain(x,z),rx=.2+rand()*.48,ry=.18+rand()*.28,rz=.25+rand()*.33;
    rock(scene,x,y+.12,z,rx,ry,rz,i%4===0?moss:stone);
    if(Math.max(rx,rz)>.54)solids.push({id:'rubble',x,z,y:y+.12+ry,h:ry+.12,r:Math.min(rx,rz)*.83});
  }

  // Two walkable rooms under a broken roof. Only the central gate links them.
  for(const x of [-8.5,8.5])wall(x,skyY,57,.80,4.8,22.4);
  wall(0,skyY,68,17.7,5,.85);
  for(const x of [-5.6,5.6]){
    wall(x,skyY,46,5.4,4.4,.85);
    wall(x,skyY,55,5.6,4.5,.95);
    column(scene,x,skyY,47,4,.57);
    column(scene,x,skyY,65,4,.57);
    columnCollider(x,skyY,47,4,.57);columnCollider(x,skyY,65,4,.57);
    wall(x,skyY+4.69,57,6.1,.52,23);
  }
  wall(0,skyY+3.5,46,6.2,1.2,.78);
  arch(scene,0,skyY,45.1,4.8,3.4);
  for(let z=47;z<68;z+=1.25)for(let x=-7.5;x<=7.5;x+=1.28){
    const tile=box(scene,Math.round((x+z)*5)%3===0?stone:carved,x,skyY+.012,z,1.19,.035,1.17);
    tile.castShadow=false;
  }
  const villageFire={x:village.x,z:village.z};
  villageFire.y=terrain(villageFire.x,villageFire.z);
  function house(x,z,damaged=false,tint=wood){
    const y=terrain(x,z),width=6,depth=5.4;
    const foundation={id:'home-floor',x,z,y:y+.19,w:width,d:depth,h:.32};
    solids.push(foundation);
    box(scene,stone,x,y+.03,z,width,.32,depth);
    wall(x,y+.15,z+2.6,width,damaged?1.25:3.1,.38);
    for(const side of [-1,1]){
      wall(x+side*2.85,y+.15,z,.36,damaged&&side>0?1.2:3.1,depth);
      wall(x+side*1.98,y+.15,z-2.6,2.05,damaged?1.5:3.1,.38);
      for(let i=0;i<3;i++)box(scene,tint,x+side*2.65,y+.36+i*.95,z-2.83,.17,.20,.16);
      if(!damaged||side===1){
        const roof=box(scene,tint,x+side*1.60,y+3.57,z,3.62,.23,6.10);
        roof.rotation.z=-side*.43;
        for(let i=0;i<7;i++){
          const trim=box(scene,wood,x+side*1.60,y+3.72,z-2.65+i*.87,3.62,.082,.083);
          trim.rotation.z=-side*.43;
        }
      }
    }
    box(scene,wood,x,y+2.78,z-2.61,1.91,.38,.47);
    box(scene,wood,x+1.5,y+.55,z+1.7,1.8,.68,.7);
    box(scene,carved,x-.92,y+.31,z+.85,.9,.18,1.5);
  }
  house(village.x-8,village.z-3,false,material('#784e39'));
  house(village.x+8,village.z-3,false,material('#61553e'));
  house(village.x-8,village.z+7,true);
  house(village.x+8,village.z+7,false,material('#8a6243'));
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      const x=village.x+side*14,z=village.z-8+i*2.1,y=terrain(x,z);
      box(scene,wood,x,y+.48,z,.16,1,.16);
      if(i<7){
        box(scene,wood,x,y+.34,z+1.05,.095,.105,2.1);
        box(scene,wood,x,y+.60,z+1.05,.095,.105,2.1);
        solids.push({id:'fence',x,z:z+1,y:y+.78,h:.83,w:.18,d:2.1});
      }
    }
  }
  for(const site of grounds){
    const y=terrain(site.x,site.z);
    const canvas=material('#b28663',{side:T.DoubleSide});
    for(let i=0;i<2;i++){
      const x=site.x+(i?3.3:-3.3),z=site.z+2;
      for(const side of [-1,1])box(scene,canvas,x+side*.74,y+.89,z,1.90,.09,2.45).rotation.z=side*-1.00;
      box(scene,wood,x,y+.81,z+.91,.095,1.66,.095);
      const woodCrate=box(scene,wood,x+1.65,y+.3,z,.75,.66,.73);
      solids.push({id:'camp-crate',x:woodCrate.position.x,z,y:y+.63,h:.66,w:.75,d:.73});
    }
    for(let i=0;i<7;i++){
      const a=i*6.283/7;
      rock(scene,site.x+Math.sin(a)*.55,y+.13,site.z+Math.cos(a)*.55,.19,.17,.18);
    }
    rock(scene,site.x,y+.38,site.z,.23,.42,.25,material('#ee892e',{emissive:'#a73d1c',emissiveIntensity:1.1}));
  }
  arch(scene,ruins.x,terrain(ruins.x,ruins.z),ruins.z,3.2,3.25);
  for(const site of caveSites){
    const y=terrain(site.x,site.z);
    for(const side of [-1,1]){
      const x=site.x+side*2.25,z=site.z+.24;
      rock(scene,x,y+1.16,z,1.58,2.2,1.65,stoneDark);
      solids.push({id:'cave-face',x,z,y:y+3.1,h:3.2,r:1.24});
    }
    rock(scene,site.x,y+3.13,site.z,3.25,1.22,2.08,stoneDark);
    solids.push({id:'cave-lintel',x:site.x,z:site.z,y:y+4.2,h:1.27,w:4.6,d:1.6});
  }
  batchScenery(scene,scene.children.filter(node=>!initialObjects.has(node)));
  function buildFire(site){
  const fire=joint(scene,site.x,site.y,site.z);
  for(let i=0;i<11;i++){
    const a=i*6.283/11;
    rock(fire,Math.sin(a)*.61,.11,Math.cos(a)*.61,.20,.15,.18,i%2?stoneDark:stone);
  }
  for(let i=0;i<4;i++)box(fire,bark,0,.13+i*.045,0,.13,.13,.98).rotation.y=i*1.63;
  solids.push({id:'fire',x:site.x,z:site.z,y:site.y+.42,h:.42,r:.68});
  const flames=Array.from({length:6},(_,i)=>rock(fire,0,.31,0,.08,.25,.08,
    material(i%2?'#ff9d38':'#ffe091',{emissive:i%2?'#f4500b':'#ff9a25',emissiveIntensity:1.1})));
  const smoke=Array.from({length:5},()=>rock(fire,0,.7,0,.13,.17,.13,material('#a0a5a7',{transparent:true,opacity:.14,depthWrite:false})));
  const sparks=Array.from({length:7},()=>rock(fire,0,.7,0,.023,.023,.023,material('#ffd275',{emissive:'#ff6b20',emissiveIntensity:2})));
  const glow=new T.PointLight('#ffad5d',16,9,2);glow.position.y=.66;fire.add(glow);
    return {glow,flames,smoke,sparks};
  }
  const fires=[buildFire(campfire),buildFire(villageFire)];
  const pressure=box(scene,bronze,plate.x,plate.y+.075,plate.z,2.28,.14,2.28);
  const floorGlyph=mesh(scene,new T.TorusGeometry(.77,.032,6,20),crystal,plate.x,plate.y+.153,plate.z);
  floorGlyph.rotation.x=-Math.PI/2;
  const gateSolid={x:0,z:55,y:skyY+3.4,h:3.4,w:5.6,d:.72,id:'gate'};solids.push(gateSolid);
  const gate=joint(scene,0,skyY,55);
  box(gate,stoneDark,0,1.7,0,5.6,3.4,.72);
  for(let i=0;i<5;i++)box(gate,carved,-2.1+i*1.05,1.68,.38,.075,3.12,.05);
  const crateSolid={x:0,z:48.5,y:skyY+1.08,h:1.08,w:1.44,d:1.44,id:'crate'};solids.push(crateSolid);
  const crate=joint(scene,crateSolid.x,skyY,crateSolid.z);
  box(crate,stone,0,.52,0,1.44,1.04,1.44);
  for(const y of [.16,.87])box(crate,carved,0,y,0,1.51,.11,1.51);
  for(const x of [-2,2])column(scene,x,skyY,67,1.58,.39);
  const lootRail=joint(scene,0,skyY,65.9);
  for(let i=-3;i<=3;i++)box(lootRail,bronze,i*.53,1.1,0,.12,2.2,.13);
  const lootSolid={x:0,z:65.9,y:skyY+2.3,h:2.3,w:4,d:.35,id:'loot'};solids.push(lootSolid);
  wall(-5.3,skyY,65.9,6.3,2.4,.55);wall(5.3,skyY,65.9,6.3,2.4,.55);
  const ring=mesh(scene,new T.CylinderGeometry(.75,.94,.56,8),stoneDark,reward.x,skyY+.27,reward.z);
  ring.rotation.y=.35;
  const glyphs=gates.map(p=>pad(scene,p));
  function item(id,kind,x,y,z,count=1){
    const g=joint(scene,x,y,z);
    if(slotOf(kind)){
      const o=gear(g,kind);o.scale.setScalar(.66);o.rotation.set(-Math.PI/2,0,.34);
      o.updateWorldMatrix(true,true);
      const bounds=new T.Box3().setFromObject(o);
      o.position.y+=y-bounds.min.y+.018;
    }else if(kind==='fragment'){
      const heart=new T.Shape();
      heart.moveTo(0,-.21);heart.bezierCurveTo(-.1,-.09,-.36,.085,-.24,.24);heart.bezierCurveTo(-.14,.36,-.02,.25,0,.18);
      heart.bezierCurveTo(.02,.25,.14,.36,.24,.24);heart.bezierCurveTo(.36,.085,.1,-.09,0,-.21);
      mesh(g,new T.ExtrudeGeometry(heart,{depth:.09,bevelThickness:.035,bevelSize:.032,bevelSegments:2}),rose);
    }else if(kind==='apple'){
      rock(g,0,0,0,.15,.15,.15,rose);box(g,bark,0,.15,0,.025,.11,.023);
    }else if(kind==='mushroom'){
      mesh(g,new T.CylinderGeometry(.04,.06,.19,7),carved,0,.086);
      rock(g,0,.185,0,.17,.076,.17,material('#b47858'));
    }else if(kind==='berries'){
      const berry=material('#7661a4');
      for(let i=0;i<4;i++)rock(g,Math.cos(i*2.4)*.077,.085+Math.sin(i)*.028,Math.sin(i*2.4)*.073,.061,.064,.062,berry);
    }else if(kind==='fish'){
      const scales=material('#6db0aa',{metalness:.34,roughness:.48});
      rock(g,0,.081,0,.22,.066,.083,scales);
      const tail=mesh(g,new T.ConeGeometry(.098,.18,3),scales,-.24,.083,0);tail.rotation.z=-Math.PI/2;
      rock(g,.139,.107,-.048,.021,.023,.025,stoneDark);
    }else if(kind==='horn'||kind==='fang'){
      const shape=new T.Shape();
      shape.moveTo(-.08,0);shape.quadraticCurveTo(.14,.15,.15,.33);
      shape.quadraticCurveTo(.30,.10,.08,-.06);shape.closePath();
      const trophy=mesh(g,new T.ExtrudeGeometry(shape,{depth:.065,bevelSize:.018,bevelThickness:.018,bevelSegments:1}),
        material(kind==='horn'?'#b79060':'#e2d2a9'),0,.045,0);
      trophy.rotation.x=-Math.PI/2;
    }else if(['rock','fireOre','iceOre','stormOre'].includes(kind)){
      const color={rock:'#75868b',fireOre:'#de6d3f',iceOre:'#76d5ed',stormOre:'#efc953'}[kind];
      const mineral=material(color,{flatShading:true,emissive:color,emissiveIntensity:kind==='rock'?0:.42});
      for(let i=0;i<3;i++)rock(g,(i-1)*.091,.09,Math.sin(i)*.082,.095,.105,.092,mineral);
    }else if(kind==='wood'){
      const twig=mesh(g,new T.CylinderGeometry(.023,.035,.55,7),bark,0,.045);twig.rotation.z=1.57;
      box(g,bark,.1,.055,.095,.024,.025,.22).rotation.y=.55;
    }else if(kind==='torch'){
      const torch=mesh(g,new T.CylinderGeometry(.044,.029,.52,7),wood,0,.066);torch.rotation.z=1.57;
      rock(g,-.21,.071,0,.10,.06,.067,bronze);
    }else if(kind==='rod'){
      const shaft=mesh(g,new T.CylinderGeometry(.015,.022,.77,7),wood,0,.028);
      shaft.rotation.x=Math.PI/2;
      rock(g,.035,.033,-.23,.041,.038,.047,bronze);
    }else if(kind==='arrows'){
      for(let i=0;i<4;i++)box(g,i%2?bronze:wood,(i-1.5)*.06,.029,0,.035,.035,.55).rotation.y=.12;
    }else if(kind==='glider'){
      const w=mesh(g,new T.ConeGeometry(.43,.7,3),material('#e7aa65'));w.rotation.z=Math.PI/2;
      box(g,wood,0,-.16,.03,.72,.055,.052);
    }
    if(kind==='fragment'||kind==='glider'){
      const halo=mesh(g,new T.TorusGeometry(.35,.015,5,16),kind==='fragment'?rose:crystal,0,-.2);
      halo.rotation.x=-Math.PI/2;
    }
    const data={id,kind,x,y,z,count,g};seeds.push(data);return data;
  }
  const grounded=(id,kind,x,z,count)=>item(id,kind,x,terrain(x,z)+(kind==='fragment'?.43:0),z,count);
  grounded('starter-sword','sword',-9,-36);
  grounded('starter-shield','shield',-26,-29);
  grounded('starter-bow','bow',-35,14);
  grounded('starter-arrows','arrows',-36,15,24);
  for(const [i,index] of [[0,1],[2,2],[3,3],[4,4],[5,6]]){
    const t=trees[index];
    const p=joint(scene,t.x+t.size*.70,t.y+t.size*2.19,t.z+t.size*.11);
    const stem=mesh(p,new T.CylinderGeometry(.012,.015,t.size*.47,6),bark,.11,t.size*.25,0);
    stem.rotation.z=-.40;
    item('apple-'+i,'apple',p.position.x,p.position.y,p.position.z,1);
  }
  for(const [i,x,z] of [[0,-32,-42],[3,52,17],[4,-27,34]])grounded('mushroom-'+i,'mushroom',x,z,1);
  item('fragment-ruin','fragment',stoneFragment.x,stoneFragment.y+.55,stoneFragment.z);
  grounded('fragment-bank','fragment',55,10);
  item('fragment-third','fragment',platforms[2].x,platforms[2].y+.49,platforms[2].z);
  item('fragment-lake','fragment',lake.x,lake.y+.34,lake.z);
  item('temple-glider','glider',reward.x,reward.y+.54,reward.z);

  // Instanced grass and flowers share a single animated material and draw call each.
  const wind={value:0};
  const grassMat=material('#fff',{side:T.DoubleSide,flatShading:true});
  grassMat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=wind;
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.x+=position.y*position.y*.5*sin(breeze*1.8+instanceMatrix[3].x*.43+instanceMatrix[3].z*.21);`);
  };
  const blade=new T.BufferGeometry();
  const blades=[];
  for(let i=0;i<5;i++){
    const a=i*2.399,cs=Math.cos(a),sn=Math.sin(a),h=.35+Math.sin(i*.95)*.12;
    const x=Math.cos(a)*.068,z=Math.sin(a)*.068,w=.03+i*.003;
    const pt=(side,y,bend)=>[x+cs*side-sn*bend,y,z+sn*side+cs*bend];
    const L=pt(-w,0,0),R=pt(w,0,0),ML=pt(-w*.67,h*.57,.025),MR=pt(w*.67,h*.57,.025),top=pt(0,h,.11);
    blades.push(...L,...R,...ML,...ML,...R,...MR,...ML,...MR,...top);
  }
  blade.setAttribute('position',new T.Float32BufferAttribute(blades,3));blade.computeVertexNormals();
  const grass=new T.InstancedMesh(blade,grassMat,7700), dummy=new T.Object3D();
  let n=0;
  for(let i=0;i<17000&&n<7700;i++){
    const spread=i<8500?105:245, x=(rand()-.5)*spread*2,z=(rand()-.5)*spread*2;
    if(coast(x,z)>.9||lakeDistance(x,z)<1.04||Math.abs(x+7-Math.sin((z+44)/2.05*.22)*3)<1.3&&z>-45&&z<2)continue;
    dummy.position.set(x,terrain(x,z)-.05,z);dummy.rotation.set(0,rand()*6.28,0);
    const k=.55+rand()*.83;dummy.scale.set(k,k,k);dummy.updateMatrix();
    grass.setMatrixAt(n,dummy.matrix);grass.setColorAt(n++,new T.Color().setHSL(.21+rand()*.07,.31+rand()*.18,.25+rand()*.19));
  }
  grass.count=n;grass.receiveShadow=true;scene.add(grass);
  const petals=new T.InstancedMesh(new T.IcosahedronGeometry(.095,0),material('#fff'),360);
  for(let i=0;i<360;i++){
    const x=(rand()-.5)*107,z=(rand()-.5)*104;
    dummy.position.set(x,lakeDistance(x,z)<1.02?-8:terrain(x,z)+.23,z);
    dummy.scale.set(1,.53,1);dummy.updateMatrix();petals.setMatrixAt(i,dummy.matrix);
    petals.setColorAt(i,new T.Color(['#e8d483','#ede9ce','#918cca'][i%3]));
  }
  scene.add(petals);
  const cloudMat=material('#ecf4f0',{roughness:1,transparent:true,opacity:.43,depthWrite:false});
  const clouds=joint(scene);
  for(const [x,y,z,scale] of [[-130,41,158,1.4],[108,50,151,1.1],[190,39,30,1.32],[-160,46,-85,1.25],[80,70,-58,.7]]){
    const cloud=joint(clouds,x,y,z);cloud.scale.setScalar(scale);
    for(let j=0;j<6;j++){
      const puff=mesh(cloud,leafGeometry,cloudMat,j*6-16,Math.sin(j*.91)*3,Math.cos(j)*3);
      puff.scale.set(7+rand()*4,2.9+Math.sin(j)*1.2,4.5+rand()*2);puff.castShadow=false;
    }
  }
  const birds=Array.from({length:7},(_,i)=>{
    const g=joint(scene),w=[];
    for(const side of [-1,1]){
      const wing=joint(g);box(wing,i%3?stoneDark:carved,side*.26,0,0,.52,.028,.16).rotation.y=side*.28;w.push(wing);
    }
    return {g,w};
  });
  return {solids,seeds,item,glyphs,villageFire,crate,crateSolid,gate,gateSolid,pressure,floorGlyph,lootRail,lootSolid,ring,
    setDetail(low){grass.count=low?Math.min(2150,n):n;},
    setRegion(x,z){
      for(const sector of terrainSectors)sector.mesh.visible=!below(x)&&Math.abs(sector.x-x)<505&&Math.abs(sector.z-z)<505;
      grass.visible=!below(x)&&z>-354&&z<319;petals.visible=grass.visible;
    },
    animate(t,daylight=1,weather="clear"){
      cloudMat.opacity=weather==='cloudy'?.74:.43;
      for(const {glow,flames,smoke,sparks} of fires){
      glow.intensity=(1-daylight*.78)*(13+Math.sin(t*17)*3+Math.sin(t*39)*1.4);
      flames.forEach((part,i)=>{
        part.position.set(Math.sin(t*9+i)*.17,.35+Math.sin(t*13+i)*.055,Math.cos(t*8+i)*.15);
        part.scale.y=.23+Math.sin(t*17+i)*.10;
        part.rotation.z=Math.sin(t*10+i)*.24;
      });
      smoke.forEach((part,i)=>{
        const k=(t*.55+i/5)%1;
        part.position.set(k*.96,.62+k*1.74,k*.36);part.scale.setScalar(.10+k*.24);
        part.material.opacity=(1-k)*.17;
      });
      sparks.forEach((part,i)=>{
        const k=(t*(1.1+i*.12)+i*.37)%1;
        part.position.set(Math.sin(i*4.8)*k*.55,.45+k*1.23,Math.cos(i*3.2)*k*.51);
      });
      }
      waves.forEach(w=>w.value=t);wind.value=t;leafBreeze.value=t;clouds.position.x=Math.sin(t*.015)*11;
      birds.forEach(({g,w},i)=>{
        const a=t*.25+i*.86;g.position.set(Math.sin(a)*(27+i*4)-15,9+i*.62+Math.sin(a*2)*1.7,Math.cos(a)*(30+i*4)-16);
        g.rotation.y=a+Math.PI/2;
        w.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*Math.sin(t*8+i)*.34);
      });
    }
  };
}
