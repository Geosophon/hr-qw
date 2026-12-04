import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import ts from 'typescript'

for(const project of ['hr-qw/src/domain','hr-h5/src/domain','hr-mobile/src/native/domain']){
 const source=fs.readFileSync(new URL(`../../${project}/resumeDownload.ts`,import.meta.url),'utf8')
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
 const {prepareResumeDownload}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
 const pages=[{assetId:'9007199254740993',fileName:'同名图片.jpg'},{assetId:'9007199254740995',fileName:'同名图片.jpg'},{assetId:'3',fileName:'../第三页.png'}]
 const signal=()=>new AbortController().signal
 test(`${project}: downloads every page in order with Unicode, unique safe names and valid ZIP checksums`,async()=>{
  const calls=[]
  const result=await prepareResumeDownload(pages,async(file)=>{calls.push(file.assetId);return {blob:new Blob([`page ${file.assetId}`]),fileName:file.fileName}},signal())
  assert.deepEqual(calls,pages.map(file=>file.assetId));assert.equal(result.fileName,'简历原文件.zip')
  const checked=spawnSync('python3',['-c',`import io,sys,zipfile,json
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
 assert z.testzip() is None
 print(json.dumps([(n,z.read(n).decode()) for n in z.namelist()]))`],{input:Buffer.from(await result.blob.arrayBuffer()),encoding:'utf8'})
  assert.equal(checked.status,0,checked.stderr)
  assert.deepEqual(JSON.parse(checked.stdout),pages.map((file,i)=>[`${String(i+1).padStart(2,'0')}-${file.fileName.replace(/\//g,'_')}`,`page ${file.assetId}`]))
 })
 test(`${project}: discovers full image group from a historical first-page record`,async()=>{
  const calls=[]
  await prepareResumeDownload([pages[0]],async file=>{calls.push(file.assetId);return {blob:new Blob(['image']),files:pages}},signal())
  assert.deepEqual(calls,pages.map(file=>file.assetId))
 })
 test(`${project}: keeps single-file content and permit filename unchanged`,async()=>{
  const blob=new Blob(['PDF'],{type:'application/pdf'})
  const result=await prepareResumeDownload([{assetId:'1',fileName:'old.pdf'}],async()=>({blob,fileName:'原简历.pdf'}),signal())
  assert.equal(result.blob,blob);assert.equal(result.fileName,'原简历.pdf')
 })
 test(`${project}: page failure rejects the whole download, retry fetches all pages`,async()=>{
  await assert.rejects(prepareResumeDownload(pages,async file=>{if(file===pages[1])throw new Error('第二页不可用');return {blob:new Blob(['first'])}},signal()),/第二页不可用/)
  await assert.rejects(prepareResumeDownload(pages,async()=>({blob:new Blob(['{"msg":"无权限"}'],{type:'application/json'})}),signal()),/无权限/)
  const calls=[]
  await prepareResumeDownload(pages,async file=>{calls.push(file.assetId);return {blob:new Blob(['image'])}},signal())
  assert.equal(calls.length,3)
 })
 test(`${project}: cancellation stops loading subsequent pages`,async()=>{
  const controller=new AbortController(),calls=[]
  await assert.rejects(prepareResumeDownload(pages,async file=>{calls.push(file.assetId);controller.abort();return {blob:new Blob(['image'])}},controller.signal),{name:'AbortError'})
  assert.equal(calls.length,1)
 })
}
