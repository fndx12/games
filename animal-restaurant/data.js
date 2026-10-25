(function(root,factory){const data=factory();if(typeof module==='object'&&module.exports)module.exports=data;else root.RestaurantData=data;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const ingredients={
    bread:['面包',3,'grain'],sausage:['香肠',4,'meat'],cone:['蛋筒',2,'grain'],cream:['冰淇淋原料',4,'dairy'],stick:['巧克力棒',1,'dairy'],
    chicken:['鸡肉',4,'meat'],beef:['牛肉',5,'meat'],mushroom:['蘑菇',2,'vegetable'],pepper:['青椒',2,'vegetable'],milk:['牛奶',4,'dairy'],tea:['茶叶',1,'dairy'],pearl:['珍珠',2,'dairy'],
    rice:['米饭',3,'grain'],egg:['鸡蛋',2,'meat'],noodle:['面条',3,'grain'],pizza:['披萨饼底',3,'grain'],wrapper:['饺子皮',3,'grain'],pork:['猪肉',5,'meat'],potato:['土豆',2,'vegetable'],cake:['蛋糕胚',5,'grain'],shrimp:['虾仁',6,'meat'],salmon:['三文鱼',6,'meat'],
    ketchup:['番茄酱',0,'sauce'],cheese:['芝士酱',0,'sauce'],chili:['辣椒酱',0,'sauce'],mustard:['蜂蜜芥末酱',0,'sauce'],vanilla:['香草糖浆',0,'sauce'],strawberry:['草莓酱',0,'sauce'],chocolate:['巧克力酱',0,'sauce'],matcha:['抹茶糖浆',0,'sauce'],cumin:['孜然',0,'sauce'],honey:['蜂蜜酱',0,'sauce'],garlic:['蒜香酱',0,'sauce'],salt:['盐',0,'sauce'],soy:['酱油',0,'sauce'],vinegar:['醋',0,'sauce'],blackpepper:['黑椒酱',0,'sauce'],sushi:['寿司醋',0,'sauce'],broth:['高汤调料',0,'sauce']
  };
  const recipes=[];
  function add(id,name,items,method,price,level,stage,group,stall=null){recipes.push({id,name,items,method,price,level,stage,group,stall});}
  const hot=[['经典热狗','ketchup'],['芝士热狗','cheese'],['香辣热狗','chili'],['蜂蜜芥末热狗','mustard'],['双拼热狗','ketchup','cheese']];
  hot.forEach((r,i)=>add('hot'+i,r[0],['bread','sausage',...r.slice(1)],'stack',[12,13,14,15,16][i],[1,1,2,3,4][i],0,0,'hot'));
  const ice=[['香草冰淇淋','vanilla'],['草莓冰淇淋','strawberry'],['巧克力冰淇淋','chocolate'],['抹茶冰淇淋','matcha'],['豪华冰淇淋','vanilla']];
  ice.forEach((r,i)=>add('ice'+i,r[0],['cone','cream',r[1],...(i===4?['stick','stick']:[])],'ice',[10,12,13,14,18][i],[1,1,2,3,4][i],0,1,'ice'));
  const grill=[['孜然鸡肉串','chicken','cumin'],['香辣牛肉串','beef','chili'],['蜂蜜香肠串','sausage','honey'],['蒜香蘑菇串','mushroom','garlic'],['蔬菜串','mushroom','pepper','salt']];
  grill.forEach((r,i)=>add('grill'+i,r[0],r.slice(1),'pot',[12,15,12,10,12][i],[1,1,2,3,4][i],0,3,'grill'));
  const tea=[['原味奶茶'],['珍珠奶茶','pearl'],['草莓奶茶','strawberry'],['巧克力奶茶','chocolate'],['抹茶奶茶','matcha']];
  tea.forEach((r,i)=>add('tea'+i,r[0],['tea','milk',...r.slice(1)],'drink',[10,13,12,13,14][i],[1,1,2,3,4][i],0,1,'tea'));
  [
    ['黄金蛋炒饭',['rice','egg','soy'],'pot',15,2],['番茄鸡蛋面',['noodle','egg','ketchup'],'pot',16,2],['芝士汉堡',['bread','beef','cheese'],'stack',18,0],['香肠披萨',['pizza','sausage','ketchup'],'pot',22,3],
    ['猪肉饺子',['wrapper','pork','vinegar'],'pot',17,2],['薯条',['potato','ketchup'],'pot',12,3],['草莓蛋糕',['cake','strawberry'],'stack',20,0],['鸡块',['chicken','mustard'],'pot',16,3]
  ].forEach((r,i)=>add('small'+i,...r.slice(0,4),[5,5,6,6,7,7,8,9][i],1,r[4]));
  [
    ['黑椒牛排',['beef','potato','blackpepper'],'pot',30,3],['鲜虾炒饭',['rice','shrimp','soy'],'pot',24,2],['肉酱意面',['noodle','beef','ketchup'],'pot',23,2],['三文鱼寿司',['rice','salmon','sushi'],'stack',26,0],
    ['蜜汁鸡腿',['chicken','honey'],'pot',25,3],['海鲜披萨',['pizza','shrimp','ketchup'],'pot',28,3],['巧克力熔岩蛋糕',['cake','chocolate'],'pot',25,3],['豪华海鲜面',['noodle','shrimp','broth'],'pot',29,2]
  ].forEach((r,i)=>add('large'+i,...r.slice(0,4),[10,10,11,11,12,13,14,15][i],2,r[4]));
  const stages=[{name:'路边小摊',level:1,cost:0,seats:2,max:3,seatCost:50,cook:3,capacity:100},{name:'小饭店',level:5,cost:800,seats:2,max:6,seatCost:100,cook:4,capacity:300},{name:'大饭店',level:10,cost:1500,seats:4,max:10,seatCost:200,cook:5,capacity:600}];
  const stalls={hot:'热狗摊',ice:'冰淇淋摊',grill:'烧烤串摊',tea:'奶茶摊'};
  const colors={pink:['樱花粉','#eea7b7'],yellow:['奶油黄','#f3d781'],mint:['薄荷绿','#84cfb5'],blue:['天空蓝','#8cbfe5']};
  const machines=[{name:'叠放料理机',price:300,stage:1,group:0},{name:'甜品饮品机',price:400,stage:1,group:1},{name:'米面料理机',price:500,stage:2,group:2},{name:'烤炸料理机',price:600,stage:2,group:3}];
  const decor={plant:[{name:'普通盆栽',price:30,bonus:.2},{name:'大型盆栽',price:100,bonus:.3}],picture:[{name:'普通挂画',price:40,bonus:.2},{name:'大型挂画',price:120,bonus:.3}]};
  const seeds={potato:{name:'土豆种子',price:3,grow:90,yield:3,item:'potato'},pepper:{name:'青椒种子',price:3,grow:100,yield:3,item:'pepper'},mushroom:{name:'蘑菇菌包',price:4,grow:120,yield:3,item:'mushroom'},daisy:{name:'雏菊种子',price:5,grow:45,bloom:150},tulip:{name:'郁金香种子',price:8,grow:65,bloom:240}};
  const config={landPrice:35,petPrice:80,petFoodPrice:8,petWaterPrice:3,petNeedSeconds:180,machineSeconds:8,eatSeconds:3,paySeconds:1,finishSeconds:1,registerPosition:{x:11.5,y:8.3},saveKey:'animalRestaurantSaveV1'};
  return {ingredients,recipes,stages,stalls,colors,machines,decor,seeds,config,recipe:id=>recipes.find(r=>r.id===id)};
});
