/** Explicit camera intent survives no navigation/reconnect. Synchronous stop closes the device immediately. */
export interface CameraPort {setCameraEnabled(enabled:boolean):Promise<unknown>;stopCamera():void}
export class CameraIntent {
  private epoch=0
  enabled=false
  constructor(private port:CameraPort,private changed:(enabled:boolean)=>void=()=>{}){}
  async set(enabled:boolean){
    const epoch=++this.epoch
    if(!enabled){this.enabled=false;this.changed(false);this.port.stopCamera()}
    try {await this.port.setCameraEnabled(enabled)}catch(error){if(epoch===this.epoch){this.enabled=false;this.changed(false);this.port.stopCamera()}throw error}
    if(epoch!==this.epoch){this.port.stopCamera();await this.port.setCameraEnabled(false);return}
    this.enabled=enabled;this.changed(enabled)
  }
  reset(){this.epoch++;this.enabled=false;this.changed(false);this.port.stopCamera();return this.port.setCameraEnabled(false)}
}
