import {makeAnimal,poseAnimal} from './models.js?v=5';
import {den,highGround,blockWater,bushAt} from './forest.js?v=5';
import {regionAt,distanceFromCenter,islandRadius} from './regions.js?v=5';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ranges={
  badger:{region:'forest',hp:150,damage:20,spots:[[-31,11],[-22,-18],[21,-14],[26,15],[-30,23],[15,-21]]},
  eagle:{region:'mountain',hp:80,damage:15,spots:[[-66,37],[-72,77],[-62,96],[-81,59],[-54,80]]}
};
export function createPredators(scene,legal,day,night){
  const models=Object.fromEntries(Object.keys(ranges).map(kind=>[kind,makeAnimal(scene,kind)]));
  for(const model of Object.values(models))model.g.visible=false;
  function init(state){
    state.predators??={};
    for(const kind of Object.keys(ranges))models[kind].g.visible=false;
  }
  function update(state,cat,dt,animationTime){
    const dayIndex=Math.floor(state.time/day),dark=state.time%day>=night;
    for(const [kind,spec] of Object.entries(ranges)){
      const eligibility=kind==='badger'?dark:!dark;
      const slot=state.predators[kind]??={day:-1,animal:null};
      if(!eligibility)slot.animal=null;
      else if(slot.day!==dayIndex){
        slot.day=dayIndex;
        const spawn=spec.spots.map(([x,z])=>({x,z})).filter(p=>dist(p,cat)>18&&regionAt(p.x,p.z)===spec.region&&
          (kind==='eagle'||legal(p.x,p.z)&&!blockWater(p.x,p.z)));
        if(Math.random()<.30&&spawn.length){
          const home=spawn[Math.floor(Math.random()*spawn.length)];
          slot.animal={...home,home,kind,hp:spec.hp,cool:0,phase:0,y:kind==='eagle'?18:highGround(home.x,home.z)};
        }
      }
      const a=slot.animal,model=models[kind];
      model.g.visible=Boolean(a);
      if(!a)continue;
      const concealed=den(cat.x,cat.z)||cat.hidden||Boolean(bushAt(cat.x,cat.z)&&kind==='eagle'&&cat.stealth);
      if(distanceFromCenter(a.x,a.z)<islandRadius){slot.animal=null;model.g.visible=false;continue;}
      const inRegion=regionAt(cat.x,cat.z)===spec.region;
      const d=dist(a,cat);
      a.cool=Math.max(0,a.cool-dt);
      a.phase+=dt;
      if(kind==='eagle'){
        if(!concealed&&inRegion&&d<14&&a.cool===0&&(state.mode!=='explore'||a.provoked))a.diving=true;
        if(concealed||!inRegion)a.diving=false;
        const aim=a.diving?cat:{x:a.home.x+Math.sin(a.phase*.5)*7,z:a.home.z+Math.cos(a.phase*.5)*7};
        const previous={x:a.x,z:a.z};
        fly(a,aim,a.diving?9:5,dt);
        if(distanceFromCenter(a.x,a.z)<islandRadius)Object.assign(a,previous,{diving:false});
        const pass=a.phase%23;
        const lowPass=state.mode==='explore'&&!a.provoked&&pass>14&&pass<20;
        const altitude=a.diving?cat.height+.7:lowPass?highGround(a.x,a.z)+1.45:
          Math.max(10,highGround(a.x,a.z)+9);
        a.y+=Math.max(-dt*10,Math.min(dt*10,altitude-a.y));
        if(a.diving&&d<1.8&&Math.abs(a.y-cat.height)<1.35){
          damage(state,15);a.cool=3;a.diving=false;
        }
      }else{
        const chase=!concealed&&inRegion&&cat.height-(cat.ground??0)<.8&&d<8&&(state.mode!=='explore'||a.provoked);
        const aim=chase?cat:{x:a.home.x+Math.sin(a.phase*.27)*5,z:a.home.z+Math.cos(a.phase*.27)*5};
        const angle=Math.atan2(aim.x-a.x,aim.z-a.z);
        for(const shift of [0,.55,-.55,1.2,-1.2]){
          const x=a.x+Math.sin(angle+shift)*2.45*dt,z=a.z+Math.cos(angle+shift)*2.45*dt;
          if(legal(x,z)&&regionAt(x,z)===spec.region&&!blockWater(x,z)&&!den(x,z)){
            if(!chase||d>1.55)Object.assign(a,{x,z,angle:angle+shift});
            break;
          }
        }
        a.y=highGround(a.x,a.z);
        if(chase&&d<1.75&&a.cool===0){damage(state,20);a.cool=1.7;}
      }
      model.g.position.set(a.x,a.y,a.z);model.g.rotation.y=a.angle??0;
      model.g.rotation.x=kind==='eagle'&&a.diving?.35:0;
      poseAnimal(model,kind,animationTime,true,kind==='eagle');
    }
  }
  function strike(state,cat){
    const candidate=Object.values(state.predators??{}).map(p=>p.animal)
      .filter(a=>a&&dist(a,cat)<2.3&&Math.abs(a.y-cat.height)<(a.kind==='eagle'?3.1:1.3))
      .sort((a,b)=>dist(a,cat)-dist(b,cat))[0];
    if(!candidate)return null;
    candidate.hp-=20;candidate.provoked=true;
    if(candidate.kind==='eagle')candidate.cool=0;
    if(candidate.hp<=0){
      state.predators[candidate.kind].animal=null;
      models[candidate.kind].g.visible=false;
    }
    return candidate;
  }
  return {init,update,strike};
}
function fly(a,p,speed,dt){
  const angle=Math.atan2(p.x-a.x,p.z-a.z);
  const move=Math.min(dist(a,p),speed*dt);
  a.x+=Math.sin(angle)*move;a.z+=Math.cos(angle)*move;a.angle=angle;
}
function damage(cat,amount){
  cat.hp=Math.max(0,cat.hp-amount);
  if(cat.hp<30)cat.bleeding=true;
}
