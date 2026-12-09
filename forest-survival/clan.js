import * as T from './three.module.js';
import {makeCat,makeBird,makeMouse,poseCat,posePrey} from './models.js?v=3';
import {branchPoint,branchSurface,camp,highGround,inBridge,inWater,river} from './forest.js?v=3';
import {mouseCount} from './wildlife.js?v=3';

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
  const model=item.kind==='bird'?makeBird(scene,item.index%2):makeMouse(scene,item.index%2);
  posePrey(model,item.kind,0,false);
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
  const campGroup=new T.Group();
  scene.add(campGroup);
  campGroup.visible=false;
  const moss=new T.MeshStandardMaterial({color:'#687d46',roughness:1});
  const twig=new T.MeshStandardMaterial({color:'#6c5040',roughness:1});
  function prop(geometry,material,x,y,z,parent=scene){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  }
  const bed=prop(new T.SphereGeometry(1,22,12),moss,camp.nest.x,.08,camp.nest.z,campGroup);
  bed.scale.set(4.7,.25,3.5);
  for(let i=0;i<21;i++){
    const a=i*2.399, r=2.5+(i%4)*.48;
    const log=prop(new T.CylinderGeometry(.055,.11,1.6,6),twig,camp.nest.x+Math.cos(a)*r,.16,camp.nest.z+Math.sin(a)*r*.63,campGroup);
    log.rotation.set(Math.PI/2,0,a);
  }
  const pile=prop(new T.SphereGeometry(1,20,12),twig,camp.pile.x,.015,camp.pile.z,campGroup);
  pile.scale.set(1.75,.15,1.2);
  const silk=new T.LineBasicMaterial({color:'#f1ebe0'});
  const gold=new T.MeshStandardMaterial({color:'#ffc144',roughness:.8});
  const stem=new T.MeshStandardMaterial({color:'#64853c'});
  const herbs=[
    ...trees.map((t,i)=>({kind:'silk',x:t.x+1.75,z:t.z+(i%2?.65:-.65)})),
    ...[-32,-23,-14,-5,5,15,24,33].map(z=>({kind:'gold',x:river(z)+(z%2?-2.4:2.4),z}))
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

  const ground=(x,z)=>legal(x,z)&&(!inWater(x,z)||inBridge(x,z));
  const floor=(x,z)=>inBridge(x,z)?.24:highGround(x,z);
  // A coarse grid plans around the river and solid obstacles; fine steps
  // retain the same collision test as the player.
  const size=89, index=(x,z)=>(z+44)*size+x+44;
  const nodes=new Map();
  for(let z=-42;z<=42;z++)for(let x=-42;x<=42;x++)if(ground(x,z))nodes.set(index(x,z),{x,z});
  function nearest(point){
    let best=null;
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const n=nodes.get(index(Math.round(point.x)+dx,Math.round(point.z)+dz));
      if(n&&(!best||dist(n,point)<dist(best,point)))best=n;
    }
    return best;
  }
  function plan(start,end){
    const a=nearest(start), b=nearest(end);
    if(!a||!b)return [];
    const open=[a], scores=new Map([[a,0]]), came=new Map(), visited=new Set();
    while(open.length){
      open.sort((l,r)=>scores.get(r)+dist(r,b)-scores.get(l)-dist(l,b));
      const n=open.pop();
      if(n===b){
        const path=[];
        for(let p=b;p!==a;p=came.get(p))path.unshift(p);
        return path;
      }
      visited.add(n);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const next=nodes.get(index(n.x+dx,n.z+dz));
        if(!next||visited.has(next)||!ground(n.x+dx*.5,n.z+dz*.5))continue;
        const score=scores.get(n)+1;
        if(score>=(scores.get(next)??Infinity))continue;
        came.set(next,n);scores.set(next,score);
        if(!open.includes(next))open.push(next);
      }
    }
    return [];
  }
  function move(n,target,dt,speed=2.25){
    let route=routes.get(n.id);
    const direct=dist(n,target)<2&&[.25,.5,.75,1].every(t=>ground(n.x+(target.x-n.x)*t,n.z+(target.z-n.z)*t));
    if(!direct&&(!route||dist(route.target,target)>1.7||route.until<state.time)){
      route={target:{...target},points:plan(n,target),until:state.time+3};
      routes.set(n.id,route);
    }
    const path=direct?null:route?.points;
    while(path?.length&&dist(n,path[0])<.22)path.shift();
    const point=path?.[0]??target;
    const range=dist(n,point);
    if(range<.04)return 0;
    const d=Math.min(range,speed*dt), angle=Math.atan2(point.x-n.x,point.z-n.z);
    for(const offset of [0,.65,-.65,1.1,-1.1]){
      const x=n.x+Math.sin(angle+offset)*d,z=n.z+Math.cos(angle+offset)*d;
      const crowd=dist(n,target)>1.45&&all().some(other=>other!==n&&other.hp>0&&
        Math.hypot(other.x-x,other.z-z)<.46&&Math.hypot(other.x-x,other.z-z)<dist(other,n));
      if(ground(x,z)&&!crowd){
        Object.assign(n,{x,z,angle:angle+offset,y:floor(x,z)});
        return d;
      }
    }
    return 0;
  }
  function init(s,model){
    state=s;playerModel=model;
    for(const model of cats.values()){model.remedy?.removeFromParent();remove(model.g);}
    for(const g of display.values())remove(g);
    cats.clear();display.clear();routes.clear();
    state.clan??={name:'',members:[],loners:[],pile:[],herbs:{silk:0,gold:0},day:-1,gathered:{}};
    state.version=3;
  }
  const hasClan=()=>Boolean(state?.clan.members.length);
  const at=(point,r=2)=>dist(state,point)<r;
  const nearNest=()=>hasClan()&&at(camp.nest,4);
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
    if(state.clan.day===day)return;
    state.clan.day=day;
    state.clan.loners=[];
    const count=1+Math.floor(Math.random()*2);
    for(let i=0;i<count;i++){
      const home=pick([...nodes.values()].filter(n=>dist(n,state)<14&&dist(n,state)>6&&n.z>-13));
      const point=home??camp.entry;
      state.clan.loners.push({...point,id:`loner-${day}-${i}`,
        name:pick(['溪','霜','松','柳','石','苔','夜','雪'])+pick(['影','叶','尾','爪','羽','步']),
        coat:pick(coats),eyes:pick(eyes),knowledge:Math.random()<.3,hp:100,hunger:100,angle:0});
    }
  }
  function take(drop){
    if(state.carry||!drop)return false;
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
    if(!item||state.heightLive>floor(state.x,state.z)+.6)return;
    const now=Date.now(), y=floor(state.x,state.z);
    state.drops.push({...item,x:state.x,z:state.z,y,floor:y,caughtAt:now,expiresAt:now+(item.remaining??300000)});
    state.carry=null;
  }
  function offer(){
    const n=closestCat(state.clan.loners);
    if(!state.carry||!n||state.clan.members.length>=9)return;
    const first=!hasClan();
    state.carry=null;
    state.clan.loners=state.clan.loners.filter(item=>item!==n);
    n.role=n.knowledge&&state.clan.members.filter(n=>n.role==='healer').length<2?'healer':'warrior';
    n.task='rest';
    state.clan.members.push(n);
    tell(n.name+' 加入了族群');
    if(first)openPanel();
  }
  function harvest(index){
    if(index<0||state.clan.gathered[index]===today())return;
    state.clan.gathered[index]=today();
    state.clan.herbs[herbs[index].kind]++;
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
    state.clan.pile.forEach((item,i)=>{
      const key='pile-'+item.id;
      active.add(key);
      const a=i*2.399,r=Math.min(1.35,.32*Math.sqrt(i));
      sync(key,item,campGroup,[camp.pile.x+Math.cos(a)*r,.22+Math.floor(i/20)*.15,camp.pile.z+Math.sin(a)*r*.8],[0,a,1.5]);
    });
    for(const [key,object] of display)if(!active.has(key)){remove(object);display.delete(key);}
  }
  function hunt(n,dt,now){
    if(n.leap){
      const leap=n.leap;
      const target=state.prey[leap.index];
      n.leap.time+=dt;
      if(!leap.hit){
        n.angle=Math.atan2(target.x-n.x,target.z-n.z);
        if(n.branch==null)move(n,target,dt,3.7);
        else{
          const d=Math.min(.75,dist(n,target));
          n.x+=Math.sin(n.angle)*d*dt*2;
          n.z+=Math.cos(n.angle)*d*dt*2;
        }
        if(leap.time>=.29){
          leap.hit=true;
          const caught=wildlife.catchPrey(state,{...n,height:n.y??0,ground:floor(n.x,n.z),stealth:true},now,leap.index);
          if(caught){n.fetchDrop=caught.id;n.hunts=(n.hunts??0)+1;}
        }
      }
      if(leap.time>=.64)n.leap=null;
      return 0;
    }
    if(n.huntIndex==null||state.prey[n.huntIndex]?.readyAt||state.prey[n.huntIndex]?.flight){
      const choices=state.prey.map((p,i)=>({p,i})).filter(({p})=>!p.readyAt&&!p.flight)
        .sort((a,b)=>dist(n,a.p)-dist(n,b.p));
      const choice=n.hunts%2===1?choices.find(({i})=>i>=mouseCount)??choices[0]:choices[0];
      n.huntIndex=choice?.i;
    }
    const p=state.prey[n.huntIndex];
    const high=n.y>floor(n.x,n.z)+.55;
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
    const hit=wildlife.targetPrey(state,target);
    if(hit?.index===n.huntIndex){n.leap={time:0,index:hit.index};return 0;}
    if(b){
      const d=Math.min(dist(n,p),1.2*dt);
      n.angle=Math.atan2(p.x-n.x,p.z-n.z);
      const ratio=d/Math.max(.001,dist(n,p));
      n.x+=(p.x-n.x)*ratio;n.z+=(p.z-n.z)*ratio;n.y+=(p.y-n.y)*ratio;
      return d;
    }
    return move(n,p,dt,dist(n,p)<4?1.2:2.25);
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
    campGroup.visible=hasClan();
    group.pile=group.pile.filter(item=>state.time<item.storedAt+dayLength*2);
    const night=state.time%dayLength>=420;
    const active=new Set();
    for(const n of all()){
      active.add(n.id);
      if(!cats.has(n.id))cats.set(n.id,makeCat(scene,n.coat,n.eyes));
      const model=cats.get(n.id);
      let walked=0, action='',progress=0;
      n.cool=Math.max(0,(n.cool??0)-dt);
      const f=state.fox;
      const members=group.members.includes(n);
      const foxNear=f&&dist(f,camp)<12&&n.role==='warrior'&&dist(n,camp)<18;
      if(n.hp<=0){action='sleep';progress=1;}
      else if(!members){
        if(!n.wander||dist(n,n.wander)<.5||state.time>(n.wanderUntil??0)){
          n.wander=pick([...nodes.values()].filter(p=>dist(n,p)<9&&dist(n,p)>3))??{x:n.x,z:n.z};
          n.wanderUntil=state.time+14;
        }
        walked=move(n,n.wander,dt,1.35);
      }else if(n.branch!=null&&(!n.leap)&&(n.carry||n.fetchDrop||night||n.task!=='hunt'||!n.hp)){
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
        if(dist(n,f)<1.9&&!n.cool){
          n.cool=.75;n.swipe=.4;f.hp-=20;
          if(f.hp<=0){state.fox=null;tell('武士们赶走了狐狸');}
          else if(!f.cool){hurt(n,10);f.cool=1.5;}
        }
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
            if(dist(n,herbs[index])<1.35)harvest(index);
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
        const ring=[[19,21],[20,15],[26,16],[29,22],[26,28],[19,27]];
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
        climbing:n.climbing,action,progress,sleep:n.sleep});
    }
    for(const [id,model] of cats)if(!active.has(id)){model.remedy?.removeFromParent();remove(model.g);cats.delete(id);}
    for(let i=0;i<herbs.length;i++)herbs[i].model.visible=group.gathered[i]!==today();
    showItems();
  }

  function openPanel(focus){
    const group=state.clan;
    $('clan-name').value=group.name;
    $('clan-count').textContent=`${group.members.length+1} / 10 · 巫医 ${group.members.filter(n=>n.role==='healer').length} / 2`;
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
  $('store-prey').onclick=()=>{if(state.carry&&hasClan()&&at(camp.pile))unload(state);};
  $('gather').onclick=()=>{const i=nearestHerb();if(i>=0){harvest(i);tell('采到了'+herbName(herbs[i].kind));}};
  for(const kind of ['silk','gold'])$('use-'+kind).onclick=()=>{if(treat(state,kind))tell('使用了'+herbName(kind));};

  function hud(drop,yaw){
    const i=nearestHerb(), group=state.clan, loner=closestCat(group.loners), member=closestCat(group.members);
    $('manage-clan').hidden=!hasClan();
    $('manage-clan').textContent=group.name||'族群管理';
    $('near-member').hidden=!member;
    $('offer').hidden=!state.carry||!loner||group.members.length>=9;
    if(loner)$('offer').textContent='赠送给'+loner.name;
    $('carry-prey').hidden=Boolean(state.carry)||!drop;
    $('put-down').hidden=!state.carry||state.heightLive>floor(state.x,state.z)+.6;
    $('store-prey').hidden=!state.carry||!hasClan()||!at(camp.pile)||state.heightLive>.7;
    $('gather').hidden=i<0;
    if(i>=0)$('gather').textContent='采集'+herbName(herbs[i].kind);
    for(const kind of ['silk','gold'])$('use-'+kind).hidden=!group.herbs[kind]||!canTreat(state,kind);
    $('bleeding').hidden=!state.bleeding;
    $('camp-hint').hidden=!hasClan();
    const angle=Math.atan2(camp.x-state.x,camp.z-state.z)-yaw;
    const direction=['↓','↘','→','↗','↑','↖','←','↙'][(Math.round(angle/(Math.PI/4))%8+8)%8];
    $('camp-hint').textContent=at(camp,6)?`${group.name||'族群营地'} · 猎物堆 ${group.pile.length}`:
      `营地 ${Math.round(dist(state,camp))} 米 ${direction}`;
  }

  const takeFromPile=()=>{
    if(state.carry||!hasClan()||!at(camp.pile)||state.heightLive>.7)return null;
    return state.clan.pile.shift()??null;
  };
  const pileFood=()=>hasClan()&&at(camp.pile)&&state.heightLive<.7&&state.clan.pile.length>0;
  return {init,advance,update,hud,take,nearNest,takeFromPile,pileFood};
}
