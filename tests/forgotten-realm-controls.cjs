const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
try{
const p=await b.newPage({...devices['iPad (gen 7) landscape'],viewport:{width:1024,height:640},deviceScaleFactor:1});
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
  jump,interact,dodge,swipe,guard,setAim,toggleGlide,toggleRun,
  render(){render(.1,state.time);},
  items:()=>world.seeds.map(({id,x,y,z})=>({id,x,y,z})),
  platforms:()=>world.solids.filter(c=>c.id.startsWith('step')),
  mode(v){mode=v;},
  attackKeys(){return [shield,aim,joyX,joyY,viewYaw,action];}
 };
 `});
});
await p.goto(process.env.GAME_HALL_URL||'http://127.0.0.1:8843/');
await p.getByRole('heading',{name:'遗忘之境 V4',exact:true}).waitFor();
await p.locator('article').filter({has:p.getByRole('heading',{name:'遗忘之境 V4',exact:true})}).getByRole('link',{name:'开始游戏'}).click();
await p.getByRole('button',{name:'开始游戏',exact:true}).click();
await p.waitForFunction(()=>window.game&&document.querySelector('#hud:not([hidden])'),null,{polling:50});
const battle=await p.evaluate(()=>{
 const g=game,s=g.state();
 for(const id of ['starter-sword','starter-shield','starter-bow','starter-arrows','apple-0']){
   const d=g.items().find(m=>m.id===id);g.at(d.x,d.z,d.id.startsWith("apple")?undefined:d.y);g.interact();
 }
 const foes=s.creatures.filter(e=>!e.boss&&!e.elite),a=foes[0];
 const range=2.1;
 for(let i=0;i<5;i++){
   g.at(a.x,a.z-range);g.swipe();g.advance(.52);
 }
 if(a.hp!==0)throw Error('Five sword hits '+a.hp);
 if(s.bag.find(v=>v.kind==='sword').durability!==25)throw Error('Sword durability');
 const hunter=foes[1];
 g.at(hunter.x,hunter.z-1.31);g.guard(true);g.advance(.90);g.guard(false);
 if(s.hp!==6||s.bag.find(v=>v.kind==='shield').durability!==29)throw Error('Shield block');
 g.at(hunter.x,hunter.z-5.5);g.setAim(true);g.advance(.82);g.render();g.setAim(false,true);g.advance(.25);
 if(s.bag.find(v=>v.kind==='arrows').count!==23||s.bag.find(v=>v.kind==='bow').durability!==29)throw Error('Bow consumption');

 g.at(0,-17);
 foes.slice(1).forEach((e,i)=>Object.assign(e,{x:1.5+i*.78,z:-14,state:'patrol'}));
 g.advance(.4);
 const alerts=foes.filter(e=>e.hp>0&&['chase','wind','strike'].includes(e.state)).length;
 if(alerts!==3)throw Error('Alert limit '+alerts);
 g.toggleRun();g.press('KeyS',true);g.advance(9);g.press('KeyS',false);g.toggleRun();
 if(foes.some(e=>e.hp>0&&['chase','wind','strike'].includes(e.state)))throw Error('Run escape');
 s.hp=2;
 document.getElementById('bag').click();
 [...document.querySelectorAll('#slots button')].find(e=>e.textContent.includes('苹果')).click();
 document.getElementById('item-use').click();document.getElementById('inventory').close();
 if(s.hp!==3)throw Error('Raw apple should restore half a heart');
 g.at(-13,-43.6);g.advance(.1);
 g.interact();document.querySelector('#activity-body button').click();g.advance(2);
 if(s.hp!==6||s.time<1460)throw Error('Bed recovery');
 return {alerts,health:s.hp,time:s.time};
});
console.log('Ordinary monster, shield, arrow consumption, global alert cap, running escape, food and bed',battle);
const descent=await p.evaluate(()=>{
 const g=game,s=g.state();g.at(-.85,31.17,25);
 g.toggleRun();g.press('KeyS',true);
 const levels=[21,17,13,9,5];
 for(const y of levels){
   for(let k=0;k<180&&!(g.snapshot().mode==='ground'&&Math.abs(s.y-y)<.05);k++)g.advance(1/90);
   if(Math.abs(s.y-y)>.05)throw Error('Reverse shelf '+y+' '+JSON.stringify(g.snapshot()));
 }
 g.advance(.7);g.press('KeyS',false);g.toggleRun();g.advance(.8);
 if(s.y>4.5||s.hp<1)throw Error('Return before glider');
 g.at(-9,-40);g.render();
 return s.y;
});
console.log('All five platforms also support descending without the glider',descent);
const recovered=await p.evaluate(()=>{
 const g=game,s=g.state(),items=s.bag.length;
 g.at(-34,-44,27);g.mode('air');g.advance(2.5);
 const afterFall=s.hp;
 if(afterFall>=s.maxHp||afterFall<=0)throw Error('Expected damage from falling');
 g.at(-34,-44,36);g.mode('air');g.advance(4);
 if(s.hp!==s.maxHp||s.bag.length!==items)throw Error('Respawn lost health or equipment');
 g.at(-9,-40);g.render();
 return afterFall;
});
assert.ok(recovered<6);
console.log('Fall damage and safe respawn preserve inventory');
const ctx=await p.context().newCDPSession(p);
const stick=await p.locator('#stick').boundingBox();
const c={x:stick.x+stick.width/2,y:stick.y+12,id:1};
const drag={x:590,y:240,id:2};
await ctx.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[c]});
await ctx.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[c,drag]});
await ctx.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[c,{...drag,x:670}]});
const concurrent=await p.evaluate(()=>game.attackKeys());
assert.ok(concurrent[3]>.5,'joystick held');
assert.ok(concurrent[4]<-.25,'camera rotated while joystick held');
const jump=await p.locator('#jump').boundingBox();
await ctx.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[c,{...drag,x:670},{x:jump.x+12,y:jump.y+12,id:3}]});
const hit=await p.locator('#attack').boundingBox();
await ctx.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[c,{...drag,x:670},
  {x:jump.x+12,y:jump.y+12,id:3},{x:hit.x+12,y:hit.y+12,id:4}]});
assert.equal(await p.evaluate(()=>game.snapshot().mode),'air');
assert.equal(await p.evaluate(()=>game.attackKeys()[5]),'attack');
await ctx.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
const browserRules=await p.evaluate(()=>({zoom:visualViewport.scale,scroll:document.documentElement.scrollHeight===innerHeight,drag:document.querySelector('canvas').dispatchEvent(new Event('dragstart',{bubbles:true,cancelable:true}))}));
assert.deepEqual(browserRules,{zoom:1,scroll:true,drag:false});
assert.deepEqual(errors,[]);
console.log('Four simultaneous touches for movement, camera, jump and attack');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
