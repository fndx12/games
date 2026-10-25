(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./data.js'));else root.RestaurantModel=factory(root.RestaurantData);})(typeof globalThis!=='undefined'?globalThis:this,function(D){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x));
  const count=items=>items.reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{});
  const same=(a,b)=>JSON.stringify(Object.entries(count(a)).sort())===JSON.stringify(Object.entries(count(b)).sort());
  class Game {
    constructor(state,random=Math.random){this.s=copy(state);this.random=random;this.onChange=()=>{};this.onEvent=()=>{};}
    static create({name,difficulty,stall,color}){
      const stock=Object.fromEntries(Object.keys(D.ingredients).filter(k=>D.ingredients[k][1]>0).map(k=>[k,0]));
      D.recipes.filter(r=>r.stall===stall&&r.level===1).forEach(r=>r.items.forEach(k=>{if(D.ingredients[k][1])stock[k]=Math.max(stock[k],8);}));
      return new Game({version:1,name:(name||'森林小餐厅').trim().slice(0,20),difficulty:difficulty==='hard'?'hard':'easy',stall:D.stalls[stall]?stall:'hot',color:D.colors[color]?color:'mint',level:1,stars:difficulty==='hard'?16:24,streak:0,coins:difficulty==='hard'?100:200,stage:0,seats:2,inventory:stock,unlocked:[],customers:[],nextId:1,arrival:1,register:0,pending:0,machines:[null,null,null,null],kitchen:null,plots:Array.from({length:4},()=>null),seeds:{},pet:null,decor:{plant:null,picture:null},paused:false,sound:false,failed:false,elapsed:0});
    }
    static restore(raw){
      const s=typeof raw==='string'?JSON.parse(raw):copy(raw);
      if(!s||s.version!==1||!D.stalls[s.stall]||!D.colors[s.color]||!['easy','hard'].includes(s.difficulty)||!Number.isInteger(s.stage)||s.stage<0||s.stage>2||!Number.isInteger(s.level)||s.level<1||s.level>15||!Number.isFinite(s.coins)||s.coins<0||!Array.isArray(s.customers)||!Array.isArray(s.machines)||s.machines.length!==4||!Array.isArray(s.plots)||s.plots.length<4||s.plots.length>16||!s.inventory||!s.decor||!s.seeds)throw Error('无效存档');
      if(!Number.isFinite(s.stars)||s.stars<0||s.stars>40||!Number.isInteger(s.seats)||s.seats<D.stages[s.stage].seats||s.seats>D.stages[s.stage].max||!Number.isFinite(s.register)||s.register<0||s.register>D.stages[s.stage].capacity||!Number.isFinite(s.pending)||s.pending<0)throw Error('无效存档');
      const ids=new Set();for(const c of s.customers){if(ids.has(c.id)||!['queue','walk','order','cooking','eating','checkout','paying','leaving'].includes(c.state)||!Number.isFinite(c.x)||!Number.isFinite(c.y)||!Number.isFinite(c.bill)||!Number.isFinite(c.timer)||!Array.isArray(c.orders)||c.orders.some(id=>!D.recipe(id)))throw Error('无效顾客');ids.add(c.id);}
      for(const [k,n] of Object.entries(s.inventory)){if(!D.ingredients[k]||!Number.isInteger(n)||n<0)throw Error('无效库存');}
      for(const m of s.machines)if(m&&m.job&&(!ids.has(m.job.customer)||!D.recipe(m.job.recipe)||!Number.isFinite(m.job.left)))throw Error('无效机器订单');
      if(s.kitchen&&(!ids.has(s.kitchen.customer)||!D.recipe(s.kitchen.recipe)||!Array.isArray(s.kitchen.items)||s.kitchen.items.some(k=>!D.ingredients[k])))throw Error('无效厨房');
      if(s.coins===0)s.failed=true;
      const game=new Game(s);game.unlock();return game;
    }
    snapshot(){return JSON.stringify(this.s);}
    changed(){this.unlock();this.onChange(this.s);}
    event(type,text){this.onEvent(type,text);}
    unlock(){for(const r of D.recipes)if((r.stall===this.s.stall||!r.stall)&&r.stage<=this.s.stage&&r.level<=this.s.level&&!this.s.unlocked.includes(r.id))this.s.unlocked.push(r.id);}
    menu(){this.unlock();return this.s.unlocked.map(D.recipe).filter(Boolean);}
    full(){return this.s.register>=D.stages[this.s.stage].capacity;}
    active(){return !this.s.failed&&!this.s.paused;}
    spend(n){if(this.s.failed||!Number.isInteger(n)||n<=0||this.s.coins<n)return false;this.s.coins-=n;if(this.s.coins===0){this.s.failed=true;this.event('failure','游戏结束');}this.changed();return true;}
    buy(item,n){if(!D.ingredients[item]||!D.ingredients[item][1]||!Number.isInteger(n)||n<1||n>999)return false;const cost=D.ingredients[item][1]*n;if(!this.spend(cost))return false;this.s.inventory[item]=(this.s.inventory[item]||0)+n;this.changed();return true;}
    missing(recipe){return Object.entries(count(recipe.items)).filter(([k,n])=>D.ingredients[k][1]>0&&(this.s.inventory[k]||0)<n).map(([k,n])=>({key:k,n:n-(this.s.inventory[k]||0)}));}
    take(items){for(const [k,n] of Object.entries(count(items)))if(D.ingredients[k][1]>0&&(this.s.inventory[k]||0)<n)return false;for(const [k,n] of Object.entries(count(items)))if(D.ingredients[k][1]>0)this.s.inventory[k]-=n;return true;}
    enterKitchen(id){const c=this.s.customers.find(c=>c.id===id);if(!this.active()||this.full()||this.s.kitchen||!c||c.waitingSeat||c.state!=='order')return false;c.state='cooking';this.s.kitchen={customer:id,recipe:c.orders[c.index],items:[],phase:'prep',left:0,dispensed:false};this.changed();return true;}
    place(item){const k=this.s.kitchen;if(!this.active()||!k||k.phase!=='prep'||!D.ingredients[item]||k.items.length>=12)return false;if(D.recipe(k.recipe).method==='ice'&&item==='cream')return false;if(!this.take([item]))return false;k.items.push(item);this.changed();return true;}
    dispense(){const k=this.s.kitchen;if(!this.active()||!k||D.recipe(k.recipe).method!=='ice'||k.phase!=='prep'||k.dispensed||!k.items.includes('cone')||!this.take(['cream']))return false;k.items.push('cream');k.dispensed=true;k.phase='dispensing';k.left=D.stages[this.s.stage].cook;this.event('cook');this.changed();return true;}
    cook(){const k=this.s.kitchen;if(!this.active()||!k||k.phase!=='prep'||!k.items.length)return false;if(D.recipe(k.recipe).method==='ice'&&!k.dispensed)return false;k.phase=D.recipe(k.recipe).method==='ice'?'finish':'cooking';k.left=k.phase==='finish'?D.config.finishSeconds:D.stages[this.s.stage].cook;this.event('cook');this.changed();return true;}
    remake(){const k=this.s.kitchen;if(!this.active()||!k||k.phase==='finish')return false;k.items=[];k.dispensed=false;k.phase='prep';k.left=0;this.changed();return true;}
    judge(recipe,items){if(!same(recipe.items,items))return 'ingredient';if(recipe.method==='stack'&&recipe.items.join('|')!==items.join('|'))return 'order';if(recipe.method==='ice'&&(items[0]!=='cone'||items[1]!=='cream'))return 'order';return 'correct';}
    stars(result){if(result==='correct'){this.s.streak++;if(this.s.streak===3){this.s.streak=0;this.s.stars+=2;}}else{this.s.streak=0;this.s.stars-=result==='order'?1:2;}this.s.stars=Math.max(0,Math.min(40,this.s.stars));if(this.s.stars===40&&this.s.level<15){this.s.level++;this.s.stars=this.s.difficulty==='hard'?16:24;this.event('level','升级啦！Lv.'+this.s.level);}this.unlock();}
    tipChance(){return Math.min(.9,.3+Object.entries(this.s.decor).reduce((n,[kind,i])=>n+(i===null?0:D.decor[kind][i].bonus),0));}
    serve(id,recipeId,result){const c=this.s.customers.find(c=>c.id===id);if(!c||(c.state!=='cooking'&&c.resumeState!=='cooking')||c.orders[c.index]!==recipeId)return false;const r=D.recipe(recipeId);this.stars(result);c.bill+=r.price;if(result==='correct'&&this.random()<this.tipChance())c.bill+=2+Math.floor(this.random()*4);if(c.state==='walk')c.resumeState='eating';else c.state='eating';c.timer=3;this.event('serve',result==='correct'?'制作完成！':result==='order'?'叠放顺序不对，星星 −⅛':'食材或酱料不对，星星 −¼');this.changed();return true;}
    seatPosition(i){return {x:3+(i%3)*2.5,y:2+Math.floor(i/3)*1.9};}
    queuePosition(i){return {x:-.4-i*.65,y:6.5};}
    spawn(){if(!this.active()||this.full()||this.s.customers.filter(c=>c.state==='queue').length>=10)return false;const dishes=this.menu();const n=1+Math.floor(this.random()*(this.s.stage+1));this.s.customers.push({id:this.s.nextId++,animal:Math.floor(this.random()*4),state:'queue',seat:null,x:-3,y:7,orders:Array.from({length:n},()=>dishes[Math.floor(this.random()*dishes.length)].id),index:0,bill:0,timer:0});this.event('enter');return true;}
    seatQueue(){if(this.full())return;const occupied=new Set(this.s.customers.filter(c=>c.seat!==null).map(c=>c.seat));const waiting=[...this.s.customers.filter(c=>c.waitingSeat),...this.s.customers.filter(c=>c.state==='queue')];for(const c of waiting){let seat=-1;for(let i=0;i<this.s.seats;i++)if(!occupied.has(i)){seat=i;break;}if(seat<0)break;c.entered=Boolean(c.waitingSeat);if(c.waitingSeat){c.resumeState=c.state==='walk'?'order':c.state;c.waitingSeat=false;}c.seat=seat;c.state='walk';occupied.add(seat);}}
    move(c,target,dt){const dx=target.x-c.x,dy=target.y-c.y,d=Math.hypot(dx,dy),step=dt*1.65;if(d<=step){c.x=target.x;c.y=target.y;return true;}c.x+=dx/d*step;c.y+=dy/d*step;return false;}
    deposit(n){const room=D.stages[this.s.stage].capacity-this.s.register;const amount=Math.min(room,n);this.s.register+=amount;this.s.pending+=n-amount;}
    collect(){if(this.s.failed||!this.s.register)return 0;const n=this.s.register;this.s.coins+=n;this.s.register=0;const next=Math.min(this.s.pending,D.stages[this.s.stage].capacity);this.s.register=next;this.s.pending-=next;this.event('coins',n);this.changed();return n;}
    arrivalInterval(){const flowers=this.s.plots.filter(p=>p&&D.seeds[p.kind].bloom&&p.age>=D.seeds[p.kind].grow&&p.age<D.seeds[p.kind].grow+D.seeds[p.kind].bloom).length;const dead=this.s.plots.filter(p=>p&&D.seeds[p.kind].bloom&&p.age>=D.seeds[p.kind].grow+D.seeds[p.kind].bloom).length;const pet=this.s.pet&&this.s.pet.food>0&&this.s.pet.water>0?.2:0;return Math.max(3,Math.min(5,5-this.s.stars/8*.4+this.random()*.4))/(Math.max(.3,1+flowers*.07-dead*.08+pet));}
    buySeat(){if(!this.active()||this.s.seats>=D.stages[this.s.stage].max)return false;if(!this.spend(D.stages[this.s.stage].seatCost))return false;this.s.seats++;this.changed();return true;}
    upgrade(){const next=D.stages[this.s.stage+1];if(!this.active()||this.s.kitchen||!next||this.s.level<next.level||!this.spend(next.cost))return false;this.s.stage++;this.s.seats=next.seats;
      // Existing guests retain their orders; relocate them without creating unpaid duplicate meals.
      let seat=0;for(const c of this.s.customers){if(c.seat!==null){if(seat<this.s.seats)c.seat=seat++;else{c.seat=null;c.x=1;c.y=4.5;c.waitingSeat=!['checkout','paying','leaving'].includes(c.state);}}}
      this.changed();return true;
    }
    changeColor(color){if(!this.active()||!D.colors[color]||color===this.s.color||!this.spend(20))return false;this.s.color=color;this.changed();return true;}
    buyMachine(i){const m=D.machines[i];if(!this.active()||!m||this.s.stage<m.stage||this.s.machines[i]||!this.spend(m.price))return false;this.s.machines[i]={job:null};this.changed();return true;}
    buyDecor(kind,index){const d=D.decor[kind]?.[index];if(!this.active()||this.s.stage<1||!d||this.s.decor[kind]!==null||!this.spend(d.price))return false;this.s.decor[kind]=index;this.changed();return true;}
    refundDecor(kind){if(this.s.failed||!D.decor[kind]||this.s.decor[kind]===null)return false;this.s.coins+=D.decor[kind][this.s.decor[kind]].price/2;this.s.decor[kind]=null;this.changed();return true;}
    buyLand(){if(!this.active()||this.s.stage<1||this.s.plots.length>=16||!this.spend(D.config.landPrice))return false;this.s.plots.push(null);this.changed();return true;}
    buySeed(kind){if(!this.active()||this.s.stage<1||!D.seeds[kind]||!this.spend(D.seeds[kind].price))return false;this.s.seeds[kind]=(this.s.seeds[kind]||0)+1;this.changed();return true;}
    plant(i,kind){if(!this.active()||this.s.stage<1||i<0||i>=this.s.plots.length||this.s.plots[i]||!(this.s.seeds[kind]>0))return false;this.s.seeds[kind]--;this.s.plots[i]={kind,age:0};this.changed();return true;}
    harvest(i){const p=this.s.plots[i];if(!this.active()||!p)return false;const seed=D.seeds[p.kind];if(p.age<seed.grow)return false;if(seed.bloom&&p.age<seed.grow+seed.bloom)this.s.seeds[p.kind]=(this.s.seeds[p.kind]||0)+1;else if(seed.item)this.s.inventory[seed.item]=(this.s.inventory[seed.item]||0)+seed.yield;this.s.plots[i]=null;this.changed();return true;}
    adopt(kind){if(!this.active()||this.s.stage<1||this.s.pet||!['cat','dog'].includes(kind)||!this.spend(D.config.petPrice))return false;this.s.pet={kind,food:180,water:180};this.changed();return true;}
    feed(need){if(!this.active()||!this.s.pet||!['food','water'].includes(need)||!this.spend(need==='food'?8:3))return false;this.s.pet[need]=D.config.petNeedSeconds;this.changed();return true;}
    pause(){if(this.s.failed)return;this.s.paused=!this.s.paused;this.changed();}
    step(dt){if(!this.active()||!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.25);const s=this.s;s.elapsed+=dt;
      for(const p of s.plots)if(p)p.age+=dt;
      if(s.pet){s.pet.food=Math.max(0,s.pet.food-dt);s.pet.water=Math.max(0,s.pet.water-dt);}
      if(!this.full()){s.arrival-=dt;if(s.arrival<=0){this.spawn();s.arrival=this.arrivalInterval();}this.seatQueue();}
      let qi=0;for(const c of [...s.customers]){
        if(c.waitingSeat)continue;
        if(c.state==='queue'){this.move(c,this.queuePosition(qi++),dt);continue;}
        if(c.state==='walk'){if(!c.entered){if(this.move(c,{x:.6,y:6.5},dt))c.entered=true;}else if(this.move(c,this.seatPosition(c.seat),dt)&&!this.full()){c.state=c.resumeState||'order';delete c.resumeState;}}
        else if(c.state==='eating'){c.timer=Math.max(0,c.timer-dt);if(c.timer===0){if(c.index+1<c.orders.length){if(!this.full()){c.index++;c.state='order';}}else c.state='checkout';}}
        else if(c.state==='checkout'){if(this.move(c,D.config.registerPosition,dt)){c.state='paying';c.timer=1;}}
        else if(c.state==='paying'){c.timer-=dt;if(c.timer<=0){this.deposit(c.bill);c.bill=0;c.seat=null;c.state='leaving';this.changed();}}
        else if(c.state==='leaving'){if(!c.exited){if(this.move(c,{x:.2,y:6.5},dt))c.exited=true;}else if(this.move(c,{x:-4,y:7},dt))s.customers=s.customers.filter(other=>other.id!==c.id);}
      }
      const k=s.kitchen;if(k&&k.phase!=='prep'){
        k.left=Math.max(0,k.left-dt);
        if(k.left===0){if(k.phase==='dispensing')k.phase='prep';else if(k.phase==='cooking'){k.phase='finish';k.left=1;}else if(k.phase==='finish'){const result=this.judge(D.recipe(k.recipe),k.items);s.kitchen=null;this.serve(k.customer,k.recipe,result);}this.changed();}
      }
      for(let i=0;i<s.machines.length;i++){const m=s.machines[i];if(!m)continue;if(m.job){m.job.left=Math.max(0,m.job.left-dt);if(m.job.left===0){const job=m.job;m.job=null;this.serve(job.customer,job.recipe,'correct');}}
        if(!m.job&&!this.full()){const c=s.customers.find(c=>c.state==='order'&&!c.waitingSeat&&D.recipe(c.orders[c.index]).group===D.machines[i].group&&!this.missing(D.recipe(c.orders[c.index])).length);if(c){const r=D.recipe(c.orders[c.index]);if(this.take(r.items)){c.state='cooking';m.job={customer:c.id,recipe:r.id,left:8};this.changed();}}}}
    }
  }
  return {Game,count};
});
