import * as T from '../forest-survival/three.module.js';
import {loft} from './models.js?v=4';

import {radius,centerZ,islandRadius,lakeRadius,lakeFrozen,distanceFromCenter,regionAt,regionalHeight,waterDepth,sheltered,buildRegions,grassCover} from './regions.js?v=5';
export {radius,grassCover};
export const highGround=(x,z)=>regionalHeight(x,z)+Math.max(0,1-Math.hypot(x+29,z-9)/8)**2*2.7+Math.max(0,1-Math.hypot(x-21,z+21)/8)**2*2.4;
export const river=z=>5+Math.sin(z*.13)*3;
export const bridge={x:river(0),z:0,halfLength:2.7,halfWidth:1.23,height:.24};
export const inBridge=(x,z)=>Math.abs(x-bridge.x)<=bridge.halfLength&&Math.abs(z-bridge.z)<=bridge.halfWidth;
export const creek=(x,z)=>z>-38&&z<23&&Math.abs(x-river(z))<1.36&&
  (!lakeFrozen||distanceFromCenter(x,z)>=lakeRadius);
export const inWater=(x,z)=>creek(x,z)||waterDepth(x,z)>0;
export const waterFloor=(x,z)=>creek(x,z)?Math.min(-.22,highGround(x,z)):highGround(x,z);
export const blockWater=(x,z)=>!inBridge(x,z)&&(creek(x,z)||waterDepth(x,z)>.78);
export const bushes=[
  [-8,63,1.45],[6,57,1.5],[7,67,1.65],[-6,70,1.3],
  [-17,-9,1.5],[-14,-8,1.32],[-9,-12,1.55],[-5,-16,1.35],
  [-19,2,1.32],[-15,6,1.53],[-9,12,1.55],[-11,14,1.45],
  [-3,19,1.50],[11,-15,1.45],[16,-10,1.65],[17,8,1.6],[15,16,1.5]
,[-26,-15,1.7],[-30,-3,1.6],[-25,15,1.6],[-17,27,1.6],[-4,32,1.7],[12,30,1.6],
  [23,-22,1.6],[30,-17,1.7],[32,-6,1.6],[29,11,1.6],[27,19,1.5],[28,22,1.5],
  [26,27,1.6],[22,27,1.6],[19,25,1.5],[21,17,1.6],[24,17,1.4]
].map(([x,z,r])=>({x,z:waterDepth(x,z)?Math.min(z,17):z,r}));
export const bushAt=(x,z)=>[...bushes,...grassCover].find(b=>Math.hypot(x-b.x,z-b.z)<b.r*.91);
export const inside=(x,z)=>(x>-18&&x<-12&&z<-14&&z>-22)||sheltered(x,z);
export const den=(x,z)=>(z<-12.5&&z>-24&&x>-20.6&&x<-9.4)||sheltered(x,z);

const branchLayouts=[
  [[3.15,.36,3.65],[6.05,2.52,3.75],[8.85,4.92,3.30]],
  [[3.25,1.36,3.32],[6.0,2.35,3.52],[8.75,5.25,3.0]],
  [[3.15,3.2,3.5],[6.0,1.44,3.88],[8.8,5.8,3.4]]
];
export function setupBranches(trees){
  return trees.flatMap((tree,treeIndex)=>branchLayouts[treeIndex%branchLayouts.length].map(([height,angle,length])=>{
    const branch={id:treeIndex*3+tree.branches.length,tree:treeIndex,height,angle,length};
    tree.branches.push(branch);
    return branch;
  }));
}

export function branchPoint(trees,branch,t){
  const tree=trees[branch.tree];
  const distance=.84+t*branch.length, bend=.54*Math.sin(Math.PI*t)*t+.24*t*t;
  return {
    x:tree.x+Math.sin(branch.angle)*distance+Math.cos(branch.angle)*bend,
    z:tree.z+Math.cos(branch.angle)*distance-Math.sin(branch.angle)*bend,
    y:branch.height+.52*t+.15*Math.sin(Math.PI*t)
  };
}
export const branchRadius=t=>T.MathUtils.lerp(.52,.23,t);
export function branchSurface(trees,branches,x,z){
  let hit=null;
  for(const branch of branches){
    const tree=trees[branch.tree];
    const dx=x-tree.x,dz=z-tree.z;
    const t=T.MathUtils.clamp((dx*Math.sin(branch.angle)+dz*Math.cos(branch.angle)-.84)/branch.length,0,1);
    const p=branchPoint(trees,branch,t);
    const width=branchRadius(t);
    if(Math.hypot(x-p.x,z-p.z)<=width){
      if(!hit||hit.y<p.y)hit={...p,branch,t,radius:width};
    }
  }
  return hit;
}

function seeded(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

function texture(type){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  const random=seeded(type==='bark'?318:853);
  const image=ctx.createImageData(256,256);
  const grids=[4,8,16,32,64].map(size=>({size,values:Array.from({length:size*size},random)}));
  function noise(grid,x,y){
    const atX=x*grid.size/256,atY=y*grid.size/256;
    const left=Math.floor(atX),top=Math.floor(atY),fx=atX-left,fy=atY-top;
    const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const at=(gx,gy)=>grid.values[(gy%grid.size)*grid.size+gx%grid.size];
    return T.MathUtils.lerp(T.MathUtils.lerp(at(left,top),at(left+1,top),u),
      T.MathUtils.lerp(at(left,top+1),at(left+1,top+1),u),v);
  }
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const waves=Math.sin(x*.38+Math.sin(y*.031)*2.2)+.59*Math.cos(x*1.4+y*.045);
    const field=.70+grids.reduce((sum,grid,i)=>sum+(noise(grid,x,y)-.5)*.26/(i+1),0);
    const grain=type==='bark'?field*.78+.14+.082*waves:field;
    const value=Math.round(255*(grain+.14*random()));
    const i=(y*256+x)*4;
    image.data[i]=image.data[i+1]=image.data[i+2]=value;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  return tex;
}

function coloredFaces(){
  const positions=[],colors=[];
  const triangle=(a,b,c,color)=>{
    for(const p of [a,b,c]){
      positions.push(...p);
      colors.push(color.r,color.g,color.b);
    }
  };
  return {triangle,geometry(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    return geo;
  }};
}

function leafCluster(random,count,palette){
  const {triangle,geometry}=coloredFaces();
  const colors=palette.map(c=>new T.Color(c));
  for(let i=0;i<count;i++){
    const a=random()*Math.PI*2, h=random()*2-1, r=Math.cbrt(random());
    const spread=Math.sqrt(1-h*h)*r;
    const x=Math.cos(a)*spread, y=h*r, z=Math.sin(a)*spread;
    const length=.10+random()*.205, breadth=length*(.23+random()*.20);
    const flip=random()>.5?1:-1, tilt=random()-.42;
    const c=Math.cos(a),s=Math.sin(a);
    const root=[x,y,z],mid=[x+c*length*.48,y+tilt*length+.035,z+s*length*.48];
    const end=[x+c*length,y+tilt*length*2,z+s*length];
    const left=[mid[0]-s*breadth,mid[1]-.035,mid[2]+c*breadth];
    const right=[mid[0]+s*breadth,mid[1]-.035,mid[2]-c*breadth];
    const color=colors[Math.floor(random()*colors.length)];
    triangle(root,left,mid,color);triangle(mid,left,end,color);
    const shade=color.clone().multiplyScalar(flip===1?.73:.88);
    triangle(root,mid,right,shade);triangle(mid,end,right,shade);
  }
  return geometry();
}

export function buildForest(scene,trees,branches,obstacles){
  const random=seeded(158);
  function mesh(geo,mat,x=0,y=0,z=0){
    const object=new T.Mesh(geo,mat);
    object.position.set(x,y,z);
    object.receiveShadow=true;
    scene.add(object);
    return object;
  }
  const grain=texture('ground'), groundTexture=grain.clone();
  groundTexture.repeat.set(17,17);
  const ground=new T.PlaneGeometry(206,206,206,206);
  ground.rotateX(-Math.PI/2);
  ground.translate(0,0,centerZ);
  const vertices=ground.attributes.position, colors=[];
  const moss=new T.Color('#607345'), soil=new T.Color('#a28b67'), deep=new T.Color('#455e40');
  const biomeColors={forest:moss,mountain:new T.Color('#797b69'),
    grass:new T.Color('#89a85d'),marsh:new T.Color('#777653'),island:moss};
  const lakebed=new T.Color('#897e61');
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    const center=1-T.MathUtils.smoothstep(Math.hypot(x+3,z*.84),3,10);
    const bank=z<23?1-T.MathUtils.smoothstep(Math.abs(x-river(z)),1.2,2.8):0;
    const dz=z-centerZ,blend=T.MathUtils.smoothstep(Math.abs(x)-Math.abs(dz),-10,10);
    const base=biomeColors[dz<0?'forest':'marsh'].clone().lerp(biomeColors[x<0?'mountain':'grass'],blend);
    const color=base.lerp(deep,.14+.16*Math.sin(x*.42+z*.34))
      .lerp(soil,Math.max(center*.8,bank*.78)).multiplyScalar(.82+random()*.27);
    const r=distanceFromCenter(x,z);
    if(x<-71&&z>42&&z<84){
      const trail=Math.min(Math.abs(x+83.5),z>75?Math.abs(z-80):10);
      color.lerp(soil,(1-T.MathUtils.smoothstep(trail,.45,2.6))*.6);
    }
    if(waterDepth(x,z))color.lerp(lakebed,.62);
    if(r<islandRadius)color.lerp(moss,.75);
    const outerHill=T.MathUtils.smoothstep(r,radius,radius+10)*2;
    vertices.setY(i,waterFloor(x,z)+outerHill);
    colors.push(color.r,color.g,color.b);
  }
  ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  ground.computeVertexNormals();
  const winter={value:0};
  const terrain=new T.MeshStandardMaterial({map:groundTexture,vertexColors:true,roughness:1});
  terrain.onBeforeCompile=shader=>{
    shader.uniforms.winter=winter;
    shader.vertexShader='varying vec3 terrainPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterrainPoint=position;');
    shader.fragmentShader='uniform float winter; varying vec3 terrainPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float marsh=smoothstep(-6.0,6.0,terrainPoint.z-62.0-abs(terrainPoint.x));
      float patches=.5+.5*sin(terrainPoint.x*.49+cos(terrainPoint.z*.9))*sin(terrainPoint.z*.38);
      float coverage=mix(.93,.30*patches,marsh)*smoothstep(-.4,.05,terrainPoint.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.85,.90),winter*coverage*(.8+.2*patches));`);
  };
  mesh(ground,terrain,0,-.035,0);

  const waterGeometry=new T.PlaneGeometry(1,61,1,122);
  waterGeometry.rotateX(-Math.PI/2);
  const waterVertices=waterGeometry.attributes.position;
  for(let i=0;i<waterVertices.count;i++){
    const z=waterVertices.getZ(i)-7.5;
    waterVertices.setZ(i,z);
    waterVertices.setX(i,river(z)+waterVertices.getX(i)*2.72);
  }
  const waterMaterial=new T.MeshStandardMaterial({color:'#668c80',roughness:.26,metalness:.18});
  const waterTime={value:0};
  waterMaterial.onBeforeCompile=shader=>{
    shader.uniforms.waterTime=waterTime;
    shader.vertexShader='varying vec2 riverUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nriverUv=uv;');
    shader.fragmentShader='uniform float waterTime; varying vec2 riverUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      float warp=sin(riverUv.x*21.0+riverUv.y*37.0)*2.3;
      float ripple=sin(riverUv.y*380.0+warp-waterTime*1.7);
      float cross=sin(riverUv.y*715.0-riverUv.x*37.0+sin(riverUv.y*185.0)-waterTime*3.0);
      float foam=smoothstep(0.72,0.96,ripple*0.52+cross*0.48)*0.20;
      float bank=pow(abs(riverUv.x-0.5)*2.0,2.0);
      diffuseColor.rgb *= 0.96+0.05*ripple+foam+0.12*bank;`);
  };
  mesh(waterGeometry,waterMaterial,0,.016,0);
  const barkMap=texture('bark');
  const bark=new T.MeshStandardMaterial({color:'#70513b',map:barkMap,bumpMap:barkMap,bumpScale:.12,roughness:1,vertexColors:true,side:T.DoubleSide});
  const tintBark=(p,u,a)=>new T.Color().setScalar(.69+.21*Math.sin(a*6+u*4)**2+.13*Math.sin(u*23+a*2)**2);
  const woodPositions=[], woodNormals=[], woodColors=[], woodUV=[], woodIndices=[];
  function wood(sections){
    const geo=loft(sections,tintBark,16);
    const offset=woodPositions.length/3;
    const {position,normal,color}=geo.attributes;
    for(let i=0;i<position.count;i++){
      woodPositions.push(position.getX(i),position.getY(i),position.getZ(i));
      woodNormals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      woodColors.push(color.getX(i),color.getY(i),color.getZ(i));
      woodUV.push((i%17)/16,Math.floor(i/17)/12);
    }
    for(const index of geo.index.array)woodIndices.push(index+offset);
    geo.dispose();
  }
  const boards=Array.from({length:4},(_,i)=>new T.MeshStandardMaterial({
    color:['#806047','#977451','#a37d53','#74563e'][i],map:barkMap,bumpMap:barkMap,bumpScale:.065,roughness:1
  }));
  const boardWidth=bridge.halfWidth*2/7;
  for(let i=0;i<7;i++){
    const plank=mesh(new T.BoxGeometry(bridge.halfLength*2,.16,boardWidth+.006),boards[i%4],
      bridge.x,bridge.height-.08,bridge.z-bridge.halfWidth+(i+.5)*boardWidth);
    plank.castShadow=true;
  }
  for(const x of [bridge.x-1.65,bridge.x+1.65]){
    const support=mesh(new T.BoxGeometry(.26,.37,bridge.halfWidth*2+.22),boards[3],x,-.07,bridge.z);
    support.castShadow=true;
  }

  const rockMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,map:grain,flatShading:false});
  const rocks=Array.from({length:5},(_,variant)=>{
    const geo=new T.IcosahedronGeometry(1,3);
    const p=geo.attributes.position;
    const tints=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const strata=Math.sin(7*y+3*x+3*z+variant*.63), uneven=.95+.073*Math.sin(x*7+y*6+z*7+variant*1.7)+.061*strata;
      p.setXYZ(i,x*uneven,y*uneven,z*uneven);
      const c=new T.Color('#817f70').lerp(new T.Color('#5e6946'),T.MathUtils.smoothstep(y+.32*strata,.18,1)*.73);
      c.multiplyScalar(.8+strata*.12+.09*Math.cos(19*y-4*z));
      tints.push(c.r,c.g,c.b);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    geo.computeVertexNormals();
    const normal=geo.attributes.normal;
    const surface=new T.Vector3(),radial=new T.Vector3();
    for(let i=0;i<normal.count;i++){
      surface.fromBufferAttribute(normal,i).lerp(radial.fromBufferAttribute(p,i).normalize(),.76).normalize();
      normal.setXYZ(i,surface.x,surface.y,surface.z);
    }
    return geo;
  });
  const rockTransforms=rocks.map(()=>[[],[]]), rockTransform=new T.Object3D();
  function rock(x,z,r,y=r*.33,yScale=r*.78,solid=true){
    const index=Math.floor(random()*rocks.length);
    rockTransform.position.set(x,y,z);
    rockTransform.scale.set(r,yScale,r*(.82+random()*.26));
    rockTransform.rotation.y=random()*6.28;
    rockTransform.updateMatrix();
    rockTransforms[index][r>.6?1:0].push(rockTransform.matrix.clone());
    if(solid)obstacles.push({x,z,r});
  }
  const canopyGeo=leafCluster(random,545,['#466635','#55763c','#678744','#3d5d36','#829450']);
  const shadeGeo=leafCluster(random,235,['#354e37','#496144','#617452']);
  const edgeCanopyMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
  const leaves=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
  for(let i=0;i<57;i++){
    const x=-49+random()*98,z=-24+random()*50;
    if(regionAt(x,z)!=='forest'||inWater(x,z)||distanceFromCenter(x,z)>radius-1||den(x,z)||
       Math.hypot(x+3,z)<10||Math.hypot(x-23,z-22)<9||Math.abs(x-river(z))<2.5||
       Math.hypot(x-5,z)<5)continue;
    const h=6+random()*6,r=.22+random()*.25;
    obstacles.push({x,z,r});
    wood([[x,-.12,z,r*1.6,r*1.5],[x+.16,h*.45,z,r,r],[x-.29,h,z+.13,.07,.08]]);
    const canopy=mesh(shadeGeo,edgeCanopyMat,x,h-.25,z);
    canopy.scale.setScalar(2.9+random()*2.1);
    canopy.castShadow=i%2===0;
  }
  for(let i=0;i<28;i++){
    const a=i/28*Math.PI*2,x=Math.sin(a)*44,z=Math.cos(a)*44;
    if(z<25&&distanceFromCenter(x,z)<radius-2&&Math.abs(x-river(z))>3.4)rock(x,z,1.4+random()*1.2);
  }
  for(const [x,z,r] of [[-32,12,1.8],[-27,13,1.3],[-33,5,1.2],[23,-23,1.6],[19,-23,1.1]])
    rock(x,z,r,highGround(x,z)+r*.33);
  const foliage=[];
  trees.forEach((tree,index)=>{
    const {x,z}=tree;
    obstacles.push({x,z,r:.8});
    wood([[x,-.07,z,.77,.72],[x,.82,z,.66,.66],[x,3.7,z,.59,.56],
      [x,6.8,z,.49,.49],[x,9.9,z,.41,.39],[x,12,z,.35,.35]]);
    for(let i=0;i<6;i++){
      const angle=i/6*Math.PI*2+.3*index,dx=Math.sin(angle),dz=Math.cos(angle);
      wood([[x,.52,z,.23,.26],[x+dx*.65,.28,z+dz*.65,.19,.14],
        [x+dx*1.13,.1,z+dz*1.13,.11,.095],[x+dx*1.5,.005,z+dz*1.5,.018,.019]]);
    }
    for(const branch of tree.branches){
      const sections=[];
      for(let i=0;i<=5;i++){
        const t=i/5,p=branchPoint(trees,branch,t),r=branchRadius(t);
        sections.push([p.x,p.y-r,p.z,r,r]);
      }
      sections.unshift([x,branch.height-.42,z,.57,.53]);
      wood(sections);
      const tip=branchPoint(trees,branch,1);
      for(let i=0;i<2;i++){
        const sign=i*2-1, dx=Math.sin(branch.angle+sign*.7),dz=Math.cos(branch.angle+sign*.7);
        wood([[tip.x,tip.y-.15,tip.z,.148,.14],[tip.x+dx*.55,tip.y+.41,tip.z+dz*.55,.097,.09],
          [tip.x+dx*1.2,tip.y+.92,tip.z+dz*1.2,.015,.017]]);
      }
    }
    for(let i=0;i<8;i++){
      const a=i*2.39+index,dx=Math.sin(a),dz=Math.cos(a),dy=9.8+Math.sin(i*1.3)*1.5;
      if(i<5)wood([[x,dy-1.6,z,.27,.24],[x+dx*1.45,dy-.85,z+dz*1.45,.19,.18],
        [x+dx*2.85,dy+.75,z+dz*2.85,.025,.03]]);
      const leaf=mesh(canopyGeo,leaves.clone(),x+dx*2.8,dy+.55,z+dz*2.8);
      leaf.scale.set(2.85+i%2*.35,1.55+i%3*.25,2.45);
      leaf.castShadow=true;
      tree.leaves.push(leaf);
    }
    const top=mesh(canopyGeo,leaves.clone(),x,12.17,z);
    top.scale.set(2.45,1.30,2.55);top.castShadow=true;tree.leaves.push(top);
  });
  for(let z=-21;z<-13;z+=2.15){rock(-19,z,1.66,1.24,2.04);rock(-11,z,1.65,1.16,1.94);}
  for(let x=-19;x<=-11;x+=2)rock(x,-22,1.55,1.22,1.81);
  for(const [x,z,rx,sy] of [[-16.75,-18.7,2.8,.98],[-13.7,-18,3.4,1.3],[-15.2,-15.5,3.1,.91]]){
    rock(x,z,rx,3.8,sy,false);
  }
  const nest=mesh(leafCluster(random,250,['#75904c','#8e884e','#a49b63','#647940']),
    edgeCanopyMat,-15,.1,-19);
  nest.scale.set(1.55,.15,1.25);

  const shrubGeo=leafCluster(random,385,['#415e35','#55783d','#638746','#78934e','#8da558','#385e42']);
  for(const b of bushes){
    const mat=leaves.clone();
    const shrub=mesh(shrubGeo,mat,b.x,.93,b.z);
    shrub.scale.set(b.r,1.04,b.r*.95);
    shrub.castShadow=true;
    foliage.push(shrub);
    wood([[b.x,0,b.z,.072,.075],[b.x-.19,.74,b.z+.22,.04,.04],[b.x-.33,1.39,b.z+.37,.01,.01]]);
  }
  const grass=coloredFaces();
  const undergrowth=['#708647','#778c51','#4d703e','#405e36','#9a9b54'].map(c=>new T.Color(c));
  for(let i=0;i<10000;i++){
    const x=(random()-.5)*(i<4700?90:185),z=i<4700?(random()-.5)*66:centerZ+(random()-.5)*185;
    const riverDistance=Math.abs(x-river(z));
    if(distanceFromCenter(x,z)>radius||den(x,z)||inWater(x,z)||inBridge(x,z))continue;
    const clearing=Math.hypot(x+3,z*.83)<7;
    if(clearing&&random()<.84)continue;
    const h=(regionAt(x,z)==='grass'?.55:riverDistance<2.6?.7:.31)*(.5+random());
    for(let j=0;j<4;j++){
      const angle=random()*6.28,c=Math.cos(angle),s=Math.sin(angle);
      const px=x+(random()-.5)*.4,pz=z+(random()-.5)*.4;
      const width=.026+random()*.023,height=h*(.6+random()*.57);
      const groundY=highGround(px,pz);
      const root1=[px-s*width,groundY,pz+c*width],root2=[px+s*width,groundY,pz-c*width];
      const middle=[px+c*.068,groundY+height*.56,pz+s*.068],top=[px+c*.19,groundY+height,pz+s*.19];
      const color=undergrowth[Math.floor(random()*undergrowth.length)];
      grass.triangle(root1,root2,middle,color);
      grass.triangle(root1,middle,top,color.clone().multiplyScalar(1.18));
    }
  }
  const fernDark=new T.Color('#465f32'), fernLight=new T.Color('#70904a');
  for(let i=0;i<83;i++){
    const x=(random()-.5)*48,z=(random()-.5)*48;
    if(distanceFromCenter(x,z)>radius||Math.hypot(x+3,z*.83)<6.4||den(x,z)||inWater(x,z)||inBridge(x,z))continue;
    const size=.54+random()*.58;
    for(let frond=0;frond<6;frond++){
      const a=frond/6*Math.PI*2+random()*.5, c=Math.cos(a),s=Math.sin(a);
      const point=(u,side=0)=>[x+size*(c*u-s*side),size*(Math.sin(u*2.46)*.67+.035),z+size*(s*u+c*side)];
      for(let leaflet=1;leaflet<=5;leaflet++){
        const u=leaflet/6, breadth=.21*Math.sin(u*Math.PI),root=point(u);
        for(const side of [-1,1]){
          const middle=point(u+.10,breadth*side*.58),tip=point(u+.22,breadth*side);
          grass.triangle(root,point(u+.13,breadth*side*.33),middle,fernDark);
          grass.triangle(root,middle,tip,fernLight);
        }
      }
    }
  }
  mesh(grass.geometry(),leaves);
  for(let i=0;i<74;i++){
    const x=(random()-.5)*47,z=(random()-.5)*47;
    if(distanceFromCenter(x,z)>radius||den(x,z)||inWater(x,z)||inBridge(x,z))continue;
    rock(x,z,.11+random()*.23,-.005,.1+random()*.11,false);
  }
  rockTransforms.forEach((groups,index)=>groups.forEach((matrices,shadows)=>{
    if(!matrices.length)return;
    const instances=new T.InstancedMesh(rocks[index],rockMaterial,matrices.length);
    matrices.forEach((matrix,i)=>instances.setMatrixAt(i,matrix));
    instances.castShadow=Boolean(shadows);
    instances.receiveShadow=true;
    scene.add(instances);
  }));
  const woodGeometry=new T.BufferGeometry();
  woodGeometry.setAttribute('position',new T.Float32BufferAttribute(woodPositions,3));
  woodGeometry.setAttribute('normal',new T.Float32BufferAttribute(woodNormals,3));
  woodGeometry.setAttribute('color',new T.Float32BufferAttribute(woodColors,3));
  woodGeometry.setAttribute('uv',new T.Float32BufferAttribute(woodUV,2));
  woodGeometry.setIndex(woodIndices);
  mesh(woodGeometry,bark).castShadow=true;
  const {beams,waterfallLight,lake,ice}=buildRegions(scene,obstacles,waterTime);
  return {foliage,waterTime,beams,waterfallLight,lake,ice,winter};
}
