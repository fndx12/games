const storageKey='forgotten-realm-audio';

export function createAudio(){
  const effects=document.querySelector('#effects-volume');
  let volume=.72;
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(Number.isFinite(saved?.effects))volume=Math.max(0,Math.min(1,saved.effects));
    if(saved)localStorage.setItem(storageKey,JSON.stringify({effects:volume}));
  }catch{}
  effects.value=volume;
  effects.oninput=()=>{
    volume=effects.valueAsNumber;
    try{localStorage.setItem(storageKey,JSON.stringify({effects:volume}));}catch{}
  };
  return {effects:()=>volume};
}
