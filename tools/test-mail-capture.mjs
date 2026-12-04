import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../src/views/recruitment/mail-capture/mailCapture.ts',import.meta.url),'utf8')
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText
const {intakeGroups,captureSearchParams}=await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)
const parts=[{id:'9007199254740993',available:true,fileName:'page1.png',group:'1'},{id:'2',available:true,fileName:'page2.png',group:'1'},{id:'3',available:true,fileName:'other.pdf',group:''},{id:'4',available:false,fileName:'failed.pdf',group:''}]
assert.deepEqual(intakeGroups(parts,{'1':'9007199254740995'}),{groups:[{jobId:'9007199254740995',partIds:['9007199254740993','2']}],excludedPartIds:['3','4']})
assert.throws(()=>intakeGroups(parts,{}),/请选择|选择/)
assert.deepEqual(intakeGroups([parts[1],parts[0]],{'1':'7'}).groups[0].partIds,['2','9007199254740993'])
assert.throws(()=>intakeGroups([{...parts[0],group:'__proto__'}],{}),/编号/)
console.log('邮箱采集分组、页序、排除项及大整数ID验证通过')

assert.deepEqual(captureSearchParams({subject:'  研发工程师  ',state:'captured',captureTimeRange:['2026-10-01T00:00:00+08:00','2026-10-20T23:59:00+08:00'],connectionId:'old'}),{subject:'研发工程师',state:'captured',fromAt:'2026-10-01T00:00:00+08:00',toAt:'2026-10-20T23:59:00+08:00'})
assert.deepEqual(captureSearchParams({captureTimeRange:null}),{subject:'',state:''})
assert.deepEqual(captureSearchParams({captureTimeRange:['2026-10-01T00:00:00+08:00',null]}),{subject:'',state:''})
console.log('邮箱关键字、状态及带时区采集时间段参数验证通过')
