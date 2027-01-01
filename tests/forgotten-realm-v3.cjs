const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({...devices['iPad (gen 7) landscape'],deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame;
      window.requestAnimationFrame=cb=>cb.name==='frame'?0:raf(cb);
    });
    await page.route('**/forgotten-realm/game.js*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+`
      window.v3={
        at(x,z,y=terrain(x,z)){
          Object.assign(state,{x,y,z,yaw:0});mode='ground';action='';actionTime=0;velocity=0;fallFrom=y;
          invincible=0;recoilX=recoilZ=0;keys.clear();viewYaw=0;
        },
        update(seconds){for(let i=0;i<Math.round(seconds*90);i++)tick(1/90);},
        enemy(id){return state.creatures.find(e=>e.id===id);},
        press(text){const button=[...document.querySelectorAll('#activity-body button')].find(b=>b.textContent.includes(text));if(!button||button.disabled)throw Error('Missing action '+text);button.click();},
        state:()=>state,move:movePlayer,dodge,interact,strikeEnemy,creatures,render,dragonAI,
        gear:kind=>addItem(state,kind,1,'test-'+kind),
        item:(kind,count)=>addItem(state,kind,count,'test-'+kind),
        hit:(x,y,z,element)=>expansion.hit(new T.Vector3(x,y,z-1),new T.Vector3(x,y,z+.5),element),
        legal,terrain,choose:kind=>{selected=state.bag.find(i=>i.kind===kind).id;drawBag();document.getElementById('item-use').click();},
        walk(code){keys.add(code);},holding:()=>activities.holds(),ride:()=>expansion.ride(),
        meshes:()=>creatureModels,
        solid:id=>world.solids.find(c=>c.id===id),
        recover:recoverPosition,
        protect(){invincible=12;},
        recall(x,y,z){
          camera.position.set(state.x,state.y+1,state.z);camera.lookAt(x,y,z);camera.updateMatrixWorld();
          return expansion.recallAt(camera,hostile);
        },
        attack(){swipe();this.update(.5);},
        migrate(){
          const s={...state,version:2,gold:123,magic:true,talent:'ranger',magicEnergy:41,travel:['village']};
          delete s.frontier;delete s.recall;
          s.creatures=s.creatures.filter(e=>!e.elite&&!e.frost&&!e.id.startsWith('depth-')&&e.id!=='ice-dragon');
          const raw=JSON.stringify(s);localStorage.setItem('forgotten-realm-v2',raw);
          const loaded=readSave(localStorage);
          if(loaded.version!==4||loaded.gold!==123||loaded.talent!=='ranger'||!loaded.magic||loaded.travel[0]!=='village'||
            loaded.creatures.length!==state.creatures.length||'magicEnergy' in loaded||localStorage.getItem('forgotten-realm-v2')!==raw)throw Error('V2 migration');
          localStorage.removeItem('forgotten-realm-v2');
        }
      };`});
    });
    const hall=process.env.GAME_HALL_URL||'http://127.0.0.1:8863/';
    await page.goto(hall);
    const entry=page.locator('a[href="forgotten-realm/index.html"]');
    assert.equal(await entry.count(),1);
    assert.match(await entry.locator('..').innerText(),/遗忘之境 V4/);
    await entry.tap();
    await page.tap('#new');
    await page.evaluate(()=>{
      const g=v3,s=g.state(),assert=(ok,msg)=>{if(!ok)throw Error(msg);};
      g.migrate();
      for(const e of s.creatures)e.hp=0;
      g.at(-9,-44);g.dodge();g.update(.2);
      assert(s.z<-44.9&&s.y>g.terrain(s.x,s.z)+.28&&s.yaw===0,'Back hop is airborne and retains heading');
      g.update(.24);assert(Math.abs(s.z+46)<.06,'Back hop distance');
      const prior=s.z;g.dodge();g.update(.1);assert(s.z===prior,'Back hop cooldown');
      const rock=g.solid('monolith');
      g.at(rock.x,rock.z,rock.y-.95);assert(!g.legal(s.x,s.y,s.z),'Fixture must overlap rock');
      assert(g.recover()&&g.legal(s.x,s.y,s.z)&&s.hp===6,'Recover with unchanged health');
      g.at(108,65.5);g.interact();
      assert(document.querySelector('#notice').textContent.includes('解锁隔空移物'),'Locked cave hint');
      s.magic=true;g.interact();assert(g.holding(),'Nearby stone interacts directly');
      g.update(12);assert(g.holding(),'Unlimited hold');g.interact();assert(!g.holding(),'Stone release');

      const slime=g.enemy('mire-crown');g.at(136,235);
      Object.assign(slime,{hp:30,x:136,z:232,state:'leap',timer:.54,leapX:s.x,leapZ:s.z});
      g.update(.22);
      assert(Math.hypot(slime.x-s.x,slime.z-s.z)>2,'Boss slime movement stops on player');
      g.update(.50);
      g.gear('longsword');g.at(slime.x,slime.z+2.32);s.yaw=Math.PI;
      g.attack();assert(slime.hp<30,'Melee can hit slime at body collision distance');
      slime.hp=0;
      const goblin=s.creatures.find(e=>e.frost&&e.kind==='goblin');
      g.at(goblin.x,goblin.z+1.22);
      Object.assign(goblin,{hp:5,state:'chase',timer:0,cool:0});
      g.creatures(.01);assert(goblin.state==='wind'&&goblin.timer===.6,'Sword windup duration');
      assert(g.meshes().find(m=>m.id===goblin.id).rig.arms[1].palm.children.some(child=>child.isGroup&&child.children.some(p=>p.geometry?.type==='ExtrudeGeometry')),'Goblin has sword blade on palm');
      const hp=s.hp;g.update(.62);assert(s.hp===hp-1,'One hit after windup');
      g.update(1.25);assert(s.hp===hp-1,'No repeated health loss during recovery and cooldown');
      goblin.hp=0;
      g.at(-22,-326);s.hp=6;g.update(10.1);assert(s.hp===5,'Cold damage after ten seconds');
      g.gear('winter');g.choose('winter');g.update(10.1);assert(s.hp===5,'Winter clothing protection');
      g.item('apple',5);g.at(-13,-43.65);g.interact();g.press('烤苹果');
      for(let i=0;i<4;i++)g.press('增加数量');
      g.press('确认烧制');g.update(4.1);
      assert(s.bag.find(i=>i.kind==='roastApple')?.count===5,'Five apples cooked together');
      g.item('apple',1);g.at(-38,-79.6);g.interact();assert(g.ride()&&s.horse?.i===0,'Apple tames horse');
      const z=s.z;g.walk('KeyW');g.update(.6);assert(s.z>z+2.5,'Mounted movement');g.interact();assert(!g.ride(),'Dismount');
      g.at(s.horse.x+8,s.horse.z);const hx=s.horse.x;document.querySelector('#whistle').click();g.update(.7);
      assert(s.horse.x>hx&&s.horse.x<s.x-1,'Nearby whistle uses movement');

      g.at(-151,-80);s.gold=300;g.item('fireOre',4);g.interact();g.press('长剑 · 攻击');g.press('打造 火焰剑');
      assert(s.bag.some(i=>i.kind==='fireSword'&&i.durability===50),'Forge consumes ordinary weapon');
      g.press('火焰剑 · 攻击');g.press('强化：');
      const weapon=s.bag.find(i=>i.kind==='fireSword');
      assert(weapon.upgraded&&weapon.durability===60,'One-time enhancement');
      weapon.durability=22;g.press('火焰剑 · 攻击');g.press('修复至 60');assert(weapon.durability===60,'Repair enhanced maximum');document.querySelector('#realm-activity').close();
      g.at(-127,150);g.interact();assert(s.x>850,'Hidden entrance takes the player underground');
      g.item('torch',1);g.choose('torch');g.update(.1);assert(s.torch,'Torch equipped');
      g.item('glowFruit',2);s.hp=3;g.choose('glowFruit');assert(s.hp===5,'Glow fruit restores one heart');
      g.at(-13,-43.65);g.interact();g.press('将幽光果');g.press('确认烧制');g.update(2.5);assert(s.hp===4&&!s.bag.some(i=>i.kind==='glowFruit'),'Glow fruit explodes once');

      const y=g.terrain(1308,107);
      assert(g.hit(1308,y+1.07,107,'storm'),'Storm device');
      g.at(1312,112);g.interact();assert(s.recall&&document.querySelector('#realm-activity').open,'Unlock Recall after elite defeat');
      document.querySelector('#realm-activity').close();
      assert(g.hit(8.4,27,-576,'fire'),'Fire melts temple ice');
      g.at(8.4,-574.6);g.update(.05);g.interact();assert(g.holding(),'Temple weight can be lifted');g.interact();
      const p=s.movables['ice-weight'];Object.assign(p,{x:14.6,y:26.56,z:-582});
      // Reload the same saved positions through the normal world reset on continue.
      document.querySelector('#save').click();
    });
    await page.reload();
    await page.tap('#continue');
    await page.evaluate(()=>{
      const g=v3,s=g.state(),assert=(ok,msg)=>{if(!ok)throw Error(msg);};
      g.update(.2);assert(s.frontier.plate,'Temple pressure plate restores from saved weight position');
      g.at(12,-596);g.update(1.35);
      const lift=g.solid('recall-platform');assert(g.recall(lift.x,lift.y-.33,lift.z),'Select platform for time reversal');
      g.update(2);assert(s.frontier.lift,'Platform history unlocks second gate');

      const dragon=g.enemy('ice-dragon');Object.assign(dragon,{hp:40,state:'patrol',timer:0,x:12,z:-633});
      g.at(12,-621);g.protect();g.dragonAI(dragon,.02);assert(dragon.move==='breath'&&dragon.state==='wind','Dragon breath charge');
      g.update(3.45);assert(dragon.move==='dive'&&dragon.flight>.4,'Dragon flight and dive charge');
      for(let i=0;i<65&&dragon.move!=='tail';i++)g.update(.10);assert(dragon.move==='tail','Dragon reaches tail sweep pattern: '+JSON.stringify(dragon));
      g.strikeEnemy(dragon,40);assert(s.iceDefeated&&s.heartRewards.includes('dragon'),'Dragon permanent heart');
      g.at(12,-632);g.interact();g.press('冰龙剑');
      g.interact();assert(!document.querySelector('#realm-activity').open&&s.iceReward==='dragonSword'&&!s.bag.some(i=>i.kind==='dragonBow'),'Unique mutually exclusive reward');

      s.portals=true;
      const waypoints=[[-10,-9],[-14,42,25],[-171,-82],[141,75],[131,210],[-22,-326],[12,-562],[1200,-86],[1240,0],[1312,97]];
      for(const [x,z,y] of waypoints){g.at(x+2.55,z,y);g.interact();}
      assert(s.travel.length===10,'All ten fast-travel points activate: '+s.travel);
      g.at(1200,-86);g.interact();g.press('霜脊神殿');assert(s.z===-562,'Cross-layer teleport');
    });
    assert.deepEqual(errors,[]);
    console.log('V3 migration, dodge, collision, cave grab, slime, sword windup, cold, horse, smith, cooking, torch, Recall, dragon and ten waypoints passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
