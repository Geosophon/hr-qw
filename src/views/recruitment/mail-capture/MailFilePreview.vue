<script setup lang="ts">
import {defineAsyncComponent} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {getSessionId} from '@skzz/libs-base'
import axios from 'axios'
import {getBusinessBaseUrl} from '@/service'
import Preview from '../../../components/resume/ResumeFileContent.vue'
import type {ResumeFile,ResumeFileContent} from '../../../domain/resumePreview'
const props=defineProps<{messageId:string;files:ResumeFile[]}>()
const service=useDataService('mailCaptureList')
const PdfPreview=defineAsyncComponent(()=>import('@/components/offer/OfferPdfPreview.vue'))
async function loadFile(file:ResumeFile,signal:AbortSignal):Promise<ResumeFileContent>{
  const result=await service.button('download').query({'mailCapture.download':{id:props.messageId,partId:file.assetId}})
  const value=dataset(result,'mailCapture.download') as Row,permit=value?.data??value
  const response=await axios.get(getBusinessBaseUrl().replace(/\/$/,'')+permit.path,{headers:{'X-HR-Mail-Ticket':permit.ticket,sessionId:getSessionId()||'',applicationId:'hr',clientId:'qw'},responseType:'blob',signal})
  return {blob:response.data,fileName:permit.fileName}
}
</script>
<template><Preview :files="files" :load-file="loadFile" :pdf-renderer="PdfPreview" :request-key="messageId"/></template>
