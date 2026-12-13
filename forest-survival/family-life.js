export const daySeconds=600;
export const stageNames={kit:'幼猫',apprentice:'学徒',adult:'成年猫',elder:'长老'};
export const bodySize={kit:.46,apprentice:.74,adult:1,elder:.96};
export const dayOf=state=>Math.floor(state.time/daySeconds);
const choose=list=>list[Math.floor(Math.random()*list.length)];
const names=['松','叶','溪','苔','霜','羽','星','柳'];

export function initCat(cat,day){
  cat.sex??=choose(['female','male']);
  cat.stage??='adult';
  cat.stageDay??=day;
  cat.affection??={};
}

export function affection(a,b){
  return a.affection?.[b.id]??0;
}

export function socialize(a,b,points){
  a.affection??={};b.affection??={};
  const value=Math.min(100,affection(a,b)+points);
  a.affection[b.id]=value;
  b.affection[a.id]=value;
  return value;
}

export function eligiblePair(a,b){
  const closeFamily=a.parents?.includes(b.id)||b.parents?.includes(a.id)||
    a.parents?.some(id=>b.parents?.includes(id));
  return !closeFamily&&a.stage==='adult'&&b.stage==='adult'&&a.sex!==b.sex&&!a.mate&&!b.mate&&affection(a,b)>=80;
}

export function pair(a,b){
  if(!eligiblePair(a,b))return false;
  a.mate=b.id;b.mate=a.id;
  return true;
}

export function startPregnancy(a,b,day){
  if(a.mate!==b.id||b.mate!==a.id||a.stage!=='adult'||b.stage!=='adult'||a.sex===b.sex)return false;
  const mother=a.sex==='female'?a:b;
  if(mother.dueDay!=null||day<(mother.nextPregnancyDay??0))return false;
  const father=mother===a?b:a;
  mother.dueDay=day+5;
  mother.coparent={id:father.id,coat:father.coat,eyes:father.eyes,talent:father.talent,talents:father.talents};
  return true;
}

export function updateFamily(state,home,notify){
  const group=state.clan,day=dayOf(state);
  const family=[state,...group.members,...group.loners.filter(n=>n.stage!=='kit')];
  const newborns=[];
  const departing=new Set(),dead=new Set();
  for(const cat of family){
    initCat(cat,day);
    const mate=family.find(other=>other.id===cat.mate);
    if(cat.dueDay!=null&&day>=cat.dueDay){
      const count=1+Math.floor(Math.random()*3);
      const parent=mate??cat.coparent??cat;
      for(let i=0;i<count;i++){
        const stem=choose(names);
        const talentParent=choose([cat,parent]);
        newborns.push({id:'kit-'+(group.nextKit=(group.nextKit??0)+1),name:'小'+stem,stem,
          coat:cat.coat,inheritedCoat:parent.coat,eyes:choose([cat.eyes,parent.eyes]),
          talent:talentParent.talent??choose(talentParent.talents??['tree']),
          parents:[cat.id,parent.id],sex:choose(['female','male']),
          stage:'kit',stageDay:day,role:'juvenile',task:'rest',hp:100,hunger:100,
          x:home.x+.45*i,z:home.z,angle:0});
      }
      delete cat.dueDay;delete cat.coparent;
      cat.nextPregnancyDay=day+15;
      notify(cat.name+' 生下了 '+count+' 只幼猫');
    }
    if(cat===state)continue;
    const elapsed=day-cat.stageDay;
    if(cat.stage==='kit'&&elapsed>=5){
      Object.assign(cat,{stage:'apprentice',stageDay:day,name:cat.stem+'爪'});
      notify(cat.name+' 成为了学徒');
    }else if(cat.stage==='apprentice'&&elapsed>=15){
      if(state.mode==='clan')cat.readyToPromote=true;
      else{
        Object.assign(cat,{stage:'adult',stageDay:day,role:null,name:cat.stem+'风'});
        departing.add(cat.id);
        group.loners.push(cat);
        notify(cat.name+' 已成年，离开了住所');
      }
    }else if(cat.stage==='adult'&&elapsed>=120){
      Object.assign(cat,{stage:'elder',stageDay:day,elderEnd:day+30+Math.floor(Math.random()*31),task:'rest'});
    }else if(cat.stage==='elder'&&day>=cat.elderEnd){
      departing.add(cat.id);dead.add(cat.id);
      notify(cat.name+' 安静地离世了');
    }
  }
  if(departing.size){
    group.members=group.members.filter(cat=>!departing.has(cat.id));
    group.loners=group.loners.filter(cat=>!dead.has(cat.id));
    for(const cat of [state,...group.members])if(departing.has(cat.mate))delete cat.mate;
  }
  group.members.push(...newborns);
}
