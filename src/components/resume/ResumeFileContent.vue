<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { Component } from 'vue'
import {prepareResumeDownload,saveResumeDownload} from '../../domain/resumeDownload'
import type { ResumeFile, ResumeFileContent } from '../../domain/resumePreview'

const props=defineProps<{files:ResumeFile[];loadFile:(file:ResumeFile,signal:AbortSignal)=>Promise<ResumeFileContent>;pdfRenderer:Component;requestKey?:string}>()
type Preview={url:string;fileName:string;kind:'image'|'pdf'|'other'}
const page=ref(0),busy=ref(false),error=ref(''),zoom=ref(1),downloading=ref(false),downloadError=ref('')
let downloadController:AbortController|undefined
const preview=shallowRef<Preview>(),resolvedFiles=ref<ResumeFile[]>([]),current=computed(()=>resolvedFiles.value[page.value])
const fileKey=computed(()=>JSON.stringify([props.files,props.requestKey]))
const cache=new Map<string,Preview>()
let sequence=0,controller:AbortController|undefined

function release(){downloadController?.abort();downloadError.value='';sequence++;controller?.abort();for(const file of cache.values())URL.revokeObjectURL(file.url);cache.clear();preview.value=undefined}
async function load(){
 const file=current.value,run=++sequence;controller?.abort();preview.value=undefined;error.value='';zoom.value=1
 if(!file){busy.value=false;return}
 const cached=cache.get(file.assetId);if(cached){preview.value=cached;busy.value=false;return}
 busy.value=true;const request=new AbortController();controller=request
 try{
  const result=await props.loadFile(file,request.signal)
  if(run!==sequence)return
  const blob=result.blob
  if(props.files.length===1&&result.files?.length&&result.files[0]?.assetId===props.files[0]?.assetId)resolvedFiles.value=result.files
  if(blob.type.includes('json'))throw new Error(JSON.parse(await blob.text()).msg||'原文件不可用')
  if(run!==sequence)return
  const fileName=String(result.fileName||file.fileName),extension=fileName.split('.').pop()?.toLowerCase()
  const kind:Preview['kind']=extension==='pdf'?'pdf':['png','jpg','jpeg'].includes(extension||'')?'image':'other'
  const resource={url:URL.createObjectURL(blob),fileName,kind};cache.set(file.assetId,resource);preview.value=resource
 }catch(cause:unknown){if(run===sequence&&!request.signal.aborted){const message=cause instanceof Error?cause.message:'原文件预览加载失败，请重试';error.value=message==='文件不可用'?'原文件暂不可用，请联系管理员检查或恢复原文件':message}}
 finally{if(run===sequence)busy.value=false}
}
function select(index:number){if(index===page.value)return;page.value=index;void load()}
async function download(){
 if(downloading.value||!resolvedFiles.value.length)return
 const request=new AbortController();downloadController=request;downloading.value=true;downloadError.value=''
 try{const file=await prepareResumeDownload(resolvedFiles.value,props.loadFile,request.signal);if(!request.signal.aborted)saveResumeDownload(file)}
 catch(cause:unknown){if(!request.signal.aborted)downloadError.value=cause instanceof Error?cause.message:'下载失败，请重试'}
 finally{downloading.value=false}
}
watch(fileKey,()=>{release();resolvedFiles.value=[...props.files];page.value=0;void load()},{immediate:true})
onBeforeUnmount(release)
</script>

<template>
 <section class="resume-file-preview" aria-label="原简历预览">
  <header class="preview-heading"><strong>原简历</strong><span :title="preview?.fileName||current?.fileName">{{preview?.fileName||current?.fileName}}</span><el-button link type="primary" :disabled="!resolvedFiles.length||busy||downloading" :loading="downloading" @click="download">{{resolvedFiles.length>1?'下载全部原文件':'下载原文件'}}</el-button></header>
  <el-alert v-if="downloadError" :title="downloadError" type="error" :closable="false"/>
  <nav v-if="resolvedFiles.length>1" class="preview-pages" aria-label="简历图片页码"><el-button v-for="(file,index) in resolvedFiles" :key="file.assetId" :type="page===index?'primary':undefined" :aria-pressed="page===index" @click="select(index)">第{{index+1}}页</el-button></nav>
  <div v-if="busy" class="preview-empty" role="status">正在加载原文件…</div>
  <div v-else-if="error" class="preview-empty"><el-alert :title="error" type="error" :closable="false"/><el-button @click="load">重试预览</el-button></div>
  <template v-else-if="preview?.kind==='image'">
   <div class="image-controls"><el-button :disabled="zoom<=.5" aria-label="缩小原简历" @click="zoom=Math.max(.5,zoom-.25)">缩小</el-button><span>{{Math.round(zoom*100)}}%</span><el-button :disabled="zoom>=3" aria-label="放大原简历" @click="zoom=Math.min(3,zoom+.25)">放大</el-button><el-button @click="zoom=1">适合宽度</el-button></div>
   <div class="preview-content image-scroll"><img :src="preview.url" :alt="preview.fileName" :style="{width:zoom*100+'%'}" @error="error='图片预览失败，可重试或下载原文件查看'"/></div>
  </template>
  <div v-else-if="preview?.kind==='pdf'" class="preview-content"><component :is="pdfRenderer" :key="preview.url" :url="preview.url" label="原简历 PDF" zoomable/></div>
  <div v-else-if="preview" class="preview-empty"><p>此格式暂不支持内嵌预览，可下载原文件后对照核对。</p><el-button type="primary" :loading="downloading" :disabled="downloading" @click="download">下载原文件</el-button></div>
  <div v-else class="preview-empty">暂无原文件</div>
 </section>
</template>

<style scoped>
.resume-file-preview{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;border:1px solid var(--el-border-color);border-radius:8px;background:#e8edf3}.preview-heading{display:flex;align-items:center;gap:10px;padding:12px;background:white;border-bottom:1px solid var(--el-border-color)}.preview-heading>strong{flex-shrink:0}.preview-heading>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--el-text-color-secondary)}.preview-heading>.el-button{flex-shrink:0}.preview-pages,.image-controls{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:8px;background:#f8fafc;border-bottom:1px solid var(--el-border-color)}.preview-pages .el-button,.image-controls .el-button{margin:0}.image-controls>span{min-width:44px;text-align:center;font-size:12px}.preview-content{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}.image-scroll{padding:12px}.image-scroll img{display:block;max-width:none;height:auto;background:white;box-shadow:0 2px 12px #33415524}.preview-empty{display:flex;flex:1;min-height:180px;align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:24px;color:var(--el-text-color-secondary);text-align:center}
</style>
