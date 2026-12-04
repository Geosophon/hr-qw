import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
const source=await fs.readFile(new URL('../src/views/settings/debugStream.ts',import.meta.url),'utf8')
const compile=source=>ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText
const sharedSource=await fs.readFile(new URL('../src/domain/agentStream.ts',import.meta.url),'utf8')
const sharedUrl='data:text/javascript;base64,'+Buffer.from(compile(sharedSource)).toString('base64')
const code=compile(source).replace('../../domain/agentStream',sharedUrl)
const {consumeDebugStream}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const encoder=new TextEncoder(),signal=new AbortController().signal
const response=stream=>new Response(stream,{headers:{'content-type':'text/event-stream'}})
let release
const gate=new Promise(resolve=>{release=resolve}),events=[]
const stream=new ReadableStream({async start(controller){
  controller.enqueue(encoder.encode('data: {"type":"reasoning","text":"中文思考"}\n\n'))
  await gate
  for(const byte of encoder.encode('data: {"type":"content","text":"中文回复"}\r\n\r\ndata: {"type":"done"}\n\n'))controller.enqueue(Uint8Array.of(byte))
  controller.close()
}})
await consumeDebugStream(response(stream),event=>{events.push(event);if(event.type==='reasoning')release()},signal)
assert.equal(events[0].text,'中文思考');assert.equal(events[1].text,'中文回复');assert.equal(events[2].type,'done')
await assert.rejects(()=>consumeDebugStream(response(new ReadableStream({start(c){c.enqueue(encoder.encode('data: {"type":"content","text":"partial"}\n\n'));c.close()}})),()=>{},signal),/连接提前结束/)
await assert.rejects(()=>consumeDebugStream(response(new ReadableStream({start(c){c.enqueue(encoder.encode('data: {"type":"error","message":"fixture failure"}\n\n'));c.close()}})),()=>{},signal),/fixture failure/)
for(const [status,body,expected] of [
  [413,'<html><h1>413 Request Entity Too Large</h1></html>',/请求内容过大.*HTTP 413/],
  [401,'<html>Unauthorized</html>',/登录已失效.*HTTP 401/],
  [403,'<html>Forbidden</html>',/账号权限.*HTTP 403/],
  [404,'<html>Not Found</html>',/检查服务部署.*HTTP 404/],
  [502,'<html>Bad Gateway</html>',/服务连接异常.*HTTP 502/],
  [504,'<html>Gateway Timeout</html>',/服务响应超时.*HTTP 504/],
  [200,'<html>Login page</html>',/未返回流式响应.*HTTP 200/],
  [400,JSON.stringify({code:400,msg:'绑定模型未开启图片输入'}),/^绑定模型未开启图片输入$/],
  [503,JSON.stringify({message:'服务维护中'}),/^服务维护中$/],
  [500,'null',/未返回流式响应.*HTTP 500/],
]){
  await assert.rejects(()=>consumeDebugStream(new Response(body,{status}),()=>assert.fail('Rejected requests must not emit stream events'),signal),error=>{
    assert.match(error.message,expected);assert.doesNotMatch(error.message,/<html>/);return true
  })
}
const aborted=new AbortController();aborted.abort()
await assert.rejects(()=>consumeDebugStream(response(new ReadableStream({start(c){c.close()}})),()=>{},aborted.signal),{name:'AbortError'})
console.log('Debug stream: early delivery, split UTF-8/CRLF, interruption, provider error, HTTP rejection diagnostics and cancellation passed.')
