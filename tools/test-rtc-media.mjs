import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import {ref,shallowRef,markRaw} from 'vue'
import {RoomEvent,Track} from 'livekit-client'
const cameraSource=await fs.readFile(new URL('../src/domain/rtcCamera.ts',import.meta.url),'utf8')
const {CameraIntent}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(cameraSource,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText).toString('base64'))
const captureSource=await fs.readFile(new URL('../src/domain/rtcCapture.ts',import.meta.url),'utf8')
const {requireRtcCapture,rtcCaptureError}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(captureSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'))
const source=(await fs.readFile(new URL('../src/domain/rtcMedia.ts',import.meta.url),'utf8')).replace(/^import .*$/gm,'').replace(/export /g,'')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
function harness(options={}){
 const environment=options.environment??{isSecureContext:true,navigator:{mediaDevices:{getUserMedia(){}}}}
 const rooms=[]
 class FakeRoom {
  constructor(){rooms.push(this);this.events=new Map();this.remoteParticipants=new Map();this.cameraRequests=0;this.micRequests=0;this.stops=0
   const pubs=new Map()
   this.localParticipant={identity:'synthetic-interviewer',trackPublications:pubs,getTrackPublication:source=>pubs.get(source),
    setMicrophoneEnabled:async on=>{this.micRequests++;if(options.micFailure)throw options.micFailure;this.mic=on},setCameraEnabled:async on=>{if(!on)return;this.cameraRequests++;if(options.cameraFailure)throw options.cameraFailure;const track={kind:Track.Kind.Video,mediaStreamTrack:{readyState:'live'},stop:()=>{this.stops++;track.mediaStreamTrack.readyState='ended'}};const pub={source:Track.Source.Camera,isMuted:false,track};pubs.set(Track.Source.Camera,pub);this.emit(RoomEvent.LocalTrackPublished,pub);return pub},
    unpublishTrack:async track=>{for(const [key,pub] of pubs)if(pub.track===track){track.stop();pubs.delete(key);this.emit(RoomEvent.LocalTrackUnpublished,pub)}},
   }
  }
  on(event,handler){this.events.set(event,handler);return this}
  emit(event,...args){this.events.get(event)?.(...args)}
  async connect(){if(options.signalFailure)throw options.signalFailure}
  async startAudio(){}
  async disconnect(){this.emit(RoomEvent.Disconnected)}
 }
 const useMedia=new Function('ref','shallowRef','markRaw','Room','RoomEvent','Track','createLocalTracks','CameraIntent','requireRtcCapture','rtcCaptureError','rtcSignalUrl',js+';return useRtcMedia')(
  ref,shallowRef,markRaw,FakeRoom,RoomEvent,Track,()=>{throw new Error('Unexpected combined hardware request')},CameraIntent,()=>requireRtcCapture(environment),rtcCaptureError,value=>value)
 return {media:useMedia(),rooms}
}
test('actual employee media wrapper requests only microphone on join',async()=>{
 const {media,rooms}=harness();await media.connect('wss://synthetic.invalid','synthetic-token',false)
 assert.equal(rooms[0].cameraRequests,0);assert.equal(rooms[0].mic,true);assert.equal(media.camera.value,false);assert.equal(media.tiles.value[0].video,undefined)
 await media.disconnect()
})
test('closing camera stops and unpublishes its real wrapper publication and restores avatar',async()=>{
 const {media,rooms}=harness();await media.connect('wss://synthetic.invalid','synthetic-token',false)
 await media.toggleCamera();assert.equal(rooms[0].cameraRequests,1);assert.ok(media.tiles.value[0].video)
 await media.toggleCamera();assert.equal(rooms[0].localParticipant.trackPublications.size,0);assert.equal(media.tiles.value[0].video,undefined);assert.ok(rooms[0].stops>0)
 await media.disconnect()
})
test('signal reconnect resets camera synchronously and cannot restore the old video',async()=>{
 const {media,rooms}=harness();await media.connect('wss://synthetic.invalid','synthetic-token',false);await media.toggleCamera()
 rooms[0].emit(RoomEvent.SignalReconnecting)
 assert.equal(media.camera.value,false);assert.ok(rooms[0].stops>0)
 await Promise.resolve();await Promise.resolve();rooms[0].emit(RoomEvent.Reconnected)
 assert.equal(media.camera.value,false);assert.equal(rooms[0].cameraRequests,1);assert.equal(media.tiles.value[0].video,undefined)
 await media.disconnect()
})
test('late disconnect from a previous Room cannot clear a newly joined Room',async()=>{
 const {media,rooms}=harness();await media.connect('wss://synthetic.invalid','synthetic-token',false)
 await media.connect('wss://synthetic.invalid','new-token',false);rooms[0].emit(RoomEvent.Disconnected)
 assert.equal(media.connected.value,true);assert.equal(media.room.value,rooms[1]);assert.equal(rooms[1].cameraRequests,0)
 await media.disconnect()
})

test('missing capture API on LAN HTTP keeps receive connection without requesting devices',async()=>{
 const {media,rooms}=harness({environment:{isSecureContext:false,navigator:{}}})
 await media.connect('ws://synthetic.invalid','synthetic-token',true)
 assert.equal(media.connected.value,true);assert.equal(media.microphone.value,false);assert.equal(rooms[0].micRequests,0)
 assert.match(media.error.value,/HTTP.*HTTPS/);assert.doesNotMatch(media.error.value,/undefined|getUserMedia|检查权限/)
 await media.toggleCamera();assert.equal(rooms[0].cameraRequests,0);assert.equal(media.camera.value,false);assert.match(media.error.value,/HTTP/)
 await media.toggleMicrophone();assert.equal(rooms[0].micRequests,0);assert.match(media.error.value,/HTTP/)
 await media.disconnect()
})
test('HTTP capture remains allowed whenever the browser exposes its media API',async()=>{
 const {media,rooms}=harness({environment:{isSecureContext:false,navigator:{mediaDevices:{getUserMedia(){}}}}})
 await media.connect('ws://synthetic.invalid','synthetic-token',false)
 assert.equal(media.microphone.value,true);assert.equal(rooms[0].mic,true);assert.equal(media.error.value,'')
 await media.toggleCamera();assert.equal(media.camera.value,true)
 await media.disconnect()
})
test('real microphone denial produces permission guidance and leaves the connection usable',async()=>{
 const {media}=harness({micFailure:new DOMException('synthetic denied','NotAllowedError')})
 await media.connect('wss://synthetic.invalid','synthetic-token',false)
 assert.equal(media.connected.value,true);assert.equal(media.microphone.value,false);assert.match(media.error.value,/权限/)
 await media.toggleMicrophone();assert.match(media.error.value,/麦克风.*权限/)
 await media.disconnect()
})
test('busy camera is distinguished from permission denial and preserves microphone',async()=>{
 const {media}=harness({cameraFailure:new DOMException('synthetic busy','NotReadableError')})
 await media.connect('wss://synthetic.invalid','synthetic-token',false);await media.toggleCamera()
 assert.match(media.error.value,/摄像头.*被占用/);assert.equal(media.camera.value,false);assert.equal(media.microphone.value,true)
 await media.disconnect()
})
test('signaling failure remains visible even when capture API is unavailable',async()=>{
 const {media}=harness({environment:{isSecureContext:false,navigator:{}},signalFailure:new Error('synthetic signal failed')})
 await assert.rejects(media.connect('ws://synthetic.invalid','synthetic-token',false),/signal failed/)
 assert.equal(media.connected.value,false);assert.match(media.error.value,/signal failed/);assert.doesNotMatch(media.error.value,/HTTPS/)
})
test('device preview reports unsupported capture without invoking the media SDK',async()=>{
 const {media}=harness({environment:{isSecureContext:false,navigator:{}}})
 await assert.rejects(media.previewCandidate(),/HTTP/);assert.equal(media.previewTiles.value.length,0);assert.match(media.error.value,/HTTP/)
})

test('secure unsupported browsers receive support guidance rather than HTTP or permissions advice',()=>{
 assert.throws(()=>requireRtcCapture({isSecureContext:true,navigator:{}}),/浏览器.*采集功能/)
})
test('capture diagnostics distinguish missing devices, unsupported constraints and other failures',()=>{
 assert.match(rtcCaptureError(new DOMException('missing','NotFoundError'),'麦克风'),/未检测到.*麦克风/)
 assert.match(rtcCaptureError(new DOMException('constraint','OverconstrainedError'),'摄像头'),/摄像头.*采集要求/)
 assert.equal(rtcCaptureError(new Error('synthetic media failure')),'synthetic media failure')
})
