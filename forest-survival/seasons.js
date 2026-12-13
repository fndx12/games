export const seasonNames=['春季','夏季','秋季','冬季'];

export function updateSeason(state){
  const day=Math.floor(state.time/600);
  const season=state.mode==='explore'&&state.fixedSeason!=null?state.fixedSeason:Math.floor(day/15)%4;
  if(state.weatherDay!==day||state.season!==season){
    state.snowing=season===3&&Math.random()<.5;
    state.weatherDay=day;
    state.season=season;
  }
}

export function preyInSeason(index,season){
  if(index>=24)return season===3?index===24||index===26:season===2?index!==27:true;
  if(season<2||season==null)return true;
  // Round across species so the autumn total is 18 of 24.
  if(season===2)return ![5,10,11,15,19,23].includes(index);
  // The creek fish remain available. Lake and plunge-pool fish do not.
  return index<3||index>=6&&index<9||index>=12&&index<15||
    index>=16&&index<18||index===22;
}
