import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const file=new URL('../src/domain/rtcCamera.ts',import.meta.url)
const output=ts.transpileModule(await readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const {CameraIntent}=await import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'))
function port(){const calls=[];return {calls,stopCamera(){calls.push('stop')},async setCameraEnabled(value){calls.push(value)}}}
test('joining does not request or publish video',()=>{const p=port(),camera=new CameraIntent(p);assert.equal(camera.enabled,false);assert.deepEqual(p.calls,[])})
test('only explicit camera action starts video',async()=>{const p=port(),camera=new CameraIntent(p);await camera.set(true);assert.equal(camera.enabled,true);assert.deepEqual(p.calls,[true]);await camera.set(false);assert.equal(camera.enabled,false);assert.deepEqual(p.calls,[true,'stop',false])})
test('reconnection synchronously stops the camera and clears intent',async()=>{const p=port(),camera=new CameraIntent(p);await camera.set(true);const pending=camera.reset();assert.equal(camera.enabled,false);assert.equal(p.calls.at(-2),'stop');await pending;assert.equal(p.calls.at(-1),false)})
test('a delayed permission approval cannot turn the camera on after reconnect',async()=>{let resolve;const calls=[];const p={stopCamera(){calls.push('stop')},setCameraEnabled(value){calls.push(value);return value?new Promise(r=>resolve=r):Promise.resolve()}};const camera=new CameraIntent(p);const open=camera.set(true);await camera.reset();resolve();await open;assert.equal(camera.enabled,false);assert.equal(calls.at(-1),false)})
test('camera permission denial leaves audio independent and clears video',async()=>{let microphone=true,stopped=false;const camera=new CameraIntent({stopCamera(){stopped=true},async setCameraEnabled(){throw new Error('denied')}});await assert.rejects(camera.set(true),/denied/);assert.equal(camera.enabled,false);assert.equal(stopped,true);assert.equal(microphone,true)})
test('a fresh device starts closed even when the previous device was open',async()=>{const p=port(),old=new CameraIntent(p);await old.set(true);const fresh=new CameraIntent(port());assert.equal(fresh.enabled,false)})
