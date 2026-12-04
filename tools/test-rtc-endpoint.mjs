import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const source=await readFile(new URL('../src/domain/rtcEndpoint.ts',import.meta.url),'utf8')
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const {rtcSignalUrl}=await import('data:text/javascript;base64,'+Buffer.from(output).toString('base64'))
test('production signaling URL is preserved without a configured development proxy',()=>{
 assert.equal(rtcSignalUrl('wss://configured.invalid','',undefined),'wss://configured.invalid')
})
test('local HTTP pages use their own WebSocket origin instead of the returned LAN address',()=>{
 assert.equal(rtcSignalUrl('ws://192.168.250.21:7880','/hr/rtc-proxy','http://localhost:1238/hr/hr-qw-test/'),'ws://localhost:1238/hr/rtc-proxy')
})
test('HTTPS gateway pages use WSS on the gateway port and never mixed WS',()=>{
 assert.equal(rtcSignalUrl('ws://192.168.250.21:7880','/hr/rtc-proxy/','https://192.168.250.21:18443/hr/hr-h5-test/'),'wss://192.168.250.21:18443/hr/rtc-proxy')
})
test('proxy paths cannot redirect authorization to an arbitrary host or query',()=>{
 for(const path of ['//outside.invalid','https://outside.invalid','/rtc?token=x','/rtc#x'])assert.throws(()=>rtcSignalUrl('ws://configured.invalid',path,'http://localhost:1238/'),/代理路径/)
 assert.throws(()=>rtcSignalUrl('ws://configured.invalid','/hr/rtc-proxy','file:///tmp/test'),/页面地址/)
})
