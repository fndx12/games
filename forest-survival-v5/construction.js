import * as T from '../forest-survival/three.module.js';
import {inWater,highGround} from './forest.js?v=5';
import {camps} from './regions.js?v=5';
import {dayOf} from './family-life.js';

const costs={
  nest:{name:'猫窝',moss:3,twig:0},
  nursery:{name:'育幼室',moss:10,twig:10},
  food:{name:'猎物储藏处',moss:0,twig:3},
  medicine:{name:'草药储藏处',moss:3,twig:3}
};
const labels={moss:'苔藓',twig:'树枝'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function makeConstruction({scene,trees,legal,tell}){
  const $=id=>document.getElementById(id);
  const sources=[];
  const material={
    moss:new T.MeshStandardMaterial({color:'#74965a',roughness:1}),
    twig:new T.MeshStandardMaterial({color:'#694931',roughness:1})
  };
  const visuals=new T.Group();
  scene.add(visuals);
  const sourceGeometry={
    moss:new T.IcosahedronGeometry(.22,1),
    twig:new T.CylinderGeometry(.038,.025,.52,6)
  };
  function mesh(kind,parent){
    const item=new T.Mesh(sourceGeometry[kind],material[kind]);
    item.receiveShadow=true;
    item.castShadow=true;
    parent.add(item);
    return item;
  }
  const deposits=new T.Group();
  scene.add(deposits);
  function addSource(kind,x,z){
    if(!legal(x,z)||inWater(x,z))return;
    const id='source-'+sources.length;
    const model=mesh(kind,deposits);
    model.position.set(x,highGround(x,z)+.13,z);
    if(kind==='twig')model.rotation.set(1.5,0,sources.length*2.4);
    else model.scale.set(1.65,.49,1.2);
    sources.push({id,kind,x,z,model});
  }
  for(const tree of trees){
    if(tree.z>32)continue;
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4,rad=2.1+(i%3)*.55;
      addSource(i%2?'twig':'moss',tree.x+Math.cos(angle)*rad,tree.z+Math.sin(angle)*rad);
    }
  }
  for(const [x,z] of [[9,126],[-9,120],[12,138],[22,124]]){
    for(let i=0;i<8;i++)addSource('moss',x+Math.cos(i*2.4)*3,z+Math.sin(i*2.4)*3);
  }
  const fixedSourceCount=sources.length;
  let state,changed=false;
  const placed=new Map(), cargo=new Map();
  function dispose(model){
    if(model.userData.kind)model.material?.dispose();
    model.removeFromParent();
    model.traverse(child=>{if(child.geometry&&!Object.values(sourceGeometry).includes(child.geometry))child.geometry.dispose();});
  }
  const area=()=>state.mode==='clan'?state.clan.campId:state.home?'home':null;
  const anchor=()=>state.mode==='clan'?camps[state.clan.campId].nest:state.home;
  const list=()=>state.building.sites[area()]??[];
  const complete=b=>b.moss>=costs[b.kind].moss&&b.twig>=costs[b.kind].twig;
  const dry=point=>legal(point.x,point.z)&&!inWater(point.x,point.z);
  function place(kind,x,z,finished=false){
    const id='structure-'+(++state.building.serial);
    const b={id,kind,x,z,moss:finished?costs[kind].moss:0,twig:finished?costs[kind].twig:0};
    (state.building.sites[area()]??=[]).push(b);
    changed=true;
    return b;
  }
  function init(s){
    state=s;visuals.visible=true;
    state.building??={serial:0,sites:{},picked:{}};
    for(const item of sources.splice(fixedSourceCount))dispose(item.model);
    for(const item of state.building.loose??[])addLoose(item);
    for(const model of placed.values())dispose(model);
    for(const model of cargo.values())dispose(model);
    placed.clear();cargo.clear();
    if(s.mode==='clan'&&!s.building.initialNests){
      state.building.initialNests=true;
      const site=anchor();
      for(let i=0;i<4;i++){
        const angle=i*Math.PI/2;
        place('nest',site.x+Math.cos(angle)*1.55,site.z+Math.sin(angle)*1.55,true);
      }
    }
    changed=true;
  }
  const allowed=()=>state.mode!=='explore'&&Math.abs(state.heightLive-highGround(state.x,state.z))<.65;
  const safeHome=()=>allowed()&&dry(state)&&
    ![state.fox,...Object.values(state.predators??{}).map(entry=>entry.animal)].some(a=>a&&distance(state,a)<12);
  $('set-home').onclick=()=>{
    if(state.mode!=='survival'||!safeHome())return;
    if(state.home&&!window.confirm('放弃旧住所及其中的储藏物？'))return;
    state.home={x:state.x,z:state.z};
    delete state.building.sites.home;
    state.clan.pile=[];
    state.clan.herbs={silk:0,gold:0};
    changed=true;tell('已选定住所');
  };
  const methods=()=>(state.mode==='clan'?['nest','nursery']:['nest','food','medicine']);
  $('build-menu').onclick=()=>{
    if(!anchor()||distance(state,anchor())>7)return;
    const options=$('build-types');
    options.replaceChildren();
    for(const kind of methods()){
      if(['food','medicine'].includes(kind)&&list().some(b=>b.kind===kind))continue;
      const b=document.createElement('button');
      const {name,moss,twig}=costs[kind];
      b.textContent=(kind==='nursery'&&list().some(site=>site.kind===kind)?'扩建':'建设')+name+' · 苔藓 '+moss+' · 树枝 '+twig;
      b.onclick=()=>{
        const base=anchor(),original=kind==='nursery'&&list().find(site=>site.kind==='nursery');
        let point=original?{x:original.x+.55*list().filter(site=>site.kind==='nursery').length,z:original.z}:null;
        for(let i=0;!point&&i<28;i++){
          const r=2.8+Math.floor(i/8)*1.25,a=i*2.39996;
          const test={x:base.x+Math.sin(a)*r,z:base.z+Math.cos(a)*r};
          if(dry(test)&&list().every(site=>distance(site,test)>1.12))point=test;
        }
        if(!point||!dry(point)){tell('这里没有可用的施工位置');return;}
        place(kind,point.x,point.z);$('build-dialog').close();tell('已标记施工地点');
      };
      options.append(b);
    }
    $('build-dialog').showModal();
  };
  $('build-close').onclick=()=>$('build-dialog').close();
  const day=()=>dayOf(state);
  const available=(s,index)=>s.loose?state.building.loose.some(item=>item.id===s.id):
    state.building.picked[s.id]!==Math.floor(day()/3)&&(state.season!==3||index%4!==0);
  const free=actor=>!actor.carry&&!actor.herbCargo&&!actor.materialCargo;
  const nearest=(items,actor)=>items.reduce((best,v)=>!best||distance(v,actor)<distance(best,actor)?v:best,null);
  const sourceNear=actor=>nearest(sources.filter(available),actor);
  function pick(actor,source){
    if(!source||!free(actor)||distance(source,actor)>1.65)return;
    if(source.loose){
      state.building.loose=state.building.loose.filter(item=>item.id!==source.id);
      sources.splice(sources.indexOf(source),1);dispose(source.model);
    }else state.building.picked[source.id]=Math.floor(day()/3);
    actor.materialCargo=source.kind;
  }
  const needs=(site,kind)=>site[kind]<costs[site.kind][kind];
  const project=(actor,kind)=>nearest(list().filter(b=>!complete(b)&&(!kind||needs(b,kind))),actor);
  function deliver(actor,site){
    const kind=actor.materialCargo;
    if(!kind||!site||!needs(site,kind)||distance(actor,site)>1.65)return;
    site[kind]++;
    actor.materialCargo=null;
    changed=true;
    const cost=costs[site.kind];
    if(complete(site))tell(cost.name+' 已建成');
    else if(actor===state)tell(cost.name+' · 苔藓 '+site.moss+'/'+cost.moss+' · 树枝 '+site.twig+'/'+cost.twig);
  }
  $('pick-material').onclick=()=>{if(allowed())pick(state,sourceNear(state));};
  function addLoose(drop){
    const model=mesh(drop.kind,deposits);
    model.position.set(drop.x,highGround(drop.x,drop.z)+.12,drop.z);
    sources.push({...drop,model,loose:true});
  }
  $('deliver-material').onclick=()=>{
    if(!allowed()||!state.materialCargo)return;
    const site=project(state,state.materialCargo);
    if(site&&distance(state,site)<1.65)deliver(state,site);
    else{
      const drop={id:'loose-'+(++state.building.serial),kind:state.materialCargo,x:state.x,z:state.z};
      (state.building.loose??=[]).push(drop);
      addLoose(drop);state.materialCargo=null;
    }
  };
  function work(n,move,dt){
    const site=project(n,n.materialCargo);
    if(!site)return 0;
    if(n.materialCargo){
      if(distance(site,n)<=1.55){deliver(n,site);return 0;}
      return move(n,site,dt);
    }
    if(!free(n))return 0;
    const supply=nearest(sources.filter((s,i)=>available(s,i)&&needs(site,s.kind)),n);
    if(!supply)return 0;
    if(distance(n,supply)<=1.55){pick(n,supply);return 0;}
    return move(n,supply,dt);
  }
  function update(){
    deposits.visible=state.mode!=='explore';
    sources.forEach((item,i)=>{item.model.visible=available(item,i);});
    if(!changed)return;
    changed=false;
    for(const model of placed.values())dispose(model);
    placed.clear();
    for(const site of Object.values(state.building.sites).flat()){
      const model=new T.Group();
      model.position.set(site.x,highGround(site.x,site.z),site.z);
      visuals.add(model);placed.set(site.id,model);
      const done=complete(site);
      const size=site.kind==='nursery'?1.32:.76;
      const cost=costs[site.kind];
      const progress=(site.moss+site.twig)/(cost.moss+cost.twig);
      for(let i=0;i<Math.max(3,Math.ceil(progress*11));i++){
        const a=i*2.39996;
        const piece=mesh(site.kind==='food'||!done?'twig':'moss',model);
        piece.position.set(Math.cos(a)*size,.16+Math.max(0,i-6)*.05,Math.sin(a)*size*.72);
        piece.rotation.set(Math.PI*.48,a,0);
        piece.scale.setScalar(site.kind==='nursery'?2.3:1.4);
      }
    }
  }
  function showCargo(actor,model){
    const id=actor.id,key=actor.materialCargo;
    let piece=cargo.get(id);
    if(piece&&piece.userData.kind!==key){dispose(piece);cargo.delete(id);piece=null;}
    if(key&&!piece){
      piece=mesh(key,model.g);piece.geometry=piece.geometry.clone();piece.material=piece.material.clone();piece.position.set(0,.62,1.31);piece.rotation.z=Math.PI/2;
      piece.userData.kind=key;cargo.set(id,piece);
    }
  }
  function hud(){
    const actor=state,src=free(actor)?sourceNear(actor):null;
    const site=actor.materialCargo?project(actor,actor.materialCargo):null;
    $('set-home').hidden=actor.mode!=='survival'||!safeHome()||actor.home&&distance(actor,actor.home)<7;
    $('build-menu').hidden=!allowed()||!anchor()||distance(actor,anchor())>7;
    $('pick-material').hidden=!allowed()||!src||distance(src,actor)>1.65;
    if(src)$('pick-material').textContent='拾取'+labels[src.kind];
    $('deliver-material').hidden=!allowed()||!actor.materialCargo;
    $('deliver-material').textContent=site&&distance(actor,site)<1.65?'交付'+labels[actor.materialCargo]:'放下材料';
  }
  const storage=(kind,actor=state)=>list().find(b=>b.kind===kind&&complete(b)&&distance(b,actor)<2);
  const nestFor=index=>list().filter(b=>b.kind==='nest'&&complete(b))[index];
  const nearBed=()=>{
    const b=storage('nest');
    return Boolean(b&&!state.clan.members.some(cat=>cat.sleep>.7&&distance(cat,b)<.75));
  };
  const completedNurseries=()=>list().filter(b=>b.kind==='nursery'&&complete(b));
  const capacity=()=>completedNurseries().length*6;
  const nursery=slot=>completedNurseries()[Math.floor(slot/6)];
  return {init,update,hud,work,showCargo,storage,nearBed,nestFor,capacity,nursery,preview:visible=>{visuals.visible=deposits.visible=visible;}};
}
