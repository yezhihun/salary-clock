import * as T from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {character} from './dragon.js'
import {touchFeedback, touchZones} from './touch.js'
import {createAccessories} from './accessories.js'

export function createClockPet(canvas,{accessory='tie'}={}){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.toneMapping=T.LinearToneMapping;renderer.toneMappingExposure=.84
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,30)
  const room=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer)
  scene.environment=pm.fromScene(room,.04).texture;scene.environmentIntensity=.28;pm.dispose();room.dispose()
  const pet=character(scene),target=new T.Vector3(0,1.575,0)
  camera.position.set(0,2.06,10);camera.lookAt(target)
  const feedback=touchFeedback(scene,pet.head)
  const zones=touchZones(canvas,camera,pet)
  function resize(){const w=canvas.clientWidth||256,h=canvas.clientHeight||256,s=1.957/Math.min(w,h);renderer.setSize(w,h,false);camera.left=-s*w;camera.right=s*w;camera.top=s*h;camera.bottom=-s*h;camera.updateProjectionMatrix()}
  resize()
  function sun(color,strength,x,y,z){const l=new T.DirectionalLight(color,strength);l.position.set(x,y,z);l.target.position.copy(target);scene.add(l,l.target);return l}
  const key=sun(0xfff3e8,2.28,3.4,6,4.6);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-2,right:2,bottom:-2,top:2,near:.2,far:14});key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.008;key.shadow.bias=-.0002;key.shadow.radius=10
  sun(0xdfedff,.76,-4,3,4);sun(0xe0edff,2.66,-3,4,-4);scene.add(new T.HemisphereLight(0xf2f5ff,0xffdfc4,.52))
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128
  const c=shadowCanvas.getContext('2d'),grad=c.createRadialGradient(64,64,0,64,64,64);grad.addColorStop(0,'rgba(14,24,28,.45)');grad.addColorStop(.44,'rgba(16,25,28,.23)');grad.addColorStop(1,'rgba(20,24,28,0)');c.fillStyle=grad;c.fillRect(0,0,128,128)
  const shadow=new T.Mesh(new T.PlaneGeometry(2.12,.283),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.position.set(0,.019,-.02);scene.add(shadow)
  const contacts=pet.feet.map(()=>{
    const contact=new T.Mesh(new T.PlaneGeometry(.78,.095),shadow.material.clone())
    scene.add(contact)
    return contact
  })
  const laptop=new T.Group(),bowl=new T.Group();pet.root.add(laptop,bowl)
  function prop(g,geo,color,x,y,z){const o=new T.Mesh(geo,new T.MeshStandardMaterial({color}));o.position.set(x,y,z);g.add(o);return o}
  const box=(x,y,z)=>new RoundedBoxGeometry(x,y,z,3,.026)
  prop(laptop,box(1.05,.075,.55),0x596d72,0,.64,.636);prop(laptop,box(1.05,.698,.068),0x87a2a8,0,.991,.943).rotation.x=.13
  prop(laptop,new T.SphereGeometry(.083),0xffb55f,0,.992,.986).scale.z=.18
  prop(bowl,new T.CylinderGeometry(.35,.251,.25,44),0xd86332,0,.13,.807);prop(bowl,new T.SphereGeometry(.311),0xffce77,0,.242,.807).scale.y=.31
  const {sin,cos,PI,min,max}=Math,clamp=T.MathUtils.clamp
  const FRONT=.414
  let time=0,age=0,wag=0,action='idle',yaw=FRONT,tilt=0,blinkAt=2.41,natural=4.2,tracking=false,attention=0,nextGlance=1
  let fitting=false
  const pointer=new T.Vector2(),glance=new T.Vector2(),state={}
  let pressed=false,rub=0,strength=1
  const {animate:animateAccessory, ...accessoryControls}=createAccessories(pet,accessory)
  function playAction(a,intensity=1){
    action=a;age=0;strength=clamp(intensity,1,3)
    if(a!=='drag')tilt=0
    if(a!=='pet')rub=0
    if(a==='blink')blinkAt=time
    if(a==='knock'||a==='pet')feedback.start(a,strength)
  }
  const pulse=(len,lead=.25,tail=.3)=>age>=len?0:age<lead*len?sin(PI/2*age/(lead*len)):age<(1-tail)*len?1:cos(PI/2*(age-(1-tail)*len)/(tail*len))
  function render(dt){
    const act=fitting?'idle':action
    dt=clamp(dt||0,0,.1);time+=dt;age+=dt
    const ease=(name,value,speed=9)=>state[name]=T.MathUtils.damp(state[name]??0,value,speed,dt)
    if(time>natural){blinkAt=time;natural+=(Math.random()<.2?.35:2.6+Math.random()*2.6)}
    const phase=time-blinkAt,blink=phase<0?0:phase<.07?phase/.07:phase<.12?1:max(0,1-(phase-.12)/.11)
    const on=a=>+(act===a)
    const sleep=ease('sleep',on('sleep'),4),happy=ease('joy',on('happy')+on('wave')*.68),petting=ease('pet',on('pet')),work=ease('work',on('work')),eat=ease('eat',on('eat'))
    const sit=ease('sit',on('sit'),6),drag=ease('drag',on('drag'),16),wave=ease('wave',on('wave')),walk=ease('walk',on('walk'),7)
    const stretch=on('stretch')*pulse(2.2,.3,.3),yawn=on('yawn')*pulse(2,.35,.35),watch=ease('watch',on('watch'),7),look=ease('look',on('look'),5)
    const press=ease('press',Number(pressed),22)
    const stroke=ease('stroke',rub,13)
    const knock=on('knock')*(.7+.3*strength)
    const flinch=knock*Math.exp(-6*age)*sin(24*age)
    const startled=knock*sin(PI*min(1,age/.68))
    const surprise=max(drag,ease('surprise',on('knock')*clamp((.61-age)*5,0,1),24))
    const alert=ease('alert',min(1,max(press,drag,startled,attention))*(1-on('sleep')),9)
    const sway=ease('sway',-tilt,14)*drag
    tilt*=Math.exp(-8*dt)
    const kick=sin(time*12)*drag
    if(time>nextGlance){
      nextGlance=time+.9+Math.random()*2.8
      if(Math.random()<.35)glance.set(0,0);else glance.set((Math.random()*2-1)*.7,(Math.random()*2-1)*.35)
    }
    const lookSweep=look*sin(age*1.4)
    const tx=tracking?pointer.x:act==='look'?lookSweep:glance.x*.6,ty=tracking?pointer.y:act==='look'?.15:watch>.01?-.6:glance.y*.6
    const dx=ease('dx',tx,tracking?10:4.5)*(1-sleep),dy=ease('dy',ty,tracking?10:4.5)*(1-sleep)
    const close=max(blink,min(1,sleep*1.05),min(1,petting*1.2),min(1,yawn*2.2),watch*.35,on('knock')*max(0,min(1,(.18-age)/.07)))
    const stride=sin(time*8.4)*walk,bounce=Math.abs(sin(time*8.4))*walk
    wag+=dt*(1.95+2.6*happy+1.2*alert+3*petting+2*drag)
    pet.animate(time,close,max(happy,stretch*.3,petting*.32),dx,dy,sleep,alert,yawn,wag,surprise)
    const h=pet.head.rotation
    h.x+=.205*work+eat*(.404+.089*sin(age*10))-.32*stretch-.22*yawn+.42*watch+.05*sin(time*8.4*2)*walk
    h.z+=petting*(.12+.085*sin(age*6))-.22*stroke-.12*watch+.1*look*sin(age*1.4+.6)
    h.y+=.4*lookSweep
    h.x+=.42*flinch+.082*press-.14*petting+.17*drag
    h.y+=.17*stroke
    h.z+=.14*startled*sin(age*22)-.3*sway
    pet.ears.forEach((ear,i)=>ear.rotation.z+=.1*petting-.24*flinch-.21*drag+(i?1:-1)*.09*kick)
    pet.tuft.rotation.z+=.21*flinch+.15*stroke
    pet.tie.rotation.z=.6*sway+.045*kick
    animateAccessory(time,walk,sleep,drag)
    // Sweep in front of the cheek rather than through the wider head.
    const lift=wave+stretch
    pet.arm.position.z=.031+.42*lift
    pet.arm.rotation.z=-wave*(1.81+.24*sin(age*10))-.87*drag-.26*kick-1.93*stretch-.5*startled
    pet.arm.rotation.y=-.18*lift
    pet.arm.rotation.x+=stride*.6+work*(.68+.085*sin(time*13))+.63*eat-.35*sit-.18*stretch
    pet.hand.rotation.x=work*(.31-.06*sin(time*13))-.22*drag-.25*sit+.4*watch-.86*stretch
    pet.hand.rotation.y=1.03*stretch+.94*drag-.24*kick
    pet.hand.scale.z=1.12+.51*stretch
    pet.hand.position.z=.078+.21*stretch
    const jump=on('happy')*.2*Math.abs(sin(PI*min(1,age/.9)*2))
    const landing=max(0,age-.09)
    const impact=on('drop')*Math.exp(-7*landing)*sin(22*landing)
    const squash=.16*impact+.105*flinch+.026*press
    pet.body.scale.y-=.098*sleep+.14*eat+squash-.06*stretch
    pet.body.scale.x+=.53*squash
    pet.body.position.y=-.2*sit-.04*sleep
    pet.body.position.z=.06*sit
    pet.body.rotation.x=-.12*sit+.1*eat+.05*work-.08*stretch+.04*sleep
    pet.feet.forEach((f,i)=>{
      const s=i?1:-1,footSwing=sit*.18*sin(time*3.1+i*PI)
      f.position.set(s*(.285+.05*sit+.06*drag),.07*max(0,stride*s)+.06*sit,.13*stride*s+.4*sit+s*.14*kick)
      f.rotation.x=-1.3*sit+footSwing-.35*max(0,stride*s)+.36*drag+.41*s*kick
    })
    // Counter-translate the feet-origin rig so it swings from the grab point.
    pet.root.position.x=2.23*sin(sway)
    pet.root.position.y=jump+.265*drag+.04*bounce+.15*max(0,-impact)
    const turned=ease('yaw',fitting?FRONT:yaw,5)
    pet.root.rotation.y=turned+dx*.22*(1-walk)
    pet.root.rotation.z=sway+stride*.04+.02*sin(time*.9)*(1-sleep)*(1-sit)
    shadow.material.opacity=1-2*pet.root.position.y
    pet.feet.forEach((foot,i)=>{
      const contact=contacts[i]
      foot.getWorldPosition(contact.position)
      contact.material.opacity=max(0,1-6*contact.position.y)
      contact.position.y=.003
    })
    feedback.update(dt)
    laptop.visible=act==='work';bowl.visible=act==='eat';renderer.render(scene,camera)
  }
  return {render,resize,character:pet,playAction,...zones,setTilt:v=>tilt=clamp(v,-.25,.25),turn:v=>yaw=v,
    setPress(value){pressed=value},setRub(value){rub=clamp(value,-1,1)},
    face(dir){yaw=dir>0?1.25:dir<0?-.85:FRONT},
    setAttention(v){attention=clamp(v,0,1)},
    lookAtNormalized(x,y){tracking=true;pointer.set(clamp(x,-1,1),clamp(y,-1,1))},
    setLookAt(x,y){const b=canvas.getBoundingClientRect();tracking=true;pointer.set(clamp((x-b.left)*2/b.width-1,-1,1),clamp(1-(y-b.top)*2/b.height,-1,1))},clearLookAt(){tracking=false;pointer.set(0,0)},
    ...accessoryControls,setFitting(value){fitting=value},
    metrics:()=>({action,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}),snapshot(){render(0);return canvas.toDataURL()}}
}
