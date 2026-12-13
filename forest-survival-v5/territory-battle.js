import * as T from '../forest-survival/three.module.js';
import {makeCat,poseCat} from './models.js?v=5';
import {regionAt,distanceFromCenter,lakeRadius,camps} from './regions.js?v=5';
import {highGround} from './forest.js?v=5';

const actions={claw:'爪击',pounce:'扑击',dodge:'闪避',escape:'逃跑'};
const pick=items=>items[Math.floor(Math.random()*items.length)];
export const maxHealth=cat=>100+5*((cat.level??1)-1);

export function battleTalent(cat,region){
  const talents=cat.talents??[cat.talent];
  if(talents.includes('run'))return 'run';
  return {forest:'tree',mountain:'rock',marsh:'swim'}[region]&&
    talents.find(t=>t==={forest:'tree',mountain:'rock',marsh:'swim'}[region]);
}
export function gainBattleExperience(cat){
  cat.level??=1;
  cat.battleXP??=0;
  if(cat.level>=10)return;
  cat.battleXP+=20;
  if(cat.battleXP>=100){cat.level++;cat.battleXP-=100;cat.hp=Math.min(maxHealth(cat),cat.hp+5);}
}
export function battleStrike(actor,target,action,region,random=Math.random){
  if(action==='escape')return {escape:random()<.8};
  if(action==='dodge'){actor.dodging=true;return {dodge:true};}
  const talent=battleTalent(actor,region);
  const targetTalent=battleTalent(target,region);
  let dodged=false;
  if(target.dodging){
    const bonus=targetTalent==='run'||targetTalent==='swim'&&region==='marsh'||targetTalent==='rock'&&region==='mountain';
    dodged=random()<(bonus?.9:.8);
    target.dodging=false;
  }
  const hit=action==='claw'||talent==='tree'&&region==='forest'?.9:.7;
  if(dodged||random()>=hit)return {damage:0};
  const damage=(action==='claw'?10:30)+2*((actor.level??1)-1);
  target.hp=Math.max(0,target.hp-damage);
  return {damage};
}

export function makeTerritoryBattle({renderer,tell,save}){
  const $=id=>document.getElementById(id), dialog=$('territory-battle');
  const arena=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,80);
  arena.background=new T.Color('#546f61');
  arena.fog=new T.Fog('#546f61',16,35);
  camera.position.set(0,4.8,12);camera.lookAt(0,.65,0);
  arena.add(new T.HemisphereLight('#fff5d0','#6e7165',2.2));
  const sun=new T.DirectionalLight('#ffe3b0',2.1);
  sun.position.set(-4,10,3);arena.add(sun);
  const ground=new T.Mesh(new T.CircleGeometry(24,32),new T.MeshStandardMaterial({color:'#637a50'}));
  ground.rotation.x=-Math.PI/2;arena.add(ground);
  let state=null,models=new Map(),animation=null,battle=null,nextAt=0,selection=[];
  const sync=()=>{state.clan.battle=battle;};
  function clear(){
    for(const v of models.values()){
      v.g.removeFromParent();
      v.g.traverse(item=>{item.geometry?.dispose();if(item.material&&!item.material.vertexColors)item.material.dispose();});
    }
    models.clear();animation=null;
  }
  const fighters=()=>[state,...state.clan.members];
  const team=side=>side==='enemy'?battle.enemies:battle.team.map(id=>fighters().find(cat=>cat.id===id)).filter(Boolean);
  const eligible=cat=>cat.hp>0&&(cat===state||cat.stage==='apprentice'||cat.stage==='adult'&&cat.role==='warrior');
  const living=side=>team(side).filter(cat=>cat.hp>0);
  const currentActor=()=>battle.order?.[battle.cursor];
  function refreshModels(){
    clear();
    for(const side of ['ally','enemy']){
      team(side).forEach((cat,i)=>{
        const model=makeCat(arena,cat.coat,cat.eyes,false,cat.inheritedCoat);
        model.g.position.set((side==='ally'?-1:1)*(2.05+i*.35),0,(i-1)*1.65);
        model.g.rotation.y=side==='ally'?Math.PI/2:-Math.PI/2;
        if(cat.stage==='apprentice')model.g.scale.setScalar(.74);
        models.set(cat.id,model);
      });
    }
  }
  function nextRound(){
    for(const cat of [...team('ally'),...team('enemy')])cat.dodging=Boolean(cat.dodging);
    battle.order=[...living('ally').map(cat=>({id:cat.id,side:'ally'})),...living('enemy').map(cat=>({id:cat.id,side:'enemy'}))]
      .map(turn=>({...turn,initiative:(battleTalent(team(turn.side).find(cat=>cat.id===turn.id),battle.region)==='run'?10:0)+Math.random()}))
      .sort((a,b)=>b.initiative-a.initiative);
    battle.cursor=0;
  }
  function updatePanel(){
    if(!battle)return;
    const picking=battle.phase==='selection';
    $('battle-team-select').hidden=!picking;
    $('battle-begin').hidden=!picking;
    $('battle-actions').hidden=battle.phase!=='combat';
    $('battle-result').hidden=!['won','lost','escaped'].includes(battle.phase);
    $('battle-release').textContent=battle.phase==='won'?'放走其余独行猫':'返回领地';
    $('battle-recruit').hidden=battle.phase!=='won'||!battle.enemies.some(cat=>!cat.recruited&&!cat.escaped)||state.clan.members.length>=19||
      !state.carry&&!state.clan.pile.length;
    $('battle-status').textContent=battle.message;
    $('battle-save').disabled=Boolean(animation);
    $('battle-auto').checked=Boolean(battle.auto);
    if(picking){
      $('battle-team-select').replaceChildren();
      for(const cat of fighters().filter(eligible)){
        const label=document.createElement('label'), checkbox=document.createElement('input');
        checkbox.type='checkbox';checkbox.checked=selection.includes(cat.id);
        checkbox.onchange=()=>{
          if(!checkbox.checked)selection=selection.filter(id=>id!==cat.id);
          else if(selection.length<3)selection.push(cat.id);
          else checkbox.checked=false;
          $('battle-begin').disabled=!selection.length;
        };
        label.append(checkbox,document.createTextNode(cat.name+' · '+Math.ceil(cat.hp)));$('battle-team-select').append(label);
      }
      $('battle-begin').disabled=!selection.length;
    }
    for(const side of ['ally','enemy']){
      const parent=$(side==='ally'?'battle-allies':'battle-enemies');
      parent.replaceChildren();
      for(const cat of team(side)){
        const line=document.createElement('div');
        line.textContent=cat.name+' · Lv.'+(cat.level??1)+' · '+Math.ceil(cat.hp)+' / '+maxHealth(cat);
        parent.append(line);
      }
    }
    const select=$('battle-target'),prev=select.value;
    select.replaceChildren(...living('enemy').map(cat=>new Option(cat.name,cat.id)));
    if([...select.options].some(o=>o.value===prev))select.value=prev;
    const canAct=battle.phase==='combat'&&currentActor()?.side==='ally'&&!animation&&!battle.auto;
    for(const button of $('battle-skills').querySelectorAll('button'))button.disabled=!canAct;
  }
  function open(){
    if(!dialog.open)dialog.showModal();
    updatePanel();
  }
  function start(intruder){
    const enemies=Array.from({length:1+Math.floor(Math.random()*3)},(_,i)=>({
      ...intruder,id:i?intruder.id+'-ally-'+i:intruder.id,name:i?pick(['霜尾','溪羽','柳影','灰叶']):intruder.name,
      hp:100,stage:'adult',level:1,talent:i?pick(['run','tree','swim','rock']):intruder.talent
    }));
    battle={phase:'selection',team:[],enemies,region:state.clan.campId,message:'独行猫进入了领地。选择最多三只猫参战。'};
    selection=eligible(state)?[state.id]:[];
    if(!fighters().some(eligible))return;
    sync();open();
  }
  function finish(phase){
    battle.phase=phase;
    for(const cat of team('ally')){
      delete cat.dodging;
      if(cat.hp===0){
        const nest=camps[state.clan.campId].nest;
        Object.assign(cat,{x:nest.x,z:nest.z,y:highGround(nest.x,nest.z),branch:null});
      }
      if(phase==='won')gainBattleExperience(cat);
      if(cat.hp===0)cat.battleInfirmary=true;
    }
    battle.message={won:'战斗胜利。可赠送猎物招募独行猫，或放走他们。',lost:'我方战败，昏迷成员已送回营地。',escaped:'已脱离战斗。'}[phase];
    sync();updatePanel();
  }
  function turn(action,chosenTarget,now){
    const active=currentActor();
    if(!active||battle.phase!=='combat'||animation)return;
    const actor=living(active.side).find(cat=>cat.id===active.id);
    const targets=living(active.side==='enemy'?'ally':'enemy');
    const target=targets.find(cat=>cat.id===chosenTarget)??pick(targets);
    if(!actor||!target){advance();return;}
    const result=battleStrike(actor,target,action,battle.region);
    battle.message=actor.name+' 使用'+actions[action]+(result.damage!=null?' · '+(result.damage?'造成 '+result.damage+' 点伤害':'未命中'):result.escape?' · 成功':'');
    animation={actor:actor.id,target:target.id,kind:action,start:now,end:now+620,result};
    updatePanel();
  }
  function advance(){
    if(!living('ally').length||state.hp===0){finish('lost');return;}
    if(!living('enemy').length){finish('won');return;}
    if(++battle.cursor>=battle.order.length)nextRound();
    sync();updatePanel();
  }
  function close(){
    const group=state.clan,phase=battle.phase;
    for(const enemy of battle.enemies){
      const previous=group.loners.find(cat=>cat.id===enemy.id);
      if(enemy.recruited){group.loners=group.loners.filter(cat=>cat.id!==enemy.id);continue;}
      if(previous){
        if(phase==='won'||enemy.escaped)previous.territoryFlee=true;
        previous.insideTerritory=true;previous.territorySurvivor=true;
      }else group.loners.push({...enemy,hp:100,insideTerritory:true,territorySurvivor:true,territoryFlee:phase==='won'||enemy.escaped,dodging:false});
    }
    const defeated=Boolean(state.battleInfirmary);
    battle=null;sync();clear();dialog.close();
    return defeated;
  }
  $('battle-begin').onclick=()=>{
    if(!selection.length)return;
    battle.team=[...selection];battle.phase='combat';
    battle.message='战斗开始';
    nextRound();refreshModels();sync();updatePanel();
  };
  $('battle-save').onclick=()=>{if(!animation&&save()){$('battle-status').textContent='已保存战斗 · '+battle.message;}};
  $('battle-auto').onchange=()=>{battle.auto=$('battle-auto').checked;updatePanel();};
  $('battle-release').onclick=()=>{const defeated=close();onClose(defeated);};
  $('battle-recruit').onclick=()=>{
    const n=battle.enemies.find(cat=>!cat.recruited&&!cat.escaped);
    if(!n||state.clan.members.length>=19||!state.carry&&!state.clan.pile.length)return;
    if(state.carry)state.carry=null;else state.clan.pile.shift();
    n.recruited=true;
    const {x,z}=camps[state.clan.campId].nest;
    const {recruited,dodging,...member}=n;
    state.clan.members.push({...member,x,z,y:highGround(x,z),hp:100,role:'warrior',task:'rest'});
    tell(n.name+' 加入族群');updatePanel();
  };
  for(const [key,label] of Object.entries(actions)){
    const button=document.createElement('button');button.textContent=label;
    button.onclick=()=>turn(key,$('battle-target').value,performance.now());
    $('battle-skills').append(button);
  }
  dialog.addEventListener('cancel',event=>event.preventDefault());
  let onClose=()=>{};
  return {
    init(s,callback){
      state=s;onClose=callback;clear();
      battle=s.clan.battle??null;
      if(battle){selection=battle.team??[];refreshModels();open();}
    },
    detect(){
      if(state?.mode!=='clan'||state.clan.relocation||state.clan.ceremony||battle||state.clan.campId==='island')return;
      for(const n of state.clan.loners){
        const inside=regionAt(n.x,n.z)===state.clan.campId&&distanceFromCenter(n.x,n.z)>=lakeRadius;
        if(inside&&!n.insideTerritory&&!n.territoryFlee&&n.hp>0&&n.stage!=='kit'){
          n.insideTerritory=true;start(n);break;
        }
        n.insideTerritory=inside;
      }
    },
    render(now){
      if(!battle||!dialog.open||battle.phase==='selection')return false;
      if(animation&&now>=animation.end){
        const escape=animation.result.escape;
        const actor=animation.actor;
        animation=null;
        if(escape&&team('ally').some(cat=>cat.id===actor))finish('escaped');
        else if(escape){
          const escaped=battle.enemies.find(n=>n.id===actor);
          if(escaped){escaped.hp=0;escaped.escaped=true;}
          advance();
        }else advance();
        nextAt=now+380;
      }
      if(!animation&&battle.phase==='combat'&&now>=nextAt){
        const actor=currentActor();
        if(actor.side==='enemy'||battle.auto){
          const choices=actor.side==='enemy'?['claw','pounce','dodge','escape']:['claw','pounce','dodge'];
          turn(pick(choices),null,now);
        }
      }
      camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
      const progress=animation?Math.max(0,Math.min(1,(now-animation.start)/620)):0;
      for(const [id,model] of models){
        const actor=id===animation?.actor,hit=id===animation?.target;
        const action=actor?{claw:'attack',pounce:'pounce',dodge:'dodge',escape:'dodge'}[animation.kind]:
          hit&&!animation.result.damage?'dodge':'';
        const cat=[...team('ally'),...team('enemy')].find(n=>n.id===id);
        poseCat(model,{time:now/1000,action,progress,sleep:cat.hp<=0?1:0});
      }
      renderer.render(arena,camera);
      return true;
    }
  };
}
