import {modes,slotInfo} from './saves.js?v=5';
const $=id=>document.getElementById(id);
const loading=$('world-loading');
const quality=$('quality');
try{quality.value=localStorage.getItem('forestQuality')||'medium';}catch{}
quality.addEventListener('change',()=>{
  try{localStorage.setItem('forestQuality',quality.value);}catch{}
});
let currentMode='survival',currentSlot=0,world;
async function loadWorld(selection){
  const previous=document.querySelector('dialog[open]');
  previous?.close();
  loading.showModal();
  $('load-message').textContent='正在准备森林模型和存档…';
  $('load-progress').removeAttribute('value');
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  try{
    const game=await (world??=import('./game.js?v=5').catch(error=>{world=null;throw error;}));
    $('load-progress').value=80;
    game.openGame(selection);
    $('load-progress').value=100;
    loading.close();
  }catch(error){
    console.error(error);
    $('load-message').textContent=error.message==='Saved game unavailable'?'这个旧存档属于其他模式，或内容无法读取。原存档仍保留。':'无法进入游戏，请返回后重试。';
    $('load-progress').value=0;
    $('retry-load').hidden=false;
  }
}
$('retry-load').onclick=()=>{
  loading.close();
  $('retry-load').hidden=true;
  showSlots(currentMode);
};
loading.addEventListener('cancel',event=>event.preventDefault());
$('settings').onclick=()=>$('options').showModal();
$('close').onclick=()=>$('options').close();
function showSlots(mode){
  currentMode=mode;
  $('mode-title').textContent=modes[mode]+'存档';
  $('slot-list').replaceChildren();
  for(let slot=0;slot<3;slot++){
    const saved=slotInfo(localStorage,mode,slot), row=document.createElement('div');
    row.className='slot-row';
    const label=document.createElement('span');
    label.textContent=saved?`存档 ${slot+1} · ${saved.name}${saved.day?` · 第 ${saved.day} 天`:''}`:`存档 ${slot+1} · 空`;
    row.append(label);
    if(saved){
      const resume=document.createElement('button');resume.textContent='继续';
      resume.onclick=()=>loadWorld({mode,slot,resume:true});
      row.append(resume);
    }
    const create=document.createElement('button');create.textContent=saved?'重开':'新游戏';
    create.onclick=()=>{
      currentSlot=slot;$('slots').close();openCreator(Boolean(saved));
    };
    row.append(create);$('slot-list').append(row);
  }
  $('slots').showModal();
}
function openCreator(existing){
  $('talents').hidden=currentMode==='explore';
  $('origin-row').hidden=currentMode==='survival';
  const island=$('origin').querySelector('[value=island]');
  island.hidden=island.disabled=currentMode!=='clan';
  if(island.disabled&&island.selected)$('origin').value='forest';
  $('create-warning').textContent=existing?'首次手动或睡觉保存时会替换此存档。':'';
  $('creator').showModal();
}
$('survival-mode').onclick=()=>showSlots('survival');
$('clan-mode').onclick=()=>showSlots('clan');
$('explore-mode').onclick=()=>showSlots('explore');
$('exit-slots').onclick=()=>$('slots').close();
$('cancel-create').onclick=()=>{$('creator').close();showSlots(currentMode);};
$('random').onclick=()=>$('name').value=['松叶','夜影','雪羽','溪石','灰尾','霜爪'][Math.floor(Math.random()*6)];
$('enter').onclick=()=>{
  if(currentMode!=='explore'&&$('talents').querySelectorAll('input:checked').length!==2){
    $('create-warning').textContent='请选择两种天赋。';return;
  }
  if(currentMode==='clan'&&$('origin').value==='island'&&!$('talents').querySelector('[value=swim]').checked){
    $('create-warning').textContent='选择湖心岛营地需要族长拥有游泳天赋。';return;
  }
  loadWorld({mode:currentMode,slot:currentSlot,resume:false});
  $('death').close();
};
