import * as T from './three.module.js';
import {makeCat,makeAnimal,poseCat,poseAnimal} from './models.js?v=4';
import {branchPoint,branchSurface,highGround,inBridge,inWater,blockWater,river} from './forest.js?v=4';
import {mouseCount,preyKind} from './wildlife.js?v=4';
import {camps,regionAt,regionNames,deepWater} from './regions.js?v=4';
import {allTalents,talents,gameClock} from './saves.js?v=4';

const tasks={hunt:'捕猎',patrol:'巡逻',guard:'守卫营地',rest:'休息'};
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
  function move(n,target,dt,speed=2.25){
    let route=routes.get(n.id);
    const direct=dist(n,target)<4&&lineClear(n,target);
    if(!direct&&(!route||dist(route.target,target)>1.7||route.retry<state.time&&
      (route.stalled>1.4||route.points.length===0))){
      route={target:{x:target.x,z:target.z},points:plan(n,target),retry:state.time+1.5,stalled:0};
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
    if(range<.04)return 0;
    const d=Math.min(range,speed*dt*(inWater(n.x,n.z)&&!inBridge(n.x,n.z)?.5:1)), angle=Math.atan2(point.x-n.x,point.z-n.z);
    for(const offset of [0,.65,-.65,1.1,-1.1]){
      const x=n.x+Math.sin(angle+offset)*d,z=n.z+Math.cos(angle+offset)*d;
      const crowd=direct&&dist(n,target)>1.45&&all().some(other=>other!==n&&other.hp>0&&
        Math.hypot(other.x-x,other.z-z)<.46&&Math.hypot(other.x-x,other.z-z)<dist(other,n));
      const exiting=n.talent==='swim'&&deepWater(n.x,n.z)&&legal(x,z)&&inWater(x,z);
      if((ground(x,z)||exiting)&&!crowd&&(shore(x,z)||shore(n.x,n.z)||
        Math.abs(floor(x,z)-floor(n.x,n.z))<=.045+d*.8)){
        if(route)route.stalled=dist({x,z},point)<range-.005?0:route.stalled+dt;
        Object.assign(n,{x,z,angle:angle+offset,y:exiting&&deepWater(x,z)?-.16:floor(x,z)});
        return d;
      }
    }
    if(route)route.stalled+=dt;
    return 0;
  }
  function init(s,model){
    state=s;playerModel=model;
    for(const model of cats.values()){model.remedy?.removeFromParent();model.herbCargo?.removeFromParent();remove(model.g);}
    for(const g of display.values())remove(g);
    cats.clear();display.clear();routes.clear();
    state.clan??={name:'',members:[],loners:[],pile:[],herbs:{silk:0,gold:0},day:-1,gathered:{}};
    state.clan.campId??='forest';
    camp=camps[state.clan.campId];
    for(const n of all()){
      n.talent??=pick(allTalents);
      if(!ground(n.x,n.z)&&n.branch==null&&!(n.talent==='swim'&&legal(n.x,n.z)&&inWater(n.x,n.z))){
        const point=nearest(n)??camp.entry;
        Object.assign(n,{...point,y:floor(point.x,point.z)});
      }
    }
    for(const id of Object.keys(campGroups))campGroups[id].visible=true;
  }
  const hasClan=()=>state?.mode!=='explore'&&Boolean(state?.clan.members.length);
  const at=(point,r=2)=>dist(state,point)<r;
  const nearNest=()=>Object.values(camps).some(site=>at(site.nest,4));
  const all=()=>[...state.clan.members,...state.clan.loners];
  const closestCat=group=>group.filter(n=>at(n,2)&&Math.abs((state.heightLive??0)-(n.y??0))<1.2)
    .sort((a,b)=>dist(state,a)-dist(state,b))[0];
  const herbName=kind=>kind==='silk'?'蛛丝':'金盏花';
  const today=()=>Math.floor(state.time/dayLength);
  const canTreat=(n,kind)=>kind==='silk'?n.bleeding:n.hp<100;
  function treat(n,kind,revive=false){
    if(!state.clan.herbs[kind]||!canTreat(n,kind))return false;
    state.clan.herbs[kind]--;
    if(kind==='silk')n.bleeding=false;
    else if(n.hp>0||revive)n.hp=Math.min(100,n.hp===0?50:n.hp+30);
    return true;
  }
  function seedLoners(){
    const day=today();
    if(state.clan.day===day||state.mode==='explore')return;
    state.clan.day=day;
    state.clan.loners=[];
    const count=1+Math.floor(Math.random()*2);
    for(let i=0;i<count;i++){
      const home=pick([...nodes.values()].filter(n=>dist(n,state)<14&&dist(n,state)>6&&n.z>-13));
      const point=home??camp.entry;
      state.clan.loners.push({...point,id:`loner-${day}-${i}`,
        name:pick(['溪','霜','松','柳','石','苔','夜','雪'])+pick(['影','叶','尾','爪','羽','步']),
        coat:pick(coats),eyes:pick(eyes),knowledge:Math.random()<.3,talent:pick(allTalents),hp:100,hunger:100,angle:0});
    }
  }
  function take(drop){
    if(state.carry||state.herbCargo||!drop)return false;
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
    if(state.mode==='explore'||!state.carry||!n||state.clan.members.length>=9)return;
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
    else state.clan.herbs[kind]++;
  }
  function nearestHerb(){
    return herbs.findIndex((h,i)=>state.clan.gathered[i]!==today()&&at(h,1.65)&&state.heightLive<floor(h.x,h.z)+.85);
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
    if(n.huntIndex==null||state.prey[n.huntIndex]?.readyAt||state.prey[n.huntIndex]?.flight){
      const preferred={tree:'bird',run:'rabbit',swim:'fish'};
      const foreign=({p})=>Number(regionAt(p.x,p.z)!==state.clan.campId);
      const score=({p,i})=>dist(n,p)-(preyKind(i)===preferred[n.talent]?14:0);
      const choices=state.prey.map((p,i)=>({p,i})).filter(({p,i})=>!p.readyAt&&!p.flight&&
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
    if(!hasClan()||to===group.campId||!Object.hasOwn(camps,to)||group.relocation)return;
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
  function transport(n,r,dt){
    const group=state.clan,source=camps[r.from],destination=camps[r.to];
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
        if(ground(x,z))Object.assign(fallen,{x,z,y:floor(x,z),branch:null,climbing:false});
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
    r.pile=r.pile.filter(item=>state.time<item.storedAt+dayLength*2);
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

  function advance(dt){
    for(const n of all()){
      n.hunger=Math.max(0,n.hunger-dt/12);
      if(n.hunger===0&&n.hp>0)hurt(n,dt/12);
      if(n.bleeding)n.hp=Math.max(0,n.hp-dt/12);
    }
  }

  function update(dt,now,time,playerHeight){
    state.heightLive=playerHeight;
    seedLoners();
    const group=state.clan;
    camp=camps[group.campId];
    const relocation=group.relocation;
    group.pile=group.pile.filter(item=>state.time<item.storedAt+dayLength*2);
    const night=state.time%dayLength>=420;
    const active=new Set();
    for(const n of all()){
      active.add(n.id);
      if(!cats.has(n.id))cats.set(n.id,makeCat(scene,n.coat,n.eyes));
      const model=cats.get(n.id);
      let walked=0, action='',progress=0;
      n.cool=Math.max(0,(n.cool??0)-dt);
      const f=[state.fox,...Object.values(state.predators??{}).map(slot=>slot.animal)].find(a=>a&&(relocation?dist(a,n)<13:dist(a,camp)<12));
      const members=group.members.includes(n);
      const foxNear=n.role==='warrior'&&f&&(relocation?relocation.order==='fight'&&dist(n,f)<11:
        dist(f,camp)<12&&dist(n,camp)<18);
      if(n.hp<=0){action='sleep';progress=1;}
      else if(!members){
        if(!n.wander||dist(n,n.wander)<.5||state.time>(n.wanderUntil??0)){
          n.wander=pick([...nodes.values()].filter(p=>dist(n,p)<9&&dist(n,p)>3))??{x:n.x,z:n.z};
          n.wanderUntil=state.time+14;
        }
        walked=move(n,n.wander,dt,1.35);
      }else if(n.branch!=null&&(!n.leap)&&(relocation||n.carry||n.fetchDrop||night||n.task!=='hunt'||!n.hp)){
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
        walked=move(n,camp.pile,dt);
        if(dist(n,camp.pile)<1.35)unload(n);
      }else if(n.hunger<65&&group.pile.length&&n.branch==null){
        walked=move(n,camp.pile,dt);
        if(dist(n,camp.pile)<1.4){group.pile.shift();n.hunger=Math.min(100,n.hunger+30);n.eat=1;}
      }else if(n.role==='healer'){
        const targets=[...group.members,state].filter(p=>p!==n&&
          (p.bleeding&&group.herbs.silk||p.hp<100&&group.herbs.gold))
          .sort((a,b)=>a.hp-b.hp);
        const patient=targets.find(p=>p===state?p.hp>0&&p.heightLive<floor(p.x,p.z)+.8:p.branch==null);
        if(patient){
          walked=move(n,patient,dt);
          if(dist(n,patient)<1.45){
            n.angle=Math.atan2(patient.x-n.x,patient.z-n.z);
            n.healTime=(n.healTime??0)+dt;action='treat';progress=Math.min(1,n.healTime);
            n.treatKind=(!patient.hp&&group.herbs.gold)||!patient.bleeding||!group.herbs.silk?'gold':'silk';
            if(n.healTime>=1){
              treat(patient,n.treatKind,true);
              n.healTime=0;
            }
          }else n.healTime=0;
        }else if(night){
          walked=move(n,camp.nest,dt);
          if(dist(n,camp.nest)<2){action='sleep';progress=1;}
        }else{
          const index=herbs.findIndex((h,i)=>group.gathered[i]!==today()&&group.herbs[h.kind]<5);
          if(index>=0){
            walked=move(n,herbs[index],dt);
            if(dist(n,herbs[index])<1.35)harvest(index,n);
          }
        }
      }else if(night){
        const slot=group.members.indexOf(n),a=slot*2.399,r=.65+Math.floor(slot/3)*.75;
        const point={x:camp.nest.x+Math.sin(a)*r,z:camp.nest.z+Math.cos(a)*r};
        walked=move(n,point,dt);
        if(dist(n,point)<.6){action='sleep';progress=1;}
      }else if(n.hp<100&&group.members.some(cat=>cat.role==='healer'&&cat.hp>0)&&n.branch==null&&
        (group.herbs.gold||n.bleeding&&group.herbs.silk)){
        walked=move(n,group.members.find(cat=>cat.role==='healer'&&cat.hp>0),dt);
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
      poseCat(model,{time,distance:walked?n.stride:0,crouch:n.task==='hunt'&&n.branch!=null,
        climbing:n.climbing,swimming:n.talent==='swim'&&deepWater(n.x,n.z),action,progress,sleep:n.sleep});
    }
    for(const [id,model] of cats)if(!active.has(id)){model.remedy?.removeFromParent();model.herbCargo?.removeFromParent();remove(model.g);cats.delete(id);}
    for(let i=0;i<herbs.length;i++)herbs[i].model.visible=group.gathered[i]!==today();
    if(relocation)relocationFrame(relocation,dt);
    showItems();
  }

  function openPanel(focus){
    const group=state.clan;
    $('clan-name').value=group.name;
    $('clan-count').textContent=`${group.members.length+1} / 10 · 巫医 ${group.members.filter(n=>n.role==='healer').length} / 2`;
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
      status.textContent=abilities+' '+status.textContent;
      row.append(avatar,name,status);
      if(n.role==='warrior'){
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
  for(const kind of ['silk','gold'])$('use-'+kind).onclick=()=>{if(treat(state,kind))tell('使用了'+herbName(kind));};

  function hud(drop,yaw){
    const i=nearestHerb(), group=state.clan, loner=closestCat(group.loners), member=closestCat(group.members),r=group.relocation;
    $('manage-clan').hidden=!hasClan();
    $('manage-clan').textContent=group.name||'族群管理';
    $('near-member').hidden=!member;
    if(member)$('near-member').textContent='查看 '+member.name+' '+talents[member.talent].split(' ')[0];
    $('offer').hidden=state.mode==='explore'||!state.carry||!loner||group.members.length>=9;
    if(loner)$('offer').textContent='赠送给'+loner.name+' '+talents[loner.talent].split(' ')[0];
    $('carry-prey').hidden=Boolean(state.carry||state.herbCargo)||!drop&&!(r&&at(camps[r.from].pile)&&group.pile.length);
    $('haul-herb').hidden=!r||!(state.herbCargo?at(camps[r.to].herbs):!state.carry&&at(camps[r.from].herbs)&&
      (group.herbs.silk||group.herbs.gold));
    $('haul-herb').textContent=state.herbCargo?'放下草药':'搬运草药';
    $('drag-member').hidden=!r||!(r.playerDrag||closestCat(group.members.filter(n=>n.hp<=0)));
    $('drag-member').textContent=r?.playerDrag?'放下同伴':'拖行同伴';
    const danger=r&&[state.fox,...Object.values(state.predators??{}).map(slot=>slot.animal)]
      .some(a=>a&&dist(a,state)<18);
    $('fight-order').hidden=$('flee-order').hidden=!danger;
    $('put-down').hidden=!state.carry||!inWater(state.x,state.z)&&state.heightLive>floor(state.x,state.z)+.6;
    const targetPile=r?camps[r.to].pile:camp.pile;
    $('store-prey').hidden=!state.carry||!hasClan()||!at(targetPile)||state.heightLive>floor(targetPile.x,targetPile.z)+.7;
    $('gather').hidden=i<0;
    if(i>=0)$('gather').textContent='采集'+herbName(herbs[i].kind);
    for(const kind of ['silk','gold'])$('use-'+kind).hidden=!group.herbs[kind]||!canTreat(state,kind);
    $('bleeding').hidden=!state.bleeding;
    $('camp-hint').hidden=!hasClan();
    const guide=r?camps[r.to]:camp;
    const angle=Math.atan2(guide.x-state.x,guide.z-state.z)-yaw;
    const direction=['↓','↘','→','↗','↑','↖','←','↙'][(Math.round(angle/(Math.PI/4))%8+8)%8];
    $('camp-hint').textContent=r?`搬迁至${regionNames[r.to]} · ${Math.round(dist(state,guide))} 米 ${direction}`:at(camp,6)?`${group.name||'族群营地'} · 猎物堆 ${group.pile.length}`:
      `营地 ${Math.round(dist(state,camp))} 米 ${direction}`;
  }

  const takeFromPile=()=>{
    if(state.carry||state.herbCargo||!hasClan()||state.clan.relocation||!at(camp.pile)||state.heightLive>floor(camp.pile.x,camp.pile.z)+.7)return null;
    return state.clan.pile.shift()??null;
  };
  const pileFood=()=>hasClan()&&!state.clan.relocation&&at(camp.pile)&&state.heightLive<floor(camp.pile.x,camp.pile.z)+.7&&state.clan.pile.length>0;
  function preview(shown){
    for(const model of cats.values())model.g.visible=shown;
    for(const item of display.values())item.visible=shown;
  }
  return {init,advance,update,hud,take,nearNest,takeFromPile,pileFood,loadOldPile,preview};
}
