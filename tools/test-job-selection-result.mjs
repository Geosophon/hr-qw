import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/views/recruitment/applications/jobSelectionResult.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {requireAppliedJobSelection}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
const selection={state:'applied',jobId:'9007199254740993',screenExecutionId:'9007199254740999',applicationRevision:4}
test('accepts a committed selection with the exact requested job and new screening task',()=>{
 assert.equal(requireAppliedJobSelection({ok:true,selection},selection.jobId),selection)
})
test('old mappings returning empty success cannot be mistaken for a committed selection',()=>{
 for(const value of [undefined,null,{},[],{ok:true},{data:{}},{selection},{ok:false,selection}])assert.throws(()=>requireAppliedJobSelection(value,selection.jobId),/未能确认岗位选择结果/)
})
test('rejects mismatched jobs and incomplete or uncommitted task results',()=>{
 for(const patch of [{state:'awaiting_selection'},{jobId:'9007199254740992'},{screenExecutionId:undefined},{screenExecutionId:''},{applicationRevision:undefined},{applicationRevision:0}])assert.throws(()=>requireAppliedJobSelection({ok:true,selection:{...selection,...patch}},selection.jobId),/未能确认岗位选择结果/)
})
