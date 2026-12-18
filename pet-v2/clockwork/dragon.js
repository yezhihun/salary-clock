import * as T from 'three'
const {sin,cos,sqrt,PI,abs,max,min,pow}=Math, TAU=2*PI
const V=(...p)=>new T.Vector3(...p)
function group(parent,x=0,y=0,z=0,name=''){
  const o=new T.Group();o.position.set(x,y,z); o.name=name;parent.add(o);return o
}
function mat(color,roughness=.52,metalness=0,options={}){
  return new T.MeshPhysicalMaterial({color,roughness,metalness,...options})
}
// Fine pigment variation, fixed to the clay rather than the screen. Mipmaps
// average it out at desktop size so small movements don't make the grain crawl.
function pigment(){
  const size=128,bytes=new Uint8Array(size*size*4)
  let seed=384
  for(let i=0;i<bytes.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const v=216+(seed>>>26)*.61
    bytes.set([v,v,v,255],i)
  }
  const map=new T.DataTexture(bytes,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}
const grain=pigment()
function soft(color,roughness=.78,sheen=.5){
  const sheenColor=new T.Color(color).lerp(new T.Color(0xfff6e8),.12)
  return mat(color,roughness,0,{map:grain,sheen,sheenRoughness:.55,sheenColor,specularIntensity:.38})
}
function mesh(g,geometry,material,x=0,y=0,z=0){
  const o=new T.Mesh(geometry,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o
}
const sphere=new T.SphereGeometry(1,32,24)
function oval(g,m,x,y,z,w,h,d){const o=mesh(g,sphere,m,x,y,z);o.scale.set(w,h,d);return o}
// A continuous surface, with welded seams. Rows are cross sections rather than a chain of spheres.
function patch(g,m,cols,rows,point,loop=true,flip=false){
  const geo=new T.BufferGeometry(),n=loop?cols:cols+1,indices=[]
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=j*n+i,b=j*n+(i+1)%n
    if(flip)indices.push(a,a+n,b,b,a+n,b+n);else indices.push(a,b,a+n,b,b+n,a+n)
  }
  geo.setIndex(indices);const pos=new T.BufferAttribute(new Float32Array(n*(rows+1)*3),3);geo.setAttribute('position',pos)
  function update(){for(let j=0;j<=rows;j++)for(let i=0;i<n;i++)pos.setXYZ(j*n+i,...point(i/cols,j/rows));pos.needsUpdate=true;geo.computeVertexNormals()}
  update()
  if(m.map){
    const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
    for(let i=0;i<pos.count;i++){
      uv.setXY(i,1.55*pos.getX(i)+.7*pos.getZ(i),1.55*pos.getY(i)-.5*pos.getZ(i))
    }
    geo.setAttribute('uv',uv)
  }
  const o=mesh(g,geo,m);o.userData.reshape=update;return o
}
function tint(o,fn){
  if(o.geometry===sphere)o.geometry=sphere.clone()
  const p=o.geometry.attributes.position,colors=[]
  for(let i=0;i<p.count;i++){const k=fn(p.getX(i),p.getY(i),p.getZ(i));colors.push(k,k,k)}
  o.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));o.material=o.material.clone();o.material.vertexColors=true;return o
}
// Interpolate each component of a control cage with cubic Hermite tangents.
function interp(knots,t){
  const q=t*(knots.length-1),i=min(knots.length-2,Math.floor(q)),f=q-i
  const a=knots[max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[min(knots.length-1,i+2)]
  return b.map((v,k)=>v+.5*f*(c[k]-a[k]+f*(2*a[k]-5*v+4*c[k]-d[k]+f*(3*(v-c[k])+d[k]-a[k]))))
}
// y / lateral radius / depth / z centre / optional lateral offset
function form(g,m,keys,exp=1){
  const signPow=x=>Math.sign(x)*pow(abs(x),exp)
  return patch(g,m,80,keys.length*5,(u,v)=>{const [y,w,d,z,x=0]=interp(keys,v);return [x+max(.0001,w)*signPow(sin(TAU*u)),y,z+max(.0001,d)*signPow(cos(TAU*u))]})
}
// Parallel-transport frames give hand-drawn asymmetric silhouettes to the hair, limbs and tail.
function sweep(g,m,keys,axis=[0,0,1],steps=36,sides=24,flute=0){
  const frame=[];let normal=V(...axis)
  for(let j=0;j<=steps;j++){
    const t=j/steps,[x,y,z,r,d=r]=interp(keys,t)
    const tangent=V(...interp(keys,min(1,t+.001))).sub(V(...interp(keys,max(0,t-.001)))).normalize()
    const across=V().crossVectors(normal,tangent).normalize();normal=V().crossVectors(tangent,across).normalize()
    frame.push([V(x,y,z),across.multiplyScalar(max(.00005,r)),normal.clone().multiplyScalar(max(.00005,d))])
  }
  const strand=(a,v)=>cos(a*7+.7*v)+.36*cos(13*a+1.8*v)
  const o=patch(g,m,sides,steps,(u,v)=>{
    const [p,a,b]=frame[Math.round(v*steps)],ang=u*TAU,f=1+flute*strand(ang,v)*sin(v*PI)
    return p.clone().addScaledVector(a,cos(ang)*f).addScaledVector(b,sin(ang)*f).toArray()
  })
  if(flute){
    const colors=[]
    for(let j=0;j<=steps;j++)for(let i=0;i<sides;i++){
      const shade=.83+.17*strand(i*TAU/sides,j/steps)
      colors.push(shade,shade,shade)
    }
    o.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    o.material.vertexColors=true
  }
  return o
}
function line(g,m,pts,r){return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p))),32,r,9,false),m)}
function ring(g,m,x,y,z,r,t){return mesh(g,new T.TorusGeometry(r,t,12,48),m,x,y,z)}
const bell=(v,w)=>Math.exp(-(v*v)/(w*w))
export function character(scene){
  const skin=soft(0x296263,.65,.42),teal=soft(0x6db0a1,.72,.32),cream=soft(0xf2d5ae,.79,.18)
  const hair=mat(0x193b43,.48,0,{map:grain,specularIntensity:.6,sheen:.38,sheenColor:0x54848a,sheenRoughness:.38})
  const brow=soft(0x1c3031,.82,.15),gold=mat(0xebae49,.4,.63,{map:grain}),honey=mat(0xf6b74e,.46,.37,{map:grain})
  const inside=soft(0xe89879,.8,.25),orange=soft(0xf67b2a,.8,.35),rust=soft(0xd8692a,.8,.3)
  const ink=mat(0x37191a,.8,0,{specularIntensity:.1}),tooth=mat(0xfff6e6,.5,0,{specularIntensity:.35})
  const white=mat(0xfff6e9,.6,0,{specularIntensity:.15}),iris=mat(0x382321,.43,0,{specularIntensity:.15})
  const pupil=mat(0x120e0e,.34,0,{specularIntensity:.12}),lash=mat(0x191314,.83),glint=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
  const root=group(scene,0,0,0,'Clockling'),body=group(root,0,0,0,'Breath'),head=group(body,0,1.51,.012,'Head')
  head.scale.set(1.025,1.045,1.03)
  tint(form(body,skin,[[.19,0,0,-.048],[.22,.26,.2,-.05],[.32,.445,.38,-.045],[.54,.546,.481,-.015],[.72,.55,.5,0],[1,.49,.433,0],[1.28,.357,.349,0],[1.44,.287,.27,0],[1.61,0,0,0]]),
    (x,y)=>1-.62*bell(y-1.48,.22)-.32*bell(y-.22,.14)-.47*bell(abs(x)-.436,.13)*bell(y-.95,.4))
  tint(form(body,cream,[[.25,0,0,.26],[.29,.164,.073,.301],[.43,.306,.137,.363],[.66,.361,.157,.391],[.84,.333,.158,.368],[1.07,.252,.124,.34],[1.28,.138,.084,.274],[1.39,.012,.01,.24]]),
    (x,y)=>max(.18,1-.66*bell(y-1.31,.19)-.56*bell(x-.022,.135)*bell(y-.92,.294)-.17*bell(y-.32,.11)-.16*bell(abs(x)-.32,.04)))
  for(const s of [-1,1]){
    const foot=group(root,s*.244,0,0,'Foot');foot.rotation.y=s*.16
    foot.scale.set(1.22,1.12,1.14)
    tint(form(foot,skin,[[.006,0,0,.044],[.01,.142,.177,.044],[.038,.177,.222,.048],[.125,.181,.2,.04],[.232,.163,.161,0],[.35,.184,.186,-.02],[.44,.11,.145,-.04],[.49,0,0,-.05]]),(x,y)=>1-.38*bell(y-.3,.112)-.28*bell(y,.05))
    for(let i=-1;i<=1;i++){
      tint(oval(foot,skin,.111*i,.081,.207-abs(i)*.021,.084,.091,.111),
        (x,y)=>1-.42*pow(abs(x),3)-.44*bell(y+.88,.32))
    }
  }
  const tail=group(body,-.168,.475,-.245,'Clock tail')
  tail.scale.set(1.1,1.12,1)
  tint(sweep(tail,skin,[[.1,.28,.06,.04],[0,.16,-.074,.22],[-.19,.012,-.22,.262],[-.437,-.003,-.374,.21],[-.66,.106,-.458,.155],[-.768,.304,-.455,.095],[-.77,.545,-.417,.045],[-.757,.61,-.41,0]],[0,0,1],58,40),(x,y,z)=>1-.5*bell(z,.27))
  const tip=group(tail,-.767,.582,-.408);tip.rotation.y=-.38
  for(const s of [-1,1])sweep(tip,gold,[[0,0,0,.045,.035],[s*.09,.1,0,.068,.04],[s*.196,s<0?.242:.184,0,.044,.025],[s*.23,s<0?.31:.223,0,0,0]])
  oval(tip,gold,0,0,0,.132,.132,.067);ring(tip,honey,0,0,.058,.092,.012)
  // Loose arm and hand resting on the knot, modeled in separate shoulder spaces.
  const arm=group(body,-.303,1.245,.031,'Loose arm'),hand=group(body,.293,1.24,.078,'Tie hand')
  arm.scale.set(1.23,1.09,1.22);hand.scale.set(1.16,1.2,1.12)
  tint(sweep(arm,skin,[[.022,.068,-.006,0],[0,0,0,.11],[-.088,-.133,.088,.137],[-.144,-.339,.16,.127],[-.17,-.526,.211,.112],[-.155,-.647,.248,.087],[-.138,-.701,.248,.001]]),
    (x,y)=>1-.49*bell(y,.131)-.34*bell(x+.072,.063))
  for(let i=-1;i<=1;i++)oval(arm,skin,-.15+i*.054,-.639+abs(i)*.022,.264,.046,.075,.057)
  oval(arm,skin,-.085,-.556,.288,.055,.089,.052).rotation.z=.32
  sweep(hand,skin,[[0,.065,0,.01],[.03,-.007,.005,.117],[.135,-.135,.106,.135],[.202,-.223,.205,.13],[.16,-.19,.304,.114],[.064,-.099,.37,.119],[-.02,-.006,.397,.097],[-.071,.028,.388,.01]],[0,1,0],48)
  for(let i=0;i<3;i++){
    const finger=oval(hand,skin,-.066+i*.028,.003-i*.062,.427,.092,.048,.06)
    finger.rotation.z=.4
    tint(finger,(x,y)=>1-.41*y*y-.25*bell(x+1,.39))
  }
  const tie=group(body,0,1.303,0,'Accessory · removable clock tie')
  tie.scale.set(1.15,1,1.19)
  const band=ring(tie,rust,0,.025,0,.271,.048);band.rotation.x=PI/2
  for(const s of [-1,1])sweep(tie,orange,[[s*.251,.047,.012,.013],[s*.241,.043,.125,.06],[s*.149,.003,.238,.057],[0,-.04,.316,.056]],[0,0,1])
  tint(form(tie,orange,[[-.69,.001,.002,.502,.016],[-.66,.035,.018,.501,.012],[-.577,.111,.029,.496,-.009],[-.525,.111,.03,.49,-.013],[-.29,.076,.026,.436,-.007],[-.153,.043,.022,.396,0],[-.08,.057,.026,.36,0]],.56),
    (x,y)=>1-.52*bell(y+.102,.104)-.14*bell(abs(x)-.1,.02))
  const watch=group(tie,0,-.074,.389,'Watch');watch.rotation.x=-.18
  watch.scale.x=.91
  oval(watch,gold,0,0,0,.13,.13,.063);oval(watch,honey,0,0,.042,.108,.108,.026);ring(watch,gold,0,0,.056,.108,.013)
  line(watch,ink,[[-.063,.051,.076],[0,0,.078]],.01);line(watch,ink,[[0,0,.078],[.071,.062,.076]],.01);oval(watch,gold,0,0,.083,.016,.016,.009)
  // Faceted by silhouette, smooth in the face plane. The brow and chin use different depths.
  const skull=form(head,skin,[[-.06,0,0,-.017],[-.03,.288,.335,-.015],[.053,.52,.49,-.024],[.219,.71,.613,-.037],[.411,.777,.672,-.035],[.644,.75,.657,-.038],[.875,.648,.56,-.055],[1.065,.465,.43,-.084],[1.163,.24,.215,-.092],[1.191,0,0,-.097]],.9)
  tint(skull,(x,y,z)=>1-(z>0?.46:0)*bell(abs(x)-.321,.235)*bell(y-.55,.27)-.53*bell(y-1.031,.17)-.34*bell(y,.17))
  const ears=[],eyes=[]
  for(const s of [-1,1]){
    const half=group(head);half.scale.x=s
    const ear=group(half,.57,.746,-.105,'Ear');ears.push(ear)
    ear.rotation.y=.83;ear.scale.set(1.32,1.19,1)
    // Rolled rim with a recessed warm inner concha.
    const outline=[[0,.123],[.164,.017],[.372,-.106],[.55,-.182],[.531,-.319],[.355,-.451],[.137,-.45],[-.04,-.276],[-.039,-.043]]
    function edge(t){const n=outline.length,a=t*n,j=Math.floor(a);return interp([outline[(j+n-1)%n],outline[j%n],outline[(j+1)%n],outline[(j+2)%n]],(1+a-j)/3)}
    const earPatch=(material,sections)=>patch(ear,material,64,18,(u,v)=>{const [x,y]=edge(u),[r,z]=interp(sections,v);return [.229+(x-.229)*r,-.215+(y+.215)*r,z+.13*x-.026*cos(6*x)]},true,true)
    earPatch(skin,[[.001,-.165],[.52,-.129],[.91,-.075],[1,.003],[.98,.085],[.87,.128],[.78,.101]])
    tint(earPatch(inside,[[.785,.101],[.656,.071],[.39,.02],[0,.006]]),(x,y)=>1-.49*bell(y+.093,.132)-.21*bell(x-.05,.084))
    sweep(ear,skin,[[-.039,.09,.064,.037],[.075,.041,.102,.095],[.252,-.07,.127,.092],[.421,-.144,.154,.058],[.547,-.19,.147,.001]])
    const horn=group(half,.398,1.008,-.114,'Soft gold antler')
    tint(sweep(horn,honey,[[-.04,-.068,0,.07],[.028,.027,0,.148],[.095,.164,-.013,.129],[.129,.326,-.005,.109],[.11,.426,.026,.098],[.078,.48,.047,.078],[.041,.509,.062,.047],[.021,.518,.068,0]]),
      (x,y)=>1-.53*bell(y-.024,.107))
    sweep(horn,honey,[[.081,.145,-.01,.075],[.175,.185,-.011,.094],[.269,.229,.004,.079],[.312,.274,.019,.055],[.329,.305,.024,0]])
    // Rounded cheek tufts tuck behind the muzzle, with the tips curling back.
    const cheekShade=(x,y)=>1-.43*bell(x-.354,.108)-.23*bell(y-.373,.067)
    tint(sweep(half,teal,[[.26,.109,.429,.02,.02],[.406,.134,.484,.132,.132],[.558,.178,.42,.145,.158],[.676,.212,.344,.118,.13],[.74,.238,.297,.081,.079],[.765,.258,.267,0,0]]),cheekShade)
    tint(sweep(half,teal,[[.295,.224,.472,.032],[.503,.258,.473,.128],[.663,.326,.38,.139],[.745,.362,.316,.12],[.799,.397,.253,.079],[.822,.417,.222,0]]),cheekShade)
    const orbit=group(half,.319,.588,.517,'Eye socket');orbit.rotation.y=.323
    eyes.push(makeEye(orbit,s,{skin,white,iris,pupil,glint,lash,brow}))
  }
  // Hand-shaped lock ribbons with restrained ridges along the flow.
  const tuft=group(head,0,0,0,'Quiff')
  sweep(tuft,hair,[[-.56,.948,-.081,.035,.02],[-.388,1.102,.076,.169,.172],[-.145,1.161,.242,.212,.18],[.131,1.106,.379,.174,.155],[.4,1.031,.383,.143,.106],[.582,1.046,.311,.083,.062],[.702,1.169,.236,0,0]],[0,0,1],56,44,.029)
  sweep(tuft,hair,[[-.391,1.045,.142,0,0],[-.209,1.21,.301,.123,.105],[.02,1.195,.386,.137,.129],[.237,1.091,.481,.128,.099],[.477,1.039,.48,.088,.066],[.645,1.077,.406,.056,.047],[.699,1.17,.339,0,0]],[0,0,1],54,40,.028)
  sweep(tuft,hair,[[-.392,1.011,.209,0,0],[-.273,1.135,.345,.116,.105],[-.106,1.127,.488,.137,.107],[.005,.986,.558,.116,.09],[.033,.84,.612,.072,.057],[-.019,.714,.665,.001,.001]],[0,0,1],50,40,.032)
  sweep(tuft,hair,[[-.052,1.2,.216,.035,.035],[-.258,1.19,.245,.129,.116],[-.465,1.058,.243,.114,.105],[-.577,.938,.171,.071,.059],[-.721,.893,.077,0,0]],[0,0,1],38,36,.02)
  const poseMouth=makeMuzzle(head,cream,ink,tooth)
  function animate(t,closed,joy,dx,dy,rest,alert=0,yawn=0,wag=0,surprise=0){
    const breath=sin(t*2.05)*(1-.5*rest)
    body.scale.set(1-.006*breath,1+.017*breath,1-.006*breath)
    head.rotation.set(-.065+.03*sin(t*1.81)-dy*.2+rest*.21-.065*joy-.05*alert,dx*.34+.04*sin(t*.78),.073+.036*sin(t*1.1)-joy*.15+rest*.1-dx*.05)
    tail.rotation.y=(.23+.22*joy+.1*alert)*sin(wag);tail.rotation.z=.06*sin(t*2.4)+.09*rest+.06*joy;arm.rotation.x=-.05*sin(t*1.99);hand.rotation.z=.05*sin(t*2.05)
    ears.forEach((ear,i)=>ear.rotation.z=.04*sin(t*1.9+i)+.085*joy+.1*alert-.14*rest+.16*pow(max(0,sin(t*1.64+i*.42)),26))
    tuft.rotation.z=.014*sin(2.05*t-.3)
    eyes.forEach(e=>e(closed,joy,dx,dy,rest,alert,yawn,surprise))
    poseMouth(joy,yawn,surprise)
  }
  const feet=root.children.filter(o=>o.name==='Foot')
  return {root,head,tie,animate,arm,hand,feet,body,ears,tuft}
}

function makeMuzzle(head,cream,ink,tooth){
  const muzzle=group(head,0,.208,.562,'Snout')
  const width=.532,depth=.333
  // A raised nose bridge with scooped nostrils, tapering into the cheeks.
  const height=(x,y)=>y<0?.298:.244+.092*bell(x,.186)
  const pit=(x,y)=>bell(abs(x)-.093,.034)*bell(y-.185-.27*(abs(x)-.093),.024)
  const front=(x,y)=>depth*sqrt(max(0,1-(x/width)**2-(y/height(x,y))**2))-.037*pit(x,y)
  const skin=patch(muzzle,cream,144,72,(u,v)=>{
    const a=u*TAU,b=(v-.5)*PI,x=width*sin(a)*cos(b),y=height(x,b)*sin(b)
    return [x,y,depth*cos(a)*cos(b)-(cos(a)>0?.037*pit(x,y):0)]
  })
  tint(skin,(x,y,z)=>1-(z>0?.66*pit(x,y):0)-.14*bell(y+.28,.09)-.11*bell(abs(x)-.438,.07))
  const noseShade=mat(0x6a3922,.85)
  for(const side of [-1,1]){
    const x=side*.093,y=.185
    const nostril=oval(muzzle,noseShade,x,y,front(x,y)+.012,.034,.019,.013)
    nostril.rotation.set(-.63,side*.23,side*.48)
    nostril.castShadow=false
  }

  // The lip, tongue and fang use the same curved surface. A smile opens
  // sideways at the corners; a yawn drops the jaw into a tall oval.
  let grin=0,yawn=0,round=0
  const span=()=>T.MathUtils.lerp(.302+.023*grin-.095*yawn,.095,round)
  function lip(t){
    const arch=sqrt(max(0,1-t*t))
    const center=-.064+.086*t*t+.009*t
    const smile=.164*pow(arch,1.5)*grin
    const top=(center+.044*grin)*(1-yawn)+(.155*arch-.044)*yawn
    const bottom=(center-.013*arch-smile)*(1-yawn)-(.199*arch+.044)*yawn
    return [T.MathUtils.lerp(top,-.061+.088*arch,round),T.MathUtils.lerp(bottom,-.061-.115*arch,round)]
  }
  function surface(u,v,tongue){
    const t=sin(PI*(u-.5))*(tongue?.77:1),x=t*span()
    const [top,bottom]=lip(t)
    const fraction=tongue?1-(1-v)*(.39+.1*yawn)*sqrt(max(0,1-(t/.77)**2)):v
    const y=top+(bottom-top)*fraction
    return [x,y,front(x,y)+(tongue?.011:.006)]
  }
  const cavity=patch(muzzle,ink,44,12,(u,v)=>surface(u,v,false),false,true)
  const tongue=patch(muzzle,mat(0xff8b79,.74),32,8,(u,v)=>surface(u,v,true),false,true)
  // Shade inside the mouth from the lower lip up to the roof.
  for(const part of [cavity,tongue]){
    const cols=part===cavity?45:33,rows=part===cavity?12:8
    const colors=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<cols;i++){
      const x=2*i/(cols-1)-1
      const k=(.39+.61*j/rows)*(1-.57*x*x)*(part===tongue?1-.25*bell(x,.084)*(1-j/rows):1)
      colors.push(k,k,k)
    }
    part.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    part.material.vertexColors=true
  }
  const fang=group(muzzle,0,0,0,'Fang')
  sweep(fang,tooth,[[.01,.003,0,.034,.021],[.008,-.022,.009,.032,.02],[0,-.066,.01,.017,.012],[-.009,-.088,.008,0,0]])
  const dimples=[-1,1].map(()=>oval(muzzle,ink,0,0,0,.01,.011,.006))
  function pose(joy,open,surprise){
    grin=joy;yawn=open;round=surprise
    muzzle.scale.y=1+.19*grin+.34*yawn
    muzzle.position.y=.208-.035*grin-.065*yawn
    cavity.userData.reshape()
    tongue.visible=grin+yawn+round>.14
    if(tongue.visible)tongue.userData.reshape()
    const t=.721-.224*yawn,x=t*span(),y=lip(t)[0]
    fang.position.set(x,y,front(x,y)+.015)
    fang.scale.setScalar(1-round)
    dimples.forEach((d,i)=>{
      const s=i?1:-1,x=s*span(),y=lip(s)[0]
      d.visible=yawn+round<.2
      d.position.set(x,y,front(x,y)+.003)
    })
  }
  pose(0,0,0)
  return (joy,open,surprise)=>{
    if(abs(joy-grin)+abs(open-yawn)+abs(surprise-round)>.001)pose(joy,open,surprise)
  }
}

function makeEye(socket,side,{skin,white,iris,pupil,glint,lash,brow}){
  const ball=group(socket);ball.scale.set(.269,.256,.154)
  tint(oval(ball,white,0,0,0,1,1,1),(x,y,z)=>1-.45*(1-max(0,z))-.16*bell(y-.13,.24))
  const gaze=group(ball,0,0,0,'Gaze')
  function cap(m,r,z){
    const o=patch(gaze,m,48,12,(u,v)=>{const a=u*TAU,b=r*(1-v);return [cos(a)*sin(b)*z,sin(a)*sin(b)*z,cos(b)*z]});o.castShadow=false;return o
  }
  tint(cap(iris,.638,1.009),(x,y)=>.68-.5*y)
  cap(pupil,.486,1.014)
  // Keep the catchlight on the cornea, under both moving lids.
  const shine=group(gaze)
  shine.rotation.set(-.126,side*.226,0)
  const dot=patch(shine,glint,20,3,(u,v)=>{
    const a=TAU*u,b=.106*(1-v),r=1.023
    return [r*cos(a)*sin(b),r*sin(a)*sin(b),r*cos(b)]
  })
  dot.castShadow=false
  let level=.025,smile=0,lower=-1.17
  function surface(u,angle,r){const x=(u-.5)*PI;return [sin(x)*r,cos(x)*sin(angle)*r,cos(x)*cos(angle)*r]}
  function seam(u){return level-.125*sin((u-.5)*PI)+smile*.29*cos((u-.5)*TAU)}
  const top=tint(patch(ball,skin,40,12,(u,v)=>surface(u,seam(u)*(1-v)+v*PI*.56,1.053),false),
    (x,y)=>1-.35*bell(y-.94,.28)-.15*x*x)
  const bottom=patch(ball,skin,40,10,(u,v)=>surface(u,-PI*.56*(1-v)+(lower+(seam(u)-level)*min(1,1.17+lower+.205))*v,1.05),false)
  const rim=patch(ball,lash,40,5,(u,v)=>surface(u,seam(u)+(v-.55)*.115,1.074-.014*(2*v-1)**2),false)
  const browObj=sweep(socket,brow,[[-.22,.268,.042,.003,.003],[-.19,.273,.062,.062,.057],[-.104,.27,.09,.084,.068],[.048,.238,.104,.08,.06],[.168,.171,.088,.049,.045],[.219,.113,.059,.002,.002]])
  let lastClosed=-1,lastJoy=-1,lastRest=-1,lastAlert=-1,lastSurprise=-1
  return (closed,joy,dx,dy,rest,alert,yawn,surprise)=>{
    gaze.rotation.set(.166*(1-joy)-dy*.31,dx*side*.39-.161,0)
    browObj.position.y=.093*joy+.068*alert-.027*closed+.048*yawn-.022*side
    browObj.rotation.z=.24*joy+.117*alert-.1*rest-.3*yawn-.19*surprise
    if(abs(closed-lastClosed)+abs(joy-lastJoy)+abs(rest-lastRest)+abs(alert-lastAlert)+abs(surprise-lastSurprise)<.002)return
    lastClosed=closed;lastJoy=joy;lastRest=rest;lastAlert=alert;lastSurprise=surprise
    smile=closed*(1-rest)*(1-1.85*surprise)
    level=(.092-.025*side+1.04*joy+(.46*alert+.56*surprise)*(1-joy))*(1-closed)-.15*closed
    lower=-1.17*(1-closed)-.12*closed
    for(const part of [top,bottom,rim])part.userData.reshape()
  }
}
