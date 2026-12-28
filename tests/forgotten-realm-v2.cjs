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
      const request=requestAnimationFrame;
      window.requestAnimationFrame=cb=>cb.name==='frame'?0:request(cb);
    });
    await page.route('**/forgotten-realm/game.js*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+`
      window.v2={
        at(x,z,y=terrain(x,z)){
          Object.assign(state,{x,z,y,yaw:0});
          viewYaw=0;mode='ground';climb=null;velocity=0;action='';actionTime=0;
        },
        advance(seconds){for(let i=0;i<Math.round(seconds*90);i++)tick(1/90);},
        setup(){
          activities.update(.16,{x:0,z:0,lift:0},camera,()=>true);
          updateHUD();
        },
        hitAt(id,kind){
          const e=state.creatures.find(e=>e.id===id);
          addItem(state,kind,1,'demo-'+kind);
          state.equipped[slotOf(kind)]='demo-'+kind;
          this.at(e.x,e.z-2.65);
          invincible=30;
          const before=e.hp;
          swipe();this.advance(1);
          return before-e.hp;
        },
        state:()=>state,
        interact,
        render(){render(.17,state.time);},
        aim:()=>activities.toggleMagic(),
        magic:()=>activities.holds(),
        attack:swipe,
        fragment:id=>collectFragment(state,id),
        migrate(){
          const key='forgotten-realm-v1',savedBefore=localStorage.getItem(key);
          const legacy={...state,version:1,maxHp:8,hp:7,portals:true,
            bossDefeated:true,glider:true,fragments:['a','b','c','d'],
            bag:[{id:'v1-blade',kind:'sword',count:1,durability:17}]};
          const raw=JSON.stringify(legacy);
          localStorage.setItem(key,raw);
          const loaded=readSave(localStorage);
          if(savedBefore==null)localStorage.removeItem(key);else localStorage.setItem(key,savedBefore);
          return {version:loaded.version,max:loaded.maxHp,health:loaded.hp,
            durability:loaded.bag[0].durability,waypoints:loaded.travel};
        },
        hit:(enemy,damage)=>strikeEnemy(enemy,damage),
        locations:()=>({
          coastAt500:coast(500,0),
          sky:world.solids.filter(c=>c.id==='sky'||c.id.startsWith('sky-')).length,
          bridges:world.solids.filter(c=>['wood-bridge','stone-bridge'].includes(c.id)).length
        })
      };`});
    });
    await page.goto(new URL('forgotten-realm/',process.env.GAME_HALL_URL||'http://127.0.0.1:8863/').href);
    await page.tap('#new');
    await page.waitForFunction(()=>typeof window.v2!=='undefined',null,{polling:50});
    const stats=await page.evaluate(()=>{
      const s=v2.state();
      return {...v2.locations(),ground:s.creatures.filter(e=>!e.boss&&!e.elite&&e.level==null).length,
        skyEnemies:s.creatures.filter(e=>!e.boss&&!e.elite&&e.level!=null).length,bosses:s.creatures.filter(e=>e.boss).length};
    });
    assert.ok(stats.coastAt500<1);
    assert.deepEqual([stats.sky,stats.bridges,stats.ground,stats.skyEnemies,stats.bosses],[8,2,50,4,3]);
    await page.evaluate(()=>{
      v2.at(-171,-75);v2.setup();v2.interact();
    });
    await page.getByRole('button',{name:'交易',exact:true}).tap();
    assert.equal(await page.getByRole('button',{name:/短剑/}).isDisabled(),true);
    await page.evaluate(()=>{v2.state().gold=160;});
    await page.getByRole('button',{name:'出售物品',exact:true}).tap();
    await page.getByRole('button',{name:'购买物品',exact:true}).tap();
    await page.getByRole('button',{name:/长弓/}).tap();
    assert.equal(await page.evaluate(()=>v2.state().gold),10);
    await page.getByRole('button',{name:'出售物品',exact:true}).tap();
    await page.getByRole('button',{name:/长弓/}).tap();
    assert.equal(await page.evaluate(()=>v2.state().gold),70);
    await page.locator('#realm-activity [data-close]').tap();

    await page.evaluate(()=>{
      v2.at(-164,-80);v2.setup();v2.interact();
    });
    await page.getByRole('button',{name:'了解天赋',exact:true}).tap();
    await page.getByRole('button',{name:'预览骑士',exact:true}).tap();
    await page.getByRole('button',{name:'永久确认所选天赋',exact:true}).tap();
    assert.equal(await page.evaluate(()=>v2.state().talent),'knight');
    await page.evaluate(()=>{v2.at(-164,-80);v2.setup();v2.interact();});
    await page.getByRole('button',{name:'了解天赋',exact:true}).tap();
    assert.equal(await page.getByRole('button',{name:'永久确认所选天赋',exact:true}).count(),0);
    await page.locator('#realm-activity [data-close]').tap();

    const hit=await page.evaluate(()=>v2.hitAt('stone-0','greatsword'));
    assert.equal(hit,4);
    assert.deepEqual(await page.evaluate(()=>v2.migrate()),
      {version:3,max:10,health:10,durability:17,waypoints:['spawn','temple']});
    const progression=await page.evaluate(()=>{
      const s=v2.state();
      for(const id of ['ruin','bank','third','lake'])v2.fragment(id);
      v2.hit(s.creatures.find(e=>e.id==='temple-keeper'),10);
      const slime=s.creatures.find(e=>e.id==='mire-crown');
      v2.hit(slime,30);
      const max=s.maxHp;
      v2.hit(slime,30);
      const ordinary=s.creatures.find(e=>e.id==='stone-1');v2.hit(ordinary,5);
      s.time=1460;v2.advance(.04);
      return {max,hp:s.hp,slime:slime.hp,ordinary:ordinary.hp,rewards:s.heartRewards};
    });
    assert.deepEqual(progression,{max:12,hp:12,slime:0,ordinary:5,rewards:['fragments','temple','slime']});
    assert.deepEqual(errors,[]);
    console.log('Expanded world, 8 sky islands, 50 ground and depth creatures, village trade, one-time talent and permanent boss hearts passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
