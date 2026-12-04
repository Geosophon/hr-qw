<script setup lang="ts">
defineOptions({name:'hr_mail_connections'})
import {computed,onBeforeUnmount,onMounted,provide,ref} from 'vue'
import {FormConfig} from '@skzz/components-base'
import {Constant,dataset,resolveDataset,useDataService,type Dataset,type Row} from '@skzz/libs-base'
import {ElMessage,ElMessageBox} from 'element-plus'
import {refreshBusinessKey} from '@/components/platform/presentation'
import {captureLabels,mailTime} from '@/views/recruitment/mail-capture/mailCapture'
const service=useDataService('mailConnectionList'),data=ref<Dataset & {rules?:Row}>({}),busy=ref(false),error=ref(''),editor=ref(false),saving=ref(false),options=ref<Row>({}),form=ref<Row>({}),page=ref({page:1,pageSize:20}),condition=ref<Row>({}),conditionFC=ref(new FormConfig([])),editorFC=ref(new FormConfig([])),formRef=ref<{validate?:()=>Promise<boolean>}>(),folders=ref<string[]>([]),jobWords=ref(''),excludePhrases=ref('')
const config=computed(()=>({columns:data.value.columns||[],multiSelect:false,rowConfig:{drag:false}}))
let alive=true,sequence=0
function unwrap(res:unknown,key:string){const value=dataset(res,key) as Row;return value?.data??value}
async function load(){const version=++sequence;busy.value=true;error.value='';try{const res=await service.button('search').query({'mailConnection.list':{...condition.value,...page.value,requireConfig:Constant.RequireAllConfig}});if(alive&&version===sequence){data.value=resolveDataset(res,'mailConnection.list');conditionFC.value=FormConfig.fromRows(data.value.conditionFormConfig||[])}}catch(e:unknown){if(alive)error.value=e instanceof Error?e.message:'邮箱配置读取失败'}finally{if(alive&&version===sequence)busy.value=false}}
async function edit(row?:Row){busy.value=true;try{
  options.value=unwrap(await service.button('owners').query({'mailConnection.owners':{}}),'mailConnection.owners')
  form.value=row?{...unwrap(await service.button('detail').query({'mailConnection.detail':{id:row.id}}),'mailConnection.detail'),secret:''}:{...options.value.defaults,secret:''}
  editorFC.value=FormConfig.fromRows(data.value.formConfig||[]);editorFC.value.modify({id:'ownerId',options:options.value.employees||[]})
  jobWords.value=(form.value.rulesConfig?.jobWords||[]).join('\n');excludePhrases.value=(form.value.rulesConfig?.excludePhrases||[]).join('\n');folders.value=[];editor.value=true
}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'邮箱配置打开失败')}finally{busy.value=false}}
async function save(){if(saving.value)return;saving.value=true;try{
  if(await formRef.value?.validate?.()===false)return
  const fields=['name','email','host','port','folder','ownerId','captureMode','sinceAt','intervalSeconds','secret']
  const input:Row=Object.fromEntries(fields.map(key=>[key,form.value[key]]));input.rulesConfig={jobWords:jobWords.value.split('\n').map(x=>x.trim()).filter(Boolean),excludePhrases:excludePhrases.value.split('\n').map(x=>x.trim()).filter(Boolean)}
  if(form.value.id)Object.assign(input,{id:form.value.id,expectedRevision:form.value.revision})
  form.value={...unwrap(await service.button('save').exec({'mailConnection.save':input}),'mailConnection.save'),secret:''};editor.value=false;ElMessage.success('配置已保存，请测试连接后启用');await load()
}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'邮箱配置保存失败')}finally{saving.value=false}}
async function action(name:string,row:Row){if(busy.value)return;busy.value=true;try{
  if(name==='resync')await ElMessageBox.confirm('重建会使用配置中的首次采集范围。原记录和已收录资料将保留，请先停用连接。','重建采集起点',{type:'warning'})
  const result=unwrap(await service.button(name).exec({[`mailConnection.${name}`]:{id:row.id,expectedRevision:row.revision,...(name==='resync'?{confirmed:true}:{})}}),`mailConnection.${name}`)
  if(name==='folders'){folders.value=result;ElMessage.success('只读连接验证成功，未采集邮件内容')}else ElMessage.success(name==='sync'?'同步请求已受理':'操作已保存')
  await load()
}catch(e:unknown){if(e!=='cancel'&&e!=='close')ElMessage.error(e instanceof Error?e.message:'邮箱操作未完成')}finally{busy.value=false}}
onMounted(load);onBeforeUnmount(()=>{alive=false;sequence++});provide(refreshBusinessKey,load)
</script>
<template><zz-page class="mail-connections-page" v-loading="busy"><template #btn><zz-button :btn="{buttonId:'save',label:'新增采集邮箱'}" :handler="()=>edit()"/><zz-button :btn="{buttonId:'search',label:'刷新'}" :handler="load"/></template><template #description><p>配置邮箱、负责人和首次采集范围。采集全程保留邮件状态；配置权限不代表简历资料权限。保存时连接须停用，同一账号的授权凭据留空表示保留原值，更换账号或服务器后须重新配置凭据。</p></template><template #top><el-alert v-if="error" :title="error" type="error" :closable="false"/></template><template #condition><ZZForm v-model="condition" :form-config="conditionFC" inline hidden-submit @submit="load" @change="load"/></template><template #default><div class="mail-connections"><article v-for="row in data.datas" :key="row.id"><div><strong>{{row.name}}</strong><p>{{row.email}} · {{row.folder}}</p><p>{{captureLabels[row.health]||row.health}} · {{row.enabled?'已启用':'已停用'}}</p><p>最近处理：{{mailTime(row.lastSyncAt)}}</p></div><div class="mail-actions"><zz-button :btn="{buttonId:'detail',label:'编辑配置'}" :handler="()=>edit(row)"/><zz-button :btn="{buttonId:'test',label:'测试连接'}" :handler="()=>action('test',row)"/><zz-button :btn="{buttonId:row.enabled?'disable':'enable',label:row.enabled?'停用':'启用'}" :handler="()=>action(row.enabled?'disable':'enable',row)"/><zz-button v-if="row.enabled" :btn="{buttonId:'sync',label:'立即同步'}" :handler="()=>action('sync',row)"/><zz-button v-else :btn="{buttonId:'resync',label:'重建起点'}" :handler="()=>action('resync',row)"/></div></article><el-empty v-if="!data.datas?.length" description="尚未配置采集邮箱"/></div></template><template #pagination><pagination v-model="page" :config="data.pageInfo" @pagination="load"/></template><template #modal><el-dialog v-model="editor" title="邮箱采集配置" width="min(800px,96vw)" :close-on-click-modal="false"><el-alert class="mail-config-notice" v-if="options.captureEnabled===false" title="服务端采集总开关尚未开启，可先保存并测试配置" type="info" :closable="false"/><el-alert class="mail-config-notice" v-if="form.enabled" title="请先停用连接，再修改配置" type="warning" :closable="false"/><ZZForm ref="formRef" v-model="form" :form-config="editorFC" :rules="data.rules" hidden-submit/><div v-if="form.id" class="mail-actions"><zz-button :btn="{buttonId:'folders',label:'读取已保存账号的文件夹'}" :handler="()=>action('folders',form)"/><el-select v-if="folders.length" v-model="form.folder" placeholder="选择采集文件夹"><el-option v-for="folder in folders" :key="folder" :label="folder" :value="folder"/></el-select></div><el-form label-position="top"><el-form-item label="岗位词（每行一项）"><el-input v-model="jobWords" type="textarea" :rows="4"/></el-form-item><el-form-item label="明确非简历通知短语（每行一项）"><el-input v-model="excludePhrases" type="textarea" :rows="3"/></el-form-item></el-form><p>标题规则冲突或信息不足时读取正文判断；无附件图标、无摘要不作为排除条件。</p><template #footer><el-button @click="editor=false">关闭</el-button><zz-button :btn="{buttonId:'save',label:'保存配置'}" :handler="save"/></template></el-dialog></template></zz-page></template>
<style scoped>
.mail-config-notice{margin-bottom:16px}
.mail-connections-page :deep(.hr-business-heading){flex-wrap:wrap;align-items:flex-start;gap:12px}
.mail-connections-page :deep(.hr-business-heading>div:first-child){flex:1 1 400px;min-width:0}
.mail-connections-page :deep(.primary-compact-heading__title-row){flex-wrap:wrap}
.mail-connections-page :deep(.primary-compact-heading__description){flex:1 1 280px;min-width:0;overflow-wrap:anywhere}
.mail-connections-page :deep(.hr-business-heading__actions){flex:0 0 auto;flex-wrap:wrap;max-width:100%}
.mail-connections{height:100%;overflow:auto;background:white;padding:0 20px}.mail-connections article{display:flex;justify-content:space-between;gap:20px;align-items:center;padding:18px 0;border-bottom:1px solid #e2e8f0}.mail-connections p{color:#64748b;overflow-wrap:anywhere}.mail-actions{display:flex;gap:8px;flex-wrap:wrap}@media(max-width:720px){.mail-connections article{align-items:flex-start;flex-direction:column}.mail-actions{gap:12px}}</style>
