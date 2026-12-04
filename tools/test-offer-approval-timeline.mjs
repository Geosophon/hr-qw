import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/views/recruitment/offers/approvalTimeline.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('exports','module',js)(mod.exports,mod)
const {approvalSteps}=mod.exports
const roles=['hr_approver','hr_manager','hr_general_manager']
const event=(fromNode,operation,founderName,reason='',roundId='91')=>({metadata:{roundId,fromNode},operation,founderName,reason,foundTime:'2026-10-18T01:00:00Z'})
const offer=(overrides={},events=[])=>({ownerName:'合成HR',approval:{id:'91',roleChain:roles,status:'pending',currentNode:1,initiatorName:'合成HR',submittedAt:'2026-10-18T00:00:00Z',members:[{name:'合成负责人'}],nodeMembers:{hr_general_manager:[{name:'合成总经理'}]},...overrides},approvalEvents:events})
test('timeline shows actual handler and opinion, active members and future role members',()=>{
 const steps=approvalSteps(offer({},[event(0,'approve','合成审批人','建议录用')]))
 assert.equal(steps[0].status,'已提交');assert.equal(steps[1].kind,'done');assert.equal(steps[1].people,'合成审批人');assert.equal(steps[1].opinion,'建议录用')
 assert.equal(steps[2].kind,'active');assert.equal(steps[2].people,'合成负责人');assert.equal(steps[3].people,'合成总经理');assert.equal(steps[3].kind,'waiting')
})
test('a returned flow retains every visited node and appends the original person as current',()=>{
 const steps=approvalSteps(offer({currentNode:0,personalAssignment:true,assignedEmployee:{name:'原审批人'}},[event(0,'approve','原审批人'),event(1,'approve','旧负责人'),{...event(2,'returnApproval','总经理','补充意见'),metadata:{roundId:'91',fromNode:2,toNode:1,targetEmployeeName:'旧负责人'}},{...event(1,'returnApproval','旧负责人','再次核对'),metadata:{roundId:'91',fromNode:1,toNode:0,targetEmployeeName:'原审批人'}}]))
 assert.deepEqual(steps.slice(0,6).map(step=>step.title),['发起审批','录用审批人','HR负责人','总经理','HR负责人','录用审批人'])
 assert.deepEqual(steps.slice(1,5).map(step=>step.people),['原审批人','旧负责人','总经理','旧负责人'])
 assert.equal(steps[4].opinion,'再次核对');assert.equal(steps[4].target,'交回录用审批人 · 原审批人')
 assert.equal(steps[5].kind,'active');assert.equal(steps[5].people,'原审批人');assert.equal(steps[5].status,'退回待审批');assert.equal(steps[5].time,undefined)
 assert.equal(steps[6].kind,'waiting');assert.equal(steps[6].time,undefined)
})
test('shortened chains retain only the actual roles and ignore other rounds',()=>{
 const steps=approvalSteps(offer({roleChain:['hr_general_manager'],currentNode:0,status:'approved'},[event(0,'approve','旧轮审批人','旧意见','90'),event(0,'approve','本轮总经理','本轮意见')]))
 assert.equal(steps.length,2);assert.equal(steps[1].title,'总经理');assert.equal(steps[1].people,'本轮总经理');assert.equal(steps[1].opinion,'本轮意见')
})
test('rejection preserves the rejecting person and asks the initiator to resubmit',()=>{
 const steps=approvalSteps(offer({status:'rejected',currentNode:0},[event(0,'approve','审批人'),event(1,'rejectApproval','负责人','补充信息')]))
 assert.equal(steps[0].kind,'done');assert.equal(steps[2].status,'驳回发起人');assert.equal(steps[2].people,'负责人');assert.equal(steps[2].opinion,'补充信息');assert.equal(steps[3].title,'发起人修改');assert.equal(steps[3].kind,'active')
})
test('unsubmitted and invalidated offers do not invent completed nodes',()=>{
 assert.ok(approvalSteps({ownerName:'HR'}).every(step=>step.kind==='waiting'))
 const steps=approvalSteps(offer({status:'invalidated',currentNode:1},[event(0,'approve','审批人'),event(1,'invalidated','HR')]))
 assert.equal(steps[1].status,'已通过');assert.equal(steps[2].title,'审批已失效');assert.equal(steps.some(step=>step.kind==='active'),false)
})
