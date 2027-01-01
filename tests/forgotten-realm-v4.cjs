const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({...devices['iPad (gen 7) landscape'],deviceScaleFactor:1});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=cb=>cb.name==='frame'?0:raf(cb);});
    await page.route('**/forgotten-realm/game.js*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+`
        window.v4={state:()=>state,legal,terrain,interact,guard,swipe,swordContact,setAim,strikeEnemy,storyEnemy,
          at(x,z,y=terrain(x,z)){Object.assign(state,{x,y,z,yaw:0});aim=shield=false;mode='ground';action='';actionTime=0;viewYaw=0;invincible=0;velocity=0;fallFrom=y;},
          advance(t){for(let i=0;i<Math.round(t*90);i++)if(active())tick(1/90);},
          gear(kind,id=kind){addItem(state,kind,1,id);const item=state.bag.find(i=>i.id===id);if(slotOf(kind))state.equipped[slotOf(kind)]=id;return item;},
          shield:()=>shield,action:()=>action,
          air(){mode='air';velocity=-1;},
          flash(){return document.getElementById('hud').classList.contains('air-focus');},
          oldSave(){
            const old={...state,version:3,gold:173,talent:'knight'};
            delete old.memories;delete old.story;delete old.mapPins;
            const key='forgotten-realm-v3';localStorage.setItem(key,JSON.stringify(old));
            const migrated=readSave(localStorage);localStorage.removeItem(key);
            return migrated.version===4&&migrated.gold===173&&migrated.talent==='knight'&&migrated.memories.length===0;
          },
          select(id){selected=id;drawBag();},
          play(t){kingdom.draw(t);},
          focus(x,y,z){
            camera.position.set(state.x,state.y+1.2,state.z);camera.lookAt(x,y,z);camera.updateMatrixWorld();
            kingdom.update(.01,camera,true);kingdom.hook(camera);
          },
          reflect(){
            const e=state.creatures.find(e=>e.id==='royal-mage');const old={x:e.x,z:e.z,element:e.element};
            e.x=state.x;e.z=state.z+1.7;e.element='fire';sendHostile(e);Object.assign(e,old);
            const shot=hostile.at(-1);guard(true);
            for(let i=0;i<15;i++)moveHostile(1/90);
            return shot.reflected===true;
          },
          blockHook(){
            world.solids.push({id:'test-hook-wall',x:89,z:54,y:22,w:.24,d:5,h:6});
            this.focus(87.5,19.35,54);this.advance(.5);world.solids.pop();kingdom.reset();
          },
          counts(){return [skySatellites.length+1,state.creatures.filter(e=>e.desert).length,state.creatures.filter(e=>e.castle&&!e.boss).length];},
          memories:()=>import('./kingdom.js?v=6').then(m=>m.memories)
        };
      `});
    });
    await page.goto(process.env.GAME_HALL_URL||'http://127.0.0.1:8863/');
    const doorway=page.locator('article').filter({has:page.getByText('遗忘之境 V4',{exact:true})});
    assert.equal(await doorway.count(),1);
    await doorway.locator('a.start-button').tap();
    await page.tap('#new');
    const result=await page.evaluate(async()=>{
      const g=v4,s=g.state(),check=(v,m)=>{if(!v)throw Error(m);};
      check(g.oldSave(),'V3 migration');
      g.at(-9,-40);
      const original=s.creatures[0].maxHp;
      document.querySelector('#difficulty').click();
      check(s.difficulty==='easy'&&s.creatures[0].maxHp===original/2,'Easy difficulty scales health');
      document.querySelector('#difficulty').click();
      check(s.difficulty==='normal'&&s.creatures[0].maxHp===original,'Normal difficulty preserves statistics');
      check(JSON.stringify(g.counts())==='[16,8,10]','World counts');
      const shield=g.gear('shield');
      for(const kind of ['sword','longsword','greatsword','spear','bow','longbow','fireSword','iceSword','stormSword','fireBow','iceBow','stormBow','dragonSword','dragonBow']){
        g.gear(kind);g.guard(true);check(g.shield(),'Block failed for '+kind);g.swipe();check(g.action()!=='attack','Attack with raised shield');g.guard(false);
      }
      for(const e of s.creatures)if(!e.boss)e.hp=0;
      g.at(0,-45,12);g.gear('arrows');g.air();g.setAim(true);
      const time=s.time;g.advance(.3);check(g.flash()&&s.time-time<.07,'Air focus slows world');
      g.setAim(false);g.advance(.04);check(!g.flash(),'Air focus ends');
      g.at(-9,-40);g.gear('wood');g.select('sword');
      const sword=s.bag.find(i=>i.kind==='sword');sword.durability=18;
      document.querySelector('#fuse').click();
      [...document.querySelectorAll('#activity-body button')].find(b=>b.textContent.includes('枯枝')).click();
      check(sword.attachment==='wood'&&sword.durability===18&&!s.bag.some(i=>i.kind==='wood'),'Fusion transaction');
      document.querySelector('#inventory').close();
      check(!g.legal(365,7,135)&&!g.legal(12,35,-631),'Locked areas reject entry');
      g.at(365,120,3.9);s.memories=[0,1,2,3,4,5,6,7];g.advance(.03);
      check(g.legal(365,7,133),'Castle opens with all memories');
      check(g.reflect(),'Timed shield parry reflects fire projectile');
      check(shield.durability===29,'Reflected shot uses shield durability');
      s.memories=[];
      for(const m of await g.memories()){
        g.at(m.x,m.z,m.y);g.interact();
        check(s.memories.includes(m.id)&&document.querySelector('#memory-player').open,'Memory unlock '+m.id);
        g.play(20.1);check(!document.querySelector('#memory-player').open,'Memory ends at twenty seconds');
      }
      document.querySelector('#memories').click();
      document.querySelector('#activity-body button').click();
      check(document.querySelector('#memory-player').open,'An unlocked memory can be replayed');
      g.play(20.1);
      const forest=s.creatures.find(e=>e.id==='forest-scorpion');
      g.at(194,232);g.interact();check(s.story.forestOpen,'Forest puzzle');
      g.at(194,246);g.storyEnemy(forest,.02);check(forest.state==='wind','Scorpion telegraphs');
      g.strikeEnemy(forest,50);check(s.story.hook,'Scorpion rewards hook');
      g.at(90,54,18);g.blockHook();check(s.x>89,'Grapple must stop at a wall');
      g.at(90,54,18);g.focus(87.5,19.35,54);g.advance(.11);check(s.x<89,'Grapple physically pulls the player');
      const mage=s.creatures.find(e=>e.id==='royal-mage');
      g.at(365,143,3.9);g.storyEnemy(mage,.02);check(mage.state==='wind','Mage telegraphs');
      g.strikeEnemy(mage,80);check(s.story.mageDefeated,'Mage defeat');
      g.interact();check(s.story.staffClaimed&&s.bag.some(i=>i.kind==='staff'),'Staff reward granted');
      const staff=s.bag.find(i=>i.kind==='staff');s.equipped.sword=staff.id;
      g.guard(true);check(g.shield(),'Staff supports shield');g.guard(false);
      const foe=s.creatures.find(e=>e.id==='castle-0');
      Object.assign(foe,{hp:20,x:365,z:129,level:3.9});
      g.at(365,123,3.9);g.swordContact();
      check(foe.hp===12&&staff.durability===1,'Staff casts for eight damage without wearing out');
      g.at(376,143,3.9);g.interact();check(s.y===-8,'Dungeon stairs');
      g.at(377,148.5,-8);g.interact();check(s.story.rescued,'Princess rescued');g.play(20.1);
      check(!document.querySelector('#memory-player').open,'Ending returns to exploration');
      return {memories:s.memories.length,hook:s.story.hook,staff:s.story.staffClaimed,ending:s.story.rescued};
    });
    assert.deepEqual(result,{memories:8,hook:true,staff:true,ending:true});
    assert.deepEqual(errors,[]);
    console.log('V4 save migration, 16 islands, shield matrix, air focus, fusion, plot gates, parry, eight memories, scorpion, royal mage and princess rescue passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
