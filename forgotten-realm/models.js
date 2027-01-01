import {weapons,slotOf,attachments} from './equipment.js?v=6';
import * as T from '../forest-survival/three.module.js';

export const material=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.86,...options});
export function mesh(parent,geometry,mat,x=0,y=0,z=0){
  const part=new T.Mesh(geometry,mat);part.position.set(x,y,z);
  part.castShadow=true;part.receiveShadow=true;parent.add(part);return part;
}
export function joint(parent,x=0,y=0,z=0){
  const group=new T.Group();group.position.set(x,y,z);parent.add(group);return group;
}
function bone(parent,name,x=0,y=0,z=0){
  const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);return b;
}
function oval(parent,mat,x,y,z,rx,ry,rz){
  const part=mesh(parent,new T.SphereGeometry(1,16,12),mat,x,y,z);
  part.scale.set(rx,ry,rz);return part;
}
// Elliptical cross-sections form shaped clothing, boots and the sculpted jaw.
function profile(parent,mat,rings,sides=18){
  const positions=[],indices=[];
  for(const [y,rx,rz,cx=0,cz=0] of rings)for(let j=0;j<sides;j++){
    const a=j/sides*Math.PI*2;
    positions.push(cx+Math.cos(a)*rx,y,cz+Math.sin(a)*rz);
  }
  for(let i=1;i<rings.length;i++)for(let j=0;j<sides;j++){
    const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
    indices.push(a,a+sides,b,b,a+sides,b+sides);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return mesh(parent,geo,mat);
}
function ribbon(parent,points,radius,mat){
  return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),18,radius,6,false),mat);
}
const leather=material('#543529'), binding=material('#ad7647'), brass=material('#d1aa61',{metalness:.55});
const steel=material('#bbddd5',{metalness:.64,roughness:.34}), wood=material('#814c31');
const elementalSteel={fire:material('#ec8d55',{emissive:'#793018'}),ice:material('#9bd8ef',{emissive:'#267293'}),storm:material('#ffde7f',{emissive:'#96682d'})};
export function gear(parent,kind){
  const element=weapons[kind]?.element,metal=elementalSteel[element]??steel;
  const g=joint(parent);
  if(kind==='staff'){
    ribbon(g,[[0,-.45,0],[0,.2,0],[.06,.61,0],[0,.91,0]],.034,wood);
    for(const side of [-1,1])ribbon(g,[[0,.58,0],[side*.12,.70,0],[side*.10,.92,0],[side*.035,1,0]],.021,brass);
    mesh(g,new T.OctahedronGeometry(.13),elementalSteel.storm,0,.91,0);
  }else if(kind==='spear'){
    mesh(g,new T.CylinderGeometry(.019,.019,1.29,9),wood,0,.37);
    const point=new T.Shape();
    point.moveTo(-.029,.98);point.quadraticCurveTo(-.088,1.11,0,1.33);point.quadraticCurveTo(.088,1.11,.029,.98);point.closePath();
    mesh(g,new T.ExtrudeGeometry(point,{depth:.022,bevelThickness:.008,bevelSize:.009,bevelSegments:1}),steel);
    for(let i=0;i<5;i++)mesh(g,new T.CylinderGeometry(.026,.026,.016,9),brass,0,.88+i*.028);
  }else if(slotOf(kind)==='sword'){
    const length=kind==='greatsword'?1.28:kind==='longsword'?1.03:.77;
    const width=kind==='greatsword'?.097:kind==='longsword'?.064:.053;
    const blade=new T.Shape();
    blade.moveTo(-width,.11);blade.lineTo(width,.11);blade.lineTo(width*.72,length-.12);blade.lineTo(0,length);blade.lineTo(-width*.72,length-.12);blade.closePath();
    mesh(g,new T.ExtrudeGeometry(blade,{depth:.018,bevelEnabled:true,bevelSize:.012,bevelThickness:.01,bevelSegments:1,steps:1}),metal);
    ribbon(g,[[-.13,.12,0],[0,.08,0],[.13,.12,0]],.024,brass);
    mesh(g,new T.CylinderGeometry(.026,.029,.16,9),leather,0,-.014);
    oval(g,brass,0,-.10,0,.038,.037,.035);
    if(kind!=='sword')ribbon(g,[[0,.16,.03],[0,length*.55,.031],[0,length-.17,.027]],.011,brass);
  }else if(slotOf(kind)==='shield'){
    const s=new T.Shape();s.moveTo(0,.29);s.lineTo(.23,.16);s.quadraticCurveTo(.26,-.13,0,-.31);s.quadraticCurveTo(-.26,-.13,-.23,.16);s.closePath();
    mesh(g,new T.ExtrudeGeometry(s,{depth:.04,bevelEnabled:true,bevelThickness:.018,bevelSize:.02,bevelSegments:1}),kind==='ironshield'?steel:wood);
    ribbon(g,[[0,.23,.062],[.12,.11,.065],[0,-.18,.065],[-.12,.11,.065],[0,.23,.062]],.013,brass);
    oval(g,steel,0,.03,.077,.061,.061,.042);
    for(const x of [-.17,.17])for(const y of [-.065,.13])oval(g,brass,x,y,.068,.018,.018,.012);
  }else{
    ribbon(g,[[0,-.48,0],[.13,-.38,0],[.2,-.18,0],[.24,0,0],[.2,.18,0],[.13,.38,0],[0,.48,0]],.027,element?metal:wood);
    ribbon(g,[[0,-.48,0],[0,0,0],[0,.48,0]],.005,material('#f0e1b1'));
    oval(g,leather,.24,0,0,.04,.09,.04);
    if(kind==='longbow'||element){
      g.scale.y=1.53;
      for(const y of [-.38,.38])oval(g,brass,.13,y,0,.033,.062,.032);
    }
  }
  if(element){
    const offset=slotOf(kind)==='bow'?.23:0;
    for(const side of [-1,1])oval(g,metal,offset+side*.09,.22,.03,.034,.085,.035).rotation.z=side*.45;
  }
  return g;
}

export function hero(scene,appearance={}){
  const root=joint(scene), hips=bone(root,'pelvis',0,.91), spine=bone(hips,'spine');
  const skin=material(appearance.skin??'#ce936b'), tunic=material(appearance.clothes??'#386b57'), trim=material('#9da66a'), mantle=material('#26534b');
  const pants=material('#4b4c42'), hair=material(appearance.hair??'#533223'), highlights=material('#87543a');
  const white=material('#f2e6d5'), iris=material('#497747'), pupil=material('#172923');
  profile(spine,tunic,[[-.14,.18,.11],[-.11,.23,.133],[.06,.166,.12],[.23,.194,.124],[.40,.248,.127],[.48,.207,.11],[.53,.075,.07],[.54,.003,.003]]);
  profile(spine,trim,[[-.145,.181,.112],[-.115,.232,.135]]);
  profile(spine,leather,[[.019,.188,.131],[.076,.185,.128]]);
  mesh(spine,new T.BoxGeometry(.103,.069,.021),brass,0,.049,.134);
  const satchel=oval(spine,leather,.185,-.025,-.03,.095,.11,.075);satchel.rotation.z=-.22;
  ribbon(spine,[[-.207,.458,.092],[-.108,.37,.12],[.015,.237,.13],[.158,.087,.107]],.023,binding);
  ribbon(spine,[[-.207,.458,-.092],[-.09,.36,-.12],[.158,.087,-.117]],.02,leather);
  const collar=profile(spine,mantle,[[.43,.132,.1],[.48,.089,.079],[.525,.076,.072]]);
  collar.rotation.z=.07;
  oval(spine,skin,0,.52,0,.072,.103,.07);
  const head=bone(spine,'head',0,.61,.011);
  profile(head,skin,[[-.055,.008,.015,0,.05],[-.044,.07,.054,0,.034],[.001,.103,.079,0,.012],[.063,.121,.103],[.133,.115,.103,0,-.014],[.187,.083,.08,0,-.018],[.205,.006,.009]]);
  for(const side of [-1,1]){
    oval(head,skin,side*.115,.056,-.009,.028,.043,.018);
    const eye=oval(head,white,side*.052,.077,.088,.035,.016,.017);eye.rotation.y=side*.2;
    oval(head,iris,side*.052,.077,.103,.017,.017,.007);
    oval(head,pupil,side*.052,.077,.109,.007,.011,.004);
    oval(head,white,side*.048,.083,.111,.004,.004,.003);
    ribbon(head,[[side*.023,.104,.103],[side*.055,.109,.103],[side*.086,.102,.09]],.008,hair);
  }
  oval(head,skin,0,.051,.102,.025,.045,.035);
  ribbon(head,[[-.034,.007,.091],[0,.006,.103],[.032,.01,.091]],.0035,material('#965950'));
  function lock(points,width,mat){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const vertices=[],indices=[];
    const reference=new T.Vector3(1,0,0);
    for(let i=0;i<=10;i++){
      const t=i/10,center=curve.getPoint(t),axis=curve.getTangent(t);
      const side=new T.Vector3().crossVectors(axis,reference).normalize();
      const top=new T.Vector3().crossVectors(side,axis).normalize();
      const taper=(.24+.76*Math.sin(Math.PI*(.09+.91*t)))*(1-t*.47);
      for(let j=0;j<8;j++){
        const a=j/8*Math.PI*2;
        const p=center.clone().addScaledVector(top,Math.cos(a)*width*taper)
          .addScaledVector(side,Math.sin(a)*width*taper*.46);
        vertices.push(p.x,p.y,p.z);
        if(i){
          const prev=(i-1)*8+j,next=(i-1)*8+(j+1)%8;
          indices.push(prev,next,prev+8,next,next+8,prev+8);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
    mesh(head,geo,mat);
  }
  const mid=material('#694331',{side:T.DoubleSide});
  hair.side=highlights.side=T.DoubleSide;
  // Close the short cut along the scalp, under the individual swept locks.
  const scalpPositions=[],scalpIndices=[],segments=32,rows=10;
  for(let i=0;i<=rows;i++){
    for(let j=0;j<=segments;j++){
      const a=j/segments*Math.PI*2,front=(Math.sin(a)+1)*.5;
      const cutoff=1.69-front*.49+.065*Math.sin(a*5);
      const polar=cutoff*i/rows;
      scalpPositions.push(Math.cos(a)*Math.sin(polar)*.130,
        .106+Math.cos(polar)*.121,Math.sin(a)*Math.sin(polar)*(.124-.017*front)-.010);
      if(i&&j){
        const k=i*(segments+1)+j;
        scalpIndices.push(k,k-1,k-segments-1,k-1,k-segments-2,k-segments-1);
      }
    }
  }
  const scalpGeometry=new T.BufferGeometry();
  scalpGeometry.setAttribute('position',new T.Float32BufferAttribute(scalpPositions,3));
  scalpGeometry.setIndex(scalpIndices);scalpGeometry.computeVertexNormals();
  mesh(head,scalpGeometry,hair);
  for(let i=0;i<7;i++){
    const x=(i-3)*.031,k=1-Math.abs(i-3)*.07;
    const end=.088+.014*Math.cos(i*1.9);
    lock([[x,.224*k,-.017],[x+.01,.214*k,-.089],[x-.004,.147,-.125],[x+.014,end,-.109]],
      .044+.005*Math.sin(i*2.3),i%3===0?mid:hair);
  }
  for(let i=0;i<6;i++){
    const root=.095-i*.032;
    lock([[root,.224,-.015],[root-.034,.217+i*.003,.043],[root-.073,.168-i*.002,.093],
      [root-.084,.116+(i%3)*.012,.103]],.043,i%3===1?highlights:mid);
  }
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      lock([[side*(.065+i*.012),.194,-.074],
        [side*.111,.149,-.05+i*.025],[side*.123,.105,-.053+i*.031],
        [side*.119,.063+i*.012,-.046+i*.031]],.031,i===2?mid:hair);
    }
  }
  const arms=[],legs=[];
  for(const side of [-1,1]){
    const label=side<0?'left':'right';
    const shoulder=bone(spine,label+' shoulder',side*.226,.398);
    profile(shoulder,tunic,[[-.25,.061,.061],[-.19,.079,.072],[-.055,.099,.091],[.04,.074,.068],[.062,.005,.004]]);
    const elbow=bone(shoulder,label+' elbow',0,-.258);
    profile(elbow,skin,[[-.245,.04,.034],[-.17,.049,.043],[-.057,.062,.052],[.042,.049,.046]]);
    profile(elbow,mantle,[[-.213,.045,.04],[-.084,.062,.052],[-.069,.053,.05]]);
    profile(elbow,trim,[[-.211,.047,.041],[-.192,.048,.042]]);
    const palm=bone(elbow,label+' wrist',0,-.25);
    oval(palm,leather,0,-.019,0,.042,.053,.025);
    for(let i=0;i<4;i++)oval(palm,skin,(i-1.5)*.018,-.060+(i===0?.008:0),.005,.009,.025,.012);
    oval(palm,skin,side*.039,-.027,.014,.014,.026,.014).rotation.z=side*.42;
    arms.push({shoulder,elbow,palm});
    const thigh=bone(hips,label+' hip',side*.117,.005);
    profile(thigh,pants,[[-.49,.062,.063],[-.39,.078,.077],[-.17,.105,.089],[.024,.102,.089]]);
    const knee=bone(thigh,label+' knee',0,-.435);
    profile(knee,leather,[[-.385,.066,.067],[-.28,.069,.067],[-.105,.08,.078],[-.015,.079,.078],[.008,.071,.072]]);
    profile(knee,binding,[[-.083,.084,.081],[-.06,.083,.082]]);
    const foot=bone(knee,label+' ankle',0,-.385);
    profile(foot,leather,[[-.075,.069,.126,0,.058],[-.057,.079,.133,0,.058],[.016,.071,.115,0,.043],[.064,.059,.057]]);
    profile(foot,pants,[[-.085,.072,.124,0,.059],[-.073,.078,.134,0,.059]]);
    legs.push({thigh,knee,foot});
  }
  const outfitKnight=joint(spine),outfitRanger=joint(spine),winter=joint(spine);
  const fur=material('#eee9dc',{roughness:1}),winterCloth=material('#c4d0ce',{roughness:.85});
  profile(winter,winterCloth,[[-.15,.24,.145],[.12,.19,.14],[.39,.26,.16],[.52,.11,.09]]);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    oval(winter,fur,Math.cos(a)*.16,.44+Math.sin(a*2)*.021,Math.sin(a)*.126,.073,.076,.066);
  }
  const boots=legs.map(({knee})=>oval(knee,fur,0,-.075,0,.091,.073,.09));
  winter.visible=false;boots.forEach(boot=>boot.visible=false);
  const plate=material('#c6d1cc',{metalness:.58,roughness:.38});
  profile(outfitKnight,plate,[[.11,.171,.136],[.23,.20,.139],[.39,.242,.148],[.45,.202,.129]]);
  for(const side of [-1,1]){
    oval(outfitKnight,plate,side*.244,.394,0,.093,.109,.12);
    ribbon(outfitKnight,[[side*.265,.42,.076],[side*.17,.26,.14],[side*.104,.16,.127]],.012,brass);
  }
  profile(outfitRanger,mantle,[[.31,.242,.146],[.39,.267,.138],[.48,.177,.102]]);
  profile(outfitRanger,binding,[[.19,.196,.128],[.204,.199,.131]]);
  outfitKnight.visible=outfitRanger.visible=false;
  const fishingRod=joint(arms[0].palm,0,-.052,.045);
  ribbon(fishingRod,[[0,0,0],[.02,.43,0],[.09,.88,.015],[.13,1.06,.044]],.015,wood);
  oval(fishingRod,steel,.024,.075,.025,.052,.041,.047);
  fishingRod.rotation.x=.69;fishingRod.visible=false;
  const variants={};
  const fusion=joint(arms[1].palm,0,-.045,.55),fuseParts={};
  for(const [kind,trait] of Object.entries(attachments)){
    const mat=material(trait.color,trait.element?{emissive:trait.color,emissiveIntensity:.48}:{flatShading:true});
    const part=mesh(fusion,kind==='wood'?new T.CylinderGeometry(.04,.069,.91,7):kind==='rock'?new T.DodecahedronGeometry(.19,0):
      kind==='horn'||kind==='fang'?new T.ConeGeometry(.073,.34,7):new T.OctahedronGeometry(.16,0),mat);
    part.rotation.x=Math.PI*.5;part.visible=false;fuseParts[kind]=part;
  }
  fusion.visible=false;
  for(const kind of (appearance.noGear?[]:[...Object.keys(weapons),'shield','ironshield'])){
    const slot=slotOf(kind);
    const held=gear(slot==='sword'?arms[1].palm:slot==='shield'?arms[0].elbow:arms[0].palm,kind);
    const stored=gear(spine,kind);
    if(slot==='sword'){
      held.position.set(0,-.046,.023);held.rotation.x=Math.PI/2;
      stored.position.set(.13,.12,-.156);stored.rotation.set(.14,0,-.46);
    }else if(slot==='shield'){
      held.position.set(-.032,-.135,.075);stored.position.set(-.064,.231,-.169);stored.rotation.y=Math.PI;
    }else{
      held.position.set(-.126,-.064,0);stored.position.set(-.16,.25,-.2);stored.rotation.z=-.54;
    }
    held.visible=stored.visible=false;variants[kind]={held,stored,slot};
  }
  const glider=joint(root,0,2.38,.01), sail=material('#d78a4f',{side:T.DoubleSide});
  const cloth=new T.BufferGeometry();
  cloth.setAttribute('position',new T.Float32BufferAttribute([
    0,.37,.55,-1.16,.02,.08,0,.24,-.59,
    0,.37,.55,0,.24,-.59,1.16,.02,.08,
    -1.16,.02,.08,-.69,.15,-.35,0,.24,-.59,
    1.16,.02,.08,0,.24,-.59,.69,.15,-.35
  ],3));cloth.computeVertexNormals();
  mesh(glider,cloth,sail);
  for(const sign of [-1,1]){
    ribbon(glider,[[0,.37,.55],[sign*.55,.24,.3],[sign*1.16,.02,.08]],.022,wood);
    ribbon(glider,[[sign*1.16,.02,.08],[sign*.56,-.28,.08],[sign*.22,-.47,.12]],.014,binding);
    ribbon(glider,[[0,.24,-.59],[sign*.47,.08,-.18],[sign*.22,-.47,.12]],.011,brass);
  }
  glider.visible=false;
  return {root,hips,spine,head,arms,legs,variants,outfitKnight,outfitRanger,winter,boots,fusion,fuseParts,fishingRod,glider};
}

export function pose(h,p,dt){
  const blend=1-Math.exp(-13*dt), damp=(o,k,v)=>{o[k]+=(v-o[k])*blend;};
  const cycle=p.stride*5.25, step=Math.sin(cycle), walk=Math.min(1,p.speed/3), climb=p.mode==='climb'||p.mode==='mantle';
  const air=p.mode==='air', swim=p.mode==='swim', glide=p.mode==='glide', strike=p.action==='attack'?Math.sin(Math.PI*p.phase):0;
  const roll=p.action==='dodge'?Math.sin(Math.PI*p.phase):0, hurt=p.action==='hurt'?Math.sin(Math.PI*p.phase):0;
  const release=p.action==='shoot'?Math.sin(Math.PI*p.phase):0;
  const resting=p.action==='sleep'||p.action==='down';
  damp(h.hips.position,'y',resting?.24:.91+Math.abs(step)*.033*walk+(swim?-.38:0)-roll*.24);
  damp(h.hips.rotation,'x',p.action==='sleep'?-Math.PI*.49:0);
  damp(h.hips.rotation,'z',p.action==='down'?Math.PI*.48:0);
  damp(h.spine.rotation,'x',resting?.09:swim?1.22:climb?.15:glide?-.09:p.speed>4?.15:.02+hurt*.2);
  damp(h.spine.rotation,'y',strike*-.9+(p.aim?.35:step*.09*walk));
  damp(h.spine.rotation,'z',p.turn*(glide?.3:.065)+hurt*.22);
  damp(h.head.rotation,'x',climb?-.33:swim?-.45:p.aim?p.pitch*.32:0);
  for(let i=0;i<2;i++){
    const side=i?1:-1,s=side*step,{shoulder,elbow}=h.arms[i],{thigh,knee,foot}=h.legs[i];
    damp(shoulder.rotation,'z',side*(glide?-.28:p.aim?(i?-.78:-.35):.15)+strike*(i?-1.18:0));
    damp(shoulder.rotation,'x',glide?-2.9:climb?-2.4+s*.62:swim?-1.7+s*1.55:
      p.block&&!i?-1.34:!i&&strike&&weapons[p.sword]?.twoHands?-1.61*strike:p.aim?-1.36:p.action==='fish'?(i?-.93:-1.42):p.action==='cook'?-.67:p.action==='magic'?-1.77:p.torch&&!i?-.94:release?(-1.15+release*.48):i&&strike?-1.76*strike:-s*.59*walk-(air?.42:0));
    damp(elbow.rotation,'x',glide?-.35:climb?-.62:p.block&&!i?-1.16:p.aim?(i?-1.65:-.30):p.torch&&!i?-1.18:-.18-Math.max(0,s)*walk*.6);
    damp(thigh.rotation,'z',p.ride?side*.38:0);
    damp(thigh.rotation,'x',p.ride?-.83:climb?s*.59-.6:swim?s*.32:air?(i?-.68:-.29):glide?-.32:s*.7*walk-roll*.78);
    damp(knee.rotation,'x',p.ride?1.20:climb?.8:swim?.2:air?.77:glide?.72:Math.max(0,s)*walk*.94+roll*.85+(p.action==='land'?.45:0));
    damp(foot.rotation,'x',climb?-.18:swim?-.38:-Math.max(0,s)*.21*walk);
  }
  for(const [kind,variant] of Object.entries(h.variants)){
    const current=p[variant.slot]===kind;
    const using=variant.slot==='sword'?p.action==='attack':variant.slot==='shield'?p.block:p.aim;
    variant.held.visible=current&&using;
    variant.stored.visible=current&&!using;
  }
  h.fusion.visible=Boolean(p.fusion)&&p.action==='attack';
  h.fusion.position.z=p.sword==='spear'?.94:.63;
  for(const [kind,part] of Object.entries(h.fuseParts))part.visible=p.fusion===kind;
  h.fishingRod.visible=p.action==='fish';
  h.winter.visible=Boolean(p.warm);h.boots.forEach(boot=>boot.visible=Boolean(p.warm));
  h.outfitKnight.visible=!p.warm&&p.talent==='knight';
  h.outfitRanger.visible=!p.warm&&p.talent==='ranger';
  h.glider.scale.lerp(new T.Vector3(glide?1:.025,glide?1:.025,glide?1:.025),blend);
  h.glider.rotation.z=-p.turn*.22;h.glider.visible=glide||h.glider.scale.x>.09;
}
