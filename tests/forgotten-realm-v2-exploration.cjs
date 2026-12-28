const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const request=requestAnimationFrame;
      window.requestAnimationFrame=cb=>cb.name==='frame'?0:request(cb);
    });
    await page.route('**/forgotten-realm/game.js*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+`
      window.explore={
        at(x,z,y=terrain(x,z)){
          Object.assign(state,{x,z,y,yaw:0});
          mode='ground';velocity=0;climb=null;action='';actionTime=0;viewYaw=0;fallFrom=y;
        },
        advance(seconds){
          for(let i=0;i<Math.round(seconds*90);i++)tick(1/90);
        },
        key(code,on){if(on)keys.add(code);else keys.delete(code);},
        state:()=>state,
        use:interact,
        jump,
        glide:toggleGlide,
        run(on){running=on;},
        walkMode:()=>mode,
        face(angle){viewYaw=angle;},
        fireAt(x,y,z){
          addItem(state,'bow',1,'testing-bow');addItem(state,'arrows',4,'testing-arrows');
          camera.position.set(state.x,state.y+1.37,state.z);
          camera.lookAt(x,y,z);camera.updateMatrixWorld();
          setAim(true);aimSeconds=1;
          setAim(false,true);this.advance(.60);
        },
        aimAt(x,y,z){
          camera.position.set(state.x,state.y+1.3,state.z);
          camera.lookAt(x,y,z);camera.updateMatrixWorld();
          activities.toggleMagic();this.advance(.02);
        },
        holding:()=>activities.holds(),
        cliffs:()=>world.solids.filter(c=>c.id==='sky'||c.id.startsWith('sky-'))
      };`});
    });
    await page.goto(new URL('forgotten-realm/',process.env.GAME_HALL_URL||'http://127.0.0.1:8863/').href);
    await page.click('#new');
    const progress=await page.evaluate(()=>{
      const g=explore,s=g.state();
      const use=(x,z,y)=>{g.at(x,z,y);g.use();};
      const rx=-106,rz=107;
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        use(rx+Math.sin(a)*1.9,rz+Math.cos(a)*1.9-.84);
      }
      if(!s.magic)throw Error('Overworld rune puzzle');
      const x=108,z=67;
      g.at(x,z-2.35);
      g.aimAt(x,s.y+.65,z);
      g.use();
      if(!g.holding())throw Error('Magic targeting');
      g.key('KeyR',true);g.advance(.72);g.key('KeyR',false);
      g.key('KeyW',true);g.advance(1.87);g.key('KeyW',false);
      g.use();
      g.advance(.65);
      if(!s.caveSolved.includes('echo'))throw Error('Levitation cave: '+JSON.stringify(s.movables.echo));
      for(let i=0;i<6&&!s.caveSolved.includes('root');i++){
        const p=s.movables.root??{x:165,z:181};
        use(p.x,p.z-1.12);
      }
      g.advance(.45);
      if(!s.caveSolved.includes('root'))throw Error('Pressure plate cave: '+JSON.stringify(s.movables.root));
      g.at(-123.17,137.0);
      g.fireAt(-123.17,s.y+1.48,139.8);
      if(!s.caveSolved.includes('watch'))throw Error('Archery cave');
      for(const e of s.creatures)if(!e.boss&&Math.hypot(e.x+111,e.z-114)<16)e.hp=0;
      g.at(-111,111.9);
      g.advance(11);
      g.aimAt(-111,s.y+.65,114);
      g.use();
      if(!g.holding())throw Error('Metal object could not be grabbed');
      g.advance(10.12);
      if(!g.holding()||'magicEnergy' in s)throw Error('Magic must remain active without energy');
      g.use();

      const gold=s.gold;
      use(-63,-38);
      const day=s.chests['meadow-cache'];
      if(day==null||s.gold<=gold)throw Error('Opening treasure failed');
      const balance=s.gold;g.use();
      if(s.gold!==balance)throw Error('Duplicate treasure during cooldown');
      s.time+=3600;g.use();
      if(s.gold===balance)throw Error('Three-day treasure refresh');

      s.bag.push({id:'test-rod',kind:'rod',count:1});
      use(55.7,4);
      g.advance(3.55);g.use();
      if(!s.bag.some(i=>i.kind==='fish'))throw Error('Fishing catch');
      use(-13,-43.65);
      [...document.querySelectorAll('#activity-body button')].find(b=>b.textContent.includes('烤鱼')).click();
      [...document.querySelectorAll('#activity-body button')].find(b=>b.textContent==='确认烧制').click();
      g.advance(2.6);
      if(!s.bag.some(i=>i.kind==='roastFish')||s.bag.some(i=>i.kind==='fish'))throw Error('Cooking fish');

      s.portals=true;
      for(const p of [{x:-7.45,z:-9},{x:-11.45,z:42,y:25},{x:-168.45,z:-82},{x:143.55,z:75},{x:133.55,z:210}]){
        use(p.x,p.z,p.y);
      }
      g.advance(.4);
      if(s.travel.length!==5)throw Error('Travel rune count '+s.travel);
      g.at(-10,-9);g.use();
      [...document.querySelectorAll('#activity-body button')].find(b=>b.textContent==='岚溪村').click();
      if(Math.abs(s.x+171)>.15)throw Error('Travel destination');
      return {solved:s.caveSolved.length,waypoints:s.travel.length,fog:Object.keys(s.exploration).length};
    });
    assert.equal(progress.solved,3);assert.equal(progress.waypoints,5);assert.ok(progress.fog>1);
    console.log('Overworld magic, three cave puzzles, chest refresh, fishing, cooking, fog and five waypoints',progress);

    const visited=await page.evaluate(()=>{
      const g=explore,s=g.state(),islands=g.cliffs();
      const go=(start,goal,method)=>{
        g.at(...start);
        const angle=Math.atan2(goal.x-s.x,goal.z-s.z);
        g.face(angle);g.run(true);
        g.key('KeyW',true);
        if(method==='jump')g.jump();
        if(method==='glide'){g.advance(.20);g.glide();}
        for(let i=0;i<650;i++){
          if(method==='glide'&&Math.hypot(s.x-goal.x,s.z-goal.z)<1.1)g.key('KeyW',false);
          g.advance(1/90);
          if(g.walkMode()==='ground'&&Math.abs(goal.y-s.y)<.09&&Math.abs(s.x-goal.x)<goal.w/2-.18&&Math.abs(s.z-goal.z)<goal.d/2-.18){
            g.key('KeyW',false);return;
          }
        }
        throw Error('Route to '+goal.id+' ended at '+JSON.stringify([s.x,s.y,s.z,g.walkMode()]));
      };
      const legs=[
        [[22.7,52,25],'sky-east','walk'],[[-22.7,50,25],'sky-west','walk'],
        [[36,59.75,25],'sky-north','jump'],
        [[42.42,54,25],'sky-far-east','glide'],[[-40.94,52.6,25],'sky-far-west','glide'],
        [[13,31.10,25],'sky-south','glide'],[[68,62.88,20],'sky-orchard','glide']
      ];
      s.glider=true;
      for(const [start,id,method] of legs)go(start,islands.find(c=>c.id===id),method);
      return legs.length+1;
    });
    assert.equal(visited,8);
    assert.deepEqual(errors,[]);
    console.log('All eight sky islands reached through their walk, jump or glide route');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
