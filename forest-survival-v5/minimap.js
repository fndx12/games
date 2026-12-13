import {camps,centerZ,islandRadius,lakeRadius,radius,regionNames} from './regions.js?v=5';

export function makeMinimap(canvas){
  const ctx=canvas.getContext('2d');
  const size=152,center=size/2,r=67, scale=r/radius;
  canvas.width=canvas.height=size*2;
  ctx.scale(2,2);
  const background=document.createElement('canvas');
  background.width=background.height=size*2;
  const map=background.getContext('2d');
  map.scale(2,2);
  const biomes=[
    ['forest',-3*Math.PI/4,-Math.PI/4,'#537754'],
    ['grass',-Math.PI/4,Math.PI/4,'#92a564'],
    ['marsh',Math.PI/4,3*Math.PI/4,'#687f6d'],
    ['mountain',3*Math.PI/4,5*Math.PI/4,'#77766d']
  ];
  function disk(context,x,y,radius,color){
    context.beginPath();context.arc(x,y,radius,0,Math.PI*2);context.fillStyle=color;context.fill();
  }
  disk(map,center,center,r+3,'#182c24');
  for(const [id,from,to,color] of biomes){
    map.fillStyle=color;
    map.beginPath();map.moveTo(center,center);map.arc(center,center,r,from,to);map.fill();
    const mid=(from+to)/2;
    const x=center+Math.cos(mid)*48,z=center+Math.sin(mid)*48;
    map.font='bold 11px sans-serif';map.textAlign='center';map.textBaseline='middle';map.fillStyle='#f7f0d8';
    map.fillText(regionNames[id],x,z);
  }
  disk(map,center,center,lakeRadius*scale,'#5899a5');disk(map,center,center,islandRadius*scale,'#99ab68');
  const location=p=>[center+p.x*scale,center+(p.z-centerZ)*scale];
  return (state,yaw)=>{
    ctx.clearRect(0,0,size,size);ctx.drawImage(background,0,0,size,size);
    const frozen=state.season===3;
    if(frozen){
      ctx.beginPath();
      ctx.arc(center,center,lakeRadius*scale,0,Math.PI*2);
      ctx.arc(center,center,islandRadius*scale,0,Math.PI*2,true);
      ctx.fillStyle='#b2d5e2';ctx.fill();
    }
    if(state.mode==='clan'&&state.clan.campId==='island')disk(ctx,center,center,lakeRadius*scale,'#ffd77845');
    const territory=state.mode==='clan'&&biomes.find(([id])=>id===state.clan.campId);
    if(territory){
      const [,from,to]=territory;
      ctx.beginPath();
      ctx.arc(center,center,r,from,to);
      ctx.arc(center,center,lakeRadius*scale,to,from,true);
      ctx.closePath();ctx.fillStyle='#ffd77845';ctx.fill();
    }
    for(const [id,camp] of Object.entries(camps)){
      const [x,y]=location(camp);
      ctx.fillStyle=state.clan?.campId===id&&state.clan.members.length?'#fff4ac':'#303b30';
      ctx.beginPath();ctx.moveTo(x,y-3.7);ctx.lineTo(x+3.4,y+2.5);ctx.lineTo(x-3.4,y+2.5);ctx.fill();
    }
    for(const member of state.clan?.members??[])disk(ctx,...location(member),2.3,member.hp>0?'#dfb974':'#c48377');
    const [x,y]=location(state);
    disk(ctx,x,y,4.0,'#293b37');disk(ctx,x,y,2.8,'#fffed3');
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.sin(yaw)*7,y-Math.cos(yaw)*7);
    ctx.strokeStyle='#ffffd9';ctx.lineWidth=1.15;ctx.stroke();
  };
}
