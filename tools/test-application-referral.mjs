import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const component=await readFile(new URL('../src/views/recruitment/applications/ApplicationReferralPanel.vue',import.meta.url),'utf8')
const source=component.split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText
function harness(record={id:'app-1',revision:3,canEditReferral:true,snapshot:{}}){
  const calls=[],messages=[],events=[]
  const state=new Function('defineProps','defineEmits','useDataService','ref','watch','ElMessage',js+'\nreturn {edit,save,editing,isReferral,referrerName}')(
    ()=>({record,menu:'applicationList'}),()=>event=>events.push(event),()=>({button:button=>({exec:async input=>calls.push({button,input})})}),value=>({value}),()=>{},{error:value=>messages.push(value),success:value=>messages.push(value)})
  return {...state,calls,messages,events}
}
test('HR adds referral to a legacy application using its current revision',async()=>{
  const h=harness();h.edit();h.isReferral.value=true;h.referrerName.value=' 张三 ';await h.save()
  assert.deepEqual(h.calls,[{button:'audit',input:{'recruitment.saveReferral':{id:'app-1',expectedRevision:3,isReferral:true,referrerName:'张三'}}}]);assert.deepEqual(h.events,['changed']);assert.equal(h.editing.value,false)
})
test('existing details are prefilled and disabling clears stored referrer',async()=>{
  const h=harness({id:'app-2',revision:9,canEditReferral:true,snapshot:{isReferral:true,referrerName:'旧推荐人'}});h.edit();assert.equal(h.isReferral.value,true);assert.equal(h.referrerName.value,'旧推荐人');h.isReferral.value=false;await h.save();assert.equal(h.calls[0].input['recruitment.saveReferral'].referrerName,'')
})
test('enabled referrals cannot be saved without a name',async()=>{
  const h=harness();h.edit();h.isReferral.value=true;h.referrerName.value=' ';await h.save();assert.equal(h.calls.length,0);assert.deepEqual(h.messages,['请填写推荐人姓名']);assert.equal(h.editing.value,true)
})
test('read only viewers cannot save',async()=>{
  const h=harness({id:'app-3',revision:1,canEditReferral:false,snapshot:{}});await h.save();assert.equal(h.calls.length,0);assert.equal(h.events.length,0)
})
