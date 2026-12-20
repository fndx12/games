const storageKey='forgotten-realm-audio';
const defaults={enabled:true,music:.32,effects:.72};

export function createAudio(){
  let preferences={...defaults};
  try{Object.assign(preferences,JSON.parse(localStorage.getItem(storageKey))??{});}catch{}
  const player=new Audio();
  player.loop=true;player.preload='none';
  let trackURL,started=false,paused=false;
  const enabled=document.querySelector('#music-enabled');
  const music=document.querySelector('#music-volume');
  const effects=document.querySelector('#effects-volume');
  const source=document.querySelector('#music-file');
  enabled.checked=preferences.enabled;music.value=preferences.music;effects.value=preferences.effects;
  function sync(){
    player.volume=Math.max(0,Math.min(1,preferences.music));
    if(started&&!paused&&!document.hidden&&preferences.enabled&&player.getAttribute('src')){
      player.play().catch(()=>{});
    }else player.pause();
  }
  function setTrack(url){
    if(player.getAttribute('src')!==url)player.src=url;
    sync();
  }
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))setTrack('./audio/private-1.mp3');
  source.onchange=()=>{
    if(!source.files[0])return;
    if(trackURL)URL.revokeObjectURL(trackURL);
    trackURL=URL.createObjectURL(source.files[0]);
    setTrack(trackURL);
  };
  for(const input of [enabled,music,effects])input.oninput=()=>{
    preferences={enabled:enabled.checked,music:Number(music.value),effects:Number(effects.value)};
    try{localStorage.setItem(storageKey,JSON.stringify(preferences));}catch{}
    sync();
  };
  document.addEventListener('visibilitychange',sync);
  function stop(){started=false;player.pause();if(player.readyState)player.currentTime=0;}
  window.addEventListener('pagehide',stop);
  return {
    setTrack,
    start(){started=true;paused=false;sync();},
    pause(on){paused=on;sync();},
    stop,
    effects:()=>preferences.effects
  };
}
