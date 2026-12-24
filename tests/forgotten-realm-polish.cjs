const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader']
  });
  try{
    const page=await browser.newPage({...devices['iPad (gen 7) landscape'],deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame;
      window.requestAnimationFrame=callback=>callback.name==='frame'?0:raf(callback);
      if(!localStorage.getItem('forgotten-realm-audio')){
        localStorage.setItem('forgotten-realm-audio',JSON.stringify({enabled:true,music:.32,effects:.55}));
      }
      window.mediaPlayers=0;
      const OriginalAudio=Audio;
      window.Audio=function(...args){
        window.mediaPlayers++;
        return new OriginalAudio(...args);
      };
    });
    await page.route('**/forgotten-realm/game.js*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+`
      window.polish={
        scenario(){
          const initial=world.seeds.filter(d=>distance(d,state)<8);
          if(initial.length!==1||initial[0].kind!=='sword')throw Error('Spawn spacing');
          const sword=initial[0];sword.g.updateWorldMatrix(true,true);
          if(Math.abs(new T.Box3().setFromObject(sword.g).min.y-sword.y)>.035)throw Error('Sword must rest on ground');
          if(world.seeds.filter(d=>d.kind==='fragment').length!==4)throw Error('Fragment count');
          if(!world.seeds.filter(d=>d.kind==='apple').every(d=>d.y>terrain(d.x,d.z)+1.6))throw Error('Apple height');
          const reset=(x,z,y=terrain(x,z))=>{
            Object.assign(state,{x,y,z,yaw:0});viewYaw=0;mode='ground';climb=null;action='';actionTime=0;invincible=0;
          };
          reset(-9,-40);keys.add('KeyD');movePlayer(.08);keys.delete('KeyD');
          if(!(state.x<-9))throw Error('Camera-right input');
          const trunk=world.solids.find(c=>c.id==='tree'&&c.x===-17);
          reset(trunk.x,trunk.z-trunk.r-radius-.08);
          keys.add('KeyW');for(let i=0;i<55;i++)movePlayer(1/90);keys.delete('KeyW');
          if(state.z>trunk.z-trunk.r)throw Error('Trunk collision');

          const first=world.solids.find(c=>c.id==='step0');
          reset(first.x,first.z-first.d/2-.36);
          grip(first);
          const before={x:state.x,y:state.y};
          keys.add('KeyD');keys.add('KeyW');
          for(let i=0;i<13;i++)movePlayer(1/90);
          keys.clear();
          if(!(state.x<before.x&&state.y>before.y))throw Error('Climb horizontal/up');
          const hold=state.y;movePlayer(.12);
          if(state.y!==hold)throw Error('Grip hold');
          keys.add('KeyS');movePlayer(.06);keys.clear();
          if(!(state.y<hold))throw Error('Climb down');

          reset(-9,-45);
          addItem(state,'bow',1,'test-bow');addItem(state,'arrows',3,'test-arrows');
          setAim(true);render(1,state.time);
          const p=new T.Vector3(state.x,state.y+1.28,state.z).project(camera);
          if(Math.abs(p.x)<.08)throw Error('Character obstructs crosshair');
          const ray=new T.Vector3();camera.getWorldDirection(ray);
          const center=camera.position.clone().addScaledVector(ray,6.0);
          const enemy=state.creatures[0];
          Object.assign(enemy,{x:center.x,z:center.z,hp:3});
          const front=firstImpact(camera.position.clone(),camera.position.clone().addScaledVector(ray,24));
          if(front.enemy!==enemy)throw Error('Reticle ray misses enemy');
          const barrier={x:center.x,z:center.z-1.1,y:center.y+1,h:2,w:3,d:.2};
          world.solids.push(barrier);
          const blockedShot=firstImpact(camera.position.clone(),camera.position.clone().addScaledVector(ray,24));
          if(!blockedShot.blocked||blockedShot.enemy)throw Error('Arrow penetrates wall');
          aimSeconds=.8;setAim(false,true);for(let i=0;i<16;i++)projectiles(1/90);
          if(enemy.hp!==3)throw Error('Fired arrow went through the wall');
          world.solids.pop();
          actionTime=0;setAim(true);render(1,state.time);aimSeconds=.8;setAim(false,true);
          for(let i=0;i<16;i++)projectiles(1/90);
          if(enemy.hp!==1)throw Error('Actual arrow missed centered target');
          enemy.x=-65;enemy.z=15;
          reset(campfire.x,campfire.z-1.7);
          state.hp=1;interact();document.querySelector('#activity-body button').click();
          for(let i=0;i<151;i++)tick(1/90);
          if(state.hp!==state.maxHp||state.time<1460)throw Error('Campfire rest');
          return true;
        },
        face(yaw){
          model.root.position.set(state.x,state.y,state.z);model.root.rotation.y=0;
          camera.position.set(state.x+Math.sin(yaw)*.69,state.y+1.59,state.z+Math.cos(yaw)*.69);
          camera.lookAt(state.x,state.y+1.55,state.z);sky.position.copy(camera.position);
          renderer.render(scene,camera);
        }
      };`});
    });
    const hall=process.env.GAME_HALL_URL||'http://127.0.0.1:8854/';
    const entry=page.locator('a[href="forgotten-realm/index.html"]');
    const requests=[];
    page.on('request',request=>requests.push(request.url()));
    await page.goto(hall);
    assert.equal(await entry.count(),1);
    assert.match(await entry.locator('..').innerText(),/遗忘之境 V2/);
    await entry.tap();
    await page.waitForURL('**/forgotten-realm/index.html');
    await page.tap('#new');
    assert.equal(await page.evaluate(()=>polish.scenario()),true);
    for(const [name,yaw] of [['front',0],['side',Math.PI/2],['back',Math.PI]]){
      await page.evaluate(yaw=>polish.face(yaw),yaw);
      if(process.env.REALM_PORTRAITS)await page.screenshot({path:process.env.REALM_PORTRAITS+'/'+name+'.png'});
    }
    await page.tap('#pause');
    assert.deepEqual(await page.locator('#settings input').evaluateAll(inputs=>inputs.map(input=>input.id)),['effects-volume']);
    assert.equal(await page.locator('#effects-volume').inputValue(),'0.55');
    await page.locator('#effects-volume').evaluate(el=>{el.value=.15;el.dispatchEvent(new Event('input'));});
    await page.tap('#save');
    const key='forgotten-realm-v2';
    const original=await page.evaluate(key=>localStorage.getItem(key),key);
    assert.ok(original);
    await page.tap('#quit');
    assert.equal(await page.evaluate(()=>window.mediaPlayers),0);
    await page.locator('#title a').tap();
    await page.waitForURL(hall);
    await entry.tap();
    await page.tap('#continue');
    assert.equal(await page.locator('#hud').isVisible(),true);
    await page.tap('#pause');
    assert.equal(await page.locator('#effects-volume').inputValue(),'0.15');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('forgotten-realm-audio'))),{effects:.15});
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),original);
    assert.equal(await page.evaluate(()=>window.mediaPlayers),0);
    assert.ok(requests.some(url=>url.includes('/effects/')));
    assert.ok(!requests.some(url=>url.includes('/forgotten-realm/audio/')));
    assert.deepEqual(errors,[]);
    console.log('Item layout, iPad viewport, movement, collision, climbing, reticle, arrow obstruction, fire, effects-only settings, save/continue and lobby round trip passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
