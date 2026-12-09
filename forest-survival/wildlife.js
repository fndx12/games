import {branchPoint,bushes,den,inBridge,inWater,highGround} from './forest.js?v=3';
import {makeBird,makeMouse,poseCat,posePrey} from './models.js?v=3';

export const mouseCount=6, preyCount=12;
const limit=(value,min,max)=>Math.min(max,Math.max(min,value));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const steer=(actor,target,speed,dt,legal)=>{
  const heading=Math.atan2(target.x-actor.x,target.z-actor.z);
  const travel=Math.min(distance(actor,target),speed*dt);
  for(const offset of [0,.65,-.65,1.2,-1.2]){
    const angle=heading+offset;
    const x=actor.x+Math.sin(angle)*travel,z=actor.z+Math.cos(angle)*travel;
    if(legal(x,z)){
      Object.assign(actor,{x,z,angle});
      return travel;
    }
  }
  return 0;
};

const westTrail=[[-9,35],[-20,31],[-30,24],[-36,10],[-38,0],[-36,-12],[-30,-23],[-19,-31],[-8,-36]];
const eastTrail=[[16,34],[23,32],[29,26],[29,21],[34,18],[37,7],[36,-7],[32,-19],[23,-30],[14,-34]];

export function createWildlife({scene,trees,branches,foxModel,legal,constants}){
  const preyModels=Array.from({length:preyCount},(_,i)=>i<mouseCount?makeMouse(scene,i%2):makeBird(scene,i%2));
  preyModels.forEach(model=>model.g.visible=false);
  const corpses=new Map();
  const animalGround=(x,z)=>legal(x,z)&&!inWater(x,z)&&!den(x,z)&&!inBridge(x,z);
  const foxGround=(x,z)=>legal(x,z)&&!den(x,z)&&(!inWater(x,z)||inBridge(x,z));
  const nightIndex=time=>time%constants.day>=constants.night?Math.floor(time/constants.day):-1;
  let foxStride=0,foxStrike=0;

  function mouseHome(index){
    return (index*5+Math.floor(Math.random()*5))%bushes.length;
  }

  function newPrey(index,now=Date.now()){
    if(index<mouseCount){
      const home=mouseHome(index),{x,z}=bushes[home];
      return {x,z,home,y:highGround(x,z),angle:Math.random()*Math.PI*2,thinkAt:now+3000,readyAt:0};
    }
    const branch=index===mouseCount?0:Math.floor(Math.random()*branches.length),t=.86;
    return {...branchPoint(trees,branches[branch],t),branch,t,angle:branches[branch].angle,
      thinkAt:now+10000+Math.random()*12000,flight:null,readyAt:0};
  }

  function normalize(state){
    if(state.version<2||!Array.isArray(state.prey)){
      const migratedAt=Date.now();
      const legacy=state.prey;
      state.prey=preyModels.map((_,i)=>{
        const p=newPrey(i,migratedAt);
        if(legacy?.[i]?.wait>0)p.readyAt=migratedAt+legacy[i].wait*1000;
        return p;
      });
      state.drops=[];
      // An old daytime fox never carries over into V2. Night eligibility
      // is evaluated once the first time that old file is resumed at night.
      state.fox=null;
      state.foxNight=-1;
      state.version=2;
    }
    if(state.prey.length!==preyCount){
      const old=state.prey;
      state.prey=preyModels.map((_,i)=>(i<2?old[i]:i>=mouseCount&&i<mouseCount+2?old[i-mouseCount+2]:null)??newPrey(i));
    }
    state.drops??=[];
    foxStride=0;
    foxStrike=0;
    for(const model of corpses.values())scene.remove(model.g);
    corpses.clear();
    foxModel.g.visible=false;
    for(const model of preyModels)model.g.visible=false;
    for(let i=0;i<state.prey.length;i++)placePrey(state.prey[i],i,0,false);
    updateDrops(state,Date.now());
  }

  function placePrey(p,i,time,moving){
    const model=preyModels[i];
    model.g.visible=!p.readyAt;
    model.g.position.set(p.x,p.y,p.z);
    model.g.rotation.y=p.angle;
    posePrey(model,i<mouseCount?'mouse':'bird',time,moving,Boolean(p.flight));
  }

  function updateMouse(p,i,cat,dt,now){
    const detected=cat.height-(cat.ground??0)<1.15&&!cat.hidden&&distance(p,cat)<(cat.stealth?1:4);
    if(detected){
      const angle=Math.atan2(p.x-cat.x,p.z-cat.z);
      p.fleeAt=now+1100;
      p.target={x:p.x+Math.sin(angle)*6,z:p.z+Math.cos(angle)*6};
    }else if(!p.target||now>=p.thinkAt||distance(p,p.target)<.22){
      const shrub=bushes[p.home];
      // Infrequent trips into the clearing. They still return to cover.
      const clearing=i===0&&!p.clearing&&Math.random()<.10;
      p.clearing=clearing;
      if(clearing)p.target={x:-5+Math.random()*4,z:-2+Math.random()*4};
      else{
        const angle=Math.random()*Math.PI*2,r=.25+Math.random()*shrub.r*1.55;
        p.target={x:shrub.x+Math.sin(angle)*r,z:shrub.z+Math.cos(angle)*r};
      }
      p.thinkAt=now+(clearing?24000:4400+Math.random()*5400);
    }
    const moved=steer(p,p.target,now<(p.fleeAt??0)?3:.35,dt,animalGround);
    p.y=highGround(p.x,p.z);
    return moved>0;
  }

  function updateBird(p,cat,dt,now){
    if(!p.flight){
      const aboveGround=cat.height>1.8;
      const dist=Math.hypot(p.x-cat.x,p.y-cat.height,p.z-cat.z);
      // The exposed end of a branch is sensitive to approaching movement.
      // At the trunk, players have room to step onto the branch and crouch.
      const awareness=cat.stealth?.76:cat.atTrunk?1.55:3.5;
      const threatened=aboveGround&&!cat.hidden&&dist<awareness;
      p.startledFor=threatened?(p.startledFor??0)+dt:0;
      if(now>=p.thinkAt||p.startledFor>(cat.stealth?.16:.46)){
        const options=branches.filter(b=>b.id!==p.branch&&(threatened||b.tree!==branches[p.branch].tree||Math.random()<.6));
        const target=options[Math.floor(Math.random()*options.length)];
        const to=branchPoint(trees,target,.86);
        p.flight={from:{x:p.x,y:p.y,z:p.z},to,branch:target.id,progress:0};
        p.startledFor=0;
        p.angle=Math.atan2(to.x-p.x,to.z-p.z);
      }else{
        const direction=p.perchDirection??1;
        const next=p.t+direction*.35*dt/branches[p.branch].length;
        if(next<.68||next>.94)p.perchDirection=-direction;
        p.t=limit(next,.68,.94);
        Object.assign(p,branchPoint(trees,branches[p.branch],p.t));
        p.angle=branches[p.branch].angle+(p.perchDirection===-1?Math.PI:0);
        p.y+=Math.max(0,Math.sin(now*.0037+p.branch))**12*.065;
        return;
      }
    }
    const flight=p.flight;
    const {from,to}=flight;
    // Rise above the crowns for inter-tree travel, then settle directly on a branch.
    const rise=branches[flight.branch].tree===branches[p.branch].tree?2.6:Math.max(4,13.5-(from.y+to.y)*.5);
    const verticalSlope=to.y-from.y+rise*Math.PI*Math.cos(flight.progress*Math.PI);
    const tangent=Math.hypot(to.x-from.x,to.z-from.z,verticalSlope);
    flight.progress=Math.min(1,flight.progress+3*dt/Math.max(1,tangent));
    const t=flight.progress;
    p.x=from.x+(to.x-from.x)*t;
    p.z=from.z+(to.z-from.z)*t;
    p.y=from.y+(to.y-from.y)*t+Math.sin(t*Math.PI)*rise;
    if(t===1){
      p.branch=flight.branch;p.t=.86;p.flight=null;
      p.thinkAt=now+22000+Math.random()*14000;
    }
  }

  function updateDrops(state,now){
    state.drops=state.drops.filter(drop=>now<drop.expiresAt);
    const active=new Set();
    for(const drop of state.drops){
      active.add(drop.id);
      if(!corpses.has(drop.id)){
        const model=drop.kind==='mouse'?makeMouse(scene,drop.index):makeBird(scene,drop.index%2);
        posePrey(model,drop.kind,0,false);
        corpses.set(drop.id,model);
      }
      const {g}=corpses.get(drop.id);
      const elapsed=Math.max(0,(now-drop.caughtAt)/1000);
      const y=Math.max(drop.floor,drop.y-4.5*elapsed**2);
      const falling=y>drop.floor;
      // Once it lands, keep its recognizable shape still at the landing point.
      g.position.set(drop.x,y+(falling?0:drop.kind==='mouse'?.17:.19),drop.z);
      g.rotation.set(falling?-.6-4*elapsed:-.12,drop.angle,falling?1.5*elapsed:1.53,'YXZ');
    }
    for(const [id,model] of corpses){
      if(active.has(id))continue;
      scene.remove(model.g);
      // The shared paint material stays alive; each corpse owns its geometry.
      model.g.traverse(child=>child.geometry?.dispose());
      corpses.delete(id);
    }
  }

  function targetPrey(state,cat){
    if(!cat.stealth||cat.climbing)return null;
    const available=state.prey.map((p,index)=>({p,index,d:distance(p,cat)}))
      .filter(({p,index,d})=>!p.readyAt&&!p.flight&&d<2.5&&Math.abs(p.y-cat.height)<1.05&&
        (index<mouseCount?cat.height-(cat.ground??0)<.5:cat.branch===p.branch)).sort((a,b)=>a.d-b.d);
    return available[0]??null;
  }
  function catchPrey(state,cat,now,expected){
    const target=targetPrey(state,cat);
    if(!target||(expected!==undefined&&target.index!==expected))return null;
    const {p,index}=target;
    const kind=index<mouseCount?'mouse':'bird';
    const floor=inBridge(p.x,p.z)?.24:highGround(p.x,p.z);
    const drop={id:`${index}-${now}`,index,kind,x:p.x,z:p.z,y:p.y,floor,angle:p.angle,
      caughtAt:now,expiresAt:now+300000};
    state.drops.push(drop);
    p.readyAt=now+constants.respawn*1000;
    preyModels[index].g.visible=false;
    return drop;
  }

  function edible(state,cat,now){
    if(cat.climbing||cat.height-(cat.ground??0)>.65)return null;
    return state.drops.filter(drop=>now<drop.expiresAt&&now>=drop.caughtAt+1000*Math.sqrt(Math.max(0,drop.y-drop.floor)/4.5))
      .map(drop=>({drop,d:distance(drop,cat)})).sort((a,b)=>a.d-b.d).find(item=>item.d<1.9)?.drop;
  }

  function updateFox(state,cat,dt,time){
    const night=nightIndex(state.time);
    if(night<0)state.fox=null;
    else if(state.foxNight!==night){
      state.foxNight=night;
      state.fox=null;
      if(Math.random()<.30){
        const all=[...westTrail,...eastTrail].map(([x,z],i)=>({x,z,side:i<westTrail.length?0:1}));
        const options=all.filter(p=>Math.hypot(p.x,p.z)>17&&distance(p,cat)>13&&foxGround(p.x,p.z));
        const p=options[Math.floor(Math.random()*options.length)];
        if(p)state.fox={...p,hp:100,angle:0,step:0,mode:'patrol',cool:0};
      }
    }
    const f=state.fox;
    foxModel.g.visible=Boolean(f);
    if(!f)return;
    const trail=f.side?eastTrail:westTrail;
    const d=distance(f,cat);
    const shelter=cat.climbing||cat.height-(cat.ground??0)>.7||cat.hidden||den(cat.x,cat.z);
    const spotted=!shelter&&d<(cat.stealth?3:5.5);
    if(f.mode==='chase'&&(shelter||d>8.5))f.mode='return';
    if(spotted)f.mode='chase';
    let moved=0;
    f.cool=Math.max(0,f.cool-dt);
    foxStrike=Math.max(0,foxStrike-dt);
    if(f.mode==='chase'){
      f.angle=Math.atan2(cat.x-f.x,cat.z-f.z);
      if(d>1.4)moved=steer(f,cat,constants.foxSpeed,dt,foxGround);
      else if(!f.cool){
        state.hp=Math.max(0,state.hp-10);if(state.hp<30)state.bleeding=true;f.cool=1.5;foxStrike=.4;
      }
    }else{
      if(f.mode==='return'||!f.hasPatrolTarget){
        f.step=trail.reduce((closest,[x,z],i)=>distance(f,{x,z})<distance(f,{x:trail[closest][0],z:trail[closest][1]})?i:closest,0);
        f.hasPatrolTarget=true;
        f.mode='patrol';
      }
      const [x,z]=trail[f.step];
      moved=steer(f,{x,z},constants.foxSpeed,dt,foxGround);
      if(distance(f,{x,z})<.36||!moved){
        const direction=f.direction??1;
        const next=f.step+direction;
        if(next<0||next===trail.length)f.direction=-direction;
        f.step+=f.direction??1;
      }
    }
    if(moved)foxStride+=moved;
    foxModel.g.position.set(f.x,inBridge(f.x,f.z)?.24:highGround(f.x,f.z),f.z);
    foxModel.g.rotation.y=f.angle;
    poseCat(foxModel,{time,distance:moved?foxStride:0,action:foxStrike?'attack':'',progress:1-foxStrike/.4});
  }

  function update(state,cat,dt,now,time){
    state.prey.forEach((p,i)=>{
      if(p.readyAt&&p.readyAt<=now)p=state.prey[i]=newPrey(i,now);
      let moved=false;
      if(!p.readyAt){
        if(i<mouseCount)moved=updateMouse(p,i,cat,dt,now);
        else updateBird(p,cat,dt,now);
      }
      placePrey(p,i,time,moved);
    });
    updateDrops(state,now);
    updateFox(state,cat,dt,time);
  }
  return {newPrey,normalize,update,catchPrey,edible,targetPrey};
}
