<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import axios from 'axios'
import { getBusinessBaseUrl } from '@/service'
import Preview from './ResumeFileContent.vue'
import type { ResumeFile, ResumeFileContent } from '../../domain/resumePreview'
const props=withDefaults(defineProps<{files:ResumeFile[];menu?:string;task?:{kind:string;id:string};offerId?:string}>(),{menu:'applicationList'})
const service=useDataService(props.menu)
const PdfPreview=defineAsyncComponent(()=>import('../offer/OfferPdfPreview.vue'))
async function loadFile(file:ResumeFile,signal:AbortSignal):Promise<ResumeFileContent>{
 const copy=props.task?.kind==='evaluationCopy'
 const pool=props.task?.kind==='resumePool'
 const key=pool?'interviewInterest.download':copy?'evaluationCopy.download':props.offerId?'offer.resumeDownload':props.task?'schedule.download':'recruitment.download'
 const button=props.offerId||props.task||['applicationList','interviewList'].includes(props.menu)?'download':'detail'
 const result=await service.button(button).query({[key]:pool||copy?{id:props.task?.id,assetId:file.assetId}:props.offerId?{id:props.offerId,assetId:file.assetId}:props.task?{...props.task,assetId:file.assetId}:{assetId:file.assetId}})
 const value=dataset(result,key) as Row,permit=value?.data??value
 if(signal.aborted)throw new DOMException('已取消','AbortError')
 const response=await axios.get(getBusinessBaseUrl().replace(/\/$/,'')+permit.path,{headers:{'X-HR-Asset-Ticket':permit.ticket},responseType:'blob',signal})
 return {blob:response.data,fileName:permit.fileName,files:permit.files}
}
</script>
<template><Preview :files="files" :load-file="loadFile" :pdf-renderer="PdfPreview" :request-key="JSON.stringify([menu,task,offerId])"/></template>
