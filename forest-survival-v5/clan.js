import {maxHealth} from './territory-battle.js';
import {preyInSeason} from './seasons.js';
import {makeConstruction} from './construction.js';
import {dayOf,initCat,affection,socialize,eligiblePair,pair,startPregnancy,stageNames,bodySize,updateFamily} from './family-life.js';
import * as T from '../forest-survival/three.module.js';
import {makeCat,makeAnimal,poseCat,poseAnimal} from './models.js?v=5';
import {branchPoint,branchSurface,highGround,inBridge,inWater,blockWater,river} from './forest.js?v=5';
import {mouseCount,preyKind} from './wildlife.js?v=5';
import {camps,regionAt,regionNames,deepWater,centerZ,distanceFromCenter,radius,islandRadius,lakeRadius,lakeFrozen} from './regions.js?v=5';
import {allTalents,talents,gameClock} from './saves.js?v=5';

const tasks={build:'建设',hunt:'捕猎',patrol:'巡逻',guard:'守卫营地',rest:'休息'};
const coats=['white','black','tabby','bicolor'], eyes=['#72b8ec','#8dbf68','#dbac48'];
const pick=items=>items[Math.floor(Math.random()*items.length)];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const dayLength=600;
export function hurt(cat,amount){
  cat.hp=Math.max(0,cat.hp-amount);
  if(cat.hp<30)cat.bleeding=true;
}
export function mouthModel(scene,item){
  const model=makeAnimal(scene,item.kind,item.index);
  poseAnimal(model,item.kind,0,false);
  return model.g;
}
function remove(object){
  object.removeFromParent();
  object.traverse(child=>{
    child.geometry?.dispose();
    if(child.material&&!child.material.vertexColors)child.material.dispose();
  });
}

export function makeClan({scene,trees,branches,legal,wildlife,tell}) {
  const $=id=>document.getElementById(id);
  const construction=makeConstruction({scene,trees,legal,tell});
  const cats=new Map(), display=new Map(), routes=new Map();
  let state, playerModel;
  const campGroups={};
  let camp=camps.forest;
  const moss=new T.MeshStandardMaterial({color:'#687d46',roughness:1});
  const twig=new T.MeshStandardMaterial({color:'#6c5040',roughness:1});
  function prop(geometry,material,x,y,z,parent=scene){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  }
  for(const [id,site] of Object.entries(camps)){
    const group=new T.Group();campGroups[id]=group;scene.add(group);
    const bed=prop(new T.SphereGeometry(1,22,12),moss,site.nest.x,highGround(site.nest.x,site.nest.z)+.08,site.nest.z,group);
    bed.scale.set(id==='mountain'?3.65:4.0,.26,3.0);
    for(let i=0;i<18;i++){
      const a=i*2.399,r=2.5+(i%4)*.32,x=site.nest.x+Math.cos(a)*r,z=site.nest.z+Math.sin(a)*r*.63;
      const log=prop(new T.CylinderGeometry(.05,.10,1.4,6),twig,x,highGround(x,z)+.17,z,group);
      log.rotation.set(Math.PI/2,0,a);
    }
    const pile=prop(new T.SphereGeometry(1,20,12),twig,site.pile.x,highGround(site.pile.x,site.pile.z)+.015,site.pile.z,group);
    pile.scale.set(1.75,.15,1.2);
    const shelf=prop(new T.SphereGeometry(1,14,9),moss,site.herbs.x,highGround(site.herbs.x,site.herbs.z)+.17,site.herbs.z,group);
    shelf.scale.set(1.12,.21,.89);
    group.visible=id==='mountain';
  }
  const silk=new T.LineBasicMaterial({color:'#f1ebe0'});
  const gold=new T.MeshStandardMaterial({color:'#ffc144',roughness:.8});
  const stem=new T.MeshStandardMaterial({color:'#64853c'});
  const herbs=[
    ...trees.slice(0,-1).map((t,i)=>({kind:'silk',x:t.x+1.75,z:t.z+(i%2?.65:-.65)})),
    ...[-26,-23,-14,-5,5,15,18,20].map(z=>({kind:'gold',x:river(z)+(z%2?-2.4:2.4),z})),
    ...[[-64,60],[-74,60],[-62,44],[-75,76],[-66,88]].map(([x,z])=>({kind:'silk',x,z})),
    ...[[57,38],[73,60],[64,75],[-14,111],[22,111],[12,132],[-2,123]].map(([x,z])=>({kind:'gold',x,z}))
  ];
  herbs.forEach(h=>{
    const g=new T.Group();scene.add(g);
    g.position.set(h.x,highGround(h.x,h.z),h.z);
    h.model=g;
    if(h.kind==='silk'){
      const points=[];
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        points.push(0,.26,0,Math.cos(a)*.37,Math.sin(a)*.29+.26,0);
        for(const r of [.12,.24,.36])points.push(Math.cos(a)*r,Math.sin(a)*r*.78+.26,0,Math.cos(a+Math.PI/3)*r,Math.sin(a+Math.PI/3)*r*.78+.26,0);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      g.add(new T.LineSegments(geo,silk));
      g.rotation.y=Math.PI/5;
    }else{
      prop(new T.CylinderGeometry(.023,.038,.58,6),stem,0,.29,0,g);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        const petal=prop(new T.SphereGeometry(.12,7,5),gold,Math.cos(a)*.12,.58,Math.sin(a)*.12,g);
        petal.scale.y=.36;
      }
    }
  });

  const ground=(x,z)=>legal(x,z)&&!blockWater(x,z);
  const floor=(x,z)=>inBridge(x,z)?.24:inWater(x,z)?Math.max(-.62,highGround(x,z)):highGround(x,z);
  // A coarse grid plans around the river and solid obstacles; fine steps
  // retain the same collision test as the player.
  const size=196,pace=2,index=(x,z)=>(z+42)*size+x+96;
  const nodes=new Map();
  for(let z=-32;z<=156;z+=pace)for(let x=-94;x<=94;x+=pace)if(ground(x,z))nodes.set(index(x,z),{x,z});
  function nearest(point,clear=false){
    let best=null;
    for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
      const n=nodes.get(index(pace*(Math.round(point.x/pace)+dx),pace*(Math.round(point.z/pace)+dz)));
      if(n&&(!best||dist(n,point)<dist(best,point))&&(!clear||lineClear(point,n)))best=n;
    }
    return best;
  }
  const shore=(x,z)=>inWater(x,z)||inBridge(x,z);
  function lineClear(start,end){
    const steps=Math.max(1,Math.ceil(dist(start,end)/.45));
    let last=start;
    for(let i=1;i<=steps;i++){
      const t=i/steps,x=start.x+(end.x-start.x)*t,z=start.z+(end.z-start.z)*t;
      if(!ground(x,z)||!shore(x,z)&&!shore(last.x,last.z)&&
        Math.abs(floor(x,z)-floor(last.x,last.z))>dist(last,{x,z})*.86+.015)return false;
      last={x,z};
    }
    return true;
  }
  const links=new Map();
  for(const node of nodes.values()){
    const next=[];
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const neighbor=nodes.get(index(node.x+dx*pace,node.z+dz*pace));
      if(neighbor&&Math.abs(floor(node.x,node.z)-floor(neighbor.x,neighbor.z))<=1.6&&lineClear(node,neighbor))next.push(neighbor);
    }
    links.set(node,next);
  }
  function plan(start,end){
    const a=nearest(start,true)??nearest(start), b=nearest(end,true)??nearest(end);
    if(!a||!b)return [];
    const open=[a], scores=new Map([[a,0]]), came=new Map(), visited=new Set();
    while(open.length){
      open.sort((l,r)=>scores.get(r)+dist(r,b)-scores.get(l)-dist(l,b));
      const n=open.pop();
      if(n===b){
        const path=[];
        for(let p=b;p!==a;p=came.get(p))path.unshift(p);
        path.unshift(a);
        return path;
      }
      visited.add(n);
      for(const next of links.get(n)){
        if(visited.has(next))continue;
        const score=scores.get(n)+pace+Math.abs(floor(n.x,n.z)-floor(next.x,next.z))*.46;
        if(score>=(scores.get(next)??Infinity))continue;
        came.set(next,n);scores.set(next,score);
        if(!open.includes(next))open.push(next);
      }
    }
    return [];
  }
  const canSwim=n=>n.talent==='swim'||n.learnedSwim;
  function lakeRoute(n,target,dt,speed){
    const origin=distanceFromCenter(n.x,n.z), destination=distanceFromCenter(target.x,target.z);
    if(origin>lakeRadius+3&&destination>=islandRadius||origin>=lakeRadius+3&&destination>=lakeRadius)return null;
    if(origin>=lakeRadius&&destination>=lakeRadius)return null;
    if(origin<islandRadius&&destination<islandRadius||destination<islandRadius&&state.clan.loners.includes(n))return null;
    if(!canSwim(n)&&!lakeFrozen)return null;
    let goal=target;
    if(origin<lakeRadius&&destination>=lakeRadius){
      const angle=Math.atan2(target.x,target.z-centerZ);
      goal={x:Math.sin(angle)*(lakeRadius+2.4),z:centerZ+Math.cos(angle)*(lakeRadius+2.4)};
    }
    if(origin>lakeRadius+3&&destination<islandRadius){
      const angle=Math.atan2(n.x,n.z-centerZ);
      goal={x:Math.sin(angle)*(lakeRadius+1),z:centerZ+Math.cos(angle)*(lakeRadius+1)};
      if(dist(n,goal)>7)return null;
    }
    const angle=Math.atan2(goal.x-n.x,goal.z-n.z),d=Math.min(dist(n,goal),dt*speed);
    for(const off of [0,.75,-.75,1.2,-1.2]){
      const x=n.x+Math.sin(angle+off)*d,z=n.z+Math.cos(angle+off)*d;
      if(!legal(x,z)||distanceFromCenter(x,z)>lakeRadius&&blockWater(x,z))continue;
      Object.assign(n,{x,z,angle:angle+off,y:deepWater(x,z)?-.16:floor(x,z)});
      return d;
    }
    return null;
  }
  function move(n,target,dt,speed=2.25){
    let route=routes.get(n.id);
    if(n.dueDay!=null)speed*=.75;
    const swim=lakeRoute(n,target,dt,speed);
    if(swim!=null)return swim;
    if(distanceFromCenter(target.x,target.z)<islandRadius&&distanceFromCenter(n.x,n.z)>=lakeRadius+3&&(canSwim(n)||lakeFrozen)){
      const angle=Math.atan2(n.x,n.z-centerZ);
      const approach={x:Math.sin(angle)*(lakeRadius+1.5),z:centerZ+Math.cos(angle)*(lakeRadius+1.5)};
      target=nearest(approach)??approach;
    }
    const direct=dist(n,target)<4&&lineClear(n,target);
    if(!route||dist(route.target,target)>1.7||state.time>=route.retry&&
      (route.stalled>=5||!direct&&route.points.length===0)){
      route={target:{x:target.x,z:target.z},points:direct?[]:plan(n,target),retry:state.time+1.5,stalled:0};
      routes.set(n.id,route);
    }
    const path=direct?null:route?.points;
    while(path?.length&&dist(n,path[0])<.12)path.shift();
    if(path?.length>1){
      for(let i=Math.min(5,path.length-1);i>0;i--){
        if(dist(n,path[i])<9&&lineClear(n,path[i])){path.splice(0,i);break;}
      }
    }
    const point=path?.[0]??(ground(target.x,target.z)?target:nearest(target)??target);
    const range=dist(n,point);
    if(range<.04){if(route&&!direct)route.stalled+=dt;return 0;}
    const d=Math.min(range,speed*dt*(inWater(n.x,n.z)&&!inBridge(n.x,n.z)?.5:1)), angle=Math.atan2(point.x-n.x,point.z-n.z);
    for(const offset of [0,.65,-.65,1.1,-1.1]){
      const x=n.x+Math.sin(angle+offset)*d,z=n.z+Math.cos(angle+offset)*d;
      const crowd=!state.clan.relocation&&!inBridge(x,z)&&direct&&dist(n,target)>1.45&&all().some(other=>other!==n&&other.hp>0&&
        Math.hypot(other.x-x,other.z-z)<.46&&Math.hypot(other.x-x,other.z-z)<dist(other,n));
      const exiting=canSwim(n)&&deepWater(n.x,n.z)&&legal(x,z)&&inWater(x,z);
      const steppingOffIsland=awaitingIslandIce(n,state.clan.relocation)&&
        distanceFromCenter(n.x,n.z)<=islandRadius&&distanceFromCenter(x,z)>islandRadius;
      if(!steppingOffIsland&&(ground(x,z)||exiting)&&!(distanceFromCenter(x,z)<islandRadius&&state.clan.loners.includes(n))&&!crowd&&(shore(x,z)||shore(n.x,n.z)||
        Math.abs(floor(x,z)-floor(n.x,n.z))<=.045+d*.8)){
        if(route)route.stalled=dist({x,z},point)<range-d*.35?0:route.stalled+dt;
        Object.assign(n,{x,z,angle:angle+offset,y:exiting&&deepWater(x,z)?-.16:floor(x,z)});
        return d;
      }
    }
    if(route)route.stalled+=dt;
    return 0;
  }
  function init(s,model){
    state=s;playerModel=model;
    state.id='player';initCat(state,dayOf(state));
    for(const model of cats.values()){model.remedy?.removeFromParent();model.herbCargo?.removeFromParent();remove(model.g);}
    for(const g of display.values())remove(g);
    cats.clear();display.clear();routes.clear();
    state.clan??={name:'',members:[],loners:[],pile:[],herbs:{silk:0,gold:0},day:-1,gathered:{}};
    state.clan.campId??='forest';
    for(const cat of state.clan.loners){
      if(distanceFromCenter(cat.x,cat.z)<islandRadius)Object.assign(cat,camps.forest.entry,{y:0,branch:null});
    }
    state.personalHerbs??={silk:0,gold:0};
    camp=camps[state.clan.campId];
    construction.init(state);
    for(const n of all()){
      n.talent??=pick(allTalents);
      initCat(n,dayOf(state));
      if(!ground(n.x,n.z)&&n.branch==null&&!(legal(n.x,n.z)&&inWater(n.x,n.z)&&
        (canSwim(n)||awaitingIslandIce(n,state.clan.relocation)))){
        const point=nearest(n)??camp.entry;
        Object.assign(n,{...point,y:floor(point.x,point.z)});
      }
    }
    for(const id of Object.keys(campGroups))campGroups[id].visible=true;
  }
  const hasClan=()=>state?.mode==='clan'&&Boolean(state?.clan.members.length);
  const at=(point,r=2)=>dist(state,point)<r;
  const nearNest=()=>Object.values(camps).some(site=>at(site.nest,4))||state.home&&at(state.home,3);
  const all=()=>[...state.clan.members,...state.clan.loners];
  const closestCat=group=>group.filter(n=>at(n,2)&&Math.abs((state.heightLive??0)-(n.y??0))<1.2)
    .sort((a,b)=>dist(state,a)-dist(state,b))[0];
  const herbName=kind=>kind==='silk'?'蛛丝':'金盏花';
  const today=()=>Math.floor(state.time/dayLength);
  const canTreat=(n,kind)=>kind==='silk'?n.bleeding:n.hp<maxHealth(n);
  function treat(n,kind,revive=false){
    if(!state.clan.herbs[kind]||!canTreat(n,kind))return false;
    state.clan.herbs[kind]--;
    if(kind==='silk')n.bleeding=false;
    else if(n.hp>0||revive)n.hp=Math.min(maxHealth(n),n.hp===0?50:n.hp+30);
    return true;
  }
  function seedLoners(){
    const day=today();
    if(state.clan.day===day||state.mode==='explore')return;
    state.clan.day=day;
    state.clan.loners=state.clan.loners.filter(n=>n.territoryFlee||n.territorySurvivor||n.stage==='kit'||n.parents||n.affection?.player);
    const count=1+Math.floor(Math.random()*2);
    for(let i=0;i<count;i++){
      const sites=[...nodes.values()].filter(n=>dist(n,state)>6&&distanceFromCenter(n.x,n.z)>=lakeRadius);
      const regional=sites.filter(n=>dist(n,state)<(state.mode==='clan'?30:14)&&
        (state.mode!=='clan'||regionAt(n.x,n.z)!==state.clan.campId));
      const point=pick(regional.length?regional:sites)??camps.forest.entry;
      state.clan.loners.push({...point,id:`loner-${day}-${i}`,
        name:pick(['溪','霜','松','柳','石','苔','夜','雪'])+pick(['影','叶','尾','爪','羽','步']),
        coat:pick(coats),eyes:pick(eyes),knowledge:Math.random()<.3,talent:pick(allTalents),hp:100,hunger:100,angle:0});
    }
    if(state.mode==='clan'&&Math.random()<.18&&!state.clan.loners.some(n=>n.stage==='kit')){
      const point=pick([...nodes.values()].filter(p=>dist(p,state)<24&&dist(p,state)>8&&distanceFromCenter(p.x,p.z)>=lakeRadius));
      if(point)state.clan.loners.push({...point,id:'found-kit-'+day,stage:'kit',stageDay:day,name:'小叶',stem:'叶',
        coat:pick(coats),eyes:pick(eyes),talent:pick(allTalents),hp:100,hunger:100,angle:0});
    }
  }
  function take(drop){
    if(state.carry||state.herbCargo||state.materialCargo||!drop)return false;
    state.drops=state.drops.filter(p=>p.id!==drop.id);
    state.carry=drop;
    return true;
  }
  function unload(owner){
    state.clan.pile.push({...owner.carry,storedAt:state.time});
    owner.carry=null;
  }
  function letGo(){
    const item=state.carry;
    if(!item||!inWater(state.x,state.z)&&state.heightLive>floor(state.x,state.z)+.6)return;
    const now=gameClock(state), y=inWater(state.x,state.z)?-.08:floor(state.x,state.z);
    state.drops.push({...item,x:state.x,z:state.z,y,floor:y,caughtAt:now,expiresAt:now+(item.remaining??300000)});
    state.carry=null;
  }
  function offer(){
    const n=closestCat(state.clan.loners);
    if(!state.carry||!n||n.stage==='kit'||state.mode==='explore')return;
    if(state.mode==='survival'){
      state.carry=null;
      initCat(n,today());
      tell(n.name+' 的好感度 '+socialize(state,n,10)+' / 100');
      return;
    }
    if(state.clan.members.length>=19)return;
    const first=!hasClan();
    state.carry=null;
    state.clan.loners=state.clan.loners.filter(item=>item!==n);
    n.role=n.knowledge&&state.clan.members.filter(n=>n.role==='healer').length<2?'healer':'warrior';
    n.task='rest';
    state.clan.members.push(n);
    tell(n.name+' 加入了族群');
    if(first)openPanel();
  }
  function harvest(index,collector){
    if(index<0||state.clan.gathered[index]===today())return;
    state.clan.gathered[index]=today();
    const kind=herbs[index].kind;
    if(collector)collector.herbCargo={kind,count:1};
    else if(state.mode==='survival')state.personalHerbs[kind]++;
    else state.clan.herbs[kind]++;
  }
  const plantAvailable=h=>h.kind!=='gold'||state.season!==3;
  function nearestHerb(){
    return herbs.findIndex((h,i)=>plantAvailable(h)&&state.clan.gathered[i]!==today()&&at(h,1.65)&&state.heightLive<floor(h.x,h.z)+.85);
  }
  function sync(key,item,parent,pos,rotation){
    if(!item)return;
    let object=display.get(key);
    if(!object){
      object=mouthModel(scene,item);display.set(key,object);parent.add(object);
    }
    object.position.set(...pos);object.rotation.set(...rotation);
  }
  function showItems(){
    const active=new Set();
    for(const [owner,model] of [[state,playerModel],...all().map(n=>[n,cats.get(n.id)])]){
      if(!owner.carry||!model)continue;
      const key='mouth-'+(owner.id??'player')+'-'+owner.carry.id;
      active.add(key);
      sync(key,owner.carry,model.head,[.07,-.35,.65],[0,Math.PI/2,1.22]);
      display.get(key).scale.setScalar(.74);
    }
    function stock(items,id){
      const site=camps[id];
      items.forEach((item,i)=>{
        const key='pile-'+item.id;
        active.add(key);
        const a=i*2.399,r=Math.min(1.35,.32*Math.sqrt(i));
        sync(key,item,campGroups[id],[site.pile.x+Math.cos(a)*r,floor(site.pile.x,site.pile.z)+.23+
          Math.floor(i/20)*.15,site.pile.z+Math.sin(a)*r*.8],[0,a,1.5]);
      });
    }
    stock(state.clan.pile,state.clan.campId);
    const relocation=state.clan.relocation;
    if(relocation)stock(relocation.pile,relocation.to);
    for(const n of [state,...state.clan.members]){
      const model=n===state?playerModel:cats.get(n.id);
      if(!model)continue;
      if(n.herbCargo&&!model.herbCargo){
        model.herbCargo=herbs.find(h=>h.kind===n.herbCargo.kind).model.clone();
        model.herbCargo.visible=true;model.herbCargo.scale.setScalar(.35);
        model.herbCargo.position.set(0,-.22,.62);model.head.add(model.herbCargo);
      }else if(!n.herbCargo&&model.herbCargo){
        model.herbCargo.removeFromParent();model.herbCargo=null;
      }
    }
    for(const [key,object] of display)if(!active.has(key)){remove(object);display.delete(key);}
  }
  function hunt(n,dt,now){
    if(n.leap){
      const leap=n.leap;
      const target=state.prey[leap.index];
      n.leap.time+=dt;
      if(!leap.hit){
        n.angle=Math.atan2(target.x-n.x,target.z-n.z);
        if(n.branch==null&&preyKind(leap.index)!=='fish')move(n,target,dt,n.talent==='run'?6.2:3.7);
        else{
          const d=Math.min(.75,dist(n,target));
          n.x+=Math.sin(n.angle)*d*dt*2;
          n.z+=Math.cos(n.angle)*d*dt*2;
        }
        if(leap.time>=.29){
          leap.hit=true;
          const caught=wildlife.catchPrey(state,{...n,height:n.y??0,ground:floor(n.x,n.z),stealth:true},now,leap.index,preyKind(leap.index)==='fish');
          if(caught){n.fetchDrop=caught.id;n.hunts=(n.hunts??0)+1;}
        }
      }
      if(leap.time>=.64)n.leap=null;
      return 0;
    }
    if(n.huntIndex==null||!preyInSeason(n.huntIndex,state.season)||state.prey[n.huntIndex]?.readyAt||state.prey[n.huntIndex]?.flight){
      const preferred={tree:'bird',run:'rabbit',swim:'fish'};
      const foreign=({p})=>Number(regionAt(p.x,p.z)!==state.clan.campId);
      const score=({p,i})=>dist(n,p)-(preyKind(i)===preferred[n.talent]?14:0);
      const choices=state.prey.map((p,i)=>({p,i})).filter(({p,i})=>preyInSeason(i,state.season)&&!p.readyAt&&!p.flight&&
        (lakeFrozen||canSwim(n)||((state.clan.campId==='island')===(regionAt(p.x,p.z)==='island')))&&
        (preyKind(i)!=='bird'||n.talent==='tree'||branches[p.branch].height<4.3))
        .sort((a,b)=>foreign(a)-foreign(b)||score(a)-score(b));
      n.huntIndex=choices[0]?.i;
    }
    const p=state.prey[n.huntIndex];
    const high=n.branch!=null&&n.y>floor(n.x,n.z)+.55;
    if(!p||high&&n.branch!==p.branch){
      if(high){
        const b=branches[n.branch], tree=trees[b.tree], root=branchPoint(trees,b,0);
        const near=dist(n,root)<.25;
        const d=Math.min(dist(n,root),dt*1.2);
        if(!near){n.angle=Math.atan2(root.x-n.x,root.z-n.z);n.x+=Math.sin(n.angle)*d;n.z+=Math.cos(n.angle)*d;}
        else{n.climbing=true;n.y=Math.max(0,n.y-3*dt);}
        if(n.y<=.05){n.y=0;n.branch=null;n.climbing=false;n.x=tree.x+Math.sin(b.angle)*1.32;n.z=tree.z+Math.cos(b.angle)*1.32;}
        return d+dt;
      }
      return 0;
    }
    const b=branches[p.branch];
    if(b&&n.branch!==p.branch){
      const tree=trees[b.tree];
      const foot={x:tree.x+Math.sin(b.angle)*1.29,z:tree.z+Math.cos(b.angle)*1.29};
      if(dist(n,foot)>.23)return move(n,foot,dt);
      n.branch=b.id;n.climbing=true;n.angle=b.angle+Math.PI;
      n.y=Math.min(b.height,n.y+3*dt);
    }
    if(b&&n.climbing){
      const root=branchPoint(trees,b,.12);
      n.y=Math.min(root.y,n.y+3*dt);
      if(n.y>=root.y){Object.assign(n,root);n.climbing=false;n.angle=b.angle;}
      return dt*3;
    }
    const target={...n,height:n.y??0,ground:floor(n.x,n.z),stealth:true};
    const fishing=preyKind(n.huntIndex)==='fish';
    const hit=wildlife.targetPrey(state,target,fishing,n.huntIndex);
    if(hit?.index===n.huntIndex){n.leap={time:0,index:hit.index};return 0;}
    if(b){
      const d=Math.min(dist(n,p),1.2*dt);
      n.angle=Math.atan2(p.x-n.x,p.z-n.z);
      const ratio=d/Math.max(.001,dist(n,p));
      n.x+=(p.x-n.x)*ratio;n.z+=(p.z-n.z)*ratio;n.y+=(p.y-n.y)*ratio;
      return d;
    }
    if(fishing&&n.talent==='swim'&&dist(n,p)<4&&legal(p.x,p.z)){
      const d=Math.min(2.6*dt,dist(n,p));
      n.angle=Math.atan2(p.x-n.x,p.z-n.z);n.x+=Math.sin(n.angle)*d;n.z+=Math.cos(n.angle)*d;
      n.y=inWater(n.x,n.z)?-.16:floor(n.x,n.z);
      return d;
    }
    return move(n,p,dt,preyKind(n.huntIndex)==='rabbit'&&n.talent==='run'?6.25:dist(n,p)<4?1.2:2.25);
  }

  function beginRelocation(to){
    const group=state.clan;
    if(!hasClan()||to===group.campId||!Object.hasOwn(camps,to)||group.relocation||group.ceremony)return;
    if(to==='island'&&!state.talents.includes('swim')){tell('湖心岛需要族长拥有游泳天赋');return;}
    if([to,group.campId].includes('island')&&!lakeFrozen&&group.members.some(cat=>!canSwim(cat))){
      tell('有成员还不会游泳，需等湖面结冰后搬迁');return;
    }
    group.relocation={from:group.campId,to,pile:[],herbs:{silk:0,gold:0},order:'flee',leaderArrived:false};
    routes.clear();
    $('clan-dialog').close();
    tell('带领族群前往'+regionNames[to]+'营地，队伍将搬运旧营地物资');
  }
  function delivered(n,r){
    if(n.herbCargo){
      r.herbs[n.herbCargo.kind]+=n.herbCargo.count;
      n.herbCargo=null;
    }
    if(n.carry){
      r.pile.push({...n.carry,storedAt:n.carry.storedAt??state.time});n.carry=null;
    }
  }
  function pickStock(n){
    const group=state.clan;
    if(n.carry||n.herbCargo)return false;
    const kind=['silk','gold'].find(k=>group.herbs[k]>0);
    if(kind&&(n.role==='healer'||!group.pile.length)){
      const count=Math.min(3,group.herbs[kind]);
      n.herbCargo={kind,count};group.herbs[kind]-=count;return true;
    }
    n.carry=group.pile.shift()??null;
    return Boolean(n.carry);
  }
  function awaitingIslandIce(n,relocation){
    return relocation&&!lakeFrozen&&!canSwim(n)&&[relocation.from,relocation.to].includes('island');
  }

  function retreatFromMelt(n,dt){
    const radius=distanceFromCenter(n.x,n.z);
    if(!n.thawShore){
      if(radius<islandRadius||radius>lakeRadius)return 0;
      const shore=radius<(islandRadius+lakeRadius)/2?islandRadius-.85:lakeRadius+.85;
      const angle=Math.atan2(n.x,n.z-centerZ);
      n.thawShore={x:Math.sin(angle)*shore,z:centerZ+Math.cos(angle)*shore};
    }
    if(dist(n,n.thawShore)<.15){delete n.thawShore;return 0;}
    return steerMelt(n,n.thawShore,dt);
  }
  function steerMelt(n,point,dt){
    const angle=Math.atan2(point.x-n.x,point.z-n.z);
    const d=Math.min(dist(n,point),2.2*dt);
    for(const offset of [0,.5,-.5,1,-1]){
      const x=n.x+Math.sin(angle+offset)*d,z=n.z+Math.cos(angle+offset)*d;
      if(!legal(x,z))continue;
      Object.assign(n,{x,z,y:inWater(x,z)?-.16:floor(x,z),angle:angle+offset});
      return d;
    }
    return 0;
  }
  function transport(n,r,dt){
    const group=state.clan,source=camps[r.from],destination=camps[r.to];
    if(awaitingIslandIce(n,r)){
      const radius=distanceFromCenter(n.x,n.z);
      const awaitingCrossing=r.to==='island'?radius>=islandRadius:radius<=lakeRadius;
      if(n.thawShore||awaitingCrossing||n.carry==null&&n.herbCargo==null&&(group.pile.length||group.herbs.silk||group.herbs.gold))return retreatFromMelt(n,dt);
    }
    if(lakeFrozen)delete n.thawShore;
    if(n.herbCargo||n.carry){
      if(r.leaderArrived||dist(state,destination)<12){
        const point=n.herbCargo?destination.herbs:destination.pile;
        const moved=move(n,point,dt,3.2);
        if(dist(n,point)<1.55)delivered(n,r);
        return moved;
      }
      return dist(n,state)>2.2?move(n,state,dt,4.0):0;
    }
    if(group.pile.length||group.herbs.silk||group.herbs.gold){
      const useHerbs=(group.herbs.silk||group.herbs.gold)&&(n.role==='healer'||!group.pile.length);
      const point=useHerbs?source.herbs:source.pile;
      const moved=move(n,point,dt,4);
      if(dist(n,point)<1.6)pickStock(n);
      return moved;
    }
    const fallen=group.members.find(cat=>cat.hp===0&&dist(cat,destination)>5&&
      !group.members.some(other=>other!==n&&other.dragging===cat.id)&&r.playerDrag!==cat.id);
    if(fallen){
      n.dragging=fallen.id;
      const touching=dist(n,fallen)<1.4;
      if(!touching)return move(n,fallen,dt,3.2);
      const target=r.leaderArrived?destination.nest:state;
      const walked=dist(n,target)>2?move(n,target,dt,2.8):0;
      const dx=n.x-fallen.x,dz=n.z-fallen.z,d=Math.hypot(dx,dz);
      if(d>.72&&ground(n.x,n.z)){
        const t=Math.min(1,(d-.72)/d),x=fallen.x+dx*t,z=fallen.z+dz*t;
        if(ground(x,z)||canSwim(fallen)&&distanceFromCenter(x,z)<lakeRadius)Object.assign(fallen,{x,z,y:floor(x,z),branch:null,climbing:false});
      }
      return walked;
    }
    n.dragging=null;
    if(r.leaderArrived){
      const a=group.members.indexOf(n)*2.399;
      const point={x:destination.nest.x+Math.cos(a)*2.2,z:destination.nest.z+Math.sin(a)*2.2};
      return dist(n,point)>1.1?move(n,point,dt,3.7):0;
    }
    return dist(n,state)>2.6?move(n,state,dt,4):0;
  }
  function relocationFrame(r,dt){
    const group=state.clan,destination=camps[r.to];
    if(at(destination,4)&&!inWater(state.x,state.z))r.leaderArrived=true;
    r.pile=r.pile.filter(item=>state.time<item.storedAt+dayLength*(state.mode==='survival'?5:2));
    const dragged=group.members.find(n=>n.id===r.playerDrag&&n.hp<=0);
    if(dragged&&dist(dragged,state)<3&&ground(state.x,state.z)&&state.heightLive<floor(state.x,state.z)+.8)
      move(dragged,state,dt,7.5);
    if(!r.leaderArrived||group.pile.length||group.herbs.silk||group.herbs.gold||state.herbCargo||
       group.members.some(n=>n.carry||n.herbCargo||dist(n,destination.nest)>6))return;
    group.campId=r.to;group.pile=r.pile;group.herbs=r.herbs;group.relocation=null;
    camp=destination;routes.clear();
    for(const member of group.members)member.huntIndex=null;
    tell('族群已搬到'+regionNames[group.campId]+'营地');
  }

  const nearbyFamily=()=>closestCat(all().filter(n=>n.hp>0));
  let socialAnimation=()=>{};
  const household=()=>state.clan.members.find(n=>n.role==='partner');
  const homePoint=()=>state.home??camps.forest.nest;
  function interactSocial(){
    const n=nearbyFamily();
    if(!n)return;
    initCat(n,today());
    if(state.mode==='clan'&&n.stage==='kit'&&state.clan.loners.includes(n)){
      if(state.clan.members.length>=19){tell('族群已达招募上限');return;}
      state.clan.loners=state.clan.loners.filter(cat=>cat!==n);
      n.role='juvenile';n.task='rest';state.clan.members.push(n);
      tell('收养了'+n.name);return;
    }
    if(state.mode==='survival'&&!n.role&&!household()&&eligiblePair(state,n)){
      n.role='partner';n.follow=true;n.joinedDay=today();n.task='hunt';
      state.clan.loners=state.clan.loners.filter(cat=>cat!==n);
      state.clan.members.push(n);
      tell(n.name+' 成为了长期伙伴');
      return;
    }
    if(state.mate===n.id&&startPregnancy(state,n,today())){
      tell('开始孕育幼猫');
      return;
    }
    if(state.mode==='clan'&&eligiblePair(state,n)&&state.clan.members.includes(n)){
      pair(state,n);tell('你和'+n.name+' 成为了伴侣');
      return;
    }
    if(n.socialUntil>state.time)return;
    const gesture=Math.random()<.5?'groom':'nuzzle';
    n.socialUntil=state.time+1.5;n.gesture=gesture;
    n.angle=Math.atan2(state.x-n.x,state.z-n.z);
    socialAnimation(gesture,1.5);
    tell(n.name+' 的好感度 '+socialize(state,n,5)+' / 100');
  }
  function tickFamily(){
    if(state.mode==='explore')return;
    const group=state.clan,day=today(),partner=household();
    if(partner&&day>=partner.joinedDay+5&&pair(state,partner))tell(partner.name+' 成为了伴侣');
    if(group.familyDay!==day){
      group.familyDay=day;
      updateFamily(state,state.mode==='survival'?homePoint():camp.nest,tell);
    }
    if((group.nextSocial??0)>state.time)return;
    group.nextSocial=state.time+8;
    const adults=group.members.filter(n=>n.stage==='adult'&&n.hp>0&&n.branch==null&&!n.carry);
    for(const a of adults){
      const b=adults.find(n=>n!==a&&dist(a,n)<2.4&&n.socialUntil<=state.time);
      if(!b)continue;
      socialize(a,b,5);
      a.gesture=b.gesture=Math.random()<.5?'groom':'nuzzle';
      a.socialUntil=b.socialUntil=state.time+1.5;
      a.angle=Math.atan2(b.x-a.x,b.z-a.z);b.angle=a.angle+Math.PI;
      pair(a,b);
      if(Math.random()<.25)startPregnancy(a,b,day);
      break;
    }
  }
  $('socialize').onclick=interactSocial;
  $('partner-follow').onclick=()=>{
    const n=household();if(!n)return;
    n.follow=!n.follow;tell(n.follow?'伙伴开始跟随':'伙伴开始自由活动');
  };

  function advance(dt){
    for(const n of all()){
      n.hunger=Math.max(0,n.hunger-dt/12);
      if(n.hunger===0&&n.hp>0)hurt(n,dt/12);
      if(n.bleeding)n.hp=Math.max(0,n.hp-dt/12);
    }
  }

  function practiceSwimming(cat,dt){
    const angle=state.clan.members.indexOf(cat)*.64;
    const shore={x:Math.sin(angle)*(islandRadius-1),z:centerZ+Math.cos(angle)*(islandRadius-1)};
    if(lakeFrozen){
      if(dist(cat,shore)>1)return move(cat,shore,dt);
      cat.shorePreparation=(cat.shorePreparation??0)+1;
      cat.practiceDay=null;
      return 0;
    }
    if(!cat.practicePhase&&dist(cat,shore)>1)return move(cat,shore,dt);
    cat.practicePhase??='out';
    const radius=cat.practicePhase==='out'?islandRadius+2.4:islandRadius-.6;
    const target={x:Math.sin(angle)*radius,z:centerZ+Math.cos(angle)*radius};
    const d=dist(cat,target);
    if(d>.25){
      const step=Math.min(d,dt*1.45),x=cat.x+(target.x-cat.x)*step/d,z=cat.z+(target.z-cat.z)*step/d;
      if(legal(x,z))Object.assign(cat,{x,z,angle:Math.atan2(target.x-cat.x,target.z-cat.z),y:inWater(x,z)?-.16:floor(x,z)});
      return step;
    }
    if(cat.practicePhase==='out'){cat.practicePhase='back';return 0;}
    cat.practiceDay=null;cat.practicePhase=null;
    cat.swimLessons=(cat.swimLessons??0)+1;
    if(cat.swimLessons>=3){cat.learnedSwim=true;tell(cat.name+' 学会了游泳');}
    return 0;
  }

  function update(dt,now,time,playerHeight){
    state.heightLive=playerHeight;
    seedLoners();
    const group=state.clan;
    camp=camps[group.campId];
    tickFamily();
    if(group.campId==='island'&&group.swimLessonDay!==today()&&state.time%dayLength<420){
      group.swimLessonDay=today();
      for(const cat of group.members.filter(cat=>!canSwim(cat)&&cat.hp>0))cat.practiceDay=today();
    }
    const relocation=group.relocation;
    group.pile=group.pile.filter(item=>state.time<item.storedAt+dayLength*(state.mode==='survival'?5:2));
    const night=state.time%dayLength>=420;
    const active=new Set();
    for(const n of all()){
      active.add(n.id);
      const range=dist(n,state);
      // Keep survival and feeding on game time, throttle expensive movement and posing at distance.
      n.pendingAI=(n.pendingAI??0)+dt;
      if(range>37&&n.pendingAI<.15&&cats.has(n.id))continue;
      updateCat(n,n.pendingAI,range);
      n.pendingAI=0;
    }
    function updateCat(n,dt,range){
      if(!cats.has(n.id))cats.set(n.id,makeCat(scene,n.coat,n.eyes,false,n.inheritedCoat));
      const model=cats.get(n.id);
      model.g.visible=range<73;
      let walked=0, action='',progress=0;
      initCat(n,today());
      n.socialUntil??=0;
      model.g.scale.setScalar(bodySize[n.stage]??1);
      n.cool=Math.max(0,(n.cool??0)-dt);
      const f=[state.fox,...Object.values(state.predators??{}).map(slot=>slot.animal)].find(a=>a&&(relocation||n.role==='partner'?dist(a,n)<13:dist(a,camp)<12));
      const members=group.members.includes(n);
      const foxNear=(n.role==='warrior'&&n.stage!=='elder'||n.role==='partner'&&n.hp>=45)&&f&&(relocation?relocation.order==='fight'&&dist(n,f)<11:
        n.role==='partner'?dist(f,n)<8:dist(f,camp)<12&&dist(n,camp)<18);
      if(n.hp<=0){action='sleep';progress=1;}
      else if(n.role==='partner'&&f&&n.hp<45){walked=move(n,homePoint(),dt,4);}
      else if(group.ceremony&&members&&!relocation&&n.branch==null){
        const slot=group.members.indexOf(n),angle=slot*2.39996;
        const radius=n.id===group.ceremony.id?1.1:Math.min(4,2+slot*.09);
        const target={x:camp.nest.x+Math.cos(angle)*radius,z:camp.nest.z+Math.sin(angle)*radius};
        if(dist(n,target)>.8&&ground(target.x,target.z))walked=move(n,target,dt);
        n.angle=Math.atan2(camp.nest.x-n.x,camp.nest.z-n.z);
      }
      else if(n.socialUntil>state.time){action=n.gesture;progress=1-(n.socialUntil-state.time)/1.5;}
      else if(group.campId==='island'&&!relocation&&!canSwim(n)&&n.practiceDay===today()&&state.time%dayLength<420){
        walked=practiceSwimming(n,dt);
      }
      else if(n.territoryFlee){
        if(!n.exitPoint||state.time>=(n.exitReview??0)&&(routes.get(n.id)?.stalled>=5||dist(n,n.exitPoint)<.8)){
          n.exitAttempts=(n.exitAttempts??-1)+1;
          n.exitReview=state.time+12;
          const angle=Math.atan2(n.x,n.z-centerZ)+[0,.55,-.55,1.1,-1.1,1.65,-1.65,Math.PI][n.exitAttempts%8];
          const edge={x:Math.sin(angle)*(radius-1.8),z:centerZ+Math.cos(angle)*(radius-1.8)};
          n.exitPoint=nearest(edge)??edge;
        }
        const goal=n.exitPoint;
        walked=move(n,goal,dt,4.4);
        if(distanceFromCenter(n.x,n.z)>radius-4||dist(n,goal)<.8&&distanceFromCenter(goal.x,goal.z)>radius-5){
          group.loners=group.loners.filter(cat=>cat!==n);
        }
      }
      else if(!relocation&&members&&['kit','apprentice','elder'].includes(n.stage)){
        const bed=state.mode==='survival'?homePoint():camp.nest;
        const slot=group.members.filter(cat=>cat.stage==='kit').indexOf(n);
        const home=n.stage==='kit'&&slot<construction.capacity()?construction.nursery(slot)??bed:bed;
        const mentor=n.stage==='apprentice'&&!night&&group.members.find(cat=>cat.id===n.mentor&&cat.hp>0);
        const i=group.members.indexOf(n),a=i*2.39996;
        const rest={x:home.x+Math.cos(a)*1.05,z:home.z+Math.sin(a)*1.05};
        const point=mentor??(ground(rest.x,rest.z)?rest:home);
        if(dist(n,point)>1.4)walked=move(n,point,dt,1.7);
        else if(night||n.stage==='elder')action='sleep';
        else if(n.stage==='apprentice'&&state.mode==='survival')walked=hunt(n,dt,now);
        else if(Math.sin(time*1.5+n.x)>.8){action='pounce';progress=(time*1.5)%1;}
        if(n.hunger<75&&dist(n,home)<4&&group.pile.length){
          group.pile.shift();n.hunger=Math.min(100,n.hunger+30);n.eat=1;
        }
      }else if(!relocation&&n.role==='partner'&&n.follow&&!n.carry&&!n.leap&&dist(n,state)>4){
        walked=move(n,state,dt,3.4);
      }else if(n.role==='partner'&&!relocation&&n.branch==null&&(n.bleeding||n.hp<70)&&!n.carry){
        const kind=n.bleeding?'silk':'gold';
        if(group.herbs[kind]){treat(n,kind);action='treat';n.treatKind=kind;progress=.75;}
        else{
          const plants=herbs.filter((h,i)=>h.kind===kind&&plantAvailable(h)&&group.gathered[i]!==today());
          const plant=plants.sort((a,b)=>dist(a,n)-dist(b,n))[0];
          if(plant){
            walked=move(n,plant,dt);
            if(dist(n,plant)<1.5){
              harvest(herbs.indexOf(plant),n);n.herbCargo=null;
              if(kind==='silk')n.bleeding=false;
              else n.hp=Math.min(maxHealth(n),n.hp+30);
              action='treat';n.treatKind=kind;
            }
          }else walked=hunt(n,dt,now);
        }
      }else if(!members){
        if(!n.wander||dist(n,n.wander)<.5||state.time>(n.wanderUntil??0)){
          n.wander=pick([...nodes.values()].filter(p=>dist(n,p)<9&&dist(n,p)>3&&distanceFromCenter(p.x,p.z)>=islandRadius))??{x:n.x,z:n.z};
          n.wanderUntil=state.time+14;
        }
        walked=move(n,n.wander,dt,1.35);
      }else if(n.branch!=null&&(!n.leap)&&(relocation||group.ceremony||n.carry||n.fetchDrop||night||n.task!=='hunt'||!n.hp)){
        const saved=n.huntIndex;n.huntIndex=null;
        // A high hunter returns to its own trunk before walking home.
        const b=branches[n.branch];
        const root=branchPoint(trees,b,0);
        if(dist(n,root)>.26&&!n.climbing){
          const d=Math.min(dt*1.2,dist(n,root));n.angle=Math.atan2(root.x-n.x,root.z-n.z);
          n.x+=Math.sin(n.angle)*d;n.z+=Math.cos(n.angle)*d;walked=d;
          n.y=branchSurface(trees,branches,n.x,n.z)?.y??n.y;
        }else{
          n.climbing=true;n.angle=b.angle+Math.PI;n.y=Math.max(0,n.y-3*dt);walked=3*dt;
          if(n.y===0){n.branch=null;n.climbing=false;n.x=root.x+Math.sin(b.angle)*.48;n.z=root.z+Math.cos(b.angle)*.48;}
        }
        n.huntIndex=saved;
      }else if(foxNear&&n.branch==null&&!n.leap){
        walked=move(n,f,dt,3);
        if(dist(n,f)<1.9&&!n.cool&&(!f.kind||f.kind!=='eagle'||Math.abs(f.y-n.y)<2.9)){
          n.cool=.75;n.swipe=.4;f.hp-=20;
          if(f.hp<=0){
            if(f.kind)state.predators[f.kind].animal=null;else state.fox=null;
            tell('武士们赶走了危险动物');
          }else if(!f.cool){hurt(n,f.kind==='eagle'?15:f.kind==='badger'?20:10);f.cool=1.5;}
        }
      }else if(relocation){
        n.leap=null;walked=transport(n,relocation,dt);
      }else if(n.leap){
        walked=hunt(n,dt,now);
      }else if(n.fetchDrop){
        const drop=state.drops.find(item=>item.id===n.fetchDrop);
        if(!drop)n.fetchDrop=null;
        else{
          walked=move(n,drop,dt);
          const landing=drop.caughtAt+1000*Math.sqrt(Math.max(0,drop.y-drop.floor)/4.5);
          if(dist(n,drop)<1.35&&now>=landing){
            state.drops=state.drops.filter(item=>item!==drop);
            n.carry={...drop,remaining:Math.max(0,drop.expiresAt-now)};
            n.fetchDrop=null;
          }
        }
      }else if(n.herbCargo){
        walked=move(n,camp.herbs,dt);
        if(dist(n,camp.herbs)<1.4){
          group.herbs[n.herbCargo.kind]+=n.herbCargo.count;
          n.herbCargo=null;
        }
      }else if(n.carry){
        const target=state.mode==='survival'?homePoint():camp.pile;
        walked=move(n,target,dt);
        if(dist(n,target)<1.35)unload(n);
      }else if(n.hunger<65&&group.pile.length&&n.branch==null){
        const feeding=state.mode==='survival'?homePoint():camp.pile;
        walked=move(n,feeding,dt);
        if(dist(n,feeding)<1.4){group.pile.shift();n.hunger=Math.min(100,n.hunger+30);n.eat=1;}
      }else if(n.role==='healer'){
        const targets=[...group.members,state].filter(p=>p!==n&&
          (p.battleInfirmary||p.bleeding&&group.herbs.silk||p.hp<maxHealth(p)&&group.herbs.gold))
          .sort((a,b)=>a.hp-b.hp);
        const patient=targets.find(p=>p===state?(p.hp>0||p.battleInfirmary)&&p.heightLive<floor(p.x,p.z)+.8:p.branch==null);
        if(patient){
          walked=move(n,patient,dt);
          if(dist(n,patient)<1.45){
            if(patient.battleInfirmary){
              patient.hp=50;patient.bleeding=false;delete patient.battleInfirmary;
              if(group.herbs.gold>0)group.herbs.gold--;
              tell(n.name+' 救治了 '+patient.name);
              n.treatKind='gold';action='treat';progress=.7;
            }else{
              n.angle=Math.atan2(patient.x-n.x,patient.z-n.z);
              n.healTime=(n.healTime??0)+dt;action='treat';progress=Math.min(1,n.healTime);
              n.treatKind=(!patient.hp&&group.herbs.gold)||!patient.bleeding||!group.herbs.silk?'gold':'silk';
              if(n.healTime>=1){
                treat(patient,n.treatKind,true);
                n.healTime=0;
              }
            }
          }else n.healTime=0;
        }else if(night){
          walked=move(n,camp.nest,dt);
          if(dist(n,camp.nest)<2){action='sleep';progress=1;}
        }else{
          const index=herbs.findIndex((h,i)=>plantAvailable(h)&&group.gathered[i]!==today()&&group.herbs[h.kind]<5);
          if(index>=0){
            walked=move(n,herbs[index],dt);
            if(dist(n,herbs[index])<1.35)harvest(index,n);
          }
        }
      }else if(night){
        const slot=group.members.indexOf(n),a=slot*2.399,r=.65+Math.floor(slot/3)*.75;
        const bed=construction.nestFor(slot+1);
        const home=state.mode==='survival'?homePoint():camp.nest;
        const point=bed??{x:home.x+Math.sin(a)*r,z:home.z+Math.cos(a)*r};
        walked=move(n,point,dt);
        if(dist(n,point)<.6){
          action='sleep';progress=1;
          if(n.restedDay!==today()){
            n.restedDay=today();
            n.hp=bed?maxHealth(n):Math.min(maxHealth(n),n.hp+30);
          }
        }
      }else if(n.hp<maxHealth(n)&&group.members.some(cat=>cat.role==='healer'&&cat.hp>0)&&n.branch==null&&
        (group.herbs.gold||n.bleeding&&group.herbs.silk)){
        walked=move(n,group.members.find(cat=>cat.role==='healer'&&cat.hp>0),dt);
      }else if(n.stage==='adult'&&group.members.some(kit=>kit.stage==='kit'&&kit.hunger<67&&kit.parents?.includes(n.id))){
        walked=hunt(n,dt,now);
      }else if(n.task==='build'){
        walked=construction.work(n,move,dt);
      }else if(n.task==='hunt'){
        walked=hunt(n,dt,now);
      }else{
        const ring=state.clan.campId==='mountain'?[[-60,62],[-65,60],[-72,59],[-75,66],[-66,68]]:
          [[-4,-1],[-3,-7],[3,-6],[6,0],[3,6],[-4,5]].map(([x,z])=>[camp.x+x,camp.z+z]);
        if(n.task==='patrol'){
          n.patrol??=0;
          const [x,z]=ring[n.patrol];
          walked=move(n,{x,z},dt);
          if(dist(n,{x,z})<1)n.patrol=(n.patrol+1)%ring.length;
        }else if(n.task==='guard'){
          if(dist(n,camp.entry)>1.35)walked=move(n,camp.entry,dt);
        }else if(dist(n,camp.nest)>2.5){
          walked=move(n,camp.nest,dt);
        }
      }
      if(n.leap){action='pounce';progress=n.leap.time/.64;}
      else if(n.swipe>0){n.swipe-=dt;action='attack';progress=1-n.swipe/.4;}
      else if(n.eat>0){n.eat-=dt;action='eat';}
      if(action==='treat'){
        if(model.remedy?.userData.kind!==n.treatKind){
          model.remedy?.removeFromParent();
          model.remedy=herbs.find(herb=>herb.kind===n.treatKind).model.clone();
          model.remedy.userData.kind=n.treatKind;
          model.remedy.visible=true;
          model.remedy.scale.setScalar(.33);
          model.g.add(model.remedy);
        }
        model.remedy.position.set(0,.6*(1-progress),1.18+progress*.25);
      }else if(model.remedy){
        model.remedy.removeFromParent();model.remedy=null;
      }
      if(action==='sleep')n.sleep=Math.min(1,(n.sleep??0)+dt);
      else n.sleep=Math.max(0,(n.sleep??0)-dt*1.8);
      n.stride=(n.stride??0)+walked;
      model.g.position.set(n.x,n.y??floor(n.x,n.z),n.z);
      model.g.rotation.set(n.climbing?-Math.PI/2:0,n.angle,0,'YXZ');
      construction.showCargo(n,model);
      if(model.g.visible)poseCat(model,{time,distance:walked?n.stride:0,crouch:n.task==='hunt'&&n.branch!=null,
        climbing:n.climbing,swimming:(canSwim(n)||n.practicePhase)&&inWater(n.x,n.z),action,progress,sleep:n.sleep});
    }
    for(const [id,model] of cats)if(!active.has(id)){model.remedy?.removeFromParent();model.herbCargo?.removeFromParent();remove(model.g);cats.delete(id);}
    for(let i=0;i<herbs.length;i++)herbs[i].model.visible=plantAvailable(herbs[i])&&group.gathered[i]!==today();
    const ceremony=group.ceremony;
    if(ceremony){
      const apprentice=group.members.find(n=>n.id===ceremony.id);
      const assembled=at(camp.nest,6)&&group.members.filter(cat=>cat.hp>0).every(cat=>dist(cat,camp.nest)<5.5&&cat.branch==null);
      if(!apprentice)delete group.ceremony;
      else if(assembled){
        ceremony.duration=(ceremony.duration??0)+dt;
        if(ceremony.duration>=2){
          const trainer=group.members.find(cat=>cat.id===apprentice.mentor);
          Object.assign(apprentice,{name:ceremony.name,stage:'adult',stageDay:today(),readyToPromote:false,
            role:trainer?.role==='healer'&&group.members.filter(cat=>cat.role==='healer').length<2?'healer':'warrior',task:'hunt'});
          delete group.ceremony;
          tell(apprentice.name+' 完成了晋升仪式');
        }
      }else ceremony.duration=0;
    }
    construction.update();
    construction.showCargo(state,playerModel);
    if(relocation)relocationFrame(relocation,dt);
    showItems();
  }

  function openPanel(focus){
    const group=state.clan;
    $('clan-name').value=group.name;
    $('clan-count').textContent=`${group.members.length+1} / 20 · 巫医 ${group.members.filter(n=>n.role==='healer').length} / 2`;
    const relocation=group.relocation;
    $('relocation-controls').hidden=Boolean(relocation);
    $('relocation-target').replaceChildren(...Object.entries(regionNames).filter(([id])=>id!==group.campId)
      .map(([id,label])=>new Option(label+'营地',id)));
    $('relocation-progress').textContent=relocation?`正在搬往${regionNames[relocation.to]} · 已运抵猎物 ${relocation.pile.length} · 已运抵草药 ${relocation.herbs.silk+relocation.herbs.gold}`:
      regionNames[group.campId]+'营地';
    $('clan-stock').textContent=`猎物 ${group.pile.length} · 蛛丝 ${group.herbs.silk} · 金盏花 ${group.herbs.gold}`;
    const list=$('clan-members');
    list.replaceChildren();
    for(const n of [state,...group.members]){
      const row=document.createElement('div');
      row.className='member';
      const avatar=document.createElement('span');
      avatar.className='cat-avatar '+n.coat;
      avatar.style.setProperty('--eyes',n.eyes);
      avatar.setAttribute('aria-hidden','true');
      const name=document.createElement('input');
      name.value=n.name;name.maxLength=12;name.setAttribute('aria-label','成员名字');
      name.onchange=()=>{n.name=name.value.trim()||n.name;name.value=n.name;};
      const status=document.createElement('span');
      status.textContent=`${n===state?'族长':n.role==='healer'?'巫医':'武士'} · 生命 ${Math.ceil(n.hp)} · 饥饿 ${Math.ceil(n.hunger)}${n.hp===0?' · 昏倒':n.bleeding?' · 流血':''}`;
      const abilities=(n===state?state.talents:[n.talent]).map(t=>talents[t]?.split(' ')[0]??'').join('');
      avatar.textContent='';
      name.title=abilities;
      const age=n===state?'成年猫':stageNames[n.stage]+' · 阶段第 '+(today()-(n.stageDay??today())+1)+' 天';
      const mate=[state,...group.members].find(cat=>cat.id===n.mate);
      status.textContent=abilities+' '+status.textContent+' · '+age+(mate?' · 伴侣 '+mate.name:'');
      row.append(avatar,name,status);
      if(n.stage==='apprentice'){
        const mentor=document.createElement('select');
        mentor.setAttribute('aria-label','导师');
        mentor.add(new Option('选择导师',''));
        for(const cat of group.members.filter(cat=>cat.stage==='adult'&&['warrior','healer'].includes(cat.role)))mentor.add(new Option(cat.name,cat.id));
        mentor.value=n.mentor??'';
        mentor.onchange=()=>{n.mentor=mentor.value;};
        row.append(mentor);
        if(n.readyToPromote){
          const promote=document.createElement('button');
          promote.textContent='举行晋升仪式';
          promote.onclick=()=>{
            const formalName=name.value.trim();
            if(!formalName||formalName.endsWith('爪')){tell('请为学徒输入正式名字');return;}
            if(group.relocation||group.ceremony){tell('请等当前活动结束');return;}
            group.ceremony={id:n.id,name:formalName,duration:0};
            $('clan-dialog').close();tell('请回到猫窝区，召集族群举行晋升仪式');
          };
          row.append(promote);
        }
      }else if(n.role==='warrior'&&n.stage==='adult'){
        const select=document.createElement('select');
        select.setAttribute('aria-label','武士任务');
        Object.entries(tasks).forEach(([id,label])=>select.add(new Option(label,id)));
        select.value=n.task;select.onchange=()=>{n.task=select.value;n.wander=null;};
        row.append(select);
      }else{
        const task=document.createElement('span');
        task.textContent=n===state?'管理族群':'采集与治疗';row.append(task);
      }
      list.append(row);
      if(n===focus)requestAnimationFrame(()=>row.scrollIntoView({block:'nearest'}));
    }
    if(!$('clan-dialog').open)$('clan-dialog').showModal();
  }
  $('clan-name').onchange=()=>{state.clan.name=$('clan-name').value.trim();};
  $('clan-close').onclick=()=>$('clan-dialog').close();
  $('manage-clan').onclick=()=>openPanel();
  $('near-member').onclick=()=>{const n=closestCat(state.clan.members);if(n)openPanel(n);};
  $('offer').onclick=offer;
  $('put-down').onclick=letGo;
  $('store-prey').onclick=()=>{
    if(state.mode==='survival'){
      if(state.carry&&construction.storage('food'))unload(state);
      return;
    }
    const r=state.clan.relocation;
    if(r&&at(camps[r.to].pile)&&state.carry)delivered(state,r);
    else if(!r&&state.carry&&hasClan()&&at(camp.pile))unload(state);
  };
  $('relocate').onclick=()=>beginRelocation($('relocation-target').value);
  $('fight-order').onclick=()=>{if(state.clan.relocation){state.clan.relocation.order='fight';tell('已下令迎战');}};
  $('flee-order').onclick=()=>{if(state.clan.relocation){state.clan.relocation.order='flee';tell('已下令撤离');}};
  $('haul-herb').onclick=()=>{
    const group=state.clan,r=group.relocation;
    if(!r)return;
    if(state.herbCargo&&at(camps[r.to].herbs))delivered(state,r);
    else if(!state.herbCargo&&!state.carry&&at(camps[r.from].herbs)){
      const kind=['silk','gold'].find(k=>group.herbs[k]>0);
      if(kind){
        const count=Math.min(3,group.herbs[kind]);
        state.herbCargo={kind,count};group.herbs[kind]-=count;
      }
    }
  };
  $('drag-member').onclick=()=>{
    const r=state.clan.relocation;
    if(!r)return;
    r.playerDrag=r.playerDrag?null:closestCat(state.clan.members.filter(n=>n.hp<=0))?.id;
  };
  function loadOldPile(){
    const r=state.clan.relocation;
    if(!r||state.carry||state.herbCargo||!at(camps[r.from].pile))return false;
    state.carry=state.clan.pile.shift()??null;
    return Boolean(state.carry);
  }
  $('gather').onclick=()=>{const i=nearestHerb();if(i>=0){harvest(i);tell('采到了'+herbName(herbs[i].kind));}};
  function usePlayerHerb(kind){
    if(state.mode!=='survival')return treat(state,kind);
    if(!state.personalHerbs[kind]||!canTreat(state,kind))return false;
    state.personalHerbs[kind]--;
    if(kind==='silk')state.bleeding=false;
    else state.hp=Math.min(maxHealth(state),state.hp+30);
    return true;
  }
  for(const kind of ['silk','gold'])$('use-'+kind).onclick=()=>{if(usePlayerHerb(kind))tell('使用了'+herbName(kind));};
  $('home-herbs').onclick=()=>{
    if(!construction.storage('medicine'))return;
    const items=$('home-herb-items');
    items.replaceChildren();
    for(const kind of ['silk','gold']){
      const row=document.createElement('div');
      const store=document.createElement('button'),take=document.createElement('button');
      const update=()=>{
        store.textContent='储藏 '+herbName(kind)+'（携带 '+state.personalHerbs[kind]+'）';
        take.textContent='取出 '+herbName(kind)+'（库存 '+state.clan.herbs[kind]+'）';
        store.disabled=!state.personalHerbs[kind];take.disabled=!state.clan.herbs[kind];
      };
      store.onclick=()=>{state.personalHerbs[kind]--;state.clan.herbs[kind]++;update();};
      take.onclick=()=>{state.clan.herbs[kind]--;state.personalHerbs[kind]++;update();};
      row.append(store,take);items.append(row);update();
    }
    $('home-herb-dialog').showModal();
  };
  $('home-herbs-close').onclick=()=>$('home-herb-dialog').close();
  $('treat-partner').onclick=()=>{
    const partner=household();
    if(!partner||!at(partner,2))return;
    const kind=partner.bleeding&&state.personalHerbs.silk?'silk':'gold';
    if(!state.personalHerbs[kind]||!canTreat(partner,kind))return;
    state.personalHerbs[kind]--;
    if(kind==='silk')partner.bleeding=false;
    else partner.hp=Math.min(maxHealth(partner),partner.hp+30);
    socialAnimation('treat',1.1);tell('已治疗 '+partner.name);
  };

  function hud(drop,yaw){
    const i=nearestHerb(), group=state.clan, loner=closestCat(group.loners), member=closestCat(group.members),r=group.relocation;
    $('manage-clan').hidden=!hasClan();
    $('manage-clan').textContent=group.name||'族群管理';
    $('near-member').hidden=!member||!hasClan();
    const socialTarget=nearbyFamily();
    $('socialize').hidden=state.mode==='explore'||!socialTarget;
    $('socialize').textContent=socialTarget?.stage==='kit'&&group.loners.includes(socialTarget)&&state.mode==='clan'?'收养幼猫':
      socialTarget?.mate===state.id?'与伴侣互动':'与猫咪互动';
    $('partner-follow').hidden=!household();
    if(household())$('partner-follow').textContent=household().follow?'伙伴自由活动':'伙伴跟随';
    if(member)$('near-member').textContent='查看 '+member.name+' '+talents[member.talent].split(' ')[0];
    $('offer').hidden=state.mode==='explore'||!state.carry||!loner||loner.stage==='kit'||state.mode==='clan'&&group.members.length>=19;
    if(loner)$('offer').textContent='赠送给'+loner.name+' '+talents[loner.talent].split(' ')[0];
    $('carry-prey').hidden=Boolean(state.carry||state.herbCargo||state.materialCargo)||!drop&&!(r&&at(camps[r.from].pile)&&group.pile.length);
    $('haul-herb').hidden=!r||!(state.herbCargo?at(camps[r.to].herbs):!state.carry&&at(camps[r.from].herbs)&&
      (group.herbs.silk||group.herbs.gold));
    $('haul-herb').textContent=state.herbCargo?'放下草药':'搬运草药';
    $('drag-member').hidden=!r||!(r.playerDrag||closestCat(group.members.filter(n=>n.hp<=0)));
    $('drag-member').textContent=r?.playerDrag?'放下同伴':'拖行同伴';
    const danger=r&&[state.fox,...Object.values(state.predators??{}).map(slot=>slot.animal)]
      .some(a=>a&&dist(a,state)<18);
    $('fight-order').hidden=$('flee-order').hidden=!danger;
    $('put-down').hidden=!state.carry||!inWater(state.x,state.z)&&state.heightLive>floor(state.x,state.z)+.6;
    construction.hud();
    const targetPile=r?camps[r.to].pile:camp.pile;
    $('store-prey').hidden=!state.carry||!(state.mode==='survival'?construction.storage('food'):hasClan()&&at(targetPile)&&state.heightLive<=floor(targetPile.x,targetPile.z)+.7);
    $('gather').hidden=i<0;
    if(i>=0)$('gather').textContent='采集'+herbName(herbs[i].kind);
    const herbsInHand=state.mode==='survival'?state.personalHerbs:group.herbs;
    for(const kind of ['silk','gold'])$('use-'+kind).hidden=!herbsInHand[kind]||!canTreat(state,kind);
    const partner=household();
    $('treat-partner').hidden=!partner||!at(partner,2)||!(partner.bleeding&&herbsInHand.silk||partner.hp<maxHealth(partner)&&herbsInHand.gold);
    $('home-herbs').hidden=state.mode!=='survival'||!construction.storage('medicine');
    $('bleeding').hidden=!state.bleeding;
    $('camp-hint').hidden=!hasClan();
    const waitingForIce=r&&group.members.some(cat=>awaitingIslandIce(cat,r));
    const guide=r?camps[r.to]:camp;
    const angle=Math.atan2(guide.x-state.x,guide.z-state.z)-yaw;
    const direction=['↓','↘','→','↗','↑','↖','←','↙'][(Math.round(angle/(Math.PI/4))%8+8)%8];
    $('camp-hint').textContent=group.ceremony?'晋升仪式 · 前往营地猫窝区':waitingForIce?'冰面融化 · 队伍分批上岸，未过湖成员将在封冻后继续':r?`搬迁至${regionNames[r.to]} · ${Math.round(dist(state,guide))} 米 ${direction}`:at(camp,6)?`${group.name||'族群营地'} · 猎物堆 ${group.pile.length}`:
      `营地 ${Math.round(dist(state,camp))} 米 ${direction}`;
  }

  const takeFromPile=()=>{
    if(state.mode==='survival')return construction.storage('food')?state.clan.pile.shift()??null:null;
    if(state.carry||state.herbCargo||state.materialCargo||!hasClan()||state.clan.relocation||!at(camp.pile)||state.heightLive>floor(camp.pile.x,camp.pile.z)+.7)return null;
    return state.clan.pile.shift()??null;
  };
  const pileFood=()=>state.mode==='survival'?Boolean(construction.storage('food')&&state.clan.pile.length):hasClan()&&!state.clan.relocation&&at(camp.pile)&&state.heightLive<floor(camp.pile.x,camp.pile.z)+.7&&state.clan.pile.length>0;
  function preview(shown){
    construction.preview(shown);
    for(const model of cats.values())model.g.visible=shown;
    for(const item of display.values())item.visible=shown;
  }
  return {onSocial:callback=>{socialAnimation=callback;},init,advance,update,hud,take,nearNest,nearBed:construction.nearBed,takeFromPile,pileFood,loadOldPile,preview};
}
