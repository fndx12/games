import * as T from '../forest-survival/three.module.js';

const tau = Math.PI * 2;
const mix = T.MathUtils.lerp;
const material = new T.MeshStandardMaterial({vertexColors:true, roughness:.91, side:T.DoubleSide});
material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 hairSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nhairSurface=position;');
  shader.fragmentShader='varying vec3 hairSurface;\n'+shader.fragmentShader.replace('#include <color_fragment>',
    `#include <color_fragment>
    vec3 grain=hairSurface*vec3(181.0,87.0,118.0);
    float strands=sin(grain.x+0.8*sin(grain.z*0.35))*sin(grain.y+grain.z);
    float grainAA=1.0-smoothstep(1.0,3.4,length(fwidth(grain)));
    diffuseColor.rgb*=1.0+0.13*strands*grainAA;`);
};

// An elliptical cross-section follows a hand-shaped spine, with shared normals
// across the sections. This also forms the articulated legs, muzzle and tail.
export function loft(sections, paint, sides=16){
  const curve=new T.CatmullRomCurve3(sections.map(([x,y,z])=>new T.Vector3(x,y,z)));
  const positions=[],colors=[],indices=[];
  const count=(sections.length-1)*4;
  for(let i=0;i<=count;i++){
    const u=i/count, at=u*(sections.length-1), base=Math.min(Math.floor(at),sections.length-2);
    const center=curve.getPoint(u), tangent=curve.getTangent(u);
    const reference=Math.abs(tangent.x)>.92?new T.Vector3(0,0,1):new T.Vector3(1,0,0);
    const right=reference.addScaledVector(tangent,-reference.dot(tangent)).normalize();
    const up=tangent.clone().cross(right);
    const rx=mix(sections[base][3],sections[base+1][3],at-base);
    const ry=mix(sections[base][4],sections[base+1][4],at-base);
    for(let j=0;j<=sides;j++){
      const angle=j/sides*tau;
      const vertex=center.clone().addScaledVector(right,rx*Math.cos(angle)).addScaledVector(up,ry*Math.sin(angle));
      positions.push(...vertex.toArray());
      colors.push(...paint(vertex,u,angle).toArray());
      if(i&&j){
        const a=i*(sides+1)+j;
        indices.push(a-sides-2,a-sides-1,a,a-sides-2,a,a-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function part(parent,sections,paint,sides){
  const mesh=new T.Mesh(loft(sections,paint,sides),material);
  mesh.castShadow=true;
  parent.add(mesh);
  return mesh;
}

function fixed(color){
  const value=new T.Color(color);
  return ()=>value;
}

function fur(coat,partName,inheritedCoat){
  const secondary=inheritedCoat&&inheritedCoat!==coat?fur(inheritedCoat,partName):null;
  const base=new T.Color({tabby:'#b79471',white:'#ece3d1',black:'#484349',bicolor:'#48474b',fox:'#b85b2c',mouse:'#847771'}[coat]);
  const light=new T.Color(coat==='fox'?'#ebc7a1':'#e5cdb0');
  const dark=new T.Color(coat==='fox'?'#49312c':'#553b32');
  return (p,u,a)=>{
    const {x,y,z}=p;
    const color=base.clone();
    const furNoise=Math.sin(x*152+z*67)*Math.sin(y*173+z*91)*.055;
    const marking=Math.sin(z*24+2.1*Math.sin(a*3+z*4)+Math.cos(y*16)*.9);
    if(coat==='tabby'){
      const stripe=partName==='tail'?Math.sin(u*43):partName==='leg'?Math.sin(y*29+z*8):marking;
      color.lerp(dark,T.MathUtils.smoothstep(stripe,.38,.8)*.79);
    }
    if(partName==='body' || partName==='head'){
      const underside=coat==='mouse'?1-T.MathUtils.smoothstep(y,.07,.19):
        partName==='body'?1-T.MathUtils.smoothstep(y,.62,.93):1-T.MathUtils.smoothstep(y,-.17,.05);
      const mask=coat==='bicolor'?T.MathUtils.smoothstep(underside+.13*Math.sin(z*16+x*7),.32,.64):underside*.82;
      color.lerp(light,mask*(coat==='black'?.21:coat==='mouse'?.36:1));
    }
    if(coat==='bicolor'&&partName==='leg')color.lerp(light,T.MathUtils.smoothstep(u,.58,.7));
    if(coat==='fox'&&partName==='leg')color.lerp(dark,T.MathUtils.smoothstep(u,.35,.76));
    if(coat==='fox'&&partName==='tail')color.lerp(light,T.MathUtils.smoothstep(u,.7,.81));
    if(secondary){
      const patch=Math.sin(z*5+Math.sin(y*7+x*4)*1.3)+Math.cos(x*9-y*6);
      color.lerp(secondary(p,u,a),T.MathUtils.smoothstep(patch,-.15,.8)*.8);
    }
    return color.multiplyScalar(.91+furNoise+.13*Math.sin(a)*Math.sin(a));
  };
}

function ear(parent,x,y,z,side,coat){
  const ear=new T.Group();
  ear.position.set(x,y,z);
  ear.rotation.z=-side*.23;
  const length=coat==='fox'?.45:.34;
  part(ear,[[0,0,0,.135,.092],[side*.015,length*.38,-.025,.112,.074],
    [side*.035,length*.77,-.042,.055,.037],[side*.041,length,-.055,.004,.004]],fur(coat,'ear'),13);
  part(ear,[[0,.036,.077,.091,.012],[side*.014,length*.42,.044,.069,.009],
    [side*.037,length*.84,-.015,.007,.006]],fixed('#a66f6b'),10);
  parent.add(ear);
  return ear;
}

function lens(head,headSurface,side,color,fox){
  const cast=new T.Raycaster(), forward=new T.Vector3(0,0,-1);
  const eyeX=side*.144,eyeY=.093;
  // Project the colored layers directly onto the sculpted face. Curved
  // lids and irises follow the face profile when viewed from the side.
  function layer(paint,centerX,centerY,radiusX,radiusY,depth,eyelid=false){
    const positions=[],indices=[];
    const rings=5, segments=32;
    for(let ring=0;ring<=rings;ring++){
      const r=ring/rings;
      for(let j=0;j<=segments;j++){
        const a=j/segments*tau;
        const u=Math.cos(a)*r,v=Math.sin(a)*r;
        const x=eyeX+centerX+radiusX*u;
        const y=eyeY+centerY+radiusY*v*(eyelid?1-.51*Math.abs(u):1)+side*.21*(x-eyeX);
        cast.set(new T.Vector3(x,y,1),forward);
        const hit=cast.intersectObject(headSurface,false)[0];
        positions.push(x,y,(hit?.point.z??.285)+depth);
        if(ring&&j){
          const i=ring*(segments+1)+j;
          indices.push(i-segments-2,i-segments-1,i,i-segments-2,i,i-1);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:paint,side:T.DoubleSide}));
    mesh.userData.eye=true;
    head.add(mesh);
  }
  layer('#302622',0,0,.104,fox?.055:.071,.006,true);
  layer(color,-side*.007,0,.049,fox?.043:.052,.010);
  layer('#1b1b18',-side*.003,0,fox?.016:.011,.042,.014);
  layer('#fbeed8',-.014,.021,.012,.010,.017);
}

export function makeCat(scene,coat='tabby',eye='#8dbf68',isFox=false,inheritedCoat){
  if(isFox)coat='fox';
  const g=new T.Group(), rig=new T.Group();
  g.add(rig);
  const body=part(rig,[[0,.95,-.87,.035,.05],[0,.98,-.69,.28,.30],
    [0,.93,-.40,.31,.33],[0,.91,-.05,.24,.275],[0,.95,.35,.30,.34],
    [0,1.05,.64,.24,.31],[0,1.20,.88,.14,.18],[0,1.21,.99,.012,.021]],fur(coat,'body',inheritedCoat),28);
  const head=new T.Group();
  head.position.set(0,1.33,.68);
  rig.add(head);
  const headSurface=part(head,[[0,.018,-.22,.026,.04],[0,.045,-.11,.23,.23],[0,.052,.075,.283,.254],
    [0,.015,.23,.249,.224],[0,-.07,.34,.161,.132],
    [0,-.105,isFox?.58:.435,.085,.062],[0,-.102,isFox?.625:.467,.012,.018]],fur(coat,'head',inheritedCoat),30);
  const ears=[];
  for(const side of [-1,1]){
    ears.push(ear(head,side*.19,.18,.02,side,coat));
    lens(head,headSurface,side,eye,isFox);
    for(let i=0;i<3;i++){
      const x=side*(.20+i*.015), y=-.065-i*.045;
      part(head,[[x,y,.176,.055,.045],[x+side*.045,y-.038,.027,.039,.029],
        [x+side*.038,y-.074,-.13-i*.033,.002,.004]],fur(coat,'cheek',inheritedCoat),10);
    }
  }
  const snout=isFox?.592:.44;
  part(head,[[0,-.078,snout-.012,.066,.04],[0,-.089,snout+.027,.055,.027],
    [0,-.116,snout+.043,.008,.012]],fixed(isFox?'#342426':'#945e61'),16);
  const mouth=new T.Line(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-.078,-.163,snout-.014),new T.Vector3(-.045,-.176,snout+.008),
    new T.Vector3(0,-.15,snout+.016),new T.Vector3(.045,-.176,snout+.008),
    new T.Vector3(.078,-.163,snout-.014)]),
    new T.LineBasicMaterial({color:'#5d3f37',transparent:true,opacity:.75}));
  head.add(mouth);
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const whisker=new T.QuadraticBezierCurve3(new T.Vector3(side*.072,-.125-i*.013,snout-.025),
      new T.Vector3(side*.25,-.11-i*.026,snout+.05),new T.Vector3(side*(.40-i*.025),-.126-i*.04,snout-.11));
    const line=new T.Line(new T.BufferGeometry().setFromPoints(whisker.getPoints(10)),
      new T.LineBasicMaterial({color:'#eee4d1',transparent:true,opacity:.55}));
    head.add(line);
  }
  const legs=[];
  for(const side of [-1,1])for(const front of [false,true]){
    const hip=new T.Group(), shin=new T.Group();
    hip.position.set(side*(front?.20:.235),.98,front?.42:-.54);
    part(hip,[[0,.13,0,.055,.065],[0,0,0,front?.129:.18,.168],
      [side*.021,-.25,front?-.025:.105,.107,.125],[side*.02,-.43,front?-.028:.14,.068,.076]],fur(coat,'leg',inheritedCoat),18);
    shin.position.set(side*.02,-.41,front?-.028:.14);
    part(shin,[[0,.068,0,.074,.076],[0,-.13,front?0:-.13,.061,.063],
      [0,-.34,front?.024:-.15,.058,.067],[0,-.46,front?.074:-.103,.087,.099],
      [0,-.54,front?.096:-.085,.071,.079],[0,-.565,front?.101:-.07,.017,.025]],fur(coat,'leg',inheritedCoat),16);
    hip.add(shin);
    rig.add(hip);
    legs.push({hip,shin});
  }
  const tail=new T.Group();
  tail.position.set(0,1.04,-.65);
  rig.add(tail);
  part(tail,[[0,0,0,.105,.10],[.034,.045,-.27,isFox?.22:.11,isFox?.21:.105],
    [.13,.045,-.63,isFox?.285:.084,isFox?.235:.08],[.23,.14,-1.01,isFox?.19:.066,isFox?.17:.06],
    [.245,.31,-1.30,.047,.042],[.193,.39,-1.41,.009,.008]],fur(coat,'tail',inheritedCoat),24);
  if(isFox)g.scale.setScalar(1.16);
  scene.add(g);
  return {g,rig,head,legs,tail,ears,body};
}

export function poseCat(model,{time,distance=0,climbing=false,crouch=false,air=0,action='',progress=0,sleep=0,swimming=false}){
  const {rig,head,legs,tail,ears}=model;
  const rhythm=distance*5.6;
  const moving=distance>0;
  const stride=moving?(crouch?.28:.49):0;
  const gesture=Math.sin(Math.PI*progress);
  const launch=action==='pounce'?Math.sin(Math.PI*T.MathUtils.clamp((progress-.17)/.76,0,1)):0;
  const compress=action==='pounce'?Math.sin(Math.PI*T.MathUtils.clamp(progress/.27,0,1)):0;
  rig.position.y=(crouch&&!climbing?-.15:0)+launch*.48-compress*.16-sleep*.65;
  rig.rotation.x=action==='pounce'?-.31*gesture:action==='attack'?-.17*gesture:0;
  rig.rotation.z=(moving?Math.sin(rhythm)*.025:Math.sin(time*1.9)*.012)+(action==='dodge'?.25*gesture:0);
  head.rotation.x=action==='groom'?.35+.22*Math.sin(time*15):action==='nuzzle'?.13:action==='eat'?.57+.12*Math.sin(time*21):action==='drink'||action==='treat'?.59:
    climbing?-.21:Math.sin(time*2.2)*.035;
  head.rotation.z=Math.sin(time*1.7)*.021+sleep*.28+(action==='nuzzle'?.25*Math.sin(progress*Math.PI*2):0);
  head.rotation.y=sleep*.36;
  for(const child of head.children)if(child.userData.eye)child.visible=sleep<.77;
  legs.forEach(({hip,shin},i)=>{
    const phase=rhythm+((i===0||i===3)?0:Math.PI);
    const swing=Math.sin(phase);
    hip.rotation.x=swing*stride+(crouch&&!climbing?(i%2?.29:-.31):0);
    shin.rotation.x=Math.max(0,swing)*stride*.52+(crouch&&!climbing?(i%2?-.48:.5):0);
    if(air){
      hip.rotation.x+=(i%2===0?.47:-.42)*air;
      shin.rotation.x+=(i%2===0?.25:-.32)*air;
    }
    if(action==='attack'&&i===3)hip.rotation.x-=1.12*gesture;
    if(action==='pounce'){hip.rotation.x+=(i%2===1?-.95:.48)*launch;shin.rotation.x+=compress*.45;}
    hip.rotation.x+=(i%2===1?.57:-.72)*sleep;
    shin.rotation.x+=(i%2===1?-.81:.98)*sleep;
    if((action==='eat'||action==='drink')&&i%2===1)shin.rotation.x=-.19;
  });
  tailsway(tail,time,climbing);
  tail.rotation.y+=sleep*1.45;
  ears.forEach((ear,i)=>ear.rotation.y=Math.sin(time*1.7+i)*.085);
  if(swimming){
    rig.position.y=-.89+Math.sin(time*6)*.045;
    rig.rotation.x=.08;head.rotation.x=-.13;
    legs.forEach(({hip,shin},i)=>{
      hip.rotation.x=Math.sin(time*11+i*Math.PI/2)*.63;
      shin.rotation.x=.28+Math.cos(time*11+i*Math.PI/2)*.31;
    });
  }
}

function tailsway(tail,time,climbing){
  tail.rotation.y=Math.sin(time*2.7)*.18;
  tail.rotation.x=climbing?-.18:Math.sin(time*2.1)*.083;
}

export function makeMouse(scene,index=0){
  const g=new T.Group();
  part(g,[[0,.17,-.34,.019,.025],[0,.205,-.25,.165,.155],[0,.21,-.03,.175,.174],
    [0,.19,.15,.126,.131],[0,.17,.29,.096,.091],[0,.137,.407,.025,.034],
    [0,.131,.44,.007,.01]],fur('mouse','body'),20);
  const legs=[];
  for(const side of [-1,1]){
    part(g,[[side*.106,.28,.172,.051,.038],[side*.133,.345,.148,.084,.029],
      [side*.144,.421,.126,.057,.025],[side*.143,.459,.104,.007,.007]],fixed(index?'#9e776e':'#a28180'),12);
    part(g,[[side*.105,.238,.279,.01,.009],[side*.111,.236,.302,.025,.025],
      [side*.111,.234,.326,.01,.01]],fixed('#191614'),12);
    for(const z of [-.205,.141]){
      const leg=new T.Group();leg.position.set(side*.11,.16,z);g.add(leg);legs.push(leg);
      part(leg,[[0,.04,0,.049,.048],[0,-.065,-.023,.034,.037],
        [0,-.135,.015,.042,.032],[0,-.143,.071,.009,.01]],fixed('#9a766b'),10);
    }
  }
  part(g,[[0,.14,-.28,.032,.034],[.04,.10,-.47,.028,.027],[.16,.05,-.63,.02,.02],
    [.27,.034,-.76,.012,.014],[.34,.035,-.89,.004,.004]],fixed('#a3857d'),12);
  part(g,[[0,.139,.398,.025,.023],[0,.135,.45,.016,.014],[0,.121,.47,.006,.005]],fixed('#392b2b'),10);
  scene.add(g);
  return {g,legs};
}

export function makeBird(scene,index=0){
  const g=new T.Group(), wings=[];
  const plumage=fixed(index?'#827349':'#536b63'), primaries=fixed(index?'#463a2b':'#263c39');
  part(g,[[0,.28,-.33,.012,.02],[0,.33,-.18,.125,.145],[0,.39,.045,.161,.19],
    [0,.50,.195,.127,.153],[0,.535,.30,.092,.092],[0,.519,.369,.019,.028]],
    (p,u,a)=>plumage().clone().lerp(new T.Color('#dbc5a0'),(1-Math.sin(a))*.28),20);
  part(g,[[0,.523,.343,.061,.043],[0,.509,.416,.041,.029],[0,.495,.49,.003,.005]],fixed('#b48b55'),13);
  for(let i=-2;i<=2;i++)part(g,[[i*.029,.31,-.19,.04,.024],[i*.052,.28,-.39,.046,.019],
    [i*.062,.254,-.63,.032,.012],[i*.065,.245,-.705,.005,.005]],primaries,10);
  for(const side of [-1,1]){
    const wing=new T.Group();wing.position.set(side*.118,.44,.105);g.add(wing);wings.push(wing);
    for(let i=0;i<6;i++){
      part(wing,[[0,0,0,.03,.021],[side*(.11+i*.023),-.021,-.17,.048,.024],
        [side*(.17+i*.048),-.062,-.32-i*.012,.042,.013],
        [side*(.19+i*.052),-.082,-.385-i*.012,.006,.005]],i%2?primaries:plumage,10);
    }
    part(g,[[side*.103,.56,.261,.007,.009],[side*.111,.558,.278,.027,.027],
      [side*.108,.552,.299,.009,.009]],fixed('#161a16'),12);
    part(g,[[side*.061,.26,.062,.018,.018],[side*.068,.152,.02,.015,.014],
      [side*.074,.055,.092,.012,.012]],fixed('#9c7751'),9);
    for(let toe=-1;toe<=1;toe++)part(g,[[side*.074,.063,.08,.012,.012],
      [side*.074+toe*.032,.036,.162,.01,.011],[side*.074+toe*.041,.018,.184,.002,.003]],fixed('#9c7751'),8);
  }
  scene.add(g);
  return {g,wings};
}

export function posePrey(model,kind,time,moving,flight=false){
  if(kind==='mouse')model.legs.forEach((leg,i)=>leg.rotation.x=moving?Math.sin(time*21+i%3*Math.PI)*.65:0);
  else model.wings.forEach((wing,i)=>{
    const side=i===0?-1:1;
    wing.rotation.y=side*(flight?0:1.14);
    wing.rotation.z=side*(flight?Math.sin(time*19)*.92:-.36);
  });
}

export function makeAnimal(scene,kind,index=0){
  if(kind==='mouse')return makeMouse(scene,index%2);
  if(kind==='bird')return makeBird(scene,index%2);
  if(kind==='eagle'){
    const model=makeBird(scene,1);model.g.scale.setScalar(2.5);
    part(model.g,[[0,.54,.35,.058,.06],[0,.51,.45,.04,.039],[0,.45,.46,.005,.007]],fixed('#b88438'),12);
    for(const wing of model.wings)wing.scale.set(1.8,1,1.18);
    return model;
  }
  const g=new T.Group(),rig=new T.Group(),legs=[];
  g.add(rig);scene.add(g);
  const palette={
    rabbit:['#86745d','#c1a689','#f0dcc1'],frog:['#4b7740','#7fa54c','#bbc56b'],
    fish:['#4b7472','#a8be9d','#c8cfc0'],badger:['#414444','#6e7370','#e3dfce']
  };
  const [shade,base,light]=palette[kind];
  const pattern=(p,u,a)=>new T.Color(base).lerp(new T.Color(p.y<.33?light:shade),.35+.18*Math.sin(u*12+a*2));
  const shape=(sections,paint=pattern,parent=rig)=>part(parent,sections,paint,16);
  if(kind==='fish'){
    shape([[0,.02,-.58,.017,.025],[0,.02,-.35,.07,.12],[0,.02,-.05,.14,.23],
      [0,.03,.30,.12,.17],[0,.03,.48,.05,.055],[0,.03,.53,.004,.012]]);
    const tail=new T.Group();tail.position.z=-.44;rig.add(tail);
    for(const sign of [-1,1])shape([[0,0,0,.03,.065],[0,sign*.11,-.17,.026,.14],
      [0,sign*.24,-.36,.008,.027]],fixed(shade),tail);
    shape([[0,.14,-.24,.014,.035],[0,.28,-.19,.021,.14],[0,.16,.08,.007,.035]],fixed(shade));
    for(const side of [-1,1]){
      shape([[side*.055,-.07,.08,.02,.04],[side*.19,-.14,-.12,.023,.10],
        [side*.22,-.13,-.24,.008,.014]],fixed(shade));
      shape([[side*.108,.097,.334,.014,.017],[side*.12,.094,.342,.027,.027],
        [side*.119,.093,.362,.012,.016]],fixed('#222928'));
    }
    return {g,rig,tail,legs};
  }
  if(kind==='frog'){
    shape([[0,.22,-.5,.03,.05],[0,.33,-.33,.29,.23],[0,.31,-.02,.26,.19],
      [0,.31,.40,.28,.14],[0,.25,.49,.11,.055]]);
    for(const side of [-1,1]){
      shape([[side*.17,.38,.24,.055,.065],[side*.20,.47,.26,.108,.106],
        [side*.198,.48,.34,.071,.068],[side*.19,.44,.39,.014,.024]]);
      shape([[side*.218,.503,.326,.01,.016],[side*.218,.513,.352,.039,.036],
        [side*.218,.513,.38,.015,.017]],fixed('#27241a'));
      for(const z of [-.3,.22]){
        const leg=new T.Group();leg.position.set(side*.19,.26,z);rig.add(leg);legs.push(leg);
        shape([[0,0,0,.11,.09],[side*.19,-.10,-.17,.13,.11],[side*.26,-.22,-.12,.067,.047],
          [side*.31,-.23,.07,.023,.023]],pattern,leg);
      }
    }
  }else if(kind==='rabbit'){
    shape([[0,.40,-.59,.05,.08],[0,.49,-.37,.29,.32],[0,.45,.03,.21,.26],
      [0,.59,.38,.14,.2],[0,.70,.54,.15,.17],[0,.62,.74,.085,.082],[0,.60,.80,.012,.022]]);
    shape([[0,.48,-.54,.12,.11],[0,.56,-.72,.135,.10],[0,.60,-.82,.01,.02]],fixed(light));
    for(const side of [-1,1]){
      shape([[side*.10,.73,.47,.075,.055],[side*.125,1.02,.38,.092,.049],
        [side*.156,1.30,.31,.073,.045],[side*.17,1.43,.285,.009,.016]]);
      shape([[side*.119,.82,.518,.045,.013],[side*.144,1.09,.43,.046,.019],
        [side*.162,1.35,.33,.009,.012]],fixed('#b88783'));
      shape([[side*.138,.733,.603,.011,.01],[side*.151,.731,.616,.036,.034],
        [side*.141,.727,.646,.011,.012]],fixed('#211c17'));
      for(const z of [-.31,.36]){
        const leg=new T.Group();leg.position.set(side*.128,.35,z);rig.add(leg);legs.push(leg);
        shape([[0,.11,0,.081,.10],[side*.035,-.13,-.07,z<0?.104:.047,.088],
          [side*.044,-.31,.025,.057,.048],[side*.047,-.31,.17,.028,.027]],pattern,leg);
      }
    }
  }else{
    shape([[0,.57,-.87,.06,.08],[0,.62,-.64,.35,.30],[0,.63,-.13,.40,.32],
      [0,.62,.41,.38,.35],[0,.49,.66,.21,.18],[0,.45,.99,.13,.102],[0,.43,1.12,.017,.017]],
      (v,u)=>u>.62&&Math.abs(v.x)>.12&&v.y>.39?new T.Color(shade):new T.Color(u>.66?light:base));
    for(const side of [-1,1]){
      shape([[side*.19,.69,.57,.08,.067],[side*.233,.86,.55,.071,.048],[side*.24,.91,.54,.016,.023]],fixed(light));
      shape([[side*.144,.59,.83,.011,.015],[side*.151,.59,.85,.033,.027],[side*.142,.58,.879,.01,.01]],fixed('#1f1a16'));
      for(const z of [-.53,.42]){
        const leg=new T.Group();leg.position.set(side*.24,.47,z);rig.add(leg);legs.push(leg);
        shape([[0,.10,0,.105,.12],[0,-.20,-.03,.095,.11],[0,-.42,.01,.07,.076],
          [0,-.42,.17,.045,.058]],fixed('#323533'),leg);
      }
    }
  }
  return {g,rig,legs};
}

export function poseAnimal(model,kind,time,moving,flight=false){
  if(kind==='mouse'||kind==='bird'||kind==='eagle'){
    posePrey(model,kind==='eagle'?'bird':kind,time,moving,flight);return;
  }
  const {rig,legs,tail}=model;
  const hop=moving&&(kind==='rabbit'||kind==='frog')?Math.max(0,Math.sin(time*(kind==='rabbit'?12:9))):0;
  rig.position.y=hop*(kind==='frog'?.31:.27);
  rig.rotation.x=hop*.15;
  legs.forEach((leg,i)=>{leg.rotation.x=moving?(kind==='badger'?Math.sin(time*11+i*2)*.39:hop*(i%2?.67:-.68)):0;});
  if(tail)tail.rotation.y=moving?Math.sin(time*8)*.43:0;
}
