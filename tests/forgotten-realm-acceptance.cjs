const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
try{
const p=await b.newPage({viewport:{width:1120,height:650}});
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e)});p.on('console',m=>{if(m.type()==='error'&&m.location().url.includes('/forgotten-realm/')&&!m.text().includes('404'))errors.push(m.text())});
await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=cb=>cb.name==='frame'?0:raf(cb);});
await p.route('**/forgotten-realm/game.js*',async route=>{
 const response=await route.fetch();
 await route.fulfill({response,body:(await response.text())+`
 window.game={
  state:()=>state, snapshot:()=>({x:state.x,y:state.y,z:state.z,mode,climb:climb?.c.id}),
  at(x,z,y=terrain(x,z)){Object.assign(state,{x,z,y,yaw:0});mode='ground';viewYaw=0;velocity=0;climb=null;invincible=0;fallFrom=y;action='';actionTime=0;updateHUD();},
  advance(seconds){for(let i=0;i<Math.round(seconds*90);i++)tick(1/90);},
  press(code,down){if(down)keys.add(code);else keys.delete(code);},
  jump,interact,dodge,swipe,guard,setAim,toggleGlide,
  render(){render(.1,state.time);},
  items:()=>world.seeds.map(({id,x,y,z})=>({id,x,y,z})),
  platforms:()=>world.solids.filter(c=>c.id.startsWith('step')),
  mode(v){mode=v;},
  attackKeys(){return [shield,aim,joyX,joyY,viewYaw];}
 };
 `});
});
await p.goto(process.env.GAME_HALL_URL||'http://127.0.0.1:8843/');
await p.getByRole('heading',{name:'遗忘之境 V3',exact:true}).waitFor();
await p.locator('article').filter({has:p.getByRole('heading',{name:'遗忘之境 V3',exact:true})}).getByRole('link',{name:'开始游戏'}).click();
await p.getByRole('button',{name:'开始游戏',exact:true}).click();
await p.waitForFunction(()=>window.game&&document.querySelector('#hud:not([hidden])'),null,{polling:50});
const result=await p.evaluate(()=>{
 const t=game,s=t.state();
 const grab=id=>{const d=t.items().find(d=>d.id===id);t.at(d.x,d.z,d.id.startsWith("apple")?undefined:d.y);t.interact();};
 for(const id of ['starter-sword','starter-shield','starter-bow','starter-arrows','apple-0'])grab(id);
 if(s.bag.length!==5)throw Error('Starter inventory '+JSON.stringify(s.bag));
 t.at(-9,-40);t.press('KeyW',true);t.advance(.55);t.press('KeyW',false);
 if(s.z<-38.8)throw Error('Walk failed '+JSON.stringify(t.snapshot()));t.jump();t.advance(.28);
 if(t.snapshot().mode!=='air')throw Error('Jump failed');
 t.at(-20,-29.04);t.interact();t.press('KeyW',true);t.advance(1.35);t.press('KeyW',false);
 if(t.snapshot().y<4||!s.fragments.includes('fragment-ruin')){
   t.interact();
 }
 if(!s.fragments.includes('fragment-ruin'))throw Error('Monolith '+JSON.stringify(t.snapshot()));
 grab('fragment-bank');
 t.at(33,4,.79);t.advance(.2);t.interact();
 if(t.snapshot().mode!=='swim'||!s.fragments.includes('fragment-lake'))throw Error('Swim fragment');
 t.at(-.85,.52);t.interact();t.press('KeyW',true);
 for(let i=0;i<500&&t.snapshot().mode!=='ground';i++)t.advance(1/90);
 if(s.y<4.99)throw Error('First shelf '+JSON.stringify(t.snapshot()));
 const itinerary=[{z:3,y:5},{z:9,y:9},{z:15,y:13},{z:21,y:17},{z:27,y:21}];
 for(const [i,step] of itinerary.entries()){
   if(i===2){
     while(s.z<step.z-.8)t.advance(1/90);
     t.interact();
     if(!s.fragments.includes('fragment-third')||s.maxHp!==8)throw Error('Third platform award');
   }
   for(let k=0;k<160&&s.z<step.z+1.69;k++)t.advance(1/90);
   t.jump();
   for(let k=0;k<530&&!(t.snapshot().mode==='ground'&&s.y>=step.y+3.95);k++)t.advance(1/90);
   if(s.y<step.y+3.95)throw Error('Shelf '+(i+2)+' '+JSON.stringify(t.snapshot()));
 }
 t.press('KeyW',false);
 return {fragments:s.fragments.length,hp:s.hp,sky:t.snapshot()};
});
console.log('Starter inventory, walking, jump, swimming, all four fragments and five-rock ascent',result);
const ending=await p.evaluate(()=>{
 const t=game,s=t.state();
 t.at(0,47.22,25);
 t.interact();t.press('KeyW',true);t.advance(2.25);t.press('KeyW',false);
 if(!s.templeOpen)throw Error('Pressure plate '+JSON.stringify(s.crate));
 const boss=s.creatures.find(e=>e.id==='temple-keeper');
 for(let i=0;i<16&&boss.hp;i++){
   t.at(boss.x,boss.z-2.35,25);t.swipe();t.advance(.51);
 }
 if(!s.bossDefeated||boss.hp!==0)throw Error('Boss '+JSON.stringify(boss));
 if(s.bag.find(item=>item.kind==='sword').durability!==20)throw Error('Effective hit durability');
 t.advance(1);
 t.at(0,67,25);t.interact();
 if(!s.glider)throw Error('Glider pickup');
 t.at(-11.45,42,25);t.interact();
 t.at(-23,44,25);t.press('KeyD',true);t.advance(.45);t.toggleGlide();
 if(t.snapshot().mode!=='glide')throw Error('Glider opening '+JSON.stringify(t.snapshot()));
 t.advance(20);t.press('KeyD',false);
 if(!s.portals||s.hp<1)throw Error('Return '+JSON.stringify(t.snapshot()));
 t.at(-7.45,-9);t.interact();t.at(-10,-9);t.interact();
 document.querySelector('#activity-body button').click();
 if(s.y!==25)throw Error('Up portal');
 t.interact();document.querySelector('#activity-body button').click();
 if(s.y>5)throw Error('Down portal');
 return {boss:s.bossDefeated,glider:s.glider,portals:s.portals,hp:s.hp};
});
console.log('Push block, unlock gate, ten sword hits, glider, landing, and both portals',ending);
await p.evaluate(()=>{game.render();document.querySelector('#pause').click();document.querySelector('#save').click();});
await p.evaluate(()=>{
  const key='forgotten-realm-v3',save=JSON.parse(localStorage.getItem(key));
  save.bag.push({id:'starter-bed',kind:'bedroll',count:1});
  save.bed={x:1,y:2,z:3};
  save.version=1;
  save.maxHp=8;
  save.hp=Math.min(save.hp,8);
  localStorage.setItem('forgotten-realm-v1',JSON.stringify(save));
  localStorage.removeItem(key);
});
await p.reload();await p.locator('#continue').click();
assert.equal(await p.evaluate(()=>game.state().bag.some(i=>i.kind==='bedroll')),false);
assert.equal(await p.evaluate(()=>game.state().portals),true);
assert.equal(await p.evaluate(()=>game.state().fragments.length),4);
assert.equal(await p.evaluate(()=>game.state().maxHp),10);
assert.equal(await p.evaluate(()=>game.state().bag.find(i=>i.kind==='sword').durability),20);
assert.equal(await p.evaluate(()=>game.state().creatures.find(e=>e.id==='temple-keeper').hp),0);
await p.evaluate(()=>game.render());if(process.env.REALM_SCREENSHOT)await p.screenshot({path:process.env.REALM_SCREENSHOT});
assert.deepEqual(errors,[]);
console.log('Manual save reload restores permanent progression, no browser errors');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
