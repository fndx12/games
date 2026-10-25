(function(root){
  'use strict';
  const D=root.RestaurantData;
  const svg=(body)=>'<svg viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'+body+'</svg>';
  const ellipse=(x,y,rx,ry,fill,extra='')=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
  const path=(d,fill,stroke='none',width=2)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const palette={ketchup:'#df6556',cheese:'#f5c858',chili:'#c94447',mustard:'#e7b643',vanilla:'#fff1c9',strawberry:'#e9839c',chocolate:'#79534b',matcha:'#87b482',cumin:'#b58b56',honey:'#eab857',garlic:'#e3d6ac',salt:'#fcf7ed',soy:'#6f534b',vinegar:'#b56e58',blackpepper:'#69615f',sushi:'#efe8c5',broth:'#e9be77'};
  function ingredient(k){
    let b='';if(D.ingredients[k]?.[2]==='sauce'){b=path('M37 20h26v10l8 12v30H29V42l8-12Z',palette[k],'#746860')+path('M39 11h22v10H39Z','#99b3ad')+path('M35 47h30v16H35Z','#fff6db')+ellipse(50,55,6,5,palette[k]);}
    else if(['milk','cream','tea','pearl'].includes(k)){b=path('M31 20h38l-5 52H36Z',k==='tea'?'#b5cba2':k==='pearl'?'#c4a082':'#fff6e7','#889c93')+path('M31 20l9-10h21l8 10','#b7d6e1')+ellipse(50,46,12,14,k==='cream'?'#f4d69f':k==='pearl'?'#6f514a':'#9dbd9a');}
    else if(k==='cone'){b=path('M24 23h52L50 75Z','#dbab66','#ac8652')+path('M35 27l24 31m-34-24l28 32m10-38L40 59m29-18L46 66','none','#f4d598');}
    else if(k==='stick'){b=path('M36 10h13v62H36Zm21 7h13v65H57Z','#775043','#523e37')+path('M39 25h7m-7 13h7m14-5h7m-7 13h7','none','#b1876b');}
    else if(['bread','pizza','wrapper','cake'].includes(k)){b=path(k==='cake'?'M20 32L65 15 80 60 20 70Z':'M15 43Q14 18 50 19Q85 18 85 43V64H15Z',k==='cake'?'#e7be8e':'#efd09a','#bca16f')+path('M25 35l7-7m12 8l7-8m12 9l7-8','none','#fff2cd',4);}
    else if(['rice','noodle'].includes(k)){b=ellipse(50,42,37,15,'#f5f0db')+path('M15 43Q20 77 50 75Q80 75 85 43Z','#91b9d0')+path('M24 35q8-15 14 0t14 0t14 0t14 0','none',k==='noodle'?'#e5ba66':'#fff',5);}
    else if(k==='egg'){b=ellipse(50,43,24,32,'#fff3d8')+ellipse(54,52,12,13,'#f1b954');}
    else if(['potato','mushroom','pepper'].includes(k)){if(k==='mushroom')b=path('M42 40h16l5 32H37Z','#f3e4c6')+path('M12 43Q14 6 50 10Q86 6 88 43Z','#ba8d84')+ellipse(36,28,6,4,'#f7e3d3')+ellipse(66,25,5,4,'#f7e3d3');else b=ellipse(50,47,25,28,k==='potato'?'#dbbc7a':'#80ad68')+path('M47 23q-6-12 9-15','none','#54734d',5)+ellipse(42,42,3,2,'#b29b64');}
    else if(k==='shrimp'){b=path('M30 58Q6 21 49 18Q85 22 68 53Q52 72 39 49Q51 57 56 42Q61 29 43 32Q28 35 38 46Z','#eea394','#c47775')+path('M28 57l-15 9 20 6 7-15','#e48e87')+path('M37 24l-5 14m19-15l-3 12m14 2l-10 2','none','#fff1d6',3);}
    else if(k==='salmon'){b=path('M18 30Q49 9 81 35L75 63Q45 78 18 58Z','#f09582','#bd766d')+path('M29 25l6 40m13-42l5 43m13-37l4 31','none','#ffe5ca',4);}
    else {b=ellipse(50,45,32,k==='sausage'?15:24,k==='beef'?'#b96f6a':k==='chicken'?'#e9b193':k==='pork'?'#dea59c':'#cf8c66')+path('M29 43q20-20 41 0','none','#f8d9b7',4);}
    return svg(b);
  }
  function food(r){if(typeof r==='string')r=D.recipe(r);if(!r)return ingredient('bread');const sauce=r.items.find(k=>palette[k]);const col=palette[sauce]||'#e9b34f';let b=ellipse(50,65,44,10,'#dae8e4');
    if(r.method==='ice')b+=path('M31 44h38L50 76Z','#ddae71')+path('M27 44q-6-13 9-19-1-13 14-18 17 5 14 17 14 5 9 20Z','#fff2d4')+path('M32 32q18-12 36 0M30 42q20-9 40 0','none',col,6)+(r.items.includes('stick')?path('M65 26l8-22 5 2-8 23M72 37l13-18 4 3-13 18','#765047'):'');
    else if(r.stall==='tea')b+=path('M28 20h44l-6 51H34Z','#e9c29a','#91a6a3')+path('M26 20h48M55 20l7-18','none','#819ea1',5)+ellipse(42,59,3,3,'#69514b')+ellipse(53,63,3,3,'#69514b')+ellipse(60,58,3,3,'#69514b')+path('M32 36h37v10H33Z',col);
    else if(r.stall==='hot')b+=ellipse(50,44,40,20,'#e6b777')+ellipse(50,42,32,12,'#c77a61')+path('M24 37l10 9 10-9 10 9 10-9 10 9','none',col,5);
    else if(r.stall==='grill')b+=path('M15 65l70-49','none','#9b795b',4)+[25,43,61].map((x,i)=>`<rect x="${x}" y="${42-i*10}" width="21" height="21" rx="5" fill="${r.items.includes('pepper')?'#8bb86b':'#cb8d69'}" transform="rotate(-25 ${x} ${42-i*10})"/>`).join('');
    else if(r.name.includes('汉堡'))b+=path('M17 36Q22 9 50 13Q79 9 84 36Z','#e7b875')+path('M20 40h60v10H20Z','#7c5744')+path('M19 50l15 8 15-8 17 9 16-9','#f1cb62')+path('M18 59h65q-2 17-33 15-30 0-32-15Z','#e7b875');
    else if(r.name.includes('披萨'))b+=path('M14 67L51 10 89 67Z','#e8c07c','#c79664')+path('M24 59l27-39 27 39Z','#f0d38c')+[35,52,65].map((x,i)=>ellipse(x,52-i%2*14,6,6,'#ce7866')).join('');
    else if(r.name.includes('蛋糕'))b+=path('M22 33l46-16 12 43-58 8Z','#e5b993')+path('M22 33l46-16 7 17-53 16Z',col)+ellipse(51,24,7,8,r.items.includes('strawberry')?'#dc6e80':'#7b554e');
    else if(r.name.includes('薯条'))b+=path('M25 28l5 35m7-42l5 40m6-43l6 42m7-35l4 38m8-37l1 30','none','#eac361',7)+path('M22 45h56l-6 29H28Z','#d97973');
    else if(r.name.includes('寿司'))b+=ellipse(50,51,32,18,'#fff5e6')+path('M18 35q32-18 64 0l-3 16q-29-12-59 0Z','#ed9d86')+path('M47 28h9v34h-9Z','#586e60');
    else if(r.name.includes('牛排')||r.name.includes('鸡腿')||r.name.includes('鸡块'))b+=ellipse(48,43,29,22,'#bd825e')+path('M31 32l31 22m-24-29l30 22','none','#8d654f',3)+ellipse(80,55,8,5,'#dcbf6f');
    else {b+=path('M13 42h74Q80 73 50 75 20 73 13 42Z','#a5c9c9')+ellipse(50,42,36,12,'#efdbaa')+path('M25 38q7-11 14 0t14 0t14 0t12 0','none',r.name.includes('面')?'#dcac61':'#fff3d4',4)+ellipse(40,42,5,4,'#e99e6f')+ellipse(64,36,5,4,'#85a77a');}
    return svg(b);
  }
  function animal(type,pose='stand',t=0){const colors=['#f2e5d8','#cda789','#e3a16e','#eee9e1'];const c=colors[type]||'#d2b79e',feet=pose==='walk'?Math.sin(t*9)*4:0;let b='';
    const seated=pose==='sit'||pose==='eat';b+=ellipse(50,75,25,4,'#314e4722');b+=ellipse(38,64+feet,seated?11:7,seated?6:12,c)+ellipse(63,64-feet,seated?11:7,seated?6:12,c)+ellipse(49,49,22,25,c)+ellipse(28,48-feet,7,14,c)+ellipse(72,48+feet,7,14,c)+ellipse(50,54,13,15,'#faf0de');
    if(type===0)b+=ellipse(37,9,7,19,c)+ellipse(62,9,7,19,c)+ellipse(37,9,3,13,'#e9b8b3')+ellipse(62,9,3,13,'#e9b8b3');
    else if(type===1)b+=path('M34 16L25 2m4 7-9-1m11 3 2-10M65 16L75 2m-4 7 9-1m-12 3-1-10','none','#977b68',4)+ellipse(27,22,10,6,c)+ellipse(73,22,10,6,c);
    else if(type===2)b+=path('M25 25L25 2 43 15M57 15L75 2 75 25',c)+path('M28 18L29 8 36 16M64 16L71 8 72 18','#76544e');
    else b+=ellipse(29,13,10,10,'#58616a')+ellipse(70,13,10,10,'#58616a');
    b+=ellipse(50,29,26,23,c);if(type===3)b+=ellipse(37,28,8,10,'#596269')+ellipse(63,28,8,10,'#596269');if(type===2)b+=path('M25 31L49 40 75 31Q71 54 50 52 28 50 25 31','#f7e8d0');
    b+=ellipse(39,28,2.7,3.7,'#3f4a48')+ellipse(62,28,2.7,3.7,'#3f4a48')+ellipse(50,36,3.3,2.5,'#6c5752')+path('M45 42q5 5 10 0','none','#7c6158',1.6)+ellipse(31,36,4,2,'#e7b0a1')+ellipse(70,36,4,2,'#e7b0a1');
    if(pose==='eat')b+=path('M30 55l14-7m25 7-14-7','none',c,10)+ellipse(50,49,9,4,'#e8be76');return svg(b);
  }
  root.RestaurantArt={food,ingredient,animal,svg,path,ellipse};
})(typeof globalThis!=='undefined'?globalThis:this);
