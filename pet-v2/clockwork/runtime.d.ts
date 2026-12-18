import type {PetAction} from '../../src/pet/actions'
export function createClockPet(canvas: HTMLCanvasElement, options?: {accessory?: string}): {
  character: object; playAction(action: PetAction | 'blink', intensity?:number):void; render(dt:number):void; resize():void
  hitTest(x:number,y:number):'head'|'body'|null
  headOffset(x:number,y:number):number|null
  setPress(pressed:boolean):void; setRub(offset:number):void
  setTilt(v:number):void; setLookAt(x:number,y:number):void; clearLookAt():void; turn(yaw:number):void
  face(dir:number):void; setAttention(v:number):void; lookAtNormalized(x:number,y:number):void
  cycleAccessory():string; accessoryId():string; accessoryLabel(id:string):string
  metrics():Record<string,unknown>; snapshot():string
}
