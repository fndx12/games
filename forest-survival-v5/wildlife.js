import {preyInSeason} from './seasons.js';
import {branchPoint,bushes,den,inBridge,inWater,highGround,blockWater,waterFloor,river} from './forest.js?v=5';
import {makeAnimal,poseCat,poseAnimal} from './models.js?v=5';
import {centerZ,lakeRadius,islandRadius,distanceFromCenter,plunge,regionAt,deepWater,marshPools} from './regions.js?v=5';
import {gameClock} from './saves.js?v=5';

export const mouseCount=6, preyCount=28;
export const preyKind=i=>i<6||i===24||i===25?'mouse':i<12||i>=26?'bird':i<16?'rabbit':i<20?'frog':'fish';
export const preyNames={mouse:'老鼠',bird:'小鸟',rabbit:'兔子',frog:'青蛙',fish:'鱼'};
const rabbitHomes=[[57,37],[70,49],[74,61],[57,72]];
const frogHomes=[[-17,108.5],[24,109.5],[-11,132.3],[26,128.5]];
const fishHomes=[[0,centerZ-lakeRadius+.8],[lakeRadius-.8,centerZ],[river(4),4],[plunge.x+plunge.rx-.7,plunge.z]];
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

const westTrail=[[-32,19],[-36,10],[-38,0],[-36,-12],[-30,-18],[-19,-22],[-8,-24]];
const eastTrail=[[25,27],[29,24],[29,21],[34,18],[37,7],[36,-7],[32,-19],[23,-23],[14,-24]];

export function createWildlife({scene,trees,branches,foxModel,legal,constants}){
  const preyModels=Array.from({length:preyCount},(_,i)=>makeAnimal(scene,preyKind(i),i));
  preyModels.forEach(model=>model.g.visible=false);
  const corpses=new Map();
  const animalGround=(x,z)=>legal(x,z)&&!blockWater(x,z)&&!den(x,z)&&!inBridge(x,z);
  const foxGround=(x,z)=>distanceFromCenter(x,z)>=islandRadius&&legal(x,z)&&!den(x,z)&&!blockWater(x,z);
  const nightIndex=time=>time%constants.day>=constants.night?Math.floor(time/constants.day):-1;
  let foxStride=0,foxStrike=0;

  function mouseHome(index){
    return (index*5+Math.floor(Math.random()*5))%bushes.length;
  }

  function newPrey(index,now=0){
    if(preyKind(index)==='mouse'){
      const home=index>=24?index-24:4+mouseHome(index)%(bushes.length-4),{x,z}=bushes[home];
      return {x,z,home,y:highGround(x,z),angle:Math.random()*Math.PI*2,thinkAt:now+3000,readyAt:0};
    }
    const kind=preyKind(index);
    if(kind!=='bird'){
      const homes=kind==='rabbit'?rabbitHomes:kind==='frog'?frogHomes:fishHomes;
      const [x,z]=homes[index%4];
      return {x,z,home:{x,z},y:kind==='fish'?-.31:Math.max(-.4,highGround(x,z)),
        angle:Math.random()*6.28,readyAt:0,thinkAt:0};
    }
    const branch=index>=26?branches.length-3+(index-26):index===mouseCount?0:Math.floor(Math.random()*(branches.length-3)),t=.86;
    return {...branchPoint(trees,branches[branch],t),branch,t,angle:branches[branch].angle,
      thinkAt:now+10000+Math.random()*12000,flight:null,readyAt:0};
  }

  function normalize(state){
    if(state.version<2||!Array.isArray(state.prey)){
      const migratedAt=gameClock(state);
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

    }
    if(state.prey.length!==preyCount){
      const old=state.prey;
      state.prey=preyModels.map((_,i)=>(old.length>=12?old[i]:
        i<2?old[i]:i>=mouseCount&&i<mouseCount+2?old[i-mouseCount+2]:null)??newPrey(i,gameClock(state)));
    }
    for(let i=0;i<state.prey.length;i++){
      const p=state.prey[i],kind=preyKind(i);
      if((kind==='mouse'&&(!bushes[p.home]||blockWater(p.x,p.z)||(i>=24)!==(p.home<4)))||
         (kind==='bird'&&!branches[p.branch])||(i>=12&&!p.home)){
        state.prey[i]={...newPrey(i,gameClock(state)),readyAt:p.readyAt||0};
      }else if(kind==='bird'&&!p.flight){
        Object.assign(p,branchPoint(trees,branches[p.branch],p.t??.86));
      }
    }
    state.drops??=[];
    foxStride=0;
    foxStrike=0;
    for(const model of corpses.values())scene.remove(model.g);
    corpses.clear();
    foxModel.g.visible=false;
    for(const model of preyModels)model.g.visible=false;
    for(let i=0;i<state.prey.length;i++)placePrey(state.prey[i],i,0,false);
    updateDrops(state,gameClock(state));
  }

  function placePrey(p,i,time,moving,viewer){
    const model=preyModels[i];
    model.g.visible=!p.readyAt&&(!viewer||distance(p,viewer)<52);
    if(!model.g.visible)return;
    model.g.position.set(p.x,p.y,p.z);
    model.g.rotation.y=p.angle;
    poseAnimal(model,preyKind(i),time,moving,Boolean(p.flight));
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
    const moved=steer(p,p.target,now<(p.fleeAt??0)?3:.35,dt,(x,z)=>animalGround(x,z)&&
      (i>=24?distanceFromCenter(x,z)<islandRadius:distanceFromCenter(x,z)>=islandRadius));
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
        const options=branches.filter(b=>b.id!==p.branch&&(b.tree===trees.length-1)===(branches[p.branch].tree===trees.length-1)&&(threatened||b.tree!==branches[p.branch].tree||Math.random()<.6));
        const target=options[Math.floor(Math.random()*options.length)]??branches[p.branch];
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
        const model=makeAnimal(scene,drop.kind,drop.index);
        poseAnimal(model,drop.kind,0,false);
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

  function updateRegional(p,i,cat,dt,now){
    const kind=preyKind(i),home=p.home;
    if(kind==='fish'){
      const a=now*.00062+i, radius=i===22?.53:.63;
      const x=home.x+Math.cos(a)*radius,z=home.z+Math.sin(a)*radius;
      if(inWater(x,z)){p.x=x;p.z=z;}
      p.y=Math.max(waterFloor(p.x,p.z)+.075,-.30+Math.cos(a*.51)*.065);
      p.angle=-a;return true;
    }
    const distanceToCat=distance(p,cat);
    const threatened=!cat.hidden&&distanceToCat<(cat.stealth?.9:kind==='rabbit'?6.8:4.4);
    if(threatened){
      const away=Math.atan2(p.x-cat.x,p.z-cat.z);
      p.fleeAt=now+1400;
      const [poolX,poolZ]=marshPools[i%4];
      p.target=kind==='frog'?{x:poolX,z:poolZ}:{x:p.x+Math.sin(away)*9,z:p.z+Math.cos(away)*9};
    }else if(!p.target||now>=p.thinkAt||distance(p,p.target)<.5){
      const a=Math.random()*6.28,r=kind==='rabbit'?4+Math.random()*6:1+Math.random()*3;
      p.target={x:home.x+Math.cos(a)*r,z:home.z+Math.sin(a)*r};
      p.thinkAt=now+2400+Math.random()*4800;
    }
    const actual=steer(p,p.target,now<(p.fleeAt??0)?(kind==='rabbit'?6.05:3.2):1.2,dt,
      (x,z)=>legal(x,z)&&(kind==='frog'?regionAt(x,z)==='marsh'&&(now<(p.fleeAt??0)||!deepWater(x,z)||deepWater(p.x,p.z)):
        regionAt(x,z)==='grass'&&!inWater(x,z)));
    p.y=kind==='frog'?Math.max(-.22,highGround(p.x,p.z)):highGround(p.x,p.z);
    return actual>.001;
  }

  function targetPrey(state,cat,fishing=false,expected){
    if(cat.climbing||fishing&&cat.height<-.38)return null;
    const byDistance=state.prey.map((p,index)=>({p,index,d:distance(p,cat)}))
      .filter(({p,index,d})=>{
        if(!preyInSeason(index,state.season)||p.readyAt||p.flight||d>=(fishing?2.35:2.5)||(expected!==undefined&&index!==expected))return false;
        const kind=preyKind(index);
        if(fishing)return kind==='fish'&&cat.height<1.2;
        if(kind==='fish'||!cat.stealth&&!(kind==='rabbit'&&cat.running))return false;
        if(Math.abs(p.y-cat.height)>1.12)return false;
        return kind==='bird'?cat.branch===p.branch:cat.height-(cat.ground??0)<.65;
      });
    return byDistance.sort((a,b)=>a.d-b.d)[0]??null;
  }

  function catchPrey(state,cat,now,expected,fishing=false){
    const target=targetPrey(state,cat,fishing,expected);
    if(!target)return null;
    const {p,index}=target,kind=preyKind(index);
    const landing=kind==='fish'?cat:p;
    const x=landing.x,z=landing.z;
    const floor=inBridge(x,z)?.24:inWater(x,z)?-.05:highGround(x,z);
    const drop={id:`${index}-${now}`,index,kind,x,z,y:kind==='fish'?floor:p.y,floor,angle:p.angle,
      caughtAt:now,expiresAt:now+300000};
    state.drops.push(drop);
    p.readyAt=now+(index<12||index>=24?constants.respawn:180)*1000;
    preyModels[index].g.visible=false;
    return drop;
  }

  function edible(state,cat,now){
    if(cat.climbing||cat.height<-.38||!inWater(cat.x,cat.z)&&cat.height-(cat.ground??0)>.65)return null;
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
    if(state.fox&&distanceFromCenter(state.fox.x,state.fox.z)<islandRadius)state.fox=null;
    const f=state.fox;
    foxModel.g.visible=Boolean(f);
    if(!f)return;
    const trail=f.side?eastTrail:westTrail;
    const d=distance(f,cat);
    const shelter=distanceFromCenter(cat.x,cat.z)<islandRadius||cat.climbing||cat.height-(cat.ground??0)>.7||cat.hidden||den(cat.x,cat.z);
    const spotted=!shelter&&d<(cat.stealth?3:5.5)&&(state.mode!=='explore'||f.provoked);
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
      const [x,z]=trail[f.step%trail.length]??trail[0];
      f.step=(f.step??0)%trail.length;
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
    const nearbyCats=[cat,...(state.clan?.members??[]).filter(n=>n.hp>0).map(n=>({
      x:n.x,z:n.z,height:n.y??0,ground:highGround(n.x,n.z),stealth:n.task==='hunt'&&n.talent!=='run',
      atTrunk:n.climbing,hidden:false
    }))];
    state.prey.forEach((p,i)=>{
      if(!preyInSeason(i,state.season)){preyModels[i].g.visible=false;return;}
      if(p.readyAt&&p.readyAt<=now)p=state.prey[i]=newPrey(i,now);
      let moved=false;
      if(!p.readyAt){
        const kind=preyKind(i), d=actor=>Math.hypot(p.x-actor.x,p.y-actor.height,p.z-actor.z);
        const observer=kind==='fish'?cat:nearbyCats.reduce((nearest,actor)=>d(actor)<d(nearest)?actor:nearest,cat);
        if(kind==='mouse')moved=updateMouse(p,i,observer,dt,now);
        else if(kind==='bird')updateBird(p,observer,dt,now);
        else moved=updateRegional(p,i,observer,dt,now);
      }
      placePrey(p,i,time,moved,cat);
    });
    updateDrops(state,now);
    updateFox(state,cat,dt,time);
  }
  return {newPrey,normalize,update,catchPrey,edible,targetPrey};
}
