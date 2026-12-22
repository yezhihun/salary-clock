import {createClockPet} from './runtime.js'
const canvas=document.querySelector('canvas'),pet=createClockPet(canvas),buttons=document.querySelectorAll('[data-act]')
let last=0,angle=.414,down=null,timeout
function play(a){clearTimeout(timeout);pet.playAction(a);buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.act===a));const duration={wave:1900,happy:1030,pet:1500,blink:480,eat:2600}[a];if(duration)timeout=setTimeout(()=>play('idle'),duration)}
buttons.forEach(b=>b.onclick=()=>play(b.dataset.act))
const options=pet.accessories.map(({id,label,slot})=>{
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=()=>{pet.toggleAccessory(id);showAccessories()}
  return {button,id,slot}
})
function showAccessories(){
  const outfit=pet.outfit()
  for(const {button,id,slot} of options) button.setAttribute('aria-pressed',String(outfit[slot]===id))
}
document.querySelector('#tie').replaceWith(...options.map(option=>option.button))
showAccessories()
document.querySelector('#reset').onclick=()=>{pet.turn(angle=.414);play('idle');pet.clearLookAt()}
document.querySelector('#size').onclick=e=>{e.currentTarget.textContent=canvas.classList.toggle('small')?'放大查看':'桌面大小';pet.resize()}
canvas.onpointerdown=e=>{down={x:e.clientX,y:e.clientY,a:angle};canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{if(down)pet.turn(angle=down.a+(e.clientX-down.x)*.013);else pet.setLookAt(e.clientX,e.clientY)}
canvas.onpointerup=e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<5)play('pet');down=null}
canvas.onpointercancel=()=>down=null;canvas.onpointerleave=()=>pet.clearLookAt();window.onresize=pet.resize
function frame(now){if(now-last>31&&!document.hidden){pet.render(Math.min(.08,(now-last)/1000));last=now}requestAnimationFrame(frame)}
play('idle');pet.render(0);requestAnimationFrame(frame)
