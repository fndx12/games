import assert from 'node:assert/strict';
import {battleStrike,battleTalent,gainBattleExperience,maxHealth} from '../forest-survival-v5/territory-battle.js';
import {eligiblePair,pair,socialize,startPregnancy,updateFamily} from '../forest-survival-v5/family-life.js';
import {preyInSeason,updateSeason} from '../forest-survival-v5/seasons.js';
import {loadSlot,saveSlot,slotInfo} from '../forest-survival-v5/saves.js';

const parent={id:'player',name:'松叶',stage:'adult',sex:'female',hp:100,coat:'white',eyes:'#72b8ec',talents:['tree','swim']};
const partner={id:'partner',name:'枫尾',stage:'adult',sex:'male',hp:100,coat:'tabby',eyes:'#8dbf68',talent:'run'};

assert.equal(battleTalent(parent,'forest'),'tree');
assert.equal(battleTalent(parent,'marsh'),'swim');
assert.equal(battleStrike(parent,partner,'pounce','forest',()=>.85).damage,30);
partner.dodging=true;
assert.equal(battleStrike(parent,partner,'claw','forest',()=>.85).damage,0);
assert.equal(partner.dodging,false);
assert.equal(battleStrike(parent,partner,'escape','forest',()=>.79).escape,true);
assert.equal(battleStrike(parent,partner,'escape','forest',()=>.8).escape,false);
for(let win=0;win<60;win++)gainBattleExperience(parent);
assert.equal(parent.level,10);
assert.equal(maxHealth(parent),145);
assert.equal(battleStrike(parent,partner,'claw','forest',()=>.1).damage,28);

for(let gift=0;gift<8;gift++)socialize(parent,partner,10);
assert.equal(eligiblePair(parent,partner),true);
assert.equal(pair(parent,partner),true);
assert.equal(startPregnancy(parent,partner,0),true);
assert.equal(parent.dueDay,5);
const state={...parent,mode:'clan',time:5*600,clan:{members:[partner],loners:[]}};
updateFamily(state,{x:0,z:0},()=>{});
const kits=state.clan.members.filter(cat=>cat.stage==='kit');
assert.ok(kits.length>=1&&kits.length<=3);
assert.ok(kits.every(cat=>cat.coat==='white'&&cat.inheritedCoat==='tabby'));
assert.equal(state.nextPregnancyDay,20);
assert.equal(startPregnancy(state,partner,19),false);
state.time=10*600;
updateFamily(state,{x:0,z:0},()=>{});
assert.ok(kits.every(cat=>cat.stage==='apprentice'));
state.time=25*600;
updateFamily(state,{x:0,z:0},()=>{});
assert.ok(kits.every(cat=>cat.readyToPromote));

const elder={id:'elder',stage:'adult',stageDay:0,hp:100};
const ageing={...state,time:120*600,clan:{members:[elder],loners:[]}};
updateFamily(ageing,{x:0,z:0},()=>{});
assert.equal(elder.stage,'elder');
assert.ok(elder.elderEnd>=150&&elder.elderEnd<=180);
ageing.time=(elder.elderEnd-1)*600;
updateFamily(ageing,{x:0,z:0},()=>{});
assert.equal(ageing.clan.members.length,1);
ageing.time=elder.elderEnd*600;
updateFamily(ageing,{x:0,z:0},()=>{});
assert.equal(ageing.clan.members.length,0);
assert.equal(eligiblePair({...parent,mate:null,parents:['founder']},
  {...partner,mate:null,parents:['founder']}),false);

for(const [day,season] of [[0,0],[14,0],[15,1],[30,2],[45,3],[59,3],[60,0]]){
  state.time=day*600;
  updateSeason(state);
  assert.equal(state.season,season);
}
const seasonalCounts=(first,count)=>[0,1,2,3].map(season=>
  Array.from({length:count},(_,i)=>i+first).filter(index=>preyInSeason(index,season)).length);
assert.deepEqual(seasonalCounts(0,24),[24,24,18,12]);
assert.deepEqual(seasonalCounts(24,4),[4,4,3,2]);

const values=new Map();
const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
const legacy={version:4,mode:'survival',name:'松叶',time:1200,clock:61,clan:{members:[partner],pile:[{kind:'mouse'}]}};
const raw=JSON.stringify(legacy);
storage.setItem('forestSurvivalV4:survival:0',raw);
assert.equal(loadSlot(storage,'survival',0),null);
const migrated=loadSlot(storage,'clan',0);
assert.deepEqual(migrated.clan,legacy.clan);
assert.equal(migrated.clock,legacy.clock);
for(const mode of ['survival','clan','explore']){
  for(let slot=0;slot<3;slot++)saveSlot(storage,mode,slot,{mode,name:mode+slot,time:slot*600});
}
for(const mode of ['survival','clan','explore']){
  for(let slot=0;slot<3;slot++){
    assert.equal(loadSlot(storage,mode,slot).name,mode+slot);
    assert.deepEqual(slotInfo(storage,mode,slot),{name:mode+slot,day:slot+1});
  }
}
assert.equal(storage.getItem('forestSurvivalV4:survival:0'),raw);
console.log('V5 family, seasons, combat and save rules passed');
