import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'

function declaration(source,name){
 const file=ts.createSourceFile('board.ts',source,ts.ScriptTarget.Latest,true)
 let match
 function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text===name)match=node.getText(file);else ts.forEachChild(node,visit)}
 visit(file)
 assert.ok(match,`Missing ${name}`)
 return ts.transpileModule(match,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
}
for(const [client,path] of [['PC','../src/views/recruitment/RecruitmentBoard.vue'],['mobile','../../hr-mobile/src/native/logic/views/recruitment/RecruitmentBoard.state.js']]){
 const source=await readFile(new URL(path,import.meta.url),'utf8')
 const script=source.includes('<script')?source.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]:source
 const allowed=new Function('props',declaration(script,'allowed')+';return allowed')({kind:'appointments'})
 const button={buttonId:'registerConfirmation'}
 test(`${client}: expired candidate confirmation exposes the existing confirmation action`,()=>{
  assert.equal(allowed(button,{recordKind:'proposal',state:'expired',canResendCandidateConfirmation:true}),true)
  assert.equal(allowed(button,{recordKind:'proposal',state:'awaiting_candidate',expiresAt:'2020-01-01T00:00:00Z',canResendCandidateConfirmation:false}),false)
  for(const state of ['cancelled','booked','declined','expired'])assert.equal(allowed(button,{recordKind:'proposal',state,canResendCandidateConfirmation:false}),false)
  assert.equal(allowed(button,{recordKind:'appointment',state:'expired',canResendCandidateConfirmation:true}),false)
 })
 test(`${client}: resend keeps the proposal identity and revision, refreshes the list, and guards double clicks`,async()=>{
  const calls=[],busy={value:false},messages=[],detailOpen={value:false}
  let reloads=0,finish
  const service={button(id){assert.equal(id,'registerConfirmation');return {exec(input){calls.push(input);return new Promise(resolve=>{finish=resolve})}}}}
  const action=new Function('props','busy','service','ElMessage','load','detailOpen',declaration(script,'action')+';return action')({kind:'appointments'},busy,service,{success(message){messages.push(message)},error(message){assert.fail(message)}},async()=>{reloads++},detailOpen)
  const row={id:'proposal-17',revision:4,recordKind:'proposal',state:'expired',canResendCandidateConfirmation:true}
  const pending=action(button,row)
  assert.equal(busy.value,true)
  await action(button,row)
  assert.deepEqual(calls,[{'schedule.registerConfirmation':{id:'proposal-17',expectedRevision:4,action:'resend'}}])
  finish({})
  await pending
  assert.equal(reloads,1)
  assert.equal(messages.length,1)
  assert.equal(busy.value,false)
 })
}
