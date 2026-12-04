import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/domain/resumePreview.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {resumePreviewFiles}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('previews the submission snapshot instead of a later candidate upload',()=>{
 assert.deepEqual(resumePreviewFiles({assetId:'new',snapshot:{assetId:'original'}}),[{assetId:'original',fileName:'简历原文件'}])
})
test('keeps grouped image order and exact large identifiers',()=>{
 const pages=[{assetId:'9007199254740993',fileName:'page2.png'},{assetId:'9007199254740995',fileName:'page1.png'}]
 assert.deepEqual(resumePreviewFiles({assetId:pages[0].assetId,pages}),pages)
})
test('missing files and malformed historical entries do not block the content panel',()=>{
 for(const record of [null,undefined,{},'invalid'])assert.deepEqual(resumePreviewFiles(record),[])
 assert.deepEqual(resumePreviewFiles({pages:[null,{},'invalid',{assetId:'1'}]}),[{assetId:'1',fileName:'简历原文件'}])
 assert.deepEqual(resumePreviewFiles({assetId:'original',pages:[null,{}]}),[{assetId:'original',fileName:'简历原文件'}])
})
