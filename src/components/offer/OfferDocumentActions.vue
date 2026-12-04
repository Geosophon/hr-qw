<script setup lang="ts">
import {ref,onBeforeUnmount,defineAsyncComponent} from 'vue'
const OfferPdfPreview=defineAsyncComponent(()=>import('./OfferPdfPreview.vue'))
import {dataset,useDataService} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import axios from 'axios'
const props=defineProps<{scope:'template'|'draft'|'version';id?:string|number;versionId?:string|number;revision?:number|string;data?:Record<string,unknown>;documentJson?:Record<string,unknown>;content?:string;name?:string;button?:string;disabled?:boolean;beforeExport?:()=>boolean}>()
const emit=defineEmits<{prepared:[]}>()
const service=useDataService('offerList'),busy=ref(false),status=ref(''),pdfOpen=ref(false),pdfUrl=ref(''),taskId=ref('')
let sequence=0,objectUrl=''
async function query(action:string,input:Record<string,unknown>){const key='offer.'+action;const res=await service.button(props.button||'preview').query({[key]:input});const d:any=dataset(res,key);return d?.data??d}
async function run(format:'pdf'|'docx',preview=false){if(busy.value||props.disabled||props.beforeExport?.()===false)return;const run=++sequence;busy.value=true;status.value='正在准备文书…'
 try{let task=await query('documentExport',{scope:props.scope,...(props.id?{id:props.id}:{}),...(props.versionId?{versionId:props.versionId}:{}),...(props.revision!=null?{expectedRevision:props.revision}:{}),...(props.data?{data:props.data}:{}),...(props.documentJson?{documentJson:props.documentJson}:{}),...(props.content!=null?{content:props.content}:{}),...(props.name?{name:props.name}:{}),retry:true});taskId.value=String(task.taskId)
  for(let i=0;task.state!=='succeeded';i++){if(run!==sequence)return;if(task.state==='failed')throw new Error(task.errorMessage||'文书生成失败');if(i>=180)throw new Error('生成仍在后台进行，请稍后重试查看');status.value=task.state==='running'?'正在生成Word和PDF…':'文书排队中…';await new Promise(resolve=>setTimeout(resolve,1000));if(run!==sequence)return;task=await query('documentStatus',{taskId:task.taskId})}
  const permit=await query('documentStatus',{taskId:task.taskId,format});const response=await axios.get(String(import.meta.env.VITE_APP_BUSI_HOST||'').replace(/\/$/,'')+permit.path,{headers:{'X-HR-Asset-Ticket':permit.ticket},responseType:'blob'});if(run!==sequence)return
  if(response.data.type.includes('json'))throw new Error(JSON.parse(await response.data.text()).msg)
  const url=URL.createObjectURL(response.data);if(preview){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=url;pdfUrl.value=url;pdfOpen.value=true}else{const a=document.createElement('a');a.href=url;a.download=permit.fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}status.value=task.draft?'草稿文书已生成':'正式文书已准备';emit('prepared')
 }catch(e){status.value=e instanceof Error?e.message:'文书生成失败';ElMessage.error(status.value)}finally{if(run===sequence)busy.value=false}}
onBeforeUnmount(()=>{sequence++;if(objectUrl)URL.revokeObjectURL(objectUrl)})
</script>
<template><div class="offer-document-actions"><el-button :disabled="disabled||busy" @click="run('pdf',true)">PDF打印预览</el-button><el-button :disabled="disabled||busy" @click="run('pdf')">导出PDF</el-button><el-button :disabled="disabled||busy" @click="run('docx')">导出Word</el-button><span v-if="status" role="status">{{status}}</span><el-button v-if="busy" link @click="sequence++;busy=false;status='生成继续在后台进行，可稍后重新查看'">停止等待</el-button><el-dialog v-model="pdfOpen" title="Offer打印预览" class="hr-content-dialog offer-pdf-dialog" fullscreen append-to-body destroy-on-close><OfferPdfPreview v-if="pdfUrl" :url="pdfUrl"/><template #footer><a :href="pdfUrl" target="_blank" rel="noopener noreferrer">在新窗口查看或打印</a><el-button @click="pdfOpen=false">关闭</el-button></template></el-dialog></div></template>
<style scoped>.offer-document-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:16px 0}.offer-document-actions .el-button{margin-left:0}.offer-document-actions>span{font-size:12px;color:#64748b}:global(.offer-pdf-dialog .el-dialog__body){padding:0!important}</style>
