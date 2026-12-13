import * as T from '../forest-survival/three.module.js';

export const radius=24*Math.sqrt(15), centerZ=62, islandRadius=14;
export const lakeRadius=Math.sqrt(radius**2*.20+6.5**2);
export const distanceFromCenter=(x,z)=>Math.hypot(x,z-centerZ);
export const regionNames={forest:'森林',grass:'草原',marsh:'沼泽',mountain:'山地',island:'湖心岛'};
export function regionAt(x,z){
  if(distanceFromCenter(x,z)<islandRadius)return 'island';
  const dz=z-centerZ;
  if(Math.abs(x)<Math.abs(dz))return dz<0?'forest':'marsh';
  return x<0?'mountain':'grass';
}
export const camps={
  island:{x:0,z:62,nest:{x:0,z:65},pile:{x:3,z:67},entry:{x:0,z:72},herbs:{x:-4,z:67}},
  forest:{x:23,z:22,nest:{x:25,z:24},pile:{x:24,z:20},entry:{x:20,z:20},herbs:{x:26,z:21}},
  grass:{x:63,z:54,nest:{x:65,z:56},pile:{x:64,z:52},entry:{x:60,z:52},herbs:{x:66,z:52}},
  marsh:{x:9,z:126,nest:{x:11,z:128},pile:{x:10,z:124},entry:{x:6,z:124},herbs:{x:12,z:124}},
  mountain:{x:-69,z:62,nest:{x:-72,z:65},pile:{x:-70,z:60},entry:{x:-60,z:62},herbs:{x:-73,z:59}}
};
export const entryPoints={forest:{x:-15,z:-18.5},grass:{x:64,z:40},marsh:{x:5,z:115},mountain:{x:-58,z:62}};
export const grassCover=[
  [59,49,2.9],[67,48,2.5],[66,59,2.8],[61,58,2.5],[68,54,2.2],
  [6,128,2.1],[10,130,2.2],[13,126,2.3],[4,125,2.1],[8,121,2.05],
  [53,60,2.5],[73,65,2.6],[-17,111,2.5],[26,113,2.3]
].map(([x,z,r])=>({x,z,r}));
export const marshPools=[[-17,113,7,4],[24,115,7,5],[-11,138,8,5],[26,133,6,4],[-22,124,4,3]];
export const plunge={x:-57,z:55,rx:5.0,rz:5.9};
export const rockFace={x:-71.5,z:43.8,top:13.6,bottom:0};
export const mountainCave=(x,z)=>x>=-78&&x<=-62&&z>=56&&z<=70;
export const grassCave=(x,z)=>x>=62&&x<=71&&z>=33&&z<=38;
export const islandDen=(x,z)=>Math.abs(x)<2.5&&z>63&&z<67;
export const sheltered=(x,z)=>mountainCave(x,z)||grassCave(x,z)||islandDen(x,z);
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const ease=(low,high,n)=>{const t=clamp((n-low)/(high-low),0,1);return t*t*(3-2*t);};
const ellipse=(x,z,cx,cz,rx,rz)=>Math.hypot((x-cx)/rx,(z-cz)/rz);
export function waterDepth(x,z){
  const r=distanceFromCenter(x,z);
  if(r>islandRadius&&r<lakeRadius)return lakeFrozen?0:.22+5.2*ease(0,8,Math.min(r-islandRadius,lakeRadius-r));
  const p=ellipse(x,z,plunge.x,plunge.z,plunge.rx,plunge.rz);
  if(p<1)return .22+2.2*ease(0,.55,1-p);
  for(const [cx,cz,rx,rz] of marshPools){
    const d=ellipse(x,z,cx,cz,rx,rz);
    if(d<1)return .22+1.8*ease(.12,.92,1-d);
  }
  return 0;
}
export let lakeFrozen=false;
export function freezeLake(frozen){lakeFrozen=frozen;}
export const deepWater=(x,z)=>waterDepth(x,z)>.78;
export function regionalHeight(x,z){
  const depth=waterDepth(x,z);
  if(depth)return -depth;
  if(distanceFromCenter(x,z)<islandRadius)return 0;
  // Southern slope is the walking route; the north face is steep.
  const mountain=15*ease(-54,-74,x)*ease(83,49,z)*ease(34,43,z);
  const caveCut=1-ease(51,56,z)*(1-ease(70,73,z))*(1-ease(-62,-57,x))*ease(-83,-79,x);
  const passage=ease(-53,-60,x)*ease(-82,-77,x)*ease(57,60,z)*(1-ease(65,69,z));
  const path=mountain*Math.min(caveCut,1-passage);
  const grass=.9*ease(32,56,x)*Math.sin(z*.075+x*.05)**2;
  const depression=ease(60,63,x)*(1-ease(70,73,x))*ease(31,34,z)*(1-ease(38,42,z))*.95;
  return Math.max(0,path+grass*(regionAt(x,z)==='grass'?1:0))-depression;
}

export function buildRegions(scene,obstacles,waterTime){
  const water=new T.MeshStandardMaterial({color:'#428d94',roughness:.26,metalness:.12,
    transparent:true,opacity:.54,side:T.DoubleSide,depthWrite:false});
  water.onBeforeCompile=shader=>{
    shader.uniforms.worldTime=waterTime;
    shader.vertexShader='varying vec3 waterPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPoint=position;');
    shader.fragmentShader='uniform float worldTime; varying vec3 waterPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      float wave=sin(waterPoint.x*1.6+worldTime*2.1)*cos(waterPoint.y*1.4-worldTime*1.5);
      float shine=pow(max(0.0,wave),5.0);
      diffuseColor.rgb+=vec3(0.18,0.30,0.25)*shine;`);
  };
  function plane(geometry,mat,x,y,z){
    const mesh=new T.Mesh(geometry,mat);
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.receiveShadow=true;scene.add(mesh);
    return mesh;
  }
  const lakeGeometry=new T.RingGeometry(islandRadius,lakeRadius,144,5);
  const lake=plane(lakeGeometry,water,0,.03,centerZ);
  const iceMaterial=new T.MeshStandardMaterial({color:'#99c0d0',roughness:.38});
  iceMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 icePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nicePoint=position.xy;');
    shader.fragmentShader='varying vec2 icePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float bands=sin(icePoint.x*.39+cos(icePoint.y*.81)*2.4)*sin(.72*icePoint.y);
      diffuseColor.rgb*=.9+.16*bands;
      diffuseColor.rgb+=.13*pow(max(0.0,sin(icePoint.x*2.8+icePoint.y*1.2+bands*3.0)),26.0);`);
  };
  const ice=plane(lakeGeometry,iceMaterial,0,.034,centerZ);
  ice.visible=false;
  for(const [x,z,rx,rz] of [...marshPools,[plunge.x,plunge.z,plunge.rx,plunge.rz]]){
    const pool=plane(new T.CircleGeometry(1,46),water,x,.03,z);pool.scale.set(rx,rz,1);
  }
  const stone=new T.MeshStandardMaterial({color:'#626457',roughness:.92,flatShading:true});
  const stoneGeo=new T.IcosahedronGeometry(1,1);
  function boulder(x,y,z,rx,ry,rz,solid=0){
    const rock=new T.Mesh(stoneGeo,stone);
    rock.position.set(x,y,z);rock.scale.set(rx,ry,rz);rock.receiveShadow=true;rock.castShadow=true;scene.add(rock);
    if(solid)obstacles.push({x,z,r:solid});
  }
  for(const z of [54,72])for(let x=-77;x<=-62;x+=3)boulder(x,2.5,z,2.8,4.6,2.6,2.1);
  for(let z=55;z<=71;z+=3)boulder(-79,2.5,z,2.7,4.4,2.5,2.2);
  for(const x of [-76,-70,-64])for(const z of [58,66,70])boulder(x,6.6,z,5.5,2.25,5.2);
  for(const [x,z] of [[61,34],[71,34],[61,37],[71,37],[64,32],[68,32]])
    boulder(x,1.2,z,1.75,2.7,1.75,1.35);
  for(const x of [63,67,70])boulder(x,3.85,35,3.4,1.03,3.1);
  for(const [x,z,r] of [[-69,42,2],[-76,43,2],[-57,84,1.5],[-65,89,2.2],[57,35,1.5],[68,71,1.4],[75,57,1.9],[-20,140,1.1]])
    boulder(x,regionalHeight(x,z)+r*.36,z,r,r*1.1,r,r*.82);
  boulder(-65.2,9.8,56.1,4.4,3.1,3.2);
  boulder(-66.6,7.4,55.6,4.6,3.6,3.6);
  // The opening remains on the dry approach at z=62.
  boulder(-62,2.5,57.6,2.1,4.2,2.4,2.1);
  boulder(-62,2.5,66.4,2.4,4.2,2.4,2.1);
  boulder(-62,5.2,62,2.5,2.4,5.3);
  boulder(-3.3,1.1,64,1.3,1.8,2,1.2);
  boulder(3.3,1.1,64,1.3,1.8,2,1.2);
  boulder(0,3.05,64,4.2,1.25,3);
  const waterfallLight={value:1};
  const waterfallMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:waterTime,light:waterfallLight},
    vertexShader:'varying vec2 f; void main(){f=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec2 f; uniform float time; uniform float light;
      void main(){float t=sin(f.x*104.0+sin(f.y*53.0+time*7.0)*2.0);
      float streak=0.54+0.23*t+0.15*sin(f.y*87.0+time*11.0+f.x*19.0);
      gl_FragColor=vec4(mix(vec3(0.30,0.58,0.65),vec3(0.87,0.96,0.93),streak)*light,0.54+streak*0.43);
      #include <colorspace_fragment>
      }`
  });
  const waterfall=new T.Mesh(new T.PlaneGeometry(15,11.8,8,12),waterfallMaterial);
  waterfall.position.set(-61.5,5.9,63);waterfall.rotation.y=Math.PI/2;
  waterfall.renderOrder=3;scene.add(waterfall);

  const plantGeo=new T.ConeGeometry(.12,1,3);
  const plantMaterial=new T.MeshStandardMaterial({color:'#849e49',roughness:1});
  const reeds=new T.InstancedMesh(plantGeo,plantMaterial,2600);
  const plant=new T.Object3D();
  let n=0,seed=814;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<340;i++){
    let x,z,height;
    if(i<165){
      const [cx,cz,rx,rz]=marshPools[i%marshPools.length],a=random()*6.283;
      x=cx+Math.cos(a)*rx*(.85+random()*.28);z=cz+Math.sin(a)*rz*(.85+random()*.27);
      height=.75+random()*1.45;
    }else if(i<265){
      const a=random()*6.283,r=islandRadius+3+random()*(lakeRadius-islandRadius-4);
      x=Math.sin(a)*r;z=centerZ+Math.cos(a)*r;height=1+random()*2.6;
    }else{
      x=49+random()*25;z=45+random()*33;height=.7+random()*1.3;
    }
    for(let j=0;j<4;j++){
      const px=x+(random()-.5)*.9,pz=z+(random()-.5)*.9;
      plant.position.set(px,regionalHeight(px,pz)+height*.46,pz);
      plant.scale.set(.8+random(),height,.7+random());
      plant.rotation.set((random()-.5)*.47,random()*6.2,(random()-.5)*.40);
      plant.updateMatrix();reeds.setMatrixAt(n++,plant.matrix);
      reeds.setColorAt(n-1,new T.Color(i<165?'#89974a':i<265?'#467d52':'#a1ae55').multiplyScalar(.72+random()*.49));
    }
  }
  for(const patch of grassCover){
    for(let i=0;i<65;i++){
      const a=random()*6.28,r=patch.r*Math.sqrt(random());
      const x=patch.x+Math.sin(a)*r,z=patch.z+Math.cos(a)*r;
      const h=.81+random()*1.25;
      plant.position.set(x,regionalHeight(x,z)+h*.49,z);
      plant.scale.set(.79+random()*.46,h,.74+random()*.4);
      plant.rotation.set((random()-.5)*.35,random()*6.28,(random()-.5)*.41);
      plant.updateMatrix();reeds.setMatrixAt(n,plant.matrix);
      reeds.setColorAt(n++,new T.Color(regionAt(x,z)==='marsh'?'#9b9b58':'#9aad69').multiplyScalar(.72+random()*.46));
    }
  }
  reeds.count=n;scene.add(reeds);
  const beam=new T.MeshBasicMaterial({color:'#c0e6ba',transparent:true,opacity:.075,depthWrite:false,side:T.DoubleSide});
  const beams=new T.InstancedMesh(new T.ConeGeometry(.95,5,7,1,true),beam,22);
  for(let j=0;j<22;j++){
    const a=random()*6.28,r=12+random()*27;
    plant.position.set(Math.sin(a)*r,-2.5,centerZ+Math.cos(a)*r);
    plant.scale.set(1,1,1);plant.rotation.set(0,0,.21);
    plant.updateMatrix();beams.setMatrixAt(j,plant.matrix);
  }
  beams.visible=false;scene.add(beams);
  return {beams,waterfallLight,lake,ice};
}
